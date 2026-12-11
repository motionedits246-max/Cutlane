use crate::media::{str_error, Asset, Project};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::io::{BufReader, BufWriter, Write};
use std::path::{Component, Path, PathBuf};

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize, Serialize)]
pub struct SavedHistory {
    assets: Vec<Asset>,
    #[serde(flatten)]
    snapshots: serde_json::Map<String, serde_json::Value>,
}

#[derive(Serialize)]
pub struct ProjectDocument {
    pub project: Project,
    pub history: Option<SavedHistory>,
}

#[derive(Serialize, Deserialize)]
struct FileProject {
    #[serde(flatten)]
    project: Project,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    history: Option<SavedHistory>,
}

impl ProjectDocument {
    pub fn assets(&self) -> impl Iterator<Item = &Asset> {
        self.project.assets.iter().chain(self.history.iter().flat_map(|history| &history.assets))
    }

    fn assets_mut(&mut self) -> impl Iterator<Item = &mut Asset> {
        self.project.assets.iter_mut().chain(self.history.iter_mut().flat_map(|history| &mut history.assets))
    }
}

fn asset_paths_mut(asset: &mut Asset) -> impl Iterator<Item = &mut PathBuf> {
    std::iter::once(&mut asset.path).chain(asset.poster.iter_mut()).chain(asset.proxy.iter_mut())
        .chain(asset.optimized.iter_mut())
}

fn asset_relative_path(path: &Path) -> bool {
    let mut parts = path.components();
    parts.next() == Some(Component::Normal("Media".as_ref()))
        && parts.as_path().components().next().is_some()
        && parts.all(|part| matches!(part, Component::Normal(_)))
}

pub fn read(file: &Path) -> Result<ProjectDocument> {
    let reader = BufReader::new(fs::File::open(file).map_err(str_error)?);
    let stored: FileProject = serde_json::from_reader(reader).map_err(str_error)?;
    decode(file, stored)
}

fn revision(data: &[u8]) -> String {
    Sha256::digest(data).iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn read_revision(file: &Path) -> Result<(ProjectDocument, String)> {
    let data = fs::read(file).map_err(str_error)?;
    let stored = serde_json::from_slice(&data).map_err(str_error)?;
    Ok((decode(file, stored)?, revision(&data)))
}

fn decode(file: &Path, stored: FileProject) -> Result<ProjectDocument> {
    stored.project.validate()?;
    let mut document = ProjectDocument { project: stored.project, history: stored.history };
    let parent = file.parent().ok_or("Invalid project path.")?;
    for asset in document.assets_mut() {
        for path in asset_paths_mut(asset) {
            if path.is_absolute() { continue; }
            if !asset_relative_path(path) { return Err("Invalid relative media path in this project.".into()); }
            *path = parent.join(&*path);
        }
        if asset.proxy.as_ref().is_some_and(|path| !path.is_file()) {
            asset.proxy = None;
        }
        if asset.optimized.as_ref().is_some_and(|path| !path.is_file()) {
            asset.optimized = None;
        }
    }
    Ok(document)
}

pub fn write_checked(file: &Path, document: ProjectDocument, expected: Option<&str>) -> Result<String> {
    let mut lock_name = file.as_os_str().to_os_string();
    lock_name.push(".lock");
    let lock = fs::File::options().read(true).write(true).create(true).truncate(false).open(lock_name).map_err(str_error)?;
    lock.try_lock().map_err(|_| "The project is being saved by another Cutlane session. Try again.".to_owned())?;
    let result = (|| {
        if let Some(expected) = expected {
            let disk = fs::read(file).map_err(|error| format!("Could not verify the saved project. {error}"))?;
            if revision(&disk) != expected { return Err("Project changed on disk.".into()); }
        }
        write(file, document)?;
        let updated = fs::read(file).map_err(str_error)?;
        Ok(revision(&updated))
    })();
    let unlocked = lock.unlock().map_err(str_error);
    result.and_then(|stamp| unlocked.map(|()| stamp))
}

pub fn write(file: &Path, mut document: ProjectDocument) -> Result<()> {
    document.project.validate()?;
    let parent = file.parent().ok_or("Invalid project path.")?;
    for asset in document.assets_mut() {
        for media in asset_paths_mut(asset) {
            if let Ok(relative) = media.strip_prefix(parent) {
                if asset_relative_path(relative) { *media = relative.to_path_buf(); }
            }
        }
    }
    let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(str_error)?;
    let mut writer = BufWriter::new(temp.as_file_mut());
    let stored = FileProject { project: document.project, history: document.history };
    serde_json::to_writer_pretty(&mut writer, &stored).map_err(str_error)?;
    writer.write_all(b"\n").map_err(str_error)?;
    writer.flush().map_err(str_error)?;
    drop(writer);
    temp.as_file().sync_all().map_err(str_error)?;
    temp.persist(file).map_err(str_error)?;
    Ok(())
}

fn collect_file(path: &Path, media: &Path, files: &mut HashMap<PathBuf, PathBuf>) -> Result<PathBuf> {
    if let Some(existing) = files.get(path) { return Ok(existing.clone()); }
    let index = files.len() + 1;
    let extension = path.extension().and_then(|value| value.to_str())
        .filter(|value| value.len() <= 16 && value.bytes().all(|byte| byte.is_ascii_alphanumeric()));
    let mut filename = PathBuf::from(format!("media-{index}"));
    if let Some(ext) = extension { filename.set_extension(ext); }
    fs::copy(path, media.join(&filename)).map_err(str_error)?;
    let relative = Path::new("Media").join(filename);
    files.insert(path.to_owned(), relative.clone());
    Ok(relative)
}

pub fn collect(mut document: ProjectDocument, destination: &Path, name: &str) -> Result<PathBuf> {
    document.project.validate()?;
    let output = destination.join(format!("{name} - Collected"));
    if output.exists() {
        return Err(format!("{} already exists. Choose a different destination.", output.display()));
    }
    for asset in &document.project.assets {
        if !asset.path.is_file() {
            return Err(format!("Relink {} before collecting this project.", asset.name));
        }
    }
    let temp = tempfile::tempdir_in(destination).map_err(str_error)?;
    let media = temp.path().join("Media");
    fs::create_dir(&media).map_err(str_error)?;
    let mut copied = HashMap::new();
    for asset in document.assets_mut() {
        if asset.path.is_file() {
            asset.path = collect_file(&asset.path, &media, &mut copied)?;
        }
        asset.poster = asset.poster.as_ref().filter(|path| path.is_file())
            .map(|path| collect_file(path, &media, &mut copied)).transpose()?;
        asset.proxy = None;
        asset.optimized = None;
    }
    let filename = format!("{name}.cutlane");
    write(&temp.path().join(&filename), document)?;
    if output.exists() { return Err(format!("{} already exists.", output.display())); }
    fs::rename(temp.path(), &output).map_err(str_error)?;
    Ok(output.join(filename))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn project() -> Project {
        serde_json::from_value(json!({
            "version": 1, "name": "Test project", "width": 1920, "height": 1080, "fps": 30,
            "assets": [], "tracks": [], "clips": []
        })).unwrap()
    }

    #[test]
    fn legacy_files_are_readable_and_sections_round_trip() {
        let work = tempfile::tempdir().unwrap();
        let file = work.path().join("test.cutlane");
        fs::write(&file, serde_json::to_vec(&project()).unwrap()).unwrap();
        let legacy = read(&file).unwrap();
        assert!(legacy.history.is_none());
        assert_eq!(legacy.project.review_status, None);
        let mut approved = legacy.project;
        approved.review_status = Some(crate::media::ReviewStatus::Approved);
        write(&file, ProjectDocument { project: approved, history: Some(SavedHistory { assets: vec![],
            snapshots: serde_json::from_value(json!({"version":1,"past":[{"name":"before"}],"future":[{"name":"after"}]})).unwrap() }) }).unwrap();
        let doc = read(&file).unwrap();
        assert_eq!(doc.project.name, "Test project");
        assert_eq!(doc.project.review_status, Some(crate::media::ReviewStatus::Approved));
        assert_eq!(doc.history.unwrap().snapshots["future"][0]["name"], "after");
        let old: Project = serde_json::from_reader(fs::File::open(file).unwrap()).unwrap();
        assert_eq!(old.name, "Test project");
    }

    #[test]
    fn sequence_canvas_round_trips_without_resizing_the_project() {
        let work = tempfile::tempdir().unwrap();
        let file = work.path().join("highlights.cutlane");
        let mut current = project();
        current.sequences = serde_json::from_value(json!([
            { "id": "legacy", "name": "Legacy timeline", "tracks": [], "clips": [] },
            { "id": "short", "name": "Short", "tracks": [], "clips": [],
              "canvas": { "width": 1080, "height": 1920 } }
        ])).unwrap();
        write(&file, ProjectDocument { project: current, history: None }).unwrap();
        let mut saved = read(&file).unwrap().project;
        assert_eq!((saved.width, saved.height), (1920, 1080));
        assert!(saved.sequences[0].canvas.is_none());
        let canvas = saved.sequences[1].canvas.as_mut().unwrap();
        assert_eq!((canvas.width, canvas.height), (1080, 1920));
        canvas.width = 1081;
        assert!(saved.validate().is_err());
    }

    #[test]
    fn stale_revision_cannot_overwrite_another_edit() {
        let work = tempfile::tempdir().unwrap();
        let file = work.path().join("shared.cutlane");
        let original = write_checked(&file, ProjectDocument { project: project(), history: None }, None).unwrap();
        let (mut first, loaded) = read_revision(&file).unwrap();
        assert_eq!(original, loaded);
        first.project.name = "First editor".into();
        let current = write_checked(&file, first, Some(&loaded)).unwrap();
        assert_ne!(current, loaded);
        let mut stale = project();
        stale.name = "Second editor's stale copy".into();
        assert_eq!(write_checked(&file, ProjectDocument { project: stale, history: None }, Some(&loaded)).unwrap_err(),
            "Project changed on disk.");
        assert_eq!(read_revision(&file).unwrap().0.project.name, "First editor");
        let lock = fs::File::options().read(true).write(true).open(work.path().join("shared.cutlane.lock")).unwrap();
        lock.try_lock().unwrap();
        assert!(write_checked(&file, ProjectDocument { project: project(), history: None }, Some(&current)).is_err());
    }

    #[test]
    fn collected_project_carries_historical_media_when_moved() {
        let work = tempfile::tempdir().unwrap();
        let source = work.path().join("source.png");
        fs::write(&source, b"source unchanged").unwrap();
        let asset: Asset = serde_json::from_value(json!({"id":"a","name":"source.png","path":source,"kind":"image",
            "duration":4,"width":1920,"height":1080,"audio":false})).unwrap();
        let mut current = project();
        current.assets.push(asset.clone());
        let history = SavedHistory { assets: vec![asset], snapshots: Default::default() };
        let file = collect(ProjectDocument { project: current, history: Some(history) }, work.path(), "Collected").unwrap();
        let moved = work.path().join("Moved");
        fs::rename(file.parent().unwrap(), &moved).unwrap();
        let loaded = read(&moved.join(file.file_name().unwrap())).unwrap();
        assert!(loaded.project.assets[0].path.starts_with(moved.join("Media")));
        assert_eq!(loaded.project.assets[0].path, loaded.history.unwrap().assets[0].path);
        assert_eq!(fs::read(&loaded.project.assets[0].path).unwrap(), fs::read(source).unwrap());
        assert!(!asset_relative_path(Path::new("Media/../escape.mp4")));
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectVersion {
    pub id: String,
    pub label: String,
    pub saved_at: u64,
}

fn versions_folder(path: &Path) -> Result<PathBuf> {
    let name = path.file_name().ok_or("Save the project before creating versions.")?;
    let mut folder = name.to_os_string();
    folder.push(".versions");
    Ok(path.with_file_name(folder))
}

fn decode_version(path: &Path) -> Option<ProjectVersion> {
    if path.extension()?.to_str()? != "cutlane" { return None; }
    let id = path.file_name()?.to_str()?;
    let mut parts = path.file_stem()?.to_str()?.splitn(3, "--");
    let saved_at = parts.next()?.parse::<u64>().ok()?;
    uuid::Uuid::parse_str(parts.next()?).ok()?;
    let label = parts.next()?.trim();
    (!label.is_empty()).then(|| ProjectVersion { id: id.into(), label: label.into(), saved_at })
}

pub fn save_version(path: &Path, label: &str, document: ProjectDocument) -> Result<ProjectVersion> {
    let folder = versions_folder(path)?;
    fs::create_dir_all(&folder).map_err(str_error)?;
    let saved_at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
        .map_err(str_error)?.as_millis() as u64;
    let label: String = label.trim().chars().filter(|character|
        character.is_alphanumeric() || *character == ' ' || *character == '-' || *character == '_').take(48).collect();
    let label = if label.trim().is_empty() { "Project version" } else { label.trim() };
    let id = format!("{saved_at}--{}--{label}.cutlane", uuid::Uuid::new_v4());
    write(&folder.join(&id), document)?;
    Ok(ProjectVersion { id, label: label.into(), saved_at })
}

pub fn list_versions(path: &Path) -> Result<Vec<ProjectVersion>> {
    let folder = versions_folder(path)?;
    let entries = match fs::read_dir(folder) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(str_error(error)),
    };
    let mut versions: Vec<_> = entries.flatten().filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter_map(|entry| decode_version(&entry.path())).collect();
    versions.sort_by(|a, b| b.saved_at.cmp(&a.saved_at).then_with(|| a.id.cmp(&b.id)));
    Ok(versions)
}

pub fn read_version(path: &Path, id: &str) -> Result<ProjectDocument> {
    let name = Path::new(id);
    if name.components().count() != 1 || name.file_name().and_then(|value| value.to_str()) != Some(id) ||
        decode_version(name).is_none()
    {
        return Err("Invalid project version.".into());
    }
    read(&versions_folder(path)?.join(name))
}

#[cfg(test)]
mod version_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn versions_are_independent_and_reject_path_navigation() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("Video.cutlane");
        let snapshot: Project = serde_json::from_value(json!({
            "version": 1, "name": "Snapshot", "width": 1920, "height": 1080, "fps": 30,
            "assets": [], "tracks": [], "clips": []
        })).unwrap();
        assert!(list_versions(&file).unwrap().is_empty());
        let version = save_version(&file, "  Before captions  ", ProjectDocument { project: snapshot, history: None }).unwrap();
        assert_eq!(list_versions(&file).unwrap()[0].label, "Before captions");
        assert_eq!(read_version(&file, &version.id).unwrap().project.name, "Snapshot");
        assert!(!file.exists());
        assert!(read_version(&file, &format!("../{}", version.id)).is_err());
    }
}
