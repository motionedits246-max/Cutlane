use crate::media::{
    audio_stem_targets, error_tail, export_with_options, quiet_cmd, str_error, title_frame_plan_for_export, title_stage::TitleStage, Asset, AssetOrganization, DeliveryExtras, ExportFormat,
    ExportOptions, ExportRange, Ffmpeg, MediaBin, Project, TitleFramePlan,
};
use crate::project_file::{self, ProjectDocument, SavedHistory};
use crate::media::shared_media::{self, hash_media};
use crate::review_share::{ReviewLinks, ReviewNote, ReviewShare};
use rfd::FileDialog;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    Arc, Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};

type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
pub struct EditorJobs(
    Mutex<HashMap<String, Arc<AtomicBool>>>,
    Mutex<VecDeque<(String, PathBuf)>>,
    Mutex<HashMap<String, (PathBuf, ExportFormat)>>,
    Mutex<()>,
);

fn remember_output(app: &AppHandle, id: &str, path: &Path) {
    if let Ok(mut outputs) = app.state::<EditorJobs>().1.lock() {
        outputs.push_front((id.into(), path.to_owned()));
        outputs.truncate(30);
    }
}

fn completed_file(app: &AppHandle, id: &str) -> Result<PathBuf> {
    let path = app.state::<EditorJobs>().1.lock().map_err(str_error)?.iter()
        .find(|(job, _)| job == id).map(|(_, path)| path.clone())
        .ok_or("This export is no longer in the current session.")?;
    if !path.is_file() { return Err("Choose a finished export file that still exists.".into()); }
    Ok(path)
}

#[tauri::command]
pub fn open_export_output(app: AppHandle, id: String, folder: bool) -> Result<()> {
    let outputs = app.state::<EditorJobs>();
    let outputs = outputs.1.lock().map_err(str_error)?;
    let (_, path) = outputs.iter().find(|(job, _)| *job == id)
        .ok_or("This export is no longer in the current session.")?;
    let path = if folder && !path.is_dir() { path.parent().ok_or("The export folder is unavailable.")? } else { path };
    if !path.exists() { return Err("The exported file or folder has moved.".into()); }
    quiet_cmd(Path::new("explorer.exe")).arg(path).spawn().map_err(str_error)?;
    Ok(())
}

#[tauri::command]
pub async fn copy_export_for_sharing(app: AppHandle, id: String) -> Result<()> {
    let path = completed_file(&app, &id)?;
    worker(move || copy_file_to_clipboard(&path)).await
}

#[tauri::command]
pub async fn preview_export_output(app: AppHandle, id: String) -> Result<Asset> {
    let path = completed_file(&app, &id)?;
    worker(move || {
        let media_cache = cache(&app)?;
        let tools = ffmpeg(&app);
        let mut asset = tools.probe(&path, uuid::Uuid::new_v4().to_string(), &media_cache)?;
        if tools.export_needs_preview_proxy(&asset) { asset.proxy = Some(tools.proxy(&asset, &media_cache)?); }
        allow_asset(&app, &asset);
        Ok(asset)
    }).await
}

#[tauri::command]
pub async fn publish_youtube(
    app: AppHandle, id: String, options: crate::youtube_publish::Options,
) -> Result<Option<crate::youtube_publish::PublishedVideo>> {
    let path = completed_file(&app, &id)?;
    worker(move || {
        let jobs = app.state::<EditorJobs>();
        let _publishing = jobs.3.try_lock().map_err(|_| "A YouTube upload is already in progress.")?;
        let allow_network = || {
            if offline_flag(&app)?.is_file() { return Err("Turn off local-only mode to upload to YouTube.".into()); }
            Ok(())
        };
        allow_network()?;
        let Some(client) = FileDialog::new().add_filter("Google Desktop OAuth client", &["json"]).pick_file() else { return Ok(None); };
        crate::youtube_publish::publish(&path, &client, &options, |url| {
            quiet_cmd(Path::new("explorer.exe")).arg(url.as_str()).spawn().map_err(str_error)?;
            Ok(())
        }, allow_network).map(Some)
    }).await
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SocialJob {
    id: String,
    provider: crate::social_publish::Provider,
    title: String,
    state: &'static str,
    publish_at: Option<String>,
    detail: Option<String>,
}

#[derive(Default)]
pub struct SocialQueue(Mutex<VecDeque<(SocialJob, Arc<AtomicBool>)>>);

fn require_online(app: &AppHandle) -> Result<()> {
    if offline_flag(app)?.is_file() {
        return Err("Turn off local-only mode before using direct publishing.".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn social_creator(
    app: AppHandle, provider: crate::social_publish::Provider, access_token: String,
) -> Result<crate::social_publish::Creator> {
    require_online(&app)?;
    worker(move || crate::social_publish::creator(provider, access_token.trim())).await
}

#[tauri::command]
pub fn social_publish_jobs(queue: State<'_, SocialQueue>) -> Result<Vec<SocialJob>> {
    Ok(queue.0.lock().map_err(str_error)?.iter().map(|(job, _)| job.clone()).collect())
}

#[tauri::command]
pub fn cancel_social_job(queue: State<'_, SocialQueue>, id: String) -> Result<()> {
    let mut jobs = queue.0.lock().map_err(str_error)?;
    let (job, canceled) = jobs.iter_mut().find(|(job, _)| job.id == id).ok_or("This post is no longer in the queue.")?;
    if job.state != "scheduled" {
        return Err("Only posts that are waiting for their scheduled time can be canceled.".into());
    }
    canceled.store(true, Ordering::Release);
    job.state = "canceled";
    Ok(())
}

#[tauri::command]
pub async fn start_social_post(app: AppHandle, id: String, post: crate::social_publish::Post) -> Result<String> {
    require_online(&app)?;
    let at = post.validate()?;
    let path = completed_file(&app, &id)?;
    let (file, bytes) = crate::social_publish::open_export(&path)?;
    let seconds = {
        let tools = ffmpeg(&app);
        worker(move || {
            let probe = quiet_cmd(&tools.ffprobe).args(["-v", "error", "-show_entries", "format=duration",
                "-of", "default=nk=1:nw=1"]).arg(&path).output().map_err(str_error)?;
            let value = std::str::from_utf8(&probe.stdout).ok().and_then(|text| text.trim().parse::<f64>().ok());
            value.filter(|seconds| probe.status.success() && seconds.is_finite() && *seconds > 0.0)
                .ok_or_else(|| "Could not read the duration of the finished export.".into())
        }).await?
    };
    let queue = app.state::<SocialQueue>();
    let mut jobs = queue.0.lock().map_err(str_error)?;
    jobs.retain(|(job, _)| job.state != "canceled");
    if jobs.iter().filter(|(job, _)| matches!(job.state, "scheduled" | "publishing")).count() >= 8 {
        return Err("Wait for a publishing job to finish before adding another.".into());
    }
    if jobs.len() >= 30 {
        if let Some(index) = jobs.iter().rposition(|(job, _)| !matches!(job.state, "scheduled" | "publishing")) {
            jobs.remove(index);
        }
    }
    let job_id = uuid::Uuid::new_v4().to_string();
    let canceled = Arc::new(AtomicBool::new(false));
    jobs.push_front((SocialJob {
        id: job_id.clone(), provider: post.provider, title: post.title.clone(),
        state: if at.is_some() { "scheduled" } else { "publishing" }, publish_at: post.publish_at.clone(), detail: None,
    }, canceled.clone()));
    drop(jobs);
    let task_id = job_id.clone();
    std::thread::spawn(move || {
        if let Some(at) = at {
            while time::OffsetDateTime::now_utc() < at {
                if canceled.load(Ordering::Acquire) { return; }
                std::thread::sleep(std::time::Duration::from_secs(1));
            }
            let queue = app.state::<SocialQueue>();
            let Ok(mut jobs) = queue.0.lock() else { return; };
            let Some((job, _)) = jobs.iter_mut().find(|(job, _)| job.id == task_id) else { return; };
            if job.state != "scheduled" || canceled.load(Ordering::Acquire) { return; }
            job.state = "publishing";
        }
        let result = require_online(&app).and_then(|_| crate::social_publish::send_post(&post, file, bytes, seconds));
        let queue = app.state::<SocialQueue>();
        if let Ok(mut jobs) = queue.0.lock() {
            if let Some((job, _)) = jobs.iter_mut().find(|(job, _)| job.id == task_id) {
                match result {
                    Ok(id) => { job.state = "published"; job.detail = Some(format!("{} post ID {id}", job.provider.label())); }
                    Err(error) => { job.state = "failed"; job.detail = Some(error); }
                }
            }
        };
    });
    Ok(job_id)
}

#[tauri::command]
pub async fn start_review_share(app: AppHandle, id: String, address: String) -> Result<ReviewLinks> {
    let address: std::net::Ipv4Addr = address.trim().parse().map_err(|_| "Enter a private IPv4 address for this computer.")?;
    let octets = address.octets();
    let private_tailnet = octets[0] == 100 && (64..=127).contains(&octets[1]);
    if !address.is_loopback() && !address.is_private() && !private_tailnet {
        return Err("Choose a loopback, private LAN or Tailscale address.".into());
    }
    if !address.is_loopback() && offline_flag(&app)?.is_file() { return Err("Local-only mode restricts review links to this computer.".into()); }
    let path = completed_file(&app, &id)?;
    worker(move || {
        if app.state::<ReviewShare>().is_active() { return Err("Stop the current review link before creating another.".into()); }
        let media_cache = cache(&app)?;
        let files = tempfile::Builder::new().prefix("review-").tempdir_in(&media_cache).map_err(str_error)?;
        let tools = ffmpeg(&app);
        let asset = tools.probe(&path, uuid::Uuid::new_v4().to_string(), &media_cache)?;
        if asset.kind != "video" || asset.duration <= 0.0 { return Err("Choose a finished video export for review.".into()); }
        tools.review_copy(&asset, &files.path().join("preview.mp4"))?;
        if !address.is_loopback() && offline_flag(&app)?.is_file() { return Err("Local-only mode now restricts sharing.".into()); }
        let shares = app.state::<ReviewShare>();
        shares.start(address, files, asset.duration, asset.name)
    }).await
}

#[tauri::command]
pub fn review_share_notes(share: State<'_, ReviewShare>) -> Result<Vec<ReviewNote>> { share.notes() }

#[tauri::command]
pub fn stop_review_share(share: State<'_, ReviewShare>) { share.stop(); }

#[cfg(windows)]
fn copy_file_to_clipboard(path: &Path) -> Result<()> {
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::{copy_nonoverlapping, null_mut};

    #[link(name = "user32")]
    extern "system" {
        fn OpenClipboard(owner: *mut c_void) -> i32;
        fn EmptyClipboard() -> i32;
        fn SetClipboardData(format: u32, memory: *mut c_void) -> *mut c_void;
        fn GetClipboardData(format: u32) -> *mut c_void;
        fn CloseClipboard() -> i32;
        fn CreateWindowExW(ex: u32, class: *const u16, title: *const u16, style: u32, x: i32, y: i32,
            width: i32, height: i32, parent: *mut c_void, menu: *mut c_void, instance: *mut c_void, data: *mut c_void) -> *mut c_void;
        fn DestroyWindow(window: *mut c_void) -> i32;
    }
    #[link(name = "shell32")]
    extern "system" {
        fn DragQueryFileW(drop_handle: *mut c_void, index: u32, file: *mut u16, length: u32) -> u32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GlobalAlloc(flags: u32, bytes: usize) -> *mut c_void;
        fn GlobalLock(memory: *mut c_void) -> *mut c_void;
        fn GlobalUnlock(memory: *mut c_void) -> i32;
        fn GlobalFree(memory: *mut c_void) -> *mut c_void;
    }
    let name = path.as_os_str().encode_wide().chain([0, 0]).collect::<Vec<_>>();
    // DROPFILES uses five 32-bit fields. The last field marks a UTF-16 path list.
    let header = [20_u32, 0, 0, 0, 1];
    let class = [b'S' as u16, b'T' as u16, b'A' as u16, b'T' as u16, b'I' as u16, b'C' as u16, 0];
    unsafe {
        let memory = GlobalAlloc(2, 20 + 2 * name.len()); // GMEM_MOVEABLE
        if memory.is_null() { return Err("Could not allocate clipboard data.".into()); }
        let buffer = GlobalLock(memory).cast::<u32>();
        if buffer.is_null() {
            GlobalFree(memory);
            return Err("Could not prepare clipboard data.".into());
        }
        copy_nonoverlapping(header.as_ptr(), buffer, header.len());
        copy_nonoverlapping(name.as_ptr(), buffer.add(header.len()).cast::<u16>(), name.len());
        GlobalUnlock(memory);
        // Clipboard ownership needs a window. Create it on this same worker thread.
        let window = CreateWindowExW(0, class.as_ptr(), std::ptr::null(), 0, 0, 0, 0, 0,
            null_mut(), null_mut(), null_mut(), null_mut());
        const FILE_DROP: u32 = 15;
        let mut transferred = false;
        let mut verified = false;
        if !window.is_null() {
            if OpenClipboard(window) != 0 {
                transferred = EmptyClipboard() != 0 && !SetClipboardData(FILE_DROP, memory).is_null();
                if transferred {
                    let read = GetClipboardData(FILE_DROP);
                    if !read.is_null() && DragQueryFileW(read, u32::MAX, null_mut(), 0) == 1 {
                        let mut result = vec![0u16; name.len()];
                        let length = DragQueryFileW(read, 0, result.as_mut_ptr(), result.len() as u32) as usize;
                        verified = length + 2 == name.len() && result[..length] == name[..length];
                    }
                }
                CloseClipboard();
            }
            DestroyWindow(window);
        }
        if !transferred { GlobalFree(memory); }
        if !verified {
            return Err("Windows could not copy the file. Try again when the clipboard is available.".into());
        }
    }
    Ok(())
}

#[derive(Default)]
pub struct TitleExports(Mutex<HashMap<String, FrameStage>>);

fn cache(app: &AppHandle) -> Result<PathBuf> {
    let path = configured_cache(app)?.unwrap_or(app.path().app_cache_dir().map_err(str_error)?.join("media"));
    fs::create_dir_all(&path).map_err(str_error)?;
    Ok(path)
}
fn cache_settings_path(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().app_config_dir().map_err(str_error)?.join("media-cache.json"))
}

fn configured_cache(app: &AppHandle) -> Result<Option<PathBuf>> {
    match fs::read(cache_settings_path(app)?) {
        Ok(bytes) => serde_json::from_slice(&bytes).map(Some).map_err(str_error),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(str_error(error)),
    }
}

#[tauri::command]
pub async fn media_cache_location(app: AppHandle, action: Option<String>) -> Result<PathBuf> {
    worker(move || {
        let settings = cache_settings_path(&app)?;
        match action.as_deref() {
            Some("choose") => {
                if let Some(picked) = FileDialog::new().set_title("Choose a folder for new Cutlane media cache files").pick_folder() {
                    let folder = picked.join("Cutlane media cache");
                    fs::create_dir_all(&folder).map_err(str_error)?;
                    crate::media::check_disk_space(&folder, 1_048_576)?;
                    // Verify write access before selecting a new cache.
                    tempfile::tempfile_in(&folder).map_err(str_error)?;
                    let parent = settings.parent().ok_or("The settings directory is unavailable.")?;
                    fs::create_dir_all(parent).map_err(str_error)?;
                    let mut pending = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
                    serde_json::to_writer(&mut pending, &folder).map_err(str_error)?;
                    pending.persist(&settings).map_err(str_error)?;
                }
            }
            Some("reset") => {
                match fs::remove_file(settings) {
                    Ok(()) => {}
                    Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
                    Err(error) => return Err(str_error(error)),
                }
            }
            None => {}
            _ => return Err("Unknown media cache action.".into()),
        }
        cache(&app)
    }).await
}
pub(crate) fn offline_flag(app: &AppHandle) -> Result<PathBuf> {
    Ok(app.path().app_config_dir().map_err(str_error)?.join("local-only"))
}

#[tauri::command]
pub async fn set_local_only(app: AppHandle, enabled: bool) -> Result<()> {
    worker(move || {
        let flag = offline_flag(&app)?;
        if enabled {
            fs::create_dir_all(flag.parent().ok_or("Invalid settings folder.")?).map_err(str_error)?;
            fs::write(flag, b"on").map_err(str_error)?;
            app.state::<ReviewShare>().stop();
            Ok(())
        } else {
            match fs::remove_file(flag) {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
                Err(error) => Err(str_error(error)),
            }
        }
    }).await
}

#[tauri::command]
pub async fn cache_size(app: AppHandle) -> Result<u64> {
    worker(move || {
        let root = app.path().app_cache_dir().map_err(str_error)?;
        let mut pending = vec![root];
        if let Some(extra) = configured_cache(&app)? {
            if !extra.starts_with(&pending[0]) { pending.push(extra); }
        }
        let mut visited = HashSet::new();
        let mut bytes = 0_u64;
        while let Some(directory) = pending.pop() {
            if !visited.insert(fs::canonicalize(&directory).unwrap_or_else(|_| directory.clone())) { continue; }
            let Ok(children) = fs::read_dir(directory) else { continue; };
            for child in children.flatten() {
                let Ok(kind) = child.file_type() else { continue; };
                if kind.is_dir() {
                    // Windows junctions can appear as directories. Do not follow reparse points.
                    #[cfg(windows)]
                    {
                        use std::os::windows::fs::MetadataExt;
                        if child.metadata().is_ok_and(|metadata| metadata.file_attributes() & 0x400 != 0) { continue; }
                    }
                    pending.push(child.path());
                } else if kind.is_file() {
                    bytes = bytes.saturating_add(child.metadata().map_or(0, |metadata| metadata.len()));
                }
            }
        }
        Ok(bytes)
    }).await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCache {
    folder: PathBuf,
    entries: usize,
    bytes: u64,
    removed: Vec<PathBuf>,
}

#[tauri::command]
pub async fn project_cache(app: AppHandle, assets: Vec<Asset>, purge: Option<bool>) -> Result<ProjectCache> {
    worker(move || {
        let folder = cache(&app)?;
        let default = app.path().app_cache_dir().map_err(str_error)?.join("media");
        let roots = [&folder, &default].into_iter().filter_map(|path| fs::canonicalize(path).ok()).collect::<Vec<_>>();
        let originals = assets.iter().filter_map(|asset| fs::canonicalize(&asset.path).ok()).collect::<HashSet<_>>();
        let mut report = ProjectCache { folder, entries: 0, bytes: 0, removed: Vec::new() };
        let mut counted = HashSet::new();
        for candidate in assets.iter().flat_map(|asset| asset.proxy.iter().chain(asset.optimized.iter()).chain(asset.poster.iter())) {
            let Ok(path) = fs::canonicalize(candidate) else { continue; };
            if originals.contains(&path) || !roots.iter().any(|root| path.parent() == Some(root.as_path())) || !counted.insert(path.clone()) { continue; }
            let Some(stem) = path.file_stem().and_then(|stem| stem.to_str()) else { continue; };
            let uuid = stem.strip_suffix("-optimized").or_else(|| stem.strip_suffix("-proxy")).unwrap_or(stem);
            if uuid::Uuid::parse_str(uuid).is_err() { continue; }
            let Ok(metadata) = fs::metadata(&path) else { continue; };
            if !metadata.is_file() { continue; }
            if purge.unwrap_or(false) && fs::remove_file(candidate).is_ok() {
                report.removed.push(candidate.clone());
            } else {
                report.entries += 1;
                report.bytes = report.bytes.saturating_add(metadata.len());
            }
        }
        Ok(report)
    }).await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSample {
    idle: u64,
    kernel: u64,
    user: u64,
    memory_total: u64,
    memory_available: u64,
    disk_available: Option<u64>,
}

#[tauri::command]
pub async fn system_sample(app: AppHandle) -> Result<SystemSample> {
    worker(move || {
        #[repr(C)]
        #[derive(Default)]
        struct Counter { low: u32, high: u32 }
        impl Counter {
            fn value(&self) -> u64 { ((self.high as u64) << 32) | self.low as u64 }
        }
        #[repr(C)]
        #[derive(Default)]
        struct Memory {
            length: u32, load: u32, total: u64, available: u64, total_page: u64, available_page: u64,
            total_virtual: u64, available_virtual: u64, available_extended: u64,
        }
        #[link(name = "kernel32")]
        extern "system" {
            fn GetSystemTimes(idle: *mut Counter, kernel: *mut Counter, user: *mut Counter) -> i32;
            fn GlobalMemoryStatusEx(buffer: *mut Memory) -> i32;
        }
        let (mut idle, mut kernel, mut user) = (Counter::default(), Counter::default(), Counter::default());
        let mut memory = Memory { length: std::mem::size_of::<Memory>() as u32, ..Default::default() };
        if unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) } == 0 ||
            unsafe { GlobalMemoryStatusEx(&mut memory) } == 0 { return Err(str_error(std::io::Error::last_os_error())); }
        let disk_available = crate::media::available_disk_bytes(&cache(&app)?).ok().flatten();
        Ok(SystemSample { idle: idle.value(), kernel: kernel.value(), user: user.value(),
            memory_total: memory.total, memory_available: memory.available, disk_available })
    }).await
}

#[tauri::command]
pub async fn gpu_sample() -> Result<Option<f64>> {
    worker(move || {
        let sample = std::env::var_os("SystemRoot").and_then(|root| {
            let executable = PathBuf::from(root).join("System32/WindowsPowerShell/v1.0/powershell.exe");
            let query = r#"Get-CimInstance -Namespace root/cimv2 -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -OperationTimeoutSec 3 -ErrorAction Stop | ForEach-Object { '{0} {1}' -f $_.Name, $_.UtilizationPercentage }"#;
            let output = quiet_cmd(&executable).args(["-NoProfile", "-NonInteractive", "-Command", query]).output().ok()?;
            if !output.status.success() { return None; }
            busiest_gpu_engine(&String::from_utf8_lossy(&output.stdout))
        });
        if sample.is_some() { return Ok(sample); }
        let output = quiet_cmd(Path::new("nvidia-smi.exe")).args(["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]).output();
        Ok(output.ok().filter(|data| data.status.success()).and_then(|data| {
            String::from_utf8_lossy(&data.stdout).lines().filter_map(|line| line.trim().parse::<f64>().ok())
                .filter(|value| (0.0..=100.0).contains(value)).reduce(f64::max)
        }))
    }).await
}

fn busiest_gpu_engine(counters: &str) -> Option<f64> {
    let mut totals = HashMap::<&str, f64>::new();
    for line in counters.lines() {
        let Some((name, value)) = line.trim().rsplit_once(' ') else { continue; };
        let Some((_, engine)) = name.split_once("_luid_") else { continue; };
        if let Ok(value) = value.parse::<f64>() {
            if (0.0..=100.0).contains(&value) { *totals.entry(engine).or_default() += value; }
        }
    }
    totals.into_values().reduce(f64::max).map(|value| value.min(100.0))
}

pub(crate) fn allow(app: &AppHandle, path: &Path) -> Result<()> {
    app.asset_protocol_scope()
        .allow_file(path)
        .map_err(str_error)
}
fn allow_asset(app: &AppHandle, asset: &Asset) {
    for path in std::iter::once(&asset.path)
        .chain(asset.poster.iter())
        .chain(asset.proxy.iter())
        .chain(asset.optimized.iter())
    {
        if path.is_file() {
            let _ = allow(app, path);
        }
    }
}
fn ffmpeg(app: &AppHandle) -> Ffmpeg {
    Ffmpeg::locate(app.path().resource_dir().ok().as_deref())
}
async fn worker<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(str_error)?
}

#[tauri::command]
pub async fn align_audio(
    app: AppHandle,
    reference: crate::media::audio_sync::AudioSyncSource,
    take: crate::media::audio_sync::AudioSyncSource,
) -> Result<crate::media::audio_sync::AudioAlignment> {
    worker(move || crate::media::audio_sync::sync_audio(&ffmpeg(&app), reference, take)).await
}

#[tauri::command]
pub async fn measure_mix_loudness(app: AppHandle, project: Project, range: Option<ExportRange>) -> Result<crate::media::LoudnessReport> {
    worker(move || crate::media::measure_loudness(&ffmpeg(&app), &project, range)).await
}

#[derive(Serialize)]
pub struct OcrFrame {
    at: f64,
    text: String,
}

#[tauri::command]
pub async fn scan_visible_text(
    app: AppHandle, asset: Asset, start: f64, seconds: f64, language: String,
) -> Result<Vec<OcrFrame>> {
    if !matches!(asset.kind.as_str(), "image" | "video") || !asset.path.is_file()
        || !start.is_finite() || !seconds.is_finite() || start < 0.0 || seconds <= 0.0
        || start + seconds > asset.duration + 0.1 || language.is_empty() || language.len() > 32
        || !language.split('+').all(|part| !part.is_empty()
            && part.bytes().all(|byte| byte.is_ascii_alphabetic() || byte == b'_'))
    {
        return Err("Choose an available picture range and an installed Tesseract language code.".into());
    }
    worker(move || {
        let mut binaries = vec![PathBuf::from(if cfg!(windows) { "tesseract.exe" } else { "tesseract" })];
        if let Some(programs) = std::env::var_os("ProgramFiles") {
            binaries.push(PathBuf::from(programs).join("Tesseract-OCR/tesseract.exe"));
        }
        let binary = binaries.into_iter().find(|path| quiet_cmd(path).arg("--version").output().is_ok_and(|out| out.status.success()))
            .ok_or("Install Tesseract OCR and its language data to search visible text.")?;
        let directory = tempfile::tempdir_in(cache(&app)?).map_err(str_error)?;
        let tools = ffmpeg(&app);
        let interval = (seconds / 119.0).max(1.0);
        let start_arg = format!("{start:.6}");
        let length_arg = format!("{seconds:.6}");
        let filter = format!("fps=1/{interval:.6}:start_time=0:round=up,scale='min(iw,1440)':'min(ih,1440)':force_original_aspect_ratio=decrease,format=gray");
        let mut ffmpeg = quiet_cmd(&tools.ffmpeg);
        ffmpeg.args(["-nostdin", "-v", "error", "-ss", &start_arg, "-i"]).arg(&asset.path)
            .args(["-map", "0:v:0", "-an", "-t", &length_arg, "-threads", "1"]);
        if asset.kind == "image" {
            ffmpeg.args(["-vf", "scale='min(iw,1440)':'min(ih,1440)':force_original_aspect_ratio=decrease,format=gray", "-frames:v", "1"]);
        } else {
            ffmpeg.args(["-vf", &filter, "-frames:v", "120"]);
        }
        let frames = ffmpeg.args(["-start_number", "0"]).arg(directory.path().join("frame-%05d.png"))
            .output().map_err(str_error)?;
        if !frames.status.success() { return Err(error_tail(&frames.stderr)); }

        let mut images = fs::read_dir(directory.path()).map_err(str_error)?
            .filter_map(|entry| entry.ok().map(|item| item.path()))
            .filter(|path| path.extension().is_some_and(|extension| extension == "png"))
            .collect::<Vec<_>>();
        images.sort();
        if images.is_empty() { return Ok(Vec::new()); }
        let list = directory.path().join("pictures.txt");
        let names = images.iter().filter_map(|path| path.file_name()).map(|name| name.to_string_lossy()).collect::<Vec<_>>().join("\n");
        fs::write(&list, format!("{names}\n")).map_err(str_error)?;
        let output = quiet_cmd(&binary).current_dir(directory.path()).arg(&list)
            .args(["stdout", "-l", &language, "--psm", "11"])
            .env("OMP_THREAD_LIMIT", "2").output().map_err(str_error)?;
        if !output.status.success() { return Err(error_tail(&output.stderr)); }
        let recognized = String::from_utf8_lossy(&output.stdout);
        Ok(recognized.split('\u{c}').take(images.len()).enumerate().filter_map(|(index, page)| {
            let text = page.split_whitespace().collect::<Vec<_>>().join(" ");
            (!text.is_empty()).then(|| OcrFrame {
                at: (start + index as f64 * interval).min(start + seconds),
                text: text.chars().take(400).collect(),
            })
        }).collect())
    }).await
}

#[tauri::command]
pub async fn spectrogram_audio(app: AppHandle, asset: Asset, start: f64, seconds: f64) -> Result<tauri::ipc::Response> {
    check_audio_range(&asset, start, seconds)?;
    if seconds > 12.0001 {
        return Err("Choose up to twelve seconds for the spectrogram.".into());
    }
    worker(move || {
        let tools = ffmpeg(&app);
        let output = quiet_cmd(&tools.ffmpeg).args(["-nostdin", "-v", "error", "-ss", &format!("{start:.6}"), "-i"])
            .arg(&asset.path).args(["-t", &format!("{seconds:.6}"), "-map", "0:a:0", "-ac", "1", "-ar", "16000",
                "-f", "s16le", "pipe:1"]).output().map_err(str_error)?;
        if !output.status.success() { return Err(error_tail(&output.stderr)); }
        if output.stdout.len() < 1024 { return Err("This range contains too little audio.".into()); }
        Ok(tauri::ipc::Response::new(output.stdout))
    }).await
}

#[tauri::command]
pub async fn reduce_room_audio(app: AppHandle, asset: Asset, start: f64, seconds: f64, strength: u8, decay: u16) -> Result<Asset> {
    check_audio_range(&asset, start, seconds)?;
    worker(move || {
        let path = generated_media(&app, &format!("{}-room-reduced.wav", uuid::Uuid::new_v4()))?;
        let take = crate::media::room_reduction::reduce_room(&ffmpeg(&app), &asset, start, seconds,
            strength, decay, &path, &cache(&app)?)?;
        allow_asset(&app, &take);
        Ok(take)
    }).await
}

const MEDIA_EXTENSIONS: &[&str] = &[
    "mp4", "mov", "mkv", "webm", "avi", "m4v", "wav", "mp3", "m4a", "flac",
    "ogg", "aac", "jpg", "jpeg", "png", "webp", "bmp", "gif", "tif", "tiff",
];

fn generated_media(app: &AppHandle, filename: &str) -> Result<PathBuf> {
    let folder = app.path().app_local_data_dir().map_err(str_error)?.join("generated-media");
    fs::create_dir_all(&folder).map_err(str_error)?;
    Ok(folder.join(filename))
}

/// Preserve generated assets in application data, not the evictable media cache.
#[tauri::command]
pub async fn save_generated_media(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<Asset> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Could not read generated media.".into());
    };
    if bytes.is_empty() || bytes.len() > 100 * 1024 * 1024 {
        return Err("Generated media must be between one byte and 100 MB.".into());
    }
    let container = request.headers().get("x-cutlane-container").and_then(|value| value.to_str().ok());
    let (extension, expected) = generated_media_container(container, bytes)?;
    let bytes = bytes.clone();
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let path = generated_media(&app, &format!("{id}.{extension}"))?;
        let result = (|| {
            let tools = ffmpeg(&app);
            if expected == "video" {
                let mut source = tempfile::NamedTempFile::new().map_err(str_error)?;
                source.write_all(&bytes).map_err(str_error)?;
                source.flush().map_err(str_error)?;
                // MediaRecorder can omit container duration. Stream-copying rebuilds
                // that metadata without re-encoding frames or changing the codec.
                tools.remux_capture(source.path(), &path, false)?;
            } else {
                fs::write(&path, &bytes).map_err(str_error)?;
            }
            let asset = tools.probe(&path, id, &cache(&app)?)?;
            let readable_stream = if expected == "audio" {
                asset.audio && asset.audio_codec.as_deref() == Some("pcm_s16le")
                    && asset.channels == Some(2) && asset.duration <= 12.01
            } else {
                asset.width > 0 && asset.height > 0 && asset.poster.is_some()
            };
            if asset.kind != expected || !readable_stream || !asset.duration.is_finite() || asset.duration <= 0.0 {
                return Err("Generated media did not contain a readable stream of the expected kind.".into());
            }
            allow(&app, &path)?;
            allow_asset(&app, &asset);
            Ok(asset)
        })();
        if result.is_err() {
            let _ = fs::remove_file(path);
        }
        result
    }).await
}

fn generated_media_container(container: Option<&str>, bytes: &[u8]) -> Result<(&'static str, &'static str)> {
    match container {
        Some("png") if bytes.starts_with(b"\x89PNG\r\n\x1a\n") => Ok(("png", "image")),
        Some("jpg") if bytes.starts_with(b"\xff\xd8\xff") => Ok(("jpg", "image")),
        Some("webp") if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") => Ok(("webp", "image")),
        Some("webm") if bytes.starts_with(b"\x1a\x45\xdf\xa3") => Ok(("webm", "video")),
        Some("mp4") if bytes.get(4..8) == Some(b"ftyp") => Ok(("mp4", "video")),
        Some("wav") if valid_generated_wav(bytes) => Ok(("wav", "audio")),
        _ => Err("Unsupported or invalid generated media container.".into()),
    }
}

fn valid_generated_wav(bytes: &[u8]) -> bool {
    // The synthesis engine emits one short 48 kHz, stereo, PCM16 RIFF chunk.
    // No extra chunks, path/URL references, or alternate media types are allowed.
    if bytes.len() < 44 || bytes.len() > 44 + 48_000 * 4 * 12 || bytes.len() % 4 != 0 {
        return false;
    }
    let u32_at = |offset: usize| u32::from_le_bytes(bytes[offset..offset + 4].try_into().unwrap()) as usize;
    bytes.starts_with(b"RIFF") && &bytes[8..16] == b"WAVEfmt "
        && u32_at(4) == bytes.len() - 8 && u32_at(16) == 16
        && &bytes[20..24] == b"\x01\0\x02\0"
        && u32_at(24) == 48_000 && u32_at(28) == 192_000
        && &bytes[32..40] == b"\x04\0\x10\0data"
        && u32_at(40) == bytes.len() - 44 && bytes.len() >= 44 + 4
}

#[cfg(test)]
mod generated_media_tests {
    use super::generated_media_container;

    #[test]
    fn detected_container_must_match_allowed_type_and_signature() {
        assert_eq!(generated_media_container(Some("png"), b"\x89PNG\r\n\x1a\n"), Ok(("png", "image")));
        assert_eq!(generated_media_container(Some("webm"), b"\x1a\x45\xdf\xa3"), Ok(("webm", "video")));
        assert_eq!(generated_media_container(Some("mp4"), b"\x00\x00\x00\x18ftypisom"), Ok(("mp4", "video")));
        assert!(generated_media_container(Some("png"), b"<b>not a PNG</b>").is_err());
        assert!(generated_media_container(Some("mp4"), b"\x1a\x45\xdf\xa3").is_err());
        assert!(generated_media_container(Some("../../outside"), b"\x1a\x45\xdf\xa3").is_err());
        let mut wav = *b"RIFF\x28\0\0\0WAVEfmt \x10\0\0\0\x01\0\x02\0\x80\xbb\0\0\0\xee\x02\0\x04\0\x10\0data\x04\0\0\0\0\0\0\0";
        assert_eq!(generated_media_container(Some("wav"), &wav), Ok(("wav", "audio")));
        wav[40] = 127;
        assert!(generated_media_container(Some("wav"), &wav).is_err());
        assert!(generated_media_container(Some("wav"), b"RIFF\0\0\0\0WAVE").is_err());
    }
}

#[tauri::command]
pub async fn save_repair_plate(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<Asset> {
    let tauri::ipc::InvokeBody::Raw(png) = request.body() else { return Err("Could not read the repair image.".into()); };
    if png.len() > 12_000_000 || !png.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("The generated repair image is invalid.".into());
    }
    let png = png.clone();
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let path = generated_media(&app, &format!("{id}-clean-plate.png"))?;
        fs::write(&path, png).map_err(str_error)?;
        let result = ffmpeg(&app).probe(&path, id, &cache(&app)?);
        match result {
            Ok(mut asset) => {
                asset.name = "Generated clean plate".into();
                allow_asset(&app, &asset);
                Ok(asset)
            },
            Err(error) => {
                let _ = fs::remove_file(path);
                Err(error)
            }
        }
    }).await
}

#[tauri::command]
pub async fn render_caption_dub(app: AppHandle, voice: String, cues: Vec<crate::dubbing::DubCue>) -> Result<Vec<Asset>> {
    worker(move || {
        let destination = generated_media(&app, "")?;
        let assets = crate::dubbing::render(&ffmpeg(&app), voice, cues, &destination, &cache(&app)?)?;
        for asset in &assets {
            allow_asset(&app, asset);
        }
        Ok(assets)
    }).await
}

#[tauri::command]
pub async fn freeze_source_frame(app: AppHandle, asset: Asset, time: f64) -> Result<Asset> {
    if asset.kind != "video" || !asset.path.is_file() || !time.is_finite() || time < 0.0 || time >= asset.duration {
        return Err("Choose a frame inside an available video clip.".into());
    }
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let frame = generated_media(&app, &format!("{id}.png"))?;
        let tools = ffmpeg(&app);
        let result = quiet_cmd(&tools.ffmpeg).args(["-nostdin", "-v", "error", "-ss", &format!("{time:.6}"), "-i"])
            .arg(&asset.path)
            .args(["-map", "0:v:0", "-frames:v", "1", "-c:v", "png", "-threads", "1", "-update", "1"])
            .arg(&frame).output().map_err(str_error)?;
        if !result.status.success() || !frame.is_file() {
            let _ = fs::remove_file(&frame);
            let detail = error_tail(&result.stderr);
            return Err(if detail.is_empty() { "The selected source frame could not be read.".into() } else { detail });
        }
        let mut still = tools.probe(&frame, id, &cache(&app)?)?;
        still.name = format!("{} · Freeze frame", asset.name);
        allow_asset(&app, &still);
        Ok(still)
    }).await
}

#[tauri::command]
pub async fn export_hdr_source(app: AppHandle, asset: Asset, start: f64, seconds: f64) -> Result<Option<PathBuf>> {
    worker(move || {
        let name = Path::new(&asset.name).file_stem().and_then(|name| name.to_str()).unwrap_or("Clip");
        let Some(path) = FileDialog::new().add_filter("HDR AV1 video", &["mp4"])
            .set_file_name(format!("{}-HDR.mp4", safe_name(name))).save_file() else { return Ok(None); };
        if !path.extension().and_then(|ext| ext.to_str()).is_some_and(|ext| ext.eq_ignore_ascii_case("mp4")) {
            return Err("Choose an output filename ending in .mp4.".into());
        }
        if path.canonicalize().ok().is_some_and(|path| asset.path.canonicalize().ok().as_ref() == Some(&path)) {
            return Err("Choose a different file to preserve the HDR source.".into());
        }
        let work = tempfile::tempdir_in(cache(&app)?).map_err(str_error)?;
        let tools = ffmpeg(&app);
        let source = tools.probe(&asset.path, uuid::Uuid::new_v4().to_string(), work.path())?;
        tools.export_hdr_source(&source, start, seconds, &path)?;
        Ok(Some(path))
    }).await
}

#[tauri::command]
pub async fn stabilize_clip_range(app: AppHandle, asset: Asset, start: f64, seconds: f64, radius: u8, crop: u8, skew: Option<f64>, auto_skew: Option<bool>, smoothing: Option<f64>, zoom: Option<bool>) -> Result<Asset> {
    worker(move || {
        let path = generated_media(&app, &format!("{}-stabilized.mp4", uuid::Uuid::new_v4()))?;
        let tools = ffmpeg(&app);
        let cache = cache(&app)?;
        let skew = skew.unwrap_or(0.0);
        let auto_skew = auto_skew.unwrap_or(false);
        let media = match smoothing {
            Some(smoothing) => tools.warp_stabilize_range(&asset, start, seconds, radius, crop, smoothing,
                zoom.unwrap_or(true), skew, auto_skew, &path, &cache)?,
            None => tools.stabilize_range(&asset, start, seconds, radius, crop, skew, auto_skew, &path, &cache)?,
        };
        allow_asset(&app, &media);
        Ok(media)
    }).await
}

#[tauri::command]
pub async fn reverse_media_range(app: AppHandle, asset: Asset, start: f64, seconds: f64) -> Result<Asset> {
    worker(move || {
        let extension = if asset.kind == "audio" { "m4a" } else if asset.alpha_video { "webm" } else { "mp4" };
        let output = generated_media(&app, &format!("{}-reversed.{extension}", uuid::Uuid::new_v4()))?;
        let reversed = ffmpeg(&app).reverse_range(&asset, start, seconds, &output, &cache(&app)?)?;
        allow_asset(&app, &reversed);
        Ok(reversed)
    }).await
}

#[tauri::command]
pub async fn save_recording(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<Asset> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Could not read the recording.".into());
    };
    if bytes.is_empty() || bytes.len() > 100 * 1024 * 1024 {
        return Err("Choose a recording between one byte and 100 MB.".into());
    }
    let kind = match request.headers().get("x-cutlane-capture").and_then(|value| value.to_str().ok()) {
        Some("microphone") => "microphone",
        Some("webcam") => "webcam",
        Some("screen") => "screen",
        _ => return Err("Choose a supported recording source.".into()),
    };
    let mp4 = request.headers().get("x-cutlane-container").is_some_and(|value| value == "mp4");
    let bytes = bytes.clone();
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let extension = if kind != "microphone" && mp4 { "mp4" } else { "webm" };
        let recording = generated_media(&app, &format!("{id}.{extension}"))?;
        let mut source = tempfile::NamedTempFile::new().map_err(str_error)?;
        source.write_all(&bytes).map_err(str_error)?;
        drop(bytes);
        let tools = ffmpeg(&app);
        let take = (|| {
            tools.remux_capture(source.path(), &recording, kind == "microphone")?;
            let mut take = tools.probe(&recording, id, &cache(&app)?)?;
            if !take.duration.is_finite() || take.duration <= 0.0 {
                return Err("The recording has no readable duration.".into());
            }
            take.name = match kind {
                "microphone" => "Voice-over",
                "webcam" => "Webcam recording",
                _ => "Screen recording",
            }.into();
            take.recording_kind = Some(kind.into());
            allow_asset(&app, &take);
            Ok(take)
        })();
        if take.is_err() { let _ = fs::remove_file(&recording); }
        take
    }).await
}

#[tauri::command]
pub async fn import_ograf(app: AppHandle, options: crate::ograf::GraphicOptions) -> Result<Option<Asset>> {
    worker(move || {
        let Some(manifest) = FileDialog::new().add_filter("OGraf manifest", &["json"]).pick_file() else { return Ok(None); };
        let browser = crate::ograf::installed_browser()?;
        let id = uuid::Uuid::new_v4().to_string();
        let path = generated_media(&app, &format!("ograf-{id}.webm"))?;
        let tools = ffmpeg(&app);
        let outcome = (|| {
            let name = crate::ograf::render(&tools, &browser, &manifest, &path, options, true)?;
            let mut asset = tools.probe(&path, id, &cache(&app)?)?;
            if !asset.alpha_video || asset.duration <= 0.0 {
                return Err("The rendered graphic did not contain a readable transparent video stream.".into());
            }
            asset.name = name;
            allow_asset(&app, &asset);
            Ok(Some(asset))
        })();
        if outcome.is_err() { let _ = fs::remove_file(&path); }
        outcome
    }).await
}

#[tauri::command]
pub async fn import_bundled_gif(app: AppHandle, id: String) -> Result<Asset> {
    let (bytes, name): (&[u8], &str) = match id.as_str() {
        "sparkle" => (include_bytes!("../../public/demo/stickers/sparkle.gif"), "Sparkle burst"),
        "ring" => (include_bytes!("../../public/demo/stickers/ring.gif"), "Pulse rings"),
        "pointer" => (include_bytes!("../../public/demo/stickers/pointer.gif"), "Bouncing pointer"),
        _ => return Err("Choose a bundled animated sticker.".into()),
    };
    worker(move || {
        let source = generated_media(&app, &format!("Cutlane-{id}.gif"))?;
        if !source.is_file() {
            let mut temporary = tempfile::NamedTempFile::new_in(source.parent().ok_or("Missing media directory.")?).map_err(str_error)?;
            temporary.write_all(bytes).map_err(str_error)?;
            temporary.persist(&source).map_err(str_error)?;
        }
        let mut asset = ffmpeg(&app).probe(&source, uuid::Uuid::new_v4().to_string(), &cache(&app)?)?;
        asset.name = format!("{name}.gif");
        allow_asset(&app, &asset);
        Ok(asset)
    }).await
}

#[tauri::command]
pub async fn load_recipe_sound(app: AppHandle) -> Result<Asset> {
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let path = generated_media(&app, &format!("{id}-whoosh.wav"))?;
        fs::write(&path, include_bytes!("../../src/transition-whoosh.wav")).map_err(str_error)?;
        let result = ffmpeg(&app).probe(&path, id, &cache(&app)?);
        match result {
            Ok(mut asset) => {
                asset.name = "Recipe whoosh".into();
                asset.stock_sound = Some("finishing-recipe-whoosh".into());
                allow_asset(&app, &asset);
                Ok(asset)
            }
            Err(error) => { let _ = fs::remove_file(path); Err(error) }
        }
    }).await
}

#[tauri::command]
pub async fn save_stock_audio(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<Asset> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Could not read the library audio.".into());
    };
    if bytes.len() <= 44 || bytes.len() > 80_000_044 || bytes.get(0..4) != Some(b"RIFF")
        || bytes.get(8..12) != Some(b"WAVE") {
        return Err("Invalid library audio.".into());
    }
    let header = |name| request.headers().get(name).and_then(|value| value.to_str().ok());
    let key = header("x-cutlane-stock-key").filter(|key| key.len() <= 128)
        .ok_or("Missing sound library key.")?.to_owned();
    let name = header("x-cutlane-stock-name").filter(|name| !name.is_empty() && name.len() <= 80)
        .ok_or("Choose a library sound.")?.to_owned();
    let bytes = bytes.clone();
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let file = generated_media(&app, &format!("{id}.wav"))?;
        let saved = (|| {
            fs::write(&file, &bytes).map_err(str_error)?;
            drop(bytes);
            let mut asset = ffmpeg(&app).probe(&file, id, &cache(&app)?)?;
            if asset.kind != "audio" || asset.duration <= 0.0 {
                return Err("Could not read the library audio.".into());
            }
            asset.name = name;
            asset.stock_sound = Some(key);
            allow_asset(&app, &asset);
            Ok(asset)
        })();
        if saved.is_err() { let _ = fs::remove_file(&file); }
        saved
    }).await
}

fn expand_media_paths(mut pending: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut expanded = Vec::new();
    let mut seen = HashSet::new();
    pending.reverse();
    while let Some(path) = pending.pop() {
        let key = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
        if !seen.insert(key) { continue; }
        if path.is_file() {
            expanded.push(path);
        } else if path.is_dir() {
            let mut children: Vec<PathBuf> = fs::read_dir(&path).into_iter().flatten().flatten().filter_map(|entry| {
                let kind = entry.file_type().ok()?;
                let path = entry.path();
                let media = kind.is_file() && path.extension().and_then(|value| value.to_str())
                    .is_some_and(|ext| MEDIA_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()));
                (kind.is_dir() || media).then_some(path)
            }).collect();
            children.sort_unstable();
            pending.extend(children.into_iter().rev());
        }
    }
    expanded
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProgressEvent {
    pub id: String,
    pub current: usize,
    pub total: usize,
    pub percent: u32,
    pub file: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedMediaTree {
    pub assets: Vec<Asset>,
    pub bins: Vec<MediaBin>,
    pub root_bin_id: Option<String>,
}

fn is_media_file(path: &Path) -> bool {
    path.extension()
        .and_then(|value| value.to_str())
        .is_some_and(|ext| MEDIA_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
}

fn collect_folder_node(
    folder: &Path,
    parent_id: Option<String>,
    seen: &mut HashSet<PathBuf>,
    bins: &mut Vec<MediaBin>,
    entries: &mut Vec<(PathBuf, Option<String>)>,
) -> Option<String> {
    let key = fs::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf());
    if !seen.insert(key) {
        return None;
    }
    let bin_id = uuid::Uuid::new_v4().to_string();
    let folder_name = folder
        .file_name()
        .and_then(|value| value.to_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("Imported folder")
        .chars()
        .take(40)
        .collect::<String>();
    let bin_pos = bins.len();
    let file_start = entries.len();
    bins.push(MediaBin {
        id: bin_id.clone(),
        name: folder_name,
        parent_id,
    });
    let mut child_files = Vec::new();
    let mut child_dirs = Vec::new();
    if let Ok(read_dir) = fs::read_dir(folder) {
        for entry in read_dir.flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_file() && is_media_file(&path) {
                child_files.push(path);
            } else if kind.is_dir() {
                child_dirs.push(path);
            }
        }
    }
    child_files.sort_unstable();
    child_dirs.sort_unstable();
    for file in child_files {
        let file_key = fs::canonicalize(&file).unwrap_or_else(|_| file.clone());
        if seen.insert(file_key) {
            entries.push((file, Some(bin_id.clone())));
        }
    }
    for subdir in child_dirs {
        collect_folder_node(&subdir, Some(bin_id.clone()), seen, bins, entries);
    }
    if entries.len() == file_start {
        bins.truncate(bin_pos);
        None
    } else {
        Some(bin_id)
    }
}

fn collect_media_tree(
    paths: Vec<PathBuf>,
    parent_bin_id: Option<String>,
) -> (Vec<MediaBin>, Vec<(PathBuf, Option<String>)>, Option<String>) {
    let mut seen = HashSet::new();
    let mut bins = Vec::new();
    let mut entries = Vec::new();
    let mut root_bin_ids = Vec::new();
    for path in paths {
        if path.is_file() {
            if is_media_file(&path) {
                let key = fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
                if seen.insert(key) {
                    entries.push((path, parent_bin_id.clone()));
                }
            }
        } else if path.is_dir() {
            if let Some(root_id) = collect_folder_node(&path, parent_bin_id.clone(), &mut seen, &mut bins, &mut entries) {
                root_bin_ids.push(root_id);
            }
        }
    }
    let root_bin_id = if root_bin_ids.len() == 1 {
        root_bin_ids.into_iter().next()
    } else {
        None
    };
    (bins, entries, root_bin_id)
}

fn probe_entries_parallel(
    app: &AppHandle,
    entries: Vec<(PathBuf, Option<String>)>,
    job_id: Option<String>,
) -> Result<Vec<Asset>> {
    if entries.is_empty() {
        return Ok(Vec::new());
    }
    let tools = ffmpeg(app);
    let dir = cache(app)?;
    crate::media::check_disk_space(&dir, 1_048_576)?;
    let total = entries.len();
    if let Some(id) = &job_id {
        let _ = app.emit(
            "cutlane-import-progress",
            ImportProgressEvent {
                id: id.clone(),
                current: 0,
                total,
                percent: 0,
                file: String::new(),
            },
        );
    }
    let queue = Mutex::new(entries.into_iter().enumerate().collect::<VecDeque<_>>());
    let completed = AtomicUsize::new(0);
    let results = Mutex::new(vec![None; total]);
    let errors = Mutex::new(Vec::<String>::new());
    let warnings = Mutex::new(Vec::<String>::new());
    let workers = std::thread::available_parallelism()
        .map_or(4, |count| count.get().clamp(2, 6))
        .min(total);

    std::thread::scope(|scope| {
        for _ in 0..workers {
            scope.spawn(|| {
                loop {
                    let next = {
                        let Ok(mut guard) = queue.lock() else { break };
                        guard.pop_front()
                    };
                    let Some((index, (path, bin_id))) = next else { break };
                    let file_label = path
                        .file_name()
                        .and_then(|value| value.to_str())
                        .unwrap_or("")
                        .to_owned();
                    match tools.probe(&path, uuid::Uuid::new_v4().to_string(), &dir) {
                        Ok(mut asset) => {
                            if asset.kind != "audio" && asset.poster.is_none() {
                                if let Ok(mut list) = warnings.lock() {
                                    list.push(format!(
                                        "{}: the video or image decoder could not read a preview frame.",
                                        asset.name
                                    ));
                                }
                            }
                            if asset.audio && asset.peaks.is_none() {
                                if let Ok(mut list) = warnings.lock() {
                                    list.push(format!(
                                        "{}: the audio decoder could not read the waveform.",
                                        asset.name
                                    ));
                                }
                            }
                            if let Some(bin_id) = bin_id {
                                let org = asset.organization.get_or_insert(AssetOrganization {
                                    bin_id: None,
                                    favorite: None,
                                    rating: None,
                                    label: None,
                                    added_at: None,
                                    smart_tags: Vec::new(),
                                    people: Vec::new(),
                                    visual_descriptions: Vec::new(),
                                });
                                org.bin_id = Some(bin_id);
                            }
                            allow_asset(app, &asset);
                            if let Ok(mut list) = results.lock() {
                                list[index] = Some(asset);
                            }
                        }
                        Err(error) => {
                            if let Ok(mut list) = errors.lock() {
                                list.push(format!("{}: {error}", path.display()));
                            }
                        }
                    }
                    let current = completed.fetch_add(1, Ordering::Relaxed) + 1;
                    if let Some(id) = &job_id {
                        let percent = ((current as f64 / total as f64) * 100.0)
                            .round()
                            .clamp(0.0, 100.0) as u32;
                        let _ = app.emit(
                            "cutlane-import-progress",
                            ImportProgressEvent {
                                id: id.clone(),
                                current,
                                total,
                                percent,
                                file: file_label,
                            },
                        );
                    }
                }
            });
        }
    });

    let assets = results
        .into_inner()
        .map_err(str_error)?
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
    let errors = errors.into_inner().map_err(str_error)?;
    let warnings = warnings.into_inner().map_err(str_error)?;
    if !errors.is_empty() || !warnings.is_empty() {
        let messages = errors.iter().chain(&warnings).cloned().collect::<Vec<_>>();
        let _ = app.emit("cutlane-import-errors", messages);
    }
    if assets.is_empty() && !errors.is_empty() {
        return Err(errors.join("\n"));
    }
    Ok(assets)
}

fn probe_paths(app: &AppHandle, paths: Vec<PathBuf>) -> Result<Vec<Asset>> {
    let entries = expand_media_paths(paths)
        .into_iter()
        .map(|path| (path, None))
        .collect();
    probe_entries_parallel(app, entries, None)
}

#[tauri::command]
pub async fn import_studio_paths(app: AppHandle, remaining: usize, paths: Option<Vec<PathBuf>>) -> Result<Vec<Asset>> {
    if !(1..=2).contains(&remaining) { return Err("No Preset Studio source slots are available.".into()); }
    worker(move || {
        let paths = paths.unwrap_or_else(|| FileDialog::new().add_filter("Media", MEDIA_EXTENSIONS)
            .pick_files().unwrap_or_default());
        if paths.len() > remaining || paths.iter().any(|path| !path.is_file()) {
            return Err("Choose individual files for the available Preset Studio source slots.".into());
        }
        probe_entries_parallel(&app, paths.into_iter().map(|path| (path, None)).collect(), None)
    }).await
}

#[tauri::command]
pub async fn import_media_with_progress(app: AppHandle, job_id: String) -> Result<Vec<Asset>> {
    worker(move || {
        let paths = FileDialog::new()
            .add_filter("Media", MEDIA_EXTENSIONS)
            .pick_files()
            .unwrap_or_default();
        let entries = expand_media_paths(paths)
            .into_iter()
            .map(|path| (path, None))
            .collect();
        probe_entries_parallel(&app, entries, Some(job_id))
    })
    .await
}

#[tauri::command]
pub async fn import_folder_tree(
    app: AppHandle,
    job_id: String,
    paths: Option<Vec<PathBuf>>,
    parent_bin_id: Option<String>,
) -> Result<ImportedMediaTree> {
    worker(move || {
        let selected = match paths {
            Some(items) => items,
            None => match FileDialog::new().pick_folder() {
                Some(folder) => vec![folder],
                None => {
                    return Ok(ImportedMediaTree {
                        assets: Vec::new(),
                        bins: Vec::new(),
                        root_bin_id: None,
                    });
                }
            },
        };
        let (bins, entries, root_bin_id) = collect_media_tree(selected, parent_bin_id);
        if entries.is_empty() {
            return Err("No supported media files were found in this folder.".into());
        }
        let assets = probe_entries_parallel(&app, entries, Some(job_id))?;
        Ok(ImportedMediaTree {
            assets,
            bins,
            root_bin_id,
        })
    })
    .await
}

#[tauri::command]
pub async fn import_media(app: AppHandle) -> Result<Vec<Asset>> {
    worker(move || {
        probe_paths(
            &app,
            FileDialog::new()
                .add_filter("Media", MEDIA_EXTENSIONS)
                .pick_files()
                .unwrap_or_default(),
        )
    })
    .await
}

#[tauri::command]
pub async fn import_media_folder(app: AppHandle) -> Result<Vec<Asset>> {
    worker(move || {
        let Some(folder) = FileDialog::new().pick_folder() else { return Ok(Vec::new()); };
        let assets = probe_paths(&app, vec![folder])?;
        if assets.is_empty() { return Err("No supported media files were found in this folder.".into()); }
        Ok(assets)
    }).await
}

#[tauri::command]
pub async fn copy_verified_media(app: AppHandle) -> Result<Vec<Asset>> {
    worker(move || {
        let Some(source) = FileDialog::new().set_title("Choose card, phone or source folder").pick_folder() else {
            return Ok(Vec::new());
        };
        let paths = expand_media_paths(vec![source.clone()]);
        if paths.is_empty() { return Err("This folder has no supported media files.".into()); }
        let Some(destination) = FileDialog::new().set_title("Choose where to store verified copies").pick_folder() else {
            return Ok(Vec::new());
        };
        let library = destination.join("Cutlane verified media");
        let source_key = fs::canonicalize(source).map_err(str_error)?;
        let destination_key = fs::canonicalize(&destination).map_err(str_error)?;
        if destination_key.starts_with(&source_key) {
            return Err("Choose a destination outside the source folder.".into());
        }
        let cache = cache(&app)?;
        let tools = ffmpeg(&app);
        let mut imported = Vec::new();
        let mut seen = HashSet::new();
        let mut errors = Vec::new();
        for path in paths {
            let copy = (|| -> Result<Option<Asset>> {
                let digest = hash_media(&path)?;
                if seen.contains(&digest) { return Ok(None); }
                let folder = library.join(&digest);
                fs::create_dir_all(&folder).map_err(str_error)?;
                let name = path.file_name().ok_or("Invalid source name.")?;
                let mut existing = None;
                for entry in fs::read_dir(&folder).map_err(str_error)? {
                    let entry = entry.map_err(str_error)?;
                    if entry.file_type().is_ok_and(|kind| kind.is_file()) && hash_media(&entry.path())? == digest {
                        existing = Some(entry.path());
                        break;
                    }
                }
                let copied = if let Some(file) = existing { file } else {
                    let target = if folder.join(name).exists() {
                        let extension = path.extension().and_then(|part| part.to_str()).unwrap_or("media");
                        folder.join(format!("Recovered-{}.{}", uuid::Uuid::new_v4(), extension))
                    } else { folder.join(name) };
                    let mut pending = tempfile::NamedTempFile::new_in(&folder).map_err(str_error)?;
                    std::io::copy(&mut fs::File::open(&path).map_err(str_error)?, pending.as_file_mut()).map_err(str_error)?;
                    pending.as_file().sync_all().map_err(str_error)?;
                    if hash_media(pending.path())? != digest {
                        return Err("The source changed or the verified copy did not match.".into());
                    }
                    pending.persist_noclobber(&target).map_err(str_error)?;
                    target
                };
                let mut asset = tools.probe(&copied, uuid::Uuid::new_v4().to_string(), &cache)?;
                asset.name = name.to_string_lossy().into_owned();
                allow_asset(&app, &asset);
                seen.insert(digest);
                Ok(Some(asset))
            })();
            match copy {
                Ok(Some(asset)) => imported.push(asset),
                Ok(None) => {}
                Err(error) => errors.push(format!("{}: {error}", path.display())),
            }
        }
        if !errors.is_empty() {
            if imported.is_empty() { return Err(errors.join("\n")); }
            let _ = app.emit("cutlane-import-errors", errors);
        }
        Ok(imported)
    }).await
}

#[tauri::command]
pub async fn list_import_phones() -> Result<Vec<crate::phone_import::Phone>> { worker(crate::phone_import::phones).await }

#[tauri::command]
pub async fn import_phone_media(app: AppHandle, id: String) -> Result<Vec<Asset>> {
    worker(move || {
        let Some(folder) = FileDialog::new().set_title("Choose where to store verified phone media").pick_folder() else { return Ok(Vec::new()); };
        let (copies, mut warnings) = crate::phone_import::import(&id, &folder, MEDIA_EXTENSIONS)?;
        let tools = ffmpeg(&app);
        let media_cache = cache(&app)?;
        let mut assets = Vec::new();
        for (path, name) in copies {
            match tools.probe(&path, uuid::Uuid::new_v4().to_string(), &media_cache) {
                Ok(mut asset) => {
                    asset.name = name;
                    allow_asset(&app, &asset);
                    assets.push(asset);
                }
                Err(error) => warnings.push(format!("{name}: {error}")),
            }
        }
        if assets.is_empty() && !warnings.is_empty() { return Err(warnings.join("\n")); }
        if !warnings.is_empty() { let _ = app.emit("cutlane-import-errors", warnings); }
        if assets.is_empty() { return Err("No readable media was found. Unlock the phone and choose File transfer on its USB connection.".into()); }
        Ok(assets)
    }).await
}

#[tauri::command]
pub async fn choose_shared_library() -> Result<Option<PathBuf>> {
    worker(|| Ok(FileDialog::new().set_title("Choose a shared media folder").pick_folder())).await
}

#[tauri::command]
pub async fn publish_shared_media(folder: PathBuf, asset: Asset) -> Result<String> {
    worker(move || shared_media::publish(&folder, &asset.path, &asset.name).map(|item| item.digest)).await
}

#[derive(Serialize)]
pub struct SharedLibrarySync { assets: Vec<Asset>, warnings: Vec<String> }

#[tauri::command]
pub async fn sync_shared_media(app: AppHandle, folder: PathBuf, known: Vec<String>) -> Result<SharedLibrarySync> {
    worker(move || {
        let (items, mut warnings) = shared_media::read_library(&folder)?;
        let known = known.into_iter().collect::<HashSet<_>>();
        let cache = cache(&app)?;
        let tools = ffmpeg(&app);
        let mut assets = Vec::new();
        for item in items.into_iter().filter(|item| !known.contains(&item.digest)) {
            match tools.probe(&item.path, uuid::Uuid::new_v4().to_string(), &cache) {
                Ok(mut asset) => {
                    asset.name = item.name;
                    asset.library_digest = Some(item.digest);
                    allow_asset(&app, &asset);
                    assets.push(asset);
                }
                Err(error) => warnings.push(format!("{}: {error}", item.name)),
            }
        }
        Ok(SharedLibrarySync { assets, warnings })
    }).await
}

#[tauri::command]
pub async fn missing_media(paths: Vec<PathBuf>) -> Result<Vec<PathBuf>> {
    worker(move || Ok(paths.into_iter().filter(|path| !path.is_file()).collect())).await
}

#[derive(Deserialize)]
pub struct RelinkRequest {
    asset: Asset,
    minimum: f64,
}

#[tauri::command]
pub async fn relink_folder(app: AppHandle, requests: Vec<RelinkRequest>) -> Result<Vec<Asset>> {
    worker(move || {
        let Some(folder) = FileDialog::new().pick_folder() else { return Ok(Vec::new()); };
        let mut names = HashMap::<String, Vec<PathBuf>>::new();
        for path in expand_media_paths(vec![folder]) {
            if let Some(name) = path.file_name().and_then(|name| name.to_str()) {
                names.entry(name.to_lowercase()).or_default().push(path);
            }
        }
        let tools = ffmpeg(&app);
        let cache = cache(&app)?;
        let mut linked = Vec::new();
        for RelinkRequest { asset, minimum } in requests {
            if asset.path.is_file() { continue; }
            let minimum = asset.initial_range.map_or(minimum, |range| minimum.max(range.end));
            let name = asset.path.file_name().and_then(|name| name.to_str()).unwrap_or(&asset.name).to_lowercase();
            let Some(paths) = names.get(&name) else { continue; };
            let matches = paths.iter().filter(|path| asset.bytes.is_none_or(|bytes|
                fs::metadata(path).is_ok_and(|m| m.len() == bytes))).collect::<Vec<_>>();
            let [path] = matches.as_slice() else { continue; };
            if let Ok(mut candidate) = tools.probe(path, asset.id, &cache) {
                if candidate.kind != asset.kind || (candidate.kind != "image" && candidate.duration + 0.04 < minimum) {
                    continue;
                }
                candidate.original_asset_id = asset.original_asset_id;
                allow_asset(&app, &candidate);
                candidate.organization = asset.organization;
                candidate.source_ranges = asset.source_ranges;
                candidate.initial_range = asset.initial_range;
                if candidate.initial_range.is_some() { candidate.name = asset.name; }
                linked.push(candidate);
            }
        }
        if linked.is_empty() { return Err("No unique media matches were found in this folder.".into()); }
        Ok(linked)
    }).await
}

#[tauri::command]
pub async fn import_paths(app: AppHandle, paths: Vec<PathBuf>) -> Result<Vec<Asset>> {
    worker(move || probe_paths(&app, paths)).await
}

#[tauri::command]
pub async fn relink_asset(app: AppHandle, asset: Asset, minimum: f64) -> Result<Option<Asset>> {
    worker(move || {
        let Some(path) = FileDialog::new().pick_file() else {
            return Ok(None);
        };
        let mut replacement = ffmpeg(&app).probe(&path, asset.id, &cache(&app)?)?;
        let minimum = asset.initial_range.map_or(minimum, |range| minimum.max(range.end));
        if replacement.kind != asset.kind
            || (replacement.kind != "image" && replacement.duration + 0.04 < minimum)
        {
            return Err(
                "The replacement must match the media type and cover the full edited source range."
                    .into(),
            );
        }
        replacement.organization = asset.organization;
        replacement.source_ranges = asset.source_ranges;
        replacement.initial_range = asset.initial_range;
        if replacement.initial_range.is_some() { replacement.name = asset.name; }
        allow_asset(&app, &replacement);
        Ok(Some(replacement))
    })
    .await
}

#[tauri::command]
pub async fn create_optimized_media(app: AppHandle, mut asset: Asset) -> Result<Asset> {
    worker(move || {
        if !asset.optimized.as_ref().is_some_and(|path| path.is_file()) {
            asset.optimized = Some(ffmpeg(&app).optimized_media(&asset, &cache(&app)?)?);
        }
        allow_asset(&app, &asset);
        Ok(asset)
    }).await
}

#[tauri::command]
pub async fn create_proxy(app: AppHandle, mut asset: Asset) -> Result<Asset> {
    worker(move || {
        if asset.proxy.as_ref().is_some_and(|p| p.is_file()) {
            return Ok(asset);
        }
        asset.proxy = Some(ffmpeg(&app).proxy(&asset, &cache(&app)?)?);
        allow_asset(&app, &asset);
        Ok(asset)
    })
    .await
}

#[derive(Serialize)]
pub struct Loaded {
    #[serde(flatten)]
    document: ProjectDocument,
    path: PathBuf,
    revision: String,
}

fn read_project(app: &AppHandle, file: &Path) -> Result<ProjectDocument> {
    let document = project_file::read(file)?;
    for asset in document.assets() {
        allow_asset(app, asset);
    }
    Ok(document)
}
static DRAFT_LOCK: Mutex<()> = Mutex::new(());

fn backup_path(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_data_dir().map_err(str_error)?;
    fs::create_dir_all(&dir).map_err(str_error)?;
    Ok(dir.join("latest.cutlane"))
}

#[tauri::command]
pub async fn backup_project(app: AppHandle, project: Project, history: Option<SavedHistory>) -> Result<()> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        project_file::write(&backup_path(&app)?, ProjectDocument { project, history })
    })
    .await
}

#[tauri::command]
pub async fn recover_project(app: AppHandle) -> Result<Option<ProjectDocument>> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        let path = backup_path(&app)?;
        if !path.is_file() {
            return Ok(None);
        }
        read_project(&app, &path).map(Some)
    })
    .await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedDraftSummary {
    pub id: String,
    pub name: String,
    pub updated_at: u64,
    pub clip_count: usize,
    pub asset_count: usize,
    pub duration: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cover: Option<PathBuf>,
}

fn drafts_dir(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_data_dir().map_err(str_error)?.join("drafts");
    fs::create_dir_all(&dir).map_err(str_error)?;
    Ok(dir)
}

fn resolve_draft_path(app: &AppHandle, id: &str) -> Result<PathBuf> {
    let clean = id.trim();
    let mapped = if clean == "latest" { "legacy-recovery" } else { clean };
    if mapped.is_empty()
        || mapped.len() > 80
        || !mapped
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    {
        return Err("Invalid draft identifier.".into());
    }
    Ok(drafts_dir(app)?.join(format!("{mapped}.cutlane")))
}

fn draft_summary(app: &AppHandle, id: String, path: &Path) -> Option<SavedDraftSummary> {
    let document = project_file::read(path).ok()?;
    let sequence_clips: usize = document
        .project
        .sequences
        .iter()
        .map(|item| item.clips.len())
        .sum();
    let clip_count = document.project.clips.len() + sequence_clips;
    let asset_count = document.project.assets.len();
    if clip_count == 0 && asset_count == 0 && document.history.is_none() {
        return None;
    }
    let updated_at = fs::metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|modified| modified.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |elapsed| elapsed.as_millis() as u64);
    let cover = document
        .project
        .assets
        .iter()
        .find_map(|asset| asset.poster.as_ref())
        .filter(|poster| poster.is_file())
        .cloned();
    if let Some(poster) = &cover {
        let _ = allow(app, poster);
    }
    Some(SavedDraftSummary {
        id,
        name: document.project.name.clone(),
        updated_at,
        clip_count,
        asset_count,
        duration: document.project.duration(),
        cover,
    })
}

fn collect_drafts_locked(app: &AppHandle) -> Result<Vec<(PathBuf, SavedDraftSummary)>> {
    let dir = drafts_dir(app)?;
    let mut items = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("cutlane") {
                continue;
            }
            let Some(id) = path.file_stem().and_then(|stem| stem.to_str()) else {
                continue;
            };
            if let Some(summary) = draft_summary(app, id.to_owned(), &path) {
                items.push((path, summary));
            }
        }
    }
    items.sort_by(|a, b| b.1.updated_at.cmp(&a.1.updated_at));
    Ok(items)
}

fn migrate_legacy_draft_locked(app: &AppHandle) -> Result<()> {
    let dir = drafts_dir(app)?;
    let marker = dir.join(".legacy-migrated");
    if marker.is_file() {
        return Ok(());
    }
    let legacy = backup_path(app)?;
    if legacy.is_file() && draft_summary(app, "legacy-recovery".into(), &legacy).is_some() {
        let target = dir.join("legacy-recovery.cutlane");
        if !target.is_file() {
            fs::copy(&legacy, &target).map_err(str_error)?;
        }
    }
    fs::write(&marker, b"1").map_err(str_error)?;
    Ok(())
}

fn sync_latest_backup_locked(app: &AppHandle) -> Result<()> {
    let latest = backup_path(app)?;
    if let Some((newest_path, _)) = collect_drafts_locked(app)?.into_iter().next() {
        fs::copy(&newest_path, &latest).map_err(str_error)?;
    } else if latest.is_file() {
        fs::remove_file(&latest).map_err(str_error)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn save_draft(
    app: AppHandle,
    id: String,
    project: Project,
    history: Option<SavedHistory>,
) -> Result<()> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        let path = resolve_draft_path(&app, &id)?;
        project_file::write(&path, ProjectDocument { project, history })?;
        sync_latest_backup_locked(&app)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn list_drafts(app: AppHandle) -> Result<Vec<SavedDraftSummary>> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        Ok(collect_drafts_locked(&app)?
            .into_iter()
            .map(|(_, summary)| summary)
            .collect())
    })
    .await
}

#[tauri::command]
pub async fn open_draft(app: AppHandle, id: String) -> Result<Option<ProjectDocument>> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        let path = resolve_draft_path(&app, &id)?;
        if !path.is_file() {
            return Ok(None);
        }
        read_project(&app, &path).map(Some)
    })
    .await
}

#[tauri::command]
pub async fn rename_draft(app: AppHandle, id: String, name: String) -> Result<()> {
    let next_name = name.trim().to_owned();
    if next_name.is_empty() {
        return Err("Enter a project name.".into());
    }
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        let path = resolve_draft_path(&app, &id)?;
        if !path.is_file() {
            return Err("Draft file was not found.".into());
        }
        let mut document = project_file::read(&path)?;
        document.project.name = next_name;
        project_file::write(&path, document)?;
        sync_latest_backup_locked(&app)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn delete_draft(app: AppHandle, id: String) -> Result<()> {
    worker(move || {
        let _guard = DRAFT_LOCK.lock().map_err(str_error)?;
        migrate_legacy_draft_locked(&app)?;
        let path = resolve_draft_path(&app, &id)?;
        if path.is_file() {
            fs::remove_file(&path).map_err(str_error)?;
        }
        sync_latest_backup_locked(&app)?;
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn rename_saved_project(path: PathBuf, name: String, revision: Option<String>) -> Result<String> {
    let next_name = name.trim().to_owned();
    if next_name.is_empty() {
        return Err("Enter a project name.".into());
    }
    worker(move || {
        if !path.is_file()
            || path
                .extension()
                .and_then(|ext| ext.to_str())
                .is_none_or(|ext| !ext.eq_ignore_ascii_case("cutlane"))
        {
            return Err("Choose a valid Cutlane project file.".into());
        }
        let (mut document, current_revision) = project_file::read_revision(&path)
            .map_err(|error| format!("Could not read project. {error}"))?;
        if revision
            .as_deref()
            .is_some_and(|expected| expected != current_revision)
        {
            return Err("Project changed on disk.".into());
        }
        document.project.name = next_name;
        project_file::write_checked(&path, document, Some(&current_revision))
    })
    .await
}

#[tauri::command]
pub async fn delete_saved_project(path: PathBuf) -> Result<()> {
    worker(move || {
        if path.is_file()
            && path
                .extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("cutlane"))
        {
            fs::remove_file(&path).map_err(str_error)?;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn open_project(app: AppHandle, path: Option<PathBuf>) -> Result<Option<Loaded>> {
    worker(move || {
        let picked = path.or_else(|| {
            FileDialog::new()
                .add_filter("Cutlane project", &["cutlane"])
                .pick_file()
        });
        let Some(path) = picked else {
            return Ok(None);
        };
        let (document, revision) = project_file::read_revision(&path)
            .map_err(|error| format!("Could not open project. {error}"))?;
        for asset in document.assets() { allow_asset(&app, asset); }
        Ok(Some(Loaded { path, document, revision }))
    })
    .await
}

fn safe_name(name: &str) -> String {
    let name = name
        .chars()
        .filter(|c| c.is_alphanumeric() || *c == ' ' || *c == '-')
        .take(70)
        .collect::<String>();
    if name.trim().is_empty() {
        "Cutlane".into()
    } else {
        name.trim().to_owned()
    }
}

#[tauri::command]
pub async fn save_project(project: Project, path: Option<PathBuf>, history: Option<SavedHistory>, revision: Option<String>) -> Result<Option<SavedProject>> {
    worker(move || {
        let path = if let Some(path) = path {
            path
        } else {
            let Some(file) = FileDialog::new()
                .add_filter("Cutlane project", &["cutlane"])
                .set_file_name(format!("{}.cutlane", safe_name(&project.name)))
                .save_file()
            else {
                return Ok(None);
            };
            file.with_extension("cutlane")
        };
        let revision = project_file::write_checked(&path, ProjectDocument { project, history }, revision.as_deref())?;
        Ok(Some(SavedProject { path, revision }))
    })
    .await
}

#[derive(Serialize)]
pub struct SavedProject { path: PathBuf, revision: String }

#[tauri::command]
pub async fn create_project_version(path: PathBuf, label: String, project: Project,
    history: Option<SavedHistory>) -> Result<project_file::ProjectVersion> {
    worker(move || project_file::save_version(&path, &label, ProjectDocument { project, history })).await
}

#[tauri::command]
pub async fn list_project_versions(path: PathBuf) -> Result<Vec<project_file::ProjectVersion>> {
    worker(move || project_file::list_versions(&path)).await
}

#[tauri::command]
pub async fn open_project_version(app: AppHandle, path: PathBuf, id: String) -> Result<ProjectDocument> {
    worker(move || {
        let document = project_file::read_version(&path, &id)?;
        for asset in document.assets() { allow_asset(&app, asset); }
        Ok(document)
    }).await
}

#[tauri::command]
pub async fn collect_project(project: Project, history: Option<SavedHistory>) -> Result<Option<PathBuf>> {
    worker(move || {
        let Some(destination) = FileDialog::new().pick_folder() else { return Ok(None); };
        let name = safe_name(&project.name);
        project_file::collect(ProjectDocument { project, history }, &destination, &name).map(Some)
    }).await
}

#[tauri::command]
pub async fn save_ai_bridge_script() -> Result<Option<PathBuf>> {
    const BRIDGE: &[u8] = include_bytes!("../../scripts/cutlane-ai-cli.mjs");
    worker(move || {
        let Some(output) = FileDialog::new()
            .add_filter("Node.js module", &["mjs"])
            .set_file_name("cutlane-ai-cli.mjs")
            .save_file()
        else {
            return Ok(None);
        };
        let output = match output.extension().and_then(|extension| extension.to_str()) {
            Some(extension) if extension.eq_ignore_ascii_case("mjs") => output,
            None => {
                let with_extension = output.with_extension("mjs");
                if with_extension.exists() {
                    return Err("That .mjs file exists. Select it by its full name to replace it.".into());
                }
                with_extension
            }
            _ => return Err("Choose a filename ending in .mjs.".into()),
        };
        let parent = output.parent().ok_or("Invalid bridge script path.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(BRIDGE).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    }).await
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StudioPresetFile {
    format: String,
    version: u8,
    recipe: StudioPresetSettings,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StudioPresetSettings {
    version: u8,
    name: String,
    frames: usize,
    fit_a: String,
    fit_b: String,
    curve: String,
    reveal: Option<StudioPresetReveal>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StudioPresetReveal {
    rise_start: f64,
    rise_end: f64,
    reveal_end: f64,
}

#[tauri::command]
pub async fn save_studio_assets_xml(text: String) -> Result<Option<PathBuf>> {
    const MAX_XML_BYTES: usize = 32 * 1024 * 1024 + 4096;
    if text.len() > MAX_XML_BYTES
        || !text.starts_with("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<cutlane-assets version=\"1\">\n")
        || !text.ends_with("</cutlane-assets>\n")
        || text.contains("<!")
    {
        return Err("Unsupported Cutlane Assets XML.".into());
    }
    worker(move || {
        let Some(output) = FileDialog::new()
            .set_title("Export Cutlane Assets XML")
            .add_filter("Cutlane Assets XML", &["xml"])
            .set_file_name("Cutlane.cutlane-assets.xml").save_file()
        else { return Ok(None); };
        let output = match output.extension().and_then(|ext| ext.to_str()) {
            Some(ext) if ext.eq_ignore_ascii_case("xml") => output,
            None => {
                let with_extension = output.with_extension("xml");
                if with_extension.exists() {
                    return Err("That XML exists. Select it by full name to replace it.".into());
                }
                with_extension
            }
            _ => return Err("Choose a filename ending in .xml.".into()),
        };
        let parent = output.parent().ok_or("Invalid XML destination.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(text.as_bytes()).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    }).await
}

#[tauri::command]
pub async fn save_studio_effect_preset(text: String) -> Result<Option<PathBuf>> {
    if text.len() > 32 * 1024 { return Err("The effect preset file is too large.".into()); }
    let file: StudioPresetFile = serde_json::from_str(&text).map_err(|_| "Invalid Cutlane effect preset.")?;
    let recipe = file.recipe;
    if file.format != "cutlane.effect" || file.version != 1 || recipe.version != 1
        || recipe.name.trim().is_empty() || recipe.name.chars().count() > 64 || !(30..=150).contains(&recipe.frames)
        || !matches!(recipe.fit_a.as_str(), "contain" | "cover") || !matches!(recipe.fit_b.as_str(), "contain" | "cover")
        || !matches!(recipe.curve.as_str(), "linear" | "smooth")
        || recipe.reveal.is_some_and(|r| !(0.0 <= r.rise_start && r.rise_start < r.rise_end
            && r.rise_end < r.reveal_end && r.reveal_end <= 1.0)) {
        return Err("Unsupported Cutlane effect preset settings.".into());
    }
    let name = safe_name(&recipe.name);
    worker(move || {
        let Some(output) = FileDialog::new()
            .set_title("Export Cutlane effect preset")
            .add_filter("Cutlane effect preset", &["json"])
            .set_file_name(format!("{name}.cutlane-effect.json")).save_file()
        else { return Ok(None); };
        let output = match output.extension().and_then(|e| e.to_str()) {
            Some(e) if e.eq_ignore_ascii_case("json") => output,
            None => {
                let with_extension = output.with_extension("json");
                if with_extension.exists() {
                    return Err("That preset already exists. Select it by its full name to replace it.".into());
                }
                with_extension
            }
            _ => return Err("Choose a filename ending in .json.".into()),
        };
        let parent = output.parent().ok_or("Invalid preset destination.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(text.as_bytes()).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    }).await
}

#[tauri::command]
pub async fn save_subtitles(name: String, format: String, text: String) -> Result<Option<PathBuf>> {
    let label = match format.as_str() {
        "srt" => "SubRip subtitles",
        "vtt" => "WebVTT subtitles",
        _ => return Err("Unsupported subtitle format.".into()),
    };
    if text.trim().is_empty() || text.len() > 4_000_000 {
        return Err("Export up to 4 MB of captions at a time.".into());
    }
    worker(move || {
        let Some(output) = FileDialog::new().add_filter(label, &[format.as_str()])
            .set_file_name(format!("{}.{}", safe_name(&name), format)).save_file()
        else { return Ok(None); };
        let output = output.with_extension(format);
        let parent = output.parent().ok_or("Invalid subtitle path.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(text.as_bytes()).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    }).await
}

#[derive(Clone, Serialize)]
struct JobEvent {
    id: String,
    name: String,
    state: &'static str,
    progress: f64,
    detail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    deliverable: Option<&'static str>,
}

#[derive(Serialize)]
pub struct ExportStart {
    id: String,
    titles: Vec<TitleFramePlan>,
}

#[derive(Clone)]
struct FrameStage {
    job: String,
    frames: Arc<Mutex<TitleStage>>,
}

fn render_export(
    app: &AppHandle,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    stop: &AtomicBool,
    stage_id: &str,
    overwrite: bool,
    options: ExportOptions,
    publish: impl Fn(f64, Option<String>),
) -> Result<String> {
    let stage = app.state::<TitleExports>().0.lock().map_err(str_error)?.get(stage_id).cloned();
    let result = (|| {
        let mut frames = HashMap::new();
        if let Some(stage) = &stage {
            let mut last = usize::MAX;
            loop {
                if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
                {
                    let frames_stage = stage.frames.lock().map_err(str_error)?;
                    if frames_stage.complete() {
                        frames = frames_stage.frames()?;
                        break;
                    }
                    if frames_stage.stalled() { return Err("Preset frame rendering stopped responding.".into()); }
                    let (written, total) = frames_stage.progress();
                    if written != last {
                        last = written;
                        publish(0.25 * written as f64 / total as f64,
                            Some(format!("Rendering preset frames · {written}/{total}")));
                    }
                }
                std::thread::sleep(std::time::Duration::from_millis(120));
            }
        }
        let preparation = if stage.is_some() { 0.25 } else { 0.0 };
        export_with_options(&ffmpeg(app), project, output, quality, range, &frames, stop, overwrite, options,
            |progress| publish(preparation + progress * (1.0 - preparation), None))
    })();
    if let Ok(mut stages) = app.state::<TitleExports>().0.lock() {
        stages.remove(stage_id);
    }
    result
}

fn register_export_frames(app: &AppHandle, batch: &str, id: &str, project: &Project,
    range: Option<ExportRange>, embed_subtitles: bool) -> Result<Vec<TitleFramePlan>> {
    let titles = title_frame_plan_for_export(project, range, embed_subtitles);
    if !titles.is_empty() {
        let frames = Arc::new(Mutex::new(TitleStage::new(&titles, project.width, project.height)?));
        app.state::<TitleExports>().0.lock().map_err(str_error)?.insert(id.to_owned(), FrameStage {
            job: batch.to_owned(), frames,
        });
    }
    Ok(titles)
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportVariant { Landscape, Portrait, Square }

impl ExportVariant {
    fn dimensions(self, half: bool) -> (u32, u32) {
        let (width, height) = match self {
            Self::Landscape => (1920, 1080),
            Self::Portrait => (1080, 1920),
            Self::Square => (1080, 1080),
        };
        let divisor = if half { 2 } else { 1 };
        (width / divisor, height / divisor)
    }

    fn suffix(self) -> &'static str {
        match self {
            Self::Landscape => "16x9",
            Self::Portrait => "9x16",
            Self::Square => "1x1",
        }
    }
}

#[derive(Serialize)]
struct BatchFrames {
    batch: String,
    frames: ExportStart,
    width: u32,
    height: u32,
}

#[tauri::command]
pub async fn start_batch_export(
    app: AppHandle, id: String, mut project: Project, quality: String,
    variants: Vec<ExportVariant>, half: bool, range: Option<ExportRange>,
    format: Option<ExportFormat>, bitrate: Option<u32>, extras: Option<DeliveryExtras>,
) -> Result<bool> {
    let options = ExportOptions { format: format.unwrap_or_default(), bitrate, legacy_fallback: format.is_none(), extras: extras.unwrap_or_default(), stem: None };
    if !options.format.video() { return Err("Choose a video format for aspect ratio export.".into()); }
    options.format.validate_bitrate(bitrate)?;
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    project.validate()?;
    if let Some(range) = range { project.validate_range(range)?; }
    if project.duration() <= 0.0 { return Err("Place a clip on the timeline before exporting.".into()); }
    if variants.is_empty() || variants.len() > 3 ||
        variants.iter().map(|variant| variant.suffix()).collect::<HashSet<_>>().len() != variants.len()
    {
        return Err("Select up to three different aspect ratios.".into());
    }

    let Some(folder) = worker(|| Ok(FileDialog::new().pick_folder())).await? else { return Ok(false); };
    let base = safe_name(&project.name);
    let extension = options.format.extension();
    let outputs: Vec<_> = variants.into_iter().map(|variant| {
        let file = folder.join(format!("{base} - {}.{extension}", variant.suffix()));
        (variant, file)
    }).collect();
    if let Some((_, existing)) = outputs.iter().find(|(_, file)| file.exists()) {
        return Err(format!("{} already exists. Choose another folder or rename that file.", existing.display()));
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job or cancel it in Jobs.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent { id: id.clone(),
                name: format!("{base} · Aspect ratio export"), state, progress, detail,
                deliverable: (state == "done").then_some("folder") });
        };
        let total = outputs.len();
        let mut finished = 0;
        let result: Result<()> = (|| {
            for (variant, output) in outputs {
                if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
                (project.width, project.height) = variant.dimensions(half);
                let label = format!("{}/{} · {} × {}", finished + 1, total, project.width, project.height);
                let current = |progress: f64, detail: Option<String>| {
                    publish("running", (finished as f64 + progress) / total as f64,
                        Some(detail.map_or_else(|| label.clone(), |detail| format!("{label} · {detail}"))));
                };
                current(0.0, None);
                let frame_id = uuid::Uuid::new_v4().to_string();
                let titles = register_export_frames(&app, &id, &frame_id, &project, range, options.extras.embedded_subtitles)?;
                if !titles.is_empty() {
                    let payload = BatchFrames { batch: id.clone(), frames: ExportStart { id: frame_id.clone(), titles },
                        width: project.width, height: project.height };
                    if let Err(error) = app.emit("cutlane-export-frames", &payload) {
                        if let Ok(mut stages) = app.state::<TitleExports>().0.lock() { stages.remove(&frame_id); }
                        return Err(str_error(error));
                    }
                }
                render_export(&app, &project, &output, &quality, range, &stop, &frame_id, false, options.clone(), current)
                    .map_err(|error| if error == "Canceled" { error } else { format!("{}: {error}", output.display()) })?;
                finished += 1;
            }
            Ok(())
        })();
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        let completed = format!("{finished}/{total} files saved to {}", folder.display());
        match result {
            Ok(()) => {
                remember_output(&app, &id, &folder);
                publish("done", 1.0, Some(completed));
            }
            Err(error) if error == "Canceled" =>
                publish("canceled", finished as f64 / total as f64, Some(completed)),
            Err(error) =>
                publish("failed", finished as f64 / total as f64, Some(format!("{error} · {completed}"))),
        }
    });
    Ok(true)
}

#[tauri::command]
pub async fn start_stem_export(
    app: AppHandle, id: String, project: Project, by_role: bool, range: Option<ExportRange>,
) -> Result<bool> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    project.validate()?;
    if let Some(range) = range { project.validate_range(range)?; }
    let targets = audio_stem_targets(&project, by_role);
    if targets.is_empty() { return Err("No audible clips are available for stems.".into()); }
    let Some(folder) = worker(|| Ok(FileDialog::new().pick_folder())).await? else { return Ok(false); };
    let base = safe_name(&project.name);
    let outputs: Vec<_> = targets.into_iter().enumerate().map(|(index, (label, stem))| {
        let file = folder.join(format!("{base} - {:02} - {}.wav", index + 1, safe_name(&label)));
        (label, file, stem)
    }).collect();
    if let Some((_, file, _)) = outputs.iter().find(|(_, file, _)| file.exists()) {
        return Err(format!("{} already exists. Choose another folder.", file.display()));
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job or cancel it in Jobs.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent { id: id.clone(), name: format!("{base} · Audio stems"),
                state, progress, detail, deliverable: (state == "done").then_some("folder") });
        };
        let total = outputs.len();
        let mut finished = 0;
        let tools = ffmpeg(&app);
        let titles = HashMap::new();
        let result = outputs.into_iter().try_for_each(|(label, file, stem)| -> Result<()> {
            if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
            let progress = |fraction| publish("running", (finished as f64 + fraction) / total as f64,
                Some(format!("{}/{} · {label}", finished + 1, total)));
            progress(0.0);
            let settings = ExportOptions { format: ExportFormat::Wav, stem: Some(stem), ..ExportOptions::default() };
            export_with_options(&tools, &project, &file, "balanced", range, &titles, &stop, false, settings, progress)?;
            finished += 1;
            Ok(())
        });
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        let done = format!("{finished}/{total} files saved to {}", folder.display());
        match result {
            Ok(()) => {
                remember_output(&app, &id, &folder);
                publish("done", 1.0, Some(done));
            }
            Err(error) if error == "Canceled" => publish("canceled", finished as f64 / total as f64, Some(done)),
            Err(error) => publish("failed", finished as f64 / total as f64, Some(format!("{error} · {done}"))),
        }
    });
    Ok(true)
}

fn choose_export_file(base: &str, format: ExportFormat) -> Option<PathBuf> {
    if format.sequence() {
        return FileDialog::new().pick_folder().map(|folder| folder.join(format!("{base} - PNG frames")));
    }
    let extension = format.extension();
    FileDialog::new().add_filter(format.label(), &[extension])
        .set_file_name(format!("{base}.{extension}")).save_file().map(|file| file.with_extension(extension))
}

#[derive(Serialize)]
pub struct ExportReservation {
    id: String,
    name: String,
}

#[tauri::command]
pub fn reserve_qc_proof(app: AppHandle) -> Result<String> {
    let folder = cache(&app)?.join("delivery-qc");
    fs::create_dir_all(&folder).map_err(str_error)?;
    let id = uuid::Uuid::new_v4().to_string();
    let output = folder.join(format!("Proof-{id}.mp4"));
    app.state::<EditorJobs>().2.lock().map_err(str_error)?.insert(id.clone(), (output, ExportFormat::H264));
    Ok(id)
}

#[tauri::command]
pub fn reserve_render_cache(app: AppHandle) -> Result<String> {
    let folder = cache(&app)?.join("render-cache");
    fs::create_dir_all(&folder).map_err(str_error)?;
    let id = uuid::Uuid::new_v4().to_string();
    let output = folder.join(format!("Preview-{id}.mp4"));
    app.state::<EditorJobs>().2.lock().map_err(str_error)?.insert(id.clone(), (output, ExportFormat::H264));
    Ok(id)
}

#[tauri::command]
pub fn render_cache_file(app: AppHandle, id: String) -> Result<PathBuf> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    let expected = cache(&app)?.join("render-cache").join(format!("Preview-{id}.mp4"));
    let cache_ready = app.state::<EditorJobs>().1.lock().map_err(str_error)?.iter()
        .any(|(job, path)| job == &id && path == &expected);
    if !cache_ready || !expected.is_file() { return Err("The rendered preview is unavailable.".into()); }
    app.asset_protocol_scope().allow_file(&expected).map_err(str_error)?;
    Ok(expected)
}

#[tauri::command]
pub async fn inspect_qc_proof(app: AppHandle, id: String) -> Result<crate::media::delivery_qc::DeliveryQc> {
    let proof_folder = cache(&app)?.join("delivery-qc");
    let path = app.state::<EditorJobs>().1.lock().map_err(str_error)?.iter()
        .find(|(job, path)| job == &id && path.parent() == Some(proof_folder.as_path()))
        .map(|(_, path)| path.clone()).ok_or("The proof is unavailable.")?;
    worker(move || crate::media::delivery_qc::inspect(&ffmpeg(&app), &path)).await
}

#[tauri::command]
pub async fn reserve_export_destination(app: AppHandle, name: String, format: ExportFormat) -> Result<Option<ExportReservation>> {
    let Some(path) = worker(move || Ok(choose_export_file(&safe_name(&name), format))).await? else { return Ok(None); };
    let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let id = uuid::Uuid::new_v4().to_string();
    if path.exists() { return Err("Choose a new file or folder for the queued export.".into()); }
    let state = app.state::<EditorJobs>();
    let mut reservations = state.2.lock().map_err(str_error)?;
    if reservations.values().any(|(reserved, _)| *reserved == path) {
        return Err("Another queued export already uses this destination.".into());
    }
    reservations.insert(id.clone(), (path, format));
    Ok(Some(ExportReservation { id, name }))
}

#[tauri::command]
pub async fn reserve_export_list(app: AppHandle, names: Vec<String>, format: ExportFormat) -> Result<Vec<ExportReservation>> {
    if names.is_empty() || names.len() > 64 {
        return Err("Select between 1 and 64 timelines or versions.".into());
    }
    let Some(folder) = worker(|| Ok(FileDialog::new().set_title("Choose batch export folder").pick_folder())).await? else {
        return Ok(Vec::new());
    };
    let state = app.state::<EditorJobs>();
    let mut reservations = state.2.lock().map_err(str_error)?;
    let mut occupied = reservations.values().map(|(path, _)| path.to_string_lossy().to_lowercase()).collect::<HashSet<_>>();
    let mut result = Vec::with_capacity(names.len());
    for name in names {
        let stem = safe_name(&name);
        let mut number = 1;
        let (display, path) = loop {
            let base = if number == 1 { stem.clone() } else { format!("{stem} ({number})") };
            let display = if format.sequence() { base } else { format!("{base}.{}", format.extension()) };
            let file = folder.join(&display);
            if !file.exists() && occupied.insert(file.to_string_lossy().to_lowercase()) {
                break (display, file);
            }
            number += 1;
        };
        let id = uuid::Uuid::new_v4().to_string();
        reservations.insert(id.clone(), (path, format));
        result.push(ExportReservation { id, name: display });
    }
    Ok(result)
}

#[tauri::command]
pub fn release_export_destination(app: AppHandle, id: String) -> Result<()> {
    app.state::<EditorJobs>().2.lock().map_err(str_error)?.remove(&id);
    Ok(())
}

#[tauri::command]
pub async fn start_export(
    app: AppHandle,
    project: Project,
    quality: String,
    range: Option<ExportRange>,
    format: Option<ExportFormat>,
    bitrate: Option<u32>,
    extras: Option<DeliveryExtras>,
    reservation: Option<String>,
) -> Result<Option<ExportStart>> {
    let options = ExportOptions { format: format.unwrap_or_default(), bitrate, legacy_fallback: format.is_none(), extras: extras.unwrap_or_default(), stem: None };
    options.format.validate_bitrate(bitrate)?;
    project.validate()?;
    if let Some(range) = range {
        project.validate_range(range)?;
    }
    if project.duration() == 0.0 {
        return Err("Place a clip on the timeline before exporting.".into());
    }
    let output_format = options.format;
    let (id, output) = if let Some(id) = reservation.as_ref() {
        let state = app.state::<EditorJobs>();
        let destinations = state.2.lock().map_err(str_error)?;
        let (path, format) = destinations.get(id).ok_or("This export destination is no longer reserved.")?;
        if *format != output_format { return Err("The queued export format changed.".into()); }
        (id.clone(), path.clone())
    } else {
        let name = safe_name(&project.name);
        let Some(output) = worker(move || Ok(choose_export_file(&name, output_format))).await? else { return Ok(None); };
        (uuid::Uuid::new_v4().to_string(), output)
    };
    let allow_overwrite = reservation.is_none();
    let seconds = range.map_or_else(|| project.duration(), |range| range.end - range.start);
    let (probe_app, probe_output, probe_quality, probe_options) =
        (app.clone(), output.clone(), quality.clone(), options.clone());
    worker(move || crate::media::check_export_destination(
        &ffmpeg(&probe_app), &probe_output, seconds, &probe_quality, &probe_options)).await?;
    let stop = Arc::new(AtomicBool::new(false));
    let titles = {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() {
            return Err("Wait for the current background job or cancel it in Jobs.".into());
        }
        let titles = if options.format.picture() {
            register_export_frames(&app, &id, &id, &project, range, output_format.video() && options.extras.embedded_subtitles)?
        } else {
            vec![]
        };
        active.insert(id.clone(), stop.clone());
        if reservation.is_some() { jobs.2.lock().map_err(str_error)?.remove(&id); }
        titles
    };
    let job_id = id.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let name = output
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        let publish = |state, progress, detail| {
            let _ = app.emit(
                "cutlane-job",
                JobEvent {
                    id: job_id.clone(),
                    name: name.clone(),
                    state,
                    progress,
                    detail,
                    deliverable: (state == "done").then_some(if output_format.sequence() { "folder" } else { "file" }),
                },
            );
        };
        publish("running", 0.0, None);
        let result = render_export(&app, &project, &output, &quality, range, &stop, &job_id, allow_overwrite, options,
            |progress, detail| publish("running", progress, detail));
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() {
            active.remove(&job_id);
        }
        match result {
            Ok(codec) => {
                remember_output(&app, &job_id, &output);
                publish("done", 1.0, Some(format!("{} · {codec}", output.display())));
            }
            Err(error) if error == "Canceled" => publish("canceled", 0.0, None),
            Err(error) => publish("failed", 0.0, Some(error)),
        }
    });
    Ok(Some(ExportStart { id, titles }))
}

// Preset Studio uses the same ordered, validated PNG staging as timeline export.
#[tauri::command]
pub fn begin_studio_render(app: AppHandle, id: String, width: u32, height: u32, count: usize) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    if !(16..=1920).contains(&width) || !(16..=1920).contains(&height)
        || width % 2 != 0 || height % 2 != 0 || width * height > 1920 * 1080 || !(30..=150).contains(&count) {
        return Err("Preset Studio requires an even canvas up to 2.07 megapixels and 1–5 seconds.".into());
    }
    let jobs = app.state::<EditorJobs>();
    let mut active = jobs.0.lock().map_err(str_error)?;
    if !active.is_empty() {
        return Err("Wait for the current background job to finish.".into());
    }
    let stages = app.state::<TitleExports>();
    let mut stages = stages.0.lock().map_err(str_error)?;
    let plan = TitleFramePlan {
        layer: 0, clip_id: "preset-studio".into(), origin: 0.0, first: 0, count, raster: false,
    };
    let frames = TitleStage::new(&[plan], width, height)?;
    stages.insert(id.clone(), FrameStage { job: format!("studio:{id}"), frames: Arc::new(Mutex::new(frames)) });
    active.insert(format!("studio:{id}"), Arc::new(AtomicBool::new(false)));
    Ok(())
}

#[tauri::command]
pub fn discard_studio_render(app: AppHandle, id: String) -> Result<()> {
    let key = format!("studio:{id}");
    let jobs = app.state::<EditorJobs>();
    let mut active = jobs.0.lock().map_err(str_error)?;
    let stages = app.state::<TitleExports>();
    let mut staged = stages.0.lock().map_err(str_error)?;
    if staged.get(&id).is_some_and(|stage| stage.job == key) {
        staged.remove(&id);
        active.remove(&key);
    }
    Ok(())
}

#[tauri::command]
pub async fn finish_studio_render(app: AppHandle, id: String, name: String) -> Result<Asset> {
    let key = format!("studio:{id}");
    let stage = {
        let stages = app.state::<TitleExports>();
        let mut stages = stages.0.lock().map_err(str_error)?;
        if !stages.get(&id).is_some_and(|stage| stage.job == key) {
            return Err("Preset Studio render is not active.".into());
        }
        stages.remove(&id).ok_or("Preset Studio render is not active.")?
    };
    worker(move || {
        let result = (|| {
            let frames = stage.frames.lock().map_err(str_error)?.frames()?;
            let input = frames.get(&0).ok_or("No Studio frames arrived.")?;
            let asset_id = uuid::Uuid::new_v4().to_string();
            let output = generated_media(&app, &format!("{asset_id}.mp4"))?;
            let tools = ffmpeg(&app);
            let encode = (|| {
                crate::media::title_stage::encode_studio_mp4(&tools, input, &output)?;
                let mut asset = tools.probe(&output, asset_id, &cache(&app)?)?;
                if asset.kind != "video" || !asset.duration.is_finite() || asset.duration <= 0.0 {
                    return Err("Preset Studio did not produce a readable MP4.".into());
                }
                asset.name = format!("{}.mp4", safe_name(&name));
                allow(&app, &output)?;
                allow_asset(&app, &asset);
                Ok(asset)
            })();
            if encode.is_err() { let _ = fs::remove_file(&output); }
            encode
        })();
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&key); }
        result
    }).await
}

#[tauri::command]
pub async fn upload_title_frames(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<()> {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err("Expected binary text animation frames.".into());
    };
    let header = |key| request.headers().get(key).and_then(|value| value.to_str().ok());
    let id = header("x-cutlane-job").ok_or("Missing text animation job.")?;
    let layer = header("x-cutlane-layer").and_then(|s| s.parse::<usize>().ok()).ok_or("Invalid text animation layer.")?;
    let offset = header("x-cutlane-offset").and_then(|s| s.parse::<usize>().ok()).ok_or("Invalid text animation offset.")?;
    let stage = app.state::<TitleExports>().0.lock().map_err(str_error)?.get(id).cloned()
        .ok_or("Text animation export is no longer active.")?;
    let stop = app.state::<EditorJobs>().0.lock().map_err(str_error)?.get(&stage.job).cloned()
        .ok_or("Text animation export is no longer active.")?;
    let data = data.clone();
    worker(move || {
        if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
        stage.frames.lock().map_err(str_error)?.upload(layer, offset, &data)
    }).await
}

/// Derive a still matte inside the local cutout worker without importing either image.
#[tauri::command]
pub async fn cutout_studio_still(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<tauri::ipc::Response> {
    let id = request.headers().get("x-cutlane-job").and_then(|v| v.to_str().ok())
        .ok_or("Missing Preset Studio job.")?.to_owned();
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected a PNG for image B.".into());
    };
    if bytes.len() < 33 || bytes.len() > 20 * 1024 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        || &bytes[12..16] != b"IHDR" {
        return Err("Image B must be a PNG smaller than 20 MB.".into());
    }
    let width = u32::from_be_bytes(bytes[16..20].try_into().unwrap());
    let height = u32::from_be_bytes(bytes[20..24].try_into().unwrap());
    if !(1..=2048).contains(&width) || !(1..=2048).contains(&height) {
        return Err("Image B is too large to prepare a subject.".into());
    }
    let input = bytes.clone();
    let stop = Arc::new(AtomicBool::new(false));
    {
        let state = app.state::<EditorJobs>();
        let mut active = state.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job to finish.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    worker(move || {
        let result = (|| {
            let work = tempfile::tempdir().map_err(str_error)?;
            let source = work.path().join("plate.png");
            let output = work.path().join("subject.png");
            fs::write(&source, &input).map_err(str_error)?;
            let tools = ffmpeg(&app);
            let asset = tools.probe(&source, id.clone(), work.path())?;
            if asset.kind != "image" { return Err("Image B is not a readable still image.".into()); }
            let home = app.path().app_data_dir().map_err(str_error)?;
            let (runtime, model) = crate::cutout::ensure_engine(&home.join("cutout-engine-v1"), &offline_flag(&app)?, &stop, |_, _| {})?;
            let executable = std::env::current_exe().map_err(str_error)?;
            crate::cutout::process(&tools, &asset, &output, &executable, &runtime, &model, &stop, |_, _| {})?;
            if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
            let bytes = fs::read(output).map_err(str_error)?;
            Ok(tauri::ipc::Response::new(bytes))
        })();
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        result
    }).await
}

#[tauri::command]
pub fn start_cutout(app: AppHandle, id: String, asset: Asset) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    if !matches!(asset.kind.as_str(), "image" | "video") || !asset.path.is_file() {
        return Err("Select an online video or image.".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() {
            return Err("Wait for the current background job or cancel it in Jobs.".into());
        }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent {
                id: id.clone(),
                name: format!("Remove background · {}", asset.name),
                state, progress, detail, deliverable: None,
            });
        };
        publish("running", 0.0, Some("Preparing cutout".into()));
        let result = (|| {
            let home = app.path().app_data_dir().map_err(str_error)?;
            let (runtime, model) = crate::cutout::ensure_engine(&home.join("cutout-engine-v1"), &offline_flag(&app)?, &stop,
                |value, stage| publish("running", value, Some(stage.into())))?;
            let output_dir = home.join("cutouts");
            fs::create_dir_all(&output_dir).map_err(str_error)?;
            let extension = if asset.kind == "image" { ".png" } else { ".webm" };
            let temporary = tempfile::Builder::new().suffix(extension)
                .tempfile_in(&output_dir).map_err(str_error)?.into_temp_path();
            let executable = std::env::current_exe().map_err(str_error)?;
            let tools = ffmpeg(&app);
            publish("running", 0.08, Some("Removing background".into()));
            crate::cutout::process(&tools, &asset, &temporary, &executable, &runtime, &model, &stop,
                |value, stage| publish("running", value, Some(stage.into())))?;
            if stop.load(Ordering::Relaxed) {
                return Err("Canceled".into());
            }
            let mut replacement = tools.probe(&temporary, id.clone(), &cache(&app)?)?;
            let output = output_dir.join(format!("{id}{extension}"));
            temporary.persist(&output).map_err(str_error)?;
            replacement.path = output;
            replacement.name = format!("{} · Cutout", asset.name);
            replacement.alpha_video = asset.kind == "video";
            replacement.original_asset_id = Some(asset.id.clone());
            allow_asset(&app, &replacement);
            Ok::<Asset, String>(replacement)
        })();
        match result {
            Ok(replacement) => {
                let _ = app.emit("cutlane-cutout-ready", replacement);
                publish("done", 1.0, Some("Transparent media is ready".into()));
            }
            Err(error) if error == "Canceled" => publish("canceled", 0.0, None),
            Err(error) => publish("failed", 0.0, Some(error)),
        }
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() {
            active.remove(&id);
        }
    });
    Ok(())
}

#[derive(Clone, Serialize)]
struct SilenceResult {
    id: String,
    pauses: Vec<crate::silence::SilenceRange>,
}

#[tauri::command]
pub fn start_pause_scan(
    app: AppHandle, id: String, asset: Asset, start: f64, seconds: f64, threshold: f64, minimum: f64,
) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    check_audio_range(&asset, start, seconds)?;
    if !(-70.0..=-10.0).contains(&threshold) || !(0.005..=80.0).contains(&minimum) {
        return Err("Choose a valid silence threshold and minimum pause length.".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job or cancel it in Jobs.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent {
                id: id.clone(), name: format!("Find pauses · {}", asset.name), state, progress, detail, deliverable: None,
            });
        };
        publish("running", 0.0, Some("Analyzing audio".into()));
        let result = crate::silence::detect_silence(&ffmpeg(&app), &asset.path, start, seconds, threshold, minimum, &stop);
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        match result {
            Ok(pauses) if !stop.load(Ordering::Relaxed) => {
                let _ = app.emit("cutlane-pauses-ready", SilenceResult { id: id.clone(), pauses });
                publish("done", 1.0, None);
            }
            Ok(_) => publish("canceled", 0.0, None),
            Err(error) if error == "Canceled" => publish("canceled", 0.0, None),
            Err(error) => publish("failed", 0.0, Some(error)),
        }
    });
    Ok(())
}

fn check_audio_range(asset: &Asset, start: f64, seconds: f64) -> Result<()> {
    if !matches!(asset.kind.as_str(), "audio" | "video") || !asset.audio || !asset.path.is_file()
        || !start.is_finite() || start < 0.0 || !(0.05..=1800.0).contains(&seconds)
        || !asset.duration.is_finite() || start + seconds > asset.duration + 0.05
    {
        return Err("Select an available clip with audio, up to 30 minutes long.".into());
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeScanTarget { clip_id: String, asset_id: String, source: f64, seconds: f64 }

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeScanItem { clip_id: String, head: f64, tail: f64 }

#[tauri::command]
pub async fn scan_audio_edges(app: AppHandle, id: String, assets: Vec<Asset>, targets: Vec<EdgeScanTarget>, threshold: f64, minimum: f64) -> Result<Vec<EdgeScanItem>> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    if targets.is_empty() || !(-70.0..=-10.0).contains(&threshold) || !(0.05..=2.0).contains(&minimum) {
        return Err("Select clips with audio and enter a valid silence threshold and duration.".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let state = app.state::<EditorJobs>();
        let mut active = state.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job or cancel it in Jobs.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    let job_app = app.clone();
    let job_id = id.clone();
    let result = worker(move || {
        let count = targets.len();
        let library: HashMap<_, _> = assets.iter().map(|asset| (asset.id.as_str(), asset)).collect();
        let mut found = Vec::new();
        let tools = ffmpeg(&job_app);
        for (index, target) in targets.into_iter().enumerate() {
            if stop.load(Ordering::Relaxed) { return Err("Canceled".into()); }
            let asset = library.get(target.asset_id.as_str()).ok_or("The clip's audio source is unavailable.")?;
            check_audio_range(asset, target.source, target.seconds)?;
            let _ = job_app.emit("cutlane-job", JobEvent { id: job_id.clone(), name: "Scan silent clip edges".into(),
                state: "running", progress: index as f64 / count as f64, detail: Some(asset.name.clone()), deliverable: None });
            let ranges = crate::silence::detect_silence(&tools, &asset.path, target.source, target.seconds, threshold, minimum, &stop)?;
            if let Some(edges) = crate::silence::silence_at_edges(&ranges, target.seconds) {
                found.push(EdgeScanItem { clip_id: target.clip_id, head: edges.head, tail: edges.tail });
            }
        }
        Ok(found)
    }).await;
    if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
    let state = match &result { Ok(_) => "done", Err(error) if error == "Canceled" => "canceled", _ => "failed" };
    let _ = app.emit("cutlane-job", JobEvent { id, name: "Scan silent clip edges".into(), state,
        progress: if result.is_ok() { 1.0 } else { 0.0 }, detail: result.as_ref().err().cloned(), deliverable: None });
    result
}

#[derive(Clone, Serialize)]
struct VisualScanResult {
    id: String,
    cuts: Option<Vec<f64>>,
    crop: Option<crate::media::visual_analysis::SourceCrop>,
}

#[tauri::command]
pub fn start_visual_scan(app: AppHandle, id: String, asset: Asset, start: f64, seconds: f64, threshold: f64, mode: String) -> Result<()> {
    use crate::media::visual_analysis::{detect_black_borders, detect_shots};
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    if !matches!(mode.as_str(), "shots" | "borders") || !start.is_finite() || start < 0.0 ||
        !(0.2..=1800.0).contains(&seconds) || !asset.duration.is_finite() || start + seconds > asset.duration + 0.05 ||
        asset.kind != "video" || !asset.path.is_file() {
        return Err("Select an available video clip between 0.2 seconds and 30 minutes long.".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() { return Err("Wait for the current background job or cancel it in Jobs.".into()); }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let scans_shots = mode == "shots";
        let label = if scans_shots { "Detect scene cuts" } else { "Detect black borders" };
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent {
                id: id.clone(), name: format!("{label} · {}", asset.name), state, progress, detail, deliverable: None,
            });
        };
        publish("running", 0.0, None);
        let tools = ffmpeg(&app);
        let result = if scans_shots {
            detect_shots(&tools, &asset.path, start, seconds, threshold, &stop)
                .map(|cuts| VisualScanResult { id: id.clone(), cuts: Some(cuts), crop: None })
        } else {
            detect_black_borders(&tools, &asset.path, start, seconds, &stop)
                .map(|crop| VisualScanResult { id: id.clone(), cuts: None, crop })
        };
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        match result {
            Ok(value) if !stop.load(Ordering::Relaxed) => {
                let _ = app.emit("cutlane-visual-scan-ready", value);
                publish("done", 1.0, None);
            }
            Ok(_) => publish("canceled", 0.0, None),
            Err(error) if error == "Canceled" => publish("canceled", 0.0, None),
            Err(error) => publish("failed", 0.0, Some(error)),
        }
    });
    Ok(())
}

#[derive(Clone, Serialize)]
struct CaptionResult {
    id: String,
    captions: Vec<crate::speech::Caption>,
}

#[derive(Clone, Serialize)]
struct SpeechIndexItem {
    id: String,
    asset: String,
    cues: Vec<crate::media::CaptionWord>,
    words: Vec<crate::media::CaptionWord>,
}

#[tauri::command]
pub fn start_speech_index(app: AppHandle, id: String, assets: Vec<Asset>, language: Option<String>) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    if assets.is_empty() || assets.iter().any(|asset| !asset.audio || !asset.duration.is_finite() || asset.duration < 0.05) {
        return Err("Choose available media with audio to index.".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() {
            return Err("Wait for the current background job or cancel it in Jobs.".into());
        }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent {
                id: id.clone(), name: "Index media speech".into(), state, progress, detail, deliverable: None,
            });
        };
        let tools = ffmpeg(&app);
        let count = assets.len();
        let mut failures = Vec::new();
        for (i, asset) in assets.into_iter().enumerate() {
            if stop.load(Ordering::Relaxed) { break; }
            let result = (|| {
                let mut cues = Vec::new();
                let mut words = Vec::new();
                let mut at = 0.0_f64;
                while asset.duration - at >= 0.05 {
                    let remaining = asset.duration - at;
                    let window = if remaining <= 600.05 { remaining } else { 600.0 };
                    let captions = crate::speech::transcribe_selected(&app, &tools, &asset.path, at, window, true, language.as_deref(), &stop, |progress, stage| {
                        let fraction = (at + window * progress) / asset.duration;
                        publish("running", (i as f64 + fraction) / count as f64, Some(format!("{} · {stage}", asset.name)));
                    })?;
                    for cue in captions {
                        cues.push(crate::media::CaptionWord { start: at + cue.start, end: at + cue.end, text: cue.text });
                        words.extend(cue.words.into_iter().map(|word| crate::media::CaptionWord {
                            start: at + word.start, end: at + word.end, text: word.text,
                        }));
                    }
                    at += window;
                }
                if !stop.load(Ordering::Relaxed) {
                    let _ = app.emit("cutlane-speech-index", SpeechIndexItem { id: id.clone(), asset: asset.id, cues, words });
                }
                Ok::<_, String>(())
            })();
            if let Err(error) = result {
                failures.push(format!("{}: {error}", asset.name));
            }
        }
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() { active.remove(&id); }
        if stop.load(Ordering::Relaxed) {
            publish("canceled", 0.0, None);
        } else if failures.is_empty() {
            publish("done", 1.0, None);
        } else {
            publish(if failures.len() == count { "failed" } else { "done" }, 1.0,
                Some(format!("{} of {count} sources failed. {}", failures.len(), failures[0])));
        }
    });
    Ok(())
}

#[tauri::command]
pub fn start_captions(
    app: AppHandle, id: String, asset: Asset, start: f64, seconds: f64, transcript: Option<bool>, language: Option<String>,
) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(str_error)?;
    check_audio_range(&asset, start, seconds)?;
    let stop = Arc::new(AtomicBool::new(false));
    {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() {
            return Err("Wait for the current background job or cancel it in Jobs.".into());
        }
        active.insert(id.clone(), stop.clone());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let publish = |state, progress, detail| {
            let _ = app.emit("cutlane-job", JobEvent {
                id: id.clone(), name: format!("{} · {}", if transcript.unwrap_or(false) { "Transcribe speech" } else { "Auto captions" }, asset.name), state, progress, detail, deliverable: None,
            });
        };
        let result = crate::speech::transcribe_selected(&app, &ffmpeg(&app), &asset.path, start, seconds, false, language.as_deref(), &stop,
            |value, stage| publish("running", value, Some(stage.into())));
        if let Ok(mut active) = app.state::<EditorJobs>().0.lock() {
            active.remove(&id);
        }
        match result {
            Ok(captions) if !stop.load(Ordering::Relaxed) => {
                let _ = app.emit("cutlane-captions-ready", CaptionResult { id: id.clone(), captions });
                publish("done", 1.0, None);
            }
            Ok(_) => publish("canceled", 0.0, None),
            Err(error) if error == "Canceled" => publish("canceled", 0.0, None),
            Err(error) => publish("failed", 0.0, Some(error)),
        }
    });
    Ok(())
}

#[tauri::command]
pub fn cancel_job(jobs: State<'_, EditorJobs>, id: String) -> Result<()> {
    if let Some(flag) = jobs.0.lock().map_err(str_error)?.get(&id) {
        flag.store(true, Ordering::Relaxed);
    }
    Ok(())
}

#[tauri::command]
pub async fn save_photo(request: tauri::ipc::Request<'_>) -> Result<Option<PathBuf>> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Could not read the rendered photo.".into());
    };
    let ext = request
        .headers()
        .get("x-cutlane-photo-ext")
        .and_then(|value| value.to_str().ok())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_else(|| "png".into());
    let (filter_label, extensions, default_ext): (&str, &[&str], &str) = match ext.as_str() {
        "jpg" | "jpeg" => {
            if !bytes.starts_with(b"\xff\xd8\xff") {
                return Err("The rendered photo is not a JPEG.".into());
            }
            ("JPEG image", &["jpg", "jpeg"], "jpg")
        }
        "webp" => {
            if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
                return Err("The rendered photo is not a WebP image.".into());
            }
            ("WebP image", &["webp"], "webp")
        }
        _ => {
            if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
                return Err("The rendered photo is not a PNG.".into());
            }
            ("PNG image", &["png"], "png")
        }
    };
    let name = request
        .headers()
        .get("x-cutlane-photo")
        .and_then(|value| value.to_str().ok())
        .map(safe_name)
        .unwrap_or_else(|| "Cutlane".into());
    let bytes = bytes.clone();
    worker(move || {
        let Some(mut output) = FileDialog::new()
            .add_filter(filter_label, extensions)
            .set_file_name(format!("{name}.{default_ext}"))
            .save_file()
        else {
            return Ok(None);
        };
        if output.extension().is_none() {
            output.set_extension(default_ext);
        }
        let parent = output.parent().ok_or("Invalid photo path.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(&bytes).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    })
    .await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhotoProjectSaveResult {
    pub canceled: bool,
    pub path: Option<PathBuf>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhotoProjectOpenResult {
    pub canceled: bool,
    pub path: Option<PathBuf>,
    pub name: Option<String>,
    pub content: Option<String>,
}

#[tauri::command]
pub async fn save_photo_project(
    name: String,
    content: String,
    path: Option<PathBuf>,
) -> Result<PhotoProjectSaveResult> {
    if content.trim().is_empty() {
        return Err("Photo project content is empty.".into());
    }
    worker(move || {
        let output = if let Some(existing) = path {
            existing
        } else {
            let Some(file) = FileDialog::new()
                .add_filter("Cutlane photo project", &["clphoto"])
                .set_file_name(format!("{}.clphoto", safe_name(&name)))
                .save_file()
            else {
                return Ok(PhotoProjectSaveResult {
                    canceled: true,
                    path: None,
                });
            };
            file.with_extension("clphoto")
        };
        let parent = output.parent().ok_or("Invalid photo project path.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(content.as_bytes()).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(PhotoProjectSaveResult {
            canceled: false,
            path: Some(output),
        })
    })
    .await
}

#[tauri::command]
pub async fn open_photo_project() -> Result<PhotoProjectOpenResult> {
    worker(move || {
        let Some(path) = FileDialog::new()
            .add_filter("Cutlane photo project", &["clphoto"])
            .pick_file()
        else {
            return Ok(PhotoProjectOpenResult {
                canceled: true,
                path: None,
                name: None,
                content: None,
            });
        };
        let content = fs::read_to_string(&path)
            .map_err(|error| format!("Could not read photo project. {error}"))?;
        let name = path
            .file_name()
            .and_then(|value| value.to_str())
            .map(ToOwned::to_owned);
        Ok(PhotoProjectOpenResult {
            canceled: false,
            path: Some(path),
            name,
            content: Some(content),
        })
    })
    .await
}


#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub cpu_percent: f32,
    pub ram_percent: f32,
    pub ram_used_mb: u64,
    pub ram_total_mb: u64,
    pub cores: usize,
}

#[cfg(windows)]
static PREV_CPU_TIMES: Mutex<Option<(u64, u64)>> = Mutex::new(None);

#[cfg(windows)]
#[repr(C)]
struct WinMemoryStatusEx {
    dw_length: u32,
    dw_memory_load: u32,
    ull_total_phys: u64,
    ull_avail_phys: u64,
    ull_total_page_file: u64,
    ull_avail_page_file: u64,
    ull_total_virtual: u64,
    ull_avail_virtual: u64,
    ull_avail_extended_virtual: u64,
}

#[cfg(windows)]
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct WinFileTime {
    dw_low_date_time: u32,
    dw_high_date_time: u32,
}

#[cfg(windows)]
impl WinFileTime {
    fn to_u64(self) -> u64 {
        ((self.dw_high_date_time as u64) << 32) | (self.dw_low_date_time as u64)
    }
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GlobalMemoryStatusEx(lp_buffer: *mut WinMemoryStatusEx) -> i32;
    fn GetSystemTimes(
        lp_idle_time: *mut WinFileTime,
        lp_kernel_time: *mut WinFileTime,
        lp_user_time: *mut WinFileTime,
    ) -> i32;
}

#[tauri::command]
pub fn get_system_stats() -> SystemStats {
    let cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);

    #[cfg(windows)]
    {
        let mut mem = WinMemoryStatusEx {
            dw_length: std::mem::size_of::<WinMemoryStatusEx>() as u32,
            dw_memory_load: 0,
            ull_total_phys: 0,
            ull_avail_phys: 0,
            ull_total_page_file: 0,
            ull_avail_page_file: 0,
            ull_total_virtual: 0,
            ull_avail_virtual: 0,
            ull_avail_extended_virtual: 0,
        };
        let (ram_percent, ram_used_mb, ram_total_mb) = unsafe {
            if GlobalMemoryStatusEx(&mut mem) != 0 && mem.ull_total_phys > 0 {
                let total_mb = mem.ull_total_phys / (1024 * 1024);
                let avail_mb = mem.ull_avail_phys / (1024 * 1024);
                let used_mb = total_mb.saturating_sub(avail_mb);
                let pct = ((used_mb as f64 / total_mb as f64) * 100.0).clamp(0.0, 100.0) as f32;
                (pct, used_mb, total_mb)
            } else {
                (0.0, 0, 0)
            }
        };

        let mut idle_ft = WinFileTime::default();
        let mut kernel_ft = WinFileTime::default();
        let mut user_ft = WinFileTime::default();
        let cpu_percent = unsafe {
            if GetSystemTimes(&mut idle_ft, &mut kernel_ft, &mut user_ft) != 0 {
                let idle = idle_ft.to_u64();
                let total = kernel_ft.to_u64().saturating_add(user_ft.to_u64());
                if let Ok(mut guard) = PREV_CPU_TIMES.lock() {
                    let result = if let Some((prev_idle, prev_total)) = *guard {
                        let d_idle = idle.saturating_sub(prev_idle);
                        let d_total = total.saturating_sub(prev_total);
                        if d_total > 0 {
                            let busy = d_total.saturating_sub(d_idle);
                            ((busy as f64 / d_total as f64) * 100.0).clamp(0.0, 100.0) as f32
                        } else {
                            0.0
                        }
                    } else {
                        0.0
                    };
                    *guard = Some((idle, total));
                    result
                } else {
                    0.0
                }
            } else {
                0.0
            }
        };

        SystemStats {
            cpu_percent: cpu_percent.round(),
            ram_percent: ram_percent.round(),
            ram_used_mb,
            ram_total_mb,
            cores,
        }
    }

    #[cfg(not(windows))]
    {
        SystemStats {
            cpu_percent: 0.0,
            ram_percent: 0.0,
            ram_used_mb: 0,
            ram_total_mb: 0,
            cores,
        }
    }
}


#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiHttpResponse {
    pub status: u16,
    pub body: String,
}

fn validate_ai_url(url: &str) -> Result<()> {
    let parsed = reqwest::Url::parse(url.trim())
        .map_err(|_| "Invalid AI provider URL.".to_string())?;
    if !parsed.username().is_empty() || parsed.password().is_some() || parsed.fragment().is_some() {
        return Err("AI provider URLs must not include credentials or fragments.".into());
    }
    match (parsed.scheme(), parsed.host_str()) {
        ("https", Some(_)) | ("http", Some("localhost" | "127.0.0.1" | "[::1]")) => Ok(()),
        _ => Err("Use HTTPS for remote providers. HTTP is only allowed for localhost.".into()),
    }
}

#[tauri::command]
pub async fn ai_http_get(
    url: String,
    headers: HashMap<String, String>,
) -> Result<AiHttpResponse> {
    validate_ai_url(&url)?;
    tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;
        let mut req = client.get(&url);
        for (k, v) in headers {
            req = req.header(k.as_str(), v.as_str());
        }
        let resp = req.send().map_err(|e| format!("Network request failed: {}", e.without_url()))?;
        let status = resp.status().as_u16();
        let text = resp
            .text()
            .map_err(|e| format!("Failed reading response body: {}", e.without_url()))?;
        Ok(AiHttpResponse { status, body: text })
    })
    .await
    .map_err(|e| format!("AI HTTP task failed: {e}"))?
}

#[tauri::command]
pub async fn ai_http_post(
    url: String,
    headers: HashMap<String, String>,
    body: String,
    timeout_seconds: Option<u64>,
) -> Result<AiHttpResponse> {
    validate_ai_url(&url)?;
    tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(timeout_seconds.unwrap_or(45).clamp(1, 120)))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;
        let mut req = client.post(&url).body(body);
        for (k, v) in headers {
            req = req.header(k.as_str(), v.as_str());
        }
        let resp = req.send().map_err(|e| format!("Network request failed: {}", e.without_url()))?;
        let status = resp.status().as_u16();
        use std::io::Read;
        // Keep enough room for one base64 image plus metadata, without buffering unbounded bodies.
        const MAX_AI_RESPONSE_BYTES: usize = 25 * 1024 * 1024;
        let mut bytes = Vec::new();
        resp.take(MAX_AI_RESPONSE_BYTES as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "Failed reading the AI provider response.".to_string())?;
        if bytes.len() > MAX_AI_RESPONSE_BYTES {
            return Err("The AI provider response was too large.".into());
        }
        let body = String::from_utf8(bytes).map_err(|_| "The AI provider did not return UTF-8 JSON.".to_string())?;
        Ok(AiHttpResponse { status, body })
    })
    .await
    .map_err(|e| format!("AI HTTP task failed: {e}"))?
}

fn sanitize_provider_id(provider: &str) -> Result<String> {
    let cleaned: String = provider
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() || cleaned.len() > 48 {
        return Err("Invalid AI provider identifier.".into());
    }
    Ok(cleaned)
}

#[cfg(windows)]
mod win_cred {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;

    const CRED_TYPE_GENERIC: u32 = 1;
    const CRED_PERSIST_LOCAL_MACHINE: u32 = 2;

    #[repr(C)]
    struct CredentialW {
        flags: u32,
        type_: u32,
        target_name: *mut u16,
        comment: *mut u16,
        last_written: [u32; 2],
        credential_blob_size: u32,
        credential_blob: *mut u8,
        persist: u32,
        attribute_count: u32,
        attributes: *mut std::ffi::c_void,
        target_alias: *mut u16,
        user_name: *mut u16,
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn CredWriteW(credential: *const CredentialW, flags: u32) -> i32;
        fn CredReadW(
            target_name: *const u16,
            type_: u32,
            flags: u32,
            credential: *mut *mut CredentialW,
        ) -> i32;
        fn CredDeleteW(target_name: *const u16, type_: u32, flags: u32) -> i32;
        fn CredFree(buffer: *mut std::ffi::c_void);
    }

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    pub fn write_secret(target: &str, secret: &str) -> std::result::Result<(), String> {
        let mut target_w = to_wide(target);
        let mut user_w = to_wide("Cutlane");
        let mut blob = secret.as_bytes().to_vec();
        let cred = CredentialW {
            flags: 0,
            type_: CRED_TYPE_GENERIC,
            target_name: target_w.as_mut_ptr(),
            comment: ptr::null_mut(),
            last_written: [0, 0],
            credential_blob_size: blob.len() as u32,
            credential_blob: blob.as_mut_ptr(),
            persist: CRED_PERSIST_LOCAL_MACHINE,
            attribute_count: 0,
            attributes: ptr::null_mut(),
            target_alias: ptr::null_mut(),
            user_name: user_w.as_mut_ptr(),
        };
        let ok = unsafe { CredWriteW(&cred, 0) };
        if ok == 0 {
            Err("Could not save API key to Windows Credential Manager.".into())
        } else {
            Ok(())
        }
    }

    pub fn read_secret(target: &str) -> std::result::Result<Option<String>, String> {
        let target_w = to_wide(target);
        let mut ptr_cred: *mut CredentialW = ptr::null_mut();
        let ok = unsafe { CredReadW(target_w.as_ptr(), CRED_TYPE_GENERIC, 0, &mut ptr_cred) };
        if ok == 0 || ptr_cred.is_null() {
            return Ok(None);
        }
        let result = unsafe {
            let cred = &*ptr_cred;
            if cred.credential_blob.is_null() || cred.credential_blob_size == 0 {
                None
            } else {
                let slice = std::slice::from_raw_parts(
                    cred.credential_blob,
                    cred.credential_blob_size as usize,
                );
                String::from_utf8(slice.to_vec()).ok()
            }
        };
        unsafe { CredFree(ptr_cred as *mut std::ffi::c_void) };
        Ok(result)
    }

    pub fn delete_secret(target: &str) -> std::result::Result<(), String> {
        let target_w = to_wide(target);
        unsafe {
            let _ = CredDeleteW(target_w.as_ptr(), CRED_TYPE_GENERIC, 0);
        }
        Ok(())
    }
}

#[cfg(not(windows))]
static FALLBACK_AI_KEYS: std::sync::OnceLock<Mutex<HashMap<String, String>>> = std::sync::OnceLock::new();

#[tauri::command]
pub fn set_ai_api_key(provider: String, api_key: String) -> Result<()> {
    let clean = sanitize_provider_id(&provider)?;
    let target = format!("Cutlane:ai:{clean}");
    #[cfg(windows)]
    {
        if api_key.trim().is_empty() {
            win_cred::delete_secret(&target)
        } else {
            win_cred::write_secret(&target, api_key.trim())
        }
    }
    #[cfg(not(windows))]
    {
        let map = FALLBACK_AI_KEYS.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(mut guard) = map.lock() {
            if api_key.trim().is_empty() {
                guard.remove(&target);
            } else {
                guard.insert(target, api_key.trim().to_string());
            }
        }
        Ok(())
    }
}

#[tauri::command]
pub fn get_ai_api_key(provider: String) -> Result<Option<String>> {
    let clean = sanitize_provider_id(&provider)?;
    let target = format!("Cutlane:ai:{clean}");
    #[cfg(windows)]
    {
        win_cred::read_secret(&target)
    }
    #[cfg(not(windows))]
    {
        let map = FALLBACK_AI_KEYS.get_or_init(|| Mutex::new(HashMap::new()));
        Ok(map.lock().ok().and_then(|g| g.get(&target).cloned()))
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folders_expand_in_order_and_ignore_non_media() {
        let work = tempfile::tempdir().unwrap();
        let sub = work.path().join("sub");
        fs::create_dir(&sub).unwrap();
        let first = work.path().join("a.MP4");
        let second = sub.join("b.gif");
        for path in [&first, &second, &sub.join("notes.txt")] { fs::write(path, []).unwrap(); }
        assert_eq!(expand_media_paths(vec![work.path().to_path_buf(), second.clone()]), vec![first, second]);
    }

}
