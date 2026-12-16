#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "windows")]
mod editor;
#[cfg(target_os = "windows")]
mod project_file;
#[cfg(target_os = "windows")]
mod review_share;
#[cfg(target_os = "windows")]
mod phone_import;
#[cfg(target_os = "windows")]
mod ograf;
#[cfg(target_os = "windows")]
mod youtube_publish;
#[cfg(target_os = "windows")]
mod social_publish;
#[cfg(target_os = "windows")]
mod silence;
#[cfg(target_os = "windows")]
mod cutout;
#[cfg(target_os = "windows")]
mod media;
#[cfg(target_os = "windows")]
mod preset_assets;
#[cfg(target_os = "windows")]
mod system_fonts;
#[cfg(target_os = "windows")]
mod speech;
#[cfg(target_os = "windows")]
mod whisper_speech;
#[cfg(target_os = "windows")]
mod whisper_setup;
#[cfg(target_os = "windows")]
mod caption_translation;
#[cfg(target_os = "windows")]
mod dubbing;
#[cfg(target_os = "windows")]
mod local_vision;
#[cfg(target_os = "windows")]
mod app_update;
#[cfg(any(target_os = "windows", test))]
mod update_package;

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
        #[cfg(test)]
        fn editor_view_warp_check() -> u32;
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

    #[test]
    fn warp_draws_and_reads_back_the_native_preview_shader() {
        let result = unsafe { editor_view_warp_check() };
        assert_eq!(result, 0, "WARP preview failed with HRESULT 0x{result:08x}");
    }

    pub fn run() {
        tauri::Builder::default()
            .manage(HostView::default())
            .manage(crate::editor::EditorJobs::default())
            .manage(crate::editor::SocialQueue::default())
            .manage(crate::review_share::ReviewShare::default())
            .manage(crate::editor::TitleExports::default())
            .manage(crate::app_update::AppUpdater::default())
            .invoke_handler(tauri::generate_handler![
                layout_view,
                view_status,
                toggle_view,
                crate::editor::import_media,
                crate::editor::import_media_with_progress,
                crate::editor::import_studio_paths,
                crate::editor::import_media_folder,
                crate::editor::import_folder_tree,
                crate::editor::copy_verified_media,
                crate::editor::list_import_phones,
                crate::editor::import_phone_media,
                crate::editor::choose_shared_library,
                crate::editor::publish_shared_media,
                crate::editor::sync_shared_media,
                crate::editor::missing_media,
                crate::editor::cache_size,
                crate::editor::project_cache,
                crate::editor::system_sample,
                crate::editor::gpu_sample,
                crate::editor::media_cache_location,
                crate::editor::set_local_only,
                crate::app_update::check_app_update,
                crate::app_update::download_app_update,
                crate::app_update::pause_app_update,
                crate::app_update::install_app_update,
                crate::editor::relink_folder,
                crate::editor::collect_project,
                crate::editor::create_project_version,
                crate::editor::list_project_versions,
                crate::editor::open_project_version,
                crate::editor::save_subtitles,
                crate::caption_translation::local_translation_languages,
                crate::caption_translation::translate_caption_batch,
                crate::dubbing::installed_dub_voices,
                crate::editor::render_caption_dub,
                crate::local_vision::describe_picture_frame,
                crate::local_vision::tag_picture_frame,
                crate::local_vision::embed_picture_text,
                crate::editor::freeze_source_frame,
                crate::editor::stabilize_clip_range,
                crate::editor::export_hdr_source,
                crate::editor::reverse_media_range,
                crate::editor::save_recording,
                crate::editor::save_stock_audio,
                crate::editor::import_bundled_gif,
                crate::editor::import_ograf,
                crate::editor::load_recipe_sound,
                crate::editor::import_paths,
                crate::editor::relink_asset,
                crate::editor::save_project,
                crate::editor::open_project,
                crate::editor::backup_project,
                crate::editor::recover_project,
                crate::editor::save_draft,
                crate::editor::list_drafts,
                crate::editor::open_draft,
                crate::editor::rename_draft,
                crate::editor::delete_draft,
                crate::editor::rename_saved_project,
                crate::editor::delete_saved_project,
                crate::editor::start_export,
                crate::editor::reserve_export_destination,
                crate::editor::reserve_export_list,
                crate::editor::reserve_qc_proof,
                crate::editor::reserve_render_cache,
                crate::editor::render_cache_file,
                crate::editor::inspect_qc_proof,
                crate::editor::release_export_destination,
                crate::editor::open_export_output,
                crate::editor::copy_export_for_sharing,
                crate::editor::start_review_share,
                crate::editor::review_share_notes,
                crate::editor::publish_youtube,
                crate::editor::social_creator,
                crate::editor::social_publish_jobs,
                crate::editor::cancel_social_job,
                crate::editor::start_social_post,
                crate::editor::stop_review_share,
                crate::editor::preview_export_output,
                crate::editor::start_batch_export,
                crate::editor::start_stem_export,
                crate::editor::upload_title_frames,
                crate::editor::begin_studio_render,
                crate::editor::finish_studio_render,
                crate::editor::discard_studio_render,
                crate::editor::cutout_studio_still,
                crate::editor::start_cutout,
                crate::editor::save_studio_effect_preset,
                crate::editor::save_studio_assets_xml,
                crate::editor::save_photo,
                crate::editor::save_photo_project,
                crate::editor::open_photo_project,
                crate::editor::cancel_job,
                crate::editor::create_proxy,
                crate::editor::create_optimized_media,
                crate::preset_assets::preset_asset,
                crate::preset_assets::google_font,
                crate::preset_assets::vision_model,
                crate::preset_assets::onnx_vision_model,
                crate::editor::save_repair_plate,
                crate::editor::save_generated_media,
                crate::editor::save_ai_bridge_script,
                crate::system_fonts::system_font_families,
                crate::editor::start_pause_scan,
                crate::editor::start_visual_scan,
                crate::editor::scan_visible_text,
                crate::editor::align_audio,
                crate::editor::measure_mix_loudness,
                crate::editor::spectrogram_audio,
                crate::editor::reduce_room_audio,
                crate::editor::scan_audio_edges,
                crate::speech::installed_speech_languages,
                crate::whisper_setup::whisper_status,
                crate::editor::start_speech_index,
                crate::editor::start_captions,
                crate::editor::get_system_stats,
                crate::editor::ai_http_get,
                crate::editor::ai_http_post,
                crate::editor::set_ai_api_key,
                crate::editor::get_ai_api_key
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
