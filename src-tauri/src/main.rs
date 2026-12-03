#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
mod editor;
#[cfg(target_os = "windows")]
mod project_file;
#[cfg(target_os = "windows")]
mod silence;
#[cfg(target_os = "windows")]
mod cutout;
#[cfg(target_os = "windows")]
mod media;
#[cfg(target_os = "windows")]
mod preset_assets;
#[cfg(target_os = "windows")]
mod speech;

#[cfg(target_os = "windows")]
mod windows {
    use std::ffi::c_void;
    use std::sync::Mutex;

    use serde::{Deserialize, Serialize};
    use tauri::{Manager, WebviewWindow};
    use tokio::sync::oneshot;

    #[derive(Default)]
    struct HostView(Mutex<usize>);

    #[repr(C)]
    #[derive(Default, Serialize)]
    #[serde(rename_all = "camelCase")]
    struct ViewStatus {
        backend: u32,
        playing: u32,
        presents: u32,
        last_present_us: u32,
        error: u32,
    }

    #[derive(Deserialize)]
    struct ViewRect {
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    }

    extern "C" {
        fn editor_view_create(parent: *mut c_void) -> *mut c_void;
        fn editor_view_layout(view: *mut c_void, x: i32, y: i32, width: i32, height: i32) -> i32;
        fn editor_view_toggle(view: *mut c_void) -> i32;
        fn editor_view_status(view: *mut c_void, result: *mut ViewStatus) -> i32;
    }

    async fn on_window_thread<T, F>(window: WebviewWindow, op: F) -> Result<T, String>
    where
        T: Send + 'static,
        F: FnOnce(&WebviewWindow) -> Result<T, String> + Send + 'static,
    {
        if window.label() != "main" {
            return Err("Preview is available only in the main window.".into());
        }
        let (send, receive) = oneshot::channel();
        let owner = window.clone();
        window
            .run_on_main_thread(move || {
                let _ = send.send(op(&owner));
            })
            .map_err(|error| error.to_string())?;
        receive.await.map_err(|error| error.to_string())?
    }

    fn with_handle<T>(
        window: &WebviewWindow,
        op: impl FnOnce(&mut usize) -> Result<T, String>,
    ) -> Result<T, String> {
        let state = window.state::<HostView>();
        let mut handle = state.0.lock().map_err(|error| error.to_string())?;
        op(&mut handle)
    }

    fn snapshot(handle: usize) -> Result<Option<ViewStatus>, String> {
        if handle == 0 {
            return Ok(None);
        }
        let mut status = ViewStatus::default();
        if unsafe { editor_view_status(handle as *mut c_void, &mut status) } == 0 {
            return Err("Native preview window is unavailable.".into());
        }
        Ok(Some(status))
    }

    #[tauri::command]
    async fn layout_view(window: WebviewWindow, rect: ViewRect) -> Result<(), String> {
        on_window_thread(window, move |window| {
            with_handle(window, |handle| {
                if *handle == 0 {
                    if rect.width <= 0 || rect.height <= 0 {
                        return Ok(());
                    }
                    let parent = window.hwnd().map_err(|error| error.to_string())?;
                    *handle = unsafe { editor_view_create(parent.0 as *mut c_void) } as usize;
                    if *handle == 0 {
                        return Err("Could not create the native preview window.".into());
                    }
                }
                let positioned = unsafe {
                    editor_view_layout(
                        *handle as *mut c_void,
                        rect.x,
                        rect.y,
                        rect.width,
                        rect.height,
                    )
                };
                if positioned == 0 {
                    return Err("Could not resize or show the native preview window.".into());
                }
                Ok(())
            })
        })
        .await
    }

    #[tauri::command]
    async fn view_status(window: WebviewWindow) -> Result<Option<ViewStatus>, String> {
        on_window_thread(window, |window| {
            with_handle(window, |handle| snapshot(*handle))
        })
        .await
    }

    #[tauri::command]
    async fn toggle_view(window: WebviewWindow) -> Result<ViewStatus, String> {
        on_window_thread(window, |window| {
            with_handle(window, |handle| {
                if *handle == 0 || unsafe { editor_view_toggle(*handle as *mut c_void) } == 0 {
                    return Err("Native preview is unavailable.".into());
                }
                snapshot(*handle)?.ok_or_else(|| "Native preview is unavailable.".into())
            })
        })
        .await
    }

    pub fn run() {
        tauri::Builder::default()
            .manage(HostView::default())
            .manage(crate::editor::EditorJobs::default())
            .manage(crate::editor::TitleExports::default())
            .invoke_handler(tauri::generate_handler![
                layout_view,
                view_status,
                toggle_view,
                crate::editor::import_media,
                crate::editor::import_media_folder,
                crate::editor::missing_media,
                crate::editor::relink_folder,
                crate::editor::collect_project,
                crate::editor::create_project_version,
                crate::editor::list_project_versions,
                crate::editor::open_project_version,
                crate::editor::save_subtitles,
                crate::editor::freeze_source_frame,
                crate::editor::save_voice_take,
                crate::editor::import_paths,
                crate::editor::relink_asset,
                crate::editor::save_project,
                crate::editor::open_project,
                crate::editor::backup_project,
                crate::editor::recover_project,
                crate::editor::start_export,
                crate::editor::open_export_output,
                crate::editor::start_batch_export,
                crate::editor::upload_title_frames,
                crate::editor::start_cutout,
                crate::editor::save_photo,
                crate::editor::cancel_job,
                crate::editor::create_proxy,
                crate::preset_assets::preset_asset,
                crate::editor::start_pause_scan,
                crate::editor::start_captions
            ])
            .run(tauri::generate_context!())
            .expect("Tauri could not start Cutlane");
    }
}

#[cfg(target_os = "windows")]
fn main() {
    if let Some(status) = cutout::worker_mode() {
        std::process::exit(status);
    }
    windows::run();
}

#[cfg(not(target_os = "windows"))]
fn main() {
    eprintln!("The native preview check runs on Windows.");
}
