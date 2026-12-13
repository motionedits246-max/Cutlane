use crate::media::{quiet_cmd, str_error, CaptionWord, Ffmpeg};
use crate::silence::{detect_silence, SilenceRange};
use crate::speech::{wait, Caption};
use serde::{Deserialize, Serialize};
use std::{fs, path::{Path, PathBuf}, sync::atomic::AtomicBool, time::Duration};
use tauri::{AppHandle, Manager};
use unicode_segmentation::UnicodeSegmentation;

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize, Serialize)]
pub struct Whisper {
    executable: PathBuf,
    model: PathBuf,
}

fn settings(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().app_config_dir().map_err(str_error)?.join("whisper-speech.json"))
}

fn valid(config: &Whisper) -> bool {
    config.executable.is_file() && config.executable.file_name().is_some_and(|name| name.eq_ignore_ascii_case("whisper-cli.exe")) &&
        config.model.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("bin")) &&
        config.model.file_name().is_some_and(|name| !name.to_string_lossy().to_ascii_lowercase().contains(".en")) &&
        fs::metadata(&config.model).is_ok_and(|meta| meta.is_file() && (10_000_000..=4_000_000_000).contains(&meta.len()))
}

pub fn configured(app: &AppHandle) -> Result<Whisper> {
    let path = settings(app)?;
    let config: Whisper = serde_json::from_slice(&fs::read(path).map_err(|_| "Select a local Whisper engine and multilingual model in Speech settings.")?)
        .map_err(str_error)?;
    if !valid(&config) { return Err("The Whisper executable or multilingual model moved. Select its new location in Speech settings.".into()); }
    Ok(config)
}

#[tauri::command]
pub async fn whisper_available(app: AppHandle) -> bool {
    configured(&app).is_ok()
}

#[tauri::command]
pub async fn choose_whisper(app: AppHandle) -> Result<bool> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(executable) = rfd::FileDialog::new().set_title("Choose the official whisper-cli.exe")
            .add_filter("Whisper executable", &["exe"]).pick_file() else { return Ok(false); };
        let Some(model) = rfd::FileDialog::new().set_title("Choose a multilingual Whisper GGML model")
            .add_filter("Whisper model", &["bin"]).pick_file() else { return Ok(false); };
        let config = Whisper { executable, model };
        if !valid(&config) { return Err("Choose whisper-cli.exe and a multilingual GGML .bin model such as ggml-base.bin.".into()); }
        let path = settings(&app)?;
        let parent = path.parent().ok_or("The settings directory is unavailable.")?;
        fs::create_dir_all(parent).map_err(str_error)?;
        let pending = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        serde_json::to_writer(pending.as_file(), &config).map_err(str_error)?;
        pending.persist(path).map_err(str_error)?;
        Ok(true)
    }).await.map_err(str_error)?
}

fn speech_spans(duration: f64, pauses: &[SilenceRange]) -> Vec<(f64, f64)> {
    let mut spans = Vec::new();
    let mut start = 0.0_f64;
    for pause in pauses.iter().copied().chain([SilenceRange { start: duration, end: duration }]) {
        let end = pause.start.min(duration);
        if end - start >= 0.35 {
            let mut at = (start - 0.08).max(0.0);
            let padded = (end + 0.08).min(duration);
            while at < padded {
                let next = (at + 18.0).min(padded);
                spans.push((at, next));
                at = next;
            }
        }
        start = start.max(pause.end);
    }
    spans
}

#[derive(Deserialize)]
struct Clock { from: f64, to: f64 }
#[derive(Deserialize)]
struct Row { offsets: Clock, text: String, #[serde(default)] tokens: Vec<RowToken> }
#[derive(Deserialize)]
struct RowToken { text: String, offsets: Option<Clock> }
#[derive(Deserialize)]
struct Transcript { transcription: Vec<Row> }

fn decode(bytes: &[u8], start: f64, duration: f64) -> Result<Vec<Caption>> {
    let data: Transcript = serde_json::from_slice(bytes).map_err(|_| "Whisper returned unreadable JSON. Use a current whisper.cpp release.")?;
    let clock = |ms: f64| start + (ms / 1000.0).clamp(0.0, duration);
    Ok(data.transcription.into_iter().filter_map(|row| {
        let from = clock(row.offsets.from);
        let to = clock(row.offsets.to);
        let text = row.text.trim().to_owned();
        if to <= from || text.is_empty() { return None; }
        let mut words: Vec<CaptionWord> = Vec::new();
        for token in row.tokens {
            let Some(offsets) = token.offsets else { continue; };
            let value = token.text.trim();
            if value.is_empty() || value.starts_with("[_") { continue; }
            let a = clock(offsets.from).clamp(from, to);
            let b = clock(offsets.to).clamp(from, to);
            if b <= a { continue; }
            if token.text.starts_with(char::is_whitespace) || words.is_empty() {
                words.push(CaptionWord { start: a, end: b, text: value.to_owned() });
            } else if let Some(word) = words.last_mut() {
                word.text.push_str(value);
                word.end = word.end.max(b);
            }
        }
        if words.len() != text.unicode_words().count() {
            words.clear();
        }
        Some(Caption { start: from, end: to, text, words })
    }).collect())
}

pub fn transcribe(config: &Whisper, tools: &Ffmpeg, input: &Path, start: f64, seconds: f64, mixed: bool,
    allow_empty: bool, stop: &AtomicBool, progress: impl Fn(f64, &str)) -> Result<Vec<Caption>> {
    let work = tempfile::tempdir().map_err(str_error)?;
    let wave = work.path().join("window.wav");
    let output = work.path().join("captions");
    let json = output.with_extension("json");
    let log = work.path().join("speech.log");
    progress(0.02, "Preparing audio for local Whisper");
    let spans = if mixed {
        speech_spans(seconds, &detect_silence(tools, input, start, seconds, -38.0, 0.36, stop)?)
    } else { vec![(0.0, seconds)] };
    let mut captions = Vec::new();
    for (at, end) in spans {
        let length = end - at;
        progress(0.04 + 0.94 * at / seconds, if mixed { "Detecting each speech block’s language" } else { "Transcribing with local Whisper" });
        wait(quiet_cmd(&tools.ffmpeg)
            .args(["-nostdin", "-y", "-v", "error", "-ss", &(start + at).to_string(), "-protocol_whitelist", "file,pipe", "-i"])
            .arg(input)
            .args(["-t", &length.to_string(), "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"])
            .arg(&wave), &log, stop, Duration::from_secs(180), || {})?;
        if json.exists() { fs::remove_file(&json).map_err(str_error)?; }
        wait(quiet_cmd(&config.executable)
            .current_dir(config.executable.parent().ok_or("Missing Whisper installation folder.")?)
            .args(["-ng", "-t", "4", "-l", "auto", "-sns", "-ml", "72", "-sow", "-ojf", "-of"])
            .arg(&output).arg("-m").arg(&config.model).arg("-f").arg(&wave),
            &log, stop, Duration::from_secs_f64((length * 8.0).clamp(150.0, 3000.0)), || {})?;
        if fs::metadata(&json).map_err(str_error)?.len() > 20_000_000 { return Err("Whisper returned too much transcript data.".into()); }
        captions.extend(decode(&fs::read(&json).map_err(str_error)?, at, length)?);
    }
    if captions.is_empty() && !allow_empty { return Err("Whisper found no captions in the selected audio.".into()); }
    Ok(captions)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_pause_delimited_blocks_and_preserves_unicode_clock() {
        let windows = speech_spans(10.0, &[SilenceRange { start: 3.0, end: 4.0 }]);
        assert_eq!(windows, [(0.0, 3.08), (3.92, 10.0)]);
        let fixture = r#"{"transcription":[
            {"offsets":{"from":150,"to":1150},"text":" नमस्ते दुनिया","tokens":[
                {"offsets":{"from":190,"to":530},"text":" नमस्ते"},
                {"offsets":{"from":650,"to":1040},"text":" दुनिया"}
            ]},
            {"offsets":{"from":1230,"to":1990},"text":" फिर मिलेंगे"}
        ]}"#;
        let cues = decode(fixture.as_bytes(), 2.0, 2.0).unwrap();
        let cue = &cues[0];
        assert_eq!(cue.start, 2.15);
        assert_eq!(cue.words.len(), 2);
        assert_eq!(cue.words[0].text, "नमस्ते");
        assert_eq!(cue.words[1].end, 3.04);
        assert!(cues[1].words.is_empty());
    }
}
