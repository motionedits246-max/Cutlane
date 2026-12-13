use crate::editor::offline_flag;
use crate::media::{check_disk_space, quiet_cmd, str_error};
use crate::speech::{encoded_script, powershell, wait};
use crate::whisper_speech::{self, Whisper};
use reqwest::{redirect, Client};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};
use tempfile::NamedTempFile;

type Result<T> = std::result::Result<T, String>;

struct Download {
    label: &'static str,
    url: &'static str,
    bytes: u64,
    sha256: &'static str,
}

const ENGINE: Download = Download {
    label: "speech engine",
    url: "https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.3/whisper-bin-x64.zip",
    bytes: 3_968_674,
    sha256: "d824b1e37599f882b396e73f1ee0bfd5d0529f700314c48311dcbd00b803321d",
};
const RUNTIME: Download = Download {
    label: "Windows speech runtime",
    url: "https://download.microsoft.com/download/4/7/c/47c6134b-d61f-4024-83bd-b9c9ea951c25/Microsoft.VCLibs.x64.14.00.Desktop.appx",
    bytes: 6_764_349,
    sha256: "b56a9101f706f9d95f815f5b7fa6efbac972e86573d378b96a07cff5540c5961",
};
const MODEL: Download = Download {
    label: "speech model",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/fb5ed9369c26eaf08392504d8446da431e0fffb9/ggml-base.bin",
    bytes: 147_951_465,
    sha256: "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe",
};

const ENGINE_FOLDER: &str = "engine-v1.8.3-x64";
const ENGINE_FILES: &[&str] = &["whisper-cli.exe", "whisper.dll", "ggml.dll", "ggml-base.dll", "ggml-cpu.dll"];
const RUNTIME_FILES: &[&str] = &["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll", "vcomp140.dll"];

struct Installation {
    folder: PathBuf,
    engine: PathBuf,
    model: PathBuf,
}

impl Installation {
    fn new(app: &AppHandle) -> Result<Self> {
        let folder = app.path().app_local_data_dir().map_err(str_error)?.join("whisper");
        Ok(Self {
            engine: folder.join(ENGINE_FOLDER),
            model: folder.join("ggml-base.bin"),
            folder,
        })
    }

    fn has_engine(&self) -> bool {
        ENGINE_FILES.iter().chain(RUNTIME_FILES).all(|name| {
            fs::metadata(self.engine.join(name)).is_ok_and(|file| file.is_file() && file.len() > 0)
        })
    }

    fn has_model(&self) -> bool {
        fs::metadata(&self.model).is_ok_and(|file| file.is_file() && file.len() == MODEL.bytes)
    }

    fn ready(&self) -> Option<Whisper> {
        (self.has_engine() && self.has_model()).then(|| Whisper {
            executable: self.engine.join("whisper-cli.exe"),
            model: self.model.clone(),
        })
    }
}

pub(crate) fn available(app: &AppHandle) -> Result<Option<Whisper>> {
    if let Some(config) = whisper_speech::configured(app) {
        return Ok(Some(config));
    }
    Ok(Installation::new(app)?.ready())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WhisperStatus {
    ready: bool,
    model_bytes: u64,
    download_bytes: u64,
}

#[tauri::command]
pub fn whisper_status(app: AppHandle) -> Result<WhisperStatus> {
    if let Some(config) = available(&app)? {
        return Ok(WhisperStatus {
            ready: true,
            model_bytes: fs::metadata(config.model).map_err(str_error)?.len(),
            download_bytes: 0,
        });
    }
    let install = Installation::new(&app)?;
    Ok(WhisperStatus {
        ready: false,
        model_bytes: MODEL.bytes,
        download_bytes: if install.has_model() { 0 } else { MODEL.bytes }
            + if install.has_engine() { 0 } else { ENGINE.bytes + RUNTIME.bytes },
    })
}

fn check_online(offline: &Path, stop: &AtomicBool) -> Result<()> {
    if stop.load(Ordering::Relaxed) {
        return Err("Canceled".into());
    }
    if offline.is_file() {
        return Err("Speech setup needs a one-time download. Turn off Local-only mode in Settings and try again.".into());
    }
    Ok(())
}

fn client() -> Result<Client> {
    Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(1800))
        .redirect(redirect::Policy::custom(|attempt| {
            let url = attempt.url();
            let allowed = matches!(url.host_str(), Some(
                "github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com"
                | "download.microsoft.com" | "huggingface.co" | "us.aws.cdn.hf.co"
                | "eu.aws.cdn.hf.co" | "cas-bridge.xethub.hf.co" | "cdn-lfs.huggingface.co"
                | "cdn-lfs-us-1.huggingface.co"
            ));
            if allowed && url.scheme() == "https" && url.port_or_known_default() == Some(443)
                && attempt.previous().len() < 8
            {
                attempt.follow()
            } else {
                attempt.error("Unexpected speech download redirect")
            }
        }))
        .build()
        .map_err(str_error)
}

async fn download(
    client: &Client,
    part: &Download,
    folder: &Path,
    offline: &Path,
    stop: &AtomicBool,
    report: impl Fn(u64, &str),
) -> Result<NamedTempFile> {
    let network_error = |error: reqwest::Error| {
        format!("Could not download the {}. {}", part.label, error.without_url())
    };
    let report_bytes = |received: u64| {
        report(received, &format!(
            "Downloading {} · {}% ({:.1} / {:.1} MB)",
            part.label, received * 100 / part.bytes, received as f64 / 1_000_000.0,
            part.bytes as f64 / 1_000_000.0,
        ));
    };
    check_online(offline, stop)?;
    let mut pending = NamedTempFile::new_in(folder).map_err(str_error)?;
    let mut digest = Sha256::new();
    let mut received = 0;
    report_bytes(received);
    let response = client.get(part.url).send().await;
    check_online(offline, stop)?;
    let mut response = response.and_then(|response| response.error_for_status()).map_err(network_error)?;
    let invalid = || format!("The {} download failed verification. Try generating captions again.", part.label);
    if response.content_length().is_some_and(|size| size != part.bytes) {
        return Err(invalid());
    }
    let mut last_report = Instant::now();
    loop {
        check_online(offline, stop)?;
        let chunk = response.chunk().await;
        check_online(offline, stop)?;
        let Some(chunk) = chunk.map_err(network_error)? else { break };
        received += chunk.len() as u64;
        if received > part.bytes {
            return Err(invalid());
        }
        pending.write_all(&chunk).map_err(str_error)?;
        digest.update(&chunk);
        if received < part.bytes && last_report.elapsed() >= Duration::from_millis(180) {
            report_bytes(received);
            last_report = Instant::now();
        }
    }
    let hash: String = digest.finalize().iter().map(|byte| format!("{byte:02x}")).collect();
    if received != part.bytes || hash != part.sha256 {
        return Err(invalid());
    }
    pending.as_file().sync_all().map_err(str_error)?;
    report_bytes(received);
    Ok(pending)
}

fn unpack(
    archive: &Path,
    target: &Path,
    prefix: &str,
    files: &[&str],
    log: &Path,
    stop: &AtomicBool,
) -> Result<()> {
    const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($env:CUTLANE_SPEECH_ARCHIVE)
try {
    foreach ($name in $env:CUTLANE_SPEECH_FILES.Split('|')) {
        $entry = $zip.GetEntry($env:CUTLANE_SPEECH_PREFIX + $name)
        if ($null -eq $entry) { throw "Speech package is missing $name." }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $env:CUTLANE_SPEECH_FOLDER $name))
    }
} finally {
    $zip.Dispose()
}
"#;
    wait(
        quiet_cmd(&powershell()?)
            .args(["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
            .arg(encoded_script(SCRIPT))
            .env("CUTLANE_SPEECH_ARCHIVE", archive)
            .env("CUTLANE_SPEECH_FOLDER", target)
            .env("CUTLANE_SPEECH_PREFIX", prefix)
            .env("CUTLANE_SPEECH_FILES", files.join("|")),
        log, stop, Duration::from_secs(40), || {},
    )
}

pub(crate) fn ensure(app: &AppHandle, stop: &AtomicBool, report: impl Fn(f64, &str)) -> Result<Whisper> {
    ensure_installation(Installation::new(app)?, &offline_flag(app)?, stop, report)
}

fn ensure_installation(
    install: Installation,
    offline: &Path,
    stop: &AtomicBool,
    report: impl Fn(f64, &str),
) -> Result<Whisper> {
    if !cfg!(target_arch = "x86_64") {
        return Err("Automatic caption setup requires the 64-bit Windows edition of Cutlane.".into());
    }
    check_online(offline, stop)?;
    fs::create_dir_all(&install.folder).map_err(str_error)?;
    let lock = fs::OpenOptions::new().read(true).write(true).create(true).truncate(false)
        .open(install.folder.join("setup.lock")).map_err(str_error)?;
    loop {
        check_online(offline, stop)?;
        match lock.try_lock() {
            Ok(()) => break,
            Err(fs::TryLockError::WouldBlock) => thread::sleep(Duration::from_millis(200)),
            Err(fs::TryLockError::Error(error)) => return Err(str_error(error)),
        }
    }
    if let Some(config) = install.ready() {
        return Ok(config);
    }
    let needs_engine = !install.has_engine();
    let needs_model = !install.has_model();
    let engine_bytes = ENGINE.bytes + RUNTIME.bytes;
    let total = if needs_engine { engine_bytes } else { 0 } + if needs_model { MODEL.bytes } else { 0 };
    check_disk_space(&install.folder, total + if needs_engine { 32_000_000 } else { 0 })?;
    let client = client()?;
    let fetch = |part, prior| {
        tauri::async_runtime::block_on(download(&client, part, &install.folder, offline, stop, |bytes, stage| {
            report((prior + bytes) as f64 / total as f64, stage);
        }))
    };
    if needs_engine {
        let engine = fetch(&ENGINE, 0)?.into_temp_path();
        let runtime = fetch(&RUNTIME, ENGINE.bytes)?.into_temp_path();
        report(engine_bytes as f64 / total as f64, "Preparing the speech engine");
        let staging = tempfile::tempdir_in(&install.folder).map_err(str_error)?;
        let log = NamedTempFile::new_in(&install.folder).map_err(str_error)?.into_temp_path();
        unpack(&engine, staging.path(), "Release/", ENGINE_FILES, &log, stop)?;
        unpack(&runtime, staging.path(), "", RUNTIME_FILES, &log, stop)?;
        wait(
            quiet_cmd(&staging.path().join("whisper-cli.exe"))
                .arg("--help").current_dir(staging.path()),
            &log, stop, Duration::from_secs(15), || {},
        ).map_err(|error| if error == "Canceled" { error } else {
            format!("The speech engine could not start on this PC. {error}").trim_end().to_string()
        })?;
        check_online(offline, stop)?;
        if install.engine.is_dir() {
            fs::remove_dir_all(&install.engine).map_err(str_error)?;
        }
        fs::rename(staging.path(), &install.engine).map_err(str_error)?;
    }
    if needs_model {
        let model = fetch(&MODEL, if needs_engine { engine_bytes } else { 0 })?;
        check_online(offline, stop)?;
        model.persist(&install.model).map_err(str_error)?;
    }
    report(1.0, "Speech setup complete");
    install.ready().ok_or_else(|| "Could not finish speech setup.".into())
}

#[cfg(all(test, target_arch = "x86_64"))]
mod tests {
    use super::*;
    use crate::media::Ffmpeg;

    #[test]
    #[ignore = "downloads the speech runtime and multilingual model"]
    fn installs_and_transcribes_windows_sample() {
        let work = tempfile::tempdir().unwrap();
        let folder = work.path().join("whisper");
        let offline = work.path().join("offline");
        let sample = PathBuf::from(std::env::var_os("CUTLANE_WHISPER_SMOKE_WAV").unwrap());
        let tools = PathBuf::from(std::env::var_os("CUTLANE_FFMPEG_DIR").unwrap());
        let install = Installation {
            engine: folder.join(ENGINE_FOLDER),
            model: folder.join("ggml-base.bin"),
            folder,
        };
        let stop = AtomicBool::new(false);
        let config = ensure_installation(install, &offline, &stop, |_, stage| println!("{stage}")).unwrap();
        fs::write(&offline, b"on").unwrap();
        let cues = whisper_speech::transcribe(
            &config,
            &Ffmpeg { ffmpeg: tools.join("ffmpeg.exe"), ffprobe: tools.join("ffprobe.exe") },
            &sample,
            0.0,
            11.0,
            false,
            false,
            &stop,
            |_, stage| println!("{stage}"),
        ).unwrap();
        assert!(cues.iter().all(|cue| 0.0 <= cue.start && cue.start < cue.end && cue.end <= 11.0));
        let text = cues.iter().map(|cue| cue.text.as_str()).collect::<Vec<_>>().join(" ").to_lowercase();
        assert!(text.contains("fellow") && text.contains("americans"), "{text}");
    }
}
