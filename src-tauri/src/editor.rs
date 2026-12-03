use crate::media::{
    error_tail, export_with_options, quiet_cmd, str_error, title_frame_plan, title_stage::TitleStage, Asset, ExportFormat,
    ExportOptions, ExportRange, Ffmpeg, Project, TitleFramePlan,
};
use crate::project_file::{self, ProjectDocument, SavedHistory};
use rfd::FileDialog;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};

type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
pub struct EditorJobs(
    Mutex<HashMap<String, Arc<AtomicBool>>>,
    Mutex<VecDeque<(String, PathBuf)>>,
);

fn remember_output(app: &AppHandle, id: &str, path: &Path) {
    if let Ok(mut outputs) = app.state::<EditorJobs>().1.lock() {
        outputs.push_front((id.into(), path.to_owned()));
        outputs.truncate(30);
    }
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

#[derive(Default)]
pub struct TitleExports(Mutex<HashMap<String, FrameStage>>);

fn cache(app: &AppHandle) -> Result<PathBuf> {
    let path = app.path().app_cache_dir().map_err(str_error)?.join("media");
    fs::create_dir_all(&path).map_err(str_error)?;
    Ok(path)
}
fn allow(app: &AppHandle, path: &Path) -> Result<()> {
    app.asset_protocol_scope()
        .allow_file(path)
        .map_err(str_error)
}
fn allow_asset(app: &AppHandle, asset: &Asset) {
    for path in std::iter::once(&asset.path)
        .chain(asset.poster.iter())
        .chain(asset.proxy.iter())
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

const MEDIA_EXTENSIONS: &[&str] = &[
    "mp4", "mov", "mkv", "webm", "avi", "m4v", "wav", "mp3", "m4a", "flac",
    "ogg", "aac", "jpg", "jpeg", "png", "webp", "bmp", "gif", "tif", "tiff",
];

fn generated_media(app: &AppHandle, filename: &str) -> Result<PathBuf> {
    let folder = app.path().app_local_data_dir().map_err(str_error)?.join("generated-media");
    fs::create_dir_all(&folder).map_err(str_error)?;
    Ok(folder.join(filename))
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
pub async fn save_voice_take(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<Asset> {
    let tauri::ipc::InvokeBody::Raw(audio) = request.body() else {
        return Err("Could not read the microphone recording.".into());
    };
    if audio.is_empty() {
        return Err("Record some audio before saving a take.".into());
    }
    let audio = audio.clone();
    worker(move || {
        let id = uuid::Uuid::new_v4().to_string();
        let recording = generated_media(&app, &format!("{id}.webm"))?;
        let mut source = tempfile::NamedTempFile::new().map_err(str_error)?;
        source.write_all(&audio).map_err(str_error)?;
        drop(audio);
        let tools = ffmpeg(&app);
        let result = quiet_cmd(&tools.ffmpeg).args(["-nostdin", "-v", "error", "-i"])
            .arg(source.path())
            .args(["-map", "0:a:0", "-vn", "-c:a", "libopus", "-ac", "1", "-b:a", "96k"])
            .arg(&recording).output().map_err(str_error)?;
        if !result.status.success() {
            let _ = fs::remove_file(&recording);
            return Err(error_tail(&result.stderr));
        }
        let mut take = tools.probe(&recording, id, &cache(&app)?)?;
        take.name = "Voice-over".into();
        allow_asset(&app, &take);
        Ok(take)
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

fn probe_paths(app: &AppHandle, paths: Vec<PathBuf>) -> Result<Vec<Asset>> {
    let tools = ffmpeg(app);
    let dir = cache(app)?;
    let mut assets = vec![];
    let mut errors = vec![];
    for path in expand_media_paths(paths) {
        match tools.probe(&path, uuid::Uuid::new_v4().to_string(), &dir) {
            Ok(asset) => {
                allow_asset(app, &asset);
                assets.push(asset);
            }
            Err(error) => errors.push(format!("{}: {error}", path.display())),
        }
    }
    if !errors.is_empty() {
        let _ = app.emit("cutlane-import-errors", errors.clone());
    }
    if assets.is_empty() && !errors.is_empty() {
        return Err(errors.join("\n"));
    }
    Ok(assets)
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
                candidate.alpha_video = asset.alpha_video;
                allow_asset(&app, &candidate);
                candidate.organization = asset.organization;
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
        if replacement.kind != asset.kind
            || (replacement.kind != "image" && replacement.duration + 0.04 < minimum)
        {
            return Err(
                "The replacement must match the media type and cover the full edited source range."
                    .into(),
            );
        }
        replacement.organization = asset.organization;
        allow_asset(&app, &replacement);
        Ok(Some(replacement))
    })
    .await
}

#[tauri::command]
pub async fn create_proxy(app: AppHandle, mut asset: Asset) -> Result<Asset> {
    worker(move || {
        if asset.alpha_video { return Err("Transparent cutouts use their original preview.".into()); }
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
}

fn read_project(app: &AppHandle, file: &Path) -> Result<ProjectDocument> {
    let document = project_file::read(file)?;
    for asset in document.assets() {
        allow_asset(app, asset);
    }
    Ok(document)
}
fn backup_path(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_data_dir().map_err(str_error)?;
    fs::create_dir_all(&dir).map_err(str_error)?;
    Ok(dir.join("latest.cutlane"))
}

#[tauri::command]
pub async fn backup_project(app: AppHandle, project: Project, history: Option<SavedHistory>) -> Result<()> {
    worker(move || project_file::write(&backup_path(&app)?, ProjectDocument { project, history })).await
}

#[tauri::command]
pub async fn recover_project(app: AppHandle) -> Result<Option<ProjectDocument>> {
    worker(move || {
        let path = backup_path(&app)?;
        if !path.is_file() {
            return Ok(None);
        }
        read_project(&app, &path).map(Some)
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
        let document = read_project(&app, &path)
            .map_err(|error| format!("Could not open project. {error}"))?;
        Ok(Some(Loaded { path, document }))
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
pub async fn save_project(project: Project, path: Option<PathBuf>, history: Option<SavedHistory>) -> Result<Option<PathBuf>> {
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
        project_file::write(&path, ProjectDocument { project, history })?;
        Ok(Some(path))
    })
    .await
}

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
    range: Option<ExportRange>) -> Result<Vec<TitleFramePlan>> {
    let titles = title_frame_plan(project, range);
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
    format: Option<ExportFormat>, bitrate: Option<u32>,
) -> Result<bool> {
    let options = ExportOptions { format: format.unwrap_or_default(), bitrate, legacy_fallback: format.is_none() };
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
                let titles = register_export_frames(&app, &id, &frame_id, &project, range)?;
                if !titles.is_empty() {
                    let payload = BatchFrames { batch: id.clone(), frames: ExportStart { id: frame_id.clone(), titles },
                        width: project.width, height: project.height };
                    if let Err(error) = app.emit("cutlane-export-frames", &payload) {
                        if let Ok(mut stages) = app.state::<TitleExports>().0.lock() { stages.remove(&frame_id); }
                        return Err(str_error(error));
                    }
                }
                render_export(&app, &project, &output, &quality, range, &stop, &frame_id, false, options, current)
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
pub async fn start_export(
    app: AppHandle,
    project: Project,
    quality: String,
    range: Option<ExportRange>,
    format: Option<ExportFormat>,
    bitrate: Option<u32>,
) -> Result<Option<ExportStart>> {
    let options = ExportOptions { format: format.unwrap_or_default(), bitrate, legacy_fallback: format.is_none() };
    options.format.validate_bitrate(bitrate)?;
    project.validate()?;
    if let Some(range) = range {
        project.validate_range(range)?;
    }
    if project.duration() == 0.0 {
        return Err("Place a clip on the timeline before exporting.".into());
    }
    let extension = options.format.extension();
    let filename = format!("{}.{extension}", safe_name(&project.name));
    let output = worker(move || {
        Ok(FileDialog::new()
            .add_filter(options.format.label(), &[extension])
            .set_file_name(filename)
            .save_file())
    })
    .await?;
    let Some(output) = output else {
        return Ok(None);
    };
    let output = output.with_extension(extension);
    let id = uuid::Uuid::new_v4().to_string();
    let stop = Arc::new(AtomicBool::new(false));
    let titles = {
        let jobs = app.state::<EditorJobs>();
        let mut active = jobs.0.lock().map_err(str_error)?;
        if !active.is_empty() {
            return Err("Wait for the current background job or cancel it in Jobs.".into());
        }
        let titles = if options.format.picture() {
            register_export_frames(&app, &id, &id, &project, range)?
        } else {
            vec![]
        };
        active.insert(id.clone(), stop.clone());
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
                    deliverable: (state == "done").then_some("file"),
                },
            );
        };
        publish("running", 0.0, None);
        let result = render_export(&app, &project, &output, &quality, range, &stop, &job_id, true, options,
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
            let (runtime, model) = crate::cutout::ensure_engine(&home.join("cutout-engine-v1"), &stop,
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

#[derive(Clone, Serialize)]
struct CaptionResult {
    id: String,
    captions: Vec<crate::speech::Caption>,
}

#[tauri::command]
pub fn start_captions(
    app: AppHandle, id: String, asset: Asset, start: f64, seconds: f64, transcript: Option<bool>,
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
        let result = crate::speech::transcribe(&ffmpeg(&app), &asset.path, start, seconds, &stop,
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
    let tauri::ipc::InvokeBody::Raw(png) = request.body() else {
        return Err("Could not read the rendered photo.".into());
    };
    if !png.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("The rendered photo is not a PNG.".into());
    }
    let name = request
        .headers()
        .get("x-cutlane-photo")
        .and_then(|value| value.to_str().ok())
        .map(safe_name)
        .unwrap_or_else(|| "Cutlane".into());
    let png = png.clone();
    worker(move || {
        let Some(mut output) = FileDialog::new()
            .add_filter("PNG image", &["png"])
            .set_file_name(format!("{name}.png"))
            .save_file()
        else {
            return Ok(None);
        };
        if output.extension().is_none() {
            output.set_extension("png");
        }
        let parent = output.parent().ok_or("Invalid photo path.")?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
        temp.write_all(&png).map_err(str_error)?;
        temp.as_file().sync_all().map_err(str_error)?;
        temp.persist(&output).map_err(str_error)?;
        Ok(Some(output))
    })
    .await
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
