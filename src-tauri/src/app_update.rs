use std::{
    fs::{self, File, OpenOptions},
    io::{self, Write},
    os::windows::fs::OpenOptionsExt,
    path::{Path, PathBuf},
    process::Command,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

use reqwest::{header, redirect, Client, StatusCode};
use serde::Serialize;
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tokio::sync::Mutex;

use crate::{
    editor::offline_flag,
    media::{check_disk_space, str_error},
    update_package::{response_start, Release, UpdatePackage, LATEST_RELEASE},
};

type Result<T> = std::result::Result<T, String>;

#[derive(Default)]
pub struct AppUpdater {
    available: Mutex<Option<UpdatePackage>>,
    paused: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    version: String,
    size: u64,
    downloaded: u64,
    ready: bool,
}

#[derive(Serialize)]
pub struct UpdateDownload {
    update: UpdateStatus,
    error: Option<String>,
}

struct UpdateFiles {
    directory: PathBuf,
    partial: PathBuf,
    installer: PathBuf,
}

impl UpdateFiles {
    fn new(app: &AppHandle, package: &UpdatePackage) -> Result<Self> {
        let directory = app.path().app_local_data_dir().map_err(str_error)?.join("updates");
        let name = package.file_stem();
        Ok(Self {
            partial: directory.join(format!("{name}.part")),
            installer: directory.join(format!("{name}.exe")),
            directory,
        })
    }

    fn lock(&self) -> Result<File> {
        fs::create_dir_all(&self.directory).map_err(str_error)?;
        OpenOptions::new().create(true).truncate(false).write(true).share_mode(0)
            .open(self.directory.join("download.lock"))
            .map_err(|error| format!("Could not lock the update folder. {error}"))
    }

    fn status(&self, package: &UpdatePackage) -> Result<UpdateStatus> {
        let ready = file_size(&self.installer)? == package.size;
        let downloaded = if ready { package.size } else { file_size(&self.partial)?.min(package.size) };
        Ok(UpdateStatus { version: package.version.clone(), size: package.size, downloaded, ready })
    }
}

fn file_size(path: &Path) -> Result<u64> {
    match fs::symlink_metadata(path) {
        Ok(info) if info.is_file() => Ok(info.len()),
        Ok(_) => Err("The update cache contains an invalid file.".into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(0),
        Err(error) => Err(str_error(error)),
    }
}

fn remove_file(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(str_error(error)),
    }
}

fn client() -> Result<Client> {
    Client::builder().https_only(true)
        .user_agent(concat!("Cutlane/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(8))
        .read_timeout(Duration::from_secs(15))
        .redirect(redirect::Policy::custom(|next| {
            let url = next.url();
            let trusted = matches!(url.host_str(), Some("github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com"));
            if url.scheme() == "https" && url.port_or_known_default() == Some(443) && trusted && next.previous().len() < 5 {
                next.follow()
            } else {
                next.error("The update was redirected outside GitHub release hosting.")
            }
        }))
        .build().map_err(str_error)
}

#[tauri::command]
pub async fn check_app_update(app: AppHandle, updater: State<'_, AppUpdater>) -> Result<Option<UpdateStatus>> {
    let mut available = updater.available.try_lock().map_err(|_| "An update operation is already running.")?;
    let offline = offline_flag(&app)?;
    if offline.is_file() {
        return Err("Update checks are disabled in Local-only mode.".into());
    }
    let mut response = client()?.get(LATEST_RELEASE)
        .header(header::ACCEPT, "application/vnd.github+json")
        .timeout(Duration::from_secs(20))
        .send().await.map_err(|_| "Could not reach GitHub to check for updates.")?;
    let package = if response.status() == StatusCode::NOT_FOUND {
        None
    } else {
        response = response.error_for_status().map_err(|error| format!("GitHub update check failed. {error}"))?;
        let mut data = Vec::new();
        while let Some(bytes) = response.chunk().await.map_err(str_error)? {
            if offline.is_file() {
                return Err("Update checks are disabled in Local-only mode.".into());
            }
            if data.len() + bytes.len() > 256 * 1024 {
                return Err("The GitHub release details were too large.".into());
            }
            data.extend_from_slice(&bytes);
        }
        let release: Release = serde_json::from_slice(&data).map_err(str_error)?;
        release.newer_than(&app.package_info().version.to_string())?
    };
    let status = package.as_ref().map(|package| UpdateFiles::new(&app, package)?.status(package)).transpose()?;
    *available = package;
    Ok(status)
}

#[tauri::command]
pub fn pause_app_update(updater: State<'_, AppUpdater>) {
    updater.paused.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub async fn download_app_update(
    app: AppHandle,
    updater: State<'_, AppUpdater>,
    progress: Channel<UpdateStatus>,
) -> Result<UpdateDownload> {
    let available = updater.available.try_lock().map_err(|_| "An update operation is already running.")?;
    let package = available.as_ref().ok_or("Check for updates first.")?;
    let files = UpdateFiles::new(&app, package)?;
    let _lock = files.lock()?;
    let offline = offline_flag(&app)?;
    updater.paused.store(false, Ordering::Relaxed);
    let error = transfer(package, &files, &offline, &updater.paused, &progress).await.err();
    Ok(UpdateDownload { update: files.status(package)?, error })
}

async fn transfer(
    package: &UpdatePackage,
    files: &UpdateFiles,
    offline: &Path,
    paused: &AtomicBool,
    progress: &Channel<UpdateStatus>,
) -> Result<()> {
    if offline.is_file() {
        return Err("Update downloads are disabled in Local-only mode.".into());
    }
    let status = files.status(package)?;
    let ready = status.ready;
    let _ = progress.send(status);
    if ready {
        return Ok(());
    }
    let mut downloaded = file_size(&files.partial)?;
    if downloaded > package.size {
        remove_file(&files.partial)?;
        downloaded = 0;
    }
    if downloaded < package.size {
        check_disk_space(&files.directory, package.size - downloaded)?;
        let client = client()?;
        let mut request = client.get(&package.url).header(header::ACCEPT_ENCODING, "identity");
        if downloaded > 0 {
            request = request.header(header::RANGE, format!("bytes={downloaded}-"));
        }
        let mut response = request.send().await.map_err(str_error)?.error_for_status().map_err(str_error)?;
        let range = response.headers().get(header::CONTENT_RANGE).and_then(|value| value.to_str().ok());
        let start = response_start(response.status().as_u16(), range, downloaded, package.size)?;
        if response.content_length().is_some_and(|length| length != package.size - start) {
            return Err("GitHub returned an unexpected installer size.".into());
        }
        if paused.load(Ordering::Relaxed) || offline.is_file() {
            return Ok(());
        }
        let mut file = OpenOptions::new().create(true).write(true).append(start > 0).truncate(start == 0)
            .open(&files.partial).map_err(str_error)?;
        downloaded = start;
        let mut last_sent = Instant::now() - Duration::from_secs(1);
        while let Some(bytes) = response.chunk().await.map_err(str_error)? {
            if paused.load(Ordering::Relaxed) || offline.is_file() {
                return Ok(());
            }
            if downloaded + bytes.len() as u64 > package.size {
                return Err("GitHub sent more data than the release specifies.".into());
            }
            file.write_all(&bytes).map_err(str_error)?;
            downloaded += bytes.len() as u64;
            if last_sent.elapsed() >= Duration::from_millis(200) {
                let _ = progress.send(UpdateStatus { version: package.version.clone(), size: package.size, downloaded, ready: false });
                last_sent = Instant::now();
            }
        }
        file.sync_all().map_err(str_error)?;
        if downloaded != package.size {
            return Err("The download ended early. You can resume it.".into());
        }
    }
    if paused.load(Ordering::Relaxed) || offline.is_file() {
        return Ok(());
    }
    let file = File::open(&files.partial).map_err(str_error)?;
    if !package.verify(file).map_err(str_error)? {
        remove_file(&files.partial)?;
        return Err("The installer checksum did not match. Download the update again.".into());
    }
    remove_file(&files.installer)?;
    fs::rename(&files.partial, &files.installer).map_err(str_error)?;
    Ok(())
}

#[tauri::command]
pub async fn install_app_update(app: AppHandle, updater: State<'_, AppUpdater>) -> Result<()> {
    let available = updater.available.try_lock().map_err(|_| "An update operation is already running.")?;
    let package = available.as_ref().ok_or("Check for updates first.")?;
    let files = UpdateFiles::new(&app, package)?;
    let _lock = files.lock()?;
    if !files.status(package)?.ready {
        return Err("Download the complete update before opening setup.".into());
    }
    // Keep the verified installer open without sharing write/delete access until Windows starts it.
    let file = OpenOptions::new().read(true).share_mode(1).open(&files.installer).map_err(str_error)?;
    if !package.verify(&file).map_err(str_error)? {
        drop(file);
        remove_file(&files.installer)?;
        return Err("The installer checksum did not match. Check for updates and download it again.".into());
    }
    Command::new(&files.installer).arg("/UPDATE").spawn()
        .map_err(|error| format!("Could not open Cutlane Setup. {error}"))?;
    app.exit(0);
    Ok(())
}
