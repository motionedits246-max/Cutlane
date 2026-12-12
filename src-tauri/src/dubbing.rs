use crate::media::{quiet_cmd, str_error, Asset, Ffmpeg};
use crate::speech::{encoded_script, powershell, wait};
use serde::{Deserialize, Serialize};
use std::{fs, path::Path, sync::atomic::AtomicBool, time::Duration};

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize, Serialize)]
pub struct Voice {
    name: String,
    language: String,
}

#[derive(Deserialize, Serialize)]
pub struct DubCue {
    text: String,
    seconds: f64,
}

const LIST_VOICES: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voices = @($synth.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
        @{name = $_.VoiceInfo.Name; language = $_.VoiceInfo.Culture.Name}
    })
    ConvertTo-Json -InputObject $voices -Compress | Set-Content -LiteralPath $env:CUTLANE_DUB_OUTPUT -Encoding UTF8
} finally {
    $synth.Dispose()
}
"#;

// Caption text and voice names are read as data. Speak uses plain text.
const SYNTHESIZE: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$request = Get-Content -LiteralPath $env:CUTLANE_DUB_INPUT -Encoding UTF8 -Raw | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $synth.SelectVoice([string]$request.voice)
    for ($i = 0; $i -lt $request.cues.Count; $i++) {
        $path = Join-Path -Path $env:CUTLANE_DUB_OUTPUT -ChildPath "$i.wav"
        $synth.SetOutputToWaveFile($path)
        $synth.Speak([string]$request.cues[$i].text)
        $synth.SetOutputToNull()
    }
} finally {
    $synth.Dispose()
}
"#;

#[tauri::command]
pub async fn installed_dub_voices() -> Result<Vec<Voice>> {
    tauri::async_runtime::spawn_blocking(move || {
        let work = tempfile::tempdir().map_err(str_error)?;
        let output = work.path().join("voices.json");
        wait(quiet_cmd(&powershell()?)
            .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
            .arg(encoded_script(LIST_VOICES)).env("CUTLANE_DUB_OUTPUT", &output),
            &work.path().join("voices.log"), &AtomicBool::new(false), Duration::from_secs(20), || {})?;
        let text = fs::read_to_string(output).map_err(str_error)?;
        let mut voices: Vec<Voice> = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(str_error)?;
        voices.sort_by(|a, b| (&a.language, &a.name).cmp(&(&b.language, &b.name)));
        voices.dedup_by(|a, b| a.name == b.name && a.language == b.language);
        Ok(voices)
    }).await.map_err(str_error)?
}

fn wave_duration(tools: &Ffmpeg, wave: &Path) -> Result<f64> {
    let probe = quiet_cmd(&tools.ffprobe)
        .args(["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1"])
        .arg(wave)
        .output()
        .map_err(str_error)?;
    if !probe.status.success() {
        return Err(crate::media::error_tail(&probe.stderr));
    }
    String::from_utf8_lossy(&probe.stdout).trim().parse::<f64>().ok()
        .filter(|duration| duration.is_finite() && *duration > 0.0)
        .ok_or_else(|| "The voice produced no readable audio.".into())
}

fn fit_filter(duration: f64, seconds: f64) -> Result<String> {
    let speed = duration / seconds;
    if speed > 1.8 {
        return Err("The speech is too long for this cue. Shorten the text or extend the cue.".into());
    }
    // Leave a little room for the time-stretch filter's frame rounding.
    let tempo = if speed > 1.0 { (speed * 1.025).min(2.0) } else { 1.0 };
    Ok(format!("atempo={tempo:.8},apad,atrim=duration={seconds:.8}"))
}

pub fn render(tools: &Ffmpeg, voice: String, cues: Vec<DubCue>, destination: &Path, cache: &Path) -> Result<Vec<Asset>> {
    if voice.trim().is_empty() || voice.len() > 256 || cues.is_empty() || cues.len() > 48 ||
        cues.iter().any(|cue| cue.text.trim().is_empty() || cue.text.encode_utf16().count() > 500 ||
            !cue.seconds.is_finite() || !(0.2..=30.0).contains(&cue.seconds))
    {
        return Err("Select 1 to 48 captions, each 0.2 to 30 seconds long with up to 500 characters.".into());
    }
    let work = tempfile::tempdir().map_err(str_error)?;
    let input = work.path().join("cue-text.json");
    fs::write(&input, serde_json::to_vec(&serde_json::json!({ "voice": voice, "cues": &cues })).map_err(str_error)?)
        .map_err(str_error)?;
    let stop = AtomicBool::new(false);
    wait(quiet_cmd(&powershell()?)
        .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
        .arg(encoded_script(SYNTHESIZE))
        .env("CUTLANE_DUB_INPUT", &input).env("CUTLANE_DUB_OUTPUT", work.path()),
        &work.path().join("speech.log"), &stop, Duration::from_secs(180), || {})?;

    let output = tempfile::Builder::new().prefix("dub-").tempdir_in(destination).map_err(str_error)?;
    let mut assets = Vec::with_capacity(cues.len());
    for (index, cue) in cues.iter().enumerate() {
        let spoken = work.path().join(format!("{index}.wav"));
        let id = uuid::Uuid::new_v4().to_string();
        let path = output.path().join(format!("Cue {:02}.wav", index + 1));
        let duration = wave_duration(tools, &spoken)?;
        let filter = fit_filter(duration, cue.seconds).map_err(|error| format!("Cue {}. {error}", index + 1))?;
        wait(quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-nostdin", "-y", "-i"]).arg(&spoken)
            .args(["-af", &filter, "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "1"]).arg(&path),
            &work.path().join("fit.log"), &stop, Duration::from_secs(15), || {})?;
        assets.push(tools.probe(&path, id, cache)?);
    }
    let _ = output.keep();
    Ok(assets)
}

#[cfg(test)]
mod tests {
    use super::fit_filter;

    #[test]
    fn pads_short_cues_and_caps_time_stretch() {
        assert!(fit_filter(0.8, 1.0).unwrap().starts_with("atempo=1.00000000"));
        assert!(fit_filter(1.6, 1.0).unwrap().starts_with("atempo=1.64000000"));
        assert!(fit_filter(2.0, 1.0).is_err());
    }
}
