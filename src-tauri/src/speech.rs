use crate::media::{error_tail, quiet_cmd, str_error, CaptionWord, Ffmpeg};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};

#[derive(Clone, Serialize)]
pub struct Caption {
    pub start: f64,
    pub end: f64,
    pub text: String,
    pub words: Vec<CaptionWord>,
}

// Only this app-owned program is executed. Plugin manifests cannot provide commands,
// file paths, PowerShell expressions or .NET code.
const RECOGNIZER: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies ([System.Speech.Recognition.SpeechRecognitionEngine].Assembly.Location) -TypeDefinition @'
using System;
using System.Globalization;
using System.IO;
using System.Text;
using System.Threading;
using System.Speech.Recognition;
public static class CutlaneSpeech {
    public static void Run(string wave, string output, string status, string language) {
        if (SpeechRecognitionEngine.InstalledRecognizers().Count == 0)
            throw new InvalidOperationException("Install a Windows desktop speech recognition language for Auto Captions.");
        RecognizerInfo recognizer = null;
        if (!String.IsNullOrEmpty(language)) {
            foreach (var available in SpeechRecognitionEngine.InstalledRecognizers()) {
                if (String.Equals(available.Culture.Name, language, StringComparison.OrdinalIgnoreCase)) {
                    recognizer = available;
                    break;
                }
            }
            if (recognizer == null)
                throw new InvalidOperationException("The selected Windows speech language is unavailable. Choose an installed recognizer in Cutlane.");
        }
        using (var engine = recognizer == null ? new SpeechRecognitionEngine() : new SpeechRecognitionEngine(recognizer))
        using (var completed = new ManualResetEvent(false))
        using (var writer = new StreamWriter(output, false, new UTF8Encoding(false))) {
            Exception failure = null;
            int count = 0;
            engine.SetInputToWaveFile(wave);
            engine.LoadGrammar(new DictationGrammar());
            engine.SpeechRecognized += (sender, args) => {
                var result = args.Result;
                if (result.Audio == null || String.IsNullOrWhiteSpace(result.Text) || count >= 2000) return;
                var audio = result.Audio;
                var start = audio.AudioPosition.TotalSeconds;
                var end = start + audio.Duration.TotalSeconds;
                string text = result.Text.Replace('\t', ' ').Replace('\n', ' ').Replace('\r', ' ');
                if (text.Length > 500) text = text.Substring(0, 500);
                var words = new StringBuilder();
                foreach (var word in result.Words) {
                    try {
                        var segment = result.GetAudioForWordRange(word, word);
                        if (segment.Duration.TotalSeconds <= 0) continue;
                        var wordStart = segment.AudioPosition.TotalSeconds;
                        if (words.Length > 0) words.Append(';');
                        words.AppendFormat(CultureInfo.InvariantCulture, "{0:F4}:{1:F4}:{2}", wordStart,
                            wordStart + segment.Duration.TotalSeconds, Convert.ToBase64String(Encoding.UTF8.GetBytes(word.Text)));
                    } catch (ArgumentException) {
                        // Preserve the caption even if the recognizer omits individual timings.
                    } catch (InvalidOperationException) {
                    }
                }
                writer.WriteLine(String.Format(CultureInfo.InvariantCulture, "{0:F4}\t{1:F4}\t{2}\t{3}", start, end, text, words));
                count++;
            };
            engine.RecognizeCompleted += (sender, args) => {
                failure = args.Error;
                completed.Set();
            };
            engine.RecognizeAsync(RecognizeMode.Multiple);
            while (!completed.WaitOne(250)) {
                File.WriteAllText(status, engine.AudioPosition.TotalSeconds.ToString(CultureInfo.InvariantCulture));
            }
            if (failure != null) throw failure;
        }
    }
}
'@
[CutlaneSpeech]::Run($env:CUTLANE_SPEECH_WAV, $env:CUTLANE_SPEECH_OUTPUT, $env:CUTLANE_SPEECH_STATE, $env:CUTLANE_SPEECH_LANGUAGE)
"#;

pub(crate) fn wait(
    command: &mut Command,
    log: &Path,
    stop: &AtomicBool,
    max_wait: Duration,
    mut update: impl FnMut(),
) -> Result<(), String> {
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::from(fs::File::create(log).map_err(str_error)?))
        .spawn()
        .map_err(str_error)?;
    let started = Instant::now();
    loop {
        let canceled = stop.load(Ordering::Relaxed);
        let expired = started.elapsed() >= max_wait;
        if canceled || expired {
            let _ = child.kill();
            let _ = child.wait();
            return Err(if canceled { "Canceled" } else { "Caption processing timed out." }.into());
        }
        match child.try_wait() {
            Ok(Some(exit)) if exit.success() => return Ok(()),
            Ok(Some(_)) => return Err(error_tail(&fs::read(log).unwrap_or_default())),
            Ok(None) => {}
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(error.to_string());
            }
        }
        update();
        thread::sleep(Duration::from_millis(250));
    }
}

pub(crate) fn powershell() -> Result<PathBuf, String> {
    let root = env::var_os("SystemRoot").ok_or("Windows system folder is unavailable.")?;
    Ok(PathBuf::from(root).join("System32/WindowsPowerShell/v1.0/powershell.exe"))
}

pub(crate) fn encoded_script(script: &str) -> String {
    STANDARD.encode(script.encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<_>>())
}

#[derive(Deserialize, Serialize)]
pub struct SpeechLanguage {
    pub code: String,
    pub name: String,
}

#[tauri::command]
pub async fn installed_speech_languages() -> Result<Vec<SpeechLanguage>, String> {
    const LIST: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$languages = @([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | ForEach-Object {
    @{code = $_.Culture.Name; name = $_.Culture.DisplayName}
})
ConvertTo-Json -InputObject $languages -Compress | Set-Content -LiteralPath $env:CUTLANE_SPEECH_OUTPUT -Encoding UTF8
"#;
    tauri::async_runtime::spawn_blocking(move || {
        let work = tempfile::tempdir().map_err(str_error)?;
        let output = work.path().join("languages.json");
        wait(
            quiet_cmd(&powershell()?).args(["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
                .arg(encoded_script(LIST)).env("CUTLANE_SPEECH_OUTPUT", &output),
            &work.path().join("languages.log"), &AtomicBool::new(false), Duration::from_secs(20), || {},
        )?;
        let text = fs::read_to_string(output).map_err(str_error)?;
        let mut languages: Vec<SpeechLanguage> = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(str_error)?;
        languages.sort_by(|a, b| a.code.cmp(&b.code));
        languages.dedup_by(|a, b| a.code == b.code);
        Ok(languages)
    }).await.map_err(str_error)?
}

pub fn transcribe_selected(
    app: &tauri::AppHandle, tools: &Ffmpeg, input: &Path, start: f64, seconds: f64,
    allow_empty: bool, language: Option<&str>, stop: &AtomicBool, progress: impl Fn(f64, &str),
) -> Result<Vec<Caption>, String> {
    match language {
        Some("whisper-auto" | "whisper-mixed") => {
            let (config, setup_share) = if let Some(config) = crate::whisper_setup::available(app)? {
                (config, 0.0)
            } else {
                let config = crate::whisper_setup::ensure(app, stop, |value, stage| progress(0.35 * value, stage))?;
                (config, 0.35)
            };
            crate::whisper_speech::transcribe(&config, tools, input, start, seconds,
                language == Some("whisper-mixed"), allow_empty, stop,
                |value, stage| progress(setup_share + (1.0 - setup_share) * value, stage))
        }
        _ => transcribe(tools, input, start, seconds, allow_empty, language, stop, progress),
    }
}

pub fn transcribe(
    tools: &Ffmpeg,
    input: &Path,
    start: f64,
    seconds: f64,
    allow_empty: bool,
    language: Option<&str>,
    stop: &AtomicBool,
    progress: impl Fn(f64, &str),
) -> Result<Vec<Caption>, String> {
    let work = tempfile::tempdir().map_err(str_error)?;
    let wave = work.path().join("sample.wav");
    let output = work.path().join("captions.tsv");
    let state = work.path().join("position.txt");
    let log = work.path().join("child.log");
    let language = language.unwrap_or("");
    if language.len() > 35 || !language.bytes().all(|value| value.is_ascii_alphanumeric() || value == b'-') {
        return Err("Choose a valid Windows speech language.".into());
    }
    let script = encoded_script(RECOGNIZER);
    progress(0.02, "Preparing selected audio");
    wait(
        quiet_cmd(&tools.ffmpeg)
            .args(["-nostdin", "-v", "error", "-ss", &start.to_string(), "-protocol_whitelist", "file,pipe", "-i"])
            .arg(input)
            .args(["-t", &seconds.to_string(), "-map", "0:a:0", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"])
            .arg(&wave),
        &log, stop, Duration::from_secs(180), || {},
    )?;
    let shell = powershell()?;
    progress(0.1, "Transcribing with Windows speech recognition");
    let mut last = 0.1_f64;
    wait(
        quiet_cmd(&shell)
            .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
            .arg(script)
            .env("CUTLANE_SPEECH_WAV", &wave)
            .env("CUTLANE_SPEECH_OUTPUT", &output)
            .env("CUTLANE_SPEECH_STATE", &state)
            .env("CUTLANE_SPEECH_LANGUAGE", language),
        &log, stop, Duration::from_secs_f64((seconds * 3.0).clamp(120.0, 2400.0)),
        || {
            let position = fs::read_to_string(&state).ok().and_then(|value| value.trim().parse::<f64>().ok()).unwrap_or(0.0);
            let next = 0.1 + 0.89 * (position / seconds).clamp(0.0, 1.0);
            if next - last >= 0.005 {
                last = next;
                progress(last, "Transcribing with Windows speech recognition");
            }
        },
    )?;
    let text = fs::read_to_string(output).map_err(str_error)?;
    let captions: Vec<_> = text.lines().take(2000).filter_map(|line| {
        let mut fields = line.splitn(4, '\t');
        let start = fields.next()?.parse::<f64>().ok()?.clamp(0.0, seconds);
        let end = fields.next()?.parse::<f64>().ok()?.clamp(0.0, seconds);
        let text = fields.next()?.trim();
        if !start.is_finite() || !end.is_finite() || end <= start || text.is_empty() {
            return None;
        }
        let words = fields.next().unwrap_or("").split(';').take(150).filter_map(|entry| {
            let mut parts = entry.splitn(3, ':');
            let word_start = parts.next()?.parse::<f64>().ok()?.clamp(start, end);
            let word_end = parts.next()?.parse::<f64>().ok()?.clamp(start, end);
            let word = String::from_utf8(STANDARD.decode(parts.next()?).ok()?).ok()?;
            (word_start.is_finite() && word_end > word_start && !word.trim().is_empty())
                .then_some(CaptionWord { start: word_start, end: word_end, text: word })
        }).collect();
        Some(Caption {
            start, end, text: text.to_owned(), words,
        })
    }).collect();
    if captions.is_empty() && !allow_empty {
        return Err("Windows speech recognition found no captions in the selected audio.".into());
    }
    Ok(captions)
}
