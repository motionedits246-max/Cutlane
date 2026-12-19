import { localOnlyEnabled } from "./local-mode";
import { Channel, convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, type CloseRequestedEvent } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { Asset, EditRange, Job, Project, SourceCrop } from "./model";
import type { ProjectDocument, SavedHistory } from "./project-history";
import type { ExportStart } from "./title-export";
import type { DeliveryExtras, ExportFormat, ExportVariant } from "./export-variants";
import type { ProjectVersion } from "./project-versions";
import type { LoudnessReport } from "./audio-mix";
import type { AudioEdge, AudioEdgeTarget } from "./batch-silence";

export const desktop = isTauri();
export type AppUpdateStatus = { version: string; size: number; downloaded: number; ready: boolean };
export const checkAppUpdate = () => invoke<AppUpdateStatus | null>("check_app_update");
export function downloadAppUpdate(onProgress: (update: AppUpdateStatus) => void) {
  return invoke<{ update: AppUpdateStatus; error: string | null }>("download_app_update", {
    progress: new Channel<AppUpdateStatus>(onProgress),
  });
}
export const pauseAppUpdate = () => invoke<void>("pause_app_update");
export const installAppUpdate = () => invoke<void>("install_app_update");
export const setInterfaceZoom = (factor: number) => getCurrentWebview().setZoom(factor);
export const mediaUrl = (path?: string) =>
  !path
    ? undefined
    : /^https?:\/\//.test(path)
      ? localOnlyEnabled() ? undefined : path
      : /^(blob:|\/demo\/)/.test(path)
      ? path
      : desktop
        ? convertFileSrc(path)
        : undefined;
export const localTranslationLanguages = (port: number) =>
  invoke<import("./caption-translation").TranslationLanguage[]>("local_translation_languages", { port });
export const translateCaptionBatch = (port: number, source: string, target: string, text: string[]) =>
  invoke<string[]>("translate_caption_batch", { port, source, target, text });
export const installedDubVoices = () => invoke<import("./caption-dub").DubVoice[]>("installed_dub_voices");
export const renderCaptionDub = (voice: string, cues: import("./caption-dub").DubCue[]) =>
  invoke<Asset[]>("render_caption_dub", { voice, cues });
export const describePictureFrame = (image: string) => invoke<string>("describe_picture_frame", { image });
export const tagPictureFrame = (image: string) => invoke<string>("tag_picture_frame", { image });
export const embedPictureText = (text: string[]) => invoke<number[][]>("embed_picture_text", { text });
export const systemFontFamilies = () => invoke<string[]>("system_font_families");
export const downloadGoogleFont = (id: string) => invoke<ArrayBuffer>("google_font", { id });
export const visionModel = (id: "faces" | "point-mask" | "screens") => invoke<ArrayBuffer>("vision_model", { id });
export const onnxVisionModel = async (id: "identity" | "plates" | "repair") =>
  convertFileSrc(await invoke<string>("onnx_vision_model", { id }));
export async function saveGeneratedMedia(file: File): Promise<Asset> {
  const extensionByType: Record<string, string> = {
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
    "video/webm": "webm", "video/mp4": "mp4", "audio/wav": "wav",
  };
  const container = extensionByType[file.type.split(";", 1)[0].trim().toLowerCase()];
  if (!container) throw new Error("Unsupported generated media type.");
  if (!file.size || file.size > 100 * 1024 * 1024) {
    throw new Error("Generated media must be between one byte and 100 MB.");
  }
  const asset = await invoke<Asset>("save_generated_media", await file.arrayBuffer(), {
    headers: { "x-cutlane-container": container },
  });
  return { ...asset, name: file.name };
}
export const saveMediaAssetsXml = (text: string) => invoke<string | null>("save_media_assets_xml", { text });
export const saveXmlEffectPreset = (name: string, xml: string) =>
  invoke<string | null>("save_xml_effect_preset", { name, xml });
export const saveAiBridgeScript = () => invoke<string | null>("save_ai_bridge_script");
export const saveRepairPlate = (png: ArrayBuffer) => invoke<Asset>("save_repair_plate", png);
export type WhisperStatus = { ready: boolean; modelBytes: number; downloadBytes: number };
export const whisperStatus = () => invoke<WhisperStatus>("whisper_status");
export const localMedia = () => invoke<Asset[]>("import_media");
export const localMediaFolder = () => invoke<Asset[]>("import_media_folder");
export const importOgraf = (options: {
  width: number; height: number; fps: number; seconds: number; data?: unknown; schedule?: unknown;
}) => invoke<Asset | null>("import_ograf", { options });
export const importBundledGif = (id: string) => invoke<Asset>("import_bundled_gif", { id });
export const loadRecipeSound = () => invoke<Asset>("load_recipe_sound");
export const copyVerifiedMedia = () => invoke<Asset[]>("copy_verified_media");
export const persistLocalOnly = (enabled: boolean) => invoke<void>("set_local_only", { enabled });
export const cacheSize = () => invoke<number>("cache_size");
export type CacheStatus = { folder: string; entries: number; bytes: number; removed: string[] };
export const projectCache = (assets: Asset[], purge = false) => invoke<CacheStatus>("project_cache", { assets, purge });
export type SystemSample = { idle: number; kernel: number; user: number; memoryTotal: number; memoryAvailable: number; diskAvailable?: number };
export const systemSample = () => invoke<SystemSample>("system_sample");
export const gpuSample = () => invoke<number | null>("gpu_sample");
export const mediaCacheLocation = (action?: "choose" | "reset") => invoke<string>("media_cache_location", { action });
export const scanVisibleText = (asset: Asset, start: number, seconds: number, language: string) =>
  invoke<{ at: number; text: string }[]>("scan_visible_text", { asset, start, seconds, language });
export const spectrogramAudio = (asset: Asset, start: number, seconds: number) =>
  invoke<ArrayBuffer>("spectrogram_audio", { asset, start, seconds });
export const reduceRoomAudio = (asset: Asset, start: number, seconds: number, strength: number, decay: number) =>
  invoke<Asset>("reduce_room_audio", { asset, start, seconds, strength, decay });
export const missingMedia = (paths: string[]) => invoke<string[]>("missing_media", { paths });
export const collectProject = (project: Project, history?: SavedHistory) =>
  invoke<string | null>("collect_project", { project, history });
export const freezeSourceFrame = (asset: Asset, time: number) =>
  invoke<Asset>("freeze_source_frame", { asset, time });
export const exportHdrSource = (asset: Asset, start: number, seconds: number) =>
  invoke<string | null>("export_hdr_source", { asset, start, seconds });

export const stabilizeClip = (asset: Asset, start: number, seconds: number, radius: number, crop: number, skew: number, autoSkew: boolean, smoothing?: number, zoom?: boolean) =>
  invoke<Asset>("stabilize_clip_range", { asset, start, seconds, radius, crop, skew, autoSkew, smoothing, zoom });
export const reverseMediaRange = (asset: Asset, start: number, seconds: number) =>
  invoke<Asset>("reverse_media_range", { asset, start, seconds });
export const saveRecording = async (recording: Blob, kind: NonNullable<Asset["recordingKind"]>) =>
  invoke<Asset>("save_recording", await recording.arrayBuffer(), {
    headers: { "x-cutlane-capture": kind, "x-cutlane-container": recording.type.includes("mp4") ? "mp4" : "webm" },
  });

export const saveStockAudio = (bytes: ArrayBuffer, name: string, key: string) =>
  invoke<Asset>("save_stock_audio", bytes, { headers: { "x-cutlane-stock-key": key, "x-cutlane-stock-name": name } });

export const saveSubtitles = (name: string, format: "srt" | "vtt", text: string) =>
  invoke<string | null>("save_subtitles", { name, format, text });
export const relinkFolder = (requests: { asset: Asset; minimum: number }[]) =>
  invoke<Asset[]>("relink_folder", { requests });
export const saveProject = (project: Project, path: string | null, history?: SavedHistory, revision?: string) =>
  invoke<{ path: string; revision: string } | null>("save_project", { project, path, history, revision });
export const openProject = (path?: string) =>
  invoke<(ProjectDocument & { path: string; revision: string }) | null>("open_project", { path });
export const listProjectVersions = (path: string) =>
  invoke<ProjectVersion[]>("list_project_versions", { path });
export const createProjectVersion = (path: string, label: string, project: Project, history?: SavedHistory) =>
  invoke<ProjectVersion>("create_project_version", { path, label, project, history });
export const openProjectVersion = (path: string, id: string) =>
  invoke<ProjectDocument>("open_project_version", { path, id });
export const backupProject = (project: Project, history?: SavedHistory) =>
  invoke<void>("backup_project", { project, history });
export const recoverProject = () => invoke<ProjectDocument | null>("recover_project");
export const startExport = (
  project: Project,
  quality: string,
  range?: EditRange,
  format?: ExportFormat,
  bitrate?: number,
  extras?: DeliveryExtras,
  reservation?: string,
) => invoke<ExportStart | null>("start_export", { project, quality, range, format, bitrate, extras, reservation });
export const reserveAgentExport = (path: string, format: ExportFormat) =>
  invoke<{ id: string; name: string }>("reserve_agent_export", { path, format });
export const reserveExportDestination = (name: string, format: ExportFormat) =>
  invoke<{ id: string; name: string } | null>("reserve_export_destination", { name, format });
export const reserveExportList = (names: string[], format: ExportFormat) =>
  invoke<{ id: string; name: string }[]>("reserve_export_list", { names, format });
export const releaseExportDestination = (id: string) => invoke<void>("release_export_destination", { id });
export type DeliveryQc = { black: [number, number][]; lumaMin?: number; lumaMax?: number; integratedLufs?: number; truePeakDb?: number };
export const reserveQcProof = () => invoke<string>("reserve_qc_proof");
export const reserveRenderCache = () => invoke<string>("reserve_render_cache");
export const renderCacheFile = (id: string) => invoke<string>("render_cache_file", { id });
export type ReviewLinks = { editor: string; reviewer: string; viewer: string };
export type ReviewNote = { id: string; at: number; author: string; text: string; resolved: boolean };
export const startReviewShare = (id: string, address: string) => invoke<ReviewLinks>("start_review_share", { id, address });
export const reviewShareNotes = () => invoke<ReviewNote[]>("review_share_notes");
export const stopReviewShare = () => invoke<void>("stop_review_share");
export const previewExportOutput = (id: string) => invoke<Asset>("preview_export_output", { id });
export const chooseSharedLibrary = () => invoke<string | null>("choose_shared_library");
export const listImportPhones = () => invoke<{ id: string; name: string }[]>("list_import_phones");
export const importPhoneMedia = (id: string) => invoke<Asset[]>("import_phone_media", { id });
export const publishSharedMedia = (folder: string, asset: Asset) => invoke<string>("publish_shared_media", { folder, asset });
export const syncSharedMedia = (folder: string, known: string[]) => invoke<{ assets: Asset[]; warnings: string[] }>("sync_shared_media", { folder, known });
export const inspectQcProof = (id: string) => invoke<DeliveryQc>("inspect_qc_proof", { id });
export const startBatchExport = (id: string, project: Project, quality: string,
  variants: ExportVariant[], half: boolean, range?: EditRange, format?: ExportFormat, bitrate?: number, extras?: DeliveryExtras) =>
  invoke<boolean>("start_batch_export", { id, project, quality, variants, half, range, format, bitrate, extras });
export const startStemExport = (id: string, project: Project, byRole: boolean, range?: EditRange) =>
  invoke<boolean>("start_stem_export", { id, project, byRole, range });
export const watchBatchFrames = (fn: (event: { batch: string; frames: ExportStart; width: number; height: number }) => void) =>
  listen<Parameters<typeof fn>[0]>("cutlane-export-frames", ({ payload }) => fn(payload));

export const openExportOutput = (id: string, folder: boolean) =>
  invoke<void>("open_export_output", { id, folder });
export const copyExportForSharing = (id: string) => invoke<void>("copy_export_for_sharing", { id });

export const cancelJob = (id: string) => invoke<void>("cancel_job", { id });
export const createOptimizedMedia = (asset: Asset) =>
  invoke<Asset>("create_optimized_media", { asset });
export const createProxy = (asset: Asset) =>
  invoke<Asset>("create_proxy", { asset });
export type AudioSyncSource = { path: string; start: number; duration: number };
export type AudioAlignment = { offset: number; correlation: number; overlap: number };
export const alignAudio = (reference: AudioSyncSource, take: AudioSyncSource) =>
  invoke<AudioAlignment>("align_audio", { reference, take });
export const watchJobs = (fn: (job: Job) => void) =>
  listen<Job>("cutlane-job", ({ payload }) => fn(payload));

export const importPaths = (paths: string[]) =>
  invoke<Asset[]>("import_paths", { paths });
export const relinkAsset = (asset: Asset, minimum: number) =>
  invoke<Asset | null>("relink_asset", { asset, minimum });
export const watchFileDrops = (fn: (paths: string[]) => void) =>
  getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type === "drop") fn(payload.paths);
  });
export const watchImportErrors = (fn: (errors: string[]) => void) =>
  listen<string[]>("cutlane-import-errors", ({ payload }) => fn(payload));


export const watchCloseRequest = (fn: (event: CloseRequestedEvent) => void) =>
  getCurrentWindow().onCloseRequested(fn);
export const savePhoto = (bytes: ArrayBuffer, name: string, ext: "png" | "jpg" | "webp" = "png") =>
  invoke<string | null>("save_photo", bytes, {
    headers: {
      "x-cutlane-photo": name.replace(/[^a-z0-9 -]/gi, "-").slice(0, 70),
      "x-cutlane-photo-ext": ext,
    },
  });

export type PhotoProjectSaveResult =
  | { canceled: true; path: null }
  | { canceled: false; path: string };

export type PhotoProjectOpenResult =
  | { canceled: true; path: null; name: null; content: null }
  | { canceled: false; path: string; name: string | null; content: string };

export const savePhotoProject = (name: string, content: string, path?: string | null) =>
  invoke<PhotoProjectSaveResult>("save_photo_project", { name, content, path: path ?? null });

export const openPhotoProject = () =>
  invoke<PhotoProjectOpenResult>("open_photo_project");

export const startCutout = (id: string, asset: Asset) =>
  invoke<void>("start_cutout", { id, asset });
export const watchCutouts = (fn: (asset: Asset) => void) =>
  listen<Asset>("cutlane-cutout-ready", ({ payload }) => fn(payload));

export type SpeechIndexItem = { id: string; asset: string; cues: import("./model").CaptionWord[]; words: import("./model").CaptionWord[] };
export const installedSpeechLanguages = () => invoke<{ code: string; name: string }[]>("installed_speech_languages");
export const startSpeechIndex = (id: string, assets: Asset[], language?: string) =>
  invoke<void>("start_speech_index", { id, assets, language });
export const watchSpeechIndex = (fn: (item: SpeechIndexItem) => void) =>
  listen<SpeechIndexItem>("cutlane-speech-index", ({ payload }) => fn(payload));

export const startCaptions = (id: string, asset: Asset, start: number, seconds: number, transcript = false, language?: string) =>
  invoke<void>("start_captions", { id, asset, start, seconds, transcript, language });
export const watchCaptions = (fn: (event: { id: string; captions: import("./plugin-schema").Caption[] }) => void) =>
  listen<Parameters<typeof fn>[0]>("cutlane-captions-ready", ({ payload }) => fn(payload));

export const startPauseScan = (id: string, asset: Asset, start: number, seconds: number, threshold: number, minimum: number) =>
  invoke<void>("start_pause_scan", { id, asset, start, seconds, threshold, minimum });
export const watchPauses = (fn: (event: { id: string; pauses: EditRange[] }) => void) =>
  listen<Parameters<typeof fn>[0]>("cutlane-pauses-ready", ({ payload }) => fn(payload));

export const startVisualScan = (id: string, asset: Asset, start: number, seconds: number, threshold: number, mode: "shots" | "borders") =>
  invoke<void>("start_visual_scan", { id, asset, start, seconds, threshold, mode });
export const watchVisualScans = (fn: (event: { id: string; cuts: number[] | null; crop: SourceCrop | null }) => void) =>
  listen<Parameters<typeof fn>[0]>("cutlane-visual-scan-ready", ({ payload }) => fn(payload));

export const measureMixLoudness = (project: Project, range?: EditRange) =>
  invoke<LoudnessReport>("measure_mix_loudness", { project, range });

export const scanAudioEdges = (id: string, assets: Asset[], targets: AudioEdgeTarget[], threshold: number, minimum: number) =>
  invoke<AudioEdge[]>("scan_audio_edges", { id, assets, targets, threshold, minimum });


export type PublishedVideo = { id: string; url: string; visibility: string; publishAt?: string };
export const publishYouTube = (
  id: string, options: { title: string; description: string; visibility: string; publishAt?: string; madeForKids: boolean },
) => invoke<PublishedVideo | null>("publish_youtube", { id, options });

export type SocialProvider = "tikTok" | "instagram" | "x" | "linkedIn";
export type SocialCreator = {
  id: string;
  name: string;
  privacyOptions: string[];
  commentDisabled: boolean;
  duetDisabled: boolean;
  stitchDisabled: boolean;
  maxSeconds?: number;
};
export type SocialPost = {
  provider: SocialProvider;
  accessToken: string;
  creatorId: string;
  title: string;
  description: string;
  publishAt?: string;
  privacy?: string;
  comments: boolean;
  duet: boolean;
  stitch: boolean;
  ownBrand: boolean;
  paidPartnership: boolean;
};
export type SocialJob = {
  id: string;
  provider: SocialProvider;
  title: string;
  state: "scheduled" | "publishing" | "canceled" | "published" | "failed";
  publishAt?: string;
  detail?: string;
};

export const socialCreator = (provider: SocialProvider, accessToken: string) =>
  invoke<SocialCreator>("social_creator", { provider, accessToken });
export const startSocialPost = (id: string, post: SocialPost) => invoke<string>("start_social_post", { id, post });
export const listSocialJobs = () => invoke<SocialJob[]>("social_publish_jobs");
export const cancelSocialJob = (id: string) => invoke<void>("cancel_social_job", { id });

export type ImportProgressEvent = {
  id: string;
  current: number;
  total: number;
  percent: number;
  file: string;
};

export type ImportedMediaTree = {
  assets: Asset[];
  bins: import("./model").MediaBin[];
  rootBinId?: string;
};

export type SavedDraftSummary = {
  id: string;
  name: string;
  updatedAt: number;
  clipCount: number;
  assetCount: number;
  duration: number;
  cover?: string;
};

export const localMediaWithProgress = (jobId: string) =>
  invoke<Asset[]>("import_media_with_progress", { jobId });

export const localFolderTree = (jobId: string, paths?: string[], parentBinId?: string) =>
  invoke<ImportedMediaTree>("import_folder_tree", {
    jobId,
    paths: paths ?? null,
    parentBinId: parentBinId ?? null,
  });

export const onImportProgress = (listener: (event: ImportProgressEvent) => void) =>
  listen<ImportProgressEvent>("cutlane-import-progress", ({ payload }) => listener(payload));

export const saveDraft = (id: string, project: Project, history?: SavedHistory) =>
  invoke<void>("save_draft", { id, project, history: history ?? null });

export const listDrafts = () => invoke<SavedDraftSummary[]>("list_drafts");

export const openDraft = (id: string) => invoke<ProjectDocument | null>("open_draft", { id });

export const renameDraft = (id: string, name: string) => invoke<void>("rename_draft", { id, name });

export const deleteDraft = (id: string) => invoke<void>("delete_draft", { id });

export const renameSavedProject = (path: string, name: string, revision?: string) =>
  invoke<string>("rename_saved_project", { path, name, revision: revision ?? null });

export const deleteSavedProject = (path: string) => invoke<void>("delete_saved_project", { path });

export type SystemStats = {
  cpuPercent: number;
  ramPercent: number;
  ramUsedMb: number;
  ramTotalMb: number;
  cores: number;
};

export const getSystemStats = () => invoke<SystemStats>("get_system_stats");

export type AiHttpResponse = {
  status: number;
  ok: boolean;
  body: string;
};

export const aiHttpGet = async (url: string, headers: Record<string, string>): Promise<AiHttpResponse> => {
  const res = await invoke<{ status: number; body: string }>("ai_http_get", { url, headers });
  return { status: res.status, ok: res.status >= 200 && res.status < 300, body: res.body };
};

export const aiHttpPost = async (url: string, headers: Record<string, string>, body: string, timeoutSeconds?: number): Promise<AiHttpResponse> => {
  const res = await invoke<{ status: number; body: string }>("ai_http_post", { url, headers, body, timeoutSeconds });
  return { status: res.status, ok: res.status >= 200 && res.status < 300, body: res.body };
};

export const setAiApiKey = (provider: string, apiKey: string) =>
  invoke<void>("set_ai_api_key", { provider, apiKey });

export const getAiApiKey = (provider: string) =>
  invoke<string | null>("get_ai_api_key", { provider });
