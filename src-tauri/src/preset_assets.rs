use crate::media::{quiet_cmd, str_error};
use std::{env, fs, io::Write, path::PathBuf};
use tauri::{ipc::Response, AppHandle, Manager};
use sha2::{Digest, Sha256};
use std::process::Stdio;

const RELEASES: &str = "https://github.com/motionedits246-max/Cutlane/releases/download/";
const MAX_RECIPE: u64 = 8192;
const MAX_BUNDLE: u64 = MAX_RECIPE * 50;

fn release_tag(shard: &str, file: &str) -> Option<&'static str> {
    match (shard, file == "catalog.json") {
        ("catalog", true) => Some("presets-v5"),
        ("text", false) => Some("presets-v5-text"),
        ("effect", false) => Some("presets-v5-effect"),
        ("transition", false) => Some("presets-v5-transition"),
        ("animation", false) => Some("presets-v5-animation"),
        ("filter", false) => Some("presets-v5-filter"),
        _ => None,
    }
}

fn hashed_name(file: &str, prefix: &str, suffix: &str) -> bool {
    file.strip_prefix(prefix).and_then(|name| name.strip_suffix(suffix)).is_some_and(|hash| {
        hash.len() == 64 && hash.bytes().all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
    })
}

#[tauri::command]
pub async fn preset_asset(app: AppHandle, shard: String, file: String, offset: Option<u64>, length: Option<u64>) -> Result<Response, String> {
    let offline = crate::editor::offline_flag(&app)?;
    if offline.is_file() { return Err("Downloads are disabled in Local-only mode.".into()); }
    let tag = release_tag(&shard, &file).ok_or("Invalid preset release.")?;
    let (limit, range) = match (offset, length) {
        (None, None) if file == "catalog.json" => (1_500_000, None),
        (None, None) if hashed_name(&file, "atlas-", ".webp") => (4_000_000, None),
        (Some(start), Some(count)) if hashed_name(&file, "recipes-", ".bin") &&
            (1..=MAX_RECIPE).contains(&count) && start <= MAX_BUNDLE - count =>
        {
            (MAX_BUNDLE, Some((start, start + count)))
        }
        _ => return Err("Invalid preset asset request.".into()),
    };
    download(offline, format!("{RELEASES}{tag}/{file}"), limit, range).await.map(Response::new)
}

const FONT_ROOT: &str = "https://raw.githubusercontent.com/google/fonts/1179807583d55291a13604e30b6affd988d08bb4/ofl/";

#[tauri::command]
pub async fn google_font(app: AppHandle, id: String) -> Result<Response, String> {
    let (file, digest) = match id.as_str() {
        "inter" => ("inter/Inter%5Bopsz%2Cwght%5D.ttf", "29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031"),
        "dm-sans" => ("dmsans/DMSans%5Bopsz%2Cwght%5D.ttf", "8cd08d97e89c24d0aa92edd2f0f4c8ee6195eee9b7c9f154865a58b02f0c1c0d"),
        "dm-serif-text" => ("dmseriftext/DMSerifText-Regular.ttf", "94b5fa7bac0f406cb3149512037f37ea21b55cecd732c3fd3a076260441399cd"),
        "space-grotesk" => ("spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf", "acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72"),
        "noto-sans-devanagari" => ("notosansdevanagari/NotoSansDevanagari%5Bwdth%2Cwght%5D.ttf", "14ec4af41f27482216d1c2229f417ff9b1425e1babb014e57d1d40d03229853e"),
        "noto-sans-arabic" => ("notosansarabic/NotoSansArabic%5Bwdth%2Cwght%5D.ttf", "63111b5b2e074dd48cc67692e0a2726d86ee94c1c37fe8598257b7b4e87e869e"),
        _ => return Err("Choose a font from the Google Fonts catalog.".into()),
    };
    let offline = crate::editor::offline_flag(&app)?;
    let data = download(offline, format!("{FONT_ROOT}{file}"), 4 * 1024 * 1024, None).await?;
    let actual: String = Sha256::digest(&data).iter().map(|byte| format!("{byte:02x}")).collect();
    if actual != digest {
        return Err("The downloaded font did not match its catalog checksum.".into());
    }
    Ok(Response::new(data))
}

#[tauri::command]
pub async fn vision_model(app: AppHandle, id: String) -> Result<Response, String> {
    let (remote, name, digest, limit) = match id.as_str() {
        "faces" => ("face_landmarker/face_landmarker/float16/1/face_landmarker.task", "face-landmarker.task",
            "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff", 4_000_000),
        "point-mask" => ("interactive_segmenter/magic_touch/float32/1/magic_touch.tflite", "magic-touch.tflite",
            "e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25", 8_000_000),
        "screens" => ("object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite", "efficientdet-lite0.tflite",
            "0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb", 5_000_000),
        _ => return Err("Unknown local vision model.".into()),
    };
    let location = cached_vision(&app, format!("https://storage.googleapis.com/mediapipe-models/{remote}"), name, digest, limit).await?;
    Ok(Response::new(fs::read(location).map_err(str_error)?))
}

#[tauri::command]
pub async fn onnx_vision_model(app: AppHandle, id: String) -> Result<PathBuf, String> {
    let (remote, name, digest, limit) = match id.as_str() {
        "identity" => ("opencv/face_recognition_sface/resolve/main/face_recognition_sface_2021dec_int8.onnx", "sface-int8.onnx",
            "2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a", 11_000_000),
        "plates" => ("opencv/license_plate_detection_yunet/resolve/main/license_plate_detection_lpd_yunet_2023mar.onnx", "yunet-plates.onnx",
            "6d4978a7b6d25514d5e24811b82bfb511d166bdd8ca3b03aa63c1623d4d039c7", 5_000_000),
        "repair" => ("edgetools/lama/resolve/main/lama_fp32.onnx", "lama-inpaint.onnx",
            "1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6", 220_000_000),
        _ => return Err("Unknown local vision model.".into()),
    };
    let location = cached_vision(&app, format!("https://huggingface.co/{remote}"), name, digest, limit).await?;
    crate::editor::allow(&app, &location)?;
    Ok(location)
}

async fn cached_vision(app: &AppHandle, url: String, name: &str, digest: &str, limit: u64) -> Result<PathBuf, String> {
    let folder = app.path().app_local_data_dir().map_err(str_error)?.join("vision-models");
    let location = folder.join(name);
    let verify = |bytes: &[u8]| {
        let hash: String = Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect();
        hash == digest
    };
    if fs::metadata(&location).is_ok_and(|info| info.len() > 0 && info.len() <= limit) {
        if let Ok(data) = fs::read(&location) {
            if verify(&data) { return Ok(location); }
        }
    }
    let offline = crate::editor::offline_flag(app)?;
    if offline.is_file() { return Err("The model is missing. Turn off Local-only mode to download it once.".into()); }
    let data = download(offline, url, limit, None).await
        .map_err(|error| format!("Could not download the local vision model. {error}"))?;
    if !verify(&data) { return Err("The vision model did not match its checksum.".into()); }
    fs::create_dir_all(&folder).map_err(str_error)?;
    let mut pending = tempfile::NamedTempFile::new_in(folder).map_err(str_error)?;
    pending.write_all(&data).map_err(str_error)?;
    pending.persist(&location).map_err(str_error)?;
    Ok(location)
}

async fn download(offline: PathBuf, url: String, limit: u64, range: Option<(u64, u64)>) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let system = env::var_os("SystemRoot").ok_or("Windows system folder is unavailable.")?;
        let curl = PathBuf::from(system).join("System32").join("curl.exe");
        let work = tempfile::tempdir().map_err(str_error)?;
        let output = work.path().join("asset");
        let mut command = quiet_cmd(&curl);
        command.args(["-q", "--fail", "--silent", "--show-error", "--location", "--max-redirs", "4",
            "--proto", "=https", "--proto-redir", "=https", "--connect-timeout", "8", "--max-time",
            if limit > 20_000_000 {"180"} else {"30"}, "--max-filesize"])
            .arg(limit.to_string())
            .args(["--write-out", "%{http_code}", "--output"])
            .arg(&output);
        if let Some((start, end)) = range {
            command.arg("--range").arg(format!("{start}-{}", end - 1));
        }
        if offline.is_file() { return Err("Downloads are disabled in Local-only mode.".into()); }
        let mut child = command.arg(url)
            .stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()
            .map_err(|error| format!("Could not start the Windows downloader. {error}"))?;
        while child.try_wait().map_err(str_error)?.is_none() {
            if offline.is_file() {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Local-only mode stopped the download.".into());
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        let result = child.wait_with_output().map_err(str_error)?;
        if offline.is_file() { return Err("Local-only mode stopped the download.".into()); }
        if !result.status.success() {
            return Err(format!("Download failed. {}", String::from_utf8_lossy(&result.stderr).trim()));
        }
        let size = fs::metadata(&output).map_err(str_error)?.len();
        if size == 0 || size > limit {
            return Err("Unexpected download size.".into());
        }
        let data = fs::read(output).map_err(str_error)?;
        match (range, result.stdout.as_slice()) {
            (None, b"200") => Ok(data),
            (Some((start, end)), b"206") if size == end - start => Ok(data),
            (Some((start, end)), b"200") if size >= end => Ok(data[start as usize..end as usize].to_vec()),
            _ => Err("GitHub returned an unexpected download response.".into()),
        }
    }).await.map_err(str_error)?
}
