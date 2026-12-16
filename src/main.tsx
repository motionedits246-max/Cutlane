import { applyStudioTransition, type StudioTransition } from "./preset-studio/transition-draft";
import { makeStudioMotionKeys, type StudioMotion } from "./preset-studio/clip-motion-draft";
import { placeStudioClip } from "./preset-studio/apply";
import { PresetStudio } from "./preset-studio/studio";
import { decodeStudioAssetXml, encodeStudioAssetXml, MAX_STUDIO_ASSET_BYTES, MAX_STUDIO_ASSET_XML_BYTES } from "./preset-studio/studio-asset-xml";
import { MAX_STUDIO_SOURCES, studioSources } from "./preset-studio/editor-session";
import { CompactActions } from "./preset-studio/compact-actions";
import type { Effect as StudioEffect } from "./preset-studio/effect";
import { importPortableEffect, portableMaxBytes } from "./preset-studio/portable";
import "./preset-studio/editor.css";
import { SocialJobs, SocialPublish } from "./social-publish";
import { CameraLogTools } from "./camera-log-tools";
import { compatibilityPreview, mayNeedPreviewCopy } from "./preview-compatibility";
import { backgroundModes } from "./animated-background";
import { addBrandTitle, brandCaptions, brandTitleNames, defaultBrand, readReusableBrand, saveReusableBrand, type BrandTitle } from "./brand-titles";
import { vectorOverlay, vectorPresets, type VectorPreset } from "./vector-shapes";
import { loadArtwork, sanitizeArtwork } from "./svg-artwork";
import { loadLottie, lottieDuration, parseLottie } from "./lottie-graphic";
import { gifPath, OverlayLibrary, stockGifs, type Sticker } from "./overlay-library";
import { RichTitleTools } from "./rich-title-tools";
import { TransformTools } from "./transform-tools";
import { CornerPinTools } from "./corner-pin-tools";
import { customFont, loadProjectFont, ProjectFonts, type ProjectFont } from "./project-fonts";
import { type CornerKey, type Quad } from "./corner-pin";
import { interfaceText, installLanguagePack, parseLanguagePack, readInterfaceLanguage, readLanguagePack, setInterfaceLanguage, type InterfaceLanguage } from "./interface-language";
import { applyFinishingRecipe, finishingRecipes, recipeTargets, type FinishingRecipe } from "./finishing-recipes";
import { applyQuickMotion, hitDelay, projectHitPoints, quickMotions, type QuickMotion } from "./quick-motion";
import { refitFormats, refitLayout } from "./layout-refit";
import { localOnlyEnabled, setLocalOnlyPreference } from "./local-mode";
import { effectStyle } from "./effect-styles";
import { ClipMotionControls } from "./clip-motion-controls";
import { clipMotionProfile, type ClipMotion } from "./clip-motion";
import { TransformPresetControls } from "./transform-preset-controls";
import { SceneCutControls } from "./scene-cut-controls";
import { FrameControls } from "./frame-controls";
import { frameType } from "./frame-effects";
import {
  Dashboard,
  projectCover,
  recentProjects,
  storeRecent,
  type HomeTool,
  type Recent,
} from "./dashboard";
import { ColorScopes, ColorScroll, ColorWorkspace, freshGrade } from "./grade";
import { ColorLuts, updateLut } from "./color-luts";
import { GradeGallery } from "./grade-gallery";
import { autoColorGrade, autoColorId, captureGradeStill } from "./color-reference";
import { TranscriptTitlePanel } from "./transcript-title-panel";
import { AutoPunchPanel, BRollPanel } from "./transcript-visual-panel";
import { insertBRoll, punchAtEmphasis } from "./transcript-visual-edits";
import { applyWordRedaction, muteWordRanges, redactionRanges, type WordMatch } from "./speech-redaction";
import { SpeechRedactionPanel } from "./speech-redaction-panel";
import { CaptionDictionaryPanel, captionDownloadSize } from "./caption-dictionary-panel";
import { captionCorrections, readSpeechPreferences } from "./caption-dictionary";
import { CaptionTranslationPanel } from "./caption-translation-panel";
import { CaptionDubPanel } from "./caption-dub-panel";
import { addCaptionDub, type DubCue, type DubVoice } from "./caption-dub";
import { faceRows, speakerKeys } from "./face-motion";
import { type FrameInput as AssistedFrameInput } from "./frame-effects";
import { applyCaptionTranslations, translationCaptions } from "./caption-translation";
import { PodcastPanel } from "./podcast-panel";
import { addSpeakerLabels, buildPodcastVideo } from "./podcast-video";
import { applySmartTags } from "./smart-bins";
import { setPersonTags } from "./person-tags";
import { PersonTagsPanel } from "./person-tags-panel";
import { FaceMatchPanel } from "./face-match-panel";
import { VisualDescriptionPanel } from "./visual-description-panel";
import { applyDescriptionIndex } from "./visual-description-search";
import { SmartBinsPanel } from "./smart-bins-panel";
import { VisualInsightsPanel } from "./visual-insights-panel";
import { OcrSearch } from "./ocr-search";
import { refineMatteId } from "./matte-refinement";
import { cutoutBalanceId, cutoutLinkId, removeCutoutBackdrop, replaceCutoutBackdrop, type BackgroundChoice, type BackgroundPlacement } from "./background-replacement";
import { EditorRecovery } from "./recovery";
import { VersionsPanel } from "./project-versions";
import { exportFormats, exportResolutions, exportVariants, readExportProfiles, storeExportProfiles, resolveExportSize, estimatedExportBytes, approximateVideoBitrate, type DeliveryExtras, type ExportFormat, type ExportResolution, type ExportVariant } from "./export-variants";
import { socialPlatformNames } from "./safe-zones";
import { checkSocialExport, socialLoudnessTarget, socialUploadSpecs, type SocialExportTarget } from "./social-export";
import { canUndoEditGroup, editGroupCount, recordEdit, redoEdit, restoreHistory, sameProjectEdit, saveHistory, undoEdit, undoEditGroup,
  type HistoryState, type SavedHistory } from "./project-history";
import { appendProjectActivity, describeProjectEdit, mergeProjectRevisions, readEditorName } from "./project-collaboration";
import {
  readKeys,
  shortcutFor,
  shortcutIds,
  shortcutNames,
  type KeyMap,
} from "./shortcuts";
import {
  canLinkSequence,
  changeTimeline,
  clipboardMedia,
  clearVacatedTracks,
  compoundAt,
  insertClips,
  listCompounds,
  mainTimeline,
  resolveClipboardMedia,
  synchronizeSequenceInstances,
  timelineKey,
  timelineView,
  type ClipBundle,
  type TimelineAddress,
} from "./sequences";
import { Select } from "./select";
import { mergeTranscript, transcriptEntries } from "./timeline-index";
import { EditorSearch, type SearchEntry } from "./editor-search";
import { PlayheadTimecode, ProjectStart } from "./editor-dialogs";
import { effectiveSourceRange, SourceViewer, type SourceEdit, type SourcePlaybackControl, type SourceSession } from "./source-viewer";
import { ChapterDraft, insertChapters } from "./chapter-draft";
import { SubtitleEditor } from "./subtitle-editor";
import { CaptionFormatting, ReviewMarkers, SubtitleCheck } from "./review-tools";
import { BeatMarkers } from "./beat-markers";
import { BeatAssembly } from "./beat-assembly";
import { WaveformSync } from "./waveform-sync";
import { buildMulticam, MulticamMonitor, MulticamSetup } from "./multicam";
import { arrangeSplitLayout, splitLayouts, type SplitLayout } from "./layout-templates";
import { Spectrogram } from "./spectrogram";
import { AudioCardWavePreview, audioPreviewHub } from "./audio-previewer";
import { audioSampleEdit, SampleAudioTools } from "./audio-samples";
import { configureCacheBudget, PerformancePanel, ProjectCachePanel } from "./performance-panel";
import { interchangeFormats, linkInterchange, readInterchange, writeInterchange, type InterchangeFormat } from "./interchange";
import {
  defaultModeLayouts,
  FloatingPanelWindow,
  floatWorkspacePanel,
  minimizeFloatingPanel,
  modePanelTitles,
  moveWorkspacePanel,
  panelWidths,
  persistWorkspaceModeLayouts,
  readWorkspaceModeLayouts,
  resizeAdjacentPanels,
  restoreFloatingPanel,
  swapWorkspacePanels,
  toggleWorkspacePanelHidden,
  toggleWorkspacePanelMaximized,
  updateFloatingPanelBounds,
  WorkspaceLayouts,
  type ExpandablePanel,
  type FloatingPanelState,
  type Panel as WorkspacePanel,
  type WorkspaceLayout,
  type WorkspaceMode,
} from "./workspace-layout";
import { StockAudioPanel } from "./stock-audio-panel";
import { stockSounds, stockWav, type Sound } from "./stock-sounds";
import { VoiceOver, type CaptureKind, type CapturePlacement } from "./voice-over";
import { loadFavorites, loadPresetUsage, presetKey, recordPresetUse, type PresetReference } from "./preset-favorites";
import { ExportProfiles, ReviewExport, plainDelivery } from "./export-options";
import { TimelineBatch, type BatchTimeline } from "./timeline-batch";
import { ThumbnailMaker, thumbnailProjects, type ThumbnailOptions } from "./thumbnail-maker";
import { fileSizeLimit } from "./export-variants";
import { ClipPresetPanel } from "./clip-preset-panel";
import { splitDetectedShots, VisualAnalysis, type ScanMode, type VisualDraft } from "./visual-analysis";
import { fillTemplateSlot } from "./project-templates";
import { AudioMixer, StripControls } from "./audio-controls";
import { BatchSilence } from "./batch-silence";
import {
  dbToGainPercent, editGainKey, gainKeyAt, gainKeyTime, gainPercentToDb, previewPeaks,
  readEnvelope, resumePreviewAudio, roleTools, suggestedAudioRole, type AudioMix,
  type AudioStrip, type LoudnessReport,
} from "./audio-mix";
import { applyClipPreset, loadClipPresets, storeClipPresets, type ClipPreset, type Macro, type StyleKind } from "./clip-presets";
import { KeyframeCleanup } from "./keyframe-cleanup";
import { KeyframeGraph } from "./keyframe-graph";
import { AutomationCurves } from "./automation-curves";
import { applyMotionRecipe, motionRecipes, MotionRecipes, type MotionRecipeOptions } from "./motion-recipes";
import { applyRetimeCurve, canEditRetime, rampSelectedClips, speedRamps, type SpeedRamp } from "./speed-ramps";
import { RetimeCurve } from "./retime-curve";
import { RenderCachePreview } from "./render-cache-preview";
import { ReviewSharePanel } from "./review-share-panel";
import { KeyframeTransfer, TrimControls } from "./trim-controls";
import { audioAt } from "./timeline-signal";
import { MediaHoverPreview, AssetOrganizationControls, LibraryControls, ManageBins } from "./library-controls";
import {
  addMediaBin,
  buildBrowserFolderTree,
  countAssetsInFolder,
  defaultLibraryFilter,
  folderBreadcrumbs,
  libraryMatches,
  mediaLabels,
  mergeImportedBins,
  removeMediaBin,
  renameMediaBin,
  visibleFolders,
} from "./media-library";
import {
  deleteBrowserDraft,
  listBrowserDrafts,
  openBrowserDraft,
  renameBrowserDraft,
  saveBrowserDraftFromHistory,
} from "./drafts";
import { addSourceWordTimes, SpeechSearch } from "./speech-search";
import { TranscriptAssemblyPanel } from "./transcript-assembly-panel";
import { buildTranscriptSequence, type TranscriptEdit } from "./transcript-assembly";
import { TranscriptHighlightsPanel } from "./transcript-highlights-panel";
import { buildHighlightTimelines } from "./transcript-highlights";
import { SpeechPanel, type SpeechScan } from "./speech-panel";
import { reorderSpeech, tightenTalkingHead, trimSpeech } from "./speech-edit";
import { advancedTrim, attributeGroups, deleteClips, fourPointEdit, styleSelectedCuts, timelineGaps, transferKeyframes, type BatchCutStyle, chaptersFromMarkers, editMarkedRange, matchCanvas, mediaMetadata, pasteClipAttributes,
  batchClipSpeed, retimedLength, cutTime, dissolveCuts, linkedSelection, setClipLinks, sourcePatchClips, nudgeClips, placeSourceOnTrack, selectedExport, sourceReplace, splitAt, tidyTimeline, type AttributeGroup, type NudgeMode } from "./editor-tools";
import { addCaptionClips, captionClips, parseSubtitles, subtitleImportLimit, writeSubtitles, type SubtitleFormat } from "./subtitles";
import { linkTitleStyle, SharedTextStyles, updateSharedTextStyle, type SharedTextStyle } from "./shared-text-styles";
import { TitleAppearance } from "./title-appearance";
import { TitleMotionControls } from "./title-motion-controls";
import { titleAnimation } from "./title-motion";
import { followCornerPin, trackMaskPlane, trackPoint } from "./point-tracking";
import { reframeClip, reframeSourcePoint } from "./reframe";
import { trackCutoutForReframe } from "./reframe-matte";
import { hasWhoosh, isEditorialCut, cutScene, cutEdit, cutVisual } from "./preset-cut-preview";
import { TransitionMatteControls } from "./transition-matte-controls";
import { applyCutPreset, applyCutPresets } from "./cut-application";
import {
  Activity,
  AlignCenter,
  ArrowDown,
  ArrowLeft,
  ArrowLeftFromLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  AudioLines,
  AudioWaveform,
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns3,
  Compass,
  Home,
  Keyboard,
  Command,
  ListFilter,
  ScanLine,
  Image as ImageIcon,
  House,
  Trash2,
  Clapperboard,
  Copy,
  Crosshair,
  Diamond,
  Download,
  Upload,
  Ellipsis,
  RotateCcw,
  RotateCw,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Folder,
  FolderOpen,
  FolderPlus,
  Gauge,
  GitBranch,
  GripVertical,
  History,
  Layers,
  Link2,
  Flag,
  Repeat,
  Bot,
  Brackets,
  PanelTopOpen,
  LoaderCircle,
  Magnet,
  Mic,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  MonitorPlay,
  Move,
  MoveHorizontal,
  Music2,
  Palette,
  Pause,
  Pencil,
  PictureInPicture2,
  Play,
  Plus,
  Puzzle,
  Redo2,
  Rewind,
  Save,
  Scissors,
  Search,
  Settings2,
  Sliders,
  SlidersHorizontal,
  Star,
  Sparkles,
  SquarePlus,
  Tag,
  Type,
  Undo2,
  Volume2,
  Workflow,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import * as io from "./desktop";
import {
  applyClipLook,
  clamp,
  createTrack,
  durationOf,
  editRange,
  type Marker,
  cutPairs,
  keyChannels,
  layerBlendModes,
  transitionAt,
  effects,
  emptyProject,
  endOf,
  looks,
  neutralColorAdjustments,
  newClip,
  poseAt,
  renderClips,
  roundTime,
  requiredSourceDuration,
  sliceClip,
  timecode,
  uid,
  audioRoles,
  type AudioRole,
  type Asset,
  type BrandKit,
  type AssetOrganization,
  type EditRange,
  type Clip,
  type Job,
  type Key,
  type KeyChannel,
  type CutTransition,
  type MediaBin,
  type Project,
  type Sequence,
  type Tab,
  type Track,
} from "./model";
import { useLibraryDrag, type Payload, type DropTarget } from "./drag";
import { Presets, PresetPreview, transitionNames } from "./presets";
import { CanvasMenu } from "./canvas-menu";
import { Timeline, Wave, type TimelineAudioMode } from "./timeline";
import { MaskPanel } from "./mask-panel";
import {
  createMask,
  editGeometry,
  toggleMaskKey,
  type Geometry,
  type MaskPoint,
  maxMaskPoints,
  type Interpolation,
  maskAt,
} from "./mask";
import { Viewer, type ViewerGuide, type ViewerBackground, type ViewerZoom } from "./viewer";
import { PhotoEditor } from "./photo-editor";
import { VIDEO_MOTION_GRAPHICS, videoMotionGraphicClip, type VideoMotionGraphicPreset } from "./motion-graphics-catalog";
import { CutoutPanel } from "./cutout-panel";
import { PluginManager, PluginPanel, loadPlugins, savePlugins, type OpenPluginPanel } from "./plugins";
import type { Caption, PluginAction } from "./plugin-schema";
import { usePresetDownloads, type Preset, type PresetKind, type PresetLibrary } from "./preset-downloads";
import { callToAction, callToActionTitles, emphasizeCaptions, readTitleCsv, tutorialProject } from "./title-workflows";
import { WindowCaptionControls } from "./window-chrome";
import { SystemMonitorPill, loadSystemMonitorMode, saveSystemMonitorMode, type SystemMonitorMode } from "./system-monitor";
import { LoadingBar } from "./loading-bar";
import {
  hasConfiguredApiKey,
  hydrateProviderApiKeys,
  loadAiControlConfig,
  planAiEdits,
  saveAiControlConfig,
  type AiControlConfig,
} from "./ai-providers";
import {
  CUTLANE_AI_TOOLS,
  executeAiTool,
  formatToolSchemasForPrompt,
  summarizeProjectForAi,
  type AiToolExecutionLog,
} from "./ai-agent-tools";
import { describeTimelineClipCount, isTimelineClipCountQuestion, runAiSession, type AiToolOutcome } from "./ai-session";
import { AI_FRAME_LIMIT, AI_FRAME_TOOL, requestsTimelineVision } from "./ai-vision";
import { imageGenerationRequested, requestsGeneratedVideo } from "./ai-plan-response";
import { readAiChat, writeAiChat } from "./ai-chat-history";
import type { GeneratedImportOptions } from "./ai-agent-tools";
import { AiSidebar, AiWorkingBlocker, type AiChatTurn } from "./ai-studio-panel";
import { validateCliProfileDraft, type CliProfileDraft } from "./ai-connections";
import { ColorClipsPanel, ColorLooksPanel } from "./color-scopes";
import { AudioBalanceMeter, AudioStudioPanel, TimelineAudioMeterDock } from "./audio-studio";
import { SettingsModal, type SettingsTab } from "./settings-panel";
import "./app-motion.css";
import "./cursor-themes.css";
import {
  applyMotionSettings,
  loadMotionSettings,
  saveMotionSettings,
  ScreenTransitionOverlay,
  useLaunchAnimation,
  usePauseAmbientMotion,
  useScreenTransition,
  type MotionSettings,
} from "./app-motion";
import {
  applyCursorSettings,
  loadCursorSettings,
  saveCursorSettings,
  type CursorSettings,
} from "./cursor-themes";
import { AppUpdatePrompt, AppUpdateSettings, useAppUpdates } from "./app-updates";
import { MissingMediaOpenDialog, type PendingProjectOpen } from "./missing-media-dialog";
import "./styles.css";

const tabs = [
  { label: "Media" as const, icon: Film },
  { label: "Audio" as const, icon: Music2 },
  { label: "Text" as const, icon: Type },
  { label: "Stickers" as const, icon: Star },
  { label: "Effects" as const, icon: Sparkles },
  { label: "Transitions" as const, icon: Workflow },
  { label: "Captions" as const, icon: Captions },
  { label: "Filters" as const, icon: SlidersHorizontal },
  { label: "Adjustment" as const, icon: Sliders },
  { label: "Animations" as const, icon: Play },
];
const formats = [
  { name: "Landscape 16:9", w: 1920, h: 1080 },
  { name: "Portrait 9:16", w: 1080, h: 1920 },
  { name: "Square 1:1", w: 1080, h: 1080 },
  { name: "Landscape 720p", w: 1280, h: 720 },
];
function savedPreference(key: string, fallback: number, minimum: number, maximum: number) {
  const stored = localStorage.getItem(key);
  const value = stored === null ? fallback : Number(stored);
  return Number.isFinite(value) && value >= minimum && value <= maximum ? value : fallback;
}

const errorMessage = (error: unknown) =>
  typeof error === "string"
    ? error
    : error instanceof Error
      ? error.message
      : String(error);

type Panel = "Video" | "Color" | "Motion" | "Audio" | "Speed" | "Mask" | "Cutout";
type Dialog =
  | "settings"
  | "compound"
  | "new-project"
  | "delete-track"
  | "preferences"
  | "export"
  | "delivery-qc"
  | "stabilization"
  | "hdr-source"
  | "svg-artwork"
  | "lottie-artwork"
  | "ograf-artwork"
  | "rich-title"
  | "finishing-recipes"
  | "jobs"
  | "plugins"
  | "canvas"
  | "shortcuts"
  | "track"
  | "marker"
  | "commands"
  | "timeline-index"
  | "captions"
  | "caption-check"
  | "shared-title-styles"
  | "chapter-draft"
  | "subtitle-editor"
  | "title-workflows"
  | "thumbnail-maker"
  | "caption-format"
  | "review-comments"
  | "review-share"
  | "social-publish"
  | "shared-media"
  | "phone-import"
  | "export-playback"
  | "timecode"
  | "paste-attributes"
  | "clip-presets"
  | "visual-analysis"
  | "speech-search"
  | "transcript-titles"
  | "auto-punch"
  | "auto-b-roll"
  | "speech-redaction"
  | "podcast-video"
  | "caption-dictionary"
  | "caption-translation"
  | "caption-dub"
  | "speaker-labels"
  | "source-quality"
  | "similar-shots"
  | "ocr-search"
  | "transcript-assembly"
  | "long-to-shorts"
  | "transcript-recap"
  | "beat-assembly"
  | "speech"
  | "edit-log"
  | "project-activity"
  | "project-merge"
  | "project-fonts"
  | "camera-lut"
  | "media-bins"
  | "smart-bins"
  | "person-tags"
  | "face-matches"
  | "visual-description-search"
  | "versions"
  | "batch-transitions"
  | "trim-tools"
  | "keyframe-graph"
  | "transform-tools"
  | "corner-pin"
  | "motion-recipes"
  | "speed-ramps"
  | "retime-curve"
  | "keyframe-cleanup"
  | "keyframe-transfer"
  | "beat-markers"
  | "waveform-sync"
  | "multicam-setup"
  | "multicam-monitor"
  | "spectrogram"
  | "room-reduction"
  | "performance"
  | "interchange"
  | "workspace-layout"
  | "voice-over"
  | "grade-gallery"
  | "audio-mixer"
  | "batch-silence"
  | "missing-media-open"
  | null;

const dialogNames: Record<Exclude<Dialog, null>, string> = {
  "missing-media-open": "Missing media files",
  settings: "Project settings",
  preferences: "Settings",
  export: "Export",
  jobs: "Background jobs",
  plugins: "Plugins",
  canvas: "Custom canvas",
  shortcuts: "Keyboard shortcuts",
  track: "Track settings",
  marker: "Timeline marker",
  commands: "Command palette",
  "timeline-index": "Timeline index",
  captions: "Caption files",
  "caption-check": "Check subtitles",
  "shared-title-styles": "Shared text styles",
  "chapter-draft": "Generate chapters from speech",
  "subtitle-editor": "Subtitle track editor",
  "title-workflows": "Title and caption tools",
  "thumbnail-maker": "Thumbnail maker",
  "caption-format": "Format captions",
  "smart-bins": "Scan media for smart bins",
  "person-tags": "Tag and find people",
  "face-matches": "Find similar faces",
  "visual-description-search": "Find footage by description",
  "review-comments": "Review comments",
  "review-share": "Review links",
  "social-publish": "Publish video",
  "shared-media": "Shared media library",
  "phone-import": "Import from phone",
  "export-playback": "Export playback",
  timecode: "Go to timecode",
  "paste-attributes": "Paste clip attributes",
  "clip-presets": "My clip presets",
  "visual-analysis": "Analyze footage",
  "grade-gallery": "Grade gallery",
  "transcript-titles": "Title media from transcripts",
  "auto-punch": "Auto punch-in from speech",
  "auto-b-roll": "Suggest B-roll from transcripts",
  "speech-redaction": "Bleep and mute words",
  "podcast-video": "Podcast to video",
  "speaker-labels": "Add speaker labels",
  "caption-translation": "Translate captions",
  "caption-dub": "Dub captions",
  "caption-dictionary": "Speech language and caption dictionary",
  "source-quality": "Check source quality",
  "similar-shots": "Find similar shots",
  "ocr-search": "Search visible text",
  "audio-mixer": "Audio mixer",
  "batch-silence": "Batch trim silent edges",
  "speech-search": "Search source speech",
  "transcript-assembly": "Transcript assembly",
  "long-to-shorts": "Long video to shorts",
  "transcript-recap": "Recap and trailer builder",
  "beat-assembly": "Assemble to music",
  speech: "Speech editing",
  "edit-log": "Edit log",
  "project-activity": "Project activity",
  "project-merge": "Merge saved project changes",
  "project-fonts": "Project fonts",
  "camera-lut": "Camera log conversion",
  "media-bins": "Media bins",
  versions: "Project versions",
  "beat-markers": "Detect beats and mark bars",
  "waveform-sync": "Sync clips by waveform",
  "multicam-setup": "Create multicam",
  "multicam-monitor": "Multicam live cut",
  spectrogram: "Audio spectrogram",
  "room-reduction": "Reduce room reverb",
  performance: "Performance",
  interchange: "Timeline interchange",
  "workspace-layout": "Workspace layout",
  "delivery-qc": "Delivery quality check",
  stabilization: "Stabilize video",
  "hdr-source": "HDR source preview and export",
  "svg-artwork": "Import SVG artwork",
  "lottie-artwork": "Import Lottie animation",
  "ograf-artwork": "Import OGraf graphic",
  "rich-title": "Rich title formatting",
  "finishing-recipes": "Finishing recipes",
  "voice-over": "Record media",
  "trim-tools": "Advanced trim",
  "batch-transitions": "Transitions across selected cuts",
  "keyframe-graph": "Keyframe graph",
  "transform-tools": "Layer parenting and expressions",
  "corner-pin": "Corner pin and perspective tracking",
  "motion-recipes": "Animation presets and easing",
  "speed-ramps": "Speed-ramp presets",
  "retime-curve": "Bézier retime curve",
  "keyframe-cleanup": "Smooth and simplify keyframes",
  "keyframe-transfer": "Copy and retime keyframes",
  compound: "Compound clips",
  "new-project": "Start a new project",
  "delete-track": "Delete track",
};

type QueuedExport = {
  id: string;
  name: string;
  project: Project;
  format: ExportFormat;
  quality: string;
  bitrate?: number;
  range?: EditRange;
  extras: DeliveryExtras;
  readyAt?: number;
};
type QueuedWork = { id: string; name: string; readyAt?: number; epoch: number; local?: boolean;
  run: () => Promise<unknown>; cleanup?: (reason: string) => void };
type QueueEntry = QueuedExport | QueuedWork;
type RenderCache = { id: string; timeline: Project; range: EditRange; url?: string; error?: string };

function dragPreview(item: Payload, project: Project, library: PresetLibrary) {
  const asset = item.kind === "media"
    ? project.assets.find((media) => media.id === item.id)
    : undefined;
  const kind = item.kind === "effect" && item.look ? "filter"
    : item.kind === "transition" && !item.cut ? "animation" : item.kind;
  const entry = kind === "media" || kind === "sound" || kind === "sticker" ? undefined : library.find(kind, item.id);
  return (
    <>
      <div className="drag-art">
        {entry ? <PresetPreview preview={library.preview(entry)} entry={entry} recipe={library.recipe(entry.kind, entry.id)} />
          : asset?.poster ? <img src={io.mediaUrl(asset.poster)} alt="" />
          : asset?.kind === "video" ? <video src={io.mediaUrl(asset.path)} muted preload="metadata" />
          : asset?.kind === "audio" ? (
            <div className="drag-wave"><Wave peaks={asset.peaks} /><Music2 size={19} /></div>
          ) : item.kind === "sound" ? <Music2 size={19} /> : <Film size={19} />}
      </div>
      <small>{item.label}</small>
    </>
  );
}

type SpeechDraft = {
  clip: Clip;
  address: string;
  initialTab?: SpeechScan;
  id?: string;
  running?: SpeechScan;
  pauses?: EditRange[];
  captions?: Caption[];
  error?: string;
};

type PluginJob = {
  id: string;
  plugin?: OpenPluginPanel["plugin"];
  address: TimelineAddress;
  epoch: number;
  anchor: number;
  clip?: Clip;
  worker?: Worker;
};

type PluginCaptionInsert =
  | { status: "added"; root: Project; added: number }
  | { status: "empty"; root: Project; added: 0 }
  | { status: "invalidated"; root: Project; added: 0; reason: string };

function insertPluginCaptions(
  root: Project,
  job: Pick<PluginJob, "address" | "anchor" | "clip">,
  captions: Caption[],
): PluginCaptionInsert {
  if ((job.address.sequence && !root.sequences?.some(({ id }) => id === job.address.sequence)) ||
      (job.address.path.length && !compoundAt(root, job.address))) {
    return {
      status: "invalidated",
      root,
      added: 0,
      reason: "The target timeline changed while captions ran. Added 0 captions — rerun Auto captions.",
    };
  }
  const view = timelineView(root, job.address);
  const requested = job.clip && view.clips.find(({ id }) => id === job.clip?.id);
  const locked = requested ? view.tracks.find((track) => track.id === requested.trackId)?.locked : false;
  if (job.clip && (!requested || requested.assetId !== job.clip.assetId ||
      requested.rate !== job.clip.rate || requested.source !== job.clip.source ||
      requested.length !== job.clip.length || locked)) {
    return {
      status: "invalidated",
      root,
      added: 0,
      reason: locked
        ? "Track was locked while captions ran. Added 0 captions — unlock the track and rerun Auto captions."
        : "The clip was edited while auto captions ran. Added 0 captions — rerun Auto captions on the updated clip.",
    };
  }
  const nextView = addCaptionClips(view, captions, job.anchor, requested);
  const added = nextView.clips.length - view.clips.length;
  if (added <= 0) return { status: "empty", root, added: 0 };
  const nextRoot = changeTimeline(root, job.address, () => nextView);
  return { status: "added", root: nextRoot, added };
}

function homeCover(p: Project) {
  return io.mediaUrl(
    p.assets.find((asset) => asset.kind !== "audio" && asset.poster)?.poster,
  );
}

function IconButton({
  children,
  label,
  shortcut,
  onClick,
  active,
  disabled,
}: {
  children: ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? "on" : ""}`}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Inspector({
  project,
  clip,
  tab,
  setTab,
  patch,
  time,
  toggleKey,
  toggleVolumeKey,
  openKeyframeGraph,
  openMotionRecipes,
  openTransformTools,
  openCornerPin,
  openRetimeCurve,
  maskTools,
  cutoutTools,
  textValue,
  onTextDraft,
  onTextCommit,
  openSettings,
  openMixer,
  openRoomReduction,
  reversePlayback,
  editAudioSamples,
  seek,
  onTrackPoint,
  onTrackEffect,
}: {
  project: Project;
  clip?: Clip;
  tab: Panel;
  setTab: (tab: Panel) => void;
  patch: (delta: Partial<Clip>) => void;
  time: number;
  toggleKey: (channel?: KeyChannel) => void;
  toggleVolumeKey: () => void;
  openKeyframeGraph?: () => void;
  openMotionRecipes?: () => void;
  openTransformTools?: () => void;
  openCornerPin?: () => void;
  openRetimeCurve?: () => void;
  maskTools?: ReactNode;
  cutoutTools?: ReactNode;
  textValue?: string;
  onTextDraft: (value: string) => void;
  onTextCommit: (value: string) => void;
  openSettings: () => void;
  openMixer: () => void;
  openRoomReduction?: () => void;
  reversePlayback?: () => void;
  editAudioSamples: (first: number, last: number, split: boolean) => void;
  seek: (time: number) => void;
  onTrackPoint: () => void;
  onTrackEffect: (id: string) => void;
}) {
  const asset = project.assets.find((item) => item.id === clip?.assetId);
  if (!clip)
    return (
      <>
        <header className="panel-header">Details</header>
        <div className="inspector-scroll">
          <dl className="details">
            <div>
              <dt>Name</dt>
              <dd title={project.name}>{project.name}</dd>
            </div>
            <div>
              <dt>Aspect ratio</dt>
              <dd>
                {project.width === project.height
                  ? "1:1"
                  : project.width * 9 === project.height * 16
                    ? "16:9"
                    : project.width * 16 === project.height * 9
                      ? "9:16"
                      : `${project.width}:${project.height}`}
              </dd>
            </div>
            <div>
              <dt>Resolution</dt>
              <dd>{project.width} × {project.height}</dd>
            </div>
            <div>
              <dt>Frame rate</dt>
              <dd>{project.fps} fps</dd>
            </div>
            <div>
              <dt>Color space</dt>
              <dd>Rec. 709 SDR</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>{timecode(durationOf(project), project.fps)}</dd>
            </div>
            <div>
              <dt>Storage</dt>
              <dd>Local files</dd>
            </div>
            <div>
              <dt>Proxies</dt>
              <dd>{project.assets.filter((item) => item.proxy).length ? "Turned on" : "Turned off"}</dd>
            </div>
          </dl>
        </div>
        <div className="details-footer">
          <button type="button" className="subtle wide" onClick={openSettings}>
            <Settings2 size={14} /> Modify
          </button>
        </div>
      </>
    );
  if (clip.compound)
    return (
      <>
        <header className="panel-header">Compound clip</header>
        <dl className="details">
          <div>
            <dt>Name</dt>
            <dd>{clip.label}</dd>
          </div>
          <div>
            <dt>Clips</dt>
            <dd>{clip.compound.clips.length}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{timecode(clip.length, project.fps)}</dd>
          </div>
        </dl>
      </>
    );
  const track = project.tracks.find((lane) => lane.id === clip.trackId);
  const locked = track?.locked;
  const relative = roundTime(time - clip.start, project.fps);
  const pose = poseAt(clip, relative);
  const numeric = (
    label: string,
    key: keyof Clip,
    min: number,
    max: number,
    step = 1,
    fallback?: number,
  ) => {
    const channel = keyChannels.find((channel) => channel === key);
    const exact =
      channel &&
      clip.keys.some(
        (frame) =>
          Math.abs(frame.at - relative) < 0.0001 &&
          typeof frame[channel] === "number",
      );
    const value =
      fallback ?? (channel ? pose[channel] : Number(clip[key] ?? 0));
    return (
      <div className={`field ${channel ? "has-key" : ""}`} key={key}>
        <span>{label}</span>
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          defaultValue={Number(value.toFixed(3))}
          key={`${clip.id}-${key}-${value}`}
          onBlur={(event) => {
            const input = event.currentTarget.value;
            if (!input.trim() || !Number.isFinite(+input)) {
              event.currentTarget.value = String(value);
              return;
            }
            const next = clamp(+input, min, max);
            if (next !== value) patch({ [key]: next });
            event.currentTarget.value = String(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        {channel && (
          <IconButton
            label={`${exact ? "Remove" : "Add"} ${label} keyframe`}
            active={!!exact}
            disabled={relative < 0 || relative >= clip.length}
            onClick={() => toggleKey(channel)}
          >
            <Diamond />
          </IconButton>
        )}
      </div>
    );
  };
  const sliderRow = (
    label: string,
    key: keyof Clip,
    min: number,
    max: number,
    step = 1,
    suffix = "",
    extraClass = "",
    fallback?: number,
  ) => {
    const channel = keyChannels.find((channel) => channel === key);
    const exact =
      channel &&
      clip.keys.some(
        (frame) =>
          Math.abs(frame.at - relative) < 0.0001 &&
          typeof frame[channel] === "number",
      );
    const value =
      fallback ?? (channel ? pose[channel] : Number(clip[key] ?? 0));
    return (
      <div className={`field slider-field ${channel ? "has-key" : ""}`} key={`${key}-slider`}>
        <span>{label}</span>
        <div className="slider-control-pack">
          <input
            type="range"
            aria-label={`${label} slider`}
            className={extraClass}
            min={min}
            max={max}
            step={step}
            value={clamp(value, min, max)}
            onChange={(event) => {
              const next = event.currentTarget.valueAsNumber;
              if (Number.isFinite(next) && next !== value) patch({ [key]: next });
            }}
          />
          <input
            type="number"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            defaultValue={Number(value.toFixed(2))}
            key={`${clip.id}-${key}-${value}`}
            onBlur={(event) => {
              const raw = event.currentTarget.value;
              if (!raw.trim() || !Number.isFinite(+raw)) {
                event.currentTarget.value = String(Number(value.toFixed(2)));
                return;
              }
              const next = clamp(+raw, min, max);
              if (next !== value) patch({ [key]: next });
              event.currentTarget.value = String(next);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
          {suffix && <small className="field-unit">{suffix}</small>}
          {channel && (
            <IconButton
              label={`${exact ? "Remove" : "Add"} ${label} keyframe`}
              active={!!exact}
              disabled={relative < 0 || relative >= clip.length}
              onClick={() => toggleKey(channel)}
            >
              <Diamond />
            </IconButton>
          )}
        </div>
      </div>
    );
  };
  const trackRole = project.tracks.find(({ id }) => id === clip.trackId)?.audioRole;
  const role = clip.audioRole ?? trackRole;
  const standard = role && roleTools[role];
  const hasGainPoints = Boolean(clip.audioAutomation?.gain?.length);
  const activeAudioGain = hasGainPoints
    ? clamp((clip.volume / 100) * readEnvelope(clip.audioAutomation!.gain, clamp(relative, 0, clip.length), 100), 0, 200)
    : clip.volume;
  const activeAudioDb = gainPercentToDb(activeAudioGain);
  const updateClipAudioLevel = (nextPercentRaw: number) => {
    const nextPercent = clamp(Math.round(nextPercentRaw), 0, 200);
    const points = clip.audioAutomation?.gain;
    if (points?.length) {
      const at = roundTime(clamp(relative, 0, clip.length), project.fps);
      const isTargetFrame = (pointAt: number) => Math.abs(roundTime(pointAt, project.fps) - at) < 0.0001;
      const existingPoint = points.find((point) => isTargetFrame(point.at));
      const baseVolume = clip.volume;
      let nextVolume = baseVolume;
      let nextPointValue: number;
      let untouchedPoints = points.filter((point) => !isTargetFrame(point.at));
      if (baseVolume > 0 && (nextPercent * 100) / baseVolume <= 200) {
        nextPointValue = clamp(Math.round((nextPercent * 100) / baseVolume), 0, 200);
      } else {
        nextVolume = Math.max(100, Math.ceil(nextPercent / 2));
        if (baseVolume === 0) {
          untouchedPoints = untouchedPoints.map((pt) => ({ ...pt, value: 0 }));
        } else {
          untouchedPoints = untouchedPoints.map((pt) => ({
            ...pt,
            value: clamp(Math.round((pt.value * baseVolume) / nextVolume), 0, 200),
          }));
        }
        nextPointValue = clamp(Math.round((nextPercent * 100) / nextVolume), 0, 200);
      }
      const nextPoints = [
        ...untouchedPoints,
        { ...(existingPoint ?? {}), at, value: nextPointValue },
      ].sort((a, b) => a.at - b.at);
      patch({
        ...(nextVolume !== baseVolume ? { volume: nextVolume } : {}),
        audioAutomation: { ...clip.audioAutomation, gain: nextPoints },
      });
    } else {
      patch({ volume: nextPercent });
    }
  };
  const activeAudioPan = clip.audioAutomation?.pan?.length
    ? readEnvelope(clip.audioAutomation.pan, clamp(relative, 0, clip.length), 0)
    : (clip.audioStrip?.pan ?? 0);
  const updateClipAudioPan = (nextPanRaw: number) => {
    const nextPan = clamp(Math.round(nextPanRaw), -100, 100);
    const points = clip.audioAutomation?.pan;
    if (points?.length) {
      const at = roundTime(clamp(relative, 0, clip.length), project.fps);
      const isTargetFrame = (pointAt: number) => Math.abs(roundTime(pointAt, project.fps) - at) < 0.0001;
      const existingPoint = points.find((point) => isTargetFrame(point.at));
      const nextPoints = [
        ...points.filter((point) => !isTargetFrame(point.at)),
        { ...(existingPoint ?? {}), at, value: nextPan },
      ].sort((a, b) => a.at - b.at);
      patch({
        audioAutomation: { ...clip.audioAutomation, pan: nextPoints },
      });
    } else {
      patch({ audioStrip: { ...clip.audioStrip, pan: nextPan } });
    }
  };
  const proposed = !role && suggestedAudioRole(project.assets.find(({ id }) => id === clip.assetId), clip.label);
  const isText = track?.kind === "text";
  const sections: Panel[] =
    asset?.kind === "image"
      ? ["Video", "Mask", "Cutout", "Color", "Motion"]
      : track?.kind === "audio"
        ? ["Audio"]
        : isText
          ? ["Video", "Motion"]
          : track?.kind === "effect"
            ? ["Color"]
            : ["Video", "Mask", "Cutout", "Audio", "Speed", "Motion", "Color"];
  if (!sections.includes(tab)) tab = sections[0];
  return (
    <>
      <header className="panel-header">
        {asset?.kind === "image" ? "Image adjustments" : "Clip properties"}
      </header>
      <nav className="inspector-tabs" style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}>
        {sections.map((item) => (
          <button
            key={item}
            className={item === tab ? "selected-tab" : ""}
            onClick={() => setTab(item)}
          >
            {item === "Video" && isText
              ? "Text"
              : item === "Video" && asset?.kind === "image"
                ? "Transform"
                : item === "Color"
                  ? "Adjust"
                  : item}
          </button>
        ))}
      </nav>
      <div className="clip-title" title={clip.label}>
        <strong>{clip.label}</strong>
        {openKeyframeGraph && <IconButton label="Open keyframe graph" onClick={openKeyframeGraph}><Activity size={14} /></IconButton>}
        {locked ? <span className="clip-locked-pill">Locked</span> : null}
      </div>
      <div className="inspector-scroll">
      <fieldset disabled={locked} className={`inspector-fields${clip.caption ? " caption-inspector" : ""}`} key={clip.id}>
        {tab === "Mask" && maskTools}
        {tab === "Cutout" && cutoutTools}
        {tab === "Video" && (
          <>
            <div className="section-label property-heading">
              {clip.caption ? "Caption properties" : "Transform"}
              <IconButton
                label="Reset transform"
                onClick={() =>
                  patch({
                    x: 0,
                    y: clip.caption ? 34 : 0,
                    scale: 100,
                    rotation: 0,
                    opacity: 100,
                    crop: 0,
                    flipX: false,
                    flipY: false,
                    keys: [],
                  })
                }
              >
                <RotateCcw />
              </IconButton>
            </div>
            {clip.textVisual?.svg ? null : isText ? (
              <>
                {clip.caption && (
                  <div className="caption-inspector-timing" aria-label="Caption timing">
                    <div><small>In</small><time>{clip.start.toFixed(3)} s</time></div>
                    <div><small>Out</small><time>{endOf(clip).toFixed(3)} s</time></div>
                  </div>
                )}
                <label className="field title-field">
                  <span>{clip.caption ? "Caption text" : "Text"}</span>
                  <textarea
                    value={textValue ?? clip.text ?? ""}
                    placeholder="Enter text"
                    maxLength={1000}
                    onChange={(event) =>
                      onTextDraft(event.currentTarget.value)
                    }
                    onBlur={(event) =>
                      onTextCommit(event.currentTarget.value)
                    }
                  />
                </label>
                {clip.caption && <div className="section-label">Caption style</div>}
                {sliderRow("Font size", "fontSize", 1, 30, 0.5)}
                <TitleAppearance clip={clip} change={patch} projectFonts={project.fonts ?? []} />
                <label className="field">
                  <span>Color</span>
                  <input
                    type="color"
                    value={clip.color}
                    onChange={(e) => patch({ color: e.currentTarget.value })}
                  />
                </label>
              </>
            ) : (
              <label className="field">
                <span>Framing</span>
                <Select
                  value={clip.fit}
                  onChange={(value) => patch({ fit: value as Clip["fit"] })}
                >
                  <option value="contain">Fit</option>
                  <option value="cover">Fill / crop</option>
                  <option value="blur">Fit with blurred bg</option>
                  <option value="stretch">Free stretch</option>
                </Select>
              </label>
            )}
            {clip.sourceCrop && (
              <button type="button" className="wide inspector-action" onClick={() => patch({ sourceCrop: undefined })}>
                <RotateCcw size={13} /> Reset source border crop
              </button>
            )}
            {sliderRow("Scale", "scale", 5, 400, 1, "%")}
            {!isText && (
              <label className="field uniform-scale-field">
                <span>Uniform scale</span>
                <input
                  type="checkbox"
                  className="capcut-switch"
                  aria-label="Uniform scale"
                  checked={clip.fit !== "stretch"}
                  onChange={(event) =>
                    patch({ fit: event.currentTarget.checked ? "contain" : "stretch" })
                  }
                />
              </label>
            )}
            {numeric("Position X (%)", "x", -150, 150)}
            {numeric("Position Y (%)", "y", -150, 150)}
            {(!isText || !!clip.textVisual?.svg) && sliderRow("Rotate", "rotation", -360, 360, 1, "°")}
            {sliderRow("Opacity", "opacity", 0, 100, 1, "%")}
            {!isText && (
              <div className="inspector-icon-strip" role="group" aria-label="Orientation and align">
                <button
                  type="button"
                  title="Flip horizontal"
                  aria-label="Flip horizontal"
                  className={clip.flipX ? "on" : ""}
                  onClick={() => patch({ flipX: !clip.flipX })}
                >
                  <FlipHorizontal2 size={14} />
                </button>
                <button
                  type="button"
                  title="Flip vertical"
                  aria-label="Flip vertical"
                  className={clip.flipY ? "on" : ""}
                  onClick={() => patch({ flipY: !clip.flipY })}
                >
                  <FlipVertical2 size={14} />
                </button>
                <button
                  type="button"
                  title="Rotate 90° clockwise"
                  aria-label="Rotate 90°"
                  onClick={() => patch({ rotation: ((clip.rotation ?? 0) + 90) % 360 })}
                >
                  <RotateCw size={14} />
                </button>
                <button type="button" title="Align left quarter" aria-label="Left quarter" onClick={() => patch({ x: -25 })}>
                  <ArrowLeft size={14} />
                </button>
                <button type="button" title="Center position" aria-label="Center" onClick={() => patch({ x: 0, y: 0 })}>
                  <AlignCenter size={14} />
                </button>
                <button type="button" title="Align right quarter" aria-label="Right quarter" onClick={() => patch({ x: 25 })}>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
            {!isText && sliderRow("Crop", "crop", 0, 45, 0.5, "%")}
            {(isText || (asset && asset.kind !== "audio")) && (
              <label className="field">
                <span>Blend</span>
                <Select aria-label="Blend mode" value={clip.blendMode ?? "normal"} onChange={(value) =>
                  patch({ blendMode: value as Clip["blendMode"] })}>
                  {Object.entries(layerBlendModes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </Select>
              </label>
            )}
            {asset && asset.kind !== "audio" && (
              <details className="inspector-accordion">
                <summary>3D, anchor &amp; corner tracking</summary>
                <div className="inspector-accordion-body">
                  {(["x", "y"] as const).map((axis) => (
                    <label className="field" key={axis}>
                      <span>Anchor {axis.toUpperCase()} (%)</span>
                      <input type="number" min={-50} max={50}
                        aria-label={`Anchor ${axis.toUpperCase()} (%)`} value={clip.anchor?.[axis] ?? 0}
                        onChange={(event) => patch({ anchor: { ...(clip.anchor ?? { x: 0, y: 0 }),
                          [axis]: clamp(Number(event.target.value), -50, 50) } })} />
                    </label>
                  ))}
                  {openCornerPin && (
                    <button type="button" className="wide inspector-action" onClick={openCornerPin}>
                      <Compass size={14} /> Corner pin &amp; perspective
                    </button>
                  )}
                  {([ ["pitch", "X rotation (°)", -60, 60], ["yaw", "Y rotation (°)", -60, 60],
                    ["depth", "Depth (%)", -60, 35], ["perspective", "Perspective (%)", 80, 400],
                  ] as const).map(([axis, label, min, max]) => (
                    <label className="field" key={axis}>
                      <span>{label}</span>
                      <input type="range" aria-label={label} min={min} max={max} value={clip.plane?.[axis] ?? (axis === "perspective" ? 200 : 0)}
                        onChange={(event) => patch({ plane: { pitch: 0, yaw: 0, depth: 0, perspective: 200,
                          ...clip.plane, [axis]: event.currentTarget.valueAsNumber } })} />
                    </label>
                  ))}
                  <div className="property-tools">
                    <button type="button" onClick={() => patch({ anchor: undefined })}>Center anchor</button>
                    <button type="button" onClick={() => patch({ plane: undefined })}>Reset 3D</button>
                  </div>
                </div>
              </details>
            )}
          </>
        )}
        {tab === "Color" && clip.letterbox && <>
          <label className="field"><span>Letterbox aspect</span>
            <Select aria-label="Letterbox aspect ratio" value={clip.letterbox.aspect} onChange={(value) =>
              patch({ letterbox: { ...clip.letterbox!, aspect: value as "2.39" | "1.85" } })}>
              <option value="2.39">2.39:1</option><option value="1.85">1.85:1</option>
            </Select>
          </label>
          <label className="field"><span>Open/close (s)</span>
            <input type="number" min={0} max={5} step={.05} defaultValue={clip.letterbox.fade}
              aria-label="Letterbox open and close duration" onBlur={(event) => {
                const fade = event.currentTarget.valueAsNumber;
                if (Number.isFinite(fade)) patch({ letterbox: { ...clip.letterbox!, fade: clamp(fade, 0, 5) } });
              }} />
          </label>
        </>}
        {tab === "Color" && (
          <>
            <div className="section-label property-heading">
              Basic adjust
              <IconButton
                label="Reset adjustments"
                onClick={() =>
                  patch({ ...neutralColorAdjustments, basicLook: undefined })
                }
              >
                <RotateCcw />
              </IconButton>
            </div>
            <label className="field">
              <span>Look</span>
              <Select
                aria-label="Look"
                value={clip.basicLook ?? clip.look}
                onChange={(value) => patch(applyClipLook(clip, value))}
              >
                {looks.map((look) => (
                  <option value={look.id} key={look.id}>
                    {look.name}
                  </option>
                ))}
                {!looks.some((look) => look.id === (clip.basicLook ?? clip.look)) && (
                  <option value={clip.basicLook ?? clip.look}>Applied library filter</option>
                )}
              </Select>
            </label>
            {sliderRow("Brightness", "exposure", -100, 100)}
            {sliderRow("Contrast", "contrast", -100, 100)}
            {sliderRow("Saturation", "saturation", -100, 100)}
            {sliderRow("Temp", "temperature", -100, 100, 1, "", "slider-temp")}
            {sliderRow("Tint", "tint", -100, 100, 1, "", "slider-tint")}
            <div className="section-label">Effects</div>
            {clip.effects.length === 0 && (
              <p className="quiet">No active effects on this clip.</p>
            )}
            {clip.effects.map((id, i) => (
              <div key={`${id}-${i}`}>
              <div className="effect-row">
                <span>{effects.find((x) => x.id === id)?.name ?? id}</span>
                <div className="effect-actions">
                  <IconButton
                    label="Move effect up"
                    disabled={i === 0}
                    onClick={() => {
                      const stack = [...clip.effects];
                      [stack[i - 1], stack[i]] = [stack[i], stack[i - 1]];
                      patch({ effects: stack });
                    }}
                  >
                    <ChevronUp />
                  </IconButton>
                  <IconButton
                    label="Move effect down"
                    disabled={i === clip.effects.length - 1}
                    onClick={() => {
                      const stack = [...clip.effects];
                      [stack[i + 1], stack[i]] = [stack[i], stack[i + 1]];
                      patch({ effects: stack });
                    }}
                  >
                    <ChevronDown />
                  </IconButton>
                  <IconButton
                    label="Remove effect"
                    onClick={() =>
                      patch({
                        effects: clip.effects.filter((_, n) => n !== i),
                      })
                    }
                  >
                    <X />
                  </IconButton>
                </div>
              </div>
              <FrameControls id={id} clip={clip} assets={project.assets} clips={project.clips} trackPoint={onTrackEffect} change={(value)=>
                patch({frameInputs:{ ...clip.frameInputs,[id]:value }})} />
              </div>
            ))}
            <details className="inspector-accordion">
              <summary>Keying, mattes &amp; fades</summary>
              <div className="inspector-accordion-body">
                {asset && asset.kind !== "audio" && (
                  <div className="property-tools">
                    {(["luma-key", "difference-key", "track-matte", "secondary-grade"] as const).map((effect) => (
                      <button key={effect} type="button" disabled={clip.effects.includes(effect)}
                        onClick={() => patch({ effects: [...clip.effects, effect] })}>
                        {effect === "secondary-grade" ? <Palette size={13} /> : effect === "track-matte" ? <Layers size={13} /> : <Sparkles size={13} />}
                        {effect === "luma-key" ? "Luma key" : effect === "difference-key" ? "Diff key" :
                          effect === "track-matte" ? "Track matte" : "HSL grade"}
                      </button>
                    ))}
                  </div>
                )}
                {sliderRow("Fade in", "fadeIn", 0, Math.max(0.1, clip.length), 0.1, "s")}
                {sliderRow("Fade out", "fadeOut", 0, Math.max(0.1, clip.length), 0.1, "s")}
              </div>
            </details>
          </>
        )}
        {tab === "Motion" && (
          <>
            {asset && asset.kind !== "audio" && (
              <div className="field slider-field">
                <span>Motion blur</span>
                <div className="slider-control-pack">
                  <input type="range" aria-label="Motion blur shutter angle" min={0} max={360} step={15} value={clip.shutterAngle ?? 0}
                    onChange={(event) => patch({ shutterAngle: event.currentTarget.valueAsNumber || undefined })} />
                  <small className="field-unit">{clip.shutterAngle ?? 0}°</small>
                </div>
              </div>
            )}
            <div className="property-tools">
              {openMotionRecipes && (
                <button type="button" onClick={openMotionRecipes}>
                  <Sparkles size={13} /> Animation presets
                </button>
              )}
              {openKeyframeGraph && (
                <button type="button" onClick={openKeyframeGraph}>
                  <Activity size={13} /> Keyframe graph
                </button>
              )}
              <button type="button" onClick={onTrackPoint}>
                <Crosshair size={13} /> Track point
              </button>
              {openTransformTools && (
                <button type="button" onClick={openTransformTools}>
                  <GitBranch size={13} /> Parenting &amp; expr
                </button>
              )}
            </div>
            {clip.textVisual?.svg && <label className="field"><span>Draw-on duration (s)</span>
              <input aria-label="Draw-on duration" type="number" min={0} max={Math.min(8, clip.length)} step={0.1}
                value={clip.textVisual.svgDraw ?? 0} onChange={(event) => patch({ textVisual: { ...clip.textVisual,
                  svgDraw: clamp(event.currentTarget.valueAsNumber || 0, 0, Math.min(8, clip.length)),
                } })} /></label>}
            {isText && clip.textVisual?.animation && <>
              {clip.textVisual.animation.id === "x115" && <>
                <p className="quiet">Place the title over a distinct point on the first video frame.</p>
                <button className="wide inspector-action" type="button" onClick={onTrackPoint}>
                  <Crosshair size={14} /> Track point from title position
                </button>
              </>}
              <TitleMotionControls animation={clip.textVisual.animation} length={clip.length}
                onChange={(animation) => patch({ textVisual: { ...clip.textVisual, animation } })} />
            </>}
            {(() => {
              const legacyFields = [
                ["a901", "visualFadeIn"], ["a902", "visualFadeOut"], ["a903", "zoomIn"], ["a904", "zoomOut"],
              ] as const;
              const legacy = new Map<ClipMotion, typeof legacyFields[number][1]>();
              for (const [id, field] of legacyFields) {
                const duration = clip[field];
                if (duration && duration > 0) legacy.set({ id, duration }, field);
              }
              const motions = [...(clip.motions ?? []), ...legacy.keys()];
              return motions.length > 0 && <ClipMotionControls motions={motions} length={clip.length} assets={project.assets}
              snap={(settings)=> {
                const style=clipMotionProfile(settings.id);
                const desired=clip.start+(settings.delay ?? 0)+(style?.duration ?? 0)*.25;
                const beats=renderClips(project).flatMap((layer)=>{
                  const source=project.assets.find(asset=>asset.id===layer.clip.assetId);
                  if(layer.track.muted || !source?.beats?.length || !layer.clip.volume) return [];
                  return source.beats.map(at=>layer.clip.start+(at-layer.clip.source)/layer.clip.rate)
                    .filter(at=>at>=layer.from && at<layer.to && at>=clip.start && at<endOf(clip));
                });
                const closest=beats.sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired))[0];
                return closest===undefined ? undefined : Math.max(0,closest-clip.start-(style?.duration ?? 0)*.25);
              }}
              change={(next) => {
                const updated: Partial<Clip> = { motions: next.filter((motion) => !legacy.has(motion)) };
                for (const [motion, field] of legacy) if (!next.includes(motion)) updated[field] = undefined;
                patch(updated);
              }} />;
            })()}
            <div className="section-label">Keyframes</div>
            {clip.keys.length > 0 && <TransformPresetControls key={clip.id} clip={clip} change={patch} />}
            <label className="field">
              <span>Easing</span>
              <Select
                aria-label="Transform interpolation"
                value={clip.interpolation ?? "linear"}
                onChange={(value) =>
                  patch({
                    interpolation: value as Interpolation,
                  })
                }
              >
                <option value="linear">Linear</option>
                <option value="smooth">Smooth</option>
                <option value="hold">Hold</option>
              </Select>
            </label>
            <button
              className="wide inspector-action"
              disabled={relative < 0 || relative >= clip.length}
              onClick={() => toggleKey()}
            >
              <SquarePlus size={14} />
              {clip.keys.some((k) => Math.abs(k.at - relative) < 0.0001)
                ? "Remove keyframe at playhead"
                : "Add keyframe at playhead"}
            </button>
            {numeric("Key X (%)", "x", -150, 150, 1, pose.x)}
            {numeric("Key Y (%)", "y", -150, 150, 1, pose.y)}
            {numeric("Key scale (%)", "scale", 5, 400, 1, pose.scale)}
            {!!clip.keys.length && (
              <div className="key-list">
                {clip.keys.map((key, i) => (
                  <button key={i} onClick={() => seek(clip.start + key.at)}>
                    {timecode(key.at, project.fps)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {tab === "Speed" && (
          <>
            <div className="section-label">Normal speed</div>
            {sliderRow("Speed", "rate", 0.1, 8, 0.05, "×")}
            <div className="property-tools">
              {[0.5, 1, 1.5, 2].map((rate) => (
                <button
                  key={rate}
                  className={rate === clip.rate ? "on" : ""}
                  onClick={() => patch({ rate })}
                >
                  {rate}×
                </button>
              ))}
            </div>
            <div className="section-label">Curve &amp; direction</div>
            <div className="property-tools">
              {openRetimeCurve && (
                <button type="button" onClick={openRetimeCurve}>
                  <Activity size={14} /> Curve
                </button>
              )}
              {reversePlayback && (
                <button type="button" onClick={reversePlayback}>
                  <Rewind size={14} /> {asset?.reversedFrom ? "Forward" : "Reverse"}
                </button>
              )}
            </div>
          </>
        )}
        {tab === "Audio" && (
          <>
            <div className="section-label property-heading">
              Volume &amp; fades
              <button type="button" className="compact-link-btn" onClick={openMixer}>
                <SlidersHorizontal size={13} /> Mixer
              </button>
            </div>
            <div className="field slider-field" key="gain-db-slider">
              <span>Gain (dB)</span>
              <div className="slider-control-pack">
                <input
                  type="range"
                  aria-label="Gain (dB) slider"
                  min={-60}
                  max={6}
                  step={0.5}
                  value={clamp(activeAudioDb, -60, 6)}
                  onChange={(event) => updateClipAudioLevel(dbToGainPercent(event.currentTarget.valueAsNumber))}
                />
                <input
                  type="number"
                  aria-label="Gain (dB)"
                  min={-60}
                  max={6}
                  step={0.5}
                  defaultValue={Number(activeAudioDb.toFixed(1))}
                  key={`${clip.id}-db-${activeAudioDb.toFixed(1)}`}
                  onBlur={(event) => {
                    const nextDb = clamp(event.currentTarget.valueAsNumber || 0, -60, 6);
                    updateClipAudioLevel(dbToGainPercent(nextDb));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <small className="field-unit">dB</small>
              </div>
            </div>
            <div className="field slider-field" key="volume-pct-slider">
              <span>Volume</span>
              <div className="slider-control-pack">
                <input
                  type="range"
                  aria-label="Volume slider"
                  min={0}
                  max={200}
                  step={1}
                  value={clamp(activeAudioGain, 0, 200)}
                  onChange={(event) => updateClipAudioLevel(event.currentTarget.valueAsNumber)}
                />
                <input
                  type="number"
                  aria-label="Volume"
                  min={0}
                  max={200}
                  step={1}
                  defaultValue={Math.round(activeAudioGain)}
                  key={`${clip.id}-vol-${Math.round(activeAudioGain)}`}
                  onBlur={(event) => {
                    const raw = event.currentTarget.valueAsNumber;
                    if (Number.isFinite(raw)) updateClipAudioLevel(raw);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <small className="field-unit">%</small>
              </div>
            </div>
            <div className="field slider-field" key="pan-lr-slider">
              <span>L / R Balance</span>
              <div className="slider-control-pack">
                <input
                  type="range"
                  aria-label="L / R Balance slider"
                  min={-100}
                  max={100}
                  step={1}
                  value={clamp(activeAudioPan, -100, 100)}
                  onChange={(event) => updateClipAudioPan(event.currentTarget.valueAsNumber)}
                />
                <input
                  type="number"
                  aria-label="L / R Balance"
                  min={-100}
                  max={100}
                  step={1}
                  defaultValue={Math.round(activeAudioPan)}
                  key={`${clip.id}-pan-${Math.round(activeAudioPan)}`}
                  onBlur={(event) => {
                    const raw = event.currentTarget.valueAsNumber;
                    if (Number.isFinite(raw)) updateClipAudioPan(raw);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") event.currentTarget.blur();
                  }}
                />
                <small className="field-unit">%</small>
              </div>
            </div>
            <label className="field"><span>Channel mode</span>
              <Select
                aria-label="Clip channel mode"
                value={clip.audioStrip?.channel ?? ""}
                onChange={(value) => patch({ audioStrip: { ...clip.audioStrip, channel: (value || undefined) as AudioStrip["channel"] } })}
              >
                <option value="">Stereo (L + R)</option>
                <option value="mono">Dual mono</option>
                <option value="left">Left channel</option>
                <option value="right">Right channel</option>
              </Select>
            </label>
            {sliderRow("Fade in", "fadeIn", 0, Math.max(0.1, clip.length), 0.05, "s")}
            {sliderRow("Fade out", "fadeOut", 0, Math.max(0.1, clip.length), 0.05, "s")}
            <label className="field"><span>Audio role</span>
              <Select aria-label="Clip audio role" value={clip.audioRole ?? ""} onChange={(value) => patch({ audioRole: value as AudioRole || undefined })}>
                <option value="">Inherit track</option>
                {Object.entries(audioRoles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </label>
            {proposed && (
              <button type="button" className="wide inspector-action" onClick={() => patch({ audioRole: proposed })}>
                <Tag size={14} /> Tag as {audioRoles[proposed]}
              </button>
            )}
            {standard && (
              <button type="button" className="wide inspector-action" onClick={() => patch({
                audioStrip: { ...clip.audioStrip, fx: { ...clip.audioStrip?.fx, ...standard.fx } },
              })}>
                <Volume2 size={14} /> {standard.name}
              </button>
            )}
            <div className="field">
              <span>Gain (dB)</span>
              <input
                type="number"
                aria-label="Gain (dB)"
                min={-60}
                max={0}
                step={0.5}
                key={clip.volume}
                defaultValue={
                  clip.volume === 0
                    ? -60
                    : Number((20 * Math.log10(clip.volume / 100)).toFixed(2))
                }
                onBlur={(event) => {
                  const db = +event.currentTarget.value;
                  if (Number.isFinite(db) && event.currentTarget.value) {
                    const volume =
                      db <= -60
                        ? 0
                        : Math.min(
                            100,
                            Math.round(1000 * Math.pow(10, db / 20)) / 10,
                          );
                    if (Math.abs(volume - clip.volume) > 0.1)
                      patch({ volume });
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            </div>
            {asset?.audio && (() => {
              const at = gainKeyTime(time - clip.start, clip.length, project.fps);
              const hasKey = !!gainKeyAt(clip.audioAutomation?.gain ?? [], at);
              return <button type="button" className="wide inspector-action"
                disabled={locked || time < clip.start || time > endOf(clip)}
                onClick={toggleVolumeKey}>
                <Diamond size={15} fill={hasKey ? "currentColor" : "none"} />
                {hasKey ? "Remove volume keyframe at playhead" : "Add volume keyframe at playhead"}
              </button>;
            })()}
            <details className="inspector-accordion">
              <summary>Loudness, samples &amp; processing</summary>
              <div className="inspector-accordion-body">
                {asset?.audio && <SampleAudioTools key={`${clip.id}/${clip.length}`} clip={clip} asset={asset} audioOnly={track?.kind === "audio"}
                  edit={editAudioSamples} patch={patch} />}
                <StripControls strip={clip.audioStrip} change={(audioStrip) => patch({ audioStrip })} channels />
                {openRoomReduction && (
                  <button className="wide inspector-action" type="button" onClick={openRoomReduction}>
                    <AudioWaveform size={14} /> Reduce room reverb
                  </button>
                )}
                {asset?.audio && (
                  <>
                    <label className="field-check"><input type="checkbox" checked={clip.audioStrip?.fx?.reflectionMs !== undefined}
                      onChange={(event) => patch({ audioStrip: { ...clip.audioStrip, fx: { ...clip.audioStrip?.fx,
                        reflectionMs: event.currentTarget.checked ? 65 : undefined,
                      } } })} /> Reduce delayed reflection</label>
                    {clip.audioStrip?.fx?.reflectionMs !== undefined && ([ ["reflectionMs", "Reflection delay (ms)", 5, 350, 65],
                      ["reflectionDepth", "Reflection cancellation (%)", 0, 75, 35], ] as const).map(([field, label, min, max, fallback]) =>
                      <label className="field" key={field}><span>{label}</span><input type="number" min={min} max={max}
                        value={clip.audioStrip?.fx?.[field] ?? fallback} onChange={(event) => patch({ audioStrip: { ...clip.audioStrip,
                          fx: { ...clip.audioStrip?.fx, [field]: clamp(event.currentTarget.valueAsNumber || min, min, max) },
                        } })} /></label>)}
                  </>
                )}
              </div>
            </details>
          </>
        )}
      </fieldset>
      </div>
    </>
  );
}

function App() {
  type EditorSession = {
    history: HistoryState; path: string | null; saved?: Project; revision?: string; draftId: string;
    home: boolean; mode: "Edit" | "Color" | "Audio" | "Photo"; address: TimelineAddress;
    tabs: TimelineAddress[]; selection: string[]; time: number; aiOpen: boolean;
    recover: HistoryState | null;
  };
  const studioParent = useRef<EditorSession | undefined>(undefined);
  const studioDraft = useRef<EditorSession | undefined>(undefined);
  const studioXmlInput = useRef<HTMLInputElement>(null);
  const effectPresetInput = useRef<HTMLInputElement>(null);
  const timelineXmlInput = useRef<HTMLInputElement>(null);
  const [starterRecipe, setStarterRecipe] = useState<StudioEffect>();
  const [studioEditor, setStudioEditor] = useState(false);
  const [history, setRawHistory] = useState<HistoryState>(() => ({
    past: [],
    current: emptyProject(),
    future: [],
  }));
  // All ordinary edits share this limit, including alternate library import routes.
  const setHistory = useCallback((update: React.SetStateAction<HistoryState>) => {
    const restricted = !!studioParent.current;
    setRawHistory((old) => {
      const next = typeof update === "function" ? update(old) : update;
      return restricted && studioSources(next.current.assets).length > MAX_STUDIO_SOURCES ? old : next;
    });
  }, []);
  const rootProject = history.current;
  const studioSourceMedia = useMemo(() => studioSources(rootProject.assets), [rootProject.assets]);
  const [home, setHome] = useState(true);
  const [studio, setStudio] = useState(false);
  const [studioCut, setStudioCut] = useState<{ project: Project; a: Clip; b: Clip; epoch: number; address: string }>();
  const [studioMotion, setStudioMotion] = useState<{ project: Project; clip: Clip; epoch: number; address: string }>();
  const [language, setLanguage] = useState(readInterfaceLanguage);
  const [languagePack, setLanguagePack] = useState(readLanguagePack);
  const chooseLanguage = (next: InterfaceLanguage) => { setInterfaceLanguage(next); setLanguage(next); };

  const t = (label: string) => interfaceText(language, label);
  useEffect(() => setInterfaceLanguage(language), [language]);
  const [alignRampToBeat, setAlignRampToBeat] = useState(true);
  const [recent, setRecent] = useState<Recent[]>(recentProjects);
  const [bypassGrade, setBypassGrade] = useState(false);
  const backupQueue = useRef(Promise.resolve());
  const [mode, setMode] = useState<"Edit" | "Color" | "Audio" | "Photo">(
    "Edit",
  );
  const [address, setAddress] = useState<TimelineAddress>(mainTimeline);
  const [workspaceTabs, setWorkspaceTabs] = useState<TimelineAddress[]>([
    mainTimeline,
  ]);
  const activeAddress = useMemo(() => {
    if (
      address.sequence &&
      !rootProject.sequences?.some(
        (sequence) => sequence.id === address.sequence,
      )
    )
      return mainTimeline;
    const path = [...address.path];
    while (path.length && !compoundAt(rootProject, { ...address, path }))
      path.pop();
    return { ...address, path };
  }, [address, rootProject]);
  const project = useMemo(
    () => timelineView(rootProject, activeAddress),
    [rootProject, activeAddress],
  );
  const applyingPreset = useRef(false);
  const [beforePreset, setBeforePreset] = useState<{ address: string; project: Project }>();
  const [showBeforePreset, setShowBeforePreset] = useState(false);
  const priorPreset = beforePreset?.address === timelineKey(activeAddress) ? beforePreset : undefined;
  const previewingBeforePreset = !!priorPreset && showBeforePreset;
  const [hoveredLook, setHoveredLook] = useState<{ id: string; change: Partial<Clip>; baseline: Project }>();
  const [hoveredPreset, setHoveredPreset] = useState<{ preview: Project; at: number; baseline: Project }>();
  const presetSample = hoveredPreset?.baseline === project && !previewingBeforePreset ? hoveredPreset : undefined;
  const previewProject = useMemo(() => {
    if (previewingBeforePreset) return priorPreset!.project;
    if (presetSample) return presetSample.preview;
    if (!hoveredLook || hoveredLook.baseline !== project) return project;
    return { ...project, clips: project.clips.map((clip) =>
      clip.id === hoveredLook.id ? { ...clip, ...hoveredLook.change } : clip) };
  }, [previewingBeforePreset, priorPreset, project, hoveredLook, presetSample]);
  const clipboard = useRef<ClipBundle | undefined>(
    undefined,
  );
  const [shortcuts, setShortcuts] = useState(readKeys);
  const [autoTracks, setAutoTracks] = useState(
    () => localStorage.getItem("cutlane.autoTracks") !== "false",
  );
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const trackMenuRef = useRef<HTMLDivElement>(null);
  const [loopRange, setLoopRange] = useState(false);
  const [exportScope, setExportScope] = useState("full");
  const [markerId, setMarkerId] = useState<string>();
  const [activeMaskId, setActiveMaskId] = useState<string>();
  const [maskGuides, setMaskGuides] = useState(true);
  const [maskDraft, setMaskDraft] = useState<Partial<Geometry> | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const selected = selection.at(-1) ?? null;
  const selectedIds = useMemo(() => new Set(selection), [selection]);
  const [context, setContext] = useState<{
    x: number;
    y: number;
    id: string;
    keyboardOrigin?: HTMLElement;
  }>();
  const clipMenu = useRef<HTMLDivElement>(null);
  const [textDraft, setTextDraft] = useState<{ id: string; value: string }>();
  const [maskPath, setMaskPath] = useState<MaskPoint[]>();
  const [maskVertices, setMaskVertices] = useState<MaskPoint[]>();
  const [chosenEffect, setChosenEffect] = useState<string>();
  const [editTrackId, setEditTrackId] = useState<string | null>(null);
  const [gapSelection, setGapSelection] = useState(false);
  const [transitionSelected, setTransitionSelected] = useState<string | null>(
    null,
  );
  const [mediaSelected, setMediaSelected] = useState<string | null>(null);
  const [source, setSource] = useState<{ asset: string; jump?: { time: number }; clip?: string }>();
  const [viewerMode, setViewerMode] = useState<"program" | "source">("program");
  const [splitViewers, setSplitViewers] = useState(false);
  const sourceResize = useRef<{ startX: number; width: number; split: number }>(null);
  const sourceEdit = useRef<SourceEdit>(null);
  const sourcePlaybackRef = useRef<SourcePlaybackControl>(null);
  const sourceSessionsRef = useRef<Record<string, SourceSession>>({});
  const voiceStart = useRef(0);
  const captureKind = useRef<CaptureKind>("microphone");
  const [mediaFilter, setMediaFilter] = useState("all");
  const [libraryFilter, setLibraryFilter] = useState(defaultLibraryFilter);
  const [editBinId, setEditBinId] = useState<string>();
  const [mediaList, setMediaList] = useState(false);
  const [missingMedia, setMissingMedia] = useState<ReadonlySet<string>>(() => new Set());
  const captionInput = useRef<HTMLInputElement>(null);
  const attributesClipboard = useRef<{ clip: Clip; kind: Track["kind"] } | undefined>(undefined);
  const [keyframeClipboard, setKeyframeClipboard] = useState<Clip["keys"]>([]);
  const [attributes, setAttributes] = useState(() => new Set(Object.keys(attributeGroups) as AttributeGroup[]));
  const [panel, setPanel] = useState<Panel>("Video");
  const [tab, setTab] = useState<Tab>("Media");
  const assetTabsRef = useRef<HTMLElement>(null);
  const [assetTabScroll, setAssetTabScroll] = useState({ left: false, right: false });
  const tabKbdFocus = useRef(false);
  const syncAssetTabScroll = useCallback(() => {
    const el = assetTabsRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    setAssetTabScroll({
      left: el.scrollLeft > 2,
      right: max > 2 && el.scrollLeft < max - 2,
    });
  }, []);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("added");
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [projectRevision, setProjectRevision] = useState<string>();
  const [editorName, setEditorName] = useState(readEditorName);
  const [mergeConflicts, setMergeConflicts] = useState<string[]>([]);
  const [fontFailures, setFontFailures] = useState<ReadonlySet<string>>(() => new Set());
  const fontRead = useRef({});
  const [saved, setSaved] = useState<Project>();
  const [time, setTime] = useState(0);
  const position = useRef(0);
  const samplePlayback = useRef<((now: number) => number) | undefined>(undefined);
  const transitionPreviewEnd = useRef<number | null>(null);
  const [playing, setPlayback] = useState(false);
  const [shuttleRate, setShuttleRate] = useState(1);
  const [droppedFrames, setDroppedFrames] = useState(0);
  const measuredFrames = useRef(new WeakMap<HTMLVideoElement, number>());
  useEffect(() => {
    if (!playing) return;
    const sample = () => {
      let count = 0;
      for (const video of document.querySelectorAll<HTMLVideoElement>(".viewer-canvas video")) {
        const frames = video.getVideoPlaybackQuality?.();
        if (!frames) continue;
        const last = measuredFrames.current.get(video) ?? 0;
        count += Math.max(0, frames.droppedVideoFrames - last);
        measuredFrames.current.set(video, frames.droppedVideoFrames);
      }
      if (count) setDroppedFrames((total) => total + count);
    };
    const timer = window.setInterval(sample, 500);
    return () => { window.clearInterval(timer); sample(); };
  }, [playing]);

  const [scrubEnabled, setScrubEnabled] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const scrubTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(scrubTimer.current), []);
  const setPlaying = useCallback((running: boolean) => {
    setShuttleRate(1);
    setPlayback(running);
  }, []);
  const [snap, setSnap] = useState(true);
  const [ripple, setRipple] = useState(false);
  const [pps, setPps] = useState(77);
  const [quality, setQuality] = useState("Auto");
  const [viewerZoom, setViewerZoom] = useState<ViewerZoom>("fit");
  const [viewerGuide, setViewerGuide] = useState<ViewerGuide>("off");
  const [viewerBackground, setViewerBackground] = useState<ViewerBackground>("black");
  const [viewerColor, setViewerColor] = useState("#383838");
  const [nudgeMode, setNudgeMode] = useState<NudgeMode>("move");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [captionLanguage, setCaptionLanguage] = useState(() => readSpeechPreferences("whisper-auto").language);
  const [captionWhisper, setCaptionWhisper] = useState<io.WhisperStatus>();
  const modal = useRef<HTMLElement>(null);
  const focusBeforeDialog = useRef<HTMLElement | null>(null);
  const dialogWasOpen = useRef(false);
  const [mediaCacheFolder, setMediaCacheFolder] = useState("");
  useEffect(() => {
    function rememberFocus(event: FocusEvent) {
      if (event.target instanceof HTMLElement && !modal.current?.contains(event.target)) focusBeforeDialog.current = event.target;
    }
    document.addEventListener("focusin", rememberFocus);
    return () => document.removeEventListener("focusin", rememberFocus);
  }, []);
  useEffect(() => {
    if (dialog) {
      dialogWasOpen.current = true;
      if (modal.current && !modal.current.contains(document.activeElement)) modal.current.focus();
    } else if (dialogWasOpen.current) {
      dialogWasOpen.current = false;
      if (focusBeforeDialog.current?.isConnected) focusBeforeDialog.current.focus();
    }
    if (dialog !== "preferences" || !io.desktop) return;
    let canceled = false;
    void io.mediaCacheLocation().then((folder) => { if (!canceled) setMediaCacheFolder(folder); }).catch(() => {});
    return () => { canceled = true; };
  }, [dialog]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [autoCaptionId, setAutoCaptionId] = useState<string>();
  const autoCaptionJob = jobs.find(({ id }) => id === autoCaptionId);
  const captionSetupNeeded = captionLanguage.startsWith("whisper-") && captionWhisper?.ready === false;
  useEffect(() => {
    if (!io.desktop || (tab !== "Captions" && dialog !== "caption-dictionary")) return;
    let current = true;
    void io.whisperStatus().then(
      (status) => { if (current) setCaptionWhisper(status); },
      () => { if (current) setCaptionWhisper(undefined); },
    );
    return () => { current = false; };
  }, [tab, dialog, autoCaptionJob?.state]);
  const [reviewExport, setReviewExport] = useState<string>();
  const [reviewLinks, setReviewLinks] = useState<io.ReviewLinks>();
  const [sharedFolder, setSharedFolder] = useState(() => localStorage.getItem("cutlane.shared-media-folder") ?? "");
  const [phones, setPhones] = useState<{ id: string; name: string }[]>([]);
  const [exportPlayback, setExportPlayback] = useState<Asset>();
  const [playbackHdr, setPlaybackHdr] = useState(false);
  const [qcProof, setQcProof] = useState<{ id: string; start: number; fps: number; report?: io.DeliveryQc; error?: string }>();
  const [renderCache, setRenderCache] = useState<RenderCache>();
  const qcAnalyzed = useRef<string>(undefined);
  const [exportQueue, setExportQueue] = useState<QueueEntry[]>([]);
  const [queuedRunning, setQueuedRunning] = useState<string>();
  const [queuePaused, setQueuePaused] = useState(false);
  const [queueClock, wakeQueue] = useState(0);
  const [plugins, setPlugins] = useState(loadPlugins);
  const [pluginPanel, setPluginPanel] = useState<OpenPluginPanel>();
  const pluginJobs = useRef(new Map<string, PluginJob>());
  const captionJobOutcomes = useRef(new Map<string, Pick<Job, "state" | "progress" | "detail">>());
  const [speech, setSpeech] = useState<SpeechDraft>();
  const [visualDraft, setVisualDraft] = useState<VisualDraft>();
  const speechJobs = useRef(new Set<string>());
  const talkingHeadJobs = useRef(new Map<string, { root: Project; address: TimelineAddress; clip: Clip; epoch: number }>());
  const transcriptJobs = useRef(new Map<string, { epoch: number; asset: Asset; start: number; length: number; dictionary: string }>());
  const speechIndex = useRef<{ id: string; epoch: number; paths: Map<string, string>; results: Map<string, io.SpeechIndexItem>; dictionary: string }>(undefined);
  const [speechIndexId, setSpeechIndexId] = useState<string>();
  const [indexNotice, setIndexNotice] = useState("");


  const [colorPickClip, setColorPickClip] = useState<string | null>(null);
  const [reframePick, setReframePick] = useState<{ clip: string; ratio: "portrait" | "square" | "subject-mask" | "point-mask" | "point-repair" }>();
  const [faceReference, setFaceReference] = useState<{ asset: Asset; at: number }>();
  const faceScan = useRef<AbortController>(undefined);
  const latestProject = useRef(rootProject);
  latestProject.current = rootProject;
  const aiScopeKey = home || mode === "Photo" ? null : timelineKey(activeAddress);
  const latestAiScope = useRef({ key: aiScopeKey });
  if (latestAiScope.current.key !== aiScopeKey) latestAiScope.current = { key: aiScopeKey };
  const [cutoutForClip, setCutoutForClip] = useState<Record<string, string>>({});
  const cutoutRequests = useRef(new Map<string, { clip: string; asset: string; address: TimelineAddress; epoch: number; replacement?: BackgroundPlacement }>());
  const projectEpoch = useRef(0);
  const [localOnly, setLocalOnly] = useState(localOnlyEnabled);
  const [socialExport, setSocialExport] = useState("");
  const [changingLocalOnly, setChangingLocalOnly] = useState(false);
  const presets = usePresetDownloads(localOnly);
  const [favorites, setFavorites] = useState(loadFavorites);
  const [clipPresets, setClipPresets] = useState(loadClipPresets);
  const [presetUsage, setPresetUsage] = useState(loadPresetUsage);
  const [batchCut, setBatchCut] = useState("dissolve");
  const [favoriteCut, setFavoriteCut] = useState(0);
  const [busy, setBusy] = useState("");
  const [interfaceScale, setInterfaceScale] = useState(() => savedPreference("cutlane.interface-scale", 100, 80, 130));
  const [motionSettings, setMotionSettings] = useState<MotionSettings>(() => loadMotionSettings());
  const [cursorSettings, setCursorSettings] = useState<CursorSettings>(() => loadCursorSettings());
  const { transition: screenTransition, runTransition } = useScreenTransition(motionSettings);
  const isLaunching = useLaunchAnimation(motionSettings.level);
  useEffect(() => { applyMotionSettings(motionSettings); saveMotionSettings(motionSettings); }, [motionSettings]);
  useEffect(() => { applyCursorSettings(cursorSettings); saveCursorSettings(cursorSettings); }, [cursorSettings]);
  const [systemMonitorMode, setSystemMonitorMode] = useState<SystemMonitorMode>(() => loadSystemMonitorMode());
  useEffect(() => { saveSystemMonitorMode(systemMonitorMode); }, [systemMonitorMode]);
  const [aiStudioOpen, setAiStudioOpen] = useState(() => {
    try { return localStorage.getItem("cutlane.ai-sidebar-open") === "true"; } catch { return false; }
  });
  const [aiSidebarWidth, setAiSidebarWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("cutlane.ai-sidebar-width") || "360");
      return Number.isFinite(saved) ? Math.max(320, Math.min(480, saved)) : 360;
    } catch { return 360; }
  });
  const [isNarrowViewport, setIsNarrowViewport] = useState(() => typeof window !== "undefined" ? window.innerWidth < 1280 : false);
  useEffect(() => {
    try { localStorage.setItem("cutlane.ai-sidebar-open", String(aiStudioOpen)); } catch { /* ignore */ }
  }, [aiStudioOpen]);
  useEffect(() => {
    try { localStorage.setItem("cutlane.ai-sidebar-width", String(aiSidebarWidth)); } catch { /* ignore */ }
  }, [aiSidebarWidth]);
  useEffect(() => {
    const onResize = () => setIsNarrowViewport(window.innerWidth < 1280);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "a") {
        if (!studio && !home && mode !== "Photo") {
          e.preventDefault();
          setAiStudioOpen((v) => !v);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [home, mode, studio]);
  const [aiConfig, setAiConfig] = useState<AiControlConfig>(() => loadAiControlConfig());
  const [cliProfileDraft, setCliProfileDraft] = useState<CliProfileDraft | null>(null);
  function offerAiCliProfile(args: Record<string, unknown>): string {
    const draft = validateCliProfileDraft(args);
    setCliProfileDraft(draft);
    return `Prepared a profile for "${draft.name}". Review it and click Save coding agent. Nothing was saved or executed.`;
  }
  const [aiTurns, setAiTurns] = useState<AiChatTurn[]>([]);
  const activeDraftId = useRef<string>(uid());
  const chatKey = projectPath ? `project:${projectPath}` : `draft:${activeDraftId.current}`;

  const displayedAiTurns = useMemo(() => aiTurns.map((turn) => ({
    ...turn,
    undoCount: turn.undone ? Math.max(1, turn.undoCount) : editGroupCount(history, turn.id),
    undoAvailable: !turn.undone && canUndoEditGroup(history, turn.id),
  })), [history, aiTurns]);
  useEffect(() => {
    if (history.undoneGroup) setAiTurns((turns) => turns.map((turn) =>
      turn.id === history.undoneGroup ? { ...turn, undone: true } : turn));
  }, [history.undoneGroup]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSummary, setAiSummary] = useState("");
  const [aiCurrentStep, setAiCurrentStep] = useState("");
  const [aiLastError, setAiLastError] = useState<string | null>(null);
  const [aiProviderLabel, setAiProviderLabel] = useState("");
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiLastPromptRef = useRef<string>("");
  useEffect(() => {
    if (aiBusy) return;
    writeAiChat(localStorage, chatKey, aiTurns.filter((turn) => !turn.undone && !turn.error));
  }, [aiBusy, aiTurns, chatKey]);
  useEffect(() => { saveAiControlConfig(aiConfig); }, [aiConfig]);
  useEffect(() => {
    let active = true;
    void hydrateProviderApiKeys(loadAiControlConfig()).then((hydrated) => {
      if (active) setAiConfig((curr) => {
        const providers = { ...curr.providers };
        for (const entry of Object.values(hydrated.providers)) {
          const current = providers[entry.id];
          if (current?.baseUrl === entry.baseUrl && current.protocol === entry.protocol && !current.apiKey && entry.apiKey) {
            providers[entry.id] = { ...current, apiKey: entry.apiKey };
          }
        }
        return { ...curr, providers };
      });
    });
    return () => { active = false; };
  }, []);
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem("cutlane.high-contrast") === "true");
  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? "high" : "standard";
    localStorage.setItem("cutlane.high-contrast", String(highContrast));
  }, [highContrast]);
  useEffect(() => {
    localStorage.setItem("cutlane.interface-scale", String(interfaceScale));
    if (io.desktop) void io.setInterfaceZoom(interfaceScale / 100).catch((error) => setNotice(errorMessage(error)));
    else document.documentElement.style.zoom = String(interfaceScale / 100);
  }, [interfaceScale]);
  const [autoProxy, setAutoProxy] = useState(() => localStorage.getItem("cutlane.auto-proxy") === "true");
  const [previewBudget, setPreviewBudget] = useState(() => savedPreference("cutlane.preview-budget", 0, 0, 512));
  useEffect(() => {
    configureCacheBudget(previewBudget);
    localStorage.setItem("cutlane.preview-budget", String(previewBudget));
  }, [previewBudget]);
  const [stillLength, setStillLength] = useState(() => savedPreference("cutlane.still-length", 4, 1, 60));
  const [titleLength, setTitleLength] = useState(() => savedPreference("cutlane.title-length", 4, 1, 60));
  const [backupDelay, setBackupDelay] = useState(() => savedPreference("cutlane.backup-delay", 0.35, 0.35, 60));
  const proxyRequests = useRef(new Set<string>());
  const [compatibilitySources, setCompatibilitySources] = useState<ReadonlySet<string>>(() => new Set());
  const [proxyBuilding, setProxyBuilding] = useState("");
  const [notice, setNotice] = useState("");
  const deletedDraftIds = useRef(new Set<string>());
  const backupTimer = useRef<number | undefined>(undefined);
  const suppressBackupHistory = useRef<HistoryState | null>(null);
  const [drafts, setDrafts] = useState<io.SavedDraftSummary[]>(() => (io.desktop ? [] : listBrowserDrafts()));
  const [importProgress, setImportProgress] = useState<{
    jobId: string;
    current: number;
    total: number;
    percent: number;
    file: string;
  } | null>(null);
  const activeImportJob = useRef<string | null>(null);
  const [recover, setRecover] = useState<HistoryState | null>(null);
  const [exportProfiles, setExportProfiles] = useState(readExportProfiles);
  const [exportExtras, setExportExtras] = useState(plainDelivery);
  const [loudness, setLoudness] = useState<{ project: Project; range?: EditRange; report?: LoudnessReport; error?: string }>();
  const [measuringLoudness, setMeasuringLoudness] = useState(false);
  const [audioEnvelope, setAudioEnvelope] = useState<TimelineAudioMode | "off">("gain");
  const [exportQuality, setExportQuality] = useState("balanced");
  const [exportScale, setExportScale] = useState(1);
  const [exportMode, setExportMode] = useState("single");
  const [batchTimelines, setBatchTimelines] = useState<BatchTimeline[]>([]);
  const [socialTarget, setSocialTarget] = useState<SocialExportTarget | "">("");
  const [stemRoleMode, setStemRoleMode] = useState(true);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("h264");
  const [exportFps, setExportFps] = useState("");
  const [exportSize, setExportSize] = useState<ExportResolution>("project");
  const [exportWidth, setExportWidth] = useState("");
  const [exportHeight, setExportHeight] = useState("");
  const [exportBitrate, setExportBitrate] = useState("");
  const [exportSizeMb, setExportSizeMb] = useState("");
  const exportKind = exportFormats[exportFormat].kind;
  const bitrateAvailable = exportKind === "video" && !["prores", "prores4444", "dnxhr"].includes(exportFormat);
  const maxSizeBytes = bitrateAvailable ? fileSizeLimit(exportSizeMb) : undefined;
  const invalidSizeLimit = Number.isNaN(maxSizeBytes);
  const advancedBitrate = exportBitrate && bitrateAvailable && maxSizeBytes === undefined ? Number(exportBitrate) : undefined;
  const invalidBitrate = advancedBitrate !== undefined &&
    (!Number.isInteger(advancedBitrate) || advancedBitrate < 100 || advancedBitrate > 100000);
  const customSize = (exportMode === "single" || exportMode === "timelines") && exportKind !== "audio" && exportSize === "custom";
  const validSize = (dimension: number) => dimension >= 240 && dimension <= 3840 && dimension % 2 === 0;
  const invalidExportSize = customSize && (!validSize(Number(exportWidth)) || !validSize(Number(exportHeight)));
  const [variants, setVariants] = useState<ExportVariant[]>(["landscape", "portrait", "square"]);
  const batchProjects = useRef(new Map<string, Project>());
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [showAudioMeterDock, setShowAudioMeterDock] = useState(false);
  const [pendingOpenProject, updatePendingOpenProject] = useState<(PendingProjectOpen & { photoTransfer?: File }) | null>(null);
  const pendingOpenProjectRef = useRef<typeof pendingOpenProject>(null);
  const pendingNewPhotoTransfer = useRef<File | null>(null);
  function setPendingOpenProject(next: typeof pendingOpenProject) {
    pendingOpenProjectRef.current = next;
    updatePendingOpenProject(next);
  }
  useEffect(() => {
    if (dialog !== "new-project") pendingNewPhotoTransfer.current = null;
  }, [dialog]);
  function cancelOpenDialog() {
    if (dialog === "new-project") pendingNewPhotoTransfer.current = null;
    if (dialog === "missing-media-open") setPendingOpenProject(null);
    setDialog(null);
  }
  const activeWorkspaceMode: WorkspaceMode = mode === "Color" ? "Color" : mode === "Audio" ? "Audio" : "Edit";
  const [modeLayouts, setModeLayouts] = useState(readWorkspaceModeLayouts);
  const workspaceLayout = modeLayouts[activeWorkspaceMode];
  const setWorkspaceLayout = (updater: React.SetStateAction<WorkspaceLayout>) =>
    setModeLayouts((prev) => ({
      ...prev,
      [activeWorkspaceMode]: typeof updater === "function" ? updater(prev[activeWorkspaceMode]) : updater,
    }));
  const activePanelTitles = modePanelTitles[activeWorkspaceMode];
  const openSettingsModal = (tabName: SettingsTab = "general") => {
    setSettingsTab(tabName);
    setDialog("preferences");
  };
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [draggedPanel, setDraggedPanel] = useState<ExpandablePanel | null>(null);
  const [dragTargetPanel, setDragTargetPanel] = useState<WorkspacePanel | null>(null);
  const [floatingOrder, setFloatingOrder] = useState<ExpandablePanel[]>(["library", "viewer", "inspector", "timeline"]);
  const [panelDragPill, setPanelDragPill] = useState<{
    label: string;
    x: number;
    y: number;
    swapTarget: WorkspacePanel | null;
  } | null>(null);
  const bringFloatingToFront = (panelId: ExpandablePanel) =>
    setFloatingOrder((prev) => [...prev.filter((id) => id !== panelId), panelId]);
  const floatPanelAt = (panelId: ExpandablePanel, bounds?: Partial<FloatingPanelState>) => {
    setModeLayouts((prev) => ({
      ...prev,
      [activeWorkspaceMode]: floatWorkspacePanel(prev[activeWorkspaceMode], panelId, bounds),
    }));
    bringFloatingToFront(panelId);
  };
  const workspaceResizeDrag = useRef<{
    left: WorkspacePanel;
    right: WorkspacePanel;
    startX: number;
    width: number;
    sizes: Record<WorkspacePanel, number>;
  } | null>(null);
  const timelineHeight = workspaceLayout.timeline;
  const setTimelineHeight = (value: number) =>
    setWorkspaceLayout((layout) => ({ ...layout, timeline: value, timelineCollapsed: false }));
  useEffect(() => { persistWorkspaceModeLayouts(modeLayouts); }, [modeLayouts]);
  const renderPaneControls = (panelId: WorkspacePanel) => {
    const index = workspaceLayout.order.indexOf(panelId);
    const maximized = workspaceLayout.maximized === panelId;
    const isFloating = Boolean(workspaceLayout.floating?.[panelId]);
    const hiddenSet = new Set(workspaceLayout.hidden ?? []);
    const floatingKeys = new Set(Object.keys(workspaceLayout.floating ?? {}));
    const dockedOpenCount = workspaceLayout.order.filter((item) => !hiddenSet.has(item) && !floatingKeys.has(item)).length;
    const canCollapse = dockedOpenCount > 1;
    if (isFloating) return null;
    return (
      <div className="pane-chrome-actions">
        {!workspaceLayout.maximized && (
          <>
            <button
              type="button"
              className="pane-chrome-btn"
              title={t("Move panel left")}
              aria-label={`Move ${activePanelTitles[panelId]} left`}
              disabled={index <= 0}
              onClick={() => setWorkspaceLayout((layout) => moveWorkspacePanel(layout, panelId, -1))}
            >
              <ArrowLeft size={12} />
            </button>
            <button
              type="button"
              className="pane-chrome-btn"
              title={t("Move panel right")}
              aria-label={`Move ${activePanelTitles[panelId]} right`}
              disabled={index < 0 || index >= workspaceLayout.order.length - 1}
              onClick={() => setWorkspaceLayout((layout) => moveWorkspacePanel(layout, panelId, 1))}
            >
              <ArrowRight size={12} />
            </button>
          </>
        )}
        <button
          type="button"
          className="pane-chrome-btn"
          title={t("Pop out floating panel")}
          aria-label={`Float ${activePanelTitles[panelId]}`}
          disabled={!canCollapse}
          onClick={() => floatPanelAt(panelId)}
        >
          <PictureInPicture2 size={12} />
        </button>
        <button
          type="button"
          className="pane-chrome-btn"
          title={t("Remove panel from workspace")}
          aria-label={`Remove ${activePanelTitles[panelId]}`}
          disabled={!canCollapse}
          onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelHidden(layout, panelId))}
        >
          <Minus size={12} />
        </button>
        <button
          type="button"
          className="pane-chrome-btn"
          title={maximized ? t("Restore panels") : t("Maximize panel")}
          aria-label={maximized ? `Restore ${activePanelTitles[panelId]}` : `Maximize ${activePanelTitles[panelId]}`}
          onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelMaximized(layout, panelId))}
        >
          {maximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
      </div>
    );
  };
  const paneDropProps = (panelId: WorkspacePanel) => ({
    "data-dock-slot": panelId,
  });
  const paneDragHandleProps = (panelId: ExpandablePanel) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || workspaceLayout.floating?.[panelId]) return;
      if (event.target instanceof Element && event.target.closest("button, input, select, a")) return;
      event.preventDefault();
      const startX = event.clientX;
      const startY = event.clientY;
      const title = panelId === "timeline" ? t("Timeline") : t(activePanelTitles[panelId]);
      let started = false;
      let activeSwap: WorkspacePanel | null = null;
      const defaultDims = panelId === "timeline"
        ? { w: 760, h: 270 }
        : panelId === "viewer"
          ? { w: 560, h: 390 }
          : { w: 400, h: 460 };

      const onMove = (e: PointerEvent) => {
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (!started && dist < 8) return;
        if (!started) {
          started = true;
          setDraggedPanel(panelId);
        }
        let nextSwap: WorkspacePanel | null = null;
        if (panelId !== "timeline") {
          const hits = document.elementsFromPoint(e.clientX, e.clientY);
          for (const node of hits) {
            const slotEl = node instanceof HTMLElement ? node.closest<HTMLElement>("[data-dock-slot]") : null;
            const slotId = slotEl?.dataset.dockSlot as WorkspacePanel | undefined;
            if (slotEl && slotId && slotId !== panelId) {
              const rect = slotEl.getBoundingClientRect();
              if (e.clientY - rect.top <= 76) {
                nextSwap = slotId;
                break;
              }
            }
          }
        }
        activeSwap = nextSwap;
        setDragTargetPanel(nextSwap);
        setPanelDragPill({
          label: nextSwap
            ? `Swap with ${t(activePanelTitles[nextSwap])}`
            : dist >= 28
              ? `Pop out ${title}`
              : `Drag out to pop out ${title}`,
          x: e.clientX,
          y: e.clientY,
          swapTarget: nextSwap,
        });
      };

      const onUp = (e: PointerEvent) => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setDraggedPanel(null);
        setDragTargetPanel(null);
        setPanelDragPill(null);
        if (!started) return;
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (activeSwap && panelId !== "timeline") {
          setWorkspaceLayout((layout) => swapWorkspacePanels(layout, panelId as WorkspacePanel, activeSwap!));
        } else if (dist >= 28) {
          const x = clamp(e.clientX - defaultDims.w / 2, 8, Math.max(8, window.innerWidth - defaultDims.w - 8));
          const y = clamp(e.clientY - 20, 48, Math.max(48, window.innerHeight - defaultDims.h - 28));
          floatPanelAt(panelId, { x, y, width: defaultDims.w, height: defaultDims.h });
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
  });
  const [fileMenu, setFileMenu] = useState(false);
  const [trackMenu, setTrackMenu] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const duration = useMemo(() => durationOf(project), [project]);
  const range = useMemo(() => editRange(project), [project]);
  const availableGaps = useMemo(() => timelineGaps(project), [project.clips]);
  const selectedGaps = gapSelection ? availableGaps : [];
  const meterLayers = useMemo(() => renderClips(project), [project]);
  const sourceAsset = project.assets.find(({ id }) => id === source?.asset);
  const showingSource = viewerMode === "source" && !!sourceAsset;
  const showingBothViewers = splitViewers && !!sourceAsset;
  useEffect(() => {
    if (playing || home || mode === "Photo" || showingSource) audioPreviewHub.pause();
  }, [playing, home, mode, showingSource]);
  const timelineCaptions = useMemo(() => captionClips(project), [project]);
  const exportSelection = useMemo(() => exportScope === "selected" ? selectedExport(project, selectedIds) : undefined,
    [exportScope, project, selectedIds]);
  const exportSource = exportSelection ?? project;
  const markedExportRange = exportScope === "marked" ? range : undefined;
  const exportSeconds = exportSelection ? durationOf(exportSelection)
    : markedExportRange ? markedExportRange.end - markedExportRange.start : duration;
  const qcMissing = useMemo(() => {
    if (dialog !== "delivery-qc") return [];
    const ids = new Set(renderClips(exportSource).filter(({ track, from, to }) =>
      !(track.hidden && track.muted) && (!markedExportRange || from < markedExportRange.end && to > markedExportRange.start))
      .map(({ clip }) => clip.assetId));
    return exportSource.assets.filter((asset) => ids.has(asset.id) && (missingMedia.has(asset.path) || asset.path.startsWith("offline-interchange:")));
  }, [dialog, exportSource, markedExportRange, missingMedia]);
  const exactSizeEstimate = estimatedExportBytes(exportSeconds, exportFormat, exportQuality, advancedBitrate, exportExtras.surround);
  const outputSizes = exportMode === "batch" ? variants.map((key) => ({
    width: exportVariants[key].width * exportScale, height: exportVariants[key].height * exportScale,
  })) : [resolveExportSize(exportSize, project, exportWidth, exportHeight)];
  const automaticEstimate = outputSizes.reduce((bytes, { width, height }) => {
    const rate = approximateVideoBitrate(exportFormat, exportQuality, width * height, Number(exportFps) || project.fps);
    return bytes + (estimatedExportBytes(exportSeconds, exportFormat, exportQuality, rate, exportExtras.surround) ?? 0);
  }, 0);
  const displayedEstimate = invalidBitrate || invalidSizeLimit || invalidExportSize ? undefined
    : exactSizeEstimate !== undefined ? exactSizeEstimate * outputSizes.length
    : maxSizeBytes !== undefined ? undefined : automaticEstimate || undefined;
  const measuredExport = loudness?.project === exportSource && loudness.range === markedExportRange ? loudness : undefined;
  const qcJob = qcProof && jobs.find(({ id }) => id === qcProof.id);
  const cacheJob = renderCache && jobs.find(({ id }) => id === renderCache.id);
  const activeCache = renderCache?.timeline === project ? renderCache : undefined;
  useEffect(() => {
    if (!activeCache || activeCache.url || activeCache.error || cacheJob?.state !== "done") return;
    const { id } = activeCache;
    void io.renderCacheFile(id).then((path) => {
      setRenderCache((item) => item?.id === id ? { ...item, url: io.mediaUrl(path) } : item);
    }, (error) => setRenderCache((item) => item?.id === id ? { ...item, error: errorMessage(error) } : item));
  }, [activeCache, cacheJob?.state]);
  useEffect(() => {
    if (qcJob?.state !== "done" || qcAnalyzed.current === qcJob.id) return;
    const id = qcJob.id;
    qcAnalyzed.current = id;
    void io.inspectQcProof(id).then(
      (report) => setQcProof((proof) => proof?.id === id ? { ...proof, report } : proof),
      (error) => setQcProof((proof) => proof?.id === id ? { ...proof, error: errorMessage(error) } : proof),
    );
  }, [qcJob]);
  const selectionRange = useMemo(() => {
    let start = Infinity, end = 0;
    for (const item of project.clips) {
      if (!selectedIds.has(item.id)) continue;
      start = Math.min(start, item.start);
      end = Math.max(end, endOf(item));
    }
    return start < end ? { start, end } : undefined;
  }, [project.clips, selectedIds]);
  const playbackRange = range ?? selectionRange;
  const loopStart = loopRange ? playbackRange?.start : undefined;
  const loopEnd = loopRange ? playbackRange?.end : undefined;
  const editingMarker = project.markers?.find(
    (marker) => marker.id === markerId,
  );
  const editingTrack = project.tracks.find(
    (track) => track.id === editTrackId,
  );
  const clip = project.clips.find((c) => c.id === selected);
  const selectedAsset = project.assets.find(
    (a) =>
      a.id === mediaSelected || (!mediaSelected && a.id === clip?.assetId),
  );
  const attributeSource = attributesClipboard.current;
  const attributeTargets = () => project.clips.filter((item) => selectedIds.has(item.id) && item.id !== attributeSource?.clip.id
    && project.tracks.some(({ id, kind, locked }) => item.trackId === id && !locked && kind === attributeSource?.kind));
  useEffect(() => {
    if (!io.desktop) return;
    if (!rootProject.assets.length) { setMissingMedia(new Set()); return; }
    let active = true;
    void io.missingMedia(rootProject.assets.map(({ path }) => path))
      .then((paths) => {
        if (!active) return;
        setMissingMedia(new Set(paths));
        if (!paths.length) setMediaFilter((value) => value === "missing" ? "all" : value);
      })
      .catch((error) => { if (active) setNotice(errorMessage(error)); });
    return () => { active = false; };
  }, [rootProject.assets]);
  const mask =
    clip?.masks?.find((item) => item.id === activeMaskId) ??
    clip?.masks?.at(-1);
  const isLocked =
    !!clip && !!project.tracks.find((t) => t.id === clip.trackId)?.locked;
  const pickingChroma = !!clip?.chromaKey && colorPickClip === clip.id && panel === "Cutout" &&
    !home && mode === "Edit" && !dialog && !playing && !isLocked &&
    time >= clip.start && time < endOf(clip);
  const reframeAsset = clip && project.assets.find(({ id, kind }) => id === clip.assetId && kind === "video");
  const canReframe = !!(reframeAsset?.width && reframeAsset.height && clip && !isLocked &&
    project.tracks.some(({ id, hidden, kind }) => id === clip.trackId && !hidden && kind === "video"));
  const pickingReframe = canReframe && reframePick?.clip === clip?.id && !home && !dialog && !playing &&
    !!clip && Math.abs(time - clip.start) < 0.01;
  useEffect(() => {
    if (reframePick && !pickingReframe) setReframePick(undefined);
  }, [pickingReframe, reframePick]);
  useEffect(() => {
    if (colorPickClip && !pickingChroma) setColorPickClip(null);
  }, [pickingChroma, colorPickClip]);
  const transitionClip = project.clips.find(
    (item) =>
      item.id === transitionSelected &&
      transitionAt(
        item,
        project.clips.find((source) => source.id === item.transition?.from),
      ),
  );
  const drag = useLibraryDrag(dropLibrary);
  const latestDrop = useRef<(paths: string[]) => void>(() => {});
  latestDrop.current = (paths) => {
    if (mode === "Photo" && !home) return;
    if (studioParent.current) {
      void importStudioPaths(paths);
      return;
    }
    const jobId = uid();
    activeImportJob.current = jobId;
    setImportProgress({ jobId, current: 0, total: 0, percent: 0, file: "" });
    void withBusy("Importing dropped media", async () => {
      try {
        const parentBinId =
          libraryFilter.bin &&
          libraryFilter.bin !== "unfiled" &&
          rootProject.bins?.some((bin) => bin.id === libraryFilter.bin)
            ? libraryFilter.bin
            : undefined;
        const imported = await io.localFolderTree(jobId, paths, parentBinId);
        addAssets(imported.assets, imported.bins);
      } finally {
        if (activeImportJob.current === jobId) {
          activeImportJob.current = null;
          setImportProgress(null);
        }
      }
    });
  };
  const activeWorkspace = useRef({ home, installingUpdate: false, photoMode: false, returnHome: () => {} });
  const photoCloseHandler = useRef<(() => void) | null>(null);
  const [photoLaunch, setPhotoLaunch] = useState<{ image?: { url: string; name: string }; draftId?: string } | null>(null);
  const activeJob = jobs.some((job) => job.state === "running");
  usePauseAmbientMotion(playing || Boolean(busy) || activeJob);
  const currentJob = jobs.find((job) => job.state === "running");
  const [cacheBytes, setCacheBytes] = useState<number>();
  useEffect(() => {
    if (home) return;
    let disposed = false, pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const [files, storage] = await Promise.all([
          io.desktop ? io.cacheSize() : Promise.resolve(0),
          navigator.storage?.estimate().catch(() => undefined),
        ]);
        if (!disposed) setCacheBytes((files ?? 0) + (storage?.usage ?? 0));
      } catch { if (!disposed) setCacheBytes(undefined); }
      finally { pending = false; }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 15_000);
    return () => { disposed = true; window.clearInterval(interval); };
  }, [home, activeJob, rootProject.assets.length]);

  useEffect(() => {
    if (!io.desktop || activeJob || busy || queuedRunning || queuePaused || !exportQueue.length) return;
    const available = exportQueue.filter((item) => !("run" in item && previewBudget > 0 && playing));
    const now = Date.now();
    const item = available.find((item) => !item.readyAt || item.readyAt <= now);
    if (!item) {
      const next = available.reduce((min, item) => Math.min(min, item.readyAt ?? now), Infinity);
      if (Number.isFinite(next)) {
        const timer = window.setTimeout(() => wakeQueue((value) => value + 1), Math.max(20, next - now));
        return () => window.clearTimeout(timer);
      }
      return;
    }
    setQueuedRunning(item.id);
    setExportQueue((items) => items.filter((entry) => entry.id !== item.id));
    if ("run" in item) {
      const finish = (state: "done" | "canceled" | "failed", detail?: string) => {
        if (state !== "done") item.cleanup?.(detail ?? "Task canceled.");
        setJobs((jobs) => [{ id: item.id, name: item.name, state, progress: state === "done" ? 1 : 0, detail },
          ...jobs.filter(({ id }) => id !== item.id)].slice(0, 15));
        setQueuedRunning(undefined);
      };
      if (item.epoch !== projectEpoch.current) finish("canceled", "Project closed before the task started.");
      else {
        if (item.local) setJobs((jobs) => [{ id: item.id, name: item.name, state: "running" as const, progress: 0, canCancel: false }, ...jobs].slice(0, 15));
        void Promise.resolve().then(item.run).then(() => { if (item.local) finish("done"); }, (error) => finish("failed", errorMessage(error)));
      }
      return;
    }
    void io.startExport(item.project, item.quality, item.range, item.format, item.bitrate, item.extras, item.id).then((job) => {
      if (!job) {
        setQueuedRunning(undefined);
        return;
      }
      if (job.titles.length) void prepareFrames(item.project, job);
    }).catch((error) => {
      void io.releaseExportDestination(item.id).catch(() => {});
      setJobs((items) => [{ id: item.id, name: item.name, state: "failed" as const, progress: 0, detail: errorMessage(error) }, ...items]);
      setQueuedRunning(undefined);
    });
  }, [activeJob, busy, queuedRunning, exportQueue, queuePaused, queueClock, previewBudget, playing]);
  useEffect(() => {
    if (!io.desktop || home || activeJob || busy || proxyBuilding || queuePaused || (previewBudget > 0 && playing)) return;
    const next = rootProject.assets.find((asset) => !asset.proxy && asset.kind !== "image" &&
      !missingMedia.has(asset.path) && !proxyRequests.current.has(asset.path) &&
      (compatibilitySources.has(asset.path) || !playing && (mayNeedPreviewCopy(asset) ||
        asset.kind === "video" && (asset.videoCodec === "gif" || autoProxy &&
          (Math.max(asset.width, asset.height) >= 1920 || (asset.fps ?? 0) >= 50 ||
            !!asset.alphaVideo && asset.videoCodec === "prores")))));
    if (!next) return;
    const timer = window.setTimeout(() => queueProxy(next, true), 500);
    return () => window.clearTimeout(timer);
  }, [autoProxy, home, activeJob, busy, playing, proxyBuilding, previewBudget, rootProject.assets, missingMedia, compatibilitySources, queuePaused]);

  function useCompatiblePreview(asset: Asset, path: string) {
    if (!io.desktop || asset.kind === "image" || path === asset.proxy) return;
    setCompatibilitySources((current) => current.has(asset.path) ? current : new Set([...current, asset.path]));
  }

  const pluginAsset = project.assets.find((asset) => asset.id === clip?.assetId);
  const canPin = !!clip && !isLocked && !!pluginAsset && pluginAsset.kind !== "audio" && !clip.layoutCell && !clip.compound;
  const canReduceRoom = io.desktop && !!pluginAsset?.audio && !!clip && !isLocked &&
    project.tracks.some(({ id, kind }) => id === clip.trackId && kind === "audio");
  const canScanVideo = !!(io.desktop && pluginAsset?.kind === "video" && !isLocked && clip &&
    clip.length * clip.rate >= 0.2 && clip.length * clip.rate <= 1800 && !missingMedia.has(pluginAsset.path));
  const canTranscribe = !!(io.desktop && pluginAsset?.audio && clip && !isLocked &&
    clip.length * clip.rate >= 0.05 && clip.length * clip.rate <= 1800);
  const renderPlugin = (slot: "library" | "inspector" | "toolbar") =>
    pluginPanel?.panel.slot === slot ? <PluginPanel key={`${pluginPanel.plugin.id}/${pluginPanel.panel.id}`}
      opened={pluginPanel} close={() => setPluginPanel(undefined)}
      canTranscribe={canTranscribe} busy={activeJob}
      run={(action, input) => runPlugin(pluginPanel, action, input)}
    /> : null;

  const commitRoot = useCallback((update: (current: Project) => Project, owner?: string) => {
    const event = { id: uid(), at: new Date().toISOString(), actor: editorName.trim() || "Local editor" };
    setHistory((old) => recordEdit(old, (root) => {
      const next = synchronizeSequenceInstances(update(root));
      if (next === root || (owner && sameProjectEdit(root, next))) return root;
      return appendProjectActivity(next, root.activity ?? [], { ...event, summary: describeProjectEdit(root, next) });
    }, owner));
  }, [editorName]);
  const commit = useCallback(
    (update: (current: Project) => Project) => {
      setBeforePreset(applyingPreset.current ? { address: timelineKey(activeAddress), project } : undefined);
      setShowBeforePreset(false);
      commitRoot((root) => changeTimeline(root, activeAddress, update));
    },
    [activeAddress, commitRoot, project],
  );
  useEffect(() => {
    const token = {};
    fontRead.current = token;
    void Promise.all((rootProject.fonts ?? []).map((font) => loadProjectFont(font).then(() => null, () => font.id)))
      .then((failures) => {
        if (fontRead.current === token) setFontFailures(new Set(failures.filter((id): id is string => typeof id === "string")));
      });
  }, [rootProject.fonts]);

  function addProjectFont(font: ProjectFont) {
    if (rootProject.fonts?.some(({ id }) => id === font.id)) return;
    if ((rootProject.fonts?.length ?? 0) >= 8) throw new Error("This project already has eight bundled fonts.");
    commitRoot((root) => ({ ...root, fonts: [...(root.fonts ?? []), font] }));
  }

  function removeProjectFont(id: string) {
    const used = (clips: Clip[]): boolean => clips.some((item) => customFont(item.textVisual?.font) === id ||
      !!item.compound && used(item.compound.clips));
    if (used(rootProject.clips) || rootProject.sequences?.some((sequence) => used(sequence.clips)) || customFont(rootProject.brandKit?.font) === id) {
      setNotice("This font is in use. Change the matching titles or brand style before removing it.");
      return;
    }
    setNotice("");
    commitRoot((root) => ({ ...root, fonts: root.fonts?.filter((font) => font.id !== id) }));
  }
  function traverseEdit(direction: "undo" | "redo") {
    setBeforePreset(undefined); setShowBeforePreset(false);
    const event = { id: uid(), at: new Date().toISOString(), actor: editorName.trim() || "Local editor" };
    setHistory((old) => {
      const next = (direction === "undo" ? undoEdit : redoEdit)(old);
      if (next === old) return old;
      const summary = `${direction === "undo" ? "Undid" : "Redid"} edit · ${describeProjectEdit(old.current, next.current)}`;
      return { ...next, current: appendProjectActivity(next.current, old.current.activity ?? [], { ...event, summary }) };
    });
  }
  const undo = () => traverseEdit("undo");
  const redo = () => traverseEdit("redo");
  function comparePresetEdit(apply: () => void) {
    const prior = applyingPreset.current;
    applyingPreset.current = true;
    try { apply(); } finally { applyingPreset.current = prior; }
  }
  function togglePresetPreview() {
    setPlaying(false);
    setHoveredPreset(undefined);
    setShowBeforePreset((value) => !value);
  }
  const compoundItems = useMemo(
    () => listCompounds(rootProject),
    [rootProject],
  );
  const openTimelines = workspaceTabs.filter((item) =>
    (!item.sequence || rootProject.sequences?.some((sequence) => sequence.id === item.sequence)) &&
    (!item.path.length || compoundAt(rootProject, item)),
  );
  const openTimelineKeys = new Set(openTimelines.map(timelineKey));
  const closedSequences = (rootProject.sequences ?? []).filter(
    ({ id }) => !openTimelineKeys.has(timelineKey({ sequence: id, path: [] })),
  );

  function closeTimeline(target: TimelineAddress) {
    const key = timelineKey(target);
    if (!target.sequence && !target.path.length) return;
    if (key === timelineKey(activeAddress)) {
      const index = openTimelines.findIndex((item) => timelineKey(item) === key);
      switchTimeline(target.path.length
        ? { ...target, path: target.path.slice(0, -1) }
        : openTimelines[index - 1] ?? mainTimeline);
    }
    setWorkspaceTabs((items) => items.filter((item) => timelineKey(item) !== key));
  }
  function switchTimeline(target: TimelineAddress) {
    sourceSessionsRef.current = {};
    setSource(undefined);
    setViewerMode("program");
    audioPreviewHub.pause();
    setDroppedFrames(0);
    measuredFrames.current = new WeakMap();
    setClipSelection(null);
    setPlaying(false);
    position.current = 0;
    setTime(0);
    setLoopRange(false);
    setExportScope("full");
    setBypassGrade(false);
    setAddress(target);
    setWorkspaceTabs((items) =>
      items.some((item) => timelineKey(item) === timelineKey(target))
        ? items
        : [...items, target],
    );
    setDialog(null);
  }
  function addTimeline() {
    const id = uid();
    const tracks = emptyProject().tracks;
    commitRoot((root) => ({
      ...root,
      sequences: [
        ...(root.sequences ?? []),
        {
          id,
          name: `Timeline ${(root.sequences?.length ?? 0) + 2}`,
          tracks,
          clips: [],
        },
      ],
    }));
    switchTimeline({ sequence: id, path: [] });
  }
  function openCompound(id: string) {
    const item = project.clips.find((clip) => clip.id === id);
    if (item?.multicam) {
      setClipSelection(id);
      seek(item.start);
      setDialog("multicam-monitor");
    } else if (item?.sequenceId && rootProject.sequences?.some((sequence) => sequence.id === item.sequenceId)) {
      switchTimeline({ sequence: item.sequenceId, path: [] });
    } else if (item?.compound) {
      switchTimeline({ ...activeAddress, path: [...activeAddress.path, id] });
    }
  }
  function insertLinkedSequence(id: string) {
    const source = rootProject.sequences?.find((sequence) => sequence.id === id);
    if (!source || !source.clips.length || !canLinkSequence(rootProject, id, activeAddress.sequence)) {
      setNotice("Choose a nonempty timeline that does not depend on this one.");
      return;
    }
    const at = roundTime(position.current, project.fps);
    const length = Math.max(1 / project.fps, durationOf(source));
    const { layer, tracks } = newLayer(project, "video", project.tracks.find((track) => track.kind === "video")?.id ?? "bottom");
    layer.name = source.name;
    const instance = { ...newClip(layer, at), label: source.name, length, sequenceId: source.id,
      compound: { tracks: source.tracks, clips: source.clips, markers: source.markers,
        rangeIn: source.rangeIn, rangeOut: source.rangeOut, duration: length } };
    commit((current) => ({ ...current, tracks, clips: [...current.clips, instance] }));
    setClipSelection(instance.id);
  }
  function timelineName(target: TimelineAddress) {
    return (
      compoundAt(rootProject, target)?.label ??
      rootProject.sequences?.find((item) => item.id === target.sequence)
        ?.name ??
      "Main timeline"
    );
  }
  function renameCompound(target: TimelineAddress, name: string) {
    const parent = { ...target, path: target.path.slice(0, -1) };
    const id = target.path.at(-1);
    const label = name.trim();
    if (label)
      commitRoot((root) =>
        changeTimeline(root, parent, (p) => ({
          ...p,
          clips: p.clips.map((item) =>
            item.id === id ? { ...item, label } : item,
          ),
        })),
      );
  }
  const setPosition = useCallback(
    (next: number) => {
      position.current = clamp(Number.isFinite(next) ? next : 0, 0, duration);
      setTime(position.current);
    },
    [duration],
  );
  function setInspectorPanel(next: Panel) {
    setPanel(next);
    setMaskDraft(null);
    setMaskPath(undefined);
    if (next === "Mask" || next === "Cutout") {
      setPlaying(false);

      if (clip && (time < clip.start || time >= endOf(clip)))
        seek(clip.start);
    }
  }
  function moveMask(change: Partial<Geometry> | null, finished: boolean) {
    if (finished && change && clip && mask && !isLocked) {
      const at = roundTime(time - clip.start, project.fps);
      patchSelected({
        masks: clip.masks?.map((item) =>
          item.id === mask.id ? editGeometry(item, at, change) : item,
        ),
      });
    }
    setMaskDraft(finished ? null : change);
  }
  function drawMask(start: boolean) {
    setMaskPath(start ? [] : undefined);
    if (!start) return;
    setMaskGuides(true);
    setPlaying(false);
    if (clip && (time < clip.start || time >= endOf(clip))) seek(clip.start);
  }
  function finishMask() {
    if (!mask || !clip || !maskPath || maskPath.length < 3) return;
    const pose = maskAt(mask, time - clip.start);
    const points = maskPath;
    const minX = Math.min(...points.map(([x]) => x));
    const maxX = Math.max(...points.map(([x]) => x));
    const minY = Math.min(...points.map(([, y]) => y));
    const maxY = Math.max(...points.map(([, y]) => y));
    if (Math.min(maxX - minX, maxY - minY) < 0.001) {
      setNotice("Place corners that enclose an area.");
      return;
    }
    const midX = (minX + maxX) / 2,
      midY = (minY + maxY) / 2;
    const w = clamp(((maxX - minX) * pose.width) / 2, 1, 200);
    const h = clamp(((maxY - minY) * pose.height) / 2, 1, 200);
    const size = Math.min(project.width, project.height);
    const dx = (midX * pose.width * size) / 200,
      dy = (midY * pose.height * size) / 200;
    const angle = (pose.rotation * Math.PI) / 180;
    const next = editGeometry(
      mask,
      roundTime(time - clip.start, project.fps),
      {
        x:
          pose.x +
          ((dx * Math.cos(angle) - dy * Math.sin(angle)) * 100) /
            project.width,
        y:
          pose.y +
          ((dx * Math.sin(angle) + dy * Math.cos(angle)) * 100) /
            project.height,
        width: w,
        height: h,
      },
    );
    patchSelected({
      masks: clip.masks?.map((item) =>
        item.id === mask.id
          ? {
              ...next,
              points: points.map(([x, y]) => [
                ((x - midX) * pose.width) / w,
                ((y - midY) * pose.height) / h,
              ]),
            }
          : item,
      ),
    });
    setMaskPath(undefined);
  }
  function editMaskPoint(
    index: number,
    point: MaskPoint | null,
    finished: boolean,
  ) {
    const points =
      point &&
      mask?.points?.map((value, at) => (at === index ? point : value));
    if (finished && points) {
      patchSelected({
        masks: clip?.masks?.map((item) =>
          item.id === mask?.id ? { ...item, points } : item,
        ),
      });
    }
    setMaskVertices(finished ? undefined : points || undefined);
  }
  const maskEdit =
    clip &&
    mask?.enabled &&
    panel === "Mask" &&
    maskGuides &&
    !isLocked &&
    !playing &&
    time >= clip.start &&
    time < endOf(clip)
      ? (() => {
          const edited = maskDraft
            ? editGeometry(
                mask,
                roundTime(time - clip.start, project.fps),
                maskDraft,
              )
            : mask;
          const displayed = maskVertices
            ? { ...edited, points: maskVertices }
            : edited;
          return {
            clip: {
              ...clip,
              masks: clip.masks?.map((item) =>
                item.id === displayed.id ? displayed : item,
              ),
            },
            mask: displayed,
            update: moveMask,
            draw: maskPath,
            addPoint: (point: MaskPoint) =>
              setMaskPath((path) => path && [...path, point]),
            editPoint: editMaskPoint,
          };
        })()
      : undefined;

  function setRangePoint(point: "rangeIn" | "rangeOut") {
    if (!duration) return;
    const at = clamp(roundTime(time, project.fps), 0, duration);
    commit((p) => {
      const next = { ...p, [point]: at };
      if (
        next.rangeIn != null &&
        next.rangeOut != null &&
        next.rangeIn >= next.rangeOut
      ) {
        if (point === "rangeIn") delete next.rangeOut;
        else delete next.rangeIn;
      }
      return next;
    });
  }
  function clearRange() {
    commit((p) => ({ ...p, rangeIn: undefined, rangeOut: undefined }));
    setLoopRange(false);
    setExportScope("full");
  }
  function addMarker() {
    if (!duration) return;
    const at = clamp(roundTime(time, project.fps), 0, duration);
    const existing = project.markers?.find(
      (marker) => Math.abs(marker.at - at) < 0.0001,
    );
    if (existing) {
      openMarker(existing);
      return;
    }
    const marker = {
      id: uid(),
      at,
      name: `Marker ${(project.markers?.length ?? 0) + 1}`,
      color: "#d8bc80",
    };
    commit((p) => ({
      ...p,
      markers: [...(p.markers ?? []), marker].sort((a, b) => a.at - b.at),
    }));
    openMarker(marker);
  }
  function openMarker(marker: Marker) {
    setPlaying(false);
    setMarkerId(marker.id);
    setDialog("marker");
  }
  function jumpMarker(direction: number) {
    const markers = project.markers ?? [];
    const target =
      direction < 0
        ? [...markers].reverse().find((marker) => marker.at < time - 0.0001)
        : markers.find((marker) => marker.at > time + 0.0001);
    if (target) seek(target.at);
  }

  function seek(next: number) {
    transitionPreviewEnd.current = null;
    setPlaying(false);
    setPosition(next);
  }
  function scrubPreview(next: number) {
    seek(next);
    if (!scrubEnabled || !project.assets.some((asset) => asset.audio)) return;
    resumePreviewAudio();
    setScrubbing(true);
    window.clearTimeout(scrubTimer.current);
    scrubTimer.current = window.setTimeout(() => setScrubbing(false), 110);
  }
  function setClipSelection(id: string | null, extend = false) {
    setHoveredLook(undefined);
    setHoveredPreset(undefined);
    setGapSelection(false);
    setTransitionSelected(null);
    setMaskDraft(null);
    setMaskPath(undefined);
    setMaskVertices(undefined);
    if (textDraft && textDraft.id !== id)
      commitText(textDraft.id, textDraft.value);
    setSelection((old) =>
      !id
        ? []
        : !extend
          ? [id]
          : old.includes(id)
            ? old.filter((item) => item !== id)
            : [...old, id],
    );

    if (id) {
      setMediaSelected(null);
      if (id !== selected) {
        const trackId = project.clips.find((clip) => clip.id === id)?.trackId;
        const lane = project.tracks.find((track) => track.id === trackId);
        setPanel(
          lane?.kind === "audio"
            ? "Audio"
            : lane?.kind === "effect"
              ? "Color"
              : panel === "Cutout" && lane?.kind === "video" ? "Cutout" : "Video",
        );
      }
    }
  }

  useEffect(() => {
    if (home || mode !== "Color") return;
    const isGradable = clip && project.tracks.some(
      (t) => t.id === clip.trackId && (t.kind === "video" || (t.kind === "effect" && !!clip.grades)),
    );
    if (isGradable) return;
    const visualTrackIds = new Set(project.tracks.filter((t) => t.kind === "video").map((t) => t.id));
    const now = position.current;
    const atPlayhead = project.clips.find(
      (c) => visualTrackIds.has(c.trackId) && c.start <= now && endOf(c) >= now,
    );
    const fallback = atPlayhead ?? project.clips.find((c) => visualTrackIds.has(c.trackId));
    if (fallback) setClipSelection(fallback.id);
  }, [mode, home]);

  function commitText(id: string, value: string) {
    setTextDraft((draft) => (draft?.id === id ? undefined : draft));
    commit((p) => {
      const item = p.clips.find((clip) => clip.id === id);
      if (
        !item ||
        item.text === value ||
        p.tracks.find((lane) => lane.id === item.trackId)?.locked
      )
        return p;
      return {
        ...p,
        clips: p.clips.map((clip) =>
          clip === item
            ? {
                ...clip,
                text: value,
                label: value.trim().split("\n")[0].slice(0, 45) || item.label,
                ...(clip.textVisual?.rich && { textVisual: { ...clip.textVisual, rich: { ...clip.textVisual.rich, spans: [] } } }),
              }
            : clip,
        ),
      };
    });
  }

  function showContext(id: string, x: number, y: number, keyboardOrigin?: HTMLElement) {
    if (!selectedIds.has(id)) setClipSelection(id);
    setContext({ x, y, id, keyboardOrigin });
  }

  function closeContext(restoreFocus = false) {
    const origin = context?.keyboardOrigin;
    setContext(undefined);
    if (restoreFocus && origin) {
      if (origin.isConnected) origin.focus();
      else document.querySelector<HTMLElement>(".timeline[data-editor-pane]")?.focus();
    }
  }

  useEffect(() => {
    if (context?.keyboardOrigin) clipMenu.current?.querySelector<HTMLElement>("button:enabled")?.focus();
  }, [context]);

  useEffect(() => {
    if (!context) return;
    function dismiss(event: PointerEvent) {
      if (
        !(event.target instanceof Element) ||
        !event.target.closest(".clip-menu")
      )
        setContext(undefined);
    }
    const close = () => setContext(undefined);
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, [context]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let lastDraw = performance.now();
    let clock = lastDraw;
    let origin = position.current;
    let lastPreviewEnd: number | null = null;
    const calculate = (now: number) => origin + ((now - clock) / 1000) * shuttleRate;
    const sample = (now: number) => {
      const at = calculate(now);
      const end = transitionPreviewEnd.current;
      if (end === null && loopStart !== undefined && loopEnd !== undefined &&
          (shuttleRate > 0 ? at >= loopEnd : at < loopStart)) {
        const length = loopEnd - loopStart;
        return loopStart + (((at - loopStart) % length) + length) % length;
      }
      return clamp(at, 0, end ?? duration);
    };
    samplePlayback.current = sample;
    function tick(now: number) {
      const previewEnd = transitionPreviewEnd.current;
      if (previewEnd !== null && previewEnd !== lastPreviewEnd) {
        clock = now;
        origin = position.current;
      }
      lastPreviewEnd = previewEnd;
      let next = calculate(now);
      if (previewEnd !== null && next >= previewEnd) {
        transitionPreviewEnd.current = null;
        setPosition(previewEnd);
        setPlaying(false);
        return;
      }
      if (
        previewEnd === null &&
        loopStart !== undefined &&
        loopEnd !== undefined &&
        (shuttleRate > 0 ? next >= loopEnd : next < loopStart)
      ) {
        const span = loopEnd - loopStart;
        next = loopStart + (((next - loopStart) % span) + span) % span;
        clock = now;
        origin = next;
      }
      const endReached = shuttleRate > 0 ? next >= duration : next <= 0;
      if (now - lastDraw >= 24 || endReached) {
        setPosition(next);
        lastDraw = now;
      }
      if (endReached) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (samplePlayback.current === sample) samplePlayback.current = undefined;
    };
  }, [playing, shuttleRate, duration, setPosition, setPlaying, loopStart, loopEnd]);

  useEffect(() => {
    if (!Number.isFinite(time) || time < 0 || time > duration) setPosition(Number.isFinite(time) ? time : 0);
  }, [duration, setPosition, time]);

  useEffect(() => {
    if (!io.desktop) return;
    let stopped = false;
    const cleanup = io.watchJobs((job) => {
      if (job.state !== "running") {
        batchProjects.current.delete(job.id);
        const indexing = speechIndex.current;
        if (indexing?.id === job.id) {
          speechIndex.current = undefined;
          setSpeechIndexId(undefined);
          if (indexing.epoch === projectEpoch.current) {
            if (indexing.results.size) commitRoot((root) => ({
              ...root, assets: root.assets.map((asset) => {
                const data = indexing.results.get(asset.id);
                return data && asset.path === indexing.paths.get(asset.id)
                  ? { ...asset, transcript: data.cues, transcriptWords: data.words, speechIndexed: true } : asset;
              }),
            }));
            setIndexNotice(job.detail ?? (job.state === "canceled" ? "Speech indexing canceled." :
              `Indexed ${indexing.results.size} ${indexing.results.size === 1 ? "source" : "sources"}.`));
          }
        }
        setQueuedRunning((running) => running === job.id ? undefined : running);
      }
      if (job.state === "canceled" || job.state === "failed") {
        cutoutRequests.current.delete(job.id);
        if (pluginJobs.current.delete(job.id) && job.state === "failed") {
          setNotice(job.detail ?? "Caption generation failed.");
        }
        transcriptJobs.current.delete(job.id);
        if (talkingHeadJobs.current.delete(job.id) && job.state === "failed") setNotice(job.detail ?? "Talking-head analysis failed.");
        if (speechJobs.current.delete(job.id)) setSpeech((draft) => draft?.id === job.id
          ? { ...draft, running: undefined, error: job.state === "failed" ? job.detail : "Analysis canceled." } : draft);
        setVisualDraft((draft) => draft?.id === job.id
          ? { ...draft, running: false, error: job.state === "failed" ? job.detail : "Analysis canceled." } : draft);
      }
      setJobs((items) => {
        const previous = items.find((item) => item.id === job.id);
        const captionOutcome = job.state === "done" ? captionJobOutcomes.current.get(job.id) : undefined;
        const merged = captionOutcome ? { ...job, ...captionOutcome, canCancel: false } : job;
        const startedAt = previous?.startedAt ?? Date.now();
        const eta = merged.state === "running" && merged.progress > 0.01
          ? Math.ceil((Date.now() - startedAt) * (1 - merged.progress) / (1000 * merged.progress)) : undefined;
        return [{ ...merged, startedAt, eta }, ...items.filter((item) => item.id !== job.id)].slice(0, 15);
      });
    });
    const frames = io.watchBatchFrames(({ batch, frames, width, height }) => {
      const snapshot = batchProjects.current.get(batch);
      if (!snapshot) return;
      void prepareFrames({ ...snapshot, width, height }, frames, batch);
    });
    const pauses = io.watchPauses(({ id, pauses }) => {
      const tighten = talkingHeadJobs.current.get(id);
      if (tighten) {
        talkingHeadJobs.current.delete(id);
        if (tighten.epoch !== projectEpoch.current) return;
        if (tighten.root !== latestProject.current) {
          setNotice("The project changed during the pause scan. Run Talking-head tightener again.");
          return;
        }
        try {
          const view = timelineView(tighten.root, tighten.address);
          const next = tightenTalkingHead(view, tighten.clip, pauses);
          if (next === view) { setNotice("No pauses met the Talking-head tightener settings."); return; }
          const entry = { id: uid(), action: "Tightened talking-head pauses with punch-ins", clip: tighten.clip.label };
          commitRoot((root) => root === tighten.root ? ({ ...changeTimeline(root, tighten.address, () => next),
            automationEdits: [...(root.automationEdits ?? []), entry] }) : root);
          setNotice("Pauses trimmed and punch-ins added. Use Undo to restore the previous edit.");
        } catch (error) { setNotice(errorMessage(error)); }
        return;
      }
      speechJobs.current.delete(id);
      setSpeech((draft) => draft?.id === id ? { ...draft, pauses, running: undefined } : draft);
    });
    const visuals = io.watchVisualScans(({ id, cuts, crop }) => {
      setVisualDraft((draft) => draft?.id === id ? { ...draft, running: false, result: { cuts, crop } } : draft);
    });
    const indexing = io.watchSpeechIndex((item) => {
      const batch = speechIndex.current;
      if (batch?.id === item.id && batch.epoch === projectEpoch.current) {
        const corrections = captionCorrections(batch.dictionary);
        batch.results.set(item.asset, { ...item,
          cues: item.cues.map((cue) => ({ ...cue, text: corrections.text(cue.text) })), words: corrections.words(item.words),
        });
      }
    });
    const captions = io.watchCaptions(({ id, captions: recognized }) => {
      const scan = transcriptJobs.current.get(id);
      const correct = captionCorrections(scan?.dictionary ?? "");
      const captions = recognized.map((cue) => ({ ...cue, text: correct.text(cue.text),
        words: cue.words && correct.words(cue.words) }));
      transcriptJobs.current.delete(id);
      if (scan?.epoch === projectEpoch.current) {
        commitRoot((root) => {
          const asset = root.assets.find((a) => a.id === scan.asset.id && a.path === scan.asset.path);
          if (!asset) return root;
          const transcript = mergeTranscript(asset.transcript ?? [], captions, scan.start, scan.length);
          const transcriptWords = addSourceWordTimes(asset.transcriptWords ?? [], captions.flatMap((cue) => cue.words ?? []),
            scan.start, scan.length);
          return { ...root, assets: root.assets.map((a) => a === asset ? { ...a, transcript, transcriptWords } : a) };
        });
      }
      if (speechJobs.current.delete(id))
        setSpeech((draft) => draft?.id === id ? { ...draft, captions, running: undefined } : draft);
      else applyPluginCaptions(id, captions);
    });
    const cutouts = io.watchCutouts((asset) => {
      const request = cutoutRequests.current.get(asset.id);
      cutoutRequests.current.delete(asset.id);
      if (!request || request.epoch !== projectEpoch.current) return;
      commitRoot((root) => changeTimeline(root, request.address, (p) => {
        const requested = p.clips.find((item) => item.id === request.clip && item.assetId === request.asset);
        const locked = p.tracks.find((item) => item.id === requested?.trackId)?.locked;
        const updated = requested && !locked ? { ...requested, assetId: asset.id } : undefined;
        const next = { ...p, assets: [...p.assets, asset],
          clips: updated ? p.clips.map((item) => item === requested ? updated : item) : p.clips };
        const original = p.assets.find((item) => item.id === request.asset);
        if (!request.replacement || !updated || !original) return next;
        try { return replaceCutoutBackdrop(next, updated, original, request.replacement); }
        catch { return next; }
      }));
      setNotice(request.replacement ? "Cutout processed. Check the timeline for the replacement lane."
        : `Background removed from ${asset.name.replace(/ · Cutout$/, "")}.`);
    });
    const drops = io.watchFileDrops((paths) => {
      if (!paths.length) return;
      latestDrop.current(paths);
    });
    const importProgressListener = io.onImportProgress((event) => {
      if (activeImportJob.current && event.id !== activeImportJob.current) return;
      setImportProgress({
        jobId: event.id,
        current: event.current,
        total: event.total,
        percent: event.percent,
        file: event.file,
      });
    });
    const importErrors = io.watchImportErrors((errors) => {
      if (errors.length) setNotice(errors[0]);
    });
    const close = io.watchCloseRequest((event) => {
      const workspace = activeWorkspace.current;
      if (workspace.installingUpdate) {
        event.preventDefault();
        return;
      }
      if (workspace.home) return;
      event.preventDefault();
      if (workspace.photoMode && photoCloseHandler.current) {
        photoCloseHandler.current();
        return;
      }
      workspace.returnHome();
    });
    for (const task of [cleanup, frames, pauses, visuals, captions, indexing, cutouts, drops, importProgressListener, importErrors, close])
      void task.catch((error) => setNotice(errorMessage(error)));
    void io.listDrafts()
      .then((items) => {
        if (!stopped) setDrafts(items);
      })
      .catch(() => {});
    io.recoverProject()
      .then((draft) => {
        if (
          draft &&
          (draft.project.clips.length ||
            draft.project.assets.length || draft.history ||
            draft.project.sequences?.some((item) => item.clips.length)) &&
          !stopped
        )
          setRecover(restoreHistory(draft.project, draft.history));
      })
      .catch((error) => {
        if (!stopped)
          setNotice(
            `Could not open the recovery draft. ${errorMessage(error)}`,
          );
      });
    return () => {
      stopped = true;
      for (const task of [cleanup, frames, pauses, visuals, captions, indexing, cutouts, drops, importProgressListener, importErrors, close])
        void task.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (
      home || (studioEditor && !io.desktop) ||
      suppressBackupHistory.current === history ||
      (!history.past.length &&
        !history.future.length &&
        !rootProject.assets.length &&
        !rootProject.clips.length &&
        !rootProject.sequences?.length)
    )
      return;
    suppressBackupHistory.current = null;
    const scheduledDraftId = activeDraftId.current;
    const scheduledEpoch = projectEpoch.current;
    if (deletedDraftIds.current.has(scheduledDraftId)) return;
    if (backupTimer.current !== undefined) {
      window.clearTimeout(backupTimer.current);
    }
    const timer = window.setTimeout(() => {
      if (backupTimer.current === timer) backupTimer.current = undefined;
      if (
        deletedDraftIds.current.has(scheduledDraftId) ||
        projectEpoch.current !== scheduledEpoch
      )
        return;
      void queueBackup(history, scheduledDraftId, scheduledEpoch).catch((error) =>
        setNotice(
          `Recovery draft could not be saved. ${errorMessage(error)}`,
        ),
      );
    }, backupDelay * 1000);
    backupTimer.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (backupTimer.current === timer) backupTimer.current = undefined;
    };
  }, [history, backupDelay, home, studioEditor]);

  useEffect(() => {
    function failed(event: PromiseRejectionEvent) {
      setNotice(
        `Cutlane could not complete the operation. ${errorMessage(event.reason)}`,
      );
    }
    window.addEventListener("unhandledrejection", failed);
    return () => window.removeEventListener("unhandledrejection", failed);
  }, []);

  async function refreshDrafts() {
    if (io.desktop) {
      try {
        setDrafts(await io.listDrafts());
      } catch {
        /* Keep loaded draft list if disk scan fails temporarily. */
      }
    } else {
      setDrafts(listBrowserDrafts());
    }
  }
  function queueBackup(
    value: HistoryState,
    slotId = activeDraftId.current,
    epoch = projectEpoch.current,
  ) {
    if (deletedDraftIds.current.has(slotId)) {
      return backupQueue.current.catch(() => {});
    }
    const result = backupQueue.current
      .catch(() => {})
      .then(async () => {
        if (deletedDraftIds.current.has(slotId) || projectEpoch.current !== epoch) return;
        if (io.desktop) {
          await io.saveDraft(slotId, value.current, saveHistory(value));
          if (deletedDraftIds.current.has(slotId)) return;
          setDrafts(await io.listDrafts());
        } else {
          setDrafts(saveBrowserDraftFromHistory(slotId, value));
        }
      });
    backupQueue.current = result;
    return result;
  }
  function remember(path: string, value: Project) {
    const at = Date.now();
    setRecent((items) =>
      storeRecent(
        [
          {
            path,
            name: value.name,
            at,
            cover: items.find((item) => item.path === path)?.cover,
            pinned: items.find((item) => item.path === path)?.pinned,
          },
          ...items.filter((item) => item.path !== path),
        ],
      ),
    );
    const source = homeCover(value);
    if (source)
      void projectCover(source).then((cover) => {
        if (cover)
          setRecent((items) =>
            storeRecent(
              items.map((item) =>
                item.path === path && item.at === at
                  ? { ...item, cover }
                  : item,
              ),
            ),
          );
      });
  }
  const dirty =
    rootProject !== saved &&
    !!(
      history.past.length || history.future.length || rootProject.assets.length ||
      rootProject.clips.length || rootProject.sequences?.length
    );
  const appUpdates = useAppUpdates(localOnly || changingLocalOnly);
  const installingUpdate = appUpdates.operation === "installing";
  activeWorkspace.current = { home, installingUpdate, photoMode: mode === "Photo", returnHome };
  const updateInstallBlocked = !!busy || activeJob || !!activeImportJob.current || !!queuedRunning;
  function installUpdate() {
    if (updateInstallBlocked) return;
    appUpdates.install(async () => {
      setPlaying(false);
      if (dirty) await queueBackup(history);
    });
  }
  function newProject() {
    if (studioParent.current) { setNotice("Leave Preset Studio before starting a new project."); return; }
    pendingNewPhotoTransfer.current = null;
    setFileMenu(false);
    setDialog("new-project");
  }

  const [tutorialStep, setTutorialStep] = useState<number>();
  function startTutorial() {
    confirmNew(tutorialProject());
    setTutorialStep(0);
  }
  function confirmNew(next: Project, photoTransfer?: File) {
    if (!dirty) {
      load(next, null, false, undefined, undefined, undefined, photoTransfer);
      return;
    }
    if (!io.desktop) {
      const snapshot = history;
      let warning = "";
      try {
        setDrafts(saveBrowserDraftFromHistory(activeDraftId.current, snapshot));
      } catch (error) {
        warning = errorMessage(error);
      }
      load(next, null, false, undefined, undefined, undefined, photoTransfer);
      setRecover(snapshot);
      if (warning) setNotice(warning);
      return;
    }
    void withBusy("Saving recovery draft", async () => {
      await queueBackup(history);
      const snapshot = history;
      load(next, null, false, undefined, undefined, undefined, photoTransfer);
      setRecover(snapshot);
    });
  }
  function captureStudioSession(): EditorSession {
    return { history, path: projectPath, saved, revision: projectRevision, draftId: activeDraftId.current,
      home, mode, address, tabs: workspaceTabs, selection, time: position.current, aiOpen: aiStudioOpen, recover };
  }

  function restoreStudioSession(session: EditorSession) {
    load(session.history.current, session.path, !!session.saved, undefined, session.revision, session.draftId, undefined, true);
    setRawHistory(session.history);
    setSaved(session.saved);
    setHome(session.home);
    setMode(session.mode);
    setAddress(session.address);
    setWorkspaceTabs(session.tabs);
    setSelection(session.selection);
    setAiStudioOpen(session.aiOpen);
    setRecover(session.recover);
    position.current = session.time;
    setTime(session.time);
  }

  function openPresetStudio() {
    if (studioParent.current) { openPresetStarters(); return; }
    if (busy || activeJob || queuedRunning || activeImportJob.current) {
      setNotice("Wait for the current operation before opening Preset Studio.");
      return;
    }
    studioParent.current = captureStudioSession();
    setStudioEditor(true);
    if (studioDraft.current) restoreStudioSession(studioDraft.current);
    else {
      const scratch = { ...emptyProject(), name: "Preset Studio", width: project.width, height: project.height, fps: project.fps };
      load(scratch, null, false, undefined, undefined, undefined, undefined, true);
      setAiStudioOpen(false);
    }
    setTab("Media");
    setPanel("Video");
    setQuery("");
    setContext(undefined);
    setNotice("Import up to two source files, then drag them to the timeline.");
  }

  function leavePresetEditor() {
    const original = studioParent.current;
    if (!original || busy || activeJob || queuedRunning || activeImportJob.current) {
      setNotice("Wait for the current operation before leaving Preset Studio.");
      return;
    }
    studioDraft.current = captureStudioSession();
    studioParent.current = undefined;
    setStudio(false);
    setStudioEditor(false);
    restoreStudioSession(original);
    setContext(undefined);
    setNotice("Preset Studio draft is kept for this session.");
  }

  function openPresetStarters(recipe?: StudioEffect) {
    setStarterRecipe(recipe);
    setPlaying(false);
    const lane = clip && project.tracks.find((t) => t.id === clip.trackId);
    const input = clip && project.assets.find((a) => a.id === clip.assetId);
    const target = !home && selectedIds.size === 1 && clip && input && input.kind !== "audio" && input.path && !missingMedia.has(input.path)
      && lane?.kind === "video" && !lane.locked && !lane.hidden && !clip.compound && !clip.layoutCell &&
      !clip.motionParent && !clip.transformExpressions && !clip.retimeCurve && !clip.motions?.length && !clip.effects.includes("track-matte");
    setStudioMotion(target ? { project, clip, epoch: projectEpoch.current, address: timelineKey(activeAddress) } : undefined);
    const cutPairsById = cutPairs(project);
    const chosen = selectedIds.size === 2
      ? project.clips.find((c) => selectedIds.has(c.id) && selectedIds.has(cutPairsById.get(c.id) ?? ""))
      : selectedIds.size === 1 ? clip : undefined;
    const preceding = chosen && project.clips.find((c) => c.id === cutPairsById.get(chosen.id));
    setStudioCut(chosen && preceding && !home ? { project, a: preceding, b: chosen, epoch: projectEpoch.current,
      address: timelineKey(activeAddress) } : undefined);
    setStudio(true);
  }

  function applyStudioMotion(recipe: StudioMotion) {
    const target = studioMotion;
    if (!target || target.epoch !== projectEpoch.current || target.address !== timelineKey(activeAddress) ||
        selectedIds.size !== 1 || selected !== target.clip.id || project.clips.find((c) => c.id === target.clip.id) !== target.clip) {
      throw new Error("The selected clip changed. Reopen Preset Studio with the correct clip selected.");
    }
    const keys = makeStudioMotionKeys(target.clip, recipe);
    commit((p) => {
      const current = p.clips.find((item) => item.id === target.clip.id);
      const lane = current && p.tracks.find((t) => t.id === current.trackId);
      if (current !== target.clip || !lane || lane.locked || lane.hidden) return p;
      return { ...p, clips: p.clips.map((item) => item === current ? { ...item, keys } : item) };
    });
    setStudio(false);
    setNotice("Applied editable motion keyframes. Clip timing and audio are unchanged.");
  }

  function applyPresetStudioCut(recipe: StudioTransition) {
    const target = studioCut;
    if (!target || projectEpoch.current !== target.epoch || timelineKey(activeAddress) !== target.address ||
        project.clips.find((c) => c.id === target.a.id) !== target.a || project.clips.find((c) => c.id === target.b.id) !== target.b) {
      throw new Error("The selected cut changed. Reopen Preset Studio with the correct cut selected.");
    }
    applyStudioTransition(project, target.a.id, target.b.id, recipe);
    commit((p) => p.clips.includes(target.a) && p.clips.includes(target.b)
      ? applyStudioTransition(p, target.a.id, target.b.id, recipe) : p);
    setStudio(false);
    setNotice("Applied transition without changing either cut point or the audio timing.");
  }

  function applyStudioEffect(asset: Asset) {
    if (studioParent.current && studioSourceMedia.length >= MAX_STUDIO_SOURCES) {
      throw new Error("Remove a source to add this rendered starter in Studio, or apply it from the main editor.");
    }
    const at = home ? 0 : position.current;
    const addedAt = Date.now();
    commit((p) => placeStudioClip(p, asset, at, addedAt));
    setMediaSelected(asset.id);
    setTab("Media");
    setMode("Edit");
    setNotice(`Added "${asset.name}" to Media and the timeline. Undo removes both.`);
    setHome(false);
    setStudio(false);
  }

  async function applyStudioTitle(fields: Partial<Clip>, image?: File) {
    if (image && studioParent.current && studioSourceMedia.length >= MAX_STUDIO_SOURCES) {
      throw new Error("Remove a source before importing a separate fill image.");
    }
    const at = roundTime(Math.max(0, home ? 0 : position.current), project.fps);
    const epoch = projectEpoch.current;
    let asset: Asset | undefined;
    if (fields.textVisual?.titleImage) {
      if (!image) throw new Error("Choose the image for this title first.");
      asset = await prepareGeneratedAsset(image);
      if (epoch !== projectEpoch.current) {
        if (asset.path.startsWith("blob:")) URL.revokeObjectURL(asset.path);
        throw new Error("The project changed while importing the title image.");
      }
      if (asset.kind !== "image") throw new Error("Title fills must be still images.");
      fields = { ...fields, textVisual: { ...fields.textVisual,
        titleImage: { ...fields.textVisual.titleImage, assetId: asset.id } } };
    }
    placeOverlay("text", at, fields, undefined, undefined, asset);
    setMode("Edit");
    setTab("Text");
    setHome(false);
    setStudio(false);
    setNotice("Added an editable animated title to the timeline.");
  }

  function launchTool(tool: HomeTool) {
    if (tool === "Presets") { openPresetStudio(); return; }
    runTransition(() => {
      setHome(false);
      setMode(tool === "Photo" || tool === "Color" ? tool : "Edit");
      setPanel(tool === "Color" ? "Color" : tool === "Cutout" ? "Cutout" : "Video");
      setTab(tool === "Motion" ? "Animations" : "Media");
      setQuery("");
    }, tool === "Photo" ? "photo" : "video", "forward");
  }
  function openImageInPhotoStudio(asset: Asset) {
    if (studioParent.current) { setNotice("Leave Preset Studio to open Photo Studio."); return; }
    const url = io.mediaUrl(asset.path) ?? asset.path;
    setPhotoLaunch({ image: { url, name: asset.name } });
    runTransition(() => {
      setHome(false);
      setMode("Photo");
    }, "photo", "forward");
  }

  function openPhotoDraftFromHome(id: string) {
    setPhotoLaunch({ draftId: id });
    runTransition(() => {
      setHome(false);
      setMode("Photo");
    }, "photo", "forward");
  }

  async function prepareGeneratedAsset(file: File, options?: { durationSeconds?: number }): Promise<Asset> {
    if (io.desktop) return io.saveGeneratedMedia(file);
    const [asset] = await probeBrowserFiles([file]);
    if (!asset) throw new Error("Could not read the generated media.");
    if (asset.kind === "audio") {
      if (!Number.isFinite(asset.duration) || asset.duration <= 0) {
        URL.revokeObjectURL(asset.path);
        throw new Error("The generated sound has no readable duration.");
      }
      return asset;
    }
    if (!asset.width || !asset.height) {
      URL.revokeObjectURL(asset.path);
      throw new Error("Could not read the generated media dimensions.");
    }
    if (asset.kind === "video" && (!Number.isFinite(asset.duration) || asset.duration <= 0)) {
      const duration = options?.durationSeconds;
      if (!duration || !Number.isFinite(duration) || duration > 60) {
        URL.revokeObjectURL(asset.path);
        throw new Error("The generated video has no readable duration.");
      }
      return { ...asset, duration };
    }
    return asset;
  }

  async function importPhotoIntoVideo(file: File, epoch: number, fromPhotoStudio: boolean) {
    try {
      const asset = await prepareGeneratedAsset(file);
      const stillInPhoto = () => activeWorkspace.current.photoMode && !activeWorkspace.current.home;
      const isCurrent = () => epoch === projectEpoch.current && (!fromPhotoStudio || stillInPhoto());
      if (!isCurrent()) {
        if (asset.path.startsWith("blob:")) URL.revokeObjectURL(asset.path);
        return;
      }
      const attach = () => {
        if (!isCurrent()) return;
        addAssets([asset]);
        setNotice(`Added "${file.name}" from Photo Studio to Video Editor.`);
        if (fromPhotoStudio) {
          setHome(false);
          setMode("Edit");
        }
      };
      if (fromPhotoStudio) runTransition(attach, "video", "forward");
      else attach();
    } catch (error) {
      if (epoch === projectEpoch.current) setNotice(errorMessage(error));
    }
  }

  function handleSendPhotoToVideo(dataUrl: string, name: string, target: "current" | "new" | string) {
    const epoch = projectEpoch.current;
    void (async () => {
      try {
        const response = await fetch(dataUrl);
        if (!response.ok) throw new Error("Could not read the Photo Studio image.");
        const blob = await response.blob();
        if (epoch !== projectEpoch.current || activeWorkspace.current.home || !activeWorkspace.current.photoMode) return;
        const file = new File([blob], name, { type: "image/png" });
        if (target === "new") {
          newProject();
          pendingNewPhotoTransfer.current = file;
        } else if (target === "current") {
          await importPhotoIntoVideo(file, epoch, true);
        } else {
          open(target, file);
        }
      } catch (error) {
        if (epoch === projectEpoch.current) setNotice(errorMessage(error));
      }
    })();
  }

  async function importAiGeneratedFile(
    file: File,
    commitGenerated: (update: (root: Project) => Project) => void = commitRoot,
    isCurrent: () => boolean = () => true,
    options?: GeneratedImportOptions,
  ): Promise<string> {
    const epoch = projectEpoch.current;
    const at = options?.atSeconds ?? position.current;
    const asset = await prepareGeneratedAsset(file, options);
    if (projectEpoch.current !== epoch || !isCurrent()) {
      if (asset.path.startsWith("blob:")) URL.revokeObjectURL(asset.path);
      throw new Error("The project changed before the generated media could be added.");
    }
    const organized = { ...asset, organization: { addedAt: Date.now(), ...asset.organization } };
    const clipId = uid();
    const place = (asset.kind === "video" || asset.kind === "audio") && options?.addToTimeline !== false;
    commitGenerated((root) => {
      if (!place) return { ...root, assets: [...root.assets, organized] };
      if (asset.kind === "audio") {
        return changeTimeline(root, activeAddress, (p) => {
          const start = roundTime(Math.max(0, at), p.fps);
          const editable = p.tracks.find((track) => track.kind === "audio" && !track.locked && !track.muted && !track.hidden && !p.clips.some(
            (clip) => clip.trackId === track.id && clip.start < start + asset.duration - 0.001 && endOf(clip) > start + 0.001,
          ));
          const lane = editable ?? createTrack("audio", p.tracks.filter((track) => track.kind === "audio").length + 1);
          const clip: Clip = { ...newClip(lane, start, organized), id: clipId, audioRole: "effects" };
          return { ...p, assets: [...p.assets, organized], tracks: editable ? p.tracks : [...p.tracks, lane], clips: [...p.clips, clip] };
        });
      }
      return changeTimeline(root, activeAddress, (p) => {
        const canvas = p.matchFirstClip ? matchCanvas(asset, p.fps) : undefined;
        const start = roundTime(Math.max(0, at), canvas?.fps ?? p.fps);
        const editable = p.tracks.find((track) => track.kind === "video" && !track.locked && !p.clips.some(
          (clip) => clip.trackId === track.id && clip.start < start + asset.duration - 0.001 && endOf(clip) > start + 0.001,
        ));
        const lane = editable ?? createTrack("video", p.tracks.filter((track) => track.kind === "video").length + 1);
        const tracks = editable ? p.tracks : [lane, ...p.tracks];
        const clip = { ...newClip(lane, start, organized), id: clipId };
        return { ...p, ...canvas, assets: [...p.assets, organized], tracks, clips: [...p.clips, clip] };
      });
    });
    setMediaSelected(asset.id);
    setTab("Media");
    const message = place
      ? `Imported "${file.name}" to Media Library and placed it on the timeline.`
      : `Imported "${file.name}" to Media Library.`;
    return options?.reportAssetId ? `${message} (asset ID: ${asset.id})` : message;
  }

  async function importDirectAiImage(makeFile: () => Promise<File>, signal: AbortSignal): Promise<string> {
    const epoch = projectEpoch.current;
    const scope = latestAiScope.current;
    const isCurrent = () => !signal.aborted && scope.key !== null && latestAiScope.current === scope && projectEpoch.current === epoch;
    if (!isCurrent() || aiAbortRef.current) throw new Error("Finish the current AI task before generating an image.");
    const file = await makeFile();
    if (!isCurrent()) throw new Error("The project or timeline changed. No image was added.");
    return importAiGeneratedFile(file, commitRoot, isCurrent, { addToTimeline: false });
  }

  function makeAiRuntime(owner?: string, signal?: AbortSignal) {
    const epoch = projectEpoch.current;
    const address = activeAddress;
    const scope = latestAiScope.current;
    const chosenId = selected ?? undefined;
    let expectedRoot = latestProject.current;
    const getPlayhead = () => position.current;
    const getProject = () => timelineView(latestProject.current, address);
    const isCurrent = () => !signal?.aborted && projectEpoch.current === epoch && scope.key !== null && latestAiScope.current === scope;
    const assertCurrent = () => {
      if (!isCurrent() || (owner && latestProject.current !== expectedRoot)) {
        throw new Error("The project or timeline changed. No further AI edits were applied.");
      }
    };
    const commitGenerated = (update: (root: Project) => Project) => {
      assertCurrent();
      // Flush only AI tool commits so the next tool reads the actual updated timeline.
      flushSync(() => commitRoot((root) => isCurrent() ? update(root) : root, owner));
      expectedRoot = latestProject.current;
    };
    const commitProject = (update: (view: Project) => Project) =>
      commitGenerated((root) => changeTimeline(root, address, update));
    const persistGenerated: (
      file: File, submit: typeof commitGenerated, isValid: typeof isCurrent, options?: GeneratedImportOptions,
    ) => Promise<string> = importAiGeneratedFile;
    return {
      getProject,
      getSelectedClipId: () => chosenId,
      getPlayhead,
      commitProject,
      isCurrent,
      assertCurrent,
      signal,
      splitAtPlayhead: (clipId?: string) => {
        if (!clipId) throw new Error("Choose a clip to split.");
        const at = getPlayhead();
        const snapshot = getProject();
        if (!splitAt(snapshot, roundTime(at, snapshot.fps), new Set([clipId])).right.length) {
          throw new Error("Move the playhead inside the unlocked target clip to split it.");
        }
        commitProject((view) => splitAt(view, roundTime(at, view.fps), new Set([clipId])).project);
      },
      duplicateSelected: (clipId?: string) => {
        const snapshot = getProject();
        const target = snapshot.clips.find(({ id }) => id === clipId);
        if (!target || !snapshot.tracks.some((track) => track.id === target.trackId && !track.locked)) {
          throw new Error("Choose an unlocked target clip to duplicate.");
        }
        commitProject((view) => {
          const tracks = view.tracks.filter((track) => track.id === target.trackId && !track.locked);
          const clips = view.clips.filter((clip) => clip.id === target.id && clip.trackId === tracks[0]?.id);
          if (!clips.length) return view;
          const bundle = { tracks, clips, assets: clipboardMedia(clips, view.assets) };
          const media = resolveClipboardMedia(view, bundle, uid);
          const placed = insertClips(view, { ...bundle, clips: media.clips }, roundTime(durationOf(bundle), view.fps), uid);
          return placed.added.length ? { ...view, tracks: placed.tracks, assets: media.assets, clips: [...view.clips, ...placed.added] } : view;
        });
      },
      importGeneratedFile: (file: File, options?: GeneratedImportOptions) =>
        persistGenerated(file, commitGenerated, isCurrent, options),
      getAiConfig: () => aiConfig,
      getActivePermissions: () => owner ? undefined : aiConfig.agents[aiConfig.activeAgent]?.permissions,
    };
  }

  async function runAiSingleTool(tool: string, args: Record<string, unknown>, reason?: string) {
    return executeAiTool(tool, args, makeAiRuntime());
  }

  function handleUndoAiTurn(turnId: string) {
    if (aiAbortRef.current || !canUndoEditGroup(history, turnId)) {
      setNotice("This reply is not the latest uninterrupted edit. Your other changes were kept.");
      return;
    }
    setBeforePreset(undefined);
    setShowBeforePreset(false);
    const event = { id: uid(), at: new Date().toISOString(), actor: editorName.trim() || "Local editor", summary: "Undid AI reply" };
    setHistory((current) => {
      const next = undoEditGroup(current, turnId);
      if (next === current) return current;
      return { ...next, current: appendProjectActivity(next.current, current.current.activity ?? [], event) };
    });
  }

  async function runAiPromptSession(promptText: string) {
    if (aiAbortRef.current || aiConfig.route === "cli") return;
    aiLastPromptRef.current = promptText;
    const ctrl = new AbortController();
    aiAbortRef.current = ctrl;
    const turnId = uid();
    const runtime = makeAiRuntime(turnId, ctrl.signal);
    const activeProv = aiConfig.providers[aiConfig.activeProvider];
    const providerLabel = hasConfiguredApiKey(activeProv)
      ? `${activeProv.name}${activeProv.model ? ` (${activeProv.model})` : ""}`
      : "Offline Planner";
    const priorTurns = aiTurns.filter((turn) => turn.reply && !turn.error && !turn.undone).slice(-16);
    const countQuestion = isTimelineClipCountQuestion(promptText);
    const canInspectPicture = hasConfiguredApiKey(activeProv) && requestsTimelineVision(promptText);
    let capturedFrames = 0;
    const generateVideo = requestsGeneratedVideo(promptText);
    const generateImage = imageGenerationRequested(promptText);
    let imageGenerationAttempted = false;
    const explicitAgentRegistration = (message: string) =>
      /\b(?:add|register|save|set up|connect|configure)\b[\s\S]{0,100}\b(?:cli|coding agent|agent profile|mcp)\b/i.test(message)
      && !/\b(?:do not|don’t|don't|never)\b/i.test(message);
    const canProposeAgent = explicitAgentRegistration(promptText)
      || Boolean(priorTurns.at(-1) && explicitAgentRegistration(priorTurns.at(-1)!.prompt)
        && /\b(?:command|executable|path)\b/i.test(priorTurns.at(-1)!.reply));
    let completedSteps = 0;

    setAiBusy(true);
    setAiLastError(null);
    setAiCurrentStep(countQuestion ? "Checking the timeline…" : "Planning edits…");
    setAiSummary("");
    setAiProviderLabel(providerLabel);
    setAiTurns((prev) => [...prev, {
      id: turnId, prompt: promptText, reply: "", source: countQuestion ? "Cutlane" : providerLabel,
      steps: [], undoCount: 0, createdAt: Date.now(),
    }].slice(-64));

    const stateJson = () => summarizeProjectForAi(runtime.getProject(), runtime.getSelectedClipId(), runtime.getPlayhead());
    try {
      const result = await runAiSession({
        signal: ctrl.signal,
        assertCurrent: runtime.assertCurrent,
        plan: async (outcomes) => {
          if (countQuestion) return outcomes.length
            ? { calls: [], source: "Cutlane", summary: describeTimelineClipCount(runtime.getProject().clips.length) }
            : { calls: [{ tool: "project.get_state", args: {} }], source: "Cutlane", summary: "Checking the timeline" };
          setAiCurrentStep(outcomes.length ? "Reviewing tool results…" : "Planning edits…");
          return planAiEdits(promptText, stateJson(), formatToolSchemasForPrompt(canInspectPicture), aiConfig, ctrl.signal, priorTurns, outcomes);
        },
        onRound: (source) => {
          setAiProviderLabel(source);
          setAiTurns((turns) => turns.map((turn) => turn.id === turnId ? { ...turn, source } : turn));
        },
        execute: async (call): Promise<AiToolOutcome> => {
          const stepId = uid();
          const startedAt = Date.now();
          const title = call.tool === AI_FRAME_TOOL ? "Preparing a timeline still for visual analysis…"
            : call.tool === "assets.generate_video_code" ? "Rendering your video…" : "Running editor tools…";
          setAiCurrentStep(title);
          setAiSummary(title);
          const record: AiToolExecutionLog = { id: stepId, tool: call.tool, args: call.args, status: "running", startedAt };
          setAiTurns((turns) => turns.map((turn) => turn.id === turnId ? { ...turn, steps: [...turn.steps, record] } : turn));
          let outcome: AiToolOutcome;
          try {
            if (call.tool === "assets.generate_image_ai") {
              if (!generateImage) throw new Error("Ask for a new image before using the image generation model.");
              if (imageGenerationAttempted) throw new Error("Only one image can be generated per chat request.");
              imageGenerationAttempted = true;
            }
            if (generateVideo && call.tool === "timeline.delete_clip") throw new Error("Original clips were kept while generating the video.");
            if (call.tool === "settings.offer_cli_profile" && !canProposeAgent) {
              throw new Error("Ask explicitly to add a CLI coding agent before suggesting a profile.");
            }
            if (call.tool === AI_FRAME_TOOL) {
              if (!canInspectPicture) throw new Error("Ask explicitly for a visual review of the timeline before sending a still to the selected AI provider.");
              if (capturedFrames >= AI_FRAME_LIMIT) throw new Error("Up to four frames can be inspected in one request.");
              const { captureAiTimelineFrame } = await import("./ai-timeline-frame");
              runtime.assertCurrent();
              const frame = await captureAiTimelineFrame(runtime.getProject(), call.args.at === undefined ? runtime.getPlayhead() : call.args.at, ctrl.signal);
              runtime.assertCurrent();
              capturedFrames++;
              outcome = { tool: call.tool, ok: true, output: `Prepared timeline preview still at ${frame.at.toFixed(3)}s for ${activeProv.name}.`, visionFrame: frame };
            } else {
              const output = call.tool === "settings.offer_cli_profile"
                ? offerAiCliProfile(call.args)
                : await executeAiTool(call.tool, call.args, runtime);
              const detail = call.tool === "project.get_state" ? stateJson()
                : ["timeline.list_keyframes", "timeline.list_geometry_keyframes"].includes(call.tool) ? output : undefined;
              outcome = { tool: call.tool, ok: true, output, detail };
              completedSteps++;
            }
          } catch (error) {
            outcome = { tool: call.tool, ok: false, output: errorMessage(error) };
          }
          setAiTurns((turns) => turns.map((turn) => turn.id === turnId ? {
            ...turn, steps: turn.steps.map((step) => step.id === stepId ? {
              ...step, output: outcome.output, status: outcome.ok ? "done" : "error", finishedAt: Date.now(),
            } : step),
          } : turn));
          return outcome;
        },
      });
      if (!ctrl.signal.aborted) {
        setAiTurns((turns) => turns.map((turn) => turn.id === turnId
          ? { ...turn, reply: result.reply, source: result.source } : turn));
      }
    } catch (error) {
      if (!ctrl.signal.aborted) {
        const msg = errorMessage(error);
        // Retry is only safe before a successful tool has possibly edited the timeline.
        if (!completedSteps && !imageGenerationAttempted) setAiLastError(msg);
        setAiTurns((turns) => turns.map((turn) => turn.id === turnId ? { ...turn, error: msg } : turn));
      }
    } finally {
      if (ctrl.signal.aborted) setAiTurns((turns) => turns.map((turn) => turn.id === turnId
        ? { ...turn, reply: completedSteps ? "Stopped. Completed edits are kept unless you undo this reply." : "Stopped." } : turn));
      if (aiAbortRef.current === ctrl) {
        aiAbortRef.current = null;
        setAiBusy(false);
        setAiCurrentStep("");
        setAiSummary("");
      }
    }
  }

  useEffect(() => {
    const win = window as Window & {
      __CUTLANE_AI__?: {
        listTools: () => typeof CUTLANE_AI_TOOLS;
        getState: () => string;
        exec: (tool: string, args?: Record<string, unknown>) => Promise<string>;
      };
    };
    win.__CUTLANE_AI__ = {
      listTools: () => CUTLANE_AI_TOOLS,
      getState: () => summarizeProjectForAi(project, selected ?? undefined, position.current),
      exec: (tool: string, args: Record<string, unknown> = {}) => runAiSingleTool(tool, args, "External CLI / Agent"),
    };
    return () => {
      delete win.__CUTLANE_AI__;
    };
  });

  function applyVideoMotionGraphic(preset: VideoMotionGraphicPreset) {
    placeOverlay("text", roundTime(position.current, project.fps), videoMotionGraphicClip(preset));
    setNotice(`Added motion graphic: ${preset.name}`);
  }

  function returnHome() {
    if (studioParent.current) { leavePresetEditor(); return; }
    transitionPreviewEnd.current = null;
    audioPreviewHub.pause();
    sourcePlaybackRef.current?.pause();
    setViewerMode("program");
    if (backupTimer.current !== undefined) {
      window.clearTimeout(backupTimer.current);
      backupTimer.current = undefined;
    }
    const leavingPhoto = mode === "Photo";
    runTransition(() => {
      setHome(true);
      setPlaying(false);
      setDialog(null);
      setFileMenu(false);
      setTrackMenu(false);
      setContext(undefined);
      if (leavingPhoto) setMode("Edit");
    }, "home", "back");
    if (dirty && mode !== "Photo" && suppressBackupHistory.current !== history) {
      const slotId = activeDraftId.current;
      const epoch = projectEpoch.current;
      setRecover(history);
      void queueBackup(history, slotId, epoch).catch((error) => setNotice(errorMessage(error)));
    } else {
      void refreshDrafts();
    }
  }
  async function withBusy(name: string, action: () => Promise<void>) {
    setNotice("");
    setBusy(name);
    try {
      await action();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  function load(
    p: Project,
    path: string | null,
    didSave: boolean,
    edits?: SavedHistory | null,
    revision?: string,
    draftSlotId?: string,
    photoTransfer?: File,
    switchStudio = false,
  ) {
    if (studioParent.current && !switchStudio) {
      setNotice("Leave Preset Studio before opening another project.");
      return;
    }
    if (backupTimer.current !== undefined) {
      window.clearTimeout(backupTimer.current);
      backupTimer.current = undefined;
    }
    suppressBackupHistory.current = null;
    activeDraftId.current = draftSlotId ?? uid();
    deletedDraftIds.current.delete(activeDraftId.current);
    p = synchronizeSequenceInstances(p);
    setBatchTimelines([]);
    setRenderCache(undefined);
    projectEpoch.current++;
    aiAbortRef.current?.abort();
    aiLastPromptRef.current = "";
    setCliProfileDraft(null);
    const historyKey = path ? `project:${path}` : `draft:${activeDraftId.current}`;
    setAiTurns(readAiChat(localStorage, historyKey).map((turn) => ({ ...turn, steps: [], undoCount: 0 })));
    setAiLastError(null);
    setBeforePreset(undefined);
    setShowBeforePreset(false);
    proxyRequests.current.clear();
    setCompatibilitySources(new Set());
    setCutoutForClip({});
    setSpeech(undefined);
    setVisualDraft(undefined);
    if (p.name !== "Learn Cutlane") setTutorialStep(undefined);
    setHistory(restoreHistory(p, edits));
    if (home) {
      runTransition(() => {
        setHome(false);
        setMode("Edit");
      }, "video", "forward");
    } else {
      setHome(false);
      setMode("Edit");
    }

    setDialog(null);
    if (path && didSave) remember(path, p);
    setAddress(mainTimeline);
    setWorkspaceTabs([mainTimeline, ...(p.sequences ?? []).map(({ id }) => ({ sequence: id, path: [] }))]);
    attributesClipboard.current = undefined;
    setProjectPath(path);
    setProjectRevision(revision);
    setMergeConflicts([]);
    setSaved(didSave ? p : undefined);
    setLoopRange(false);
    setExportScope("full");
    setMaskDraft(null);
    setPlaying(false);
    position.current = 0;
    setTime(0);
    setSelection([]);
    setTextDraft(undefined);
    setMaskPath(undefined);
    setTransitionSelected(null);
    setMediaSelected(null);
    audioPreviewHub.pause();
    sourcePlaybackRef.current?.pause();
    setSource(undefined);
    setViewerMode("program");
    setMediaFilter("all");
    setLibraryFilter(defaultLibraryFilter);
    setRecover(null);
    setFileMenu(false);
    setNotice("");
    if (photoTransfer) void importPhotoIntoVideo(photoTransfer, projectEpoch.current, false);
  }
  function loadRecovery() {
    if (!recover) return;
    load(recover.current, null, false);
    setHistory(recover);
  }
  async function findMissingAssetPaths(p: Project): Promise<string[]> {
    if (!p.assets.length) return [];
    const offlinePaths = p.assets
      .filter((asset) => !asset.path || asset.path.startsWith("offline-interchange:") || asset.path.startsWith("missing:"))
      .map((asset) => asset.path);
    if (!io.desktop) {
      const checked = await Promise.all(
        p.assets
          .filter((asset) => asset.path && !asset.path.startsWith("offline-interchange:") && !asset.path.startsWith("missing:") && !asset.path.startsWith("blob:") && !asset.path.startsWith("data:"))
          .map(async (asset) => {
            if (/^[A-Za-z]:[\\/]/.test(asset.path)) return asset.path;
            const mediaTarget = io.mediaUrl(asset.path);
            if (!mediaTarget) return asset.path;
            try {
              const res = await fetch(mediaTarget, { method: "HEAD", signal: AbortSignal.timeout(1200) });
              return res.ok ? null : asset.path;
            } catch {
              return asset.path;
            }
          }),
      );
      return [...new Set([...offlinePaths, ...checked.filter((item): item is string => Boolean(item))])];
    }
    const diskPaths = p.assets
      .filter((asset) => asset.path && !asset.path.startsWith("offline-interchange:") && !asset.path.startsWith("missing:"))
      .map((asset) => asset.path);
    const missing = diskPaths.length ? await io.missingMedia(diskPaths) : [];
    return [...new Set([...offlinePaths, ...missing])];
  }
  async function openWithMediaVerification(
    p: Project,
    path: string | null,
    didSave: boolean,
    edits?: SavedHistory | null,
    revision?: string,
    draftSlotId?: string,
    photoTransfer?: File,
  ) {
    const epoch = projectEpoch.current;
    const missingPaths = await findMissingAssetPaths(p);
    if (photoTransfer && (epoch !== projectEpoch.current || activeWorkspace.current.home || !activeWorkspace.current.photoMode)) return;
    if (missingPaths.length > 0) {
      const missingSet = new Set(missingPaths);
      const missingAssetIds = p.assets.filter((asset) => missingSet.has(asset.path)).map((asset) => asset.id);
      setPendingOpenProject({
        project: synchronizeSequenceInstances(p),
        path,
        didSave,
        history: edits ?? null,
        revision,
        draftSlotId,
        missingAssetIds,
        photoTransfer,
      });
      setDialog("missing-media-open");
      return;
    }
    load(p, path, didSave, edits, revision, draftSlotId, photoTransfer);
  }
  function openSavedDraft(id: string) {
    if (!io.desktop) {
      const restored = openBrowserDraft(id);
      if (!restored) return;
      void openWithMediaVerification(restored.current, null, false, saveHistory(restored), undefined, id);
      return;
    }
    void withBusy("Opening draft", async () => {
      if (dirty) await queueBackup(history);
      const doc = await io.openDraft(id);
      if (!doc) {
        setNotice("That draft is no longer available.");
        await refreshDrafts();
        return;
      }
      await openWithMediaVerification(doc.project, null, false, doc.history, undefined, id === "latest" ? undefined : id);
    });
  }
  async function renameSavedDraft(id: string, nextName: string) {
    const expectedEpoch = projectEpoch.current;
    const op = backupQueue.current
      .catch(() => {})
      .then(async () => {
        if (deletedDraftIds.current.has(id)) return;
        if (io.desktop) {
          await io.renameDraft(id, nextName);
          await refreshDrafts();
        } else {
          setDrafts(renameBrowserDraft(id, nextName));
        }
        if (activeDraftId.current === id && projectEpoch.current === expectedEpoch) {
          commitRoot((p) => ({ ...p, name: nextName }));
        }
      });
    backupQueue.current = op;
    try {
      await op;
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }
  async function deleteSavedDraft(id: string) {
    deletedDraftIds.current.add(id);
    if (id === "latest" || id === "legacy-recovery") {
      deletedDraftIds.current.add("latest");
      deletedDraftIds.current.add("legacy-recovery");
    }
    if (
      id === activeDraftId.current ||
      (id === "latest" && activeDraftId.current === "legacy-recovery")
    ) {
      if (backupTimer.current !== undefined) {
        window.clearTimeout(backupTimer.current);
        backupTimer.current = undefined;
      }
      suppressBackupHistory.current = history;
      activeDraftId.current = uid();
      setRecover(null);
    }
    const op = backupQueue.current
      .catch(() => {})
      .then(async () => {
        if (io.desktop) {
          await io.deleteDraft(id);
          await refreshDrafts();
          const recovered = await io.recoverProject();
          setRecover(recovered ? restoreHistory(recovered.project, recovered.history) : null);
        } else {
          setDrafts(deleteBrowserDraft(id));
          if (id === "latest") setRecover(null);
        }
      });
    backupQueue.current = op;
    try {
      await op;
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }
  async function renameRecentProject(path: string, nextName: string) {
    const expectedPath = projectPath;
    const expectedEpoch = projectEpoch.current;
    const expectedRevision = projectRevision;
    const wasCurrent = expectedPath === path;
    try {
      let nextRevision: string | undefined;
      if (io.desktop) {
        nextRevision = await io.renameSavedProject(
          path,
          nextName,
          wasCurrent ? expectedRevision : undefined,
        );
      }
      setRecent((items) =>
        storeRecent(items.map((item) => (item.path === path ? { ...item, name: nextName } : item))),
      );
      if (wasCurrent && projectEpoch.current === expectedEpoch) {
        if (nextRevision) setProjectRevision(nextRevision);
        setSaved((current) => (current ? { ...current, name: nextName } : current));
        commitRoot((p) => ({ ...p, name: nextName }));
      }
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }
  function deleteRecentProject(path: string) {
    setRecent((items) => storeRecent(items.filter((item) => item.path !== path)));
  }
  function open(path?: string, photoTransfer?: File) {
    if (studioParent.current) { setNotice("Leave Preset Studio before opening another project."); return; }
    if (!io.desktop) {
      setNotice(
        "Open this editor in the Cutlane desktop app to load a project.",
      );
      return;
    }
    const epoch = projectEpoch.current;
    void withBusy("Opening project", async () => {
      if (dirty) await queueBackup(history);
      const result = await io.openProject(path);
      if (result && (!photoTransfer || (epoch === projectEpoch.current && activeWorkspace.current.photoMode && !activeWorkspace.current.home))) {
        await openWithMediaVerification(result.project, result.path, true, result.history, result.revision, undefined, photoTransfer);
      }
    });
  }
  function save(as = false, copy = false) {
    if (!io.desktop) {
      setNotice("Use the Cutlane desktop app to save local projects.");
      return;
    }
    void withBusy("Saving project", async () => {
      const target = as || copy ? null : projectPath;
      const result = await io.saveProject(rootProject, target, saveHistory(history), target ? projectRevision : undefined)
        .catch((error) => {
          if (errorMessage(error) !== "Project changed on disk.") throw error;
          setMergeConflicts([]);
          setDialog("project-merge");
          return null;
        });
      if (result && copy) setNotice("Project copy saved.");
      else if (result) {
        setProjectPath(result.path);
        setProjectRevision(result.revision);
        setSaved(rootProject);
        remember(result.path, rootProject);
      }
    });
  }

  async function mergeAndSaveProject() {
    if (!saved || !projectPath || busy || !projectRevision) return;
    const local = latestProject.current;
    const target = projectPath;
    await withBusy("Checking saved project changes", async () => {
      const remote = await io.openProject(target);
      if (!remote || local !== latestProject.current) throw new Error("The local project changed during comparison. Check again.");
      const result = mergeProjectRevisions(saved, local, synchronizeSequenceInstances(remote.project));
      setMergeConflicts(result.conflicts);
      if (result.conflicts.length) return;
      const joined = appendProjectActivity(synchronizeSequenceInstances(result.project), result.project.activity ?? [], {
        id: uid(), at: new Date().toISOString(), actor: editorName.trim() || "Local editor", summary: "Merged changes from the saved project",
      });
      const nextHistory = recordEdit(history, () => joined);
      const output = await io.saveProject(joined, target, saveHistory(nextHistory), remote.revision);
      if (!output) return;
      setHistory((old) => old.current === local ? nextHistory : old);
      setProjectRevision(output.revision);
      setSaved(joined);
      remember(output.path, joined);
      setDialog(null);
      setNotice("Saved the merged project.");
    });
  }
  function addAssets(assets: Asset[], importedBins?: MediaBin[], defaultBinId?: string) {
    if (!assets.length && !importedBins?.length) return;
    if (studioParent.current && studioSourceMedia.length + studioSources(assets).length > MAX_STUDIO_SOURCES) {
      for (const asset of assets) if (asset.path.startsWith("blob:")) URL.revokeObjectURL(asset.path);
      setNotice("Preset Studio holds at most two source files. Remove a source before importing more.");
      return;
    }
    const addedAt = Date.now();
    const activeBinId =
      defaultBinId ??
      (libraryFilter.bin &&
      libraryFilter.bin !== "unfiled" &&
      rootProject.bins?.some((bin) => bin.id === libraryFilter.bin)
        ? libraryFilter.bin
        : undefined);
    const imported = assets.map((asset) => ({
      ...asset,
      organization: {
        addedAt,
        ...asset.organization,
        binId: asset.organization?.binId ?? activeBinId,
      },
    }));
    commitRoot((p) => ({
      ...p,
      bins: importedBins?.length ? mergeImportedBins(p.bins, importedBins) : p.bins,
      assets: [...p.assets, ...imported],
    }));
    if (imported.length) setMediaSelected(imported[0].id);
    setTab("Media");
  }

  function removeUnusedStudioAsset(id: string) {
    if (!studioParent.current || busy) return;
    const mentions = (value: unknown): boolean => value === id || (!!value && typeof value === "object"
      && Object.values(value).some(mentions));
    if (mentions(rootProject.clips) || mentions(rootProject.sequences) || rootProject.brandKit?.logo === id ||
        rootProject.assets.some((asset) => asset.originalAssetId === id || asset.reversedFrom?.assetId === id)) {
      setNotice("Remove the timeline clips or derived media using this file first.");
      return;
    }
    commitRoot((root) => ({ ...root, assets: root.assets.filter((asset) => asset.id !== id) }));
    setMediaSelected(null);
    setSource(undefined); setViewerMode("program");
    setNotice("Removed from Studio Media. Undo restores it; the original file was not deleted.");
  }

  function organizeAsset(id: string, delta: Partial<AssetOrganization>) {
    commitRoot((p) => ({ ...p, assets: p.assets.map((asset) => asset.id === id
      ? { ...asset, organization: { ...asset.organization, ...delta } }
      : asset) }));
  }

  function addBin(name: string, parentId?: string) {
    const result = addMediaBin(rootProject, name, parentId);
    if (!result.id) return false;
    commitRoot(() => result.project);
    setLibraryFilter((filter) => ({ ...filter, bin: result.id! }));
    return true;
  }

  function renameBin(id: string, name: string) {
    const next = renameMediaBin(rootProject, id, name);
    if (next === rootProject) return false;
    commitRoot(() => next);
    return true;
  }

  function removeBin(id: string) {
    const next = removeMediaBin(rootProject, id);
    commitRoot(() => next);
    if (!next.bins?.some((bin) => bin.id === libraryFilter.bin)) setLibraryFilter((filter) => ({ ...filter, bin: "" }));
  }

  async function importStudioPaths(paths?: string[]) {
    if (busy) return;
    const remaining = MAX_STUDIO_SOURCES - studioSourceMedia.length;
    if (remaining <= 0 || (paths && paths.length > remaining)) {
      setNotice("Choose no more than the available source slots.");
      return;
    }
    await withBusy("Importing Studio media", async () => {
      const epoch = projectEpoch.current;
      const assets = await io.importStudioPaths(remaining, paths);
      if (epoch === projectEpoch.current) addAssets(assets);
    });
  }

  function importMedia() {
    if (studioParent.current) {
      if (studioSourceMedia.length >= MAX_STUDIO_SOURCES) {
        setNotice("Remove a source before importing another file.");
        return;
      }
      if (io.desktop) { void importStudioPaths(); return; }
    }
    if (!io.desktop) {
      fileInput.current?.click();
      return;
    }
    const jobId = uid();
    activeImportJob.current = jobId;
    setImportProgress({ jobId, current: 0, total: 0, percent: 0, file: "" });
    void withBusy("Importing media", async () => {
      try {
        addAssets(await io.localMediaWithProgress(jobId));
      } finally {
        if (activeImportJob.current === jobId) {
          activeImportJob.current = null;
          setImportProgress(null);
        }
      }
    });
  }
  function importFolder() {
    if (studioParent.current) { setNotice("Preset Studio imports individual files, not folders."); return; }
    if (!io.desktop) {
      folderInput.current?.click();
      return;
    }
    const jobId = uid();
    activeImportJob.current = jobId;
    setImportProgress({ jobId, current: 0, total: 0, percent: 0, file: "" });
    void withBusy("Importing media folder", async () => {
      try {
        const parentBinId =
          libraryFilter.bin &&
          libraryFilter.bin !== "unfiled" &&
          rootProject.bins?.some((bin) => bin.id === libraryFilter.bin)
            ? libraryFilter.bin
            : undefined;
        const imported = await io.localFolderTree(jobId, undefined, parentBinId);
        addAssets(imported.assets, imported.bins);
      } finally {
        if (activeImportJob.current === jobId) {
          activeImportJob.current = null;
          setImportProgress(null);
        }
      }
    });
  }

  function collectProject() {
    void withBusy("Collecting project and media", async () => {
      const output = await io.collectProject(rootProject, saveHistory(history));
      if (output) setNotice(`Project copy saved to ${output}`);
    });
  }

  async function probeBrowserFiles(files: File[], binIds?: (string | undefined)[]) {
    const supported = files
      .map((file, index) => ({ file, binId: binIds?.[index] }))
      .filter(({ file }) => {
        if (file.type.startsWith("video/") || file.type.startsWith("image/") || file.type.startsWith("audio/")) return true;
        return /\.(mp4|mov|mkv|webm|avi|m4v|wav|mp3|m4a|flac|ogg|aac|jpg|jpeg|png|webp|bmp|gif|tif|tiff)$/i.test(
          file.name,
        );
      });
    if (!supported.length) return [];
    const jobId = uid();
    activeImportJob.current = jobId;
    const total = supported.length;
    let done = 0;
    setImportProgress({ jobId, current: 0, total, percent: 0, file: supported[0].file.name });
    const results: (Asset | undefined)[] = new Array(total);
    let cursor = 0;
    const probeOne = (file: File, binId?: string) =>
      new Promise<Asset | undefined>((resolve) => {
        const path = URL.createObjectURL(file);
        const lower = file.name.toLowerCase();
        const kind =
          file.type.startsWith("image") || /\.(jpg|jpeg|png|webp|bmp|gif|tif|tiff)$/.test(lower)
            ? "image"
            : file.type.startsWith("audio") || /\.(wav|mp3|m4a|flac|ogg|aac)$/.test(lower)
              ? "audio"
              : "video";
        const transfer = {
          id: uid(),
          name: file.name,
          bytes: file.size,
          path,
          kind,
          audio: kind !== "image",
          ...(binId ? { organization: { binId } } : {}),
        } as const;
        if (kind === "image") {
          const image = new Image();
          image.onload = () =>
            resolve({
              ...transfer,
              duration: 4,
              width: image.width,
              height: image.height,
              poster: path,
            });
          image.onerror = () => {
            URL.revokeObjectURL(path);
            resolve(undefined);
          };
          image.src = path;
        } else {
          const player = document.createElement(kind);
          player.preload = "metadata";
          player.onloadedmetadata = () =>
            resolve({
              ...transfer,
              duration: player.duration,
              width: player instanceof HTMLVideoElement ? player.videoWidth : 0,
              height: player instanceof HTMLVideoElement ? player.videoHeight : 0,
            });
          player.onerror = () => {
            URL.revokeObjectURL(path);
            resolve(undefined);
          };
          player.src = path;
        }
      });
    try {
      const workerCount = Math.min(4, total);
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (cursor < total) {
            const index = cursor;
            cursor += 1;
            const entry = supported[index];
            results[index] = await probeOne(entry.file, entry.binId);
            done += 1;
            if (activeImportJob.current === jobId) {
              setImportProgress({
                jobId,
                current: done,
                total,
                percent: Math.round((done / total) * 100),
                file: entry.file.name,
              });
            }
          }
        }),
      );
    } finally {
      if (activeImportJob.current === jobId) {
        activeImportJob.current = null;
        setImportProgress(null);
      }
    }
    return results.filter((asset): asset is Asset => asset !== undefined);
  }

  async function browserImport(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (studioParent.current && studioSourceMedia.length + files.length > MAX_STUDIO_SOURCES) {
      setNotice("Choose no more than the available source slots.");
      return;
    }
    const epoch = projectEpoch.current;
    const imported = await probeBrowserFiles(files);
    if (epoch === projectEpoch.current) addAssets(imported);
    else for (const asset of imported) URL.revokeObjectURL(asset.path);
  }

  async function importEditorEffectPreset(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy || home || mode === "Photo") return;
    const epoch = projectEpoch.current;
    await withBusy("Importing effect preset", async () => {
      if (file.size > portableMaxBytes) throw new Error("The preset file is too large.");
      const recipe = importPortableEffect(await file.text());
      if (epoch === projectEpoch.current) openPresetStarters(recipe);
    });
  }

  async function importStudioXml(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy || home || mode === "Photo") return;
    const epoch = projectEpoch.current;
    await withBusy("Importing Cutlane Assets XML", async () => {
      if (file.size > MAX_STUDIO_ASSET_XML_BYTES) throw new Error("This Cutlane Assets XML file is too large.");
      const items = decodeStudioAssetXml(await file.text());
      if (studioParent.current && items.length + studioSourceMedia.length > MAX_STUDIO_SOURCES) throw new Error("Not enough source slots. Remove media or import into an empty Studio.");
      const prepared: Asset[] = [];
      try {
        // Stage everything before changing the timeline or the Media panel.
        for (const item of items) prepared.push(await prepareGeneratedAsset(item));
      } catch (error) {
        for (const asset of prepared) {
          if (!io.desktop) URL.revokeObjectURL(asset.path);
        }
        throw error;
      }
      if (projectEpoch.current !== epoch) {
        for (const asset of prepared) if (!io.desktop) URL.revokeObjectURL(asset.path);
        return;
      }
      addAssets(prepared);
      setNotice(`Imported ${prepared.length} source file(s) into Media. Drag them onto the timeline to begin.`);
    });
  }

  async function exportStudioXml(assets: readonly Asset[]) {
    if (busy || !assets.length || assets.length > MAX_STUDIO_SOURCES || home || mode === "Photo") return;
    await withBusy("Exporting Cutlane Assets XML", async () => {
      const files: File[] = [];
      let remaining = MAX_STUDIO_ASSET_BYTES;
      for (const asset of assets) {
        if (asset.kind === "audio" || /^https?:\/\//i.test(asset.path)) {
          throw new Error("Cutlane Assets XML supports local images and videos only.");
        }
        const url = io.mediaUrl(asset.path);
        if (!url) throw new Error(`Media is offline: ${asset.name}`);
        if ((asset.bytes ?? 0) > remaining) throw new Error("These source files are too large to share as one XML.");
        const response = await fetch(url);
        if (!response.ok || !response.body) throw new Error(`Could not read ${asset.name}.`);
        const reader = response.body.getReader();
        const parts: ArrayBuffer[] = [];
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            remaining -= value.byteLength;
            if (remaining < 0) { await reader.cancel(); throw new Error("These source files are too large to share as one XML."); }
            parts.push(new Uint8Array(value).buffer);
          }
        } finally { reader.releaseLock(); }
        files.push(new File(parts, asset.name, { type: response.headers.get("content-type")?.split(";")[0] ?? "" }));
      }
      const xml = await encodeStudioAssetXml(files);
      if (io.desktop) {
        if (!(await io.saveStudioAssetsXml(xml))) return;
      } else {
        const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "Cutlane.cutlane-assets.xml";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice("Assets XML exported with the actual media. It does not contain timeline edits.");
    });
  }

  async function browserFolderImport(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    const parentBinId =
      libraryFilter.bin &&
      libraryFilter.bin !== "unfiled" &&
      rootProject.bins?.some((bin) => bin.id === libraryFilter.bin)
        ? libraryFilter.bin
        : undefined;
    const { bins: createdBins, binForIndex } = buildBrowserFolderTree(files, uid, parentBinId);
    const imported = await probeBrowserFiles(files, binForIndex);
    const usedBinIds = new Set(imported.map((item) => item.organization?.binId).filter(Boolean));
    const keepBins = createdBins.filter(
      (bin) =>
        usedBinIds.has(bin.id) ||
        imported.some((item) => item.organization?.binId && folderBreadcrumbs(createdBins, item.organization.binId).some((b) => b.id === bin.id)),
    );
    addAssets(imported, keepBins);
  }

  function newLayer(p: Project, kind: Track["kind"], before: string) {
    const layer = createTrack(
      kind,
      p.tracks.filter((track) => track.kind === kind).length + 1,
    );
    const index =
      before === "bottom"
        ? p.tracks.length
        : p.tracks.findIndex((track) => track.id === before);
    const tracks = [...p.tracks];
    tracks.splice(index < 0 ? tracks.length : index, 0, layer);
    return { layer, tracks };
  }

  function addAsset(
    id: string,
    track?: Track,
    start?: number,
    before?: string,
    magnet = false,
    sourceRange?: EditRange,
    artwork?: Asset,
    artworkScale = 35,
  ) {
    const asset = artwork ?? project.assets.find((item) => item.id === id);
    if (!asset) return;
    const kind = asset.kind === "audio" ? "audio" : "video";
    let lane =
      track ??
      project.tracks.find((item) => item.kind === kind && !item.locked);
    const canvas = !artwork && project.matchFirstClip && asset.kind !== "audio" ? matchCanvas(asset, project.fps) : undefined;
    const fps = canvas?.fps ?? project.fps;
    sourceRange ??= asset.initialRange;
    const sourceStart = sourceRange ? clamp(sourceRange.start, 0, asset.duration) : 0;
    const length = artwork ? asset.duration : sourceRange ? Math.min(sourceRange.end, asset.duration) - sourceStart
      : asset.kind === "image" ? stillLength : asset.duration || 4;
    if (!Number.isFinite(length) || length <= 0) return;
    let tracks = project.tracks;
    const tail = lane
      ? project.clips.reduce(
          (time, clip) =>
            clip.trackId === lane?.id ? Math.max(time, endOf(clip)) : time,
          0,
        )
      : 0;
    let at = start == null ? tail : roundTime(Math.max(0, start), fps);
    if (start != null && magnet && before === undefined && lane?.kind === kind) {
      let closest = 12 / pps;
      if (start < closest) {
        at = 0;
        closest = start;
      }
      for (const clip of project.clips) {
        if (clip.trackId !== lane.id) continue;
        for (const edge of [endOf(clip), clip.start - length]) {
          const distance = Math.abs(start - edge);
          if (edge >= 0 && distance < closest) {
            at = edge;
            closest = distance;
          }
        }
      }
    }
    const overlap =
      kind === "video" &&
      project.clips.some(
        (clip) =>
          clip.trackId === lane?.id &&
          clip.start < at + length - 0.001 &&
          endOf(clip) > at + 0.001,
      );
    if (before !== undefined || !lane || lane.kind !== kind || overlap) {
      const result = newLayer(project, kind, before ?? lane?.id ?? "bottom");
      lane = result.layer;
      tracks = result.tracks;
    } else if (lane.locked) {
      setNotice("This track is locked.");
      return;
    }
    const item = { ...newClip(lane, at, asset), source: sourceStart, length, ...(artwork ? { scale: artworkScale } : {}) };
    commit((p) => ({ ...p, ...canvas, assets: p.assets.some((item) => item.id === asset.id) ? p.assets : [...p.assets, asset],
      tracks, clips: [...p.clips, item] }));
    setClipSelection(item.id);
    setPlaying(false);
    position.current = at;
    setTime(at);
    setPanel(kind === "audio" ? "Audio" : panel === "Cutout" ? "Cutout" : "Video");
  }

  function showSource(asset: Asset, from?: Clip, seekAt?: number) {
    setMediaSelected(asset.id);
    const offset = from ? clamp(position.current - from.start, 0, Math.max(0, from.length - 1 / project.fps)) : 0;
    const existingSession = seekAt === undefined && from === undefined ? sourceSessionsRef.current[asset.id] : undefined;
    const jumpTime =
      seekAt !== undefined
        ? clamp(seekAt, 0, Math.max(0, asset.duration))
        : from
          ? from.source + offset * from.rate
          : existingSession
            ? undefined
            : asset.initialRange?.start;
    audioPreviewHub.pause();
    setPlaying(false);
    if (seekAt !== undefined || from !== undefined) {
      delete sourceSessionsRef.current[asset.id];
    }
    setSource({ asset: asset.id, clip: from?.id, jump: jumpTime === undefined ? undefined : { time: jumpTime } });
    setViewerMode("source");
  }

  function placeSource(asset: Asset, track: Track, mode: "insert" | "overwrite", sourceRange?: EditRange, patch?: Track, channel: "stereo" | "left" | "right" = "stereo") {
    if (track.locked) return;
    const canvas = project.matchFirstClip && asset.kind !== "audio" ? matchCanvas(asset, project.fps) : undefined;
    const fps = canvas?.fps ?? project.fps;
    sourceRange ??= asset.initialRange;
    const source = sourceRange?.start ?? 0;
    const at = roundTime(position.current, fps);
    const length = (sourceRange?.end ?? asset.duration) - source;
    if (length < 1 / fps - 0.00001) {
      setNotice("Select at least one timeline frame in the source.");
      return;
    }
    const incoming = { ...newClip(track, at, asset), source, length };
    const items = sourcePatchClips(incoming, asset, patch, channel);
    commit((p) => placeSourceOnTrack({ ...p, ...canvas }, items, mode === "overwrite"));
    seek(at);
    setClipSelection(incoming.id);
    setViewerMode("program");
  }

  function matchFrame() {
    const asset = project.assets.find(({ id }) => id === clip?.assetId);
    if (!clip || !asset) {
      setNotice("Select a clip with source media first.");
      return;
    }
    setPlaying(false);
    showSource(asset, clip);
  }

  function revealSourceFrame(id: string, at: number) {
    const item = project.clips.find((entry) => entry.id === id);
    if (!item) return;
    setClipSelection(id);
    const offset = clamp((at - item.source) / item.rate, 0, Math.max(0, item.length - 1 / project.fps));
    jumpToTimeline(roundTime(item.start + offset, project.fps));
  }

  function jumpToTimeline(at: number) {
    seek(at);
    scrollTimelineTo(at);
  }

  function scrollTimelineTo(at: number) {
    const scroller = document.querySelector(".timeline-scroll");
    if (!scroller) return;
    const x = Math.max(0, at * pps);
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + scroller.clientWidth - 160)
      scroller.scrollLeft = Math.max(0, x - (scroller.clientWidth - 168) / 2);
  }

  function applyMarkedEdit(extract: boolean) {
    if (!range) return;
    try {
      const next = editMarkedRange(project, range, extract);
      commit(() => next);
      setClipSelection(null);
      seek(range.start);
    } catch (error) { setNotice(errorMessage(error)); }
  }

  async function importCaptionFile(event: ChangeEvent<HTMLInputElement>, lowerThirds = false) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const epoch = projectEpoch.current;
    const anchor = roundTime(position.current, project.fps);
    try {
      if (file.size > subtitleImportLimit) throw new Error("Caption file exceeds 256 KB.");
      const data = await file.text();
      const captions = /\.csv$/i.test(file.name) ? readTitleCsv(data) : parseSubtitles(data);
      if (projectEpoch.current !== epoch) return;
      const next = addCaptionClips(project, captions, anchor);
      const imported = next.clips.slice(project.clips.length).map((item) => lowerThirds
        ? { ...item, caption: undefined, x: 0, y: 23, fontSize: 6, textBox: true }
        : item);
      if (!imported.length) throw new Error("No captions span a full frame at this frame rate.");
      const tracks = next.tracks.slice(0, next.tracks.length - project.tracks.length).map((track, index) =>
        lowerThirds ? { ...track, name: index ? `Lower thirds ${index + 1}` : "Lower thirds" } : track);
      commit((p) => ({ ...p, tracks: [...tracks, ...p.tracks], clips: [...p.clips, ...imported] }));
      setNotice(`Imported ${imported.length} ${lowerThirds ? "lower thirds" : "captions"}.`);
    } catch (error) { setNotice(errorMessage(error)); }
  }

  function saveCaptionFile(format: SubtitleFormat) {
    if (!timelineCaptions.length) return;
    void withBusy("Saving captions", async () => {
      const text = writeSubtitles(timelineCaptions, format);
      if (io.desktop) {
        const path = await io.saveSubtitles(project.name, format, text);
        if (path) setNotice("Caption file saved.");
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a");
        link.download = `${project.name}.${format}`;
        link.href = url;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
  }

  function copyChapters() {
    const chapters = chaptersFromMarkers(project.markers ?? []);
    if (!chapters) return;
    void navigator.clipboard.writeText(chapters).then(() => setNotice("Chapter list copied."),
      (error) => setNotice(errorMessage(error)));
  }

  function copyAttributes(item: Clip) {
    const track = project.tracks.find(({ id }) => id === item.trackId);
    if (!track) return;
    attributesClipboard.current = { clip: item, kind: track.kind };
    setNotice(`Copied attributes from ${item.label}.`);
  }

  function applyAttributes() {
    if (!attributeSource || !attributes.size) return;
    const targets = new Set(attributeTargets().map(({ id }) => id));
    if (!targets.size) return;
    commit((p) => ({ ...p, clips: p.clips.map((item) =>
      targets.has(item.id) ? pasteClipAttributes(item, attributeSource.clip, attributes) : item) }));
    setDialog(null);
    setNotice(`Attributes pasted onto ${targets.size} ${targets.size === 1 ? "clip" : "clips"}.`);
  }

  function linkSelectedTitles(p: Project, style: SharedTextStyle) {
    const locked = new Set(p.tracks.filter(({ locked }) => locked).map(({ id }) => id));
    const clips = p.clips.map((item) => selectedIds.has(item.id) && item.text !== undefined && !locked.has(item.trackId)
      ? linkTitleStyle(item, style) : item);
    return clips.some((item, index) => item !== p.clips[index]) ? { ...p, clips } : p;
  }

  function selectMatching(matches: (item: Clip) => boolean) {
    const ids = project.clips.filter(matches).map(({ id }) => id);
    setClipSelection(ids.at(-1) ?? null);
    setSelection(ids);
    if (!ids.length) setNotice("No matching clips in this timeline.");
  }

  function styleKind(item: Clip, timeline = project): StyleKind | undefined {
    const track = timeline.tracks.find((entry) => entry.id === item.trackId);
    return !track || track.locked || item.compound || track.kind === "audio" ? undefined : track.kind;
  }

  function applyStylePreset(preset: ClipPreset, overrides?: Partial<Record<Macro, number>>) {
    comparePresetEdit(() => commit((timeline) => ({ ...timeline, clips: timeline.clips.map((item) =>
      selectedIds.has(item.id) && styleKind(item, timeline) === preset.kind ? applyClipPreset(item, preset, overrides) : item) })));
    setDialog(null);
  }

  function openTrackProperties(id: string) {
    setEditTrackId(id);
    setDialog("track");
  }

  function openCompletedExport(id: string) {
    void withBusy("Preparing export playback", async () => {
      const media = await io.previewExportOutput(id);
      setExportPlayback(media);
      setPlaybackHdr(["pq", "hlg"].includes(media.inputColor?.signal ?? "") && window.matchMedia("(video-dynamic-range: high)").matches);
      setDialog("export-playback");
    });
  }

  function reviewCompletedExport(id: string) {
    setReviewExport(id);
    setDialog("review-share");
  }

  function publishCompletedExport(id: string) {
    setSocialExport(id);
    setDialog("social-publish");
  }

  function searchEntries(commands: boolean): SearchEntry[] {
    const entries: SearchEntry[] = [];
    const add = (id: string, label: string, category: string, run: () => void, detail?: string, keywords?: string, timeline?: string) => {
      entries.push({ id, label, category, detail, keywords, timeline, run: () => { setDialog(null); run(); } });
    };
    const listedShortcuts = new Set<keyof KeyMap>();
    const action = (id: string, label: string, run: () => void, shortcut?: keyof KeyMap, keywords?: string) => {
      if (shortcut) listedShortcuts.add(shortcut);
      add(id, t(label), "Command", run, shortcut && shortcuts[shortcut], `${label} ${keywords ?? ""}`);
    };
    const effectName = (id: string) => effectStyle(id)?.name
      ?? effects.find((item) => item.id === id)?.name ?? looks.find((item) => item.id === id)?.name ?? id;
    if (commands) {
      action("new", "New project", newProject, "newProject");
      for (const sequence of rootProject.sequences ?? []) {
        if (sequence.clips.length && canLinkSequence(rootProject, sequence.id, activeAddress.sequence))
          action(`link-sequence/${sequence.id}`, `Insert linked timeline · ${sequence.name}`,
            () => insertLinkedSequence(sequence.id), undefined, "nested sequence compound instance");
      }
      action("open", "Open project", open, "open");
      action("save", "Save project", () => save(), "save");
      action("save-as", "Save project as", () => save(true), "saveAs");
      if (io.desktop) {
        action("save-copy", "Save a project copy", () => save(true, true));
        action("collect", "Collect project with media", collectProject);
        action("folder", "Import media folder", importFolder);
        if (missingMedia.size) action("relink-folder", "Relink missing media from folder", relinkMediaFolder);
      }
      action("import", "Import media", importMedia, "importMedia");
      action("jobs", "Open background jobs", () => setDialog("jobs"), undefined, "queue proxy analysis transcribe export");
      for (const track of project.tracks) {
        action(`track-properties/${track.id}`, `Edit track · ${track.name}`, () => openTrackProperties(track.id),
          undefined, `${track.kind} track properties name lock solo role mixer`);
        if (!track.locked) action(`delete-track/${track.id}`, `Delete track · ${track.name}`, () => {
          setEditTrackId(track.id);
          setDialog("delete-track");
        }, undefined, "remove timeline lane and clips");
      }
      for (const marker of project.markers ?? []) {
        action(`edit-marker/${marker.id}`, `Edit marker · ${marker.name}`, () => openMarker(marker),
          undefined, "rename change color timecode comment");
      }
      for (const job of jobs.filter((job) => job.deliverable)) {
        action(`export-folder/${job.id}`, `Open export folder · ${job.name}`,
          () => void io.openExportOutput(job.id, true).catch((error) => setNotice(errorMessage(error))),
          undefined, "show rendered output location");
        if (job.deliverable !== "file") continue;
        action(`export-file/${job.id}`, `Open export file · ${job.name}`,
          () => void io.openExportOutput(job.id, false).catch((error) => setNotice(errorMessage(error))),
          undefined, "open finished output");

        action(`preview-export/${job.id}`, `Preview export · ${job.name}`, () => openCompletedExport(job.id),
          undefined, "finished export play file");
        action(`review-export/${job.id}`, `Share a review · ${job.name}`, () => reviewCompletedExport(job.id),
          undefined, "client low resolution review link editor viewer");
        if (io.desktop && /\.mp4$/i.test(job.name)) action(`publish-export/${job.id}`, `Publish video · ${job.name}`,
          () => publishCompletedExport(job.id), undefined, "direct publish schedule video");
      }

      action("plugins", "Manage plugins", () => setDialog("plugins"), undefined, "extensions install enable remove");
      for (const { label } of tabs) action(`library/${label}`, `Open ${label.toLowerCase()} library`, () => {
        setMode("Edit"); setQuery(""); setTab(label);
      });
      if (clip) for (const panel of ["Video", "Color", "Motion", "Audio", "Speed", "Mask", "Cutout"] as const)
        action(`inspector/${panel}`, `Open ${panel.toLowerCase()} properties`, () => setInspectorPanel(panel));
      action("compound-browser", "Browse compound clips", () => setDialog("compound"), undefined, "nested edit");
      if (clip && pluginAsset && !isLocked) action("original-filter", "Restore original filter", () =>
        choosePreset("filter", "none", () => addEffect("none", true)), undefined, "remove filter look color");
      action("canvas", "Change canvas aspect ratio", () => setDialog("canvas"), undefined, "resolution portrait landscape square");
      action("overlay-library", "Browse stickers, emoji and GIFs", () => { setMode("Edit"); setQuery(""); setTab("Stickers"); });
      action("svg-artwork", "Import SVG artwork", () => { setNotice(""); setDialog("svg-artwork"); }, undefined, "vector logos artwork");
      action("lottie-artwork", "Import Lottie animation", () => { setNotice(""); setDialog("lottie-artwork"); }, undefined, "transparent graphics animation JSON overlay");
      if (io.desktop) action("ograf-artwork", "Import OGraf graphic", () => { setNotice(""); setDialog("ograf-artwork"); },
        undefined, "EBU HTML graphics animated transparent overlay");
      action("index", "Open timeline index", () => setDialog("timeline-index"), "timelineIndex");
      action("captions", "Import or export caption files", () => { setNotice(""); setDialog("captions"); }, undefined, "srt webvtt subtitles");
      action("timecode", "Go to timecode", () => setDialog("timecode"), "goToTimecode");
      if (io.desktop) action("verified-import", "Import verified copies from a card or drive", () =>
        void withBusy("Copying and verifying media", async () => {
          const files = await io.copyVerifiedMedia();
          addAssets(files);
          if (files.length) setNotice(`${files.length} verified media ${files.length === 1 ? "copy" : "copies"} imported.`);
        }), undefined, "checksum duplicate card phone");
      action("fit", "Fit timeline", fitTimeline, "fit");
      if (canEditRetime(project, clip)) action("retime-curve", "Open Bézier retime curve", () => setDialog("retime-curve"), undefined,
        "speed ramp optical flow frame blend slow motion variable rate");
      action("shared-title-styles", "Manage shared text styles", () => setDialog("shared-title-styles"),
        undefined, "title caption font style link");
      if (duration) {
        for (const size of refitFormats) action(`refit/${size.label}`, `Smart refit project to ${size.label}`,
          () => {
            const ownCanvas = rootProject.sequences?.find(({ id }) => id === activeAddress.sequence)?.canvas;
            if (ownCanvas) commit((timeline) => refitLayout(timeline, size.width, size.height));
            else commitRoot((root) => refitLayout(root, size.width, size.height));
          }, undefined, "canvas template aspect rearrange");
        for (const aspect of ["2.39", "1.85"] as const) action(`letterbox/${aspect}`, `Add animated ${aspect}:1 cinematic bars`, () => {
          const at = clamp(roundTime(position.current, project.fps), 0, Math.max(0, duration - 1 / project.fps));
          placeOverlay("effect", at, { label: `${aspect}:1 cinematic bars`, effects: [],
            length: Math.min(4, duration - at), letterbox: { aspect, fade: .35 } });
        }, undefined, "letterbox widescreen frame");
      }
      action("title-workflows", "Open title and caption tools", () => setDialog("title-workflows"), undefined, "subscribe follow like link bio keywords CSV lower thirds");
      if (io.desktop && duration) action("thumbnail-maker", "Make thumbnails from the playhead", () => {
        setPlaying(false);
        setDialog("thumbnail-maker");
      }, undefined, "YouTube thumbnail still options png stickers");
      for (const [type, name] of Object.entries(brandTitleNames)) {
        action(`brand-title/${type}`, `Add ${name.toLowerCase()}`, () => addBrandedTitle(type as BrandTitle),
          undefined, "brand kit font logo template");
      }
      for (const shape of Object.keys(vectorPresets) as VectorPreset[]) {
        action(`shape/${shape}`, `Add ${shape.toLowerCase()}`, () => addVector(shape), undefined, "shape callout annotation frame");
      }
      for (const mode of backgroundModes) action(`background/${mode}`, `Add ${mode.toLowerCase()} background`, () => addAnimatedBackground(mode), undefined, "loop procedural");
      action("blank-title", "Add plain title", () => placeOverlay("text", position.current, { label: "Title", text: "Title" }));
      if (io.desktop && duration) action("draft-export", "Export a quick draft", () => void exportDraft());
      action("subtitle-qa", "Check subtitles", () => setDialog("caption-check"), undefined, "subtitle QA overlap caption missing");
      if (timelineCaptions.length) action("subtitle-editor", "Open subtitle track editor", () => setDialog("subtitle-editor"),
        undefined, "caption subtitles search replace nudge");
      if (timelineCaptions.length) action("caption-format", "Format captions", () => setDialog("caption-format"), undefined, "wrap caption lines reading speed");
      if (priorPreset) action("compare-preset", previewingBeforePreset ? "Show applied preset" : "Show before preset", togglePresetPreview);
      action("clip-presets", "My clip presets", () => setDialog("clip-presets"), undefined, "save animation effect stack recipe import export");
      action("grade-gallery", "Open grade gallery", openGradeGallery, undefined, "still reference shot match compare wipe");
      if (clip && !isLocked && !clip.compound && pluginAsset && pluginAsset.kind !== "audio") {
        action("auto-color-clip", "Auto Color selected clip", () => gradeAutomatically(clip.id), undefined, "exposure contrast white balance");
      }
      if (project.clips.some((item) => item.assetId)) {
        action("auto-color-sequence", "Auto Color this timeline", () => gradeAutomatically(), undefined, "batch exposure contrast white balance");
      }
      if (duration) action("timeline-grade", "Add full-timeline grade", addTimelineGrade, undefined, "color adjustment layer");
      action("audio-mixer", "Open audio mixer", () => setDialog("audio-mixer"), undefined, "sound volume pan fader dialogue music loudness ducking");
      if (io.desktop) action("batch-silence", "Batch trim silent edges", () => setDialog("batch-silence"), undefined, "dead air pause audio silence");
      if (io.desktop && rootProject.assets.some((asset) => asset.kind !== "audio" && !missingMedia.has(asset.path))) {
        action("ocr-search", "Search visible text", () => {
          setPlaying(false);
          setDialog("ocr-search");
        }, undefined, "OCR slides captions screen signs frame");
      }
      const inspectedAsset = pluginAsset ?? selectedAsset;
      if (inspectedAsset && !missingMedia.has(inspectedAsset.path)) {
        action("source-quality", "Check source quality", () => {
          setPlaying(false);
          setDialog("source-quality");
        }, undefined, "blur shaky darkness clipped audio scan");
        if (inspectedAsset.kind !== "audio") action("similar-shots", "Find similar shots", () => {
          setPlaying(false);
          setDialog("similar-shots");
        }, undefined, "more like this visual search match picture");
      }
      if (canScanVideo) {
        action("find-shots", "Detect scene cuts", () => openVisualScan("shots"), undefined, "scene shots split video");
        action("crop-borders", "Detect black borders", () => openVisualScan("borders"), undefined, "letterbox pillarbox crop bars");
      }
      if (clip && !isLocked && pluginAsset && pluginAsset.kind !== "audio" &&
          project.tracks.some((track) => track.id === clip.trackId && track.kind === "video")) {
        for (const [id, label] of [["portrait-retouch", "Retouch a face"], ["portrait-relight", "Relight a portrait"],
            ["object-repair", "Repair a small object region"]] as const) {
          if (!clip.effects.includes(id)) action(id, label, () => {
            patchClip(clip.id, { effects: [...clip.effects, id] }, false);
            setMode("Edit");
            setInspectorPanel("Color");
          }, undefined, "local masked cleanup light skin");
        }
      }
      if (clip && !isLocked && pluginAsset?.kind === "video" &&
          project.tracks.some((track) => track.id === clip.trackId && track.kind === "video")) {
        const enabled = clip.effects.includes("video-denoise");
        action("video-denoise", enabled ? "Remove video denoise" : "Denoise selected video", () => {
          patchClip(clip.id, { effects: enabled ? clip.effects.filter((id) => id !== "video-denoise") : [...clip.effects, "video-denoise"] }, false);
          setMode("Edit");
          setInspectorPanel("Color");
        }, undefined, "low light cleanup sensor noise effect strength");
        if (io.desktop) action("upscale-restore", "Restore detail and export at 4K", () => {
          if (!clip.effects.includes("restore-detail")) {
            patchClip(clip.id, { effects: [...clip.effects, "restore-detail"] }, false);
          }
          setExportMode("single");
          setExportFormat("h264");
          setExportSize("uhd");
          setExportQuality("high");
          setExportScope("selected");
          openExportDialog();
        }, undefined, "upscale sharpen deblur 720p 2160p restoration");
      }
      if (io.desktop && selectedAsset?.kind === "video" && !selectedAsset.proxy)
        action("create-proxy", "Create a preview proxy", proxy, undefined, "low resolution editing copy");
      if (io.desktop && selectedAsset?.kind === "video" && !selectedAsset.alphaVideo)
        action("optimize-media", "Create optimized media", optimizeMedia, undefined, "transcode full resolution editing copy");
      if (io.desktop && selectedAsset) action("relink-media", "Relink selected media", relink);
      if (selectedAsset) action("open-source-viewer", "Open source viewer", () => showSource(selectedAsset),
        undefined, "source monitor in out point");

      if (clip?.chromaKey && !isLocked) action("color-pick", "Pick a chroma key color from the viewer", () => {
        setPanel("Cutout");
        if (time < clip.start || time >= endOf(clip)) seek(clip.start);
        setColorPickClip(clip.id);
      });
      if (clip && mask && pluginAsset?.kind === "video" && !isLocked)
        action("track-mask", "Track selected mask plane", followSelectedMask, undefined, "motion track geometry from playhead");
      if (canPin) action("corner-pin", "Corner pin and perspective tracking", openCornerPin, undefined, "replace screen sign planar four corners");
      if (clip && pluginAsset?.kind === "video" && !isLocked) action("camera-lut", "Apply camera log conversion LUT", () => {
        setNotice(""); setDialog("camera-lut");
      }, undefined, `${pluginAsset.inputColor?.cameraLog ?? ""} s-log v-log c-log logc d-log apple log input color space`);
      action("media-bins", "Manage media bins", () => { setEditBinId(undefined); setDialog("media-bins"); });
      const selectedStyle = clip && styleKind(clip);
      if (io.desktop && recipeTargets(project, selectedIds).length) action("finishing-recipes", "Apply a finishing recipe",
        () => { setNotice(""); setDialog("finishing-recipes"); }, undefined, "look bars grain whoosh cinematic multilayer presets");
      if (clip?.text && !clip.textVisual?.svg && !isLocked) action("rich-title", "Format characters and text paths", () => setDialog("rich-title"),
        undefined, "rich title stroke shadow glow gradient RTL script shaping");
      for (const preset of clipPresets.filter((item) => item.kind === selectedStyle)) {
        add(`clip-preset/${preset.id}`, `Apply ${preset.name}`, "My presets", () => applyStylePreset(preset), preset.category, preset.tags.join(" "));
      }
      action("review-comments", "Review timeline comments", () => setDialog("review-comments"), undefined, "feedback markers approval status");
      if (io.desktop) action("review-share", "Manage video review links", () => setDialog("review-share"), undefined, "viewer reviewer editor guest feedback link");
      if (io.desktop) action("shared-media", "Open shared media library", () => { setNotice(""); setDialog("shared-media"); }, undefined,
        "sync cloud shared folder media publish import restore");
      if (io.desktop) action("phone-import", "Import verified media from USB phone", () => {
        setPhones([]); setDialog("phone-import"); void withBusy("Finding connected phones", async () => setPhones(await io.listImportPhones()));
      }, undefined, "MTP WPD phone camera Android USB storage checksum");
      if (selectedIds.size) {
        action("speed-ramps", "Open speed-ramp presets", () => { setNotice(""); setDialog("speed-ramps"); },
          undefined, "hero moment bullet time montage pulse flash in out beat align video speed");
        action("motion-recipes", "Animation presets and easing", () => setDialog("motion-recipes"),
          undefined, "bounce spring elastic ping pong loop reverse keyframes");
        for (const recipe of motionRecipes) action(`motion-keyframes/${recipe}`, `Apply ${recipe.toLowerCase()} animation`,
          () => applyEditorMotion({ recipe, mode: "In", easing: "Ease out", strength: 100, speed: 1 }),
          undefined, "animated intro keyframe preset");
        if (io.desktop && clip && !isLocked && pluginAsset && pluginAsset.kind !== "image")
          action("reverse-playback", pluginAsset.reversedFrom ? "Restore forward playback" : "Reverse clip playback",
            () => void reverseClipPlayback(clip), undefined, "reverse backwards speed");
        for (const [id, preset] of Object.entries(quickMotions)) action(`quick-motion/${id}`, preset.name,
          () => applyMotion(id as QuickMotion), id === "snap" ? "snapZoom" : undefined, "animation preset motion");
        action("trim-tools", "Advanced trim", () => setDialog("trim-tools"), undefined, "ripple roll slip slide trim");
        if (clip && !isLocked && !clip.compound && styleKind(clip) && styleKind(clip) !== "effect")
          action("keyframe-graph", "Open keyframe graph", () => setDialog("keyframe-graph"), undefined, "Bézier animation easing curve transform");
        if (clip && !isLocked && !clip.compound && (styleKind(clip) === "video" || clip.text !== undefined))
          action("transform-tools", "Layer parenting and expressions", () => setDialog("transform-tools"), undefined, "follow parent child wiggle loop link motion formula");
        action("keyframe-transfer", "Copy and retime keyframes", () => setDialog("keyframe-transfer"));
        if (project.clips.some((clip) => selectedIds.has(clip.id) && clip.keys.length))
          action("keyframe-cleanup", "Smooth and simplify keyframes", () => setDialog("keyframe-cleanup"), undefined, "reduce curve jitter");
      }
      action("tidy", "Remove empty tracks and close timeline gaps", () => commit(tidyTimeline), undefined, "tidy timeline");
      if (io.desktop && selectedIds.size >= 2) action("tidy-sync", "Tidy timeline and sync selected audio",
        () => void tidyAndSync(), undefined, "align picture audio waveform remove empty tracks close gaps");
      if (availableGaps.length) action("select-gaps", "Select all timeline gaps", () => {
        setClipSelection(null);
        setGapSelection(true);
        jumpToTimeline(availableGaps[0].start);
      }, undefined, "smart selection unoccupied empty");
      if (selectedGaps.length) action("close-gaps", "Close selected timeline gaps", closeSelectedGaps);
      action("select-forward", "Select clips forward from playhead", () => selectMatching((item) => item.start >= position.current - 0.00001), "selectForward");
      action("source-insert", "Insert source range at playhead", () => editSource("insert"), "sourceInsert");
      action("source-overwrite", "Overwrite with source range at playhead", () => editSource("overwrite"), "sourceOverwrite");
      action("split", "Split selection at playhead", () => split(), "split");
      action("split-all", "Split all unlocked tracks", () => split(true), "splitAll");
      action("quick-dissolve", "Apply default transition at cut", () => quickDissolve(), "quickDissolve");
      action("j-cut", "Apply J-cut (incoming audio starts early)", () => quickAudioSplit("j"), "jCut");
      action("l-cut", "Apply L-cut (outgoing audio continues)", () => quickAudioSplit("l"), "lCut");
      if (selectedIds.size > 1) {
        for (const [name, cells] of Object.entries(splitLayouts)) {
          if (selectedIds.size !== cells.length) continue;
          action(`layout/${name}`, `Apply ${name} layout`, () => {
            try {
              const next = arrangeSplitLayout(project, selectedIds, name as SplitLayout);
              comparePresetEdit(() => commit(() => next));
              seek(Math.min(...next.clips.filter(({ id }) => selectedIds.has(id)).map(({ start }) => start)));
            } catch (error) { setNotice(errorMessage(error)); }
          }, undefined, "split screen picture in picture grid camera reaction");
        }
        if (cameraInputs().length > 1)
          action("multicam-setup", "Create multicam from selected cameras", () => setDialog("multicam-setup"),
            undefined, "angles synchronized cameras live cut");
        action("dissolve-selected", "Cross dissolve all selected cuts", dissolveSelected);
        action("batch-transitions", "Transitions across selected cuts", () => setDialog("batch-transitions"));
      }
      action("flag", "Add timeline marker", addMarker, "marker");
      if (clip && pluginAsset?.audio) action("beats", "Detect beats and mark bars", () => setDialog("beat-markers"), undefined, "music bpm tempo");
      action("sequence", "Add timeline", addTimeline);
      action("titles", "Select all text clips", () => selectMatching((item) => item.text !== undefined));
      action("short", "Select clips shorter than one second", () => selectMatching((item) => item.length < 1));
      if (clip) action("copy-attributes", "Copy clip attributes", () => copyAttributes(clip));
      if (clip && pluginAsset?.audio && !isLocked)
        action("volume-keyframe", "Toggle volume keyframe at playhead", toggleVolumeKey, undefined, "audio gain envelope automation");
      if (attributeSource && attributeTargets().length)
        action("paste-attributes", "Paste clip attributes", () => setDialog("paste-attributes"));
      if (clip?.assetId) {
        action("match", "Match source frame", matchFrame, "matchFrame", "reveal source viewer");
        action("same-source", "Select clips with the same source", () => selectMatching((item) => item.assetId === clip.assetId));
      }
      for (const effect of new Set(clip?.effects)) {
        action(`with-${effect}`, `Select clips with ${effectName(effect)}`, () => selectMatching((item) => item.effects.includes(effect)));
      }
      if (clip && clip.volume > 0 && !isLocked
          && project.tracks.some(({ id, kind }) => id === clip.trackId && kind === "video") && pluginAsset?.audio)
        action("detach-audio", "Detach audio from selected video", () => detachAudio(clip), undefined, "extract audio");
      if (io.desktop && clip && pluginAsset?.audio)
        action("extract-audio", "Extract selected clip audio to WAV", () => void extractAudio(clip), undefined, "save isolated audio file");
      if (canReframe) {
        action("reframe-portrait", "Track subject and reframe to 9:16", () => beginReframe("portrait"));
        action("reframe-square", "Track subject and reframe to 1:1", () => beginReframe("square"));
        if (clip && (reframeAsset?.alphaVideo || clip.chromaKey) && !clip.retimeCurve) {
          action("reframe-cutout-portrait", "Auto-reframe cutout to 9:16", () => autoReframeCutout("portrait"));
          action("reframe-cutout-square", "Auto-reframe cutout to 1:1", () => autoReframeCutout("square"));
          if (!clip.sourceCrop && clip.fit !== "blur") action("subject-mask", "Pick and track a cutout subject",
            () => beginReframe("subject-mask"), undefined, "isolate mask clicked foreground");
        }
      }
      if (io.desktop && canReframe && clip && !clip.retimeCurve && !clip.sourceCrop && clip.fit !== "blur") {
        action("point-mask", "Click to mask and track a subject", () => beginReframe("point-mask"),
          undefined, "segment isolate unmasked footage");
        action("point-repair", "Inpaint an object or person", () => beginReframe("point-repair"),
          undefined, "remove object large region generate clean plate LaMa");
      }
      if (io.desktop && clip && !isLocked && pluginAsset && pluginAsset.kind !== "audio" && !clip.retimeCurve &&
          !clip.chromaKey && !clip.motions?.length && project.tracks.some(({ id, hidden, kind }) => id === clip.trackId && !hidden && kind === "video")) {
        action("eye-contact", "Correct eye contact", () => analyzeClipFaces("eye-contact"), undefined, "gaze iris talking head");
        action("face-obscure", "Automatically blur faces", () => analyzeClipFaces("face-obscure"), undefined, "pixelate anonymize faces");
        action("screen-obscure", "Automatically blur screens", () => analyzeClipFaces("screen-obscure"), undefined, "hide screens phones laptop tv");
        action("plate-obscure", "Automatically blur license plates", () => analyzeClipFaces("plate-obscure"), undefined, "hide plate registration");
        if (canReframe && pluginAsset.audio && !clip.sourceCrop) {
          action("speaker-portrait", "Follow the speaker in 9:16", () => analyzeClipFaces("portrait"), undefined, "speaker reframe portrait");
          action("speaker-square", "Follow the speaker in 1:1", () => analyzeClipFaces("square"), undefined, "speaker reframe square");
        }
      }
      if (rootProject.assets.some((asset) => asset.audio)) action("speech-search", "Search source speech", () => {
        setPlaying(false); setDialog("speech-search");
      }, undefined, "index transcribe all media spoken words");
      if (rootProject.assets.some((asset) => asset.transcript?.length || asset.transcriptWords?.length)) {
        action("transcript-titles", "Title media from transcripts", () => setDialog("transcript-titles"), undefined, "auto clip title rename bin");
      }
      if (clip && !isLocked && pluginAsset?.transcript?.length && !clip.retimeCurve) {
        action("auto-b-roll", "Suggest B-roll from transcripts", () => {
          setPlaying(false);
          setDialog("auto-b-roll");
        }, undefined, "keywords picture inserts local media");
        if (pluginAsset.kind === "video") action("auto-punch", "Auto punch-in from speech", () => {
          setPlaying(false);
          setDialog("auto-punch");
        }, undefined, "automatic zoom emphasis words");
      }
      if (rootProject.assets.some((asset) => asset.kind !== "audio" && !missingMedia.has(asset.path))) {
        action("smart-bins", "Scan media for smart bins", () => { setPlaying(false); setDialog("smart-bins"); },
          undefined, "automatic tags scenes motion portrait landscape picture library");
        action("person-tags", "Tag and find people", () => { setPlaying(false); setDialog("person-tags"); },
          undefined, "named appearances people tags person source shots");
        if (io.desktop && selectedAsset?.kind !== "audio" && selectedAsset?.width && selectedAsset.height) {
          action("face-matches", "Find similar faces from this frame", () => {
            const at = clip?.assetId === selectedAsset.id
              ? clip.source + Math.max(0, Math.min(clip.length - 1 / project.fps, time - clip.start)) * clip.rate
              : selectedAsset.initialRange?.start ?? (selectedAsset.kind === "image" ? 0 : selectedAsset.duration / 2);
            setPlaying(false);
            setFaceReference({ asset: selectedAsset, at });
            setDialog("face-matches");
          }, undefined, "match person across sources face recognition");
        }
        if (io.desktop) action("visual-description-search", "Find footage by description",
          () => { setPlaying(false); setDialog("visual-description-search"); }, undefined, "visual semantic search Ollama objects pictures");
      }
      if (rootProject.assets.some((asset) => asset.audio)) action("transcript-assembly", "Transcript assembly", () => {
        setPlaying(false); setDialog("transcript-assembly");
      }, undefined, "paper edit retake finder script rough cut word edits across sources");
      if (rootProject.assets.some((asset) => asset.kind === "video" && asset.audio && !missingMedia.has(asset.path))) {
        action("long-to-shorts", "Long video to shorts", () => {
          setPlaying(false); audioPreviewHub.pause(); setDialog("long-to-shorts");
        }, undefined, "highlights vertical portrait shorts captions 9:16");
        action("transcript-recap", "Recap and trailer builder", () => {
          setPlaying(false); audioPreviewHub.pause(); setDialog("transcript-recap");
        }, undefined, "highlights montage summary important moments");
      }
      if (rootProject.assets.some((asset) => asset.kind === "audio" && asset.peaks?.length && asset.transcript?.length && !missingMedia.has(asset.path))) {
        action("podcast-video", "Podcast to video", () => {
          setPlaying(false);
          setDialog("podcast-video");
        }, undefined, "waveform audiogram speaker labels captions chapter cards audio highlights");
      }
      if (io.desktop) action("caption-dictionary", "Speech language and caption dictionary", () => setDialog("caption-dictionary"),
        undefined, "speech corrections custom vocabulary spelling brands names");
      if (io.desktop && translationCaptions(project, selectedIds).length) {
        action("caption-translation", "Translate captions", () => setDialog("caption-translation"),
          undefined, "local LibreTranslate language bilingual subtitles");
        action("caption-dub", "Dub captions", () => {
          setPlaying(false);
          audioPreviewHub.pause();
          setNotice("");
          setDialog("caption-dub");
        }, undefined, "auto dubbing translated captions speech synthesis voiceover text to speech");
      }
      if (timelineCaptions.some((caption) => selectedIds.has(caption.id))) {
        action("speaker-labels", "Add speaker labels to selected captions", () => setDialog("speaker-labels"), undefined, "speaker nameplates dialogue");
      }
      if (rootProject.assets.some((asset) => asset.kind === "audio")) action("beat-assembly", "Assemble to music", () => {
        setPlaying(false); setDialog("beat-assembly");
      }, undefined, "cut b-roll on beats music montage soundtrack rhythm");
      if (canTranscribe) action("speech", "Speech editing", openSpeech, undefined, "silence pauses transcript filler words");
      if (clip && !clip.retimeCurve && clip.volume > 0 && !isLocked && pluginAsset?.audio && pluginAsset.transcriptWords?.length) {
        action("speech-redaction", "Bleep and mute words", () => {
          setPlaying(false);
          setNotice("");
          setDialog("speech-redaction");
        }, undefined, "censor profanity sensitive words transcript");
      }
      if (canTranscribe && pluginAsset?.kind === "video") action("talking-head-tightener", "Tighten talking head", tightenSelectedTalkingHead,
        undefined, "remove silent pauses add subtle punch-ins jump cuts rhythm");
      if (io.desktop && clip && !isLocked && pluginAsset?.kind === "video")
        action("freeze-frame", "Insert freeze frame", () => void freezeFrame(clip), undefined, "hold still frame");
      if (io.desktop && project.assets.some((asset) => asset.audio))
        action("waveform-sync", "Sync clips by waveform", () => { setPlaying(false); setDialog("waveform-sync"); },
          undefined, "align audio external recorder camera sound");
      if (io.desktop) {
        action("voice-over", "Record voice-over", () => openRecorder("microphone"), undefined, "microphone narration punch in");
        action("webcam", "Record webcam", () => openRecorder("webcam"), undefined, "camera capture");
        action("screen", "Record screen", () => openRecorder("screen"), undefined, "screen capture share display");
      }
      if (io.desktop && projectPath) action("versions", "Project versions", () => setDialog("versions"));
      if (rootProject.automationEdits?.length) action("edit-log", "Open edit log", () => setDialog("edit-log"));
      action("project-activity", "Open project activity", () => setDialog("project-activity"), undefined, "activity history author timestamp log");
      action("project-fonts", "Manage project fonts", () => { setNotice(""); setDialog("project-fonts"); }, undefined,
        "import font typeface TTF OTF missing Google bundled");
      if (io.desktop && projectPath) action("project-merge", "Merge saved project changes", () => {
        setMergeConflicts([]); setNotice(""); setDialog("project-merge");
      }, undefined, "collaboration sync compare revision conflicts");
      if (history.past.length) action("undo", "Undo", undo, "undo");
      if (history.future.length) action("redo", "Redo", redo, "redo");
      if (range) {
        action("lift", "Lift marked range", () => applyMarkedEdit(false), undefined, "delete leave gap");
        action("extract", "Extract marked range", () => applyMarkedEdit(true), undefined, "ripple delete");
      }
      if (timelineCaptions.length || project.assets.some((asset) => asset.transcript?.length))
        action("chapter-draft", "Generate chapters from speech", () => setDialog("chapter-draft"), undefined, "transcript markers topics");
      if (project.markers?.length) action("chapters", "Copy chapters from markers", copyChapters, undefined, "youtube timestamp");
      if (duration) action("export", "Export", openExportDialog, "exportProject");
      if (duration) action("delivery-qc", "Check delivery quality", () => {
        setExportMode("single"); setNotice(""); setDialog("delivery-qc");
      }, undefined, "preflight loudness resolution black frames safe levels");
      if (io.desktop && duration) action("render-preview", "Render preview cache", () => void renderPreviewRange(), undefined, "prerender marked section performance playback");
      action("snap", "Toggle timeline snapping", () => setSnap((value) => !value), "snap");
      action("ripple", "Toggle ripple edits", () => setRipple((value) => !value), "toggleRipple");
      if (playbackRange) action("loop", "Toggle loop playback", () => setLoopRange((value) => !value), "loopRange");
      if (project.rangeIn != null || project.rangeOut != null) action("clear-range", "Clear marked range", clearRange, "clearRange");
      action("settings", "Project settings", () => setDialog("settings"), undefined, "canvas resolution frame rate");
      action("preferences", "Editor preferences", () => setDialog("preferences"));
      action("performance", "Open performance panel", () => setDialog("performance"),
        undefined, "RAM budget GPU CPU disk dropped frames cache effect cost");
      action("interchange", "Import or export timeline edit list", () => setDialog("interchange"),
        undefined, "EDL Final Cut Pro FCPXML OpenTimelineIO OTIO interchange");
      action("workspace-layout", "Arrange and save workspace panels", () => setDialog("workspace-layout"),
        undefined, "dock resize panels layout workspace");
      if (clip?.multicam) {
        action("multicam-monitor", "Open multicam live cut", () => openCompound(clip.id), undefined, "switch camera angle");
        if (!isLocked) action("multicam-flatten", "Flatten multicam angles", () => ungroup(clip), undefined, "convert cameras to ordinary clips");
      }
      if (io.desktop && clip && !isLocked && pluginAsset?.audio)
        action("spectrogram", "Edit audio in spectrogram", () => { setPlaying(false); setDialog("spectrogram"); },
          undefined, "frequency noise hum band remove");
      if (canReduceRoom) action("room-reduction", "Reduce room reverb", openRoomReduction, undefined,
        "dereverb echo reflections audio restoration dialogue");
      if (clip && pluginAsset?.kind === "video" && ["hlg", "pq"].includes(pluginAsset.inputColor?.signal ?? ""))
        action("hdr-source", "HDR source preview and export", () => { setPlaying(false); setNotice(""); setDialog("hdr-source"); },
          undefined, "high dynamic range HLG PQ HDR10 original 10 bit");
      if (io.desktop && clip && !isLocked && project.tracks.some((track) => track.id === clip.trackId && track.kind === "video") &&
          pluginAsset?.kind === "video" && !pluginAsset.alphaVideo)
        action("stabilization", "Stabilize selected video", () => { setPlaying(false); setNotice(""); setDialog("stabilization"); },
          undefined, "deshake handheld motion remove shake crop edges");
      for (const [id, label, terms] of [
        ["project-name", "Project name", "rename title"],
        ["project-canvas", "Project canvas", "resolution aspect ratio landscape portrait"],
        ["project-frame-rate", "Project frame rate", "fps frames per second"],
        ["project-reduce-text", "Reduce text motion", "accessibility animation motion"],
        ["editor-activity-name", "Activity log name", "editor author activity history"],
        ["editor-local-only", "Local-only mode", "privacy disable online connections"],
        ["editor-auto-tracks", "Remove vacant tracks after moving clips", "cleanup empty tracks"],
        ["editor-reduce-motion", "Reduce clip animation motion", "accessibility animation motion"],
        ["editor-language", "Interface language", "English Hindi Arabic localization भाषा हिंदी العربية"],
        ["editor-contrast", "High contrast", "accessibility color contrast"],
        ["editor-scale", "Interface scale", "zoom text accessibility"],
        ["editor-autosave", "Autosave delay", "recovery draft saved interval"],
        ["editor-still-duration", "Default still duration", "images photo clip"],
        ["editor-title-duration", "Default title duration", "text overlay title"],
        ["editor-proxy", "Create preview proxies", "high resolution low performance compatibility"],
        ...(io.desktop ? [
          ["editor-cache", "Media cache location", "disk storage scratch drive folder"],
          ["editor-cache-reset", "Reset media cache location", "default disk storage scratch drive folder"],
        ] : []),
      ]) {
        action(id, label, () => {
          setDialog(id.startsWith("project-") ? "settings" : "preferences");
          window.requestAnimationFrame(() => document.getElementById(id)?.focus());
        }, undefined, terms);
      }
      action("shortcuts", "Keyboard shortcuts", () => setDialog("shortcuts"));
      const bindings = shortcutActions();
      for (const id of shortcutIds) {
        if (id !== "commands" && !listedShortcuts.has(id)) action(`shortcut/${id}`, shortcutNames[id], bindings[id], id);
      }
    }

    const targets = [activeAddress, mainTimeline,
      ...(rootProject.sequences ?? []).map(({ id }) => ({ sequence: id, path: [] })),
      ...compoundItems.map(({ address }) => address)];
    const seen = new Set<string>();
    const assets = new Map(rootProject.assets.map((asset) => [asset.id, asset]));
    for (const target of targets) {
      const key = timelineKey(target);
      if (seen.has(key)) continue;
      seen.add(key);
      const active = key === timelineKey(activeAddress);
      const view = active ? project : timelineView(rootProject, target);
      const captionIds = new Set(captionClips(view).map(({ id }) => id));
      const tracks = new Map(view.tracks.map(({ id, name }) => [id, name]));
      const location = commands && active ? undefined : timelineName(target);
      if (commands && !active) action(`open-timeline/${key}`, `Open ${location}`, () => switchTimeline(target), undefined, "switch timeline");
      const stamp = (at: number) => timecode(at, view.fps);
      const jump = (at: number, id?: string) => {
        if (active) {
          if (id) setClipSelection(id);
          jumpToTimeline(at);
        } else {
          switchTimeline(target);
          position.current = clamp(at, 0, durationOf(view));
          setTime(position.current);
          if (id) setClipSelection(id);
          requestAnimationFrame(() => scrollTimelineTo(at));
        }
      };
      for (const item of [...view.clips].sort((a, b) => a.start - b.start)) {
        const category = captionIds.has(item.id) ? "Caption" : item.text !== undefined ? "Title" : "Clip";
        const id = `${key}/${item.id}`;
        const go = () => jump(item.start, item.id);
        add(id, item.label, category, go, stamp(item.start), `${item.text ?? ""} ${tracks.get(item.trackId) ?? ""}`, location);
        for (const effect of new Set([...(item.look === "none" ? [] : [item.look]), ...item.effects]))
          add(`${id}/${effect}`, effectName(effect), "Applied effect", go, stamp(item.start), item.label, location);
        if (item.transition)
          add(`${id}/cut`, transitionNames[item.transition.kind] ?? item.transition.kind, "Applied transition", go, stamp(item.start), item.label, location);
        const asset = assets.get(item.assetId ?? "");
        const source = asset?.transcript?.length ? asset : assets.get(asset?.originalAssetId ?? "") ?? asset;
        for (const [i, cue] of transcriptEntries(item, source, view.fps).entries())
          add(`${id}/speech/${i}`, cue.text, "Transcript", () => jump(cue.at, item.id), stamp(cue.at), item.label, location);
      }
      for (const marker of [...(view.markers ?? [])].sort((a, b) => a.at - b.at))
        add(`${key}/${marker.id}`, marker.name, "Marker", () => jump(marker.at), stamp(marker.at), marker.comment, location);
    }

    if (commands) for (const entry of presets.catalog?.entries ?? []) {
      const { id, kind } = entry;
      add(`${kind}/${id}`, entry.name, "Preset", () => choosePreset(kind, id, () => {
        if (kind === "text") addText(id);
        else if (kind === "animation" || kind === "transition") transition(id, kind);
        else addEffect(id, kind === "filter");
      }), undefined, `${kind} ${entry.category} ${entry.description ?? ""}`);
    }
    return entries;
  }

  function updateCanvas(width: number, height: number) {
    if (
      ![width, height].every(
        (value) =>
          Number.isInteger(value) &&
          value % 2 === 0 &&
          value >= 240 &&
          value <= 3840,
      )
    ) {
      setNotice("Choose even canvas dimensions between 240 and 3840 pixels.");
      return false;
    }
    commit((p) =>
      width === p.width && height === p.height && !p.matchFirstClip ? p : { ...p, width, height, matchFirstClip: undefined },
    );
    return true;
  }

  function dropLibrary(item: Payload, target: DropTarget) {
    if (item.kind === "text" || item.kind === "effect" || item.kind === "transition") {
      comparePresetEdit(() => placeLibraryItem(item, target));
    } else placeLibraryItem(item, target);
  }

  function placeLibraryItem(item: Payload, target: DropTarget) {
    if (item.kind === "transition") {
      if (!target.clip) return;
      transition(item.id, item.cut ? "transition" : "animation", target.clip);
      return;
    }
    if (item.kind === "effect" && item.look) {
      if (target.clip) addEffect(item.id, true, target.clip);
      return;
    }
    if (item.kind === "media" && target.clip) {
      const slot = project.clips.find((clip) => clip.id === target.clip && clip.templateSlot);
      if (slot) {
        const asset = project.assets.find(({ id }) => id === item.id);
        if (!asset || project.tracks.some((track) => track.id === slot.trackId && track.locked)) return;
        try {
          const replacement = fillTemplateSlot(slot, asset, item.range);
          commit((p) => ({ ...p, clips: p.clips.map((clip) => clip.id === slot.id ? replacement : clip) }));
          setClipSelection(slot.id);
        } catch (error) { setNotice(errorMessage(error)); }
        return;
      }
    }
    if (item.kind === "media" && target.alt && target.clip) {
      const current = project.clips.find(({ id }) => id === target.clip);
      const asset = project.assets.find(({ id }) => id === item.id);
      const original = project.assets.find(({ id }) => id === current?.assetId);
      if (!current || !asset || !original || project.tracks.some(({ id, locked }) => id === current.trackId && locked)) return;
      if (original.kind !== asset.kind) { setNotice("Choose replacement media of the same type."); return; }
      try {
        const replacement = sourceReplace(current, asset, item.range);
        commit((p) => ({ ...p, clips: p.clips.map((clip) => clip.id === current.id ? replacement : clip) }));
        setClipSelection(current.id);
      } catch (error) { setNotice(errorMessage(error)); }
      return;
    }
    const timeline = document.querySelector(".timeline-scroll");
    if (!timeline) return;
    const rawTime = Math.max(
      0,
      (target.x - timeline.getBoundingClientRect().left + timeline.scrollLeft - 168) / pps,
    );
    const at = roundTime(rawTime, project.fps);
    const lane = project.tracks.find((track) => track.id === target.track);
    if (item.kind === "sound") {
      if (lane?.locked) { setNotice("This track is locked."); return; }
      const sound = stockSounds.find(({ id }) => id === item.id);
      const cut = project.clips.find(({ id }) => id === target.clip);
      const outgoing = cut?.transition && project.clips.find(({ id }) => id === cut.transition?.from);
      const start = cut ? cut.transition?.centered && outgoing ? endOf(outgoing) : cut.start : at;
      if (sound) addStockAudio(sound, start, lane?.kind === "audio" ? lane.id : "", undefined, !!cut);
    }
    else if (item.kind === "sticker") addSticker(item, at, lane, target.before);
    else if (item.kind === "text") addText(item.id, at, lane, target.before);
    else if (item.kind === "effect") {
      const recipe = presets.recipe("effect", item.id);
      if (!recipe?.operation) return;
      setChosenEffect(item.id);
      placeOverlay(
        "effect",
        at,
        { label: item.label, effects: [recipe.operation], length: recipe.duration },
        lane,
        target.before,
      );
    } else addAsset(item.id, lane, rawTime, target.before, snap && !target.alt, item.range);
  }

  function reorderTrack(id: string, direction: number) {
    commit((p) => {
      const from = p.tracks.findIndex((track) => track.id === id),
        to = from + direction;
      if (from < 0 || to < 0 || to >= p.tracks.length) return p;
      const tracks = [...p.tracks];
      [tracks[from], tracks[to]] = [tracks[to], tracks[from]];
      return { ...p, tracks };
    });
  }
  function placeOverlay(
    kind: "text" | "effect",
    at: number,
    properties: Partial<Clip>,
    target?: Track,
    before?: string,
    importAsset?: Asset,
  ) {
    let lane =
      target ??
      project.tracks.find((track) => track.kind === kind && !track.locked);
    let tracks = project.tracks;
    const length = properties.length ?? (kind === "text" ? titleLength : 4);
    if (
      before !== undefined ||
      lane?.kind !== kind ||
      lane.locked ||
      project.clips.some(
        (clip) =>
          clip.trackId === lane?.id &&
          clip.start < at + length - 0.001 &&
          endOf(clip) > at + 0.001,
      )
    ) {
      const anchor =
        before ??
        lane?.id ??
        (kind === "text"
          ? project.tracks[0]?.id
          : project.tracks.find((track) => track.kind === "video")?.id) ??
        "bottom";
      const created = newLayer(project, kind, anchor);
      lane = created.layer;
      tracks = created.tracks;
    }
    const item = { ...newClip(lane, at), ...properties, length };
    commit((p) => ({ ...p, tracks, clips: [...p.clips, item],
      assets: importAsset ? [...p.assets, importAsset] : p.assets }));
    setClipSelection(item.id);
    setPlaying(false);
    position.current = at;
    setTime(at);
    setPanel(kind === "text" ? "Video" : "Color");
    return item;
  }

  function openGradeGallery() {
    setPlaying(false);
    setDialog("grade-gallery");
  }

  function gradeAutomatically(only?: string) {
    if (busy) return;
    const snapshot = rootProject;
    const editable = new Set(project.tracks.filter((track) => track.kind === "video" && !track.locked).map((track) => track.id));
    const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
    const inputs = project.clips.flatMap((item) => {
      const asset = item.assetId ? assets.get(item.assetId) : undefined;
      return (!only || only === item.id) && !item.compound && editable.has(item.trackId) &&
        asset && asset.kind !== "audio" && !missingMedia.has(asset.path) ? [{ item, asset }] : [];
    });
    if (!inputs.length) {
      setNotice("Choose an unlocked clip with available picture media.");
      return;
    }
    const at = position.current;
    setPlaying(false);
    void withBusy("Analyzing color", async () => {
      const updates = new Map<string, NonNullable<Clip["grades"]>>();
      for (const { item, asset } of inputs) {
        if (latestProject.current !== snapshot) throw new Error("The project changed during color analysis. Run Auto Color again.");
        const sampleAt = only && at >= item.start && at < endOf(item) ? at : item.start + item.length / 2;
        const grades = (item.grades ?? []).filter((grade) => grade.id !== autoColorId);
        const { levels } = await captureGradeStill({ ...item, grades }, asset, project.fps, sampleAt);
        updates.set(item.id, [...grades, autoColorGrade(levels)]);
      }
      if (latestProject.current !== snapshot) throw new Error("The project changed during color analysis. Run Auto Color again.");
      const event = { id: uid(), action: "Applied Auto Color", clip: `${updates.size} clips` };
      commitRoot((root) => {
        if (root !== snapshot) return root;
        const next = changeTimeline(root, activeAddress, (timeline) => ({
          ...timeline,
          clips: timeline.clips.map((item) => {
            const grades = updates.get(item.id);
            return grades ? { ...item, grades } : item;
          }),
        }));
        return { ...next, automationEdits: [...(next.automationEdits ?? []), event] };
      });
      setNotice(`Auto Color applied to ${updates.size} clip${updates.size === 1 ? "" : "s"}.`);
    });
  }

  function addTimelineGrade() {
    placeOverlay("effect", roundTime(position.current, project.fps), { label: "Adjustment", effects: [], grades: [freshGrade()], length: duration || 5 },
      undefined, project.tracks[0]?.id);
  }

  function addAnimatedBackground(mode: (typeof backgroundModes)[number]) {
    const track = { ...createTrack("text"), name: "Animated background" };
    const start = roundTime(position.current, project.fps);
    const item: Clip = { ...newClip(track, start), length: 4, text: mode,
      label: `${mode} background`, textVisual: { animation: { id: "animated-background", parameters: { mode } } } };
    commit((p) => {
      const lastVisual = p.tracks.reduce((last, lane, index) => lane.kind === "audio" ? last : index, -1);
      return { ...p, tracks: [...p.tracks.slice(0, lastVisual + 1), track, ...p.tracks.slice(lastVisual + 1)],
        clips: [...p.clips, item] };
    });
    setClipSelection(item.id);
    setPanel("Motion");
    setDialog(null);
  }

  function addVector(shape: VectorPreset) {
    comparePresetEdit(() => placeOverlay("text", roundTime(position.current, project.fps), vectorOverlay(shape)));
    setDialog(null);
    setPanel("Motion");
  }

  function addSticker(item: Sticker, at: number, lane?: Track, before?: string) {
    if (lane?.locked) { setNotice("This track is locked."); return; }
    if (item.source === "shape" && Object.hasOwn(vectorPresets, item.id)) {
      placeOverlay("text", at, vectorOverlay(item.id as VectorPreset), lane, before);
    } else if (item.source === "emoji") {
      placeOverlay("text", at, { text: item.id, label: item.label, y: 0, fontSize: 18,
        textVisual: { autoFit: { width: 60, height: 35 }, align: "center" }, scale: 70,
        keys: [{ at: .12, scale: 108 }, { at: .26, scale: 100 }], interpolation: "smooth" }, lane, before);
    } else if (item.source === "media") {
      const asset = project.assets.find(({ id }) => id === item.id);
      if (asset) addAsset(asset.id, lane, at, before, false, undefined, asset);
    } else if (item.source === "gif" && stockGifs.some(({ id }) => id === item.id) && !busy) {
      const root = latestProject.current;
      const existing = root.assets.find((asset) => !missingMedia.has(asset.path) &&
        (asset.path === gifPath(item.id) || asset.path.endsWith(`Cutlane-${item.id}.gif`)));
      const target = before ?? (!lane ? project.tracks.find(({ kind }) => kind === "video")?.id : undefined);
      void withBusy("Preparing animated sticker", async () => {
        const asset: Asset = existing ?? (io.desktop ? await io.importBundledGif(item.id) : {
          id: uid(), path: gifPath(item.id), name: `${item.label}.gif`, kind: "image", videoCodec: "gif",
          width: 112, height: 112, duration: 1.92, audio: false,
        });
        if (latestProject.current === root) addAsset(asset.id, lane, at, target, false, undefined, asset);
      });
    }
  }

  function applyFinish(name: FinishingRecipe) {
    if (busy || !recipeTargets(project, selectedIds).length) return;
    const starting = latestProject.current;
    void withBusy("Preparing finishing recipe", async () => {
      const sound = project.assets.find((asset) => asset.stockSound === "finishing-recipe-whoosh" && !missingMedia.has(asset.path))
        ?? await io.loadRecipeSound();
      if (latestProject.current !== starting) { setNotice("The project changed. Select the clips and apply the recipe again."); return; }
      const next = applyFinishingRecipe(project, selectedIds, name, sound);
      comparePresetEdit(() => commit(() => next));
      setDialog(null);
    });
  }

  async function importSvgArtwork(file: File) {
    const epoch = projectEpoch.current;
    await withBusy("Reading vector artwork", async () => {
      if (file.size > 450_000) throw new Error("Choose a static SVG under 450 KB.");
      const svg = sanitizeArtwork(await file.text());
      await loadArtwork(svg);
      if (projectEpoch.current !== epoch) return;
      const label = file.name.replace(/\.svg$/i, "").trim().slice(0, 120) || "SVG artwork";
      placeOverlay("text", roundTime(position.current, project.fps), { label, text: label, y: 0, textVisual: { svg } });
      setDialog(null);
      setPanel("Motion");
    });
  }

  async function importOgrafArtwork(form: FormData) {
    const epoch = projectEpoch.current;
    const at = position.current;
    const root = rootProject;
    await withBusy("Rendering transparent OGraf frames", async () => {
      const parse = (name: string) => {
        const input = String(form.get(name) ?? "").trim();
        if (input.length > 32_768) throw new Error("Use JSON under 32 KB.");
        return input ? JSON.parse(input) : undefined;
      };
      const scale = Math.min(1, 1920 / Math.max(project.width, project.height), Math.sqrt(2073600 / (project.width * project.height)));
      const asset = await io.importOgraf({
        width: Math.max(16, Math.floor(project.width * scale / 2) * 2),
        height: Math.max(16, Math.floor(project.height * scale / 2) * 2),
        fps: clamp(project.fps, 12, 60), seconds: Number(form.get("duration")),
        data: parse("data"), schedule: parse("schedule"),
      });
      if (!asset || epoch !== projectEpoch.current) return;
      if (latestProject.current === root) {
        const top = project.tracks.find((track) => track.kind === "video")?.id ?? "bottom";
        addAsset(asset.id, undefined, at, top, false, undefined, asset, 100);
      } else {
        addAssets([asset]);
      }
      setDialog(null);
    });
  }

  async function importLottieArtwork(file: File) {
    const epoch = projectEpoch.current;
    await withBusy("Reading animation", async () => {
      if (file.size > 3_000_000) throw new Error("Choose a Lottie JSON file under 3 MB.");
      const data = parseLottie(await file.text());
      (await loadLottie(data, 480)).dispose();
      if (projectEpoch.current !== epoch) return;
      const label = file.name.replace(/\.json$/i, "").trim().slice(0, 120) || "Lottie animation";
      placeOverlay("text", roundTime(position.current, project.fps), { label, text: label, y: 0,
        length: Math.max(1 / project.fps, roundTime(lottieDuration(data), project.fps)), textVisual: { lottie: data } });
      setDialog(null);
      setPanel("Motion");
    });
  }

  function changeBrandKit(patch: Partial<BrandKit>) {
    commitRoot((root) => ({ ...root, brandKit: { ...(root.brandKit ?? defaultBrand), ...patch } }));
  }

  function rememberBrand() {
    const kit = rootProject.brandKit ?? defaultBrand;
    const logo = rootProject.assets.find((asset) => asset.id === kit.logo);
    saveReusableBrand(kit, io.desktop ? logo?.path : undefined);
    setNotice("Brand kit saved for other projects.");
  }

  async function reuseBrand() {
    const saved = readReusableBrand();
    if (!saved) { setNotice("Save a reusable brand kit first."); return; }
    const epoch = projectEpoch.current;
    await withBusy("Applying saved brand kit", async () => {
      const cached = rootProject.assets.find((asset) => asset.path === saved.logoPath && asset.kind === "image");
      const logo = cached ?? (io.desktop && saved.logoPath ? (await io.importPaths([saved.logoPath])).find((asset) => asset.kind === "image") : undefined);
      if (epoch !== projectEpoch.current) return;
      commitRoot((root) => ({ ...root, assets: logo && !root.assets.some((asset) => asset.id === logo.id) ? [...root.assets, logo] : root.assets,
        brandKit: { ...saved.kit, logo: logo?.id } }));
      setNotice("Saved brand kit applied.");
    });
  }

  async function importEditList(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || busy) return;
    await withBusy("Reading the timeline edit list", async () => {
      if (file.size > 8_000_000) throw new Error("Choose an edit list under 8 MB.");
      const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
      if (!Object.hasOwn(interchangeFormats, extension)) throw new Error("Choose an EDL, FCPXML or OTIO file.");
      const { sequence, assets } = linkInterchange(readInterchange(await file.text(), extension, project.fps), rootProject);
      commitRoot((root) => ({ ...root, assets: [...root.assets, ...assets], sequences: [...(root.sequences ?? []), sequence] }));
      switchTimeline({ sequence: sequence.id, path: [] });
      if (assets.length) setNotice(`Relink ${assets.length} offline source files in the imported timeline.`);
    });
  }

  function exportEditList(format: InterchangeFormat) {
    try {
      const url = URL.createObjectURL(new Blob([writeInterchange(project, format)], { type: "text/plain" }));
      const element = document.createElement("a");
      element.href = url;
      element.download = `${project.name.replace(/[^\p{L}\p{N} _-]/gu, "_") || "Cutlane"}.${format}`;
      element.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setNotice(errorMessage(error)); }
  }

  function clearProjectCacheReferences(paths: string[]) {
    const removed = new Set(paths);
    if (!removed.size) return;
    commitRoot((current) => ({ ...current, assets: current.assets.map((asset) => ({
      ...asset, poster: asset.poster && removed.has(asset.poster) ? undefined : asset.poster,
      optimized: asset.optimized && removed.has(asset.optimized) ? undefined : asset.optimized,
      proxy: asset.proxy && removed.has(asset.proxy) ? undefined : asset.proxy,
    })) }));
  }

  function addBrandedTitle(type: BrandTitle) {
    const at = roundTime(type === "outro" ? duration : position.current, project.fps);
    const result = addBrandTitle(project, at, type);
    comparePresetEdit(() => commit(() => result.project));
    setClipSelection(result.title.id);
    jumpToTimeline(at);
    setDialog(null);
  }

  function addText(id: string, at = time, target?: Track, before?: string) {
    const entry = presets.find("text", id);
    const recipe = presets.recipe("text", id);
    if (!entry || !recipe) return;
    const titleMotion = recipe.visual?.animation;
    const profile = titleAnimation(titleMotion?.id);
    const active = titleMotion && !target ? project.clips.find((clip) => clip.id === selected) : undefined;
    const lane = active && project.tracks.find((track) => track.id === active.trackId);
    if (titleMotion && profile && active && lane?.kind === "text") {
      if (lane.locked) {
        setNotice("Unlock the text track to change its animation.");
        return;
      }
      const editable = new Set(project.tracks.filter((track) => track.kind === "text" && !track.locked).map(({ id }) => id));
      commit((current) => ({ ...current, clips: current.clips.map((title) => selectedIds.has(title.id) && editable.has(title.trackId)
        ? { ...title, textVisual: { ...title.textVisual, reveal: undefined, mask: undefined, axis: undefined, blurIn: undefined,
          rich: undefined, svg: undefined, font: recipe.visual?.font ?? title.textVisual?.font, animation: titleMotion } } : title) }));
      setPanel("Motion");
      setPlaying(false);
      const frame = profile.phase === "exit"
        ? Math.max(.5, active.length - profile.seconds * .55)
        : profile.seconds * .45;
      seek(active.start + Math.min(frame, active.length * .98));
      return;
    }
    const x = recipe.x ?? 0;
    const y = recipe.y ?? 0;
    const motion = recipe.motion;
    const [initial, ...frames] = recipe.keys ?? [];
    const entrance: Partial<Clip> = initial?.at === 0
      ? { x: initial.x ?? x, y: initial.y ?? y, scale: initial.scale ?? 100, opacity: initial.opacity ?? 100,
          rotation: initial.rotation ?? 0, keys: frames }
      : motion === "scale"
      ? { scale: 5, keys: [{ at: 0.5, scale: 100 }] }
      : motion === "slide"
        ? { x: -95, keys: [{ at: 0.55, x }] }
        : motion === "rise" || motion === "drop"
          ? { y: y + (motion === "rise" ? 18 : -18), opacity: 0, keys: [{ at: 0.55, y, opacity: 100 }] }
          : motion === "crawl"
            ? { x: 95, keys: [{ at: recipe.duration, x: -95 }] }
            : motion === "roll"
              ? { y: 75, keys: [{ at: recipe.duration, y: -75 }] }
              : {};
    const properties: Partial<Clip> = {
      label: entry.name, text: recipe.sample, color: recipe.color, fontSize: recipe.size,
      x, y, length: recipe.duration, textBox: recipe.box, textOutline: recipe.outline, textVisual: recipe.visual,
      interpolation: motion === "crawl" || motion === "roll" ? "linear" : "smooth",
      ...entrance,
    };
    if (!target && before === undefined && selectedIds.size > 1) {
      const members = recipeTargets(project, selectedIds);
      const titles = new Set(project.tracks.filter(({ kind, locked }) => kind === "text" && !locked).map(({ id }) => id));
      const textTargets = project.clips.filter((item) => selectedIds.has(item.id) && titles.has(item.trackId));
      if (members.length || textTargets.length) {
        const lanes: { track: Track; end: number }[] = [];
        const added = [...members].sort((a, b) => a.start - b.start).map((item) => {
          let lane = lanes.find((lane) => lane.end <= item.start);
          if (!lane) { lane = { track: createTrack("text"), end: 0 }; lanes.push(lane); }
          const length = Math.min(item.length, recipe.duration);
          lane.end = item.start + length;
          return { ...newClip(lane.track, item.start), ...properties, length,
            keys: properties.keys?.filter(({ at }) => at <= length) ?? [] };
        });
        const ids = new Set(textTargets.map(({ id }) => id));
        commit((current) => ({ ...current, tracks: [...lanes.map(({ track }) => track), ...current.tracks],
          clips: [...current.clips.map((title) => ids.has(title.id) ? { ...title, ...properties, text: title.text,
            label: title.label, length: title.length, keys: properties.keys?.filter(({ at }) => at <= title.length) ?? [] } : title), ...added] }));
        return;
      }
    }
    placeOverlay("text", at, properties, target, before);
    const opening = recipe.visual?.revealTime;
    if (motion || opening !== undefined || profile) {
      const preview = profile
        ? (profile.phase === "exit" ? recipe.duration - profile.seconds * .5 : profile.seconds * .6)
        : motion === "crawl" || motion === "roll" ? recipe.duration / 2 : opening ?? 0.4;
      position.current = at + Math.min(preview, recipe.duration * .98);
      setTime(position.current);
      if (profile) setPanel("Motion");
    }
  }

  function patchSelected(delta: Partial<Clip>) {
    if (delta.rate !== undefined && Object.keys(delta).length === 1 && selectedIds.size > 1) {
      const next = batchClipSpeed(project, selectedIds, delta.rate);
      if (next !== project) commit(() => next);
    } else if (selected) patchClip(selected, delta);
  }

  async function followTitlePoint() {
    if (!clip || busy || isLocked) return;
    const follower = clip;
    const asset = (item: Clip) => project.assets.find((entry) => entry.id === item.assetId);
    const followerTrack = project.tracks.findIndex((track) => track.id === follower.trackId);
    const plate = project.tracks.slice(followerTrack + 1).filter((track) => track.kind === "video" && !track.hidden)
      .map((track) => project.clips.find((item) => item.trackId === track.id &&
        item.start <= follower.start && endOf(item) > follower.start && asset(item)?.kind === "video"))
      .find((item) => item !== undefined);
    const footage = plate && asset(plate);
    const url = footage && io.mediaUrl(compatibilityPreview(footage, compatibilitySources.has(footage.path)) ?? footage.path);
    if (!plate || !url) {
      setNotice("Place the element on a track above visible video before tracking.");
      return;
    }
    const epoch = projectEpoch.current;
    setPlaying(false);
    seek(follower.start);
    await withBusy("Tracking the point in your video", async () => {
      const result = await trackPoint(url, follower, plate, project.width, project.height, project.fps);
      if (projectEpoch.current !== epoch) return;
      const keys = new Map<number, Key>(follower.keys.filter((key) => key.rotation !== undefined || key.opacity !== undefined)
        .map((key) => [key.at, { at: key.at, rotation: key.rotation, opacity: key.opacity, curves: key.curves }]));
      for (const key of result.keys) keys.set(key.at,{ ...keys.get(key.at), ...key });
      patchClip(follower.id,{ keys:[...keys.values()].sort((a,b)=>a.at-b.at), interpolation:"linear" },false);
      if (!result.covered) setNotice("The element holds its position after the last tracked frame.");
    });
  }

  async function followEffectPoint(id: string) {
    const kind = frameType(id);
    const trackedBlur = kind === "maskblur" || kind === "hslgrade";
    const trackedRestoration = kind === "relight" || kind === "portrait-retouch" || kind === "object-repair";
    if (!clip || isLocked || busy || !clip.effects.includes(id) ||
        (!trackedBlur && !trackedRestoration && kind !== "reticle" && !effectStyle(id)?.track)) return;
    const owner = clip;
    const footage = project.assets.find(({id})=>id===owner.assetId);
    const url = footage?.kind === "video" && io.mediaUrl(compatibilityPreview(footage, compatibilitySources.has(footage.path)) ?? footage.path);
    if (!url) { setNotice("Choose a video clip to track a reticle."); return; }
    const settings = owner.frameInputs?.[id];
    const mask = trackedBlur ? settings?.mask ?? { ...createMask("circle"), width: 30, height: 30 } : undefined;
    const plate = { ...owner, x:0,y:0,scale:100,rotation:0,keys:[], flipX:false,flipY:false,zoomIn:undefined,zoomOut:undefined };
    const target = { ...plate, x: (mask?.x ?? (settings?.x ?? Number(settings?.options?.x ?? 50) / 100) * 100) - 50,
      y: (mask?.y ?? (settings?.y ?? Number(settings?.options?.y ?? 50) / 100) * 100) - 50 };
    const epoch = projectEpoch.current;
    setPlaying(false);
    seek(owner.start);
    await withBusy(trackedBlur || trackedRestoration ? "Tracking the effect window" : "Tracking reticle", async ()=>{
      const result=await trackPoint(url,target,plate,project.width,project.height,project.fps);
      if (projectEpoch.current !== epoch) return;
      const tracked = mask ? { mask: { ...mask, keys: result.keys.map(({ at, x, y }) =>
        ({ ...maskAt(mask, at), at, x: clamp((x ?? 0) + 50, 0, 100), y: clamp((y ?? 0) + 50, 0, 100) })) } } : { track: result.keys };
      patchClip(owner.id, { frameInputs: { ...owner.frameInputs, [id]: { ...settings, ...tracked } } }, false);
      if (!result.covered) setNotice("The effect holds its position after the last tracked frame.");
    });
  }

  function patchClip(
    id: string,
    delta: Partial<Clip>,
    forceKey = panel === "Motion",
  ) {
    const clip = project.clips.find((item) => item.id === id);
    if (
      !clip ||
      project.tracks.find((lane) => lane.id === clip.trackId)?.locked
    )
      return;
    const at = roundTime(time - clip.start, project.fps);
    const channels = keyChannels.filter(
      (channel) =>
        channel in delta &&
        (forceKey ||
          clip.keys.some((key) => typeof key[channel] === "number")),
    );
    if (
      at >= 0 &&
      at < clip.length &&
      channels.length &&
      delta.keys === undefined
    ) {
      const exact = clip.keys.find((key) => Math.abs(key.at - at) < 0.0001);
      const key = { ...exact, at };
      for (const channel of channels) {
        key[channel] = delta[channel];
        delete delta[channel];
      }
      delta.keys = [
        ...clip.keys.filter((k) => Math.abs(k.at - at) >= 0.0001),
        key,
      ].sort((a, b) => a.at - b.at);
    }
    if (delta.rate && clip.assetId && delta.rate !== clip.rate) {
      const a = project.assets.find((a) => a.id === clip.assetId);
      if (a && a.kind !== "image")
        delta.length = retimedLength(clip, a, delta.rate, project.fps);
    }
    commit((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === clip.id ? { ...c, ...delta } : c)),
    }));
  }

  function changeClip(
    before: Clip,
    next: Clip,
    layerBefore?: string,
    moving = false,
  ) {
    const delta = endOf(next) - endOf(before);
    commit((p) => {
      let tracks = p.tracks;
      const lane = p.tracks.find((track) => track.id === next.trackId);
      const linked = moving ? linkedSelection(p, new Set([before.id])) : new Set<string>();
      const peers = p.clips.filter((item) => item.id !== before.id && linked.has(item.id));
      const locked = new Set(p.tracks.filter((track) => track.locked).map((track) => track.id));
      if (peers.some((item) => locked.has(item.trackId))) return p;
      const moveBy = Math.max(next.start - before.start, -Math.min(before.start, ...peers.map((item) => item.start)));
      if (moving) next = { ...next, start: before.start + moveBy };
      const sync = new Set(p.tracks.filter((track) => track.syncLock && track.ripple !== false && !track.locked).map((track) => track.id));
      const occupied =
        moving &&
        lane?.kind === "video" &&
        (next.start !== before.start || next.trackId !== before.trackId) &&
        p.clips.some(
          (c) =>
            c.id !== next.id &&
            c.trackId === next.trackId &&
            c.start < endOf(next) - 0.001 &&
            endOf(c) > next.start + 0.001,
        );
      if (lane && (layerBefore !== undefined || occupied)) {
        const created = newLayer(p, lane.kind, layerBefore ?? lane.id);
        tracks = created.tracks;
        next = { ...next, trackId: created.layer.id, transition: undefined };
      }
      const result = {
        ...p,
        tracks,
        clips: p.clips.map((c) =>
          c.id === before.id
            ? next
            : linked.has(c.id)
              ? { ...c, start: c.start + moveBy }
              : ripple && lane?.ripple !== false &&
                (c.trackId === before.trackId || sync.has(c.trackId)) &&
                c.start >= endOf(before) &&
                before.length !== next.length
              ? { ...c, start: Math.max(0, c.start + delta) }
              : c,
        ),
      };
      return moving && autoTracks ? clearVacatedTracks(p, result) : result;
    });
  }
  async function freezeFrame(item: Clip) {
    const asset = project.assets.find(({ id }) => id === item.assetId);
    const lane = project.tracks.find(({ id }) => id === item.trackId);
    if (!io.desktop || !asset || asset.kind !== "video" || lane?.kind !== "video" || lane.locked) return;
    const at = clamp(roundTime(position.current, project.fps), item.start, Math.max(item.start, endOf(item) - 1 / project.fps));
    const offset = at - item.start;
    const source = Math.max(0, Math.min(item.source + offset * item.rate, asset.duration - 1 / (asset.fps || project.fps)));
    const epoch = projectEpoch.current;
    seek(at);
    await withBusy("Reading source frame", async () => {
      const still = await io.freezeSourceFrame(asset, source);
      if (projectEpoch.current !== epoch) return;
      const sampled = sliceClip(item, offset, 1 / project.fps);
      const hold: Clip = {
        ...sampled, id: uid(), assetId: still.id, label: still.name, source: 0, rate: 1, length: 2,
        keys: [], volume: 0, fadeIn: 0, fadeOut: 0, transition: undefined,
      };
      commitRoot((root) => changeTimeline(root, activeAddress, (current) => {
        if (!current.clips.some(({ id }) => id === item.id) || current.tracks.find(({ id }) => id === lane.id)?.locked) return current;
        return placeSourceOnTrack({ ...current, assets: [...current.assets, still] }, hold, false);
      }));
      setClipSelection(hold.id);
      setNotice("Freeze frame added. Drag its end to adjust the hold.");
    });
  }

  async function reverseClipPlayback(item: Clip) {
    if (!io.desktop || busy || activeJob) return;
    const asset = project.assets.find(({ id }) => id === item.assetId);
    if (!asset || asset.kind === "image" || missingMedia.has(asset.path)) return;
    const ids = linkedSelection(project, new Set([item.id]));
    const candidates = project.clips.filter((clip) => ids.has(clip.id));
    const span = item.length * item.rate;
    const locked = new Set(project.tracks.filter((track) => track.locked).map((track) => track.id));
    if (candidates.some((clip) => locked.has(clip.trackId) || clip.assetId !== asset.id ||
        Math.abs(clip.source - item.source) > 0.00001 || Math.abs(clip.length * clip.rate - span) > 0.00001)) {
      setNotice("Unlock the linked tracks and use matching source ranges, or unlink the clips before reversing.");
      return;
    }
    const epoch = projectEpoch.current;
    const reversed = asset.reversedFrom;
    const original = project.assets.find(({ id }) => id === reversed?.assetId);
    if (reversed && (!original || missingMedia.has(original.path))) {
      setNotice("Relink the original source to restore forward playback.");
      return;
    }
    const originalStart = reversed ? reversed.start + Math.max(0, reversed.duration - item.source - span) : 0;
    setPlaying(false);
    const replace = (derived: Asset) => commit((current) => {
      const stillEditable = candidates.every((previous) => current.clips.some((clip) =>
        clip.id === previous.id && clip.assetId === previous.assetId && clip.source === previous.source &&
        clip.length === previous.length && clip.rate === previous.rate && clip.trackId === previous.trackId &&
        !current.tracks.find((track) => track.id === clip.trackId)?.locked));
      if (!stillEditable) return current;
      return {
        ...current,
        assets: current.assets.some(({ id }) => id === derived.id) ? current.assets : [...current.assets, derived],
        clips: current.clips.map((clip) => ids.has(clip.id) ? { ...clip, assetId: derived.id, source: originalStart } : clip),
      };
    });
    if (original) {
      replace(original);
      return;
    }
    await withBusy("Reversing source range", async () => {
      const derived = await io.reverseMediaRange(asset, item.source, Math.min(span, asset.duration - item.source));
      if (projectEpoch.current === epoch) replace(derived);
    });
  }

  async function stabilizeSelected(item: Clip, asset: Asset, radius: number, crop: number, skew: number, autoSkew: boolean, smoothing?: number, zoom?: boolean) {
    if (busy || activeJob) return;
    const epoch = projectEpoch.current;
    const span = Math.min(item.length * item.rate, asset.duration - item.source);
    await withBusy("Stabilizing selected video", async () => {
      const derived = await io.stabilizeClip(asset, item.source, span, radius, crop, skew, autoSkew, smoothing, zoom);
      if (projectEpoch.current !== epoch) return;
      commitRoot((root) => changeTimeline(root, activeAddress, (current) => {
        if (!current.clips.some((clip) => clip.id === item.id && clip.assetId === item.assetId && clip.source === item.source &&
            clip.rate === item.rate && clip.length === item.length) || current.tracks.find(({ id }) => id === item.trackId)?.locked) return current;
        return { ...current, assets: [...current.assets, derived],
          clips: current.clips.map((clip) => clip.id === item.id ? { ...clip, source: 0, assetId: derived.id } : clip) };
      }));
      setDialog(null);
      setNotice("Stabilized video added to the timeline and media bin.");
    });
  }

  function openRoomReduction() {
    setPlaying(false);
    setNotice("");
    setDialog("room-reduction");
  }

  async function reduceSelectedRoom(item: Clip, asset: Asset, strength: number, decay: number) {
    if (busy || activeJob) return;
    const epoch = projectEpoch.current;
    const span = Math.min(item.length * item.rate, asset.duration - item.source);
    await withBusy("Reducing room reverb", async () => {
      const derived = await io.reduceRoomAudio(asset, item.source, span, strength, decay);
      if (projectEpoch.current !== epoch) return;
      const current = timelineView(latestProject.current, activeAddress);
      const target = current.clips.find(({ id }) => id === item.id);
      if (!target || target.source !== item.source || target.assetId !== item.assetId || target.length !== item.length
          || target.rate !== item.rate || !current.tracks.some(({ id, kind, locked }) => id === target.trackId && kind === "audio" && !locked)) {
        setNotice("The selected audio changed during processing. Select the clip again to apply room reduction.");
        return;
      }
      commitRoot((root) => changeTimeline(root, activeAddress, (view) => ({ ...view, assets: [...view.assets, derived],
        clips: view.clips.map((clip) => clip.id === item.id ? { ...clip, source: 0, assetId: derived.id } : clip) })));
      setDialog(null);
      setNotice("Room-reduced audio added to the timeline and media bin.");
    });
  }

  async function tidyAndSync() {
    if (!io.desktop || busy || activeJob) return;
    const asset = (item: Clip) => project.assets.find(({ id }) => id === item.assetId);
    const selected = project.clips.filter(({ id }) => selectedIds.has(id));
    const picture = selected.find((item) => item.rate === 1 && asset(item)?.audio &&
      project.tracks.find(({ id }) => id === item.trackId)?.kind === "video");
    const takes = selected.filter((item) => item.rate === 1 && !item.linkId && !item.transition && asset(item)?.audio &&
      project.tracks.some(({ id, kind, locked }) => id === item.trackId && kind === "audio" && !locked));
    if (!picture || !takes.length) {
      setNotice("Select a video with reference audio and one or more unlocked audio takes.");
      return;
    }
    const source = (item: Clip) => ({ path: asset(item)!.path, start: item.source, duration: item.length });
    const stamp = projectEpoch.current;
    setPlaying(false);
    await withBusy("Aligning selected sound to picture", async () => {
      const positions = new Map<string, number>();
      for (const take of takes) {
        try {
          const aligned = await io.alignAudio(source(picture), source(take));
          const start = roundTime(picture.start + aligned.offset, project.fps);
          const occupied = project.clips.some((other) => other.id !== take.id && other.trackId === take.trackId &&
            (positions.get(other.id) ?? other.start) < start + take.length - 0.00001 &&
            (positions.get(other.id) ?? other.start) + other.length > start + 0.00001);
          if (start >= 0 && !occupied) positions.set(take.id, start);
        } catch {
          // A take can be unrelated to the reference. Leave it in place.
        }
      }
      if (projectEpoch.current !== stamp) return;
      commit((timeline) => {
        if (!timeline.clips.includes(picture) || takes.some((take) => !timeline.clips.includes(take))) return timeline;
        return tidyTimeline({ ...timeline, clips: timeline.clips.map((item) =>
          positions.has(item.id) ? { ...item, start: positions.get(item.id)! } : item) });
      });
      setNotice(positions.size ? `Aligned ${positions.size} of ${takes.length} takes and tidied the timeline.`
        : "Tidied the timeline. No selected audio takes could be safely aligned.");
    });
  }

  function openRecorder(kind: CaptureKind) {
    if (!io.desktop || busy) return;
    voiceStart.current = roundTime(position.current, project.fps);
    captureKind.current = kind;
    seek(voiceStart.current);
    setDialog("voice-over");
  }

  function placeRecording(asset: Asset, destination: CapturePlacement, role?: Clip["audioRole"]) {
    const id = uid();
    commit((p) => {
      const assets = p.assets.some(({ id }) => id === asset.id) ? p.assets : [...p.assets, asset];
      const timeline = assets === p.assets ? p : { ...p, assets };
      if (destination.bin) return timeline;
      const kind = asset.kind === "audio" ? "audio" : "video";
      const start = Math.max(0, roundTime(destination.start, p.fps));
      const available = Math.min(asset.duration, destination.punch ? destination.punch.end - start : Infinity);
      const length = Math.floor(available * p.fps + .00001) / p.fps;
      if (length < 1 / p.fps - .00001) return timeline;
      const existing = p.tracks.find(({ id, locked }) => id === destination.trackId && !locked);
      const free = existing?.kind === kind && (destination.punch || !p.clips.some((clip) =>
        clip.trackId === existing.id && clip.start < start + length - .00001 && endOf(clip) > start + .00001));
      const { layer, tracks } = free
        ? { layer: existing, tracks: p.tracks } : newLayer(p, kind, kind === "audio" ? "bottom" : p.tracks[0]?.id ?? "bottom");
      const take = { ...newClip(layer, start, asset), id, length,
        audioRole: kind === "audio" ? role ?? "dialogue" as const : undefined };
      if (destination.punch && free) return placeSourceOnTrack({ ...timeline, tracks }, take, true);
      return { ...timeline, tracks, clips: [...timeline.clips, take] };
    });
    setMediaSelected(asset.id);
    setTab(asset.kind === "audio" ? "Audio" : "Media");
    if (!destination.bin && asset.duration + .00001 >= 1 / project.fps) setClipSelection(id);
  }

  async function saveCapture(recording: Blob, kind: CaptureKind, destination: CapturePlacement) {
    const epoch = projectEpoch.current;
    const asset = await io.saveRecording(recording, kind);
    if (epoch !== projectEpoch.current) return;
    placeRecording(asset, destination);
  }

  function addStockAudio(sound: Sound, at: number, trackId = "", fit?: number, center = false) {
    if (!io.desktop || busy) return;
    const duration = fit ?? sound.duration;
    const key = `${sound.id}/${duration.toFixed(6)}`;
    const existing = project.assets.find((asset) => asset.stockSound === key && !missingMedia.has(asset.path));
    const epoch = projectEpoch.current;
    const start = center ? Math.max(0, at - (sound.kind === "effect" ? duration / 2 : 0)) : at;
    void withBusy("Preparing library audio", async () => {
      const asset = existing ?? await (async () => {
        const wav = await new Promise<ArrayBuffer>((resolve, reject) => {
          const worker = new Worker(new URL("./stock-sound-worker.ts", import.meta.url), { type: "module" });
          worker.onmessage = ({ data }) => {
            worker.terminate();
            if (data.wav instanceof ArrayBuffer) resolve(data.wav);
            else reject(new Error(data.error ?? "Could not create this library sound."));
          };
          worker.onerror = () => { worker.terminate(); reject(new Error("Could not create this library sound.")); };
          worker.postMessage({ id: sound.id, duration });
        });
        return io.saveStockAudio(wav, sound.name, key);
      })();
      if (epoch === projectEpoch.current) placeRecording(asset, { bin: false, trackId, start },
        sound.kind === "effect" ? "effects" : "music");
    });
  }

  function playPunch(range?: EditRange) {
    if (!range) {
      transitionPreviewEnd.current = null;
      setPlaying(false);
      return;
    }
    seek(range.start);
    setShuttleRate(1);
    transitionPreviewEnd.current = range.end;
    setPlaying(true);
  }

  function detachAudio(item: Clip) {
    const asset = project.assets.find(({ id }) => id === item.assetId);
    const track = project.tracks.find(({ id }) => id === item.trackId);
    if (!asset?.audio || track?.kind !== "video" || track.locked || item.volume <= 0) return;
    const { tracks, layer } = newLayer(project, "audio", "bottom");
    const linkId = item.linkId ?? uid();
    const audio = { ...newClip(layer, item.start, asset), linkId, label: `${item.label} · Audio`,
      source: item.source, length: item.length, rate: item.rate, volume: item.volume,
      fadeIn: item.fadeIn, fadeOut: item.fadeOut };
    commit((p) => ({ ...p, tracks,
      clips: [...p.clips.map((clip) => clip.id === item.id ? { ...clip, volume: 0, linkId } : clip), audio] }));
    setClipSelection(audio.id);
    setPanel("Audio");
  }

  async function extractAudio(item: Clip) {
    const asset = project.assets.find(({ id }) => id === item.assetId);
    if (!io.desktop || activeJob || !asset?.audio) return;
    const track = createTrack("audio");
    const excerpt = { ...newClip(track, 0, asset), source: item.source, length: item.length, rate: item.rate };
    const snapshot: Project = {
      ...project, name: `${item.label} - Audio`, assets: [asset], tracks: [track], clips: [excerpt],
      markers: [], sequences: [], rangeIn: null, rangeOut: null,
    };
    await withBusy("Extracting source audio", async () => {
      const job = await io.startExport(snapshot, "high", undefined, "wav");
      if (job) setDialog("jobs");
    });
  }

  function split(all = false) {
    const at = playing ? samplePlayback.current?.(performance.now()) ?? position.current : position.current;
    const result = splitAt(project, roundTime(at, project.fps), all ? undefined : selectedIds);
    if (!result.right.length) return;
    commit(() => result.project);
    setSelection(result.right);
    setTransitionSelected(null);
  }
  function closeSelectedGaps() {
    const next = tidyTimeline(project, false);
    if (next === project) {
      setNotice("No selected gap can close without shifting locked clips.");
      return;
    }
    commit(() => next);
    setGapSelection(false);
  }
  function remove(id?: string) {
    if (!id && !selectedIds.size && selectedGaps.length) {
      closeSelectedGaps();
      return;
    }
    const targets = id ? new Set([id]) : selectedIds;
    if (!targets.size) return;
    commit((p) => deleteClips(p, targets, ripple));
    setClipSelection(null);
  }
  function updateClipLinks(link: boolean) {
    try {
      const next = setClipLinks(project, selectedIds, link);
      commit(() => next);
    } catch (error) { setNotice(errorMessage(error)); }
  }
  function selectedBundle(): ClipBundle {
    const tracks = project.tracks.filter((track) => !track.locked);
    const savedTracks = new Set(tracks.map(({ id }) => id));
    const clips = project.clips.filter((item) => selectedIds.has(item.id) && savedTracks.has(item.trackId));
    return { tracks, clips, assets: clipboardMedia(clips, project.assets) };
  }
  function copySelection() {
    const asset = mediaSelected ? project.assets.find(({ id }) => id === mediaSelected) : undefined;
    if (asset) {
      const track = createTrack(asset.kind === "audio" ? "audio" : "video", 1);
      const clips = [{ ...newClip(track, 0, asset), length: asset.duration || 4 }];
      clipboard.current = { clips, tracks: [track], assets: clipboardMedia(clips, project.assets) };
      setNotice("Copied media.");
      return;
    }
    const items = selectedBundle();
    if (items.clips.length) {
      clipboard.current = items;
      setNotice(`Copied ${items.clips.length} clip(s).`);
    }
  }
  function cutSelection() {
    const bundle = selectedBundle();
    if (!bundle.clips.length) return;
    clipboard.current = bundle;
    const ids = new Set(bundle.clips.map(({ id }) => id));
    commit((p) => ({ ...p, clips: p.clips.filter((item) => !ids.has(item.id)) }));
    setClipSelection(null);
    setNotice(`Cut ${ids.size} clip(s).`);
  }
  function pasteClips(bundle = clipboard.current, at = position.current) {
    if (!bundle?.clips.length) return;
    const { assets, clips } = resolveClipboardMedia(project, bundle, uid);
    const { tracks, added } = insertClips(project, { ...bundle, clips }, roundTime(at, project.fps), uid);
    commit((p) => ({ ...p, tracks, assets, clips: [...p.clips, ...added] }));
    setClipSelection(added.at(-1)?.id ?? null);
    setSelection(added.map((item) => item.id));
  }
  function duplicate() {
    const bundle = selectedBundle();
    if (bundle.clips.length) pasteClips(bundle, durationOf(bundle));
  }
  function deleteTrack() {
    if (!editingTrack || editingTrack.locked) return;
    commit((p) => ({
      ...p,
      tracks: p.tracks.filter((track) => track.id !== editingTrack.id),
      clips: p.clips.filter((item) => item.trackId !== editingTrack.id),
    }));
    setClipSelection(null);
    setDialog(null);
  }
  function addEffect(presetId: string, look = false, target?: string) {
    setHoveredPreset(undefined);
    const kind = look ? "filter" : "effect";
    const recipe = presets.recipe(kind, presetId);
    const id = presetId === "none" && look ? "none" : recipe?.operation;
    if (!id) return;
    if (!look) setChosenEffect(presetId);
    const raster = frameType(id);
    const ids = target ? new Set([target]) : selectedIds;
    if (id === "e252") {
      const titleTracks = new Set(project.tracks.filter((track) => track.kind === "text" && !track.locked).map((track) => track.id));
      const titles = new Set(project.clips.filter((clip) => ids.has(clip.id) && titleTracks.has(clip.trackId)).map((clip) => clip.id));
      const animation = { id:"x116", options:{ depth:43 } };
      if (titles.size) {
        commit((p) => ({ ...p, clips: p.clips.map((clip) =>
          titles.has(clip.id) ? { ...clip, textVisual: { ...clip.textVisual, animation } } : clip) }));
      } else {
        const at = project.clips.find((item)=>ids.has(item.id))?.start ?? time;
        placeOverlay("text",at,{label:"3D Text",text:"3D TEXT",color:"#f3cb91",fontSize:11,textVisual:{animation}});
      }
      setPanel("Motion");
      return;
    }
    const items = project.clips.filter((item) => {
      const lane = project.tracks.find((track) => track.id === item.trackId);
      return (
        ids.has(item.id) &&
        lane &&
        !lane.locked &&
        ((lane.kind === "video" && item.assetId) ||
          (!look && !raster && lane.kind === "effect"))
      );
    });
    if (!items.length) {
      if (raster) {
        setNotice("Select a video or image clip, or drop the effect onto it.");
      } else if (!look) {
        const entry = presets.find(kind, presetId);
        if (entry)
          placeOverlay("effect", time, { label: entry.name, effects: [id], length: recipe?.duration });
      } else
        setNotice(
          "Select a video or image clip, or drop the filter onto it.",
        );
      return;
    }
    const targets = new Set(items.map((item) => item.id));
    commit((p) => ({
      ...p,
      clips: p.clips.map((c) =>
        !targets.has(c.id)
          ? c
          : look
            ? { ...c, ...applyClipLook(c, id) }
            : c.effects.includes(id)
              ? c
              : { ...c, effects: [...c.effects, id] },
      ),
    }));
    if (target) setClipSelection(target);
    setPanel("Color");
  }

  const selectedItems = project.clips.filter((item) =>
    selectedIds.has(item.id),
  );
  const canCompound =
    selectedItems.length >= 1 &&
    selectedItems.every((item) => {
      const lane = project.tracks.find((track) => track.id === item.trackId);
      return Boolean(lane && !lane.locked);
    });

  function makeCompound() {
    if (!canCompound) return;
    const included = new Set(selectedItems.map((item) => item.trackId));
    const layers = project.tracks.filter((lane) => included.has(lane.id));
    const visual = layers.find((lane) => lane.kind === "video" || lane.kind === "text" || lane.kind === "effect");
    const at = Math.min(...selectedItems.map((item) => item.start));
    const length = Math.max(...selectedItems.map(endOf)) - at;
    const { layer, tracks } = newLayer(
      project,
      visual ? "video" : "audio",
      (visual ?? layers[0]).id,
    );
    layer.name = "Compound";
    const grouped = {
      ...newClip(layer, at),
      label: "Compound clip",
      length,
      compound: {
        duration: length,
        tracks: layers,
        clips: selectedItems.map((item) => ({
          ...item,
          start: item.start - at,
          transition:
            item.transition && selectedIds.has(item.transition.from)
              ? item.transition
              : undefined,
        })),
      },
    };
    commit((p) => {
      const next = {
        ...p,
        tracks,
        clips: [
          ...p.clips.filter((item) => !selectedIds.has(item.id)),
          grouped,
        ],
      };
      return autoTracks ? clearVacatedTracks(p, next) : next;
    });
    setClipSelection(grouped.id);
  }

  function cameraInputs() {
    return project.clips.filter((item) => selectedIds.has(item.id) && !item.compound &&
      project.tracks.some((track) => track.id === item.trackId && track.kind === "video" && !track.locked) &&
      project.assets.some((asset) => asset.id === item.assetId && asset.kind === "video"));
  }

  function createMulticam(inputs: Clip[], offsets: number[]) {
    const { layer, tracks } = newLayer(project, "video", project.tracks.find(({ kind }) => kind === "video")?.id ?? "bottom");
    layer.name = "Multicam";
    const item = buildMulticam(inputs, offsets, layer, project.fps);
    const used = new Set(inputs.map(({ id }) => id));
    commit((current) => ({ ...current, tracks, clips: [...current.clips.filter(({ id }) => !used.has(id)), item] }));
    openMulticamItem(item);
  }

  function openMulticamItem(item: Clip) {
    setClipSelection(item.id);
    seek(item.start);
    setDialog("multicam-monitor");
  }

  function ungroup(item: Clip) {
    if (!item.compound) return;
    const parent = project.tracks.find((lane) => lane.id === item.trackId);
    if (!parent || parent.locked) return;
    const lanes = new Map(
      item.compound.tracks.map((lane) => [
        lane.id,
        {
          ...lane,
          id: uid(),
          hidden: lane.hidden || parent.hidden,
          muted: lane.muted || parent.muted,
        },
      ]),
    );
    const restored = item.compound.clips.flatMap((child) => {
      const lane = lanes.get(child.trackId);
      const from = Math.max(item.source, child.start),
        to = Math.min(item.source + item.length, endOf(child));
      if (!lane || to - from < 1 / 120) return [];
      return [
        {
          original: child.id,
          clip: {
            ...sliceClip(child, from - child.start, to - from),
            id: uid(),
            trackId: lane.id,
            start: item.start + (from - item.source),
          },
        },
      ];
    });
    const ids = new Map(
      restored.map(({ original, clip }) => [original, clip.id]),
    );
    const restoredClips = restored.map(({ clip }) => ({
      ...clip,
      transition:
        clip.transition && ids.has(clip.transition.from)
          ? {
              ...clip.transition,
              from: ids.get(clip.transition.from)!,
            }
          : undefined,
    }));
    commit((p) => {
      const clips = p.clips.filter((clip) => clip.id !== item.id);
      return {
        ...p,
        tracks: p.tracks.flatMap((lane) =>
          lane.id !== parent.id
            ? [lane]
            : [
                ...lanes.values(),
                ...(clips.some((clip) => clip.trackId === lane.id)
                  ? [lane]
                  : []),
              ],
        ),
        clips: [...clips, ...restoredClips],
      };
    });
    setClipSelection(restoredClips[0]?.id ?? null);
  }

  function moveToLayer(item: Clip, direction: number) {
    const index = project.tracks.findIndex(
      (lane) => lane.id === item.trackId,
    );
    const lane = project.tracks[index];
    if (!lane || lane.locked) return;
    const next = project.tracks[index + (direction < 0 ? -1 : 2)];
    changeClip(
      item,
      item,
      next?.id ?? (direction < 0 ? lane.id : "bottom"),
      true,
    );
    setClipSelection(item.id);
  }

  async function followCutPoint(clip: Clip) {
    const transition=clip.transition;
    const source=project.clips.find(({id})=>id===transition?.from);
    const asset=project.assets.find(({id})=>id===source?.assetId);
    const url=asset?.kind==="video" && io.mediaUrl(asset.path);
    const mode=cutScene(transition?.kind);
    if(!transition || !source || !url || busy || (mode!=="object" && mode!=="target")) return;
    const from=Math.max(0,source.length-Math.max(.55,transition.duration));
    const anchor=transition.scene?.anchor ?? [.5,.5];
    const probe={ ...source, start:source.start+from,length:source.length-from,
      keys:[], x:(anchor[0]-.5)*100,y:(anchor[1]-.5)*100,scale:100 };
    const epoch=projectEpoch.current;
    setPlaying(false);
    await withBusy("Tracking transition anchor",async ()=>{
      const result=await trackPoint(url,probe,source,project.width,project.height,project.fps);
      if(projectEpoch.current!==epoch) return;
      const keys=result.keys.map((key)=>({...key,at:key.at+from}));
      patchClip(clip.id,{transition:{ ...transition,scene:{...transition.scene,track:keys}}},false);
    });
  }

  function favoriteTransitionStyles() {
    return favorites.flatMap(({ kind, id }) => {
      if (kind !== "transition") return [];
      const recipe = presets.recipe(kind, id);
      if (!recipe?.operation || recipe.operation === "remove" || isEditorialCut(recipe.operation)) return [];
      return [{ kind: recipe.operation as CutTransition["kind"], duration: recipe.duration ?? 0.6 }];
    });
  }

  function targetedCut() {
    const pairs = cutPairs(project);
    const byId = new Map(project.clips.map((item) => [item.id, item]));
    const at = position.current;
    const cut = [...pairs].find(([, from]) => Math.abs(endOf(byId.get(from)!) - at) <= 1 / project.fps);
    return (transitionSelected && pairs.has(transitionSelected) ? transitionSelected : null)
      ?? (selected && pairs.has(selected) ? selected : cut?.[0]);
  }

  function quickAudioSplit(kind: "j" | "l") {
    const id = targetedCut();
    if (!id) { setNotice("Select a cut or move the playhead to it."); return; }
    applyTransition(id, kind === "j" ? "t004" : "t005");
  }

  function quickDissolve(cycle = false) {
    const id = targetedCut();
    if (!id) { setNotice("Select a cut or move the playhead to it."); return; }
    const choices = favoriteTransitionStyles();
    const index = choices.length ? (favoriteCut + Number(cycle)) % choices.length : 0;
    if (cycle) setFavoriteCut(index);
    const style = choices[index];
    applyTransition(id, style?.kind ?? "dissolve", style?.duration);
  }

  function changeFavorite(entry: PresetReference) {
    const existing = favorites.findIndex((item) => presetKey(item) === presetKey(entry));
    if (existing < 0 && favorites.length >= 10) { setNotice("Remove a favorite before pinning another preset."); return; }
    const next = existing < 0 ? [...favorites, { id: entry.id, kind: entry.kind }] : favorites.filter((_, index) => index !== existing);
    setFavorites(next);
    localStorage.setItem("cutlane.preset-favorites", JSON.stringify(next));
  }

  function activateFavorite(entry: PresetReference) {
    choosePreset(entry.kind, entry.id, () => {
      if (entry.kind === "text") addText(entry.id);
      else if (entry.kind === "animation" || entry.kind === "transition") transition(entry.id, entry.kind);
      else addEffect(entry.id, entry.kind === "filter");
    });
  }

  function applyBatchTransitions(styles: BatchCutStyle[]) {
    const result = applyCutPresets(project, selectedIds, styles);
    if (!result.count) { setNotice("Select adjacent clips on unlocked video tracks for batch transitions."); return; }
    comparePresetEdit(() => commit(() => result.project));
    setDialog(null);
    setNotice(`Updated ${result.count} ${result.count === 1 ? "cut" : "cuts"}.${result.skipped ? ` ${result.skipped} cuts lacked usable source handles or beats.` : ""}`);
  }

  function dissolveSelected() {
    const result = dissolveCuts(project, selectedIds);
    if (!result.count) {
      setNotice("Select adjacent clips on unlocked video tracks with enough room for a cross dissolve.");
      return;
    }
    comparePresetEdit(() => commit(() => result.project));
    setNotice(`Cross dissolve applied to ${result.count} ${result.count === 1 ? "cut" : "cuts"}.`);
  }

  function applyTransition(id: string, kind: CutTransition["kind"] | "remove", duration?: number) {
    try {
      const result = applyCutPreset(project, id, kind, duration);
      if (result.project === project) return;
      commit(() => result.project);
      setClipSelection(id);
      setTransitionSelected(kind === "remove" ? null : id);
      setPlaying(false);
      transitionPreviewEnd.current = null;
      position.current = result.at;
      setTime(result.at);
    } catch (error) { setNotice(errorMessage(error)); }
  }

  function applyMotion(id: QuickMotion) {
    const next = applyQuickMotion(project, selectedIds, id, position.current, snap);
    if (next === project) {
      setNotice(id === "kenBurns" ? "Select unlocked still images for Ken Burns." : "Select unlocked video or image clips for this preset.");
      return;
    }
    comparePresetEdit(() => commit(() => next));
    setPanel("Motion");
  }

  function applyEditorMotion(options: MotionRecipeOptions) {
    const eligible = new Set(project.tracks.filter((lane) => !lane.locked &&
      (lane.kind === "video" || lane.kind === "text")).map((lane) => lane.id));
    if (!project.clips.some((clip) => selectedIds.has(clip.id) && eligible.has(clip.trackId))) {
      setNotice("Select at least one unlocked picture, title or shape.");
      return;
    }
    comparePresetEdit(() => commit((current) => ({ ...current, clips: current.clips.map((clip) =>
      selectedIds.has(clip.id) && eligible.has(clip.trackId) ? applyMotionRecipe(clip, options) : clip) })));
    setDialog(null);
    setPanel("Motion");
  }

  function transition(preset: string, kind: "animation" | "transition", target?: string) {
    const recipe = presets.recipe(kind, preset);
    if (!recipe) return;
    if (kind === "animation") {
      const tracks = new Set(project.tracks.filter((lane) => lane.kind === "video" && !lane.locked).map((lane) => lane.id));
      const items = project.clips.filter((clip) => !!clip.assetId && tracks.has(clip.trackId) &&
        (target ? clip.id === target : selectedIds.has(clip.id)));
      const item = items.find((clip) => clip.id === selected) ?? items[0];
      if (!item) {
        setNotice("Select an unlocked video or image clip, or drag the animation onto it.");
        return;
      }
      const profile = clipMotionProfile(recipe.operation);
      const points = profile?.phase === "hit" && snap ? projectHitPoints(project) : [];
      const delayFor = (clip: Clip) => profile?.phase === "hit"
        ? hitDelay(clip, profile.duration, position.current, project.fps, points) : 0;
      const changes = new Map(items.map((clip) => {
        const length = Math.min(recipe.duration, clip.length / 2);
        const zoom = recipe.style === "zoom";
        if (!profile || !recipe.operation) return [clip.id, {
          ...(recipe.enter && { visualFadeIn: zoom ? undefined : length, zoomIn: zoom ? length : undefined }),
          ...(recipe.exit && { visualFadeOut: zoom ? undefined : length, zoomOut: zoom ? length : undefined }),
        }] as const;
        const id = recipe.operation;
        const stack = clip.motions ?? [];
        const existing = stack.find((motion) => motion.id === id);
        const slot = profile.phase;
        const delay = delayFor(clip);
        const others = stack.filter((motion) => motion.id !== id &&
          (slot === "hit" || clipMotionProfile(motion.id)?.phase !== slot));
        return [clip.id, {
          motions: [...others, slot === "hit" ? { ...existing, id, delay } : existing ?? { id, delay }],
          ...(slot === "enter" ? { visualFadeIn: undefined, zoomIn: undefined } : {}),
          ...(slot === "exit" ? { visualFadeOut: undefined, zoomOut: undefined } : {}),
        }] as const;
      }));
      const delay = delayFor(item);
      commit((p) => ({ ...p, clips: p.clips.map((clip) =>
        changes.has(clip.id) ? { ...clip, ...changes.get(clip.id) } : clip) }));
      if (target || items.length === 1) setClipSelection(item.id);
      setPanel("Motion");
      seek(profile ? item.start + (profile.phase === "exit" ? Math.max(0, item.length - profile.duration * .65)
        : delay + Math.min(profile.duration * .42, item.length * .5))
        : recipe.enter ? item.start : endOf(item) - Math.min(recipe.duration, item.length / 2));
      return;
    }
    if (!target && !transitionSelected && selectedIds.size > 1 && recipe.operation && recipe.operation !== "remove") {
      applyBatchTransitions([{ kind: recipe.operation as CutTransition["kind"], duration: recipe.duration }]);
      return;
    }
    const item = project.clips.find((clip) => clip.id === (target ?? selected));
    const track = project.tracks.find((lane) => lane.id === item?.trackId);
    if (!item || track?.locked || !item.assetId || track?.kind !== "video") {
      setNotice("Click the plus at a shared cut or drag a transition onto it.");
      return;
    }
    const pairs = cutPairs(project);
    const next = [...pairs].find(([, from]) => from === item.id)?.[0];
    applyTransition(target ?? transitionSelected ?? (pairs.has(item.id) ? item.id : next ?? item.id),
      recipe.operation as CutTransition["kind"] | "remove", recipe.duration);
  }

  function toggleVolumeKey() {
    if (!clip || isLocked || !pluginAsset?.audio) return;
    if (time < clip.start || time > endOf(clip)) {
      setNotice("Move the playhead inside the selected audio clip.");
      return;
    }
    const points = clip.audioAutomation?.gain ?? [];
    const at = gainKeyTime(time - clip.start, clip.length, project.fps);
    const existing = gainKeyAt(points, at);
    const gain = existing ? points.filter((point) => point !== existing) :
      editGainKey(points, at, readEnvelope(points, at, 100), clip.length, project.fps);
    if (gain !== points) patchClip(clip.id, { audioAutomation: { ...clip.audioAutomation, gain } }, false);
    setAudioEnvelope("gain");
  }

  function toggleKey(channel?: KeyChannel) {
    if (!clip || isLocked) return;
    const exactTime = roundTime(time - clip.start, project.fps);
    const beat = snap && time >= clip.start && time < endOf(clip) ? project.markers?.reduce<Marker | undefined>((best, item) =>
      item.kind && item.at >= clip.start && item.at < endOf(clip) &&
      Math.abs(item.at - time) < (best ? Math.abs(best.at - time) : Math.min(.12, 10 / pps)) ? item : best, undefined) : undefined;
    const at = clip.keys.some(({ at }) => Math.abs(at - exactTime) < .0001) || !beat ? exactTime : roundTime(beat.at - clip.start, project.fps);
    if (beat && at !== exactTime) seek(beat.at);
    if (at < 0 || at >= clip.length) {
      setNotice("Move the playhead inside the selected clip.");
      return;
    }
    const exact = clip.keys.find((key) => Math.abs(key.at - at) < 0.0001);
    const remaining = clip.keys.filter(
      (key) => Math.abs(key.at - at) >= 0.0001,
    );
    let replacement = exact ? { ...exact } : { at };
    if (channel) {
      if (typeof replacement[channel] === "number")
        delete replacement[channel];
      else replacement[channel] = poseAt(clip, at)[channel];
    } else replacement = exact ? { at } : poseAt(clip, at);
    patchSelected({
      keys: (Object.keys(replacement).length > 1
        ? [...remaining, replacement]
        : remaining
      ).sort((a, b) => a.at - b.at),
    });
  }

  function nudgeSelection(frames: number) {
    if (!selectedIds.size) return;
    commit((current) => nudgeClips(current, selectedIds, nudgeMode, frames));
  }

  function trimAtPlayhead(head: boolean) {
    if (!clip || isLocked) return;
    const at = roundTime(time - clip.start, project.fps);
    if (at < 1 / project.fps || clip.length - at < 1 / project.fps) return;
    changeClip(
      clip,
      head ? sliceClip(clip, at, clip.length - at) : sliceClip(clip, 0, at),
    );
  }

  function fitTimeline() {
    const text = document.querySelector(".timeline-scroll");
    if (text)
      setPps(
        clamp(
          (text.clientWidth - 142) / Math.max(10, duration + 1),
          0.15,
          260,
        ),
      );
  }

  function jumpKey(direction: number) {
    if (!clip) return;
    const relative = time - clip.start;
    const next =
      direction < 0
        ? [...clip.keys].reverse().find((key) => key.at < relative - 0.001)
        : clip.keys.find((key) => key.at > relative + 0.001);
    if (next) seek(clip.start + next.at);
  }

  async function buildProxy(request: Asset, automatic = false) {
    if (!io.desktop || request.kind === "image" || proxyBuilding) return;
    const epoch = projectEpoch.current;
    proxyRequests.current.add(request.path);
    setProxyBuilding(request.name);
    try {
      const result = await io.createProxy(request);
      if (epoch !== projectEpoch.current || !result.proxy) return;
      commitRoot((root) => {
        if (!root.assets.some((asset) => asset.id === request.id && asset.path === request.path && !asset.proxy)) return root;
        return { ...root, assets: root.assets.map((asset) =>
          asset.id === request.id && asset.path === request.path ? { ...asset, proxy: result.proxy } : asset) };
      });
      if (!automatic) setNotice(`Proxy ready for ${request.name}`);
    } catch (error) {
      if (epoch === projectEpoch.current) setNotice(`Could not create a proxy for ${request.name}. ${errorMessage(error)}`);
      throw error;
    } finally {
      setProxyBuilding("");
    }
  }

  function queueProxy(request: Asset, automatic = false) {
    if (!io.desktop || request.kind === "image" || request.proxy) return;
    const id = `proxy/${request.id}`;
    if (queuedRunning === id) return;
    proxyRequests.current.add(request.path);
    setExportQueue((queue) => queue.some((item) => item.id === id) ? queue : [...queue, {
      id, name: `Preview proxy · ${request.name}`, epoch: projectEpoch.current, local: true,
      run: () => buildProxy(request, automatic),
    }]);
  }

  function optimizeMedia() {
    const request = selectedAsset;
    if (!io.desktop || busy || proxyBuilding || request?.kind !== "video" || request.alphaVideo) return;
    const epoch = projectEpoch.current;
    void withBusy("Transcoding optimized media", async () => {
      const result = await io.createOptimizedMedia(request);
      if (epoch !== projectEpoch.current || !result.optimized) return;
      commitRoot((root) => ({ ...root, assets: root.assets.map((asset) =>
        asset.id === request.id && asset.path === request.path ? { ...asset, optimized: result.optimized } : asset) }));
      setQuality("Optimized");
      setNotice(`Optimized media ready for ${request.name}.`);
    });
  }

  function proxy() {
    if (selectedAsset) queueProxy(selectedAsset);
  }
  function minimumSourceDuration(assetId: string) {
    return Math.max(requiredSourceDuration(rootProject.clips, assetId),
      ...(rootProject.sequences ?? []).map((timeline) => requiredSourceDuration(timeline.clips, assetId)));
  }

  function relinkMediaFolder() {
    const missing = rootProject.assets.filter(({ path }) => missingMedia.has(path));
    if (!missing.length || busy) return;
    const epoch = projectEpoch.current;
    void withBusy("Relinking the media folder", async () => {
      const linked = await io.relinkFolder(missing.map((asset) => ({ asset, minimum: minimumSourceDuration(asset.id) })));
      if (!linked.length || epoch !== projectEpoch.current) return;
      const byId = new Map(linked.map((asset) => [asset.id, asset]));
      commitRoot((root) => ({ ...root, assets: root.assets.map((asset) => byId.get(asset.id) ?? asset) }));
      setNotice(`Relinked ${linked.length} of ${missing.length} missing files.`);
    });
  }

  function relink() {
    if (!selectedAsset) return;
    void withBusy("Relinking media", async () => {
      if (!io.desktop)
        throw new Error("Relink media in the Cutlane desktop app.");
      const minimum = Math.max(
        requiredSourceDuration(rootProject.clips, selectedAsset.id),
        ...(rootProject.sequences ?? []).map((timeline) =>
          requiredSourceDuration(timeline.clips, selectedAsset.id),
        ),
      );
      const asset = await io.relinkAsset(selectedAsset, minimum);
      if (asset)
        commit((p) => ({
          ...p,
          assets: p.assets.map((a) => (a.id === asset.id ? asset : a)),
        }));
    });
  }
  function shuttle(direction: -1 | 1) {
    if (!duration) return;
    if (showingSource) setViewerMode("program");
    if (direction > 0) resumePreviewAudio();
    transitionPreviewEnd.current = null;
    const at = position.current;
    const first = loopStart ?? 0;
    const last = loopEnd ?? duration;
    if (at < first || at >= last || (direction < 0 && at <= first)) {
      setPosition(direction < 0 ? Math.max(first, last - 1 / project.fps) : first);
    }
    const speed = playing && Math.sign(shuttleRate) === direction ? Math.min(8, Math.abs(shuttleRate) * 2) : 1;
    setShuttleRate(speed * direction);
    setPlayback(true);
  }

  function editSource(mode: "insert" | "overwrite") {
    const ok = showingSource ? Boolean(sourceEdit.current?.(mode)) : false;
    if (!ok) setNotice("Open media in the Player Source tab and choose an unlocked track.");
  }

  function togglePlay() {
    transitionPreviewEnd.current = null;
    if (duration <= 0) return;
    if (!playing && showingSource) setViewerMode("program");
    if (!playing) resumePreviewAudio();
    if (
      !playing &&
      loopStart !== undefined &&
      loopEnd !== undefined &&
      (time < loopStart || time >= loopEnd)
    ) {
      position.current = loopStart;
      setTime(loopStart);
    } else if (!playing && time >= duration - 0.001) {
      position.current = 0;
      setTime(0);
    }
    setPlaying(!playing);
  }
  function handleTransportPlay() {
    if (showingSource && sourceAsset?.kind !== "image") {
      sourcePlaybackRef.current?.togglePlay();
      return;
    }
    togglePlay();
  }
  function handleTransportShuttle(direction: -1 | 1) {
    if (showingSource && sourceAsset?.kind !== "image") {
      sourcePlaybackRef.current?.shuttle(direction);
      return;
    }
    shuttle(direction);
  }
  function handleTransportStop() {
    if (showingSource && sourceAsset?.kind !== "image") {
      sourcePlaybackRef.current?.pause();
      return;
    }
    setPlaying(false);
  }
  function togglePreviewColorPicker() {
    if (pickingChroma) {
      setColorPickClip(null);
      return;
    }
    if (!clip?.chromaKey || isLocked) return;
    if (project.tracks.find((track) => track.id === clip.trackId)?.hidden) {
      setNotice("Show the clip's track to sample a color in the preview.");
      return;
    }
    transitionPreviewEnd.current = null;
    setPlaying(false);
    if (time < clip.start || time >= endOf(clip)) seek(clip.start);
    setColorPickClip(clip.id);
  }

  function choosePreviewColor(color: string) {
    if (!pickingChroma || !clip?.chromaKey) return;
    patchClip(clip.id, { chromaKey: { ...clip.chromaKey, color } }, false);
    setColorPickClip(null);
  }

  function beginReframe(ratio: "portrait" | "square" | "subject-mask" | "point-mask" | "point-repair") {
    if (!canReframe || !clip || busy) return;
    setColorPickClip(null);
    seek(clip.start);
    setReframePick({ clip: clip.id, ratio });
    if (ratio === "point-mask") setNotice("Click a distinct detail inside the subject in the Player.");
    if (ratio === "point-repair") setNotice("Click the object to remove. First use downloads the 199 MB local repair model.");
  }

  function sampleReframe(x: number, y: number) {
    if (!clip || !reframeAsset || !reframePick) return;
    const ratio = reframePick.ratio;
    const url = io.mediaUrl(ratio === "subject-mask" && reframeAsset.alphaVideo ? reframeAsset.path :
      reframeAsset.proxy ?? reframeAsset.path);
    if (!url) { setNotice("The selected video is unavailable."); return; }
    const item = clip, original = rootProject;
    let point: { x: number; y: number };
    try {
      point = reframeSourcePoint(item, reframeAsset, project.width, project.height, x, y);
    } catch (error) { setNotice(errorMessage(error)); return; }
    setReframePick(undefined);
    const source = { ...item, x: 0, y: 0, scale: 100, rotation: 0, fit: "contain" as const,
      flipX: false, flipY: false, zoomIn: undefined, zoomOut: undefined, keys: [] };
    const tracker = { ...source, ...point };
    void withBusy("Following the subject", async () => {
      if (ratio === "point-mask" || ratio === "point-repair") {
        const { segmentPoint } = await import("./point-segmentation");
        const control = new AbortController();
        faceScan.current = control;
        try {
          setBusy("Finding the subject with the local model");
          const { brush, columns, rows } = await segmentPoint(reframeAsset, item, project.fps, point, control.signal);
          if (ratio === "point-repair") {
            setBusy("Generating a clean plate with local LaMa");
            const { createPictureSession, repairPicture } = await import("./onnx-picture-models");
            const { readModelFrames } = await import("./local-picture-models");
            const model = await createPictureSession("repair");
            let plate: Blob | undefined;
            try {
              await readModelFrames(reframeAsset, item, project.fps, [0], control.signal, async (frame) => {
                const image = await repairPicture(model, frame, brush, columns, rows);
                plate = await new Promise<Blob | undefined>((resolve) => image.toBlob((file) => resolve(file ?? undefined), "image/png"));
              }, 768);
            } finally {
              await model.release();
            }
            control.signal.throwIfAborted();
            if (!plate) throw new Error("The model did not produce a usable clean plate.");
            setBusy("Tracking the repair region");
            const tracked = await trackPoint(url, tracker, source, reframeAsset.width, reframeAsset.height, project.fps)
              .catch(() => ({ keys: [{ at: 0, ...point }], covered: false }));
            control.signal.throwIfAborted();
            const asset = await io.saveRepairPlate(await plate.arrayBuffer());
            control.signal.throwIfAborted();
            applyAssistedEffect(original, item, "point-repair", { asset: asset.id, brush, track: tracked.keys,
              x: .5 + point.x / 100, y: .5 + point.y / 100,
              options: { aspect: reframeAsset.width / reframeAsset.height, fit: item.fit, columns, rows },
            }, asset);
            setNotice(tracked.covered ? "The generated clean plate follows the selected object. Review the shot for camera movement."
              : "The clean plate holds after the last tracked frame. Review the rest of the shot.");
            return;
          }
          setBusy("Tracking the selected subject");
          const tracked = await trackPoint(url, tracker, source, reframeAsset.width, reframeAsset.height, project.fps)
            .catch(() => ({ keys: [{ at: 0, ...point }], covered: false }));
          control.signal.throwIfAborted();
          applyAssistedEffect(original, item, "point-mask", {
            x: .5 + point.x / 100, y: .5 + point.y / 100, brush, track: tracked.keys,
            options: { aspect: reframeAsset.width / reframeAsset.height, fit: item.fit, columns, rows },
          });
          setNotice(tracked.covered ? "The selected subject is masked and tracked." :
            "The mask holds after the last tracked frame. Check the rest of the shot before exporting.");
        } catch (error) {
          if (!control.signal.aborted) throw error;
          setNotice("Subject analysis canceled.");
        } finally {
          if (faceScan.current === control) faceScan.current = undefined;
        }
        return;
      }
      const tracked = await trackPoint(url, tracker, source, reframeAsset.width, reframeAsset.height, project.fps);
      if (ratio === "subject-mask") {
        if (latestProject.current !== original) {
          setNotice("Project changed. Pick a new point to isolate a subject.");
          return;
        }
        const id = "subject-isolation";
        commitRoot((root) => root !== original ? root : changeTimeline(root, activeAddress, (timeline) => ({
          ...timeline, clips: timeline.clips.map((candidate) => candidate !== item ? candidate : {
            ...candidate, effects: [id, ...candidate.effects.filter((effect) => effect !== id)],
            frameInputs: { ...candidate.frameInputs, [id]: {
              track: tracked.keys, options: { aspect: reframeAsset.width / reframeAsset.height, fit: item.fit },
            } },
          }),
        })));
        setNotice(tracked.covered ? "Tracked the selected cutout subject." : "The mask holds its position after the last tracked frame.");
        return;
      }
      applyReframe(original, activeAddress, item, reframeAsset, tracked.keys, ratio, tracked.covered);
    });
  }

  function applyAssistedEffect(original: Project, item: Clip, id: string, input: AssistedFrameInput, asset?: Asset) {
    if (latestProject.current !== original) throw new Error("The project changed during analysis. Select the clip again.");
    commitRoot((root) => root !== original ? root : changeTimeline(root, activeAddress, (timeline) => ({
      ...timeline, assets: asset ? [...timeline.assets, asset] : timeline.assets,
      clips: timeline.clips.map((candidate) => candidate !== item ? candidate : {
        ...candidate, effects: [...candidate.effects.filter((effect) => effect !== id), id],
        frameInputs: { ...candidate.frameInputs, [id]: input },
      }),
    })));
    setInspectorPanel("Color");
  }

  function analyzeClipFaces(effect: "eye-contact" | "face-obscure" | "screen-obscure" | "plate-obscure" | "portrait" | "square") {
    if (!clip || !pluginAsset || isLocked || busy || !pluginAsset.width || !pluginAsset.height) return;
    const item = clip, asset = pluginAsset, original = latestProject.current;
    setPlaying(false);
    audioPreviewHub.pause();
    const control = new AbortController();
    faceScan.current = control;
    void withBusy("Preparing the local face model", async () => {
      try {
        const privacy = effect === "screen-obscure" ? "screens" : effect === "plate-obscure" ? "plates" : undefined;
        const { tracks, interval } = privacy
          ? await (await import("./privacy-scan")).scanPrivacy(asset, item, project.fps, privacy, control.signal, setBusy)
          : await (await import("./scan-faces")).scanFaces(asset, item, project.fps, control.signal, setBusy, effect === "face-obscure");
        control.signal.throwIfAborted();
        if (!tracks.length) throw new Error(`No trackable ${privacy ?? "faces"} were found in this clip.`);
        if (effect === "portrait" || effect === "square") {
          const keys = speakerKeys(tracks);
          if (!keys.length) throw new Error("Could not find a speaker to follow.");
          applyReframe(original, activeAddress, item, asset, keys, effect, keys.at(-1)!.at + interval >= item.length);
          return;
        }
        const eyes = effect === "eye-contact";
        const regions = tracks.map((track) => faceRows(track, eyes));
        if (eyes && !regions.some((track) => track.some((row) => row.length > 1)))
          throw new Error("No unobstructed eyes were found for correction.");
        applyAssistedEffect(original, item, effect, {
          amount: eyes ? .7 : .85, regions, options: {
            gap: interval * 2.2, aspect: asset.width / asset.height, fit: item.fit, still: asset.kind === "image",
            cropX: item.sourceCrop?.horizontal ?? 0, cropY: item.sourceCrop?.vertical ?? 0,
          },
        });
        setNotice(eyes ? "Eye contact corrected. Adjust the strength in Color." :
          `Blur added. Review the whole clip for ${privacy ?? "faces"} the scan missed.`);
      } catch (error) {
        if (!control.signal.aborted) throw error;
        setNotice("Face analysis canceled.");
      } finally {
        if (faceScan.current === control) faceScan.current = undefined;
      }
    });
  }

  function autoReframeCutout(ratio: "portrait" | "square") {
    if (!canReframe || !clip || !reframeAsset || clip.retimeCurve || busy ||
        (!reframeAsset.alphaVideo && !clip.chromaKey)) return;
    const item = clip, original = rootProject, asset = reframeAsset;
    setPlaying(false);
    setColorPickClip(null);
    setReframePick(undefined);
    void withBusy("Following the cutout", async () => {
      const tracked = await trackCutoutForReframe(asset, item, project.fps);
      applyReframe(original, activeAddress, item, asset, tracked.keys, ratio, tracked.covered);
    });
  }

  function applyReframe(original: Project, address: TimelineAddress, item: Clip, asset: Asset, keys: Key[],
      ratio: "portrait" | "square", covered: boolean) {
    if (latestProject.current !== original) {
      setNotice("Project changed. Select the subject again to reframe.");
      return;
    }
    const { width, height } = exportVariants[ratio];
    const framed = reframeClip(item, asset, keys, width, height);
    const entry = { id: uid(), action: `Reframed shot to ${ratio === "portrait" ? "9:16" : "1:1"}`, clip: item.label };
    commitRoot((root) => root !== original ? root : ({
      ...changeTimeline(root, address, (timeline) => ({
        ...timeline, width, height, matchFirstClip: undefined,
        clips: timeline.clips.map((candidate) => candidate === item ? framed : candidate),
      })),
      automationEdits: [...(root.automationEdits ?? []), entry],
    }));
    setNotice(covered ? entry.action : "The framing holds outside the tracked range.");
  }

  function openVisualScan(mode: ScanMode) {
    if (!canScanVideo || !clip) return;
    const address = timelineKey(activeAddress);
    setVisualDraft((draft) => draft?.clip === clip && draft.address === address && draft.mode === mode ? draft : { clip, address, mode });
    setPlaying(false);
    setDialog("visual-analysis");
  }

  function followSelectedMask() {
    if (!clip || !mask || pluginAsset?.kind !== "video" || isLocked || busy) return;
    const url = io.mediaUrl(pluginAsset.proxy ?? pluginAsset.optimized ?? pluginAsset.path);
    if (!url) { setNotice("The mask source is unavailable."); return; }
    const epoch = projectEpoch.current;
    const current = latestProject.current;
    const from = clamp(roundTime(position.current - clip.start, project.fps), 0, Math.max(0, clip.length - 2 / project.fps));
    const cell = clip.layoutCell;
    setPlaying(false);
    void withBusy("Following the mask plane", async () => {
      const tracked = await trackMaskPlane(url, clip, mask, project.width * (cell?.width ?? 100) / 100,
        project.height * (cell?.height ?? 100) / 100, project.fps, from);
      if (epoch !== projectEpoch.current || current !== latestProject.current) throw new Error("The project changed. Track the selected mask again.");
      patchClip(clip.id, { masks: clip.masks?.map((item) => item.id === mask.id ? tracked : item) }, false);
      setPanel("Mask");
      setNotice("Mask tracking keyframes added. Edit mask handles at any frame to correct the track.");
    });
  }

  function openCornerPin() {
    setPlaying(false);
    setNotice("");
    if (clip && (time < clip.start || time >= endOf(clip))) seek(clip.start);
    setDialog("corner-pin");
  }

  async function trackPinnedClip(item: Clip, plate: Clip, corners: Quad, at: number) {
    const source = project.assets.find(({ id }) => id === plate.assetId);
    const url = io.mediaUrl(source?.proxy || source?.optimized || source?.path);
    if (!url || busy) return;
    const snapshot = latestProject.current;
    await withBusy("Tracking screen corners", async () => {
      const keys = await followCornerPin(url, item, plate, corners, project.width, project.height, project.fps, at);
      if (latestProject.current !== snapshot) throw new Error("The timeline changed during tracking. Set the corners again.");
      patchClip(item.id, { cornerPin: [...(item.cornerPin ?? []).filter((key) => key.at < at), ...keys],
        fit: "stretch", plane: undefined }, false);
      setNotice(`Added ${keys.length} corner pin keyframes. Scrub the timeline to inspect the result.`);
    });
  }

  function scanVisuals(threshold: number) {
    if (!visualDraft || !pluginAsset || !canScanVideo || visualDraft.running || visualDraft.clip !== clip) return;
    const id = uid();
    const { source, length, rate } = visualDraft.clip;
    setVisualDraft({ ...visualDraft, id, running: true, error: undefined, result: undefined });
    const seconds = Math.min(length * rate, pluginAsset.duration - source);
    setExportQueue((items) => [...items, { id, name: `Analyze ${pluginAsset.name}`, epoch: projectEpoch.current,
      run: () => io.startVisualScan(id, pluginAsset, source, seconds, threshold, visualDraft.mode),
      cleanup: (error) => setVisualDraft((draft) => draft?.id === id ? { ...draft, running: false, error } : draft),
    }]);
  }

  function indexSourceSpeech(assets: Asset[]) {
    if (!io.desktop || speechIndex.current || !assets.length) return;
    const id = uid();
    const preferences = readSpeechPreferences();
    speechIndex.current = { id, epoch: projectEpoch.current, paths: new Map(assets.map((asset) => [asset.id, asset.path])), results: new Map(), dictionary: preferences.dictionary };
    setIndexNotice("");
    setSpeechIndexId(id);
    setExportQueue((items) => [...items, { id, name: `Index speech in ${assets.length} media files`, epoch: projectEpoch.current,
      run: () => io.startSpeechIndex(id, assets.map((asset) => ({
        ...asset, transcript: undefined, transcriptWords: undefined, peaks: undefined, beats: undefined, signal: undefined,
      })), preferences.language || undefined), cleanup: (error) => {
        if (speechIndex.current?.id !== id) return;
        speechIndex.current = undefined;
        setSpeechIndexId(undefined);
        setIndexNotice(error);
      },
    }]);
  }

  function redactSpeech(item: Clip, matches: WordMatch[], bleep: boolean) {
    if (busy || !matches.length) return;
    const snapshot = rootProject;
    const ranges = redactionRanges(matches);
    void withBusy("Preparing speech redaction", async () => {
      muteWordRanges(item, ranges);
      let tone: Asset | undefined;
      if (bleep && io.desktop) {
        const duration = Math.ceil(Math.max(1, ...ranges.map(({ start, end }) => end - start)));
        if (duration > 60) throw new Error("Select shorter phrases for one bleep.");
        const key = `word-bleep/${duration}`;
        tone = rootProject.assets.find((asset) => asset.stockSound === key && !missingMedia.has(asset.path));
        tone ??= await io.saveStockAudio(stockWav({
          id: "word-bleep", name: "Speech bleep", duration, kind: "effect", mood: "Clean", genre: "UI", seed: 1,
        }), "Speech bleep", key);
      }
      if (latestProject.current !== snapshot) throw new Error("The project changed. Select the words again.");
      const entry = { id: uid(), action: `${bleep ? "Bleeped" : "Muted"} ${matches.length} speech matches`, clip: item.label };
      commitRoot((root) => {
        if (root !== snapshot) return root;
        const next = changeTimeline(root, activeAddress, (timeline) => applyWordRedaction(timeline, item.id, ranges, tone));
        return next === root ? root : { ...next, automationEdits: [...(next.automationEdits ?? []), entry] };
      });
      setDialog(null);
    });
  }

  function dubCaptions(captions: Clip[], voice: DubVoice, cues: DubCue[], signal: AbortSignal) {
    if (busy) return;
    const snapshot = latestProject.current;
    const epoch = projectEpoch.current;
    void withBusy("Generating caption dub", async () => {
      const assets = await io.renderCaptionDub(voice.name, cues).catch((error: unknown) => {
        if (signal.aborted) return;
        throw error;
      });
      if (signal.aborted || !assets) return;
      if (projectEpoch.current !== epoch || latestProject.current !== snapshot) {
        throw new Error("The project changed. Select the captions and generate again.");
      }
      const next = changeTimeline(snapshot, activeAddress, (timeline) => addCaptionDub(timeline, captions, assets, voice));
      commitRoot((root) => root === snapshot ? next : root);
      setDialog(null);
      setNotice(`Added a dub track with ${assets.length} ${assets.length === 1 ? "cue" : "cues"}.`);
    });
  }

  function addAssembledTimelines(sequences: Sequence[], action: string) {
    const entries = sequences.map((sequence) => ({ id: uid(), action, clip: sequence.name }));
    commitRoot((root) => ({ ...root, sequences: [...(root.sequences ?? []), ...sequences],
      automationEdits: [...(root.automationEdits ?? []), ...entries] }));
    switchTimeline({ sequence: sequences[0].id, path: [] });
    setNotice(`${action}. Use Undo to remove ${sequences.length === 1 ? "the new timeline" : "the new timelines"}.`);
  }

  function createTranscriptRoughCut(edits: TranscriptEdit[], name: string) {
    addAssembledTimelines([buildTranscriptSequence(rootProject, edits, name)], "Assembled a transcript rough cut");
  }

  function findSpeechTarget(): { targetClip: Clip; targetAsset: Asset } | undefined {
    const ordered = [
      ...(clip ? [clip] : []),
      ...project.clips.filter((item) => item.id !== clip?.id && time >= item.start && time < endOf(item)),
      ...project.clips.filter((item) => item.id !== clip?.id),
    ];
    for (const candidate of ordered) {
      const lane = project.tracks.find((track) => track.id === candidate.trackId);
      const asset = candidate.assetId ? project.assets.find((entry) => entry.id === candidate.assetId) : undefined;
      if (
        lane && !lane.locked && asset?.audio && !missingMedia.has(asset.path) &&
        candidate.length * candidate.rate >= 0.05 && candidate.length * candidate.rate <= 1800
      ) {
        return { targetClip: candidate, targetAsset: asset };
      }
    }
    return undefined;
  }

  function openSpeech(initialTab: SpeechScan = "pauses") {
    const found = findSpeechTarget();
    if (!found || !io.desktop) {
      setNotice("Select an unlocked local clip with audio, up to 30 minutes long.");
      return;
    }
    const { targetClip } = found;
    if (clip !== targetClip) setClipSelection(targetClip.id);
    const key = timelineKey(activeAddress);
    setSpeech((draft) =>
      draft?.clip === targetClip && draft.address === key
        ? { ...draft, initialTab }
        : { clip: targetClip, address: key, initialTab },
    );
    setPlaying(false);
    setDialog("speech");
  }

  function generateAutoCaptions() {
    if (!io.desktop) {
      setNotice("Open Cutlane desktop to generate auto captions, or import an SRT/VTT file here.");
      return;
    }
    const preferences = readSpeechPreferences("whisper-auto");
    const found = findSpeechTarget();
    if (!found) {
      setNotice("Select an unlocked local audio or video clip (up to 30 minutes) to generate auto captions.");
      return;
    }
    if (activeJob || pluginJobs.current.size) {
      setNotice("Finish or cancel the running background job first.");
      return;
    }
    const { targetClip, targetAsset } = found;
    if (clip !== targetClip) setClipSelection(targetClip.id);
    const id = uid();
    const length = Math.min(targetClip.length * targetClip.rate, targetAsset.duration - targetClip.source);
    const job: PluginJob = {
      id,
      address: activeAddress,
      epoch: projectEpoch.current,
      anchor: targetClip.start,
      clip: targetClip,
    };
    transcriptJobs.current.set(id, {
      epoch: projectEpoch.current,
      asset: targetAsset,
      start: targetClip.source,
      length,
      dictionary: preferences.dictionary,
    });
    pluginJobs.current.set(id, job);
    const uiJob: Job = { id, name: `Auto captions · ${targetClip.label}`, state: "running", progress: 0 };
    setAutoCaptionId(id);
    setJobs((items) => [uiJob, ...items].slice(0, 15));
    setNotice(`Generating auto captions for ${targetClip.label}…`);
    void io.startCaptions(id, targetAsset, targetClip.source, length, false, preferences.language || undefined).catch((error) => {
      transcriptJobs.current.delete(id);
      pluginJobs.current.delete(id);
      setPluginJob(id, { state: "failed", detail: errorMessage(error) });
      setNotice(errorMessage(error));
    });
  }

  function tightenSelectedTalkingHead() {
    if (!clip || !canTranscribe || pluginAsset?.kind !== "video" || missingMedia.has(pluginAsset.path) || talkingHeadJobs.current.size) return;
    const id = uid();
    const epoch = projectEpoch.current;
    const seconds = Math.min(clip.length * clip.rate, pluginAsset.duration - clip.source);
    talkingHeadJobs.current.set(id, { root: rootProject, address: activeAddress, clip, epoch });
    setPlaying(false);
    setNotice("Scanning the selected clip for pauses.");
    setExportQueue((items) => [...items, { id, name: `Tighten ${pluginAsset.name}`, epoch,
      run: () => io.startPauseScan(id, pluginAsset, clip.source, seconds, -36, .45 * clip.rate),
      cleanup: (error) => { if (talkingHeadJobs.current.delete(id)) setNotice(error); },
    }]);
  }

  function scanSpeech(mode: SpeechScan, threshold: number, minimum: number) {
    if (!speech || speech.running || speech.clip !== clip || !canTranscribe || !pluginAsset) return;
    const id = uid();
    const seconds = Math.min(speech.clip.length * speech.clip.rate, pluginAsset.duration - speech.clip.source);
    const total = mode === "pauses" ? minimum * speech.clip.rate : minimum;
    const preferences = readSpeechPreferences();
    speechJobs.current.add(id);
    if (mode === "transcript")
      transcriptJobs.current.set(id, { epoch: projectEpoch.current, asset: pluginAsset, start: speech.clip.source, length: seconds, dictionary: preferences.dictionary });
    setSpeech({ ...speech, id, running: mode, error: undefined,
      pauses: mode === "pauses" ? undefined : speech.pauses, captions: mode === "transcript" ? undefined : speech.captions });
    setExportQueue((items) => [...items, { id, name: `${mode === "pauses" ? "Scan pauses in" : "Transcribe"} ${pluginAsset.name}`,
      epoch: projectEpoch.current,
      run: () => mode === "pauses" ? io.startPauseScan(id, pluginAsset, speech.clip.source, seconds, threshold, total)
        : io.startCaptions(id, pluginAsset, speech.clip.source, seconds, true, preferences.language || undefined),
      cleanup: (error) => {
        speechJobs.current.delete(id);
        transcriptJobs.current.delete(id);
        setSpeech((draft) => draft?.id === id ? { ...draft, running: undefined, error } : draft);
      },
    }]);
  }

  function previewSpeech(range: EditRange) {
    if (!speech || speech.clip !== clip) return;
    const start = speech.clip.start + Math.max(0, range.start);
    const end = Math.min(endOf(speech.clip), speech.clip.start + range.end);
    if (end <= start) return;
    setPosition(start);
    transitionPreviewEnd.current = end;
    setPlaying(true);
  }

  function applySpeech(action: string, edit: (project: Project, clip: Clip) => Project) {
    if (!speech || !clip || clip !== speech.clip || speech.address !== timelineKey(activeAddress) || isLocked) return;
    try {
      const updated = edit(project, clip);
      if (updated === project) throw new Error("The selected changes need at least one timeline frame.");
      const entry = { id: uid(), action, clip: clip.label };
      commitRoot((root) => ({
        ...changeTimeline(root, activeAddress, () => updated),
        automationEdits: [...(root.automationEdits ?? []), entry],
      }));
      setSpeech(undefined);
      setDialog(null);
      seek(clip.start);
      setNotice(`${action}. Use Undo to restore the previous edit.`);
    } catch (error) {
      setSpeech({ ...speech, error: errorMessage(error) });
    }
  }

  function replaceBackground(item: Clip, asset: Asset, choice: BackgroundChoice, matchLight: boolean) {
    if (busy || isLocked || activeJob) return;
    const original = project.assets.find(({ id }) => id === asset.originalAssetId) ?? asset;
    const snapshot = rootProject;
    void withBusy("Preparing replacement background", async () => {
      let balance: ReturnType<typeof freshGrade> | undefined;
      const picture = choice.kind === "media" ? project.assets.find(({ id }) => id === choice.assetId) : undefined;
      if (choice.kind === "media" && (!picture || missingMedia.has(picture.path))) throw new Error("Choose available replacement media.");
      if (choice.kind === "media" && picture?.kind === "video") {
        const seconds = picture.initialRange ? picture.initialRange.end - picture.initialRange.start : picture.duration;
        if (seconds < 1 / project.fps || item.length / seconds > 250) throw new Error("Choose a longer background video for this clip.");
      }
      if (matchLight && choice.kind !== "blur") {
        const time = item.start + item.length * .5;
        const shot = await captureGradeStill({ ...item, grades: (item.grades ?? []).filter(({ id }) => id !== cutoutBalanceId) }, asset, project.fps, time);
        let target: number[];
        if (choice.kind === "color") {
          target = [1, 3, 5].map((offset) => parseInt(choice.color.slice(offset, offset + 2), 16) / 255);
        } else {
          const reference = newClip(createTrack("video"), 0, picture);
          target = (await captureGradeStill(reference, picture!, project.fps, reference.length * .5)).levels.map((band) => band[1]);
        }
        balance = freshGrade(cutoutBalanceId);
        balance.lift = target.map((value, channel) => clamp((value - shot.levels[channel][1]) * .13, -.075, .075)) as typeof balance.lift;
      }
      if (latestProject.current !== snapshot) throw new Error("The project changed during background preparation. Try again.");
      const replacement = { choice, balance };
      if (!asset.originalAssetId && !asset.alphaVideo && !item.chromaKey) {
        startBackgroundRemoval(item, asset, replacement);
        return;
      }
      commit((timeline) => replaceCutoutBackdrop(timeline, item, original, replacement));
    });
  }

  function startBackgroundRemoval(item: Clip, asset: Asset, replacement?: BackgroundPlacement) {
    if (!io.desktop || activeJob || isLocked) return;
    const id = uid();
    cutoutRequests.current.set(id, {
      clip: item.id, asset: asset.id, address: activeAddress, epoch: projectEpoch.current, replacement,
    });
    const name = `Remove background · ${asset.name}`;
    setCutoutForClip((current) => ({ ...current, [item.id]: id }));
    const added: Job = { id, name, state: "running", progress: 0 };
    setJobs((items) => [added, ...items].slice(0, 15));
    void io.startCutout(id, asset).catch((error) => {
      cutoutRequests.current.delete(id);
      setJobs((items) => items.map((job) => job.id === id
        ? { ...job, state: "failed", detail: errorMessage(error) } : job));
    });
  }

  function setPluginJob(id: string, delta: Partial<Job>) {
    setJobs((items) => items.map((job) => job.id === id ? { ...job, ...delta } : job));
  }

  function finishCaptionJob(id: string, outcome: Pick<Job, "state" | "progress" | "detail">) {
    if (captionJobOutcomes.current.size >= 40) {
      const oldest = captionJobOutcomes.current.keys().next().value;
      if (oldest !== undefined) captionJobOutcomes.current.delete(oldest);
    }
    captionJobOutcomes.current.set(id, outcome);
    setPluginJob(id, outcome);
  }

  function applyPluginCaptions(id: string, captions: Caption[]) {
    const job = pluginJobs.current.get(id);
    pluginJobs.current.delete(id);
    job?.worker?.terminate();
    if (!job || job.epoch !== projectEpoch.current) {
      if (job) finishCaptionJob(id, { state: "canceled", progress: 0, detail: "Project changed" });
      return;
    }
    const plan = insertPluginCaptions(latestProject.current, job, captions);
    if (plan.status === "added") {
      commitRoot((root) => {
        const committed = insertPluginCaptions(root, job, captions);
        return committed.status === "added" ? committed.root : root;
      });
      const unit = plan.added === 1 ? "caption" : "captions";
      if (job.worker) {
        finishCaptionJob(id, { state: "done", progress: 1, detail: `${plan.added} ${unit} parsed` });
      } else {
        finishCaptionJob(id, { state: "done", progress: 1, detail: `${plan.added} ${unit} added` });
        setNotice(`Added ${plan.added} timed ${unit} to the timeline.`);
      }
      return;
    }
    if (plan.status === "invalidated") {
      finishCaptionJob(id, {
        state: "canceled",
        progress: 0,
        detail: job.worker ? "0 captions parsed · clip/timeline edited" : "0 captions added · rerun Auto captions",
      });
      setNotice(
        job.worker
          ? "Added 0 captions because the clip or timeline changed. Rerun the caption import."
          : plan.reason,
      );
      return;
    }
    finishCaptionJob(id, {
      state: "done",
      progress: 1,
      detail: job.worker ? "0 captions parsed" : "0 captions added",
    });
    setNotice(
      job.worker
        ? "Added 0 captions to the timeline."
        : "Added 0 timed captions to the timeline (no speech cues fell within the clip). Rerun Auto captions if needed.",
    );
  }

  function stopJob(id: string) {
    const queued = exportQueue.find((item) => item.id === id);
    if (queued) {
      setExportQueue((items) => items.filter((entry) => entry.id !== id));
      if ("run" in queued) queued.cleanup?.("Task removed from the queue.");
      else void io.releaseExportDestination(id).catch((error) => setNotice(errorMessage(error)));
      return;
    }
    const job = pluginJobs.current.get(id);
    pluginJobs.current.delete(id);
    if (job?.worker) {
      job.worker.terminate();
      setPluginJob(id, { state: "canceled", progress: 0 });
      return;
    }
    void io.cancelJob(id).catch((error) => setNotice(errorMessage(error)));
  }

  function changePlugins(next: ReturnType<typeof loadPlugins>) {
    try {
      savePlugins(next);
      setPlugins(next);
      if (pluginPanel && !next.some(({ plugin, enabled }) => enabled && plugin === pluginPanel.plugin))
        setPluginPanel(undefined);
      for (const [id, job] of pluginJobs.current)
        if (job.plugin && !next.some(({ plugin, enabled }) => enabled && plugin === job.plugin)) stopJob(id);
    } catch (error) { setNotice(errorMessage(error)); }
  }

  function runPlugin(opened: OpenPluginPanel, action: PluginAction, input?: string) {
    if (!plugins.some(({ plugin, enabled }) => enabled && plugin === opened.plugin)) return;
    if (action.type === "timeline.marker") {
      const marker: Marker = {
        id: uid(), at: roundTime(time, project.fps), name: action.name, color: action.color,
      };
      commit((p) => ({ ...p, markers: [...(p.markers ?? []), marker].sort((a, b) => a.at - b.at) }));
      return;
    }
    if (activeJob || pluginJobs.current.size) return;
    const id = uid();
    const job: PluginJob = { id, plugin: opened.plugin, address: activeAddress, epoch: projectEpoch.current, anchor: time };
    const fail = (error: unknown) => {
      job.worker?.terminate();
      pluginJobs.current.delete(id);
      setPluginJob(id, { state: "failed", detail: errorMessage(error) });
    };
    if (action.type === "captions.transcribe") {
      if (!canTranscribe || !clip || !pluginAsset) return;
      job.clip = clip;
      const length = Math.min(clip.length * clip.rate, pluginAsset.duration - clip.source);
      const preferences = readSpeechPreferences();
      transcriptJobs.current.set(id, { epoch: projectEpoch.current, asset: pluginAsset, start: clip.source, length, dictionary: preferences.dictionary });
      void io.startCaptions(id, pluginAsset, clip.source, length, false, preferences.language || undefined).catch((error) => { transcriptJobs.current.delete(id); fail(error); });
    } else {
      if (!input) return;
      let worker: Worker;
      try { worker = new Worker(new URL("./caption-worker.ts", import.meta.url), { type: "module" }); }
      catch (error) { setNotice(errorMessage(error)); return; }
      job.worker = worker;
      worker.onmessage = ({ data }: MessageEvent<{ captions?: Caption[]; error?: string }>) => {
        if (data.captions) applyPluginCaptions(id, data.captions);
        else fail(data.error ?? "Could not parse captions.");
      };
      worker.onerror = () => fail("The caption import worker could not start.");
      worker.postMessage(input);
    }
    pluginJobs.current.set(id, job);
    setJobs((items) => [{ id, name: action.label, state: "running" as const, progress: 0 }, ...items].slice(0, 15));
  }

  function choosePreset(kind: PresetKind, id: string, apply: () => void) {
    setHoveredPreset(undefined);
    if (drag.preventDragClick()) return;
    if (presets.recipe(kind, id) || (id === "none" && kind === "filter")) {
      if (id !== "none") setPresetUsage((usage) => {
        const next = recordPresetUse(usage, { kind, id });
        localStorage.setItem("cutlane.preset-usage", JSON.stringify(next));
        return next;
      });
      comparePresetEdit(apply);
      return;
    }
    void presets.download(kind, id).then(() => {
      setNotice("Preset downloaded and ready to use.");
    }).catch((error) => setNotice(`Could not download the preset. ${errorMessage(error)}`));
  }

  function samplePreset(entry?: Preset) {
    if (!entry || playing) { setHoveredPreset(undefined); return; }
    const recipe = presets.recipe(entry.kind, entry.id);
    if (!recipe) return;
    const activeVideo =
      !clip && entry.kind !== "text" && entry.kind !== "transition"
        ? project.clips.find((candidate) => {
            if (candidate.compound) return false;
            const track = project.tracks.find((row) => row.id === candidate.trackId);
            return track?.kind === "video" && !track.locked && time >= candidate.start && time < endOf(candidate);
          })
        : undefined;
    const item = clip && !clip.compound ? clip : activeVideo;
    const layer = project.tracks.find((track) => track.id === item?.trackId);
    let at = item ? clamp(time, item.start, Math.max(item.start, endOf(item) - 1 / project.fps)) : time;
    let preview = project;
    let change: Partial<Clip> | undefined;
    if (entry.kind === "text") {
      const profile = titleAnimation(recipe.visual?.animation?.id);
      const local = profile ? profile.seconds * .5 : recipe.duration * .45;
      if (item && layer?.kind === "text" && recipe.visual?.animation) {
        change = { textVisual: { ...item.textVisual, ...recipe.visual } };
        at = item.start + Math.min(item.length * .98, local);
      } else {
        const track = { ...createTrack("text"), id: "preview-title-track" };
        const title = { ...newClip(track, at), id: "preview-title", text: recipe.sample, label: entry.name,
          fontSize: recipe.size ?? 8, color: recipe.color ?? "#ffffff", x: recipe.x ?? 0, y: recipe.y ?? 0,
          length: recipe.duration, textVisual: recipe.visual, textOutline: recipe.outline, textBox: recipe.box };
        preview = { ...project, tracks: [track, ...project.tracks], clips: [...project.clips, title] };
        at += Math.min(local, recipe.duration * .98);
      }
    } else if (item && entry.kind === "transition" && recipe.operation && recipe.operation !== "remove" && !isEditorialCut(recipe.operation)) {
      const pairs = cutPairs(project);
      const into = pairs.has(item.id) ? item.id : [...pairs].find(([, from]) => from === item.id)?.[0];
      const from = into && pairs.get(into);
      const incoming = project.clips.find(({ id }) => id === into);
      if (into && from && incoming) {
        preview = styleSelectedCuts(project, new Set([into, from]),
          [{ kind: recipe.operation as CutTransition["kind"], duration: recipe.duration }]).project;
        at = incoming.start;
      }
    } else if (item && layer?.kind === "video") {
      const id = recipe.operation;
      if (entry.kind === "filter" && id) change = applyClipLook(item, id);
      if (entry.kind === "effect" && id && !item.effects.includes(id)) change = { effects: [...item.effects, id] };
      if (entry.kind === "animation") {
        const profile = clipMotionProfile(id);
        if (id && profile) {
          change = { motions: [...(item.motions ?? []).filter((motion) => motion.id !== id &&
            (profile.phase === "hit" || clipMotionProfile(motion.id)?.phase !== profile.phase)), { id }] };
          at = item.start + (profile.phase === "exit" ? Math.max(0, item.length - profile.duration * .6)
            : Math.min(item.length * .9, profile.duration * .45));
        } else if (recipe.enter || recipe.exit) {
          const span = Math.min(recipe.duration, item.length / 2);
          change = recipe.style === "zoom" ? { zoomIn: recipe.enter ? span : undefined, zoomOut: recipe.exit ? span : undefined }
            : { visualFadeIn: recipe.enter ? span : undefined, visualFadeOut: recipe.exit ? span : undefined };
          at = item.start + (recipe.enter ? span / 2 : item.length - span / 2);
        }
      }
    }
    if (item && change) preview = { ...project, clips: project.clips.map((clip) => clip.id === item.id ? { ...clip, ...change } : clip) };
    setHoveredPreset(preview === project ? undefined : { preview, at, baseline: project });
  }

  async function prepareFrames(snapshot: Project, frames: import("./title-export").ExportStart, job = frames.id) {
    try {
      const { prepareExportTitles } = await import("./title-export");
      await prepareExportTitles(snapshot, frames);
    } catch (error) {
      void io.cancelJob(job).catch(() => {});
      setNotice(`Could not prepare preset frames. ${errorMessage(error)}`);
    }
  }

  async function exportDraft() {
    if (!io.desktop || !duration) return;
    await withBusy("Starting draft export", async () => {
      const size = (value: number) => Math.max(240, Math.round(value / 8) * 2);
      const snapshot = { ...project, width: size(project.width), height: size(project.height), name: `${project.name} - Draft` };
      const job = await io.startExport(snapshot, "fast", undefined, "h264");
      if (!job) return;
      setDialog("jobs");
      if (job.titles.length) void prepareFrames(snapshot, job);
    });
  }

  async function renderPreviewRange() {
    if (!io.desktop || busy || !duration) return;
    const first = range?.start ?? clamp(roundTime(position.current, project.fps), 0, Math.max(0, duration - 1 / project.fps));
    const span = { start: first, end: range?.end ?? Math.min(duration, first + 15) };
    if (span.end - span.start > 60 || span.end <= span.start) { setNotice("Mark a range of up to one minute to render a preview."); return; }
    const current = project;
    const epoch = projectEpoch.current;
    const scale = Math.max(240 / Math.min(project.width, project.height), Math.min(1, 640 / Math.max(project.width, project.height)));
    const size = (input: number) => Math.max(240, Math.round(input * scale / 2) * 2);
    await withBusy("Queuing preview render", async () => {
      const id = await io.reserveRenderCache();
      if (projectEpoch.current !== epoch) { await io.releaseExportDestination(id); return; }
      setRenderCache({ id, timeline: current, range: span });
      setExportQueue((queue) => [...queue, { id, name: "Render preview", epoch,
        run: async () => {
          const snapshot = { ...current, width: size(current.width), height: size(current.height) };
          const job = await io.startExport(snapshot, "fast", span, "h264", undefined, plainDelivery, id);
          if (!job) throw new Error("The preview render did not start.");
          if (job.titles.length) void prepareFrames(snapshot, job);
        },
        cleanup: (reason) => {
          void io.releaseExportDestination(id).catch(() => {});
          setRenderCache((item) => item?.id === id ? { ...item, error: reason } : item);
        },
      }]);
    });
  }

  function openExportDialog() {
    if (!duration) return;
    setNotice("");
    if ((exportScope === "selected" && !selectedIds.size) || (exportScope === "marked" && !range)) setExportScope("full");
    setDialog("export");
  }

  async function runDeliveryQc() {
    if (!io.desktop || activeJob || !exportSeconds || busy || invalidExportSize || qcMissing.length) return;
    await withBusy("Starting delivery proof", async () => {
      const source = exportSource;
      const { width, height } = outputSizes[0];
      const factor = Math.max(240 / Math.min(width, height), Math.min(1, 640 / Math.max(width, height)));
      const dimension = (value: number) => Math.max(240, Math.round(value * factor / 2) * 2);
      const snapshot = { ...source, width: dimension(width), height: dimension(height), fps: Number(exportFps) || source.fps };
      const id = await io.reserveQcProof();
      try {
        const job = await io.startExport(snapshot, "fast", markedExportRange, "h264", undefined,
          { ...plainDelivery, loudnessLufs: exportExtras.loudnessLufs, surround: exportExtras.surround }, id);
        if (!job) throw new Error("Could not start the delivery proof.");
        setQcProof({ id, start: markedExportRange?.start ?? 0, fps: snapshot.fps });
        if (job.titles.length) void prepareFrames(snapshot, job);
      } catch (error) {
        await io.releaseExportDestination(id).catch(() => {});
        throw error;
      }
    });
  }

  function thumbnailSource() {
    const at = position.current;
    const source = [...meterLayers].reverse().find(({ clip, track, from, to }) =>
      at >= from && at < to && !track.hidden && track.kind === "video" && project.assets.some((asset) =>
        asset.id === clip.assetId && asset.kind !== "audio" && !missingMedia.has(asset.path)));
    const asset = source && project.assets.find(({ id }) => id === source.clip.assetId);
    return asset && source ? { asset, clip: source.clip, at } : undefined;
  }

  async function makeThumbnails(options: ThumbnailOptions) {
    const source = thumbnailSource();
    if (!source || !io.desktop || busy) return;
    await withBusy("Preparing thumbnail options", async () => {
      const { asset, clip, at } = source;
      const sample = clamp(clip.source + (at - clip.start) * clip.rate, 0,
        Math.max(0, asset.duration - 1 / (asset.fps ?? project.fps)));
      const still = asset.kind === "image" ? asset : await io.freezeSourceFrame(asset, sample);
      const projects = thumbnailProjects(project, still, options);
      const reservations = await io.reserveExportList(projects.map((item) => item.name), "png");
      if (!reservations.length) return;
      setExportQueue((items) => [...items, ...reservations.map((reservation, index) => ({
        ...reservation, project: projects[index], format: "png" as const, quality: "high", extras: plainDelivery,
      }))]);
      setDialog("jobs");
    });
  }

  async function exportVideo(queue = false) {
    if (!io.desktop) {
      setNotice("Export from the Cutlane desktop app.");
      return;
    }
    if (exportMode !== "timelines" && exportKind !== "still" &&
        ((exportScope === "selected" && !exportSelection) || (exportScope === "marked" && !range))) {
      setNotice("Choose a valid export range.");
      return;
    }
    await withBusy("Starting export", async () => {
      if (invalidBitrate || invalidExportSize || invalidSizeLimit) return;
      const extras = { ...exportExtras, maxSizeBytes, hdrPq: !!exportExtras.hdrPq && ["av1", "hevc10"].includes(exportFormat), broadcastCaptions: exportExtras.broadcastCaptions &&
        ["prores", "prores4444", "dnxhr"].includes(exportFormat), broadcast708: exportExtras.broadcast708 && exportFormat === "h264" };
      if (exportMode === "timelines") {
        const snapshots: Project[] = [];
        for (const target of batchTimelines) {
          const root = target.version && projectPath ? (await io.openProjectVersion(projectPath, target.version)).project : rootProject;
          if (target.timeline && !root.sequences?.some((sequence) => sequence.id === target.timeline)) continue;
          const item = timelineView(root, { path: [], sequence: target.timeline || undefined });
          if (!durationOf(item)) throw new Error(`${target.name} has no clips to export.`);
          snapshots.push({ ...item, ...resolveExportSize(exportKind === "audio" ? "project" : exportSize, item, exportWidth, exportHeight),
            name: `${item.name} - ${target.name}`, fps: exportKind === "audio" ? item.fps : Number(exportFps) || item.fps });
        }
        if (!snapshots.length) throw new Error("Select one or more timelines or saved versions.");
        const reservations = await io.reserveExportList(snapshots.map((item) => item.name), exportFormat);
        if (!reservations.length) return;
        setExportQueue((items) => [...items, ...reservations.map((reservation, index) => ({
          ...reservation, project: snapshots[index], format: exportFormat,
          quality: exportQuality, bitrate: advancedBitrate, extras,
        }))]);
        setDialog("jobs");
        return;
      }
      const source = exportKind === "still" ? project : exportSelection ?? project;
      const snapshot = { ...source, fps: exportKind === "audio" || exportKind === "still" ? source.fps : Number(exportFps) || source.fps };
      const frame = 1 / snapshot.fps;
      const lastFrame = Math.max(0, Math.floor((duration + 0.000001) / frame) - 1);
      const stillAt = Math.min(Math.floor((position.current + 0.000001) / frame), lastFrame) * frame;
      const exportRange = exportKind === "still" ? { start: stillAt, end: stillAt + frame }
        : exportScope === "marked" ? range : undefined;
      if (exportMode === "stems") {
        if (await io.startStemExport(uid(), snapshot, stemRoleMode, exportRange)) setDialog("jobs");
        return;
      }
      if (exportMode === "batch") {
        if (!variants.length) return;
        const id = uid();
        batchProjects.current.set(id, snapshot);
        let started = false;
        try {
          started = await io.startBatchExport(id, snapshot, exportQuality, variants, exportScale === 0.5, exportRange, exportFormat, advancedBitrate, extras);
          if (started) setDialog("jobs");
        } finally {
          if (!started) batchProjects.current.delete(id);
        }
        return;
      }
      const resolution = resolveExportSize(exportKind === "audio" ? "project" : exportSize, snapshot, exportWidth, exportHeight);
      const exportProject = { ...snapshot, width: resolution.width, height: resolution.height };
      if (queue) {
        const reservation = await io.reserveExportDestination(exportProject.name, exportFormat);
        if (!reservation) return;
        setExportQueue((items) => [...items, { ...reservation, project: exportProject, format: exportFormat,
          quality: exportQuality, range: exportRange, bitrate: advancedBitrate, extras }]);
        setDialog("jobs");
        return;
      }
      const job = await io.startExport(exportProject, exportQuality, exportRange, exportFormat, advancedBitrate, extras);
      if (job) {
        setDialog("jobs");
        if (job.titles.length) void prepareFrames(exportProject, job);
      }
    });
  }

  async function measureLoudness(snapshot: Project, selectedRange?: EditRange) {
    if (!io.desktop || measuringLoudness || !durationOf(snapshot) || activeJob) return;
    setMeasuringLoudness(true);
    setLoudness(undefined);
    try {
      const report = await io.measureMixLoudness(snapshot, selectedRange);
      setLoudness({ project: snapshot, range: selectedRange, report });
    } catch (error) {
      setLoudness({ project: snapshot, range: selectedRange, error: errorMessage(error) });
    } finally { setMeasuringLoudness(false); }
  }
  function shortcutActions(): Record<keyof KeyMap, () => void> {
    return {
    play: handleTransportPlay,
    shuttleBack: () => handleTransportShuttle(-1),
    shuttleStop: handleTransportStop,
    shuttleForward: () => handleTransportShuttle(1),
    sourceInsert: () => editSource("insert"),
    sourceOverwrite: () => editSource("overwrite"),
    cut: cutSelection,
    selectForward: () => selectMatching((item) => item.start >= position.current - 0.00001),
    copy: copySelection,
    paste: () => pasteClips(),
    duplicate,
    selectAll: () => {
      setMediaSelected(null);
      setSelection(project.clips.map((item) => item.id));
    },
    compound: () =>
      canCompound
        ? makeCompound()
        : setNotice("Select at least one unlocked clip on the timeline."),
    split: () => split(),
    splitAll: () => split(true),
    commands: () => setDialog("commands"),
    timelineIndex: () => setDialog("timeline-index"),
    matchFrame,
    quickDissolve: () => quickDissolve(),
    jCut: () => quickAudioSplit("j"),
    lCut: () => quickAudioSplit("l"),
    cycleTransition: () => quickDissolve(true),
    goToTimecode: () => setDialog("timecode"),
    remove: () => remove(),
    undo,
    redo,
    newProject,
    importMedia,
    exportProject: openExportDialog,
    toggleRipple: () => setRipple((value) => !value),
    loopRange: () => { if (playbackRange) setLoopRange((value) => !value); },
    clearRange: () => { if (project.rangeIn != null || project.rangeOut != null) clearRange(); },
    save: () => save(),
    saveAs: () => save(true),
    open,
    previousFrame: () => seek(position.current - 1 / project.fps),
    nextFrame: () => seek(position.current + 1 / project.fps),
    previousSecond: () => seek(position.current - 1),
    nextSecond: () => seek(position.current + 1),
    previousFiveSeconds: () => seek(position.current - 5),
    nextFiveSeconds: () => seek(position.current + 5),
    previousCut: () => seek(cutTime(project, position.current, -1)),
    nextCut: () => seek(cutTime(project, position.current, 1)),
    nudgePrevious: () => nudgeSelection(-1),
    nudgeNext: () => nudgeSelection(1),
    nudgePreviousTen: () => nudgeSelection(-10),
    nudgeNextTen: () => nudgeSelection(10),
    nudgeMode: () => setNudgeMode((mode) => mode === "move" ? "head" : mode === "head" ? "tail" : "move"),
    previousKey: () => jumpKey(-1),
    nextKey: () => jumpKey(1),
    transformKey: () => toggleKey(),
    snapZoom: () => applyMotion("snap"),
    maskKey: () => {
      if (
        !clip ||
        !mask ||
        isLocked ||
        time < clip.start ||
        time >= endOf(clip)
      )
        return;
      const at = roundTime(time - clip.start, project.fps);
      patchSelected({
        masks: clip.masks?.map((item) =>
          item.id === mask.id ? toggleMaskKey(item, at) : item,
        ),
      });
    },
    trimStart: () => trimAtPlayhead(true),
    trimEnd: () => trimAtPlayhead(false),
    beginning: () => seek(0),
    end: () => seek(duration),
    fit: fitTimeline,
    marker: addMarker,
    previousMarker: () => jumpMarker(-1),
    nextMarker: () => jumpMarker(1),
    in: () => setRangePoint("rangeIn"),
    out: () => setRangePoint("rangeOut"),
    snap: () => setSnap((value) => !value),
    };
  }

  useEffect(() => {
    syncAssetTabScroll();
    const el = assetTabsRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncAssetTabScroll());
    observer.observe(el);
    return () => observer.disconnect();
  }, [home, syncAssetTabScroll, tab]);
  useEffect(() => {
    const clearPaneFocus = () => {
      tabKbdFocus.current = false;
      document
        .querySelectorAll<HTMLElement>("[data-editor-pane][data-kbd-focus]")
        .forEach((pane) => pane.removeAttribute("data-kbd-focus"));
    };
    window.addEventListener("pointerdown", clearPaneFocus, true);
    return () => window.removeEventListener("pointerdown", clearPaneFocus, true);
  }, []);
  useEffect(() => {
    const shouldHandleSpaceAsPlay = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== " " ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        dialog ||
        home ||
        studio ||
        mode === "Photo"
      )
        return false;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="spinbutton"], [role="combobox"]',
        )
      )
        return false;
      if (tabKbdFocus.current && target?.closest('button, a[href], [role="button"]')) return false;
      return true;
    };
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || studio) return;
      if (event.key === "Tab") tabKbdFocus.current = true;
      if (event.key === "F6" && !event.ctrlKey && !event.metaKey && !event.altKey && !dialog && !home && mode !== "Photo") {
        const panels = Array.from(document.querySelectorAll<HTMLElement>("[data-editor-pane]"))
          .filter((panel) => panel.getClientRects().length);
        if (!panels.length) return;
        const current = panels.findIndex((panel) => panel.contains(document.activeElement));
        const next = current < 0 ? event.shiftKey ? panels.length - 1 : 0
          : (current + (event.shiftKey ? -1 : 1) + panels.length) % panels.length;
        event.preventDefault();
        tabKbdFocus.current = true;
        panels.forEach((panel) => panel.removeAttribute("data-kbd-focus"));
        panels[next].setAttribute("data-kbd-focus", "true");
        panels[next].focus();
        return;
      }
      if (event.key === "Escape" && pickingReframe) {
        event.preventDefault();
        setReframePick(undefined);
        return;
      }
      if (event.key === "Escape" && pickingChroma) {
        event.preventDefault();
        setColorPickClip(null);
        return;
      }
      if (event.key === "Escape" && dialog) {
        if (!installingUpdate) cancelOpenDialog();
        return;
      }
      if (context && event.key === "Escape") {
        closeContext(true);
        return;
      }
      if (
        maskPath &&
        ["Backspace", "Enter", "Escape"].includes(event.key) &&
        !(
          event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLTextAreaElement
        )
      ) {
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLButtonElement
        )
          return;
        event.preventDefault();
        if (event.key === "Backspace") setMaskPath(maskPath.slice(0, -1));
        if (event.key === "Enter") finishMask();
        if (event.key === "Escape") setMaskPath(undefined);
        return;
      }
      if (
        (event.target instanceof HTMLElement &&
          ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) ||
        (event.target instanceof HTMLElement &&
          event.target.isContentEditable)
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "escape") {
        setDialog(null);
        setFileMenu(false);
        setTrackMenu(false);
        if (!dialog) setGapSelection(false);

        return;
      }
      if (dialog || mode === "Photo" || (event.key === " " && !shouldHandleSpaceAsPlay(event))) return;
      const combo = shortcutFor(event);
      if (home) {
        const start = combo === shortcuts.newProject ? newProject : combo === shortcuts.open ? open : undefined;
        if (start && !busy && !event.repeat) { event.preventDefault(); start(); }
        return;
      }
      const action = (Object.keys(shortcuts) as (keyof KeyMap)[]).find(
        (id) => shortcuts[id] === combo,
      );
      if (
        !action &&
        combo === "Ctrl+Y" &&
        shortcuts.redo === "Ctrl+Shift+Z"
      ) {
        event.preventDefault();
        redo();
        return;
      }
      if (!action && /^[0-9]$/.test(combo) && !event.repeat) {
        const favorite = favorites[combo === "0" ? 9 : Number(combo) - 1];
        if (favorite) { event.preventDefault(); activateFavorite(favorite); return; }
      }
      if (action) {
        event.preventDefault();
        if (
          !event.repeat ||
          action === "previousFrame" ||
          action === "nextFrame" ||
          action === "nudgePrevious" || action === "nudgeNext" ||
          action === "nudgePreviousTen" || action === "nudgeNextTen"
        )
          shortcutActions()[action]();
      }
    }
    function playback(event: KeyboardEvent) {
      if (!shouldHandleSpaceAsPlay(event)) return;
      event.preventDefault();
      event.stopPropagation();
      document
        .querySelectorAll<HTMLElement>("[data-editor-pane][data-kbd-focus]")
        .forEach((pane) => pane.removeAttribute("data-kbd-focus"));
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement.closest('button, [role="button"]')
      ) {
        document.activeElement.blur();
      }
      if (event.repeat) return;
      setFileMenu(false);
      setTrackMenu(false);
      setContext(undefined);
      handleTransportPlay();
    }
    function playbackKeyUp(event: KeyboardEvent) {
      if (!shouldHandleSpaceAsPlay(event)) return;
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("keydown", playback, true);
    window.addEventListener("keyup", playbackKeyUp, true);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("keydown", playback, true);
      window.removeEventListener("keyup", playbackKeyUp, true);
      window.removeEventListener("keydown", keydown);
    };
  });
  useEffect(() => {
    if (!fileMenu && !trackMenu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        !fileMenuRef.current?.contains(event.target) ||
        !(
          event.target instanceof Element &&
          event.target.closest(".file-menu, .brand")
        )
      )
        setFileMenu(false);
      if (!trackMenuRef.current?.contains(event.target)) setTrackMenu(false);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [fileMenu, trackMenu]);
  const listening = playing && shuttleRate > 0 || scrubbing;
  const peaks = listening ? previewPeaks() : undefined;
  const fallback = listening && !peaks ? audioAt(project, meterLayers, time) : undefined;
  const estimated = fallback?.available ? fallback.waveform.reduce((value, sample) => Math.max(value, Math.abs(sample)), 0) : 0;
  const meterSource: "live" | "estimated" | "idle" = peaks ? "live" : fallback?.available ? "estimated" : "idle";
  const meterDb = (peaks ?? [estimated, estimated]).map((peak) =>
    peak <= 0.001 ? -60 : Math.min(36, 20 * Math.log10(peak)),
  );
  const libraryKind: PresetKind =
    tab === "Text" ? "text" : tab === "Animations" ? "animation" :
    tab === "Effects" ? "effect" : tab === "Filters" ? "filter" : "transition";
  const bins = rootProject.bins ?? [];
  const visibleLibraryFilter = libraryFilter.bin !== "unfiled" && !bins.some(({ id }) => libraryFilter.bin === id)
    ? { ...libraryFilter, bin: "" } : libraryFilter;
  const smartTags = [...new Set(project.assets.flatMap((asset) => asset.organization?.smartTags ?? []))].sort();
  const libraryScope = visibleLibraryFilter.smartTag && !smartTags.includes(visibleLibraryFilter.smartTag)
    ? { ...visibleLibraryFilter, smartTag: undefined } : visibleLibraryFilter;
  const filteredAssets = libraryMatches(project.assets, bins, libraryScope).filter(
    (asset) =>
      (tab === "Audio"
        ? asset.kind === "audio"
        : mediaFilter === "all" || asset.kind === mediaFilter ||
          (mediaFilter === "missing" && missingMedia.has(asset.path))) &&
      `${asset.name} ${mediaMetadata(asset, project.fps)}`.toLowerCase().includes(query.toLowerCase().trim()),
  );
  if (sort === "name")
    filteredAssets.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "duration")
    filteredAssets.sort((a, b) => b.duration - a.duration);

  const menuItem = project.clips.find((item) => item.id === context?.id);
  const menuLocked = project.tracks.find(
    (lane) => lane.id === menuItem?.trackId,
  )?.locked;
  const gapBeforeMenuItem = menuItem && !menuLocked
    ? project.clips
        .filter((item) => item.trackId === menuItem.trackId && item.start < menuItem.start)
        .sort((a, b) => b.start - a.start)[0]
    : undefined;
  function closeGap(item: Clip, preceding: Clip) {
    const gap = item.start - endOf(preceding);
    commit((p) => ({
      ...p,
      clips: p.clips.map((clip) =>
        clip.trackId === item.trackId && clip.start >= item.start
          ? { ...clip, start: clip.start - gap }
          : clip,
      ),
    }));
  }
  function contextAction(action: () => void) {
    closeContext(true);
    action();
  }

  const cacheState = activeCache?.url ? "ready" : !activeCache || activeCache.error ||
    cacheJob?.state === "failed" || cacheJob?.state === "canceled" ? "stale" : "queued";
  const showCachedProgram = activeCache?.url && playing && !scrubbing && !presetSample && !previewingBeforePreset &&
    mode === "Edit" && viewerGuide === "off" && viewerZoom === "fit" && shuttleRate > 0 && shuttleRate <= 4 &&
    time >= activeCache.range.start && time < activeCache.range.end - .001 ? activeCache : undefined;

  const timelineFloated = Boolean(workspaceLayout.floating?.timeline);
  const timelineMaximized = workspaceLayout.maximized === "timeline" && !timelineFloated;
  const timelineCollapsed = Boolean(workspaceLayout.timelineCollapsed) && !timelineMaximized && !timelineFloated;
  const gradedClip = project.tracks.some(
    (t) => t.id === clip?.trackId && (t.kind === "video" || (t.kind === "effect" && !!clip.grades)),
  ) ? clip : undefined;
  const colorLooks = (
    <ColorLooksPanel
      clip={gradedClip}
      locked={isLocked}
      applyLook={(id) => {
        if (gradedClip && !isLocked) patchClip(gradedClip.id, applyClipLook(gradedClip, id), false);
      }}
      toggleFilmEffect={gradedClip?.assetId ? (id) => patchClip(gradedClip.id, {
        effects: gradedClip.effects.includes(id)
          ? gradedClip.effects.filter((effect) => effect !== id)
          : [...gradedClip.effects, id],
      }, false) : undefined}
      luts={gradedClip && pluginAsset && pluginAsset.kind !== "audio" && (
        <ColorLuts
          clip={gradedClip}
          asset={pluginAsset}
          time={time}
          fps={project.fps}
          locked={isLocked}
          preview={(change) => setHoveredLook(change ? { id: gradedClip.id, change, baseline: project } : undefined)}
          apply={(change, isPreset) => isPreset
            ? comparePresetEdit(() => patchClip(gradedClip.id, change, false))
            : patchClip(gradedClip.id, change, false)}
        />
      )}
    />
  );
  const colorWorkspaceNode = (
    <ColorWorkspace
      clip={gradedClip}
      time={time}
      locked={isLocked}
      edit={(grades) => patchSelected({ grades })}
      bypass={bypassGrade}
      compare={() => setBypassGrade(!bypassGrade)}
      gallery={openGradeGallery}
      addTimelineGrade={duration ? addTimelineGrade : undefined}
      looks={colorLooks}
      docked={timelineCollapsed}
    />
  );

  return (
    <main
      className={`app ${studioEditor ? "studio-editor-mode" : ""} ${isLaunching ? "is-launching" : ""} ${home ? "home-mode" : ""} ${mode === "Color" ? "grading-mode" : ""} ${mode === "Photo" && !home ? "photo-mode" : ""} ${!home && mode !== "Photo" ? "has-ai-sidebar" : ""} ${timelineMaximized ? "timeline-maximized" : ""} ${timelineCollapsed ? "timeline-collapsed" : ""} ${timelineFloated ? "timeline-floated" : ""}`}
      onContextMenu={(event) => event.preventDefault()}
      style={
        { "--timeline-height": `${timelineHeight}vh` } as React.CSSProperties
      }
    >
      <input
        type="file"
        ref={fileInput}
        multiple
        accept="video/*,image/*,audio/*"
        className="hidden"
        onChange={browserImport}
      />
      <input
        type="file"
        ref={(node) => {
          folderInput.current = node;
          if (node) node.setAttribute("webkitdirectory", "");
        }}
        multiple
        className="hidden"
        onChange={(event) => void browserFolderImport(event)}
      />
      <input type="file" ref={studioXmlInput} accept=".xml,application/xml,text/xml" className="hidden"
        aria-label="Choose Cutlane Assets XML" onChange={(event) => void importStudioXml(event.currentTarget)} />
      <input type="file" ref={effectPresetInput} accept=".json,application/json" className="hidden"
        aria-label="Choose Cutlane effect preset" onChange={(event) => void importEditorEffectPreset(event.currentTarget)} />
      <input type="file" ref={timelineXmlInput} accept=".fcpxml" className="hidden"
        aria-label="Choose Final Cut timeline XML" onChange={(event) => void importEditList(event.currentTarget)} />
      <input type="file" ref={captionInput} accept=".srt,.vtt,text/vtt" className="hidden" onChange={(event) => void importCaptionFile(event)} />
      {studio ? (
        <PresetStudio close={() => setStudio(false)} desktop={io.desktop} initialRecipe={starterRecipe}
          width={project.width} height={project.height} apply={applyStudioEffect} applyTitle={applyStudioTitle}
          motionTarget={studioMotion} applyMotion={applyStudioMotion}
          transitionTarget={studioCut} applyTransition={applyPresetStudioCut} />
      ) : home ? (
        <Dashboard
          recent={recent}
          drafts={drafts.map((item) => ({
            ...item,
            cover: item.cover ? io.mediaUrl(item.cover) : undefined,
          }))}
          recover={
            recover
              ? { name: recover.current.name, cover: homeCover(recover.current) }
              : undefined
          }
          resume={dirty || saved ? rootProject.name : undefined}
          notice={notice}
          busy={busy}
          create={newProject}
          tutorial={startTutorial}
          open={() => open()}
          openRecent={(path) => open(path)}
          pinRecent={(path) => setRecent((items) => storeRecent(items.map((item) =>
            item.path === path ? { ...item, pinned: !item.pinned } : item)))}
          renameRecent={renameRecentProject}
          deleteRecent={deleteRecentProject}
          openDraft={openSavedDraft}
          openPhotoDraft={openPhotoDraftFromHome}
          renameDraft={renameSavedDraft}
          deleteDraft={deleteSavedDraft}
          restore={() => {
            if (recover) loadRecovery();
          }}
          continueEdit={() => {
            runTransition(() => {
              if (mode === "Photo") setMode("Edit");
              setHome(false);
            }, "video", "forward");
          }}
          settings={() => openSettingsModal("general")}
          shortcuts={() => openSettingsModal("shortcuts")}
          tool={launchTool}
          systemMonitorMode={systemMonitorMode}
        />
      ) : mode === "Photo" ? (
        <PhotoEditor
          close={() => {
            setPhotoLaunch(null);
            returnHome();
          }}
          registerClose={(handler) => { photoCloseHandler.current = handler; }}
          initialImage={photoLaunch?.image ?? null}
          initialDraftId={photoLaunch?.draftId ?? null}
          recentVideoProjects={recent.map((r) => ({ name: r.name, path: r.path }))}
          onSendToVideo={handleSendPhotoToVideo}
          systemMonitorMode={systemMonitorMode}
        />
      ) : (
        <>
          <div className="cutlane-top-loading-strip">
            <LoadingBar
              active={Boolean(busy)}
              label={typeof busy === "string" ? busy : "Working…"}
              delayMs={400}
              compact
            />
          </div>
          <header className="project-bar" data-tauri-drag-region>
            <div className="project-left" ref={fileMenuRef}>
              <IconButton
                label={studioEditor ? "Back from Preset Studio" : "Back to home page"}
                onClick={returnHome}
              >
                {studioEditor ? <ArrowLeft /> : <House />}
              </IconButton>
              <button
                className="brand menu-pill"
                aria-label="Menu"
                title="Menu"
                onClick={() => setFileMenu((v) => !v)}
              >
                <Clapperboard size={15} />
                <span>Menu</span>
                <ChevronDown size={13} />
              </button>
              {fileMenu && (
                <div className="menu file-menu">
                  <button onClick={() => { setFileMenu(false); openPresetStudio(); }}>
                    <Film /> {studioEditor ? "Preset starters" : "Preset Studio"}
                  </button>
                  {studioEditor && <button onClick={leavePresetEditor}><ArrowLeft /> Return to project</button>}
                  {!studioEditor && <button onClick={() => { setFileMenu(false); openPresetStarters(); }}>
                    <Sparkles /> Apply preset starter to this project
                  </button>}
                  <button onClick={newProject} title={`New project (${shortcuts.newProject})`}>
                    <SquarePlus /> New project
                  </button>
                  <button
                    onClick={() => {
                      setFileMenu(false);
                      open();
                    }}
                  >
                    <FolderOpen /> Open project
                  </button>
                  <button
                    onClick={() => {
                      setFileMenu(false);
                      save();
                    }}
                  >
                    <Save /> Save project
                  </button>
                  <button
                    onClick={() => {
                      setFileMenu(false);
                      save(true);
                    }}
                  >
                    <Copy /> Save project as
                  </button>
                  {io.desktop && <>
                    <button disabled={!!busy} onClick={() => { setFileMenu(false); save(true, true); }}><Copy /> Save a project copy</button>
                    {!studioEditor && <button disabled={!!busy} onClick={() => { setFileMenu(false); importFolder(); }}><FolderOpen /> Import media folder</button>}
                    <button disabled={!!busy} onClick={() => { setFileMenu(false); collectProject(); }}><Copy /> Collect project with media</button>
                  </>}
                  <button onClick={() => { setFileMenu(false); setNotice(""); setDialog("captions"); }}><Type /> Caption files</button>
                  {io.desktop && projectPath && <button onClick={() => { setFileMenu(false); setDialog("versions"); }}><History /> Project versions</button>}
                  {!!rootProject.automationEdits?.length && <button onClick={() => { setFileMenu(false); setDialog("edit-log"); }}><History /> Edit log</button>}
                  {recover && (
                    <button onClick={() => loadRecovery()}>
                      <History /> Restore recent draft
                    </button>
                  )}
                  <button onClick={() => { setFileMenu(false); setDialog("commands"); }}>
                    <Command /> Command palette ({shortcuts.commands})
                  </button>
                  <button onClick={() => { setFileMenu(false); setDialog("workspace-layout"); }}>
                    <Columns3 /> Panels
                  </button>
                  <button onClick={() => { setFileMenu(false); openSettingsModal("general"); }}>
                    <Settings2 /> Settings
                  </button>
                  {io.desktop && duration > 0 && (
                    <button disabled={!!busy || cacheState === "queued"} onClick={() => { setFileMenu(false); void renderPreviewRange(); }}>
                      <MonitorPlay /> Render preview cache
                    </button>
                  )}
                  <button onClick={() => { setFileMenu(false); openSettingsModal("jobs"); }}>
                    <Layers /> Background jobs
                  </button>
                  <button onClick={() => { setFileMenu(false); openSettingsModal("shortcuts"); }}>
                    <Keyboard /> Keyboard shortcuts
                  </button>
                  <button onClick={returnHome}>
                    <House /> Back to home page
                  </button>
                </div>
              )}
              <button
                className="project-name"
                onClick={() => setDialog("settings")}
                title={studioEditor ? "Preset Studio settings" : "Project details & settings"}
              >
                {studioEditor ? "Preset Studio" : project.name}
              </button>
            </div>
            <div className="project-drag-spacer" data-tauri-drag-region />
            <div className="project-center">
              <nav className="workspaces" aria-label={t("Workspaces")}>
                <button
                  className={mode === "Edit" ? "current" : ""}
                  onClick={() => {
                    setMode("Edit");
                    setPanel("Video");
                    setTab("Media");
                    setQuery("");
                  }}
                >
                  {t("Edit")}
                </button>
                <button
                  className={mode === "Color" ? "current" : ""}
                  onClick={() => {
                    setMode("Color");
                    setPanel("Color");
                    setQuery("");
                  }}
                >
                  {t("Color")}
                </button>
                <button
                  className={mode === "Audio" ? "current" : ""}
                  onClick={() => {
                    setMode("Audio");
                    setPanel("Audio");
                    setTab("Audio");
                    setAudioEnvelope((current) => current === "off" ? "gain" : current);
                    setQuery("");
                  }}
                >
                  {t("Audio")}
                </button>
              </nav>
            </div>
            <div className="project-drag-spacer" data-tauri-drag-region />
            <div className="project-actions">
              <SystemMonitorPill mode={systemMonitorMode} />
              <button
                type="button"
                className={`shortcut-pill ai-toggle-btn${aiStudioOpen ? " is-ai-open" : ""}`}
                title="Toggle AI Sidebar (Ctrl+Shift+A)"
                aria-pressed={aiStudioOpen}
                onClick={() => setAiStudioOpen((v) => !v)}
              >
                <Sparkles size={14} /> <span>AI</span>
              </button>
              <button
                className="primary export-button"
                disabled={!duration}
                title={`${t("Export")} (${shortcuts.exportProject})`}
                onClick={openExportDialog}
              >
                <Download size={14} /> {t("Export")}
              </button>
              <WindowCaptionControls onClose={returnHome} />
            </div>
          </header>
          {(() => {
            const panes: Record<WorkspacePanel, ReactNode> = {
              library: (
                <section
                  key="library"
                  className={`assets pane${dragTargetPanel === "library" ? " pane-drop-target" : ""}`}
                  aria-label={t("Asset library")}
                  tabIndex={-1}
                  data-editor-pane
                  {...paneDropProps("library")}
                >
                  <div className="pane-chrome">
                    <span
                      className="pane-drag-handle"
                      title={t("Drag header to move panel")}
                      {...paneDragHandleProps("library")}
                    >
                      <GripVertical size={12} /> {t(activePanelTitles.library)}
                    </span>
                    {renderPaneControls("library")}
                  </div>
              {pluginPanel?.panel.slot === "library" ? renderPlugin("library") : mode === "Color" ? (
                <ColorClipsPanel
                  project={project}
                  selectedClip={clip}
                  selectClip={(item) => {
                    setClipSelection(item.id);
                    seek(item.start);
                  }}
                  openCompound={(address) => switchTimeline(address)}
                  addMediaToGrade={(asset) => {
                    addAsset(asset.id);
                  }}
                  canMakeCompound={canCompound}
                  onMakeCompound={makeCompound}
                  switchToEdit={() => {
                    setMode("Edit");
                    setPanel("Video");
                  }}
                />
              ) : mode === "Audio" ? (
                <AudioStudioPanel
                  project={project}
                  selectedClip={clip}
                  meterDb={[meterDb[0] ?? -60, meterDb[1] ?? -60]}
                  disabled={!!busy}
                  duration={duration}
                  ignoreClick={drag.preventDragClick}
                  changeTrack={(id, patch) => commit((p) => ({
                    ...p,
                    tracks: p.tracks.map((lane) => lane.id === id ? { ...lane, ...patch } : lane),
                  }))}
                  changeMix={(audioMix) => commitRoot((p) => ({ ...p, audioMix }))}
                  openMixer={() => setDialog("audio-mixer")}
                  openVoiceOver={() => {
                    voiceStart.current = time;
                    captureKind.current = "microphone";
                    setDialog("voice-over");
                  }}
                  addSound={(sound, seconds) => addStockAudio(sound, seconds ? 0 : time, "", seconds)}
                  dragSound={(event, sound) => drag.begin(event, { kind: "sound", id: sound.id, label: sound.name })}
                  onSelectClip={(item) => {
                    setClipSelection(item.id);
                    setPanel("Audio");
                    seek(item.start);
                  }}
                />
              ) : (
                <>
                  <div className="asset-tabs-bar">
                    <button
                      type="button"
                      className={`asset-tabs-scroll${!assetTabScroll.left && !assetTabScroll.right ? " is-hidden" : ""}`}
                      aria-label={t("Previous tabs")}
                      disabled={!assetTabScroll.left}
                      onClick={() => assetTabsRef.current?.scrollBy({ left: -160, behavior: "smooth" })}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <nav
                      className="asset-tabs"
                      ref={assetTabsRef}
                      onScroll={syncAssetTabScroll}
                      onWheel={(event) => {
                        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                          event.currentTarget.scrollLeft += event.deltaY;
                        }
                      }}
                    >
                      {tabs.map(({ label, icon: Icon }) => (
                        <button
                          key={label}
                          className={tab === label ? "selected-tab" : ""}
                          onClick={(event) => {
                            setTab(label);
                            setQuery("");
                            setHoveredPreset(undefined);
                            event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
                          }}
                          title={t(label)}
                        >
                          <Icon size={18} />
                          <span>{t(label)}</span>
                        </button>
                      ))}
                    </nav>
                    <button
                      type="button"
                      className={`asset-tabs-scroll${!assetTabScroll.left && !assetTabScroll.right ? " is-hidden" : ""}`}
                      aria-label={t("Next tabs")}
                      disabled={!assetTabScroll.right}
                      onClick={() => assetTabsRef.current?.scrollBy({ left: 160, behavior: "smooth" })}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="asset-controls">
                    <label className="search">
                      <Search size={14} />
                      <input
                        placeholder={tab === "Media" || tab === "Audio" ? "Search" : `Search ${tab.toLowerCase()}…`}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    {tab === "Media" || tab === "Audio" ? (
                      <>
                        <Select
                          aria-label="Sort media"
                          value={sort}
                          onChange={(value) => setSort(value)}
                        >
                          <option value="added">Added</option>
                          <option value="name">Name</option>
                          <option value="duration">Duration</option>
                        </Select>
                        {tab === "Media" && <Select aria-label="Media type" value={mediaFilter} onChange={setMediaFilter}>
                          <option value="all">All media</option><option value="video">Video</option><option value="image">Images</option><option value="audio">Audio</option>
                          {!!missingMedia.size && <option value="missing">Missing files</option>}
                        </Select>}
                        <CompactActions label="Import media and presets" icon={<Download size={15} />} primary actions={[
                          { label: "Media files…", icon: <Film size={15} />, run: importMedia,
                            disabled: !!busy || !!importProgress || (studioEditor && studioSourceMedia.length >= MAX_STUDIO_SOURCES) },
                          ...(!studioEditor ? [{ label: "Media folder…", icon: <FolderPlus size={15} />, run: importFolder,
                            disabled: !!busy || !!importProgress }] : []),
                          { label: "Assets XML…", icon: <Brackets size={15} />, run: () => studioXmlInput.current?.click(),
                            disabled: !!busy || (studioEditor && studioSourceMedia.length >= MAX_STUDIO_SOURCES) },
                          { label: "Effect preset (.json)…", icon: <Sparkles size={15} />, run: () => effectPresetInput.current?.click(), disabled: !!busy },
                          ...(!studioEditor ? [{ label: "Timeline XML (.fcpxml)…", icon: <Workflow size={15} />,
                            run: () => timelineXmlInput.current?.click(), disabled: !!busy }] : []),
                        ]} />
                        <CompactActions label="Export media and presets" icon={<Upload size={15} />} actions={[
                          ...(studioSourceMedia.length > 0 && studioSourceMedia.length <= MAX_STUDIO_SOURCES ? [{
                            label: studioSourceMedia.length === 1 ? "Asset XML" : "Both assets as XML",
                            icon: <Brackets size={15} />, run: () => void exportStudioXml(studioSourceMedia),
                            disabled: !!busy || studioSourceMedia.some((asset) => asset.kind === "audio"),
                          }] : []),
                          ...(!studioEditor && studioSourceMedia.length > MAX_STUDIO_SOURCES ? [{
                            label: "Selected asset as XML", icon: <Brackets size={15} />, disabled: !!busy || !selectedAsset || selectedAsset.kind === "audio",
                            run: () => { if (selectedAsset) void exportStudioXml([selectedAsset]); },
                          }] : []),
                          { label: "Effect preset workspace…", icon: <Sparkles size={15} />, run: () => openPresetStarters(), disabled: !!busy },
                          ...(!studioEditor ? [{ label: "Timeline XML (.fcpxml)", icon: <Workflow size={15} />,
                            run: () => exportEditList("fcpxml"), disabled: !!busy || !project.clips.length }] : []),
                        ]} />
                      </>
                    ) : null}
                  </div>
                  {importProgress && (
                    <div className="media-import-progress" role="status" aria-live="polite">
                      <div className="media-import-progress-head">
                        <span>
                          <LoaderCircle size={13} className="spin" />
                          {importProgress.file
                            ? `Importing ${importProgress.file}`
                            : "Preparing media import..."}
                        </span>
                        <strong>
                          {importProgress.total > 0
                            ? `${importProgress.current}/${importProgress.total} · ${importProgress.percent}%`
                            : `${importProgress.percent}%`}
                        </strong>
                      </div>
                      <progress value={importProgress.percent} max={100} />
                    </div>
                  )}
                  <div className={`asset-content${tab === "Media" || tab === "Audio" ? "" : " preset-content"}${tab === "Captions" || tab === "Adjustment" ? " resource-form-content" : ""}`}>
                    {tab === "Media" || tab === "Audio" ? (
                      <>
                        <LibraryControls filters={libraryScope} setFilters={setLibraryFilter} bins={bins} smartTags={smartTags}
                          list={mediaList} setList={setMediaList} manage={(id) => { setEditBinId(id); setDialog("media-bins"); }} />
                        {tab === "Media" && visibleLibraryFilter.bin && visibleLibraryFilter.bin !== "unfiled" && (
                          <div className="media-folder-bar">
                            <button
                              type="button"
                              className="folder-back-btn icon-only"
                              aria-label="Back to Home Media"
                              title="Back to Home Media"
                              onClick={() => {
                                setLibraryFilter((filter) => ({ ...filter, bin: "" }));
                                setMediaSelected(null);
                              }}
                            >
                              <Home size={14} />
                            </button>
                            <div className="folder-breadcrumbs" aria-label="Folder path">
                              <button
                                type="button"
                                onClick={() => setLibraryFilter((filter) => ({ ...filter, bin: "" }))}
                              >
                                Home Media
                              </button>
                              {folderBreadcrumbs(bins, visibleLibraryFilter.bin).map((crumb, index, all) => (
                                <span key={crumb.id} className="folder-crumb-item">
                                  <ChevronRight size={11} />
                                  <button
                                    type="button"
                                    className={index === all.length - 1 ? "is-current" : ""}
                                    onClick={() => setLibraryFilter((filter) => ({ ...filter, bin: crumb.id }))}
                                  >
                                    {crumb.name}
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {tab === "Audio" && io.desktop && <StockAudioPanel disabled={!!busy} duration={duration}
                          ignoreClick={drag.preventDragClick}
                          add={(sound, fit) => addStockAudio(sound, fit ? 0 : position.current, "", fit)}
                          drag={(event, sound) => drag.begin(event, { kind: "sound", id: sound.id, label: sound.name })} />}
                        {(() => {
                          const hasSubFilters = Boolean(
                            query.trim() ||
                              mediaFilter !== "all" ||
                              visibleLibraryFilter.favorites ||
                              visibleLibraryFilter.rating ||
                              visibleLibraryFilter.resolution ||
                              visibleLibraryFilter.duration ||
                              visibleLibraryFilter.addedAfter || libraryScope.smartTag,
                          );
                          const subFolders =
                            tab === "Media" && !hasSubFilters
                              ? visibleFolders(bins, visibleLibraryFilter.bin, query)
                              : tab === "Media" && query.trim()
                                ? visibleFolders(bins, visibleLibraryFilter.bin, query)
                                : [];
                          const displayedAssets =
                            tab === "Media" && !visibleLibraryFilter.bin && !hasSubFilters
                              ? filteredAssets.filter(
                                  (asset) =>
                                    !asset.organization?.binId ||
                                    !bins.some((bin) => bin.id === asset.organization?.binId),
                                )
                              : filteredAssets;
                          return (
                            <>
                              {!subFolders.length && !displayedAssets.length && (
                                <div className="empty-library">
                                  {tab === "Audio" ? <Music2 /> : <Film />}
                                  <strong>
                                    {project.assets.length
                                      ? visibleLibraryFilter.bin
                                        ? "Folder is empty"
                                        : "No matching files"
                                      : "Import your media"}
                                  </strong>
                                  <p>
                                    Bring in clips, photos, audio, or entire folders. Drag media onto the timeline to start editing.
                                  </p>
                                  <div className="empty-library-actions">
                                    <button
                                      className="primary"
                                      disabled={!!busy || !!importProgress}
                                      title={`Import media (${shortcuts.importMedia})`} onClick={importMedia}
                                    >
                                      <Plus size={16} /> Import media
                                    </button>
                                    {tab === "Media" && (
                                      <button
                                        className="subtle"
                                        disabled={!!busy || !!importProgress}
                                        onClick={importFolder}
                                      >
                                        <FolderPlus size={15} /> Import folder
                                      </button>
                                    )}
                                  </div>
                                  {recover && (
                                    <button
                                      onClick={() => loadRecovery()}
                                    >
                                      <History size={14} /> Restore recent draft
                                    </button>
                                  )}
                                </div>
                              )}
                              <div className={`media-grid${mediaList ? " media-list" : ""}`}>
                                {subFolders.map((folder) => {
                                  const totalItems = countAssetsInFolder(project.assets, bins, folder.id);
                                  return (
                                    <article key={`folder-${folder.id}`} className="asset-card folder-card">
                                      <button
                                        type="button"
                                        className="asset-preview folder-preview"
                                        onDoubleClick={() => {
                                          setLibraryFilter((filter) => ({ ...filter, bin: folder.id }));
                                          setMediaSelected(null);
                                        }}
                                        onClick={() => setMediaSelected(null)}
                                        title={`${folder.name} · Double-click to open folder`}
                                      >
                                        <Folder size={28} />
                                        <span>{totalItems} {totalItems === 1 ? "item" : "items"}</span>
                                      </button>
                                      <div className="asset-meta">
                                        <span title={folder.name}>{folder.name}</span>
                                        <IconButton
                                          label={`Open ${folder.name}`}
                                          onClick={() => {
                                            setLibraryFilter((filter) => ({ ...filter, bin: folder.id }));
                                            setMediaSelected(null);
                                          }}
                                        >
                                          <FolderOpen />
                                        </IconButton>
                                      </div>
                                    </article>
                                  );
                                })}
                                {displayedAssets.map((a) => (
                            <article
                              key={a.id}
                              className={`asset-card ${mediaSelected === a.id ? "chosen" : ""}`}
                            >
                              <button
                                className="asset-preview"
                                onPointerDown={(event) =>
                                  drag.begin(event, {
                                    kind: "media",
                                    id: a.id,
                                    label: a.name,
                                  })
                                }
                                onClick={() => {
                                  if (!drag.preventDragClick())
                                    setMediaSelected(a.id);
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    showSource(a);
                                  }
                                }}
                                onDoubleClick={() => showSource(a)}
                                title={`${a.name} · Double-click or press Enter to preview · Alt-drag to replace a timeline clip`}
                              >
                                {a.kind === "audio" ? (
                                  <AudioCardWavePreview
                                    asset={a}
                                    url={missingMedia.has(a.path) ? undefined : io.mediaUrl(a.path)}
                                    pauseProgram={() => setPlaying(false)}
                                  />
                                ) : (
                                  <MediaHoverPreview url={a.kind === "video" && !missingMedia.has(a.path)
                                    ? io.mediaUrl(a.proxy || a.path) : undefined} duration={a.duration}>
                                    {a.poster ? (
                                      <img
                                        loading="lazy"
                                        src={io.mediaUrl(a.poster)}
                                        alt=""
                                      />
                                    ) : (
                                      <Film size={24} />
                                    )}
                                  </MediaHoverPreview>
                                )}
                                <span>
                                  {timecode(a.duration, project.fps).slice(
                                    3,
                                    8,
                                  )}
                                </span>
                              </button>
                              <div className="asset-meta">
                                <span title={a.name}>{mediaLabels.some(({ id }) => id === a.organization?.label) &&
                                  <i className="media-label-dot" style={{ background: mediaLabels.find(({ id }) => id === a.organization?.label)?.color }} />}
                                  {a.name}
                                  {a.organization?.favorite && <Star size={11} className="media-favorite" aria-label="Favorite" />}
                                  {mediaList && <small className="muted">{mediaMetadata(a, project.fps)}</small>}
                                  {missingMedia.has(a.path) && <small className="offline-label">Missing file</small>}
                                </span>
                                <div className="asset-meta-actions">
                                  <IconButton
                                    label="Open source viewer"
                                    shortcut="Enter"
                                    onClick={() => showSource(a)}
                                  >
                                    <MonitorPlay />
                                  </IconButton>
                                  {a.kind === "image" && (
                                    <IconButton
                                      label={`Edit ${a.name} in Photo Studio`}
                                      onClick={() => openImageInPhotoStudio(a)}
                                    >
                                      <ImageIcon />
                                    </IconButton>
                                  )}
                                  <IconButton
                                    label={`Add ${a.name} to timeline`}
                                    onClick={() => addAsset(a.id)}
                                  >
                                    <Plus />
                                  </IconButton>
                                </div>
                              </div>
                            </article>
                          ))}
                              </div>
                            </>
                          );
                        })()}
                        {selectedAsset && (
                          <div className="media-metadata" aria-label="Media metadata">
                            <div className="studio-asset-info">
                              <strong title={selectedAsset.name}>{selectedAsset.name}</strong>
                              {studioEditor && <CompactActions label="More actions for selected media" icon={<Ellipsis size={15} />} actions={[
                                { label: "Remove from Studio Media", icon: <Trash2 size={15} />, disabled: !!busy,
                                  run: () => removeUnusedStudioAsset(selectedAsset.id) },
                                ...(io.desktop ? [{ label: "Relink selected media…", icon: <FolderOpen size={15} />, disabled: !!busy, run: relink }] : []),
                                ...(io.desktop && selectedAsset.kind === "video" && !selectedAsset.alphaVideo ? [{
                                  label: selectedAsset.optimized ? "Use optimized media" : "Create optimized media", icon: <Gauge size={15} />,
                                  disabled: !!busy || !!proxyBuilding, run: optimizeMedia,
                                }] : []),
                                ...(io.desktop && selectedAsset.kind === "video" ? [{
                                  label: selectedAsset.proxy ? "Preview proxy ready" : "Create 540p preview proxy", icon: <MonitorPlay size={15} />,
                                  disabled: !!busy || !!proxyBuilding || !!selectedAsset.proxy, run: proxy,
                                }] : []),
                                ...(io.desktop && missingMedia.size > 0 ? [{
                                  label: "Relink missing media from folder…", icon: <FolderOpen size={15} />,
                                  disabled: !!busy, run: relinkMediaFolder,
                                }] : []),
                              ]} />}
                            </div>
                            <span>{mediaMetadata(selectedAsset, project.fps)}</span>
                            <AssetOrganizationControls asset={selectedAsset} bins={bins}
                              update={(delta) => organizeAsset(selectedAsset.id, delta)} />
                            {!studioEditor && io.desktop && selectedAsset.kind === "video" && !selectedAsset.alphaVideo &&
                              <button className="subtle" disabled={!!busy || !!proxyBuilding} onClick={optimizeMedia}
                                title="Create a full-resolution H.264 editing copy. Exports use the original.">
                                {selectedAsset.optimized ? "Use optimized media" : "Create optimized media"}
                              </button>}
                          </div>
                        )}
                        {!studioEditor && io.desktop && missingMedia.size > 0 && (
                          <button className="proxy-button wide" disabled={!!busy} onClick={relinkMediaFolder}>
                            <FolderOpen size={14} /> Relink missing media from folder
                          </button>
                        )}
                        {!studioEditor && selectedAsset && io.desktop && (
                          <button
                            className="proxy-button wide"
                            disabled={!!busy}
                            onClick={relink}
                          >
                            <FolderOpen size={14} /> Relink selected media
                          </button>
                        )}
                        {!studioEditor && selectedAsset?.kind === "video" && (
                          <button
                            className="proxy-button wide"
                            disabled={!!busy || !!proxyBuilding || !!selectedAsset.proxy}
                            onClick={proxy}
                          >
                            {selectedAsset.proxy
                              ? "Proxy ready"
                              : "Create 540p preview proxy"}
                          </button>
                        )}
                      </>
                    ) : tab === "Stickers" ? (
                      <OverlayLibrary assets={project.assets.filter((asset) => !missingMedia.has(asset.path))} query={query}
                        importMedia={importMedia} drag={(event, item) => drag.begin(event, item)}
                        choose={(item, pointer) => {
                          if (!drag.preventDragClick() || !pointer) addSticker(item, roundTime(position.current, project.fps));
                        }} />
                    ) : tab === "Captions" ? (
                      <div className="capcut-subpanel">
                        <div className="capcut-action-card">
                          <Captions size={20} />
                          <div>
                            <strong>Auto captions &amp; subtitles</strong>
                            <p className="quiet">Generate timed captions from speech or import SRT/VTT files.</p>
                          </div>
                        </div>
                        {io.desktop && (
                          <div className="caption-language">
                            <span>{captionLanguage === "whisper-mixed" ? "Language: Detect after pauses" :
                              captionLanguage === "whisper-auto" ? "Language: Automatic detection" :
                              captionLanguage ? `Language: ${captionLanguage}` : "Language: Windows default"}</span>
                            <button type="button" className="subtle" onClick={() => setDialog("caption-dictionary")}>Speech settings</button>
                          </div>
                        )}
                        <div className="capcut-card-actions">
                          <button type="button" className="primary wide" onClick={generateAutoCaptions}
                            disabled={!!activeJob || (captionSetupNeeded && localOnly)}>
                            <Sparkles size={14} />
                            <span>{captionSetupNeeded ? "Download & generate captions" : "Generate auto captions"}</span>
                          </button>
                          {autoCaptionJob?.state === "running" ? (
                            <div className="caption-setup-progress">
                              <span role="status">{autoCaptionJob.detail ?? "Preparing auto captions…"}</span>
                              <progress aria-label="Auto captions progress" value={autoCaptionJob.progress} max={1} />
                              <button type="button" className="subtle" onClick={() => stopJob(autoCaptionJob.id)}>Cancel auto captions</button>
                            </div>
                          ) : autoCaptionJob?.state === "failed" ? (
                            <p role="alert" className="error caption-setup-note">{autoCaptionJob.detail}</p>
                          ) : null}
                          {captionSetupNeeded && autoCaptionJob?.state !== "running" && (
                            <p className="minor-copy caption-setup-note">{localOnly
                              ? "Turn off Local-only mode in Settings to download Whisper."
                              : `${captionDownloadSize(captionWhisper.modelBytes)} model · ${captionDownloadSize(captionWhisper.downloadBytes)} remaining download`}</p>
                          )}
                          {canTranscribe && (
                            <button type="button" className="subtle wide" onClick={() => { setNotice(""); openSpeech("transcript"); }}>
                              <AudioLines size={14} /> <span>Speech &amp; pause editing</span>
                            </button>
                          )}
                          <button type="button" className="subtle wide" onClick={() => { setNotice(""); setDialog("subtitle-editor"); }}>
                            <Type size={14} /> <span>Subtitle track editor</span>
                          </button>
                          <button type="button" className="subtle wide" onClick={() => { setNotice(""); setDialog("captions"); }}>
                            <FolderOpen size={14} /> <span>Import / export captions</span>
                          </button>
                          {timelineCaptions.length > 0 && (
                            <button type="button" className="subtle wide" onClick={() => { setNotice(""); setDialog("caption-format"); }}>
                              <SlidersHorizontal size={14} /> <span>Caption style &amp; templates</span>
                            </button>
                          )}
                        </div>
                        {!!timelineCaptions.length && (
                          <div className="capcut-caption-list" aria-label="Timeline captions">
                            <div className="section-label">{timelineCaptions.length} captions</div>
                            {timelineCaptions.slice(0, 30).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className="capcut-caption-item"
                                onClick={() => {
                                  setClipSelection(item.id);
                                  seek(item.start);
                                }}
                              >
                                <time title={`${item.start.toFixed(3)} s – ${endOf(item).toFixed(3)} s`}>{timecode(item.start, project.fps)}</time>
                                <span>{item.text}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : tab === "Adjustment" ? (
                      <div className="capcut-subpanel">
                        <button
                          type="button"
                          className="capcut-custom-adjust-card"
                          onClick={addTimelineGrade}
                        >
                          <Plus size={18} />
                          <strong>Custom adjustment</strong>
                          <small>Add an adjustment strip onto the timeline</small>
                        </button>
                        {(() => {
                          const targetClip = clip && !clip.compound && project.tracks.some((row) => row.id === clip.trackId && !row.locked && (row.kind === "video" || row.kind === "effect"))
                            ? clip
                            : project.clips.find((entry) => {
                                const lane = project.tracks.find((row) => row.id === entry.trackId);
                                return !entry.compound && lane && !lane.locked && (lane.kind === "effect" || lane.kind === "video") && time >= entry.start && time < endOf(entry);
                              });
                          if (!targetClip) {
                            return <p className="quiet">Add a custom adjustment layer or select a video/adjustment clip to dial color sliders.</p>;
                          }
                          return (
                            <div className="capcut-adjust-sliders">
                              <div className="section-label property-heading">
                                {targetClip.label}
                                <IconButton
                                  label="Reset adjustments"
                                  onClick={() => patchClip(targetClip.id, { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0 }, false)}
                                >
                                  <RotateCcw />
                                </IconButton>
                              </div>
                              {([
                                ["Brightness", "exposure", ""],
                                ["Contrast", "contrast", ""],
                                ["Saturation", "saturation", ""],
                                ["Temp", "temperature", "slider-temp"],
                                ["Tint", "tint", "slider-tint"],
                              ] as const).map(([label, field, cls]) => {
                                const currentVal = Number(targetClip[field] ?? 0);
                                return (
                                  <div className="field slider-field" key={field}>
                                    <span>{label}</span>
                                    <div className="slider-control-pack">
                                      <input
                                        type="range"
                                        aria-label={`${label} slider`}
                                        className={cls}
                                        min={-100}
                                        max={100}
                                        value={currentVal}
                                        onChange={(event) => patchClip(targetClip.id, { [field]: event.currentTarget.valueAsNumber }, false)}
                                      />
                                      <output>{currentVal}</output>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <>
                      {favorites.length > 0 && <div className="favorite-presets" aria-label="Favorite presets">
                        {favorites.map((entry, index) => <button key={presetKey(entry)} type="button" onClick={() => activateFavorite(entry)}
                          title={presets.find(entry.kind, entry.id)?.name ?? entry.id}>
                          <kbd>{(index + 1) % 10}</kbd>{presets.find(entry.kind, entry.id)?.name ?? entry.id}
                        </button>)}
                      </div>}
                      <Presets key={tab} kind={libraryKind} query={query} library={presets}
                        sidebarTop={libraryKind === "text" ? (
                          <button
                            type="button"
                            className="panel-nav-pill is-primary-tool"
                            title="Title and caption tools"
                            aria-label="Title and caption tools"
                            onClick={() => {
                              setNotice("");
                              setDialog("title-workflows");
                            }}
                          >
                            <Type size={13} />
                            <span>Title tools</span>
                          </button>
                        ) : undefined}
                        favorites={favorites} usage={presetUsage} toggleFavorite={changeFavorite}
                        selected={chosenEffect} targeted={!!transitionSelected}
                        resetFilter={() => addEffect("none", true)}
                        sample={samplePreset}
                        pointer={(event, entry) => {
                          const { id, name: label, kind } = entry;
                          drag.begin(event, kind === "text" ? { kind, id, label }
                            : kind === "effect" || kind === "filter"
                              ? { kind: "effect", id, label, look: kind === "filter" }
                              : { kind: "transition", cut: kind === "transition", id, label });
                        }}
                        choose={({ kind, id }) => choosePreset(kind, id, () => {
                          if (kind === "text") addText(id);
                          else if (kind === "transition" || kind === "animation") transition(id, kind);
                          else addEffect(id, kind === "filter");
                        })}
                      />
                      {tab === "Animations" && (
                        <div className="video-mg-section" style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
                          <div className="section-label">Motion Graphics Pack ({VIDEO_MOTION_GRAPHICS.length})</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, marginTop: 6 }}>
                            {VIDEO_MOTION_GRAPHICS.map((mg) => (
                              <button
                                key={mg.id}
                                type="button"
                                className="subtle"
                                style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-start", textAlign: "left", padding: "6px 8px", fontSize: 11 }}
                                title={`${mg.category} · ${mg.durationSec}s · ${mg.animation}`}
                                onClick={() => applyVideoMotionGraphic(mg)}
                              >
                                <span style={{ width: 8, height: 8, borderRadius: 99, background: mg.accent, flexShrink: 0 }} />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mg.name}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      </>
                    )}
                  </div>
                </>
              )}
            </section>
              ),
              viewer: (
                <section
                  key="viewer"
                  className={`preview pane${dragTargetPanel === "viewer" ? " pane-drop-target" : ""}`}
                  aria-label={t("Project viewer")}
                  tabIndex={-1}
                  data-editor-pane
                  {...paneDropProps("viewer")}
                >
                  <div className="viewer-bar">
                    <span
                      className="pane-drag-handle"
                      title={t("Drag header to move panel")}
                      {...paneDragHandleProps("viewer")}
                    >
                      <GripVertical size={12} /> {t(activePanelTitles.viewer)}
                    </span>
                    {sourceAsset && (
                      <div className="viewer-source-switch" role="tablist" aria-label="Player mode">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={!showingSource}
                          className={!showingSource ? "is-active" : ""}
                          onClick={() => {
                            sourcePlaybackRef.current?.pause();
                            setSource((currentSource) =>
                              currentSource?.jump ? { asset: currentSource.asset, clip: currentSource.clip } : currentSource,
                            );
                            setViewerMode("program");
                          }}
                        >
                          Timeline
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={showingSource}
                          className={showingSource ? "is-active" : ""}
                          onClick={() => {
                            setPlaying(false);
                            setViewerMode("source");
                          }}
                          title={sourceAsset.name}
                        >
                          <span>{sourceAsset.name}</span>
                        </button>
                        <button
                          type="button"
                          className="viewer-source-close"
                          aria-label="Close source preview"
                          title="Close source preview"
                          onClick={() => {
                            sourcePlaybackRef.current?.pause();
                            delete sourceSessionsRef.current[sourceAsset.id];
                            setSource(undefined);
                            setViewerMode("program");
                          }}
                        >
                          <X size={11} />
                        </button>
                      </div>
                    )}
                    <div>
                  {sourceAsset && (
                    <IconButton label="Side-by-side viewers" active={showingBothViewers}
                      onClick={() => setSplitViewers((current) => !current)}>
                      <Columns3 size={14} />
                    </IconButton>
                  )}
                  {priorPreset && (!showingSource || showingBothViewers) && <button type="button" aria-pressed={previewingBeforePreset} onClick={togglePresetPreview}>
                    {previewingBeforePreset ? "Show applied preset" : "Show before preset"}
                  </button>}
                  {(!showingSource || showingBothViewers) && (
                    <>
                      <Select aria-label="Viewer guides" value={viewerGuide} onChange={(value) => setViewerGuide(value as ViewerGuide)}>
                        <option value="off">Guides off</option>
                        <option value="grid">Thirds grid</option>
                        <option value="title">Title safe</option>
                        <option value="social">Vertical social safe</option>
                        <option value="shorts">YouTube Shorts safe</option>
                        <option value="reels">Instagram Reels safe</option>
                        <option value="tiktok">TikTok safe</option>
                      </Select>
                      <Select aria-label="Viewer background" value={viewerBackground}
                        onChange={(value) => setViewerBackground(value as ViewerBackground)}>
                        <option value="black">Black</option>
                        <option value="checker">Checkerboard</option>
                        <option value="color">Custom color</option>
                      </Select>
                      {viewerBackground === "color" && <input type="color" className="preview-background-color"
                        aria-label="Custom viewer color" value={viewerColor} onChange={(event) => setViewerColor(event.target.value)} />}
                      <Select
                        aria-label="Viewer framing"
                        value={viewerZoom}
                        onChange={(value) => setViewerZoom(value as ViewerZoom)}
                      >
                        <option value="fit">Fit</option>
                        <option value="fill">Fill</option>
                        <option value="100">100%</option>
                        <option value="200">200%</option>
                      </Select>
                      <Select
                        aria-label="Preview quality"
                        value={quality}
                        onChange={(value) => setQuality(value)}
                      >
                        <option>Auto</option>
                        <option>Full</option>
                        <option>Half</option>
                        <option>Quarter</option>
                        <option>Proxy</option>
                        <option>Optimized</option>
                      </Select>
                    </>
                  )}
                  {renderPaneControls("viewer")}
                </div>
              </div>
              <div className={`viewer-pair${showingBothViewers ? " with-source" : ""}`}
                style={{ "--source-split": `${workspaceLayout.sourceSplit ?? 42}%` } as React.CSSProperties}>
              {(showingSource || showingBothViewers) && sourceAsset && (
                <div className="viewer-monitor" role="region" aria-label="Source viewer"
                  onFocusCapture={() => setViewerMode("source")}
                  onPointerDownCapture={() => setViewerMode("source")}>
                <SourceViewer
                  key={`${sourceAsset.id}:${compatibilityPreview(sourceAsset, compatibilitySources.has(sourceAsset.path)) || sourceAsset.optimized || sourceAsset.path}`}
                  previewPath={compatibilityPreview(sourceAsset, compatibilitySources.has(sourceAsset.path)) || sourceAsset.optimized || sourceAsset.path}
                  onPreviewError={useCompatiblePreview}
                  asset={sourceAsset}
                  fps={project.fps}
                  editRef={sourceEdit}
                  playbackRef={sourcePlaybackRef}
                  jump={source?.jump}
                  initialSession={sourceSessionsRef.current[sourceAsset.id]}
                  onSessionChange={(session) => {
                    sourceSessionsRef.current[sourceAsset.id] = session;
                  }}
                  playing={playing}
                  pauseProgram={() => setPlaying(false)}
                  close={() => {
                    sourcePlaybackRef.current?.pause();
                    delete sourceSessionsRef.current[sourceAsset.id];
                    setSource(undefined);
                    setViewerMode("program");
                  }}
                  reveal={source?.clip && project.clips.some(({ id }) => id === source.clip) ? (at) => {
                    revealSourceFrame(source.clip!, at);
                    setViewerMode("program");
                  } : undefined}
                  add={(range) => {
                    addAsset(sourceAsset.id, undefined, undefined, undefined, false, effectiveSourceRange(sourceAsset, range));
                    setViewerMode("program");
                  }}
                  tracks={project.tracks.filter((track) => track.kind === (sourceAsset.kind === "audio" ? "audio" : "video") && !track.locked)}
                  saveSubclip={(name, span) => commit((p) => ({ ...p, assets: p.assets.map((asset) =>
                    asset.id === sourceAsset.id ? { ...asset, sourceRanges: [...(asset.sourceRanges ?? []), { id: uid(), name, ...span }] } : asset) }))}
                  deleteSubclip={(id) => commit((p) => ({ ...p, assets: p.assets.map((asset) =>
                    asset.id === sourceAsset.id ? { ...asset, sourceRanges: asset.sourceRanges?.filter((item) => item.id !== id) } : asset) }))}
                  fourPoint={range && sourceAsset.kind !== "audio" ? (track, mode, sourceRange) => {
                    const item = { ...newClip(track, range.start, sourceAsset), source: sourceRange.start,
                      length: sourceRange.end - sourceRange.start };
                    try {
                      const next = fourPointEdit(project, item, range, mode);
                      commit(() => next);
                      seek(range.start);
                      setClipSelection(item.id);
                      setViewerMode("program");
                    } catch (error) { setNotice(errorMessage(error)); }
                  } : undefined}
                  audioTracks={sourceAsset.kind === "video" && sourceAsset.audio
                    ? project.tracks.filter((track) => track.kind === "audio" && !track.locked) : []}
                  edit={(track, mode, range, patch, channel) =>
                    placeSource(sourceAsset, track, mode, effectiveSourceRange(sourceAsset, range), patch, channel)}
                  drag={(event, range) =>
                    drag.begin(event, {
                      kind: "media",
                      id: sourceAsset.id,
                      label: sourceAsset.name,
                      range: effectiveSourceRange(sourceAsset, range),
                    })}
                  ignoreClick={drag.preventDragClick}
                />
                </div>
              )}
              {showingBothViewers && (
                <div role="separator" className="source-resize" tabIndex={0}
                  aria-label="Resize source and timeline viewers" aria-orientation="vertical"
                  aria-valuemin={22} aria-valuemax={74} aria-valuenow={workspaceLayout.sourceSplit ?? 42}
                  onKeyDown={(event) => {
                    const offsets = { ArrowLeft: -2, ArrowRight: 2 };
                    const delta = offsets[event.key as keyof typeof offsets];
                    if (delta === undefined) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setWorkspaceLayout((layout) => ({ ...layout, sourceSplit: clamp((layout.sourceSplit ?? 42) + delta, 22, 74) }));
                  }}
                  onDoubleClick={() => setWorkspaceLayout((layout) => ({ ...layout, sourceSplit: 42 }))}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    sourceResize.current = { startX: event.clientX, width: event.currentTarget.parentElement!.clientWidth,
                      split: workspaceLayout.sourceSplit ?? 42 };
                  }}
                  onPointerMove={(event) => {
                    if (!sourceResize.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                    const { startX, width, split } = sourceResize.current;
                    const sourceSplit = clamp(Math.round(split + (event.clientX - startX) / Math.max(1, width) * 100), 22, 74);
                    setWorkspaceLayout((layout) => ({ ...layout, sourceSplit }));
                  }}
                  onLostPointerCapture={() => { sourceResize.current = null; }}
                />
              )}
              {(!showingSource || showingBothViewers) && (
              <div className="viewer-monitor" role="region" aria-label="Timeline viewer">
              <div className="viewer-body">
                {showCachedProgram?.url ? <RenderCachePreview key={showCachedProgram.id} url={showCachedProgram.url}
                  time={time - showCachedProgram.range.start} fps={project.fps} rate={shuttleRate} failed={() =>
                    setRenderCache((item) => item?.id === showCachedProgram.id ? { ...item, url: undefined, error: "Cached playback unavailable" } : item)} /> : <Viewer
                  project={previewProject}
                  motionPath={panel === "Motion" && !previewingBeforePreset && !isLocked ? clip : undefined}
                  time={presetSample?.at ?? time}
                  playing={playing || scrubbing}
                  playbackRate={shuttleRate}
                  scrubbing={scrubbing}
                  quality={previewBudget > 0 && (quality === "Full" || quality === "Optimized" || quality === "Auto") ? "Half" : quality}
                  compatibilitySources={compatibilitySources}
                  onPreviewError={useCompatiblePreview}
                  zoom={viewerZoom}
                  guide={viewerGuide}
                  background={viewerBackground}
                  backgroundColor={viewerColor}
                  selected={previewingBeforePreset ? undefined : selected}
                  maskEdit={previewingBeforePreset ? undefined : maskEdit}
                  bypassGrade={bypassGrade && mode === "Color"}
                  textDraft={previewingBeforePreset ? undefined : textDraft}
                  pointPicker={!previewingBeforePreset && pickingReframe && clip ? {
                    clipId: clip.id, choose: sampleReframe, cancel: () => setReframePick(undefined),
                  } : undefined}
                  colorPicker={!previewingBeforePreset && pickingChroma ? {
                    clipId: clip.id,
                    choose: choosePreviewColor,
                    cancel: () => setColorPickClip(null),
                  } : undefined}
                  onSelect={(id) => {
                    if (previewingBeforePreset) return;
                    setPlaying(false);
                    if (id !== selected || selectedIds.size > 1)
                      setClipSelection(id);
                    if (panel === "Mask" || id !== selected)
                      setPanel("Video");
                  }}
                  onMove={(id, change) => { if (!previewingBeforePreset) patchClip(id, change, false); }}
                />}
                {!project.clips.length && (
                  <div className="viewer-empty">
                    <Clapperboard size={31} />
                    <strong>Your timeline starts here</strong>
                    <span>Add media from the library.</span>
                  </div>
                )}
              </div>
              <div className="transport-panel">
                <input
                  className="viewer-scrub"
                  aria-label="Viewer playhead"
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={1 / project.fps}
                  value={time}
                  style={{ "--scrub-pct": `${duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0}%` } as React.CSSProperties}
                  onChange={(event) => scrubPreview(+event.currentTarget.value)}
                />
                <div className="transport">
                  <div className="viewer-tools">
                    <CanvasMenu
                      project={project}
                      original={
                        selectedAsset?.kind !== "audio" && selectedAsset
                          ? selectedAsset
                          : project.assets.find(
                              (asset) => asset.kind !== "audio",
                            )
                      }
                      change={updateCanvas}
                      custom={() => setDialog("canvas")}
                    />
                    <IconButton label="Audio while scrubbing" active={scrubEnabled} onClick={() => {
                      setScrubEnabled((value) => !value);
                      setScrubbing(false);
                    }}><AudioLines size={15} /></IconButton>
                    <IconButton
                      label="Fullscreen viewer"
                      onClick={() => {
                        if (document.fullscreenElement)
                          void document
                            .exitFullscreen()
                            .catch((error) => setNotice(errorMessage(error)));
                        else
                          void document
                            .querySelector('[aria-label="Timeline viewer"] .viewer-body')
                            ?.requestFullscreen()
                            .catch((error) => setNotice(errorMessage(error)));
                      }}
                    >
                      <Maximize />
                    </IconButton>
                  </div>
                  <div className="transport-actions">
                    <IconButton
                      label="Previous frame" shortcut={shortcuts.previousFrame}
                      onClick={() => seek(time - 1 / project.fps)}
                    >
                      <ChevronLeft />
                    </IconButton>
                    <button
                      type="button"
                      className="icon-button transport-play-btn"
                      aria-label={playing ? "Pause" : "Play"}
                      title={`${playing ? "Pause" : "Play"} (${shortcuts.play})`}
                      disabled={!duration}
                      onClick={togglePlay}
                    >
                      {playing ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                    <IconButton
                      label="Next frame" shortcut={shortcuts.nextFrame}
                      onClick={() => seek(time + 1 / project.fps)}
                    >
                      <ChevronRight />
                    </IconButton>
                  </div>
                  <div className="timecode">
                    <AudioBalanceMeter
                      meterDb={[meterDb[0] ?? -60, meterDb[1] ?? -60]}
                      meterSource={meterSource}
                      pan={clip ? (clip.audioStrip?.pan ?? 0) : (rootProject.audioMix?.master?.pan ?? 0)}
                      masterGain={clip ? clip.volume : (rootProject.audioMix?.master?.gain ?? 100)}
                      dockOpen={showAudioMeterDock}
                      hasActiveTarget={Boolean(clip)}
                      locked={Boolean(clip && isLocked)}
                      onToggleDock={() => {
                        setShowAudioMeterDock((open) => {
                          const next = !open;
                          if (next && timelineCollapsed) {
                            setWorkspaceLayout((layout) => ({ ...layout, timelineCollapsed: false }));
                          }
                          return next;
                        });
                      }}
                    />
                    <button type="button" title={`Go to timecode (${shortcuts.goToTimecode})`}
                      aria-label="Go to timecode" onClick={() => setDialog("timecode")}>{timecode(time, project.fps)}</button>
                    <span>/ {timecode(duration, project.fps)}</span>
                    {droppedFrames > 0 && (
                      <span className="dropped-badge" title="Dropped video frames during program playback" aria-label="Dropped frames">{droppedFrames} dropped</span>
                    )}
                    {playing && shuttleRate !== 1 && <span className="shuttle-rate"> {shuttleRate}×</span>}
                  </div>
                </div>
              </div>
              </div>
              )}
              </div>
            </section>
              ),
              inspector: (
                <aside
                  key="inspector"
                  className={`inspector pane${dragTargetPanel === "inspector" ? " pane-drop-target" : ""}`}
                  aria-label={t(mode === "Color" ? "Color inspector" : "Clip inspector")}
                  tabIndex={-1}
                  data-editor-pane
                  {...paneDropProps("inspector")}
                >
                  <div className="pane-chrome">
                    <span
                      className="pane-drag-handle"
                      title={t("Drag header to move panel")}
                      {...paneDragHandleProps("inspector")}
                    >
                      <GripVertical size={12} /> {t(activePanelTitles.inspector)}
                    </span>
                    {renderPaneControls("inspector")}
                  </div>
              {pluginPanel?.panel.slot === "inspector" ? renderPlugin("inspector") : mode === "Color" ? (
                timelineCollapsed ? (
                  <ColorScroll label="Looks and LUTs">
                    {colorLooks}
                  </ColorScroll>
                ) : colorWorkspaceNode
              ) : transitionClip?.transition ? (
                <>
                  <header className="panel-header">
                    Transition properties
                  </header>
                  <div className="inspector-fields">
                    <label className="field">
                      <span>Transition</span>
                      <Select
                        value={transitionClip.transition.kind}
                        onChange={(value) =>
                          applyTransition(
                            transitionClip.id,
                            value as CutTransition["kind"],
                          )
                        }
                        aria-label="Transition type"
                      >
                        {Object.entries(transitionNames).filter(([id]) =>
                          id === transitionClip.transition?.kind || presets.catalog?.entries.some((entry) =>
                            entry.kind === "transition" && presets.recipe("transition", entry.id)?.operation === id),
                        ).map(([id, label]) => (
                          <option value={id} key={id}>{id === "t004" ? "J-cut (incoming audio)" : id === "t005" ? "L-cut (outgoing audio)" : label}</option>
                        ))}
                      </Select>
                    </label>
                    <TransitionMatteControls
                      key={transitionClip.transition.kind}
                      cut={transitionClip.transition}
                      model={cutVisual(transitionClip.transition.kind)}
                      assets={project.assets}
                      clips={project.clips}
                      incoming={transitionClip}
                      change={(matte) => patchClip(transitionClip.id,{ transition:{ ...transitionClip.transition!,...matte } },false)}
                    />
                    <SceneCutControls clip={transitionClip} project={project}
                      change={(delta)=>patchClip(transitionClip.id,{transition:{...transitionClip.transition!,...delta}},false)}
                      editClip={(id,delta)=>patchClip(id,delta,false)}
                      track={()=> { void followCutPoint(transitionClip); }} />
                    {(!isEditorialCut(transitionClip.transition.kind) || ["lead", "tail", "bridge"].includes(cutEdit(transitionClip.transition.kind) ?? "")) && <label className="field">
                      <span>Duration (s)</span>
                      <input
                        type="number"
                        min={1 / project.fps}
                        max={5}
                        step={0.1}
                        defaultValue={Number(
                          transitionClip.transition.duration.toFixed(3),
                        )}
                        key={transitionClip.transition.duration}
                        onBlur={(e) => {
                          const next = Number(e.currentTarget.value);
                          if (e.currentTarget.value && Number.isFinite(next))
                            applyTransition(
                              transitionClip.id,
                              transitionClip.transition!.kind,
                              next,
                            );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                      />
                    </label>}
                    {hasWhoosh(transitionClip.transition.kind) && <label className="field-check">
                      <input type="checkbox" checked={!!transitionClip.transition.whoosh} onChange={(event) =>
                        patchClip(transitionClip.id, { transition: { ...transitionClip.transition!, whoosh: event.target.checked } }, false)} />
                      Transition sound
                    </label>}
                    <button className="subtle wide" onClick={() => {
                      const cut = transitionClip.transition!;
                      const edit = cutEdit(cut.kind);
                      const from = transitionClip.start - (edit === "lead" || edit === "bridge" ? cut.duration
                        : edit ? 0 : cut.centered ? cut.duration / 2 : 0);
                      seek(from - 0.25);
                      transitionPreviewEnd.current = Math.min(duration, Math.max(transitionClip.start, from + cut.duration) + 0.25);
                      setPlaying(true);
                    }}>
                      <Play size={15} /> Preview transition
                    </button>
                    <button
                      className="wide"
                      onClick={() =>
                        applyTransition(transitionClip.id, "remove")
                      }
                    >
                      Remove transition
                    </button>
                  </div>
                </>
              ) : (
                <Inspector
                  project={project}
                  clip={clip}
                  tab={panel}
                  setTab={setInspectorPanel}
                  patch={patchSelected}
                  time={time}
                  toggleKey={toggleKey}
                  openKeyframeGraph={clip && !isLocked && !clip.compound && styleKind(clip) && styleKind(clip) !== "effect"
                    ? () => setDialog("keyframe-graph") : undefined}
                  openMotionRecipes={!isLocked && clip ? () => setDialog("motion-recipes") : undefined}
                  openTransformTools={clip && !isLocked && !clip.compound && (styleKind(clip) === "video" || clip.text !== undefined)
                    ? () => setDialog("transform-tools") : undefined}
                  openCornerPin={canPin ? openCornerPin : undefined}
                  openRetimeCurve={canEditRetime(project, clip) ? () => setDialog("retime-curve") : undefined}
                  openRoomReduction={canReduceRoom ? openRoomReduction : undefined}
                  textValue={
                    clip && clip.id === textDraft?.id
                      ? textDraft.value
                      : undefined
                  }
                  onTextDraft={(value) =>
                    clip && setTextDraft({ id: clip.id, value })
                  }
                  onTextCommit={(value) => clip && commitText(clip.id, value)}
                  onTrackPoint={() => { void followTitlePoint(); }}
                  onTrackEffect={(id) => { void followEffectPoint(id); }}
                  cutoutTools={clip && (() => {
                    const asset = project.assets.find((item) => item.id === clip.assetId);
                    if (!asset || asset.kind === "audio") return null;
                    return <CutoutPanel key={clip.id}
                      clip={clip} asset={asset}
                      job={jobs.find((job) => job.id === cutoutForClip[clip.id])}
                      ready={!activeJob} desktop={io.desktop}
                      pickingColor={pickingChroma}
                      toggleColorPicker={togglePreviewColorPicker}
                      start={() => startBackgroundRemoval(clip, asset)}
                      restore={() => {
                        if (!project.assets.some((item) => item.id === asset.originalAssetId)) return;
                        commit((timeline) => {
                          const remaining = removeCutoutBackdrop(timeline, clip);
                          return { ...remaining, clips: remaining.clips.map((item) => item.id === clip.id
                            ? { ...item, assetId: asset.originalAssetId, effects: item.effects.filter((id) => id !== refineMatteId),
                              linkId: item.linkId === cutoutLinkId(item.id) ? undefined : item.linkId, grades: item.grades?.filter(({ id }) => id !== cutoutBalanceId) } : item) };
                        });
                      }}
                      backgrounds={project.assets.filter((item) => item.kind !== "audio" && item.id !== asset.id &&
                        item.id !== asset.originalAssetId && !missingMedia.has(item.path))}
                      replace={(choice, balance) => replaceBackground(clip, asset, choice, balance)}
                      patch={patchSelected} jobs={() => setDialog("jobs")} />;
                  })()}
                  maskTools={
                    clip && (
                      <>
                      {mask && pluginAsset?.kind === "video" && (
                        <button type="button" className="wide inspector-action" disabled={!!busy || isLocked} onClick={followSelectedMask}>
                          <Crosshair size={15} /> Track mask plane from playhead
                        </button>
                      )}
                      <MaskPanel
                        masks={clip.masks ?? []}
                        active={activeMaskId}
                        select={(id) => {
                          setActiveMaskId(id);
                          setMaskPath(undefined);
                          setMaskVertices(undefined);
                        }}
                        update={(masks) => patchSelected({ masks })}
                        at={roundTime(time - clip.start, project.fps)}
                        length={clip.length}
                        ratio={project.width / project.height}
                        fps={project.fps}
                        seek={(at) => seek(clip.start + at)}
                        guides={maskGuides}
                        drawing={maskPath?.length}
                        setDrawing={drawMask}
                        finishDrawing={finishMask}
                        addPoint={(point) => setMaskPath((path) => path && path.length < maxMaskPoints ? [...path, point] : path)}
                        undoPoint={() =>
                          setMaskPath((points) => points?.slice(0, -1))
                        }
                        toggleGuides={() => {
                          setMaskDraft(null);
                          setMaskPath(undefined);
                          setMaskGuides((value) => !value);
                        }}
                      />
                      </>
                    )
                  }
                  openSettings={() => setDialog("settings")}
                  openMixer={() => setDialog("audio-mixer")}
                  toggleVolumeKey={toggleVolumeKey}
                  reversePlayback={clip && !isLocked && io.desktop && pluginAsset && pluginAsset.kind !== "image"
                    ? () => void reverseClipPlayback(clip) : undefined}
                  editAudioSamples={(first, last, split) => {
                    if (!clip || isLocked) return;
                    try {
                      const pieces = audioSampleEdit(clip, first, last, split);
                      commit((current) => ({ ...current, clips: current.clips.flatMap((entry) => entry.id === clip.id ? pieces : [entry]) }));
                      setClipSelection(pieces[0].id);
                    } catch (error) { setNotice(errorMessage(error)); }
                  }}
                  seek={seek}
                />
              )}
            </aside>
              ),
            };
            const floatingPanels = workspaceLayout.floating ?? {};
            const hiddenPanels = new Set(workspaceLayout.hidden ?? []);
            const maxPanel = workspaceLayout.maximized && workspaceLayout.maximized !== "timeline" ? workspaceLayout.maximized : null;
            const gridTracks: string[] = [];
            const gridChildren: ReactNode[] = [];
            if (pluginPanel?.panel.slot === "toolbar") {
              gridTracks.push("auto");
              gridChildren.push(<div key="plugin-toolbar" className="plugin-toolbar-dock pane">{renderPlugin("toolbar")}</div>);
            }
            if (maxPanel) {
              gridTracks.push("minmax(0, 1fr)");
              gridChildren.push(panes[maxPanel]);
            } else {
              let lastExpanded: WorkspacePanel | null = null;
              for (const panelId of workspaceLayout.order) {
                if (floatingPanels[panelId]) continue;
                if (aiStudioOpen && isNarrowViewport && panelId === "inspector") continue;
                if (hiddenPanels.has(panelId)) {
                  gridTracks.push("28px");
                  gridChildren.push(
                    <button
                      key={`collapsed-${panelId}`}
                      type="button"
                      className="pane pane-collapsed-tab"
                      title={`${t("Add")} ${t(activePanelTitles[panelId])}`}
                      onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelHidden(layout, panelId))}
                    >
                      <Plus size={12} />
                      <span>{t(activePanelTitles[panelId])}</span>
                    </button>,
                  );
                  continue;
                }
                if (lastExpanded) {
                  const leftPanel = lastExpanded;
                  const rightPanel = panelId;
                  gridTracks.push("6px");
                  gridChildren.push(
                    <div
                      key={`resize-${leftPanel}-${rightPanel}`}
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize ${activePanelTitles[leftPanel]} and ${activePanelTitles[rightPanel]}`}
                      className="workspace-resize"
                      title={t("Drag to resize panels · Double-click to reset")}
                      onDoubleClick={() =>
                        setWorkspaceLayout((layout) => ({
                          ...layout,
                          sizes: { ...defaultModeLayouts[activeWorkspaceMode].sizes },
                        }))
                      }
                      onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId);
                        workspaceResizeDrag.current = {
                          left: leftPanel,
                          right: rightPanel,
                          startX: event.clientX,
                          width: workspaceRef.current?.clientWidth || window.innerWidth,
                          sizes: { ...workspaceLayout.sizes },
                        };
                      }}
                      onPointerMove={(event) => {
                        const dragState = workspaceResizeDrag.current;
                        if (!dragState || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                        const deltaX = event.clientX - dragState.startX;
                        setWorkspaceLayout((layout) =>
                          resizeAdjacentPanels(
                            { ...layout, sizes: dragState.sizes },
                            dragState.left,
                            dragState.right,
                            dragState.sizes,
                            deltaX,
                            dragState.width,
                          ),
                        );
                      }}
                      onPointerUp={() => {
                        workspaceResizeDrag.current = null;
                      }}
                      onPointerCancel={() => {
                        workspaceResizeDrag.current = null;
                      }}
                    />,
                  );
                }
                lastExpanded = panelId;
                gridTracks.push(`minmax(${panelWidths[panelId]}px, ${workspaceLayout.sizes[panelId]}fr)`);
                gridChildren.push(panes[panelId]);
              }
            }
            const floatingUpper = floatingOrder
              .filter((id): id is WorkspacePanel => id !== "timeline" && Boolean(floatingPanels[id]));
            return (
              <>
                <div
                  ref={workspaceRef}
                  className={`workspace${pluginPanel?.panel.slot === "toolbar" ? " with-plugin-toolbar" : ""}${draggedPanel ? " is-dragging-panel" : ""}`}
                  style={{ gridTemplateColumns: gridTracks.join(" ") }}
                >
                  {gridChildren}
                </div>
                {floatingUpper.map((panelId, orderIdx) => (
                  <FloatingPanelWindow
                    key={`float-${panelId}`}
                    panelId={panelId}
                    title={t(activePanelTitles[panelId])}
                    bounds={floatingPanels[panelId]!}
                    zIndex={35 + orderIdx}
                    onFocus={() => bringFloatingToFront(panelId)}
                    onMoveOrResize={(patch) =>
                      setWorkspaceLayout((layout) => updateFloatingPanelBounds(layout, panelId, patch))
                    }
                    onRestore={() =>
                      setWorkspaceLayout((layout) => restoreFloatingPanel(layout, panelId))
                    }
                    onMinimize={() =>
                      setWorkspaceLayout((layout) => minimizeFloatingPanel(layout, panelId))
                    }
                  >
                    {panes[panelId]}
                  </FloatingPanelWindow>
                ))}
              </>
            );
          })()}
          {!timelineFloated && (
          <div
            className="timeline-resize"
            title={t("Drag to resize timeline and panels · Double-click to reset")}
            role="separator"
            aria-label="Timeline height"
            aria-orientation="horizontal"
            aria-controls="editor-timeline-pane"
            aria-valuemin={14}
            aria-valuemax={78}
            aria-valuenow={Math.round(timelineHeight)}
            tabIndex={0}
            onDoubleClick={() =>
              setWorkspaceLayout((layout) => ({ ...layout, timeline: defaultModeLayouts[activeWorkspaceMode].timeline, timelineCollapsed: false }))
            }
            onKeyDown={(event) => {
              const step = event.shiftKey ? 5 : 1;
              const size = event.key === "Home" ? 14 : event.key === "End" ? 78
                : event.key === "ArrowUp" ? timelineHeight + step : event.key === "ArrowDown" ? timelineHeight - step : undefined;
              if (size === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              setTimelineHeight(clamp(size, 14, 78));
            }}
            onPointerDown={(event) =>
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                setTimelineHeight(
                  clamp(
                    100 - (event.clientY / window.innerHeight) * 100,
                    14,
                    78,
                  ),
                );
            }}
          />
          )}
          {(() => {
            const timelineSection = (
          <section id="editor-timeline-pane" className="timeline pane" aria-label={t("Timeline")} tabIndex={-1} data-editor-pane>
            <div
              className="sequence-tabs"
              aria-label="Timeline tabs"
              {...(!timelineFloated ? paneDragHandleProps("timeline") : {})}
            >
              {openTimelines.map((item) => {
                const key = timelineKey(item);
                return (
                  <div
                    key={key}
                    className={
                      key === timelineKey(activeAddress) ? "current" : ""
                    }
                  >
                    <button
                      type="button"
                      onClick={() => switchTimeline(item)}
                    >
                      {item.path.length > 0 && <Layers size={13} />}
                      {timelineName(item)}
                    </button>
                    {(item.sequence || item.path.length > 0) && (
                      <IconButton
                        label={`Close ${timelineName(item)}`}
                        onClick={() => closeTimeline(item)}
                      >
                        <X />
                      </IconButton>
                    )}
                  </div>
                );
              })}
              <IconButton label="Add timeline" onClick={addTimeline}>
                <Plus />
              </IconButton>
              {closedSequences.length > 0 && (
                <div className="sequence-reopen">
                  <Select aria-label="Reopen timeline" value="" onChange={(id) => {
                    if (id) switchTimeline({ sequence: id, path: [] });
                  }}>
                    <option value="" disabled>Reopen timeline</option>
                    {closedSequences.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </Select>
                </div>
              )}
              <div className="sequence-tab-actions">
                {(workspaceLayout.hidden ?? []).map((panelId) => (
                  <button
                    key={`restore-${panelId}`}
                    type="button"
                    className="pane-add-chip"
                    onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelHidden(layout, panelId))}
                  >
                    <Plus size={12} /> Add {t(activePanelTitles[panelId])}
                  </button>
                ))}
                {!timelineFloated && (
                  <button
                    type="button"
                    className="pane-chrome-btn"
                    title={t("Pop out floating timeline")}
                    aria-label="Float timeline"
                    onClick={() => floatPanelAt("timeline")}
                  >
                    <PictureInPicture2 size={12} />
                  </button>
                )}
                {timelineCollapsed ? (
                  <button
                    type="button"
                    className="pane-add-chip is-timeline"
                    title={t("Add timeline to workspace")}
                    aria-label="Add timeline to workspace"
                    onClick={() =>
                      setWorkspaceLayout((layout) => ({
                        ...layout,
                        maximized: layout.maximized === "timeline" ? null : layout.maximized,
                        timelineCollapsed: false,
                      }))
                    }
                  >
                    <Plus size={12} /> {t("Add timeline")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pane-chrome-btn"
                    title={t("Remove timeline from workspace")}
                    aria-label="Remove timeline"
                    onClick={() =>
                      setWorkspaceLayout((layout) => ({
                        ...layout,
                        maximized: layout.maximized === "timeline" ? null : layout.maximized,
                        timelineCollapsed: true,
                      }))
                    }
                  >
                    <Minus size={12} />
                  </button>
                )}
                <button
                  type="button"
                  className="pane-chrome-btn"
                  title={timelineMaximized ? t("Restore panels") : t("Maximize timeline")}
                  aria-label={timelineMaximized ? "Restore timeline" : "Maximize timeline"}
                  onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelMaximized(layout, "timeline"))}
                >
                  {timelineMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                </button>
              </div>
            </div>
            <div className="timeline-workspace-row">
            <div className="timeline-main-col">
            <div className="timeline-tools">
              <div className="track-add" ref={trackMenuRef}>
                <IconButton
                  label="Add track"
                  onClick={() => setTrackMenu((v) => !v)}
                >
                  <Plus />
                </IconButton>
                {trackMenu && (
                  <div className="menu track-menu">
                    {(["video", "audio", "text", "effect"] as const).map(
                      (kind) => (
                        <button
                          key={kind}
                          onClick={() => {
                            commit((p) => ({
                              ...p,
                              tracks: [
                                ...p.tracks.slice(
                                  0,
                                  p.tracks.findIndex((t) => t.kind === kind) <
                                    0
                                    ? p.tracks.length
                                    : p.tracks.findIndex(
                                        (t) => t.kind === kind,
                                      ),
                                ),
                                createTrack(
                                  kind,
                                  p.tracks.filter((t) => t.kind === kind)
                                    .length + 1,
                                ),
                                ...p.tracks.slice(
                                  p.tracks.findIndex((t) => t.kind === kind) <
                                    0
                                    ? p.tracks.length
                                    : p.tracks.findIndex(
                                        (t) => t.kind === kind,
                                      ),
                                ),
                              ],
                            }));
                            setTrackMenu(false);
                          }}
                        >
                          <Plus />
                          {kind === "effect"
                            ? "Effects"
                            : kind === "text"
                              ? "Title"
                              : kind === "audio"
                                ? "Audio"
                                : "Video"}{" "}
                          track
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
              <IconButton
                label="Split"
                shortcut={shortcuts.split}
                disabled={!selectedIds.size}
                onClick={() => split()}
              >
                <Scissors />
              </IconButton>
              <IconButton
                label="Snap"
                shortcut={shortcuts.snap}
                active={snap}
                onClick={() => setSnap((s) => !s)}
              >
                <Magnet />
              </IconButton>
              <IconButton
                label="Ripple"
                shortcut={shortcuts.toggleRipple}
                active={ripple}
                onClick={() => setRipple((r) => !r)}
              >
                <AudioLines />
              </IconButton>
              <Select
                aria-label="Nudge mode"
                title={`Nudge mode: ${nudgeMode}`}
                compactLabel={<MoveHorizontal size={14} />}
                value={nudgeMode}
                onChange={(value) => setNudgeMode(value as NudgeMode)}
              >
                <option value="move">Nudge clip</option>
                <option value="head">Nudge start</option>
                <option value="tail">Nudge end</option>
              </Select>
              <Select
                aria-label="Audio automation"
                title={audioEnvelope === "gain" ? "Volume keyframes" : audioEnvelope === "draw-gain" ? "Draw volume envelope" : audioEnvelope === "pan" ? "Draw pan envelope" : "Audio automation off"}
                compactLabel={<SlidersHorizontal size={14} />}
                value={audioEnvelope}
                onChange={(value) => setAudioEnvelope(value as TimelineAudioMode | "off")}
              >
                <option value="off">Audio automation off</option>
                <option value="gain">Volume keyframes</option>
                <option value="draw-gain">Draw volume envelope</option>
                <option value="pan">Draw pan envelope</option>
              </Select>
              {io.desktop && <IconButton label="Record voice-over" disabled={!!busy} onClick={() => openRecorder("microphone")}><Mic size={16} /></IconButton>}
              <div className="separator" />
              <IconButton
                label="Undo" shortcut={shortcuts.undo}
                disabled={!history.past.length}
                onClick={undo}
              >
                <Undo2 />
              </IconButton>
              <IconButton
                label="Redo" shortcut={shortcuts.redo}
                disabled={!history.future.length}
                onClick={redo}
              >
                <Redo2 />
              </IconButton>
              <IconButton
                label="Create compound clip"
                shortcut={shortcuts.compound}
                disabled={!canCompound}
                onClick={makeCompound}
              >
                <Layers />
              </IconButton>
              <IconButton
                label="Duplicate clip" shortcut={shortcuts.duplicate}
                disabled={!clip || isLocked}
                onClick={duplicate}
              >
                <Copy />
              </IconButton>
              <IconButton
                label="Delete clip" shortcut={shortcuts.remove}
                disabled={!clip || isLocked}
                onClick={remove}
              >
                <X />
              </IconButton>
              <IconButton
                label="Previous keyframe" shortcut={shortcuts.previousKey}
                onClick={() => jumpKey(-1)}
                disabled={!clip?.keys.length}
              >
                <ChevronLeft />
              </IconButton>
              <IconButton
                label="Toggle transform keyframe" shortcut={shortcuts.transformKey}
                onClick={() => toggleKey()}
                disabled={!clip || isLocked}
              >
                <Diamond />
              </IconButton>
              <IconButton
                label="Next keyframe" shortcut={shortcuts.nextKey}
                onClick={() => jumpKey(1)}
                disabled={!clip?.keys.length}
              >
                <ChevronRight />
              </IconButton>
              <div className="range-tools">
                <IconButton
                  label="Add marker" shortcut={shortcuts.marker}
                  onClick={addMarker}
                  disabled={!duration}
                >
                  <Flag />
                </IconButton>
                <IconButton
                  label="Set In"
                  shortcut={shortcuts.in}
                  active={project.rangeIn != null}
                  disabled={!duration}
                  onClick={() => setRangePoint("rangeIn")}
                >
                  <ArrowRightToLine />
                </IconButton>
                <IconButton
                  label="Set Out"
                  shortcut={shortcuts.out}
                  active={project.rangeOut != null}
                  disabled={!duration}
                  onClick={() => setRangePoint("rangeOut")}
                >
                  <ArrowLeftFromLine />
                </IconButton>
                <IconButton
                  label={range ? "Loop marked range" : "Loop selected clips"} shortcut={shortcuts.loopRange}
                  active={loopRange && !!playbackRange}
                  disabled={!playbackRange}
                  onClick={() => setLoopRange((v) => !v)}
                >
                  <Repeat />
                </IconButton>
                <IconButton
                  label="Clear marked range" shortcut={shortcuts.clearRange}
                  disabled={
                    project.rangeIn == null && project.rangeOut == null
                  }
                  onClick={clearRange}
                >
                  <Brackets />
                </IconButton>
              </div>
              <div className="spacer" />
              <IconButton label={`Timeline index (${shortcuts.timelineIndex})`} onClick={() => setDialog("timeline-index")}><ListFilter /></IconButton>
              <IconButton label="Fit timeline" shortcut={shortcuts.fit} onClick={fitTimeline}>
                <PanelTopOpen />
              </IconButton>
              <IconButton
                label="Zoom out"
                onClick={() => setPps((v) => Math.max(0.15, v / 1.3))}
              >
                <Minus />
              </IconButton>
              <IconButton
                label="Zoom in"
                onClick={() => setPps((v) => Math.min(260, v * 1.3))}
              >
                <Plus />
              </IconButton>
            </div>
            <Timeline
              key={timelineKey(activeAddress)}
              project={project}
              setPps={setPps}
              openCompound={openCompound}
              current={time}
              selected={selectedIds}
              selectedGaps={selectedIds.size ? [] : selectedGaps}
              audioEnvelope={audioEnvelope === "off" ? undefined : audioEnvelope}
              context={showContext}
              transitionDragging={drag.preview?.item.kind === "transition"}
              pps={pps}
              snap={snap}
              seek={seek}
              scrub={scrubPreview}
              select={setClipSelection}
              selectMany={(ids) => { setClipSelection(ids.at(-1) ?? null); setSelection(ids); }}
              change={changeClip}
              reorderTrack={reorderTrack}
              editMarker={openMarker}
              editTrack={openTrackProperties}
              libraryDragging={!!drag.preview}
              selectedTransition={transitionSelected}
              selectTransition={(id) => {
                setClipSelection(id);
                setTransitionSelected(id);
                setQuery("");
                setTab("Transitions");
              }}
              selectKey={(clip, at) => {
                setClipSelection(clip.id);
                setPanel("Motion");
                seek(clip.start + at);
              }}
              toggleTrack={(id, key) =>
                commit((p) => ({
                  ...p,
                  tracks: p.tracks.map((t) =>
                    t.id === id ? { ...t, [key]: !t[key] } : t,
                  ),
                }))
              }
            />
            </div>
            {showAudioMeterDock && (
              <TimelineAudioMeterDock
                meterDb={[meterDb[0] ?? -60, meterDb[1] ?? -60]}
                meterSource={meterSource}
                pan={clip ? (clip.audioStrip?.pan ?? 0) : (rootProject.audioMix?.master?.pan ?? 0)}
                masterGain={clip ? clip.volume : (rootProject.audioMix?.master?.gain ?? 100)}
                monitorChannel={clip ? clip.audioStrip?.channel : rootProject.audioMix?.master?.channel}
                hasActiveTarget={Boolean(clip)}
                locked={Boolean(clip && isLocked)}
                onClose={() => setShowAudioMeterDock(false)}
                onChangePan={(nextPan) => {
                  if (clip) {
                    if (!isLocked) patchClip(clip.id, { audioStrip: { ...clip.audioStrip, pan: nextPan } }, false);
                    return;
                  }
                  commitRoot((p) => ({
                    ...p,
                    audioMix: { ...p.audioMix, master: { ...p.audioMix?.master, pan: nextPan } },
                  }));
                }}
                onChangeMasterGain={(nextGain) => {
                  if (clip) {
                    if (!isLocked) patchClip(clip.id, { volume: clamp(Math.round(nextGain), 0, 200) }, false);
                    return;
                  }
                  commitRoot((p) => ({
                    ...p,
                    audioMix: { ...p.audioMix, master: { ...p.audioMix?.master, gain: clamp(Math.round(nextGain), 0, 200) } },
                  }));
                }}
                onChangeChannel={(channel) => {
                  if (clip) {
                    if (!isLocked) patchClip(clip.id, { audioStrip: { ...clip.audioStrip, channel } }, false);
                    return;
                  }
                  commitRoot((p) => ({
                    ...p,
                    audioMix: { ...p.audioMix, master: { ...p.audioMix?.master, channel } },
                  }));
                }}
              />
            )}
            </div>
          </section>
            );
            if (mode === "Color" && timelineCollapsed) {
              return (
                <section id="color-grading-dock" className="color-bottom-dock pane" aria-label={t("Color grading")} data-editor-pane>
                  <div className="color-dock-header">
                    <span className="section-label">Color grading</span>
                    <div className="sequence-tab-actions">
                      {(workspaceLayout.hidden ?? []).map((panelId) => (
                        <button
                          key={`restore-color-${panelId}`}
                          type="button"
                          className="pane-add-chip"
                          onClick={() => setWorkspaceLayout((layout) => toggleWorkspacePanelHidden(layout, panelId))}
                        >
                          <Plus size={12} /> Add {t(activePanelTitles[panelId])}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="pane-add-chip"
                        onClick={() =>
                          setWorkspaceLayout((layout) => ({
                            ...layout,
                            maximized: layout.maximized === "timeline" ? null : layout.maximized,
                            timelineCollapsed: false,
                          }))
                        }
                      >
                        {t("Show timeline")}
                      </button>
                    </div>
                  </div>
                  <div className="color-dock-body">
                    {colorWorkspaceNode}
                    <ColorScroll className="color-dock-scope" label="Color scope monitor">
                      {gradedClip ? <ColorScopes clip={gradedClip} stamp={time} bypass={bypassGrade} /> :
                        <p className="color-empty">Select a visual clip and move the playhead over it to view scopes.</p>}
                    </ColorScroll>
                  </div>
                </section>
              );
            }
            if (timelineFloated && workspaceLayout.floating?.timeline) {
              const floatIdx = Math.max(0, floatingOrder.indexOf("timeline"));
              return (
                <FloatingPanelWindow
                  panelId="timeline"
                  title={t("Timeline")}
                  bounds={workspaceLayout.floating.timeline}
                  zIndex={35 + floatIdx}
                  onFocus={() => bringFloatingToFront("timeline")}
                  onMoveOrResize={(patch) =>
                    setWorkspaceLayout((layout) => updateFloatingPanelBounds(layout, "timeline", patch))
                  }
                  onRestore={() =>
                    setWorkspaceLayout((layout) => restoreFloatingPanel(layout, "timeline"))
                  }
                  onMinimize={() =>
                    setWorkspaceLayout((layout) => minimizeFloatingPanel(layout, "timeline"))
                  }
                >
                  {timelineSection}
                </FloatingPanelWindow>
              );
            }
            return timelineSection;
          })()}
          {panelDragPill && (
            <div
              className={`panel-drag-ghost${panelDragPill.swapTarget ? " is-swap" : " is-float"}`}
              style={{ left: panelDragPill.x + 14, top: panelDragPill.y + 14 }}
              aria-hidden="true"
            >
              {panelDragPill.label}
            </div>
          )}

          {tutorialStep !== undefined && rootProject.name === "Learn Cutlane" && <aside className="tutorial-steps" aria-label="Cutlane practice guide">
            <strong>Practice editing</strong>
            <span>{[
              "Preview the sample at the playhead. Space plays and pauses.",
              "Select the practice title and split it at the playhead.",
              "Undo the split to restore the original title.",
              `Practice complete. Try splitting with ${shortcuts.split}.`,
            ][tutorialStep]}</span>
            {tutorialStep === 0 && <button onClick={() => { seek(1); setTutorialStep(1); }}>Move to 1 second</button>}
            {tutorialStep === 1 && <button onClick={() => {
              const item = project.clips.find(({ label }) => label === "Practice title");
              if (!item) return;
              const result = splitAt(project, 1, new Set([item.id]));
              if (result.right.length) {
                commit(() => result.project);
                setSelection(result.right);
              }
              setTutorialStep(2);
            }}>Split practice title</button>}
            {tutorialStep === 2 && <>
              <button onClick={() => { undo(); setSelection([]); setTutorialStep(3); }}>Undo practice split</button>
              <button onClick={() => setTutorialStep(undefined)}>Finish practice</button>
            </>}
            {tutorialStep === 3 && <button onClick={() => setTutorialStep(undefined)}>Finish practice</button>}
            {tutorialStep < 2 && <button onClick={() => setTutorialStep(undefined)}>Close guide</button>}
          </aside>}
          <footer className="status-bar">
            <span>
              {busy ? (
                <>
                  <LoaderCircle size={13} className="spin" /> {busy}
                </>
              ) : (
                notice || (proxyBuilding && `Building preview proxy · ${proxyBuilding}`) ||
                `${project.assets.length} media · ${project.clips.length} clips`
              )}
            </span>
            {notice && (
              <button
                aria-label="Dismiss status"
                onClick={() => setNotice("")}
              >
                <X size={13} />
              </button>
            )}
            {faceScan.current && !!busy && <button type="button" onClick={() => faceScan.current?.abort()}>Cancel analysis</button>}
            <i />
            {currentJob && <button type="button" className="status-job" onClick={() => setDialog("jobs")}
              title={currentJob.detail ?? currentJob.name}>{currentJob.name} · {Math.round(currentJob.progress * 100)}%</button>}
            <span title="Local media and preset cache">Cache {cacheBytes === undefined ? "—"
              : cacheBytes < 1048576 ? `${Math.round(cacheBytes / 1024)} KB`
              : cacheBytes < 1073741824 ? `${(cacheBytes / 1048576).toFixed(1)} MB`
              : `${(cacheBytes / 1073741824).toFixed(1)} GB`}</span>
            <span>{dirty ? "Unsaved" : projectPath ? "Saved" : "Draft"}</span>
            <span>{project.width} × {project.height} · {project.fps} fps</span>
          </footer>
          <AiSidebar
            open={aiStudioOpen}
            width={aiSidebarWidth}
            onResizeWidth={setAiSidebarWidth}
            onClose={() => setAiStudioOpen(false)}
            config={aiConfig}
            onChangeConfig={setAiConfig}
            cliProfileDraft={cliProfileDraft}
            onDismissCliProfile={() => setCliProfileDraft(null)}
            turns={displayedAiTurns}
            busy={aiBusy}
            currentStep={aiCurrentStep}
            lastError={aiLastError}
            projectPath={projectPath}
            onRunPrompt={(p) => void runAiPromptSession(p)}
            onImportImage={importDirectAiImage}
            onStop={() => {
              aiAbortRef.current?.abort();
              setAiCurrentStep("Stopping…");
            }}
            onNewChat={() => {
              aiAbortRef.current?.abort();
              setAiTurns([]);
              aiLastPromptRef.current = "";
              writeAiChat(localStorage, chatKey, []);
              setCliProfileDraft(null);
              setAiLastError(null);
            }}
            onUndoTurn={handleUndoAiTurn}
            onRetryLast={() => {
              if (aiLastPromptRef.current) void runAiPromptSession(aiLastPromptRef.current);
            }}
          />
        </>
      )}

      {!home && mode !== "Photo" &&
        context &&
        menuItem &&
        createPortal(
          <div
            ref={clipMenu}
            className="clip-menu menu"
            role="group"
            aria-label={t("Clip actions")}
            onKeyDown={(event) => {
              const options = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")];
              if (!options.length) return;
              const current = options.indexOf(document.activeElement as HTMLButtonElement);
              const index = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1
                : event.key === "ArrowDown" ? (current + 1) % options.length
                : event.key === "ArrowUp" ? (current - 1 + options.length) % options.length : -1;
              if (index < 0) return;
              event.preventDefault();
              event.stopPropagation();
              options[index].focus();
            }}
            onBlur={(event) => {
              if (context.keyboardOrigin && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)
                && event.relatedTarget !== context.keyboardOrigin) closeContext();
            }}
            style={{
              position: "fixed",
              left: clamp(context.x, 8, Math.max(8, window.innerWidth - 240)),
              top: clamp(context.y, 8, Math.max(8, window.innerHeight - 360)),
              maxHeight: "calc(100vh - 20px)",
              overflowY: "auto",
            }}
          >
            {(() => {
              const menuAsset = project.assets.find(({ id }) => id === menuItem.assetId);
              return menuAsset && menuAsset.kind === "image" ? (
                <button onClick={() => contextAction(() => openImageInPhotoStudio(menuAsset))}>
                  <ImageIcon size={15} /> Open in Photo Studio
                </button>
              ) : null;
            })()}
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                split(false);
              })}
              disabled={menuLocked}
            >
              <Scissors size={15} /> Split at playhead
            </button>
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                duplicate();
              })}
              disabled={menuLocked}
            >
              <Copy size={15} /> Duplicate clip
            </button>
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                toggleKey();
              })}
              disabled={menuLocked}
            >
              <Sparkles size={15} /> Add / toggle keyframe
            </button>
            <button
              disabled={menuLocked || !!menuItem.compound || styleKind(menuItem) === "effect"}
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                setDialog("keyframe-graph");
              })}
            >
              <SlidersHorizontal size={15} /> Keyframe graph
            </button>
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                setDialog("keyframe-cleanup");
              })}
            >
              <Workflow size={15} /> Smooth keyframes
            </button>
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                setDialog("speed-ramps");
              })}
              disabled={menuLocked}
            >
              <Sliders size={15} /> Speed &amp; ramp
            </button>
            {io.desktop && project.assets.some(({ id, kind }) => id === menuItem.assetId && kind === "video") && (
              <button
                onClick={() => contextAction(() => void reverseClipPlayback(menuItem))}
                disabled={menuLocked || !!busy || activeJob}
              >
                <Rewind size={15} /> Reverse clip
              </button>
            )}
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                setMode("Color");
                setPanel("Color");
              })}
            >
              <Palette size={15} /> Color grade
            </button>
            <button
              onClick={() => contextAction(() => {
                setClipSelection(menuItem.id);
                setTab("Animations");
              })}
            >
              <Sparkles size={15} /> Animations &amp; motion
            </button>
            <button
              onClick={() => contextAction(() => {
                commit((p) => ({
                  ...p,
                  clips: p.clips.map((c) =>
                    c.id === menuItem.id
                      ? { ...c, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }
                      : c,
                  ),
                }));
              })}
              disabled={menuLocked}
            >
              <Undo2 size={15} /> Reset transform
            </button>
            <button
              onClick={() => contextAction(() => {
                commit((p) => ({
                  ...p,
                  clips: p.clips.map((c) =>
                    c.id === menuItem.id ? { ...c, volume: c.volume > 0 ? 0 : 1 } : c,
                  ),
                }));
              })}
              disabled={menuLocked}
            >
              <Volume2 size={15} /> {menuItem.volume > 0 ? "Mute clip" : "Unmute clip"}
            </button>
            <button
              title={shortcuts.compound}
              onClick={() => contextAction(makeCompound)}
              disabled={!canCompound}
            >
              <Layers size={15} /> Create compound clip
            </button>
            {selectedIds.size > 1 && <button onClick={() => contextAction(() => updateClipLinks(true))}>
              <Link2 size={15} /> Link selected clips
            </button>}
            {menuItem.linkId && <button onClick={() => contextAction(() => updateClipLinks(false))}>
              <Link2 size={15} /> Unlink clips
            </button>}
            {gapBeforeMenuItem && endOf(gapBeforeMenuItem) < menuItem.start - 0.002 && (
              <button onClick={() => contextAction(() => closeGap(menuItem, gapBeforeMenuItem))}>
                <Magnet size={15} /> Close gap before clip
              </button>
            )}
            {io.desktop && project.assets.some(({ id, kind }) => id === menuItem.assetId && kind === "video") &&
              project.tracks.some(({ id, kind, locked }) => id === menuItem.trackId && kind === "video" && !locked) &&
              <button onClick={() => contextAction(() => void freezeFrame(menuItem))}><ImageIcon size={15} /> Insert freeze frame</button>}
            {menuItem.compound && (
              <button
                onClick={() => contextAction(() => openCompound(menuItem.id))}
              >
                <Layers size={15} /> Open compound timeline
              </button>
            )}
            {menuItem.compound && (
              <button
                onClick={() => contextAction(() => ungroup(menuItem))}
                disabled={menuLocked}
              >
                <Brackets size={15} /> Break apart compound clip
              </button>
            )}
            <button
              onClick={() => contextAction(() => moveToLayer(menuItem, -1))}
              disabled={menuLocked}
            >
              <ChevronUp size={15} /> Move to layer above
            </button>
            <button
              onClick={() => contextAction(() => moveToLayer(menuItem, 1))}
              disabled={menuLocked}
            >
              <ChevronDown size={15} /> Move to layer below
            </button>
            <button
              onClick={() =>
                contextAction(() =>
                  selectedIds.size > 1 ? remove() : remove(menuItem.id),
                )
              }
              disabled={menuLocked}
            >
              <X size={15} />{" "}
              {selectedIds.size > 1 ? "Delete selected clips" : "Delete clip"}
            </button>
            {!menuLocked && canTranscribe && menuItem.id === selected && (
              <button onClick={() => contextAction(openSpeech)}><AudioLines size={15} /> Speech editing</button>
            )}
            <button onClick={() => contextAction(() => copyAttributes(menuItem))}><Copy size={15} /> Copy attributes</button>
            {styleKind(menuItem) && <button onClick={() => contextAction(() => {
              setClipSelection(menuItem.id);
              setDialog("clip-presets");
            })}><Star size={15} /> My clip presets</button>}
            {attributeSource && attributeTargets().length > 0 &&
              <button onClick={() => contextAction(() => setDialog("paste-attributes"))}><Copy size={15} /> Paste attributes</button>}
            {!menuLocked && menuItem.volume > 0
              && project.tracks.some(({ id, kind }) => id === menuItem.trackId && kind === "video")
              && project.assets.some(({ id, audio }) => id === menuItem.assetId && audio) &&
              <button onClick={() => contextAction(() => detachAudio(menuItem))}><AudioLines size={15} /> Detach audio</button>}
            {io.desktop && project.assets.some(({ id, audio }) => id === menuItem.assetId && audio) &&
              <button disabled={!!busy || activeJob} onClick={() => contextAction(() => void extractAudio(menuItem))}>
                <Download size={15} /> Extract audio to WAV
              </button>}
          </div>,
          document.body,
        )}
      {!home && drag.preview && (
        <div
          className="library-drag"
          aria-hidden="true"
          style={{
            transform: `translate(${drag.preview.x + 14}px,${drag.preview.y + 13}px)`,
          }}
        >
          {dragPreview(drag.preview.item, project, presets)}
        </div>
      )}
      <AppUpdatePrompt
        updates={appUpdates}
        visible={!dialog && !localOnly && !changingLocalOnly && (home || mode !== "Photo")}
        installBlocked={updateInstallBlocked}
        open={(action) => {
          openSettingsModal("updates");
          if (action === "download") appUpdates.download();
          if (action === "install") installUpdate();
        }}
        t={t}
      />
      {dialog && (
        <div
          className={dialog === "speech" ? "modal-background speech-background" : "modal-background"}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !installingUpdate) cancelOpenDialog();
          }}
        >
          <section
            ref={modal}
            className={dialog === "transcript-assembly" ? "modal transcript-assembly-modal" : dialog === "keyframe-graph" ? "modal keyframe-graph-modal" : "modal"}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t(dialogNames[dialog])}
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              const stops = [...event.currentTarget.querySelectorAll<HTMLElement>(
                "button, input, select, textarea, a[href], summary, [tabindex]",
              )].filter((element) => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0);
              const edge = event.shiftKey ? stops[0] : stops.at(-1);
              if (!stops.includes(document.activeElement as HTMLElement) || document.activeElement === edge) {
                event.preventDefault();
                (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
              }
            }}
          >
            <header>
              <h2>
                {dialog === "preferences" || dialog === "shortcuts" || dialog === "jobs" || dialog === "plugins"
                  ? t("Settings")
                  : t(dialogNames[dialog])}
              </h2>
              <IconButton
                label={t("Close dialog")}
                disabled={installingUpdate}
                onClick={cancelOpenDialog}
              >
                <X />
              </IconButton>
            </header>
            <div className="modal-body">
              {dialog === "missing-media-open" && pendingOpenProject ? (
                <MissingMediaOpenDialog
                  pending={pendingOpenProject}
                  busy={!!busy}
                  desktop={io.desktop}
                  onReplaceAsset={async (asset, pickedFile) => {
                    let replacement: Asset | null | undefined;
                    if (io.desktop) {
                      replacement = await io.relinkAsset(
                        asset,
                        Math.max(
                          requiredSourceDuration(pendingOpenProject.project.clips, asset.id),
                          ...(pendingOpenProject.project.sequences ?? []).map((timeline) =>
                            requiredSourceDuration(timeline.clips, asset.id),
                          ),
                        ),
                      );
                    } else if (pickedFile) {
                      const url = URL.createObjectURL(pickedFile);
                      replacement = {
                        ...asset,
                        name: pickedFile.name,
                        path: url,
                        bytes: pickedFile.size,
                      };
                    }
                    if (!replacement || (pendingOpenProject.photoTransfer && pendingOpenProjectRef.current !== pendingOpenProject)) return;
                    const updatedProject: Project = {
                      ...pendingOpenProject.project,
                      assets: pendingOpenProject.project.assets.map((item) =>
                        item.id === asset.id ? replacement! : item,
                      ),
                    };
                    const unresolvedIds = pendingOpenProject.missingAssetIds.filter((id) => {
                      if (id === asset.id) return false;
                      return updatedProject.assets.some((item) => item.id === id);
                    });
                    if (unresolvedIds.length === 0) {
                      setPendingOpenProject(null);
                      load(
                        updatedProject,
                        pendingOpenProject.path,
                        pendingOpenProject.didSave,
                        pendingOpenProject.history as SavedHistory | null,
                        pendingOpenProject.revision,
                        pendingOpenProject.draftSlotId,
                        pendingOpenProject.photoTransfer,
                      );
                      setNotice(`Relinked ${replacement.name}.`);
                    } else {
                      setPendingOpenProject({
                        ...pendingOpenProject,
                        project: updatedProject,
                        missingAssetIds: unresolvedIds,
                      });
                    }
                  }}
                  onRelinkFolder={async () => {
                    if (!io.desktop) return;
                    const missingIdSet = new Set(pendingOpenProject.missingAssetIds);
                    const targets = pendingOpenProject.project.assets.filter((item) => missingIdSet.has(item.id));
                    if (!targets.length) return;
                    const linked = await io.relinkFolder(
                      targets.map((asset) => ({
                        asset,
                        minimum: Math.max(
                          requiredSourceDuration(pendingOpenProject.project.clips, asset.id),
                          ...(pendingOpenProject.project.sequences ?? []).map((timeline) =>
                            requiredSourceDuration(timeline.clips, asset.id),
                          ),
                        ),
                      })),
                    );
                    if (!linked.length || (pendingOpenProject.photoTransfer && pendingOpenProjectRef.current !== pendingOpenProject)) return;
                    const byId = new Map(linked.map((asset) => [asset.id, asset]));
                    const updatedProject: Project = {
                      ...pendingOpenProject.project,
                      assets: pendingOpenProject.project.assets.map((item) => byId.get(item.id) ?? item),
                    };
                    const unresolvedIds = pendingOpenProject.missingAssetIds.filter((id) => !byId.has(id));
                    if (unresolvedIds.length === 0) {
                      setPendingOpenProject(null);
                      load(
                        updatedProject,
                        pendingOpenProject.path,
                        pendingOpenProject.didSave,
                        pendingOpenProject.history as SavedHistory | null,
                        pendingOpenProject.revision,
                        pendingOpenProject.draftSlotId,
                        pendingOpenProject.photoTransfer,
                      );
                      setNotice(`Relinked all ${linked.length} missing files.`);
                    } else {
                      setPendingOpenProject({
                        ...pendingOpenProject,
                        project: updatedProject,
                        missingAssetIds: unresolvedIds,
                      });
                    }
                  }}
                  onOpenAnyway={() => {
                    const next = pendingOpenProject;
                    setPendingOpenProject(null);
                    load(
                      next.project,
                      next.path,
                      next.didSave,
                      next.history as SavedHistory | null,
                      next.revision,
                      next.draftSlotId,
                      next.photoTransfer,
                    );
                  }}
                  onCancel={() => {
                    setPendingOpenProject(null);
                    setDialog(null);
                  }}
                />
              ) : dialog === "preferences" || dialog === "shortcuts" || dialog === "jobs" || dialog === "plugins" ? (
                <SettingsModal
                  key={dialog === "preferences" ? `settings-${settingsTab}` : `settings-${dialog}`}
                  initialTab={
                    dialog === "shortcuts"
                      ? "shortcuts"
                      : dialog === "jobs"
                        ? "jobs"
                        : dialog === "plugins"
                          ? "plugins"
                          : settingsTab
                  }
                  t={t}
                  language={language}
                  chooseLanguage={chooseLanguage}
                  languagePack={languagePack}
                  setLanguagePack={setLanguagePack}
                  onDownloadTemplate={() => void withBusy("Building language template", async () => {
                    const { default: interfaceMessages } = await import("virtual:cutlane-interface-messages");
                    const allMessages = new Set([...interfaceMessages, ...Object.values(dialogNames)]);
                    const template = {
                      version: 1, locale: "en", name: "Custom", direction: "ltr",
                      messages: Object.fromEntries([...allMessages].sort().map((message) => [message, ""])),
                    };
                    const file = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: "application/json" }));
                    const link = document.createElement("a");
                    link.href = file;
                    link.download = "Cutlane-language-template.json";
                    link.click();
                    window.setTimeout(() => URL.revokeObjectURL(file), 1000);
                  })}
                  editorName={editorName}
                  onChangeEditorName={(value) => {
                    setEditorName(value);
                    localStorage.setItem("cutlane.editor-name", value);
                  }}
                  localOnly={localOnly}
                  changingLocalOnly={changingLocalOnly}
                  onToggleLocalOnly={async (enabled) => {
                    setChangingLocalOnly(true);
                    if (enabled) setLocalOnlyPreference(true);
                    try {
                      if (io.desktop) await io.persistLocalOnly(enabled);
                      if (enabled) setReviewLinks(undefined);
                      setLocalOnlyPreference(enabled);
                      setLocalOnly(enabled);
                    } catch (error) {
                      setLocalOnlyPreference(localOnly);
                      setNotice(errorMessage(error));
                    } finally {
                      setChangingLocalOnly(false);
                    }
                  }}
                  interfaceScale={interfaceScale}
                  setInterfaceScale={setInterfaceScale}
                  highContrast={highContrast}
                  setHighContrast={setHighContrast}
                  motionSettings={motionSettings}
                  onChangeMotionSettings={setMotionSettings}
                  cursorSettings={cursorSettings}
                  onChangeCursorSettings={setCursorSettings}
                  systemMonitorMode={systemMonitorMode}
                  onChangeSystemMonitorMode={setSystemMonitorMode}
                  autoProxy={autoProxy}
                  onToggleAutoProxy={(enabled) => {
                    setAutoProxy(enabled);
                    localStorage.setItem("cutlane.auto-proxy", String(enabled));
                  }}
                  stillLength={stillLength}
                  onChangeStillLength={(value) => {
                    setStillLength(value);
                    localStorage.setItem("cutlane.still-length", String(value));
                  }}
                  titleLength={titleLength}
                  onChangeTitleLength={(value) => {
                    setTitleLength(value);
                    localStorage.setItem("cutlane.title-length", String(value));
                  }}
                  backupDelay={backupDelay}
                  onChangeBackupDelay={(value) => {
                    setBackupDelay(value);
                    localStorage.setItem("cutlane.backup-delay", String(value));
                  }}
                  autoTracks={autoTracks}
                  onToggleAutoTracks={(enabled) => {
                    setAutoTracks(enabled);
                    localStorage.setItem("cutlane.autoTracks", String(enabled));
                  }}
                  desktop={io.desktop}
                  mediaCacheFolder={mediaCacheFolder}
                  busy={!!busy}
                  onChooseCacheFolder={() => void withBusy("Choosing media cache", async () =>
                    setMediaCacheFolder(await io.mediaCacheLocation("choose")))}
                  onResetCacheFolder={() => void withBusy("Resetting media cache", async () =>
                    setMediaCacheFolder(await io.mediaCacheLocation("reset")))}
                  renderCacheStatus={
                    cacheState === "ready" && activeCache
                      ? `Cached ${timecode(activeCache.range.start, project.fps)} - ${timecode(activeCache.range.end, project.fps)}`
                      : cacheState === "queued"
                        ? cacheJob ? `Rendering preview ${Math.round(cacheJob.progress * 100)}%` : "Preview queued"
                        : activeCache?.error ?? (renderCache ? "Preview cache out of date" : "Live preview")
                  }
                  cacheQueued={cacheState === "queued"}
                  canRenderPreview={io.desktop && duration > 0}
                  onRenderPreview={() => void renderPreviewRange()}
                  project={project}
                  commitProject={commit}
                  formats={formats}
                  shortcuts={shortcuts}
                  onChangeShortcuts={(value) => {
                    setShortcuts(value);
                    localStorage.setItem("cutlane.shortcuts", JSON.stringify(value));
                  }}
                  jobsContent={(
                    <>
                      {io.desktop && <SocialJobs />}
                      {!jobs.length && !exportQueue.length && !queuedRunning && (
                        <p className="quiet">{t("No background jobs.")}</p>
                      )}
                      {io.desktop && <div className="job-actions">
                        <button type="button" aria-pressed={queuePaused} onClick={() => setQueuePaused((value) => !value)}>
                          {t(queuePaused ? "Resume queue" : "Pause queue")}
                        </button>
                      </div>}
                      {exportQueue.map((item, index) => (
                        <article className="job" key={item.id}>
                          <div><strong>{item.name}</strong><small>{item.readyAt && item.readyAt > Date.now()
                            ? `Scheduled for ${new Date(item.readyAt).toLocaleTimeString()}` : "Queued"}</small></div>
                          <div className="job-actions">
                            <button disabled={index === 0} onClick={() => setExportQueue((items) => {
                              const next = [...items];
                              [next[index - 1], next[index]] = [next[index], next[index - 1]];
                              return next;
                            })}>Move up</button>
                            <button disabled={index === exportQueue.length - 1} onClick={() => setExportQueue((items) => {
                              const next = [...items];
                              [next[index + 1], next[index]] = [next[index], next[index + 1]];
                              return next;
                            })}>Move down</button>
                            <button onClick={() => setExportQueue((items) => items.map((entry) => entry.id === item.id
                              ? { ...entry, readyAt: item.readyAt ? undefined : Date.now() + 300_000 } : entry))}>
                              {item.readyAt ? "Run when ready" : "Delay 5 minutes"}
                            </button>
                            <button onClick={() => stopJob(item.id)}>Remove</button>
                          </div>
                        </article>
                      ))}
                      {jobs.map((job) => (
                        <article className="job" key={job.id}>
                          <div>
                            <strong>{job.name}</strong>
                            <small>
                              {job.state === "running"
                                ? job.canCancel === false ? "Running" : `${Math.round(job.progress * 100)}%`
                                : job.state}
                            </small>
                          </div>
                          <progress value={job.state === "running" && job.canCancel === false ? undefined : job.progress} max={1} />
                          {job.state === "running" && job.eta !== undefined && job.eta > 0 &&
                            <small>{`About ${job.eta >= 60 ? `${Math.ceil(job.eta / 60)} min` : `${job.eta} s`} remaining`}</small>}
                          {job.deliverable && <div className="job-actions">
                            <button onClick={() => void io.openExportOutput(job.id, true).catch((error) => setNotice(errorMessage(error)))}>{t("Open folder")}</button>
                            {job.deliverable === "file" && <button onClick={() => void io.openExportOutput(job.id, false)
                              .catch((error) => setNotice(errorMessage(error)))}>{t("Open file")}</button>}
                            {job.deliverable === "file" && <button type="button" disabled={!!busy} onClick={() => openCompletedExport(job.id)}>{t("Preview file")}</button>}
                            {job.deliverable === "file" && <button type="button" onClick={() => reviewCompletedExport(job.id)}>{t("Review links")}</button>}
                            {io.desktop && job.deliverable === "file" && /\.mp4$/i.test(job.name) &&
                              <button type="button" onClick={() => publishCompletedExport(job.id)}>{t("Publish video")}</button>}
                            {job.deliverable === "file" && <button onClick={() => void io.copyExportForSharing(job.id)
                              .then(() => setNotice("Export copied. Paste the file into a chat or email."))
                              .catch((error) => setNotice(errorMessage(error)))}>{t("Copy file to share")}</button>}
                          </div>}
                          {job.detail && <p className={job.state === "failed" ? "error" : ""}>{job.detail}</p>}
                          {job.state === "running" && job.canCancel !== false && (
                            <button onClick={() => stopJob(job.id)}>Cancel</button>
                          )}
                        </article>
                      ))}
                    </>
                  )}
                  pluginsContent={(
                    <PluginManager
                      installed={plugins}
                      change={changePlugins}
                      open={(opened) => {
                        setPluginPanel(opened);
                        setDialog(null);
                      }}
                    />
                  )}
                  updatesContent={(
                    <AppUpdateSettings updates={appUpdates} localOnly={localOnly || changingLocalOnly}
                      install={installUpdate} installBlocked={updateInstallBlocked} t={t} />
                  )}
                  locked={installingUpdate}
                  onNotice={setNotice}
                  onDone={() => setDialog(null)}
                />
              ) : dialog === "social-publish" ? (
                <SocialPublish key={socialExport} id={socialExport} projectTitle={project.name} offline={localOnly} />
              ) : dialog === "new-project" ? (
                <ProjectStart dirty={dirty} busy={!!busy} create={(next) => {
                  const photoTransfer = pendingNewPhotoTransfer.current ?? undefined;
                  pendingNewPhotoTransfer.current = null;
                  confirmNew(next, photoTransfer);
                }} />
              ) : dialog === "commands" || dialog === "timeline-index" ? (
                <EditorSearch key={dialog} entries={searchEntries(dialog === "commands")} index={dialog === "timeline-index"} />
              ) : dialog === "timecode" ? (
                <PlayheadTimecode fps={project.fps} duration={duration} time={time} jump={(at) => { jumpToTimeline(at); setDialog(null); }} />
              ) : dialog === "batch-transitions" ? (
                <div className="editor-form">
                  <label className="field"><span>Transition</span>
                    <Select aria-label="Batch transition" value={batchCut} onChange={setBatchCut}>
                      <option value="dissolve">Cross dissolve</option>
                      {(presets.catalog?.entries ?? []).filter((entry) => entry.kind === "transition").flatMap((entry) => {
                        const recipe = presets.recipe("transition", entry.id);
                        return recipe?.operation && recipe.operation !== "remove"
                          ? [<option key={entry.id} value={entry.id}>{entry.name}</option>] : [];
                      })}
                      {favoriteTransitionStyles().length > 0 && <option value="random">Mix favorite transitions</option>}
                    </Select>
                  </label>
                  <button className="primary" type="button" onClick={() => {
                    if (batchCut === "random") applyBatchTransitions(favoriteTransitionStyles());
                    else {
                      const recipe = presets.recipe("transition", batchCut);
                      applyBatchTransitions([{ kind: (recipe?.operation ?? "dissolve") as CutTransition["kind"], duration: recipe?.duration ?? 0.6 }]);
                    }
                  }}>Apply to selected cuts</button>
                  {notice && <p className="error" role="status">{notice}</p>}
                </div>
              ) : dialog === "trim-tools" ? (
                <TrimControls project={project} selection={selectedIds} apply={(mode, frames) => {
                  const next = advancedTrim(project, selectedIds, mode, frames);
                  commit(() => next);
                  setDialog(null);
                }} />
              ) : dialog === "speed-ramps" ? (
                <div className="editor-form">
                  <label className="field-check"><input type="checkbox" checked={alignRampToBeat}
                    onChange={(event) => setAlignRampToBeat(event.target.checked)} /> Align to the nearest beat marker</label>
                  <p className="minor-copy">Ramps preserve the cut duration. Open the resulting compound clip to edit the speed segments.</p>
                  <div className="property-tools">{speedRamps.map((preset: SpeedRamp) =>
                    <button type="button" key={preset} onClick={() => {
                      try {
                        const next = rampSelectedClips(project, selectedIds, preset, alignRampToBeat, position.current);
                        comparePresetEdit(() => commit(() => next));
                        setDialog(null);
                      } catch (error) { setNotice(errorMessage(error)); }
                    }}>{preset}</button>)}</div>
                  {notice && <p className="error" role="alert">{notice}</p>}
                </div>
              ) : dialog === "retime-curve" && canEditRetime(project, clip) ? (
                <RetimeCurve key={clip.id} clip={clip} apply={(controls, interpolation) => {
                  try {
                    const next = applyRetimeCurve(project, clip, controls, interpolation);
                    comparePresetEdit(() => commit(() => next));
                    setDialog(null);
                  } catch (error) { setNotice(errorMessage(error)); }
                }} />
              ) : dialog === "motion-recipes" ? (
                <MotionRecipes disabled={!selectedIds.size} apply={applyEditorMotion} />
              ) : dialog === "transform-tools" && clip && !isLocked && !clip.compound ? (
                <TransformTools key={clip.id} clip={clip} project={project} apply={(fields) => {
                  patchClip(clip.id, fields, false);
                  setDialog(null);
                }} />
              ) : dialog === "corner-pin" && clip && canPin ? (
                <CornerPinTools key={`${clip.id}/${time}`} clip={clip} at={roundTime(clamp(time - clip.start, 0, clip.length), project.fps)}
                  plates={project.clips.filter((item) => item.id !== clip.id && item.start <= time && endOf(item) > time &&
                    project.assets.some(({ id, kind, path }) => id === item.assetId && kind === "video" && !missingMedia.has(path)))}
                  busy={!!busy} notice={notice || busy} save={(corners) => {
                    const at = roundTime(clamp(time - clip.start, 0, clip.length), project.fps);
                    const keys: CornerKey[] = [...(clip.cornerPin ?? []).filter((item) => Math.abs(item.at - at) > .00001), { at, corners }];
                    patchClip(clip.id, { cornerPin: keys.sort((a, b) => a.at - b.at), fit: "stretch", plane: undefined }, false);
                    setDialog(null);
                  }} track={(corners, plate) => void trackPinnedClip(clip, plate, corners, roundTime(time - clip.start, project.fps))}
                  clear={() => { patchClip(clip.id, { cornerPin: undefined }, false); setDialog(null); }} />
              ) : dialog === "keyframe-graph" && clip && !isLocked ? (
                <>
                  <KeyframeGraph key={clip.id} clip={clip} fps={project.fps} playhead={time}
                    seek={seek} change={(keys) => patchClip(clip.id, { keys }, false)} />
                  <AutomationCurves key={`automation/${clip.id}/${mask?.id ?? ""}`} clip={clip} mask={mask} audio={!!pluginAsset?.audio}
                    fps={project.fps} playhead={time} seek={seek} change={(patch) => patchClip(clip.id, patch, false)} />
                </>
              ) : dialog === "keyframe-cleanup" ? (
                <KeyframeCleanup clips={project.clips.filter((item) => selectedIds.has(item.id) && item.keys.length &&
                  !project.tracks.find(({ id }) => id === item.trackId)?.locked)} apply={(edits) => {
                  commit((p) => ({ ...p, clips: p.clips.map((item) => edits.has(item.id) ? { ...item, keys: edits.get(item.id)! } : item) }));
                  setDialog(null);
                }} />
              ) : dialog === "keyframe-transfer" ? (
                <KeyframeTransfer count={clip?.keys.length ?? 0} copied={keyframeClipboard.length}
                  copy={() => setKeyframeClipboard(clip?.keys ?? [])}
                  apply={(offset, timeScale, fromClipboard) => {
                    const targets = project.clips.filter((item) => selectedIds.has(item.id) &&
                      project.tracks.some((track) => track.id === item.trackId && !track.locked));
                    const byId = new Map(targets.flatMap((item) => {
                      const base = fromClipboard ? item : { ...item, keys: [] };
                      const retimed = transferKeyframes(base, fromClipboard ? keyframeClipboard : item.keys,
                        offset / project.fps, timeScale, project.fps);
                      return retimed === base ? [] : [[item.id, retimed] as const];
                    }));
                    if (!byId.size)
                      throw new Error("No keyframes would land inside an unlocked selected clip.");
                    commit((p) => ({ ...p, clips: p.clips.map((item) => byId.get(item.id) ?? item) }));
                    setDialog(null);
                  }} />
              ) : dialog === "paste-attributes" ? (
                <div className="editor-form">
                  <small className="minor-copy">{attributeSource?.clip.label} → {attributeTargets().length} selected clips</small>
                  {Object.entries(attributeGroups).map(([key, label]) => {
                    const group = key as AttributeGroup;
                    return <label className="field-check" key={group}>
                      <input type="checkbox" checked={attributes.has(group)} onChange={(event) => {
                        const next = new Set(attributes);
                        if (event.currentTarget.checked) next.add(group);
                        else next.delete(group);
                        setAttributes(next);
                      }} /> {label}
                    </label>;
                  })}
                  <button className="primary wide" disabled={!attributeTargets().length || !attributes.size} onClick={applyAttributes}>Paste attributes</button>
                </div>
              ) : dialog === "visual-analysis" && visualDraft ? (
                <VisualAnalysis key={`${visualDraft.clip.id}:${visualDraft.mode}`} draft={visualDraft} fps={project.fps}
                  disabled={!canScanVideo || visualDraft.clip !== clip || visualDraft.address !== timelineKey(activeAddress)}
                  scan={scanVisuals} stop={() => visualDraft.id && stopJob(visualDraft.id)} jump={seek}
                  crop={(sourceCrop) => {
                    if (!clip || visualDraft.clip !== clip || isLocked) return;
                    patchClip(clip.id, { sourceCrop });
                    setDialog(null);
                  }} split={(cuts, saveToBin) => {
                    if (!clip || visualDraft.clip !== clip || !pluginAsset || isLocked) return;
                    const result = splitDetectedShots(project, clip, pluginAsset, cuts, saveToBin);
                    if (!result.count) { setNotice("The detected cuts overlap transitions or clip edges."); return; }
                    commit(() => result.project);
                    if (result.binId) setLibraryFilter((filter) => ({ ...filter, bin: result.binId! }));
                    setDialog(null);
                    setNotice(`Split the clip into ${result.count + 1} shots.`);
                  }} />
              ) : dialog === "grade-gallery" ? (
                <GradeGallery key={clip?.id ?? "gallery"}
                  clip={project.tracks.some((track) => track.id === clip?.trackId && (track.kind === "video" || track.kind === "effect" && !!clip.grades)) ? clip : undefined}
                  asset={project.assets.find((asset) => asset.id === clip?.assetId)}
                  time={time} fps={project.fps} locked={isLocked}
                  apply={(grades) => { if (clip) patchClip(clip.id, { grades }, false); }} />
              ) : dialog === "audio-mixer" ? (
                <AudioMixer fps={project.fps} tracks={project.tracks.filter((track) => track.kind === "audio" || track.kind === "video")}
                  mix={project.audioMix} changeMix={(audioMix) => commitRoot((p) => ({ ...p, audioMix }))}
                  changeTrack={(id, patch) => commit((p) => ({ ...p, tracks: p.tracks.map((track) =>
                    track.id === id && !track.locked ? { ...track, ...patch } : track) }))}
                  measure={io.desktop && duration && !activeJob ? () => void measureLoudness(project, range) : undefined}
                  measuring={measuringLoudness} report={loudness?.project === project && loudness.range === range ? loudness.report : undefined}
                  notice={loudness?.project === project && loudness.range === range ? loudness.error : undefined} />
              ) : dialog === "batch-silence" ? (
                <BatchSilence project={project} selected={selectedIds} missing={missingMedia} activeJob={activeJob}
                  apply={(next) => { commit(() => next); setDialog(null); }} />
              ) : dialog === "clip-presets" ? (
                <ClipPresetPanel presets={clipPresets} source={clip && styleKind(clip) ? { clip, kind: styleKind(clip)! } : undefined}
                  update={(items) => { storeClipPresets(items); setClipPresets(items); }} apply={applyStylePreset}
                  canApply={(kind) => project.clips.some((item) => selectedIds.has(item.id) && styleKind(item) === kind)} />
              ) : dialog === "shared-title-styles" ? (
                <SharedTextStyles styles={rootProject.textStyles ?? []} projectFonts={rootProject.fonts ?? []} clip={clip?.text !== undefined ? clip : undefined}
                  count={project.clips.filter((item) => selectedIds.has(item.id) && item.text !== undefined &&
                    !project.tracks.find(({ id }) => id === item.trackId)?.locked).length}
                  save={(style, linkSelection) => commitRoot((root) => {
                    const updated = updateSharedTextStyle(root, style);
                    return linkSelection ? changeTimeline(updated, activeAddress, (p) => linkSelectedTitles(p, style)) : updated;
                  })}
                  link={(style) => commit((p) => linkSelectedTitles(p, style))} />
              ) : dialog === "chapter-draft" ? (
                <ChapterDraft project={project} apply={(chapters, titles) => {
                  commit((p) => insertChapters(p, chapters, titles));
                  setDialog(null);
                }} />
              ) : dialog === "subtitle-editor" ? (
                <SubtitleEditor project={project} jump={(item) => { setClipSelection(item.id); jumpToTimeline(item.start); }} commit={commit} />
              ) : dialog === "thumbnail-maker" ? (() => {
                const source = thumbnailSource();
                return <ThumbnailMaker available={!!source} preview={io.mediaUrl(source?.asset.poster)}
                  timecode={timecode(time, project.fps)} busy={!!busy} make={(options) => void makeThumbnails(options)} />;
              })() : dialog === "title-workflows" ? (
                <div className="editor-form">
                  <h3>Brand kit</h3>
                  <label className="field"><span>Brand name</span>
                    <input value={rootProject.brandKit?.name ?? ""} maxLength={80}
                      onChange={(event) => changeBrandKit({ name: event.target.value })} />
                  </label>
                  <label className="field"><span>Logo</span>
                    <Select aria-label="Brand logo" value={rootProject.brandKit?.logo ?? ""}
                      onChange={(logo) => changeBrandKit({ logo: logo || undefined })}>
                      <option value="">Choose imported image</option>
                      {rootProject.assets.filter(({ kind }) => kind === "image").map((asset) =>
                        <option key={asset.id} value={asset.id}>{asset.name}</option>)}
                    </Select>
                  </label>
                  <div className="property-tools">
                    <label className="field">Background <input type="color" value={rootProject.brandKit?.primary ?? defaultBrand.primary}
                      onChange={(event) => changeBrandKit({ primary: event.target.value })} /></label>
                    <label className="field">Accent <input type="color" value={rootProject.brandKit?.accent ?? defaultBrand.accent}
                      onChange={(event) => changeBrandKit({ accent: event.target.value })} /></label>
                    <Select aria-label="Brand typeface" value={rootProject.brandKit?.font ?? defaultBrand.font}
                      onChange={(font) => changeBrandKit({ font: font as BrandKit["font"] })}>
                      <option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option>
                    </Select>
                  </div>
                  <div className="property-tools">
                    {Object.entries(brandTitleNames).map(([type, name]) =>
                      <button type="button" key={type} onClick={() => addBrandedTitle(type as BrandTitle)}>{name}</button>)}
                  </div>
                  <label className="field"><span>Caption size</span><input type="number" min={1} max={24}
                    value={rootProject.brandKit?.captionSize ?? 5} onChange={(event) =>
                      changeBrandKit({ captionSize: clamp(Number(event.target.value), 1, 24) })} /></label>
                  <label className="field-check"><input type="checkbox" checked={rootProject.brandKit?.boxedCaptions ?? true}
                    onChange={(event) => changeBrandKit({ boxedCaptions: event.target.checked })} /> Background on branded captions</label>
                  <label className="field"><span>Delivery watermark</span><input maxLength={160} value={rootProject.brandKit?.watermark ?? ""}
                    onChange={(event) => changeBrandKit({ watermark: event.target.value })} /></label>
                  <div className="property-tools">
                    <button type="button" onClick={rememberBrand}>Save reusable brand kit</button>
                    <button type="button" disabled={!!busy} onClick={() => void reuseBrand()}>Use saved brand kit</button>
                    <button type="button" disabled={!timelineCaptions.length} onClick={() => commit(brandCaptions)}>Apply brand to captions</button>
                    <button type="button" disabled={!rootProject.brandKit?.watermark} onClick={() =>
                      setExportExtras((current) => ({ ...current, review: { ...current.review, watermark: rootProject.brandKit!.watermark! } }))}>
                      Enable brand watermark in export
                    </button>
                  </div>
                  <h3>Animated end screens</h3>
                  {Object.entries(callToActionTitles).map(([id, recipe]) => <button key={id} onClick={() => {
                    placeOverlay("text", duration ? duration : position.current, callToAction(id as keyof typeof callToActionTitles));
                    setDialog(null);
                  }}>{recipe.text}</button>)}
                  <h3>Automatic caption emphasis</h3>
                  {["Classic", "Pastel", "Contrast"].map((palette) => <button key={palette} disabled={!timelineCaptions.length}
                    onClick={() => {
                      try {
                        commit(() => emphasizeCaptions(project, selectedIds, palette));
                        setDialog(null);
                      } catch (error) { setNotice(errorMessage(error)); }
                    }}>{palette} keyword colors</button>)}
                  <h3>Animated backgrounds</h3>
                  {backgroundModes.map((mode) => <button key={mode} onClick={() => addAnimatedBackground(mode)}>{mode}</button>)}
                  <h3>Shapes, callouts and device frames</h3>
                  <div className="property-tools">
                    {(Object.keys(vectorPresets) as VectorPreset[]).map((shape) =>
                      <button type="button" key={shape} onClick={() => addVector(shape)}>{shape}</button>)}
                  </div>
                  <h3>Timeline generators</h3>
                  {["Counter", "Countdown", "Progress ring"].map((mode) => <button key={mode} onClick={() => {
                    placeOverlay("text", position.current, { label: mode, text: mode, y: 0, length: 5,
                      textVisual: { animation: { id: "timeline-generator", parameters: { mode } } } });
                    setDialog(null);
                    setPanel("Motion");
                  }}>{mode}</button>)}
                  <h3>Timed titles from CSV</h3>
                  <p>Use start, end and text columns. Enter times in seconds relative to the playhead.</p>
                  <label className="field">Import lower thirds<input type="file" accept=".csv,text/csv" onChange={(event) => void importCaptionFile(event, true)} /></label>
                  <label className="field">Import subtitles<input type="file" accept=".csv,text/csv" onChange={(event) => void importCaptionFile(event)} /></label>
                  {notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "caption-format" ? (
                <CaptionFormatting project={project} selection={selectedIds} apply={(next) => { commit(() => next); setDialog(null); }} />
              ) : dialog === "caption-check" ? (
                <SubtitleCheck project={project} jump={(at) => { seek(at); setDialog(null); }} />
              ) : dialog === "review-comments" ? (
                <ReviewMarkers project={project} status={rootProject.reviewStatus ?? "draft"}
                  setStatus={(reviewStatus) => commitRoot((p) => ({ ...p, reviewStatus }))}
                  jump={(marker) => { seek(marker.at); openMarker(marker); }}
                  toggle={(marker) => commit((p) => ({ ...p, markers: p.markers?.map((item) =>
                    item.id === marker.id ? { ...item, resolved: !marker.resolved } : item) }))} />
              ) : dialog === "phone-import" ? (
                <div className="editor-form">
                  <p className="minor-copy">Unlock your phone and enable File transfer over USB. Choose a device and an output folder to copy and verify its media.</p>
                  {phones.map((phone) => <button type="button" key={phone.id} className="primary" disabled={!!busy}
                    onClick={() => {
                      const epoch = projectEpoch.current;
                      void withBusy("Copying and verifying phone media", async () => {
                        const imported = await io.importPhoneMedia(phone.id);
                        if (projectEpoch.current !== epoch || !imported.length) return;
                        const existing = new Set(latestProject.current.assets.map(({ path }) => path));
                        const added = imported.filter(({ path }) => !existing.has(path));
                        addAssets(added);
                        setNotice(`${added.length} new verified items imported.`);
                      });
                    }}>{phone.name}</button>)}
                  <button type="button" disabled={!!busy} onClick={() => void withBusy("Finding connected phones", async () => setPhones(await io.listImportPhones()))}>Refresh devices</button>
                  {busy && <p role="status">{busy}</p>}{notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "shared-media" ? (
                <div className="editor-form">
                  <p className="minor-copy">Choose a folder your team can access. Cutlane verifies shared media by checksum and imports new items into the current project.</p>
                  {sharedFolder && <label className="field"><span>Shared folder</span><input readOnly value={sharedFolder} /></label>}
                  <button type="button" disabled={!!busy} onClick={() => void withBusy("Choosing shared folder", async () => {
                    const path = await io.chooseSharedLibrary();
                    if (path) { setSharedFolder(path); localStorage.setItem("cutlane.shared-media-folder", path); }
                  })}>Choose shared folder</button>
                  <button type="button" disabled={!!busy || !sharedFolder || !selectedAsset} onClick={() => {
                    if (!selectedAsset) return;
                    const selected = selectedAsset;
                    const epoch = projectEpoch.current;
                    void withBusy("Publishing verified media", async () => {
                      const digest = await io.publishSharedMedia(sharedFolder, selected);
                      if (epoch !== projectEpoch.current) return;
                      commitRoot((root) => ({ ...root, assets: root.assets.map((asset) => asset.id === selected.id ? { ...asset, libraryDigest: digest } : asset) }));
                      setNotice(`${selected.name} is in the shared library.`);
                    });
                  }}>Publish {selectedAsset?.name ?? "selected media"}</button>
                  <button type="button" disabled={!!busy || !sharedFolder} className="primary" onClick={() => {
                    const epoch = projectEpoch.current;
                    void withBusy("Verifying shared media", async () => {
                      const known = rootProject.assets.filter((asset) => !missingMedia.has(asset.path)).flatMap(({ libraryDigest }) => libraryDigest ? [libraryDigest] : []);
                      const result = await io.syncSharedMedia(sharedFolder, known);
                      if (epoch !== projectEpoch.current) return;
                      commitRoot((root) => {
                        const pending = new Map(result.assets.map((asset) => [asset.libraryDigest, asset]));
                        const restored = root.assets.map((asset) => {
                          const incoming = pending.get(asset.libraryDigest);
                          if (!incoming) return asset;
                          pending.delete(asset.libraryDigest);
                          return missingMedia.has(asset.path) ? {
                            ...asset, path: incoming.path, poster: incoming.poster,
                            proxy: undefined, optimized: undefined,
                          } : asset;
                        });
                        return result.assets.length ? { ...root, assets: [...restored, ...pending.values()] } : root;
                      });
                      setNotice(`${result.assets.length} verified items synced.${result.warnings.length ? ` ${result.warnings.length} items could not be synced.` : ""}`);
                    });
                  }}>Sync into this project</button>
                  {busy && <p role="status">{busy}</p>}{notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "review-share" ? (
                <ReviewSharePanel exportId={reviewExport} links={reviewLinks} updateLinks={setReviewLinks} localOnly={localOnly}
                  fps={project.fps} addMarkers={(notes) => {
                    const existing = new Set((project.markers ?? []).map(({ id }) => id));
                    const markers = notes.filter(({ id, at }) => !existing.has(id) && at <= duration).map((note) => ({
                      id: note.id, at: roundTime(note.at, project.fps), name: note.author, color: "#dec28c", comment: note.text, resolved: note.resolved,
                    }));
                    if (markers.length) {
                      commit((p) => ({ ...p, markers: [...(p.markers ?? []), ...markers].sort((a, b) => a.at - b.at) }));
                      setDialog("review-comments");
                    } else setNotice("No new comments fit within this timeline.");
                  }} />
              ) : dialog === "export-playback" && exportPlayback ? (
                <div className="editor-form">
                  {exportPlayback.kind === "video" && exportPlayback.proxy && ["pq", "hlg"].includes(exportPlayback.inputColor?.signal ?? "") &&
                    <label className="field-check"><input type="checkbox" checked={playbackHdr}
                      onChange={(event) => setPlaybackHdr(event.currentTarget.checked)} /> {t("Play original HDR export")}</label>}
                  {exportPlayback.kind === "video" ? <video className="delivery-player" controls autoPlay playsInline aria-label={exportPlayback.name}
                    src={io.mediaUrl(playbackHdr ? exportPlayback.path : exportPlayback.proxy ?? exportPlayback.path)}
                    onError={() => { if (playbackHdr && exportPlayback.proxy) setPlaybackHdr(false); }} />
                    : exportPlayback.kind === "audio" ? <audio controls autoPlay aria-label={exportPlayback.name} src={io.mediaUrl(exportPlayback.proxy ?? exportPlayback.path)} />
                    : <img className="delivery-player" alt={exportPlayback.name} src={io.mediaUrl(exportPlayback.path)} />}
                  <button type="button" onClick={() => setDialog("jobs")}>Back to background jobs</button>
                </div>
              ) : dialog === "captions" ? (
                <div className="editor-form">
                  <button className="subtle" onClick={() => captionInput.current?.click()}><FolderOpen size={15} /> Import SRT or WebVTT</button>
                  <button className="subtle" disabled={!timelineCaptions.length || !!busy} onClick={() => saveCaptionFile("srt")}><Download size={15} /> Export SRT</button>
                  <button className="subtle" disabled={!timelineCaptions.length || !!busy} onClick={() => saveCaptionFile("vtt")}><Download size={15} /> Export WebVTT</button>
                  <button className="subtle" onClick={() => setDialog("caption-check")}>Check subtitles</button>
                  <button className="subtle" disabled={!timelineCaptions.length} onClick={() => setDialog("subtitle-editor")}>Edit subtitle tracks</button>
                  <button className="subtle" disabled={!timelineCaptions.length} onClick={() => setDialog("caption-format")}>Format captions</button>
                  <small className="minor-copy">Caption files use the active timeline. Imports start at the playhead.</small>
                  {notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "delete-track" && editingTrack ? (
                <div className="dialog-actions">
                  <p>
                    Delete {editingTrack.name} and its clips from this
                    timeline? You can undo this.
                  </p>
                  <div>
                    <button
                      className="subtle"
                      onClick={() => setDialog("track")}
                    >
                      Cancel
                    </button>
                    <button className="primary" onClick={deleteTrack}>
                      <Trash2 size={15} /> Delete track
                    </button>
                  </div>
                </div>
              ) : dialog === "compound" ? (
                <div className="compound-manager">
                  {compoundItems.length ? (
                    compoundItems.map(({ clip, address, crumbs }) => (
                      <div key={timelineKey(address)}>
                        <Layers size={17} />
                        <div>
                          <input
                            aria-label={`Rename ${clip.label}`}
                            key={clip.label}
                            defaultValue={clip.label}
                            maxLength={60}
                            onBlur={(event) => {
                              if (
                                event.currentTarget.value.trim() !==
                                clip.label
                              )
                                renameCompound(
                                  address,
                                  event.currentTarget.value,
                                );
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter")
                                event.currentTarget.blur();
                            }}
                          />
                          <small>
                            {crumbs.join(" / ")} ·{" "}
                            {clip.compound?.clips.length} clip(s)
                          </small>
                        </div>
                        <button
                          className="subtle"
                          onClick={() => switchTimeline(address)}
                        >
                          Open timeline
                        </button>
                      </div>
                    ))
                  ) : (
                    <p>
                      Select audio or video clips and press{" "}
                      {shortcuts.compound} to create a compound.
                    </p>
                  )}
                  <button
                    className="primary wide"
                    disabled={!canCompound}
                    onClick={() => {
                      makeCompound();
                      setDialog(null);
                    }}
                  >
                    <Layers size={15} /> Create from selection
                  </button>
                </div>
              ) : dialog === "marker" && editingMarker ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const name = String(data.get("markerName") ?? "").trim();
                    if (!name) return;
                    const color = String(
                      data.get("markerColor") ?? editingMarker.color,
                    );
                    const comment = String(data.get("comment") ?? "").trim();
                    const resolved = comment && data.get("resolved") === "on" ? true : undefined;
                    commit((p) => ({
                      ...p,
                      markers: p.markers?.map((marker) =>
                        marker.id === editingMarker.id
                          ? { ...marker, name, color, comment: comment || undefined, resolved }
                          : marker,
                      ),
                    }));
                    setDialog(null);
                  }}
                >
                  <label className="field">
                    <span>Marker name</span>
                    <input
                      name="markerName"
                      required
                      maxLength={70}
                      defaultValue={editingMarker.name}
                    />
                  </label>
                  <label className="field">
                    <span>Marker color</span>
                    <input
                      name="markerColor"
                      type="color"
                      defaultValue={editingMarker.color}
                    />
                  </label>
                  <label className="field"><span>Review comment</span>
                    <textarea name="comment" rows={3} maxLength={2000} defaultValue={editingMarker.comment} />
                  </label>
                  <label className="field-check">
                    <input name="resolved" type="checkbox" defaultChecked={editingMarker.resolved} /> Resolved
                  </label>
                  <button type="submit" className="primary wide">
                    Save marker
                  </button>
                  <button
                    type="button"
                    className="wide"
                    onClick={() => {
                      commit((p) => ({
                        ...p,
                        markers: p.markers?.filter(
                          (marker) => marker.id !== editingMarker.id,
                        ),
                      }));
                      setDialog(null);
                    }}
                  >
                    Remove marker
                  </button>
                </form>
              ) : dialog === "track" && editingTrack ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    const name = String(fields.get("trackName")).trim();
                    const height = Number(fields.get("trackHeight")) || undefined;
                    const audioRole = (fields.get("audioRole") as AudioRole) || undefined;
                    const rippleOnTrack = fields.get("rippleOnTrack") === "on";
                    const syncLock = fields.get("syncLock") === "on";
                    if (!name) return;
                    commit((p) => ({
                      ...p,
                      tracks: p.tracks.map((track) =>
                        track.id === editingTrack.id
                          ? { ...track, name, height, audioRole, syncLock: syncLock || undefined, ripple: rippleOnTrack ? undefined : false }
                          : track,
                      ),
                    }));
                    setDialog(null);
                  }}
                >
                  <label className="field">
                    <span>Track name</span>
                    <input
                      name="trackName"
                      required
                      maxLength={48}
                      defaultValue={editingTrack.name}
                    />
                  </label>
                  <label className="field">
                    <span>Track height</span>
                    <select name="trackHeight" defaultValue={editingTrack.height ?? ""}>
                      <option value="">Default</option>
                      <option value={30}>Compact</option>
                      <option value={56}>Medium</option>
                      <option value={88}>Large</option>
                      <option value={128}>Extra large</option>
                    </select>
                  </label>
                  {(editingTrack.kind === "audio" || editingTrack.kind === "video") && <label className="field">
                    <span>Default audio role</span>
                    <select name="audioRole" defaultValue={editingTrack.audioRole ?? ""}>
                      <option value="">Unassigned</option>
                      {Object.entries(audioRoles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>}
                  <label className="field-check"><input name="rippleOnTrack" type="checkbox"
                    defaultChecked={editingTrack.ripple !== false} /> Include this track in ripple deletions and drag trims</label>
                  <label className="field-check"><input name="syncLock" type="checkbox"
                    defaultChecked={editingTrack.syncLock} /> Sync lock during ripple edits</label>
                  <button type="submit" className="primary wide">
                    Save track settings
                  </button>
                  <button
                    type="button"
                    className="wide"
                    disabled={editingTrack.locked}
                    onClick={() =>
                      project.clips.some(
                        (item) => item.trackId === editingTrack.id,
                      )
                        ? setDialog("delete-track")
                        : deleteTrack()
                    }
                  >
                    Delete track
                  </button>
                </form>
              ) : dialog === "canvas" ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    if (
                      updateCanvas(
                        Number(data.get("width")),
                        Number(data.get("height")),
                      )
                    )
                      setDialog(null);
                  }}
                >
                  <label className="field">
                    <span>Width (px)</span>
                    <input
                      name="width"
                      type="number"
                      required
                      min={240}
                      max={3840}
                      step={2}
                      defaultValue={project.width}
                    />
                  </label>
                  <label className="field">
                    <span>Height (px)</span>
                    <input
                      name="height"
                      type="number"
                      required
                      min={240}
                      max={3840}
                      step={2}
                      defaultValue={project.height}
                    />
                  </label>
                  <button className="primary wide" type="submit">
                    Apply canvas
                  </button>
                </form>
              ) : dialog === "settings" ? (
                <>
                  <label className="field">
                    <span>{t("Project name")}</span>
                    <input
                      id="project-name"
                      defaultValue={project.name}
                      onChange={(event) => {
                        const name = event.currentTarget.value;
                        commit((p) => ({ ...p, name: name.slice(0, 90) }));
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>{t("Canvas")}</span>
                    <Select
                      id="project-canvas"
                      value={`${project.width}x${project.height}`}
                      onChange={(value) => {
                        const [width, height] = value.split("x").map(Number);
                        commit((p) => ({ ...p, width, height }));
                      }}
                    >
                      {!formats.some(
                        (f) =>
                          f.w === project.width && f.h === project.height,
                      ) && (
                        <option value={`${project.width}x${project.height}`}>
                          Custom · {project.width} × {project.height}
                        </option>
                      )}
                      {formats.map((f) => (
                        <option value={`${f.w}x${f.h}`} key={f.name}>
                          {f.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="field">
                    <span>{t("Frame rate")}</span>
                    <Select
                      id="project-frame-rate"
                      value={project.fps}
                      onChange={(value) => {
                        const fps = +value;
                        commit((p) => ({ ...p, fps }));
                      }}
                    >
                      {[24, 25, 30, 50, 60].map((fps) => (
                        <option key={fps}>{fps}</option>
                      ))}
                    </Select>
                  </label>
                  <label className="field">
                    <span>{t("Reduce text motion")}</span>
                    <input id="project-reduce-text" type="checkbox" checked={!!project.reduceTextMotion}
                      onChange={(event) => {
                        const reduceTextMotion = event.currentTarget.checked;
                        commit((p) => ({ ...p, reduceTextMotion }));
                      }} />
                  </label>
                  <button
                    className="primary wide"
                    onClick={() => setDialog(null)}
                  >
                    {t("Done")}
                  </button>
                </>
              ) : dialog === "versions" && projectPath ? (
                <VersionsPanel key={projectPath} project={rootProject} address={activeAddress} path={projectPath}
                  list={io.listProjectVersions} read={io.openProjectVersion}
                  create={(label) => io.createProjectVersion(projectPath, label, rootProject, saveHistory(history))}
                  open={(document) => {
                    if (dirty) void queueBackup(history).catch((error) => setNotice(errorMessage(error)));
                    load(document.project, null, false, document.history);
                  }}
                  restore={(document) => {
                    commitRoot(() => document.project);
                    setSelection([]);
                    setDialog(null);
                    setNotice("Project version restored. Undo brings back the previous edit.");
                  }} />
              ) : dialog === "media-bins" ? (
                <ManageBins bins={bins} initial={editBinId} create={addBin} rename={renameBin} remove={removeBin} />
              ) : dialog === "beat-markers" && clip && pluginAsset ? (
                <BeatMarkers clip={clip} asset={pluginAsset} fps={project.fps} apply={(marks) => {
                  const from = clip.start;
                  const to = endOf(clip);
                  commit((p) => {
                    const existing = (p.markers ?? []).filter((marker) => !marker.kind || marker.at < from || marker.at >= to);
                    return { ...p, markers: [...existing, ...marks.map((mark) => ({ ...mark, id: uid() }))].sort((a, b) => a.at - b.at) };
                  });
                  setDialog(null);
                }} />
              ) : dialog === "multicam-setup" ? (
                <MulticamSetup project={project} clips={cameraInputs()} done={(offsets) => createMulticam(cameraInputs(), offsets)} />
              ) : dialog === "multicam-monitor" && clip?.multicam ? (
                <MulticamMonitor item={clip} project={project} time={time} playing={playing} toggle={togglePlay}
                  change={(next) => { if (!isLocked) commit((current) => ({ ...current, clips: current.clips.map((item) => item.id === next.id ? next : item) })); }} />
              ) : dialog === "spectrogram" && clip && pluginAsset?.audio && !isLocked ? (
                <Spectrogram key={clip.id} asset={pluginAsset} clip={clip} at={time} apply={(spectralNotches) =>
                  patchClip(clip.id, { audioStrip: { ...clip.audioStrip, fx: { ...clip.audioStrip?.fx, spectralNotches } } }, false)} />
              ) : dialog === "room-reduction" && clip && pluginAsset && canReduceRoom ? (
                <form className="editor-form" onSubmit={(event) => {
                  event.preventDefault();
                  const options = new FormData(event.currentTarget);
                  void reduceSelectedRoom(clip, pluginAsset, Number(options.get("strength")), Number(options.get("decay")));
                }}>
                  <label className="field"><span>Reduction strength (%)</span>
                    <input name="strength" type="number" min={1} max={100} defaultValue={75} required /></label>
                  <label className="field"><span>Room decay time</span><select name="decay" defaultValue={700}>
                    <option value="350">Short (350 ms)</option><option value="700">Medium (700 ms)</option>
                    <option value="1100">Long (1.1 s)</option>
                  </select></label>
                  <p className="quiet">Creates a restored audio copy and keeps the source available in the media bin.</p>
                  <button className="primary" type="submit" disabled={!!busy || activeJob}>{busy || "Reduce room reverb"}</button>
                  {!!notice && <p className="error" role="alert">{notice}</p>}
                </form>
              ) : dialog === "performance" ? (
                <>
                  <PerformancePanel dropped={droppedFrames} fps={project.fps} budget={previewBudget} changeBudget={setPreviewBudget} />
                  {io.desktop && <ProjectCachePanel assets={rootProject.assets} busy={!!busy || activeJob || !!proxyBuilding}
                    purge={clearProjectCacheReferences} />}
                </>
              ) : dialog === "interchange" ? (
                <div className="editor-form">
                  <label className="field"><span>Import into a new timeline</span>
                    <input type="file" accept=".edl,.fcpxml,.otio" onChange={(event) => void importEditList(event.currentTarget)} />
                  </label>
                  <div className="property-tools">
                    {(Object.entries(interchangeFormats) as [InterchangeFormat, string][]).map(([format, label]) =>
                      <button key={format} type="button" onClick={() => exportEditList(format)}>Export {label}</button>)}
                  </div>
                  <p className="minor-copy">Edit lists carry source references, positions, and trims. EDL exports one track. Relink any offline media after importing.</p>
                  {notice && <p className="error" role="status">{notice}</p>}
                </div>
              ) : dialog === "workspace-layout" ? (
                <WorkspaceLayouts layout={workspaceLayout} change={setWorkspaceLayout} mode={activeWorkspaceMode} />
              ) : dialog === "waveform-sync" ? (
                <WaveformSync project={project} selected={selectedIds} missing={missingMedia} save={(take, start) => {
                  commit((p) => ({ ...p, clips: p.clips.map((item) => item === take ? { ...item, start } : item) }));
                  setDialog(null);
                  setClipSelection(take.id);
                  jumpToTimeline(start);
                }} />
              ) : dialog === "voice-over" ? (
                <VoiceOver tracks={project.tracks.filter(({ locked }) => !locked)} start={voiceStart.current} fps={project.fps}
                  marked={range} takes={project.assets.filter((asset) => (asset.recordingKind || asset.name === "Voice-over") && !missingMedia.has(asset.path))}
                  initial={captureKind.current} save={saveCapture} place={placeRecording}
                  rename={(id, name) => commitRoot((root) => ({
                    ...root, assets: root.assets.map((asset) => asset.id === id && asset.name !== name ? { ...asset, name } : asset),
                  }))}
                  removeTake={(id) => commitRoot((root) => ({
                    ...root,
                    assets: root.assets.filter((asset) => asset.id !== id),
                    clips: root.clips.filter((clipItem) => clipItem.assetId !== id),
                    sequences: root.sequences?.map((seq) => ({
                      ...seq,
                      clips: seq.clips.filter((clipItem) => clipItem.assetId !== id),
                    })),
                  }))}
                  pauseProgram={() => setPlaying(false)}
                  program={playPunch} />
              ) : dialog === "speech-search" ? (
                <SpeechSearch assets={rootProject.assets.filter((asset) => asset.audio && !missingMedia.has(asset.path))}
                  busy={!!speechIndexId} running={!!speechIndexId} fps={project.fps} notice={indexNotice}
                  start={io.desktop ? indexSourceSpeech : undefined} stop={() => speechIndexId && stopJob(speechIndexId)}
                  jump={(asset, at) => {
                    setPlaying(false);
                    audioPreviewHub.pause();
                    showSource(asset, undefined, at);
                    setDialog(null);
                  }} />
              ) : dialog === "ocr-search" ? (
                <OcrSearch assets={rootProject.assets.filter((asset) => asset.kind !== "audio" && !missingMedia.has(asset.path))}
                  selected={pluginAsset?.id ?? mediaSelected} fps={project.fps}
                  open={(asset, at) => { showSource(asset, undefined, at); setDialog(null); }} />
              ) : (dialog === "source-quality" || dialog === "similar-shots") && (pluginAsset || selectedAsset) ? (
                (() => {
                  const asset = (pluginAsset ?? selectedAsset)!;
                  const range = clip && pluginAsset ? { start: clip.source, end: Math.min(asset.duration, clip.source + clip.length * clip.rate) }
                    : asset.initialRange ?? { start: 0, end: asset.duration };
                  const frame = clip && pluginAsset ? clamp(clip.source + (time - clip.start) * clip.rate, range.start, Math.max(range.start, range.end - 1 / project.fps))
                    : (range.start + range.end) / 2;
                  return <VisualInsightsPanel key={`${dialog}/${asset.id}`} mode={dialog === "source-quality" ? "quality" : "similar"}
                    asset={asset} range={range} frame={frame} fps={project.fps}
                    assets={rootProject.assets.filter((item) => !missingMedia.has(item.path))}
                    addMarker={clip && pluginAsset === asset ? (flags) => {
                      const at = roundTime(clip.start + (frame - clip.source) / clip.rate, project.fps);
                      commit((timeline) => ({ ...timeline, markers: [...(timeline.markers ?? []), {
                        id: uid(), at, name: "Source quality", comment: flags.join(", "), color: "#e7aa62",
                      }] }));
                      setDialog(null);
                    } : undefined}
                    reveal={(item, at) => { showSource(item, undefined, at); setDialog(null); }} />;
                })()
              ) : dialog === "podcast-video" ? (
                <PodcastPanel assets={rootProject.assets.filter((asset) => asset.kind === "audio" && asset.peaks?.length &&
                  asset.transcript?.length && !missingMedia.has(asset.path))} fps={project.fps}
                  create={(asset, ranges, speaker, portrait) => {
                    try {
                      const videos = ranges.map((range, index) => {
                        const sequence = buildPodcastVideo(project, asset, range, speaker, portrait);
                        return ranges.length === 1 ? sequence : { ...sequence, name: `${sequence.name} · ${index + 1}` };
                      });
                      addAssembledTimelines(videos, "Created captioned podcast video");
                      setDialog(null);
                    } catch (error) { setNotice(errorMessage(error)); }
                  }} />
              ) : dialog === "visual-description-search" ? (
                <VisualDescriptionPanel assets={rootProject.assets.filter((asset) => asset.kind !== "audio" &&
                  asset.duration > 0 && !missingMedia.has(asset.path))} fps={project.fps}
                  index={(entries) => commitRoot((root) => applyDescriptionIndex(root, entries))}
                  reveal={(asset, at) => { showSource(asset, undefined, at); setDialog(null); }} />
              ) : dialog === "smart-bins" ? (
                <SmartBinsPanel assets={rootProject.assets.filter((asset) => asset.kind !== "audio" && asset.duration > 0 &&
                  !missingMedia.has(asset.path))} apply={(results) => {
                    commitRoot((root) => applySmartTags(root, results));
                    setNotice("Media tags saved. Open the media filters to view smart bins.");
                    setDialog(null);
                  }} />
              ) : dialog === "person-tags" ? (
                <PersonTagsPanel assets={rootProject.assets.filter((asset) => asset.kind !== "audio" && !missingMedia.has(asset.path))}
                  selected={selectedAsset?.id}
                  save={(assetId, shotId, people) => commitRoot((root) => setPersonTags(root, assetId, shotId, people))}
                  open={(asset, shot) => {
                    showSource(asset, undefined, shot?.start);
                    setDialog(null);
                  }} />
              ) : dialog === "face-matches" && faceReference ? (
                <FaceMatchPanel reference={faceReference.asset} at={faceReference.at} fps={project.fps}
                  assets={rootProject.assets.filter((asset) => asset.kind !== "audio" && asset.width && asset.height && !missingMedia.has(asset.path))}
                  apply={(match, name) => { void import("./face-matches").then(({addReviewedFaceTag}) =>
                    commitRoot((root) => addReviewedFaceTag(root, match, name))); }}
                  reveal={(match) => { showSource(match.asset, undefined, match.at); setDialog(null); }} />
              ) : dialog === "caption-dictionary" ? (
                <CaptionDictionaryPanel whisper={captionWhisper} saved={() => {
                  setCaptionLanguage(readSpeechPreferences("whisper-auto").language);
                  setNotice("Speech settings saved.");
                  setDialog(null);
                }} />
              ) : dialog === "caption-translation" ? (
                <CaptionTranslationPanel key={`translation-${timelineKey(activeAddress)}`}
                  captions={translationCaptions(project, selectedIds)} apply={(translations) => {
                    if (applyCaptionTranslations(project, translations) === project) {
                      setNotice("No caption changes were applied.");
                    } else {
                      commit((timeline) => applyCaptionTranslations(timeline, translations));
                      setNotice(`Translated ${translations.length} captions.`);
                    }
                    setDialog(null);
                  }} />
              ) : dialog === "caption-dub" ? (
                <CaptionDubPanel key={timelineKey(activeAddress)} captions={translationCaptions(project, selectedIds)}
                  busy={!!busy} error={notice}
                  generate={(voice, cues, signal) => dubCaptions(translationCaptions(project, selectedIds), voice, cues, signal)} />
              ) : dialog === "speaker-labels" ? (
                <form className="editor-form" onSubmit={(event) => {
                  event.preventDefault();
                  const value = new FormData(event.currentTarget).get("speaker");
                  if (typeof value !== "string" || !value.trim()) return;
                  const captions = timelineCaptions.filter((caption) => selectedIds.has(caption.id));
                  commit((timeline) => addSpeakerLabels(timeline, captions, value));
                  setDialog(null);
                }}>
                  <label className="field"><span>Speaker name</span><input name="speaker" maxLength={52} required /></label>
                  <button type="submit" className="primary">Add speaker labels</button>
                </form>
              ) : dialog === "speech-redaction" && clip && pluginAsset && !isLocked ? (
                <SpeechRedactionPanel key={clip.id} asset={pluginAsset} clip={clip} fps={project.fps}
                  busy={!!busy} notice={notice} canBleep={io.desktop} apply={(matches, bleep) => redactSpeech(clip, matches, bleep)} />
              ) : dialog === "auto-punch" && clip && pluginAsset && !isLocked ? (
                <AutoPunchPanel key={clip.id} asset={pluginAsset} clip={clip} fps={project.fps}
                  apply={(points, strength) => {
                    const change = punchAtEmphasis(clip, points, project.fps, strength);
                    const entry = { id: uid(), action: `Applied ${points.length} emphasis punch-ins`, clip: clip.label };
                    commitRoot((root) => ({
                      ...changeTimeline(root, activeAddress, (timeline) => ({
                        ...timeline, clips: timeline.clips.map((item) => item.id === clip.id ? change : item),
                      })),
                      automationEdits: [...(root.automationEdits ?? []), entry],
                    }));
                    setPanel("Motion");
                    setDialog(null);
                  }} />
              ) : dialog === "auto-b-roll" && clip && pluginAsset && !isLocked ? (
                <BRollPanel key={clip.id} project={project} clip={clip} speech={pluginAsset}
                  sources={rootProject.assets.filter((asset) => !missingMedia.has(asset.path))}
                  apply={(suggestions) => {
                    const entry = { id: uid(), action: `Added ${suggestions.length} transcript B-roll shots`, clip: clip.label };
                    commitRoot((root) => ({
                      ...changeTimeline(root, activeAddress, (timeline) => insertBRoll(timeline, suggestions)),
                      automationEdits: [...(root.automationEdits ?? []), entry],
                    }));
                    setDialog(null);
                  }} />
              ) : dialog === "transcript-titles" ? (
                <TranscriptTitlePanel assets={rootProject.assets} selected={mediaSelected} apply={(names) => {
                  const event = { id: uid(), action: "Titled media from transcripts", clip: `${names.size} media files` };
                  commitRoot((root) => ({
                    ...root,
                    assets: root.assets.map((asset) => {
                      const name = names.get(asset.id);
                      return name ? { ...asset, name } : asset;
                    }),
                    automationEdits: [...(root.automationEdits ?? []), event],
                  }));
                  setDialog(null);
                }} />
              ) : dialog === "transcript-assembly" ? (
                <TranscriptAssemblyPanel assets={rootProject.assets.filter((asset) => asset.audio && !missingMedia.has(asset.path))}
                  fps={project.fps} notice={indexNotice} scanning={!!speechIndexId} index={io.desktop ? indexSourceSpeech : undefined}
                  cancel={() => speechIndexId && stopJob(speechIndexId)} create={createTranscriptRoughCut} />
              ) : dialog === "long-to-shorts" || dialog === "transcript-recap" ? (
                <TranscriptHighlightsPanel key={dialog} mode={dialog === "long-to-shorts" ? "shorts" : "recap"}
                  assets={rootProject.assets.filter((asset) => asset.kind === "video" && asset.audio && !missingMedia.has(asset.path))}
                  fps={project.fps} notice={indexNotice} indexing={!!speechIndexId} index={io.desktop ? indexSourceSpeech : undefined}
                  cancel={() => speechIndexId && stopJob(speechIndexId)} create={(asset, highlights) => {
                    const mode = dialog === "long-to-shorts" ? "shorts" : "recap";
                    const timelines = buildHighlightTimelines(rootProject, asset, highlights, mode);
                    addAssembledTimelines(timelines, mode === "shorts" ? "Created captioned vertical shorts" : "Assembled a transcript recap");
                  }} />
              ) : dialog === "beat-assembly" ? (
                <BeatAssembly assets={rootProject.assets.filter((asset) => !missingMedia.has(asset.path))} fps={project.fps}
                  create={(sequence) => addAssembledTimelines([sequence], "Assembled B-roll to music beats")} />
              ) : dialog === "speech" ? (() => {
                const fallbackTarget = findSpeechTarget();
                const speechClip = speech?.clip && project.clips.some((c) => c === speech.clip)
                  ? speech.clip
                  : fallbackTarget?.targetClip;
                const activeSpeech = speechClip
                  ? (speech && speech.clip === speechClip ? speech : { clip: speechClip, address: timelineKey(activeAddress), initialTab: speech?.initialTab ?? "transcript" as const })
                  : undefined;
                return activeSpeech ? <SpeechPanel key={`${activeSpeech.clip.id}-${activeSpeech.initialTab ?? "pauses"}`} label={activeSpeech.clip.label}
                  start={activeSpeech.clip.start} length={activeSpeech.clip.length} rate={activeSpeech.clip.rate} fps={project.fps}
                  busy={!!activeSpeech.running} result={activeSpeech} scan={scanSpeech} preview={previewSpeech}
                  initialTab={activeSpeech.initialTab ?? "pauses"}
                  cancel={() => { if (activeSpeech.id) stopJob(activeSpeech.id); }}
                  applyCuts={(ranges, mode) => applySpeech(mode === "pauses" ? "Removed selected pauses" : "Cut marked words",
                    (timeline, item) => trimSpeech(timeline, item, ranges))}
                  onAddCaptions={(items) => {
                    commit((p) => addCaptionClips(p, items, activeSpeech.clip.start, activeSpeech.clip));
                    setNotice(`Added ${items.length} captions to the timeline.`);
                    setDialog(null);
                  }}
                  reorder={(blocks, order) => applySpeech("Reordered speech sentences",
                    (timeline, item) => reorderSpeech(timeline, item, blocks, order))} /> :
                  <p className="quiet">Select an unlocked audio or video clip on the timeline to run Speech &amp; Auto captions.</p>;
              })() : dialog === "edit-log" ? (
                <div className="editor-form">
                  {[...(rootProject.automationEdits ?? [])].reverse().map((entry) =>
                    <article className="job" key={entry.id}>
                      <strong>{entry.action}</strong><small>{entry.clip}</small>
                    </article>)}
                  {!!rootProject.automationEdits?.length && history.past.length > 0 &&
                    history.past.at(-1)?.automationEdits?.at(-1)?.id !== rootProject.automationEdits.at(-1)?.id &&
                    <button onClick={undo}>Revert latest logged edit</button>}
                </div>
              ) : dialog === "project-activity" ? (
                <div className="editor-form">
                  {rootProject.activity?.length ? [...rootProject.activity].reverse().map((entry) => <article className="job" key={entry.id}>
                    <strong>{entry.summary}</strong><small>{entry.actor} · <time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time></small>
                  </article>) : <p className="quiet">Project edits will appear here.</p>}
                </div>
              ) : dialog === "project-fonts" ? (
                <>
                  <ProjectFonts fonts={rootProject.fonts ?? []} add={addProjectFont} remove={removeProjectFont} failures={fontFailures} localOnly={localOnly} />
                  {notice && <p role="alert">{notice}</p>}
                </>
              ) : dialog === "camera-lut" && clip && !isLocked ? (
                <CameraLogTools key={clip.id} asset={pluginAsset} apply={(input) => {
                  patchClip(clip.id, updateLut(clip, "input-lut", input), false);
                  setDialog(null);
                }} />
              ) : dialog === "project-merge" ? (
                <div className="editor-form">
                  <p className="minor-copy">Compare your edits with the saved revision. Cutlane merges independent changes and lists edits that overlap.</p>
                  {!!mergeConflicts.length && <div role="alert" className="error"><strong>Conflicting edits</strong>
                    <ul>{mergeConflicts.slice(0, 25).map((conflict) => <li key={conflict}>{conflict}</li>)}</ul>
                    {mergeConflicts.length > 25 && <p>{mergeConflicts.length - 25} more conflicts</p>}
                  </div>}
                  {notice && <p role="alert">{notice}</p>}
                  <div className="property-tools">
                    <button type="button" className="primary" disabled={!!busy || !saved || !projectRevision}
                      onClick={() => void mergeAndSaveProject()}>{busy || "Compare and merge"}</button>
                    <button type="button" disabled={!!busy} onClick={() => save(true, true)}>Save my edits as a copy</button>
                  </div>
                </div>
              ) : dialog === "finishing-recipes" ? (
                <div className="editor-form">
                  <p className="minor-copy">Apply a look and grain to the selected clips, with letterbox and a whoosh on editable tracks.</p>
                  <div className="property-tools">{(Object.keys(finishingRecipes) as FinishingRecipe[]).map((name) =>
                    <button type="button" key={name} disabled={!!busy} onClick={() => applyFinish(name)}>{name}</button>)}</div>
                  {notice && <p className="error" role="alert">{notice}</p>}
                </div>
              ) : dialog === "rich-title" && clip && !isLocked ? (
                <RichTitleTools key={clip.id} clip={clip} apply={(patch) => {
                  patchClip(clip.id, patch, false);
                  setDialog(null);
                }} />
              ) : dialog === "ograf-artwork" ? (
                <form className="editor-form" onSubmit={(event) => {
                  event.preventDefault();
                  void importOgrafArtwork(new FormData(event.currentTarget));
                }}>
                  <p className="minor-copy">Choose an .ograf.json manifest with its local assets. Cutlane renders the package into a transparent clip.</p>
                  <label className="field"><span>Duration (seconds)</span>
                    <input name="duration" type="number" min={0.25} max={60} step={0.25} defaultValue={5} required />
                  </label>
                  <details><summary>Graphic data and actions</summary>
                    <label className="field"><span>Initial data (JSON)</span><textarea name="data" maxLength={32768} rows={3} /></label>
                    <label className="field"><span>Action schedule (JSON)</span><textarea name="schedule" maxLength={32768} rows={3} /></label>
                  </details>
                  <button type="submit" className="primary" disabled={!!busy}>{busy || "Choose OGraf package"}</button>
                  {notice && <p role="alert">{notice}</p>}
                </form>
              ) : dialog === "lottie-artwork" ? (
                <div className="editor-form">
                  <label className="field"><span>Lottie JSON file</span><input type="file" accept=".json,application/json" disabled={!!busy}
                    onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void importLottieArtwork(file); }} /></label>
                  {busy && <p role="status">{busy}</p>}
                  {notice && <p role="alert">{notice}</p>}
                </div>
              ) : dialog === "svg-artwork" ? (
                <div className="editor-form">
                  <label className="field"><span>SVG file</span><input type="file" accept=".svg,image/svg+xml" disabled={!!busy}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void importSvgArtwork(file);
                    }} /></label>
                  {busy && <p role="status">{busy}</p>}
                  {!!notice && <p className="error" role="alert">{notice}</p>}
                </div>
              ) : dialog === "hdr-source" && clip && pluginAsset ? (
                <div className="editor-form">
                  <p>Original {pluginAsset.inputColor?.signal === "pq" ? "PQ" : "HLG"} footage. Playback uses this display and its HDR settings.</p>
                  <video className="delivery-player" controls playsInline preload="metadata" aria-label="Original HDR source"
                    src={io.mediaUrl(pluginAsset.path)} onLoadedMetadata={(event) => { event.currentTarget.currentTime = clip.source; }}
                    onError={() => setNotice("This player could not decode the original HDR source. The editor uses its Rec.709 preview copy.")} />
                  {io.desktop && <><p>Save the selected source range and its audio as a 10-bit HDR AV1 MP4.</p>
                    <button type="button" className="primary" disabled={!!busy} onClick={() => void withBusy("Exporting HDR source range", async () => {
                      const output = await io.exportHdrSource(pluginAsset, clip.source, Math.min(clip.length * clip.rate, pluginAsset.duration - clip.source));
                      if (output) setNotice(`HDR export saved to ${output}`);
                    })}>{busy || "Export HDR source range"}</button></>}
                  {notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "stabilization" && clip && pluginAsset ? (
                <form className="editor-form" onSubmit={(event) => {
                  event.preventDefault();
                  const options = new FormData(event.currentTarget);
                  void stabilizeSelected(clip, pluginAsset, Number(options.get("strength")), Number(options.get("crop")), Number(options.get("skew")), options.has("auto-skew"),
                    options.get("method") === "warp" ? Number(options.get("smoothing")) : undefined, options.has("zoom"));
                }}>
                  <label className="field"><span>{t("Stabilization method")}</span><select name="method" defaultValue="warp">
                    <option value="warp">{t("Warp and smooth")}</option><option value="rigid">{t("Rigid stabilization")}</option>
                  </select></label>
                  <label className="field"><span>{t("Warp smoothing (seconds)")}</span>
                    <input type="number" name="smoothing" defaultValue={0.6} min={0.1} max={2} step={0.1} required /></label>
                  <label className="field-check"><input type="checkbox" name="zoom" defaultChecked /> {t("Zoom cropped warp to the original frame size")}</label>
                  <label className="field"><span>Motion search</span><select name="strength" defaultValue="16">
                    <option value="8">Small movement</option><option value="16">Medium movement</option><option value="32">Large movement</option>
                  </select></label>
                  <label className="field"><span>Edge crop</span><select name="crop" defaultValue="4">
                    <option value="0">0%</option><option value="4">4%</option><option value="8">8%</option>
                    <option value="12">12%</option><option value="16">16%</option>
                  </select></label>
                  <label className="field-check"><input type="checkbox" name="auto-skew" /> Analyze rolling-shutter skew across the clip</label>
                  <label className="field"><span>Manual skew correction (°)</span>
                    <input type="number" name="skew" defaultValue={0} min={-15} max={15} step={0.5} required /></label>
                  <button className="primary" type="submit" disabled={!!busy || activeJob || isLocked}>{busy || "Stabilize clip"}</button>
                  {!!notice && <p className="error" role="alert">{notice}</p>}
                </form>
              ) : dialog === "delivery-qc" ? (
                <>
                  <p className="quiet">Render a small proof of the current export range to measure black intervals, sampled luma levels and audio loudness.</p>
                  <div className="export-details">
                    <span>Delivery resolution</span><b>{invalidExportSize ? "Invalid dimensions" : `${outputSizes[0].width} × ${outputSizes[0].height}`}</b>
                    <span>Delivery duration</span><b>{timecode(exportSeconds, Number(exportFps) || project.fps)}</b>
                    <span>Media availability</span><b>{qcMissing.length ? `${qcMissing.length} missing` : "Ready"}</b>
                  </div>
                  {!!qcMissing.length && <ul>{qcMissing.map((asset) => <li key={asset.id}>{asset.name}</li>)}</ul>}
                  <div className="job-actions">
                    <button onClick={() => { setNotice(""); setDialog("export"); }}>Back to export</button>
                    <button className="primary" disabled={!io.desktop || activeJob || !!busy || invalidExportSize || !!qcMissing.length ||
                      !exportSeconds || (exportScope === "selected" && !exportSelection)} onClick={() => void runDeliveryQc()}>Run quality check</button>
                    {qcJob?.state === "running" && <button onClick={() => stopJob(qcJob.id)}>Cancel proof</button>}
                  </div>
                  {(busy || (qcProof && !qcProof.report && !qcProof.error && (!qcJob || qcJob.state === "running" || qcJob.state === "done"))) &&
                    <p role="status">{busy || (qcJob?.state === "done" ? "Analyzing proof" : `Rendering proof ${Math.round((qcJob?.progress ?? 0) * 100)}%`)}</p>}
                  {(notice || qcProof?.error || qcJob?.state === "failed" || qcJob?.state === "canceled") &&
                    <p role="alert" className="error">{notice || qcProof?.error || qcJob?.detail || "Proof canceled."}</p>}
                  {qcProof?.report && <>
                    <div className="export-details">
                      <span>Integrated loudness</span><b>{qcProof.report.integratedLufs == null ? "Unavailable" : `${qcProof.report.integratedLufs} LUFS`}</b>
                      <span>True peak</span><b>{qcProof.report.truePeakDb == null ? "Unavailable" : `${qcProof.report.truePeakDb} dBTP`}</b>
                      <span>Sampled 8-bit luma</span><b>{qcProof.report.lumaMin == null ? "Unavailable" : `${qcProof.report.lumaMin}–${qcProof.report.lumaMax}`}</b>
                      <span>Outside 16–235 luma range</span><b>{qcProof.report.lumaMin == null || qcProof.report.lumaMax == null ? "Unavailable" :
                        qcProof.report.lumaMin < 16 || qcProof.report.lumaMax > 235 ? "Detected" : "Clear"}</b>
                      <span>Black intervals ≥ 0.15 s</span><b>{qcProof.report.black.length}</b>
                    </div>
                    {!!qcProof.report.black.length && <ul>{qcProof.report.black.map(([start, end]) =>
                      <li key={start}>{timecode(qcProof.start + start, qcProof.fps)} to {timecode(qcProof.start + end, qcProof.fps)}</li>)}</ul>}
                  </>}
                </>
              ) : dialog === "export" ? (
                <div className="capcut-export-layout">
                  <div className="capcut-export-preview">
                    {homeCover(project) ? (
                      <img src={io.mediaUrl(homeCover(project)!)} alt={project.name} />
                    ) : (
                      <div className="capcut-export-placeholder">
                        <Clapperboard size={28} />
                        <span>{project.name}</span>
                      </div>
                    )}
                    <div className="export-details">
                      <span>{exportKind === "still" ? "Playhead" : "Duration"}</span>
                      <b>
                        {timecode(exportKind === "still" ? time : exportSelection ? durationOf(exportSelection) :
                          exportScope === "marked" && range ? range.end - range.start : duration, project.fps)}
                      </b>
                    </div>
                  </div>
                  <div className="capcut-export-form">
                  <div className="capcut-export-fields">
                  {project.clips.some((item) => item.templateSlot && !item.assetId) &&
                    <p className="minor-copy">Fill empty footage slots before delivering this video.</p>}
                  {exportKind !== "still" && exportMode !== "timelines" && (range || selectedIds.size > 0) && (
                    <label className="field">
                      <span>Range</span>
                      <Select aria-label="Export range" value={exportScope} onChange={setExportScope}>
                        <option value="full">Full timeline</option>
                        {range && <option value="marked">Marked In / Out</option>}
                        {selectedIds.size > 0 && <option value="selected">Selected clips only</option>}
                      </Select>
                    </label>
                  )}
                  <label className="field">
                    <span>Output</span>
                    <Select aria-label="Export output" value={exportMode} onChange={(mode) => {
                      setExportMode(mode);
                      if (mode === "batch" && exportKind !== "video") setExportFormat("h264");
                      if (mode === "stems") setExportFormat("wav");
                    }}>
                      <option value="single">Single export</option>
                      <option value="batch">Multiple aspect ratios</option>
                      <option value="timelines">Batch timelines and saved versions</option>
                      <option value="stems">Audio stems (WAV)</option>
                    </Select>
                  </label>
                  {exportMode === "stems" ? <label className="field"><span>Stem grouping</span>
                    <Select value={stemRoleMode ? "role" : "track"} onChange={(value) => setStemRoleMode(value === "role")}>
                      <option value="role">One WAV per audio role</option>
                      <option value="track">One WAV per track</option>
                    </Select>
                  </label> : <label className="field">
                    <span>Format</span>
                    <Select aria-label="Export format" value={exportFormat} onChange={(format) => setExportFormat(format as ExportFormat)}>
                      {(Object.keys(exportFormats) as ExportFormat[]).filter((id) =>
                        exportMode !== "batch" || exportFormats[id].kind === "video"
                      ).map((id) => <option value={id} key={id}>{exportFormats[id].label}</option>)}
                    </Select>
                  </label>}
                  {exportMode === "single" && <label className="field">
                    <span>Social delivery preset</span>
                    <Select aria-label="Social delivery preset" value={socialTarget} onChange={(value) => {
                      setSocialTarget(value as SocialExportTarget | "");
                      if (!value) return;
                      setExportFormat("h264");
                      setExportSize("vertical");
                      setExportFps("30");
                      setExportExtras((extras) => ({ ...extras, loudnessLufs: socialLoudnessTarget }));
                    }}>
                      <option value="">None</option>
                      {Object.entries(socialPlatformNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                    </Select>
                  </label>}
                  {exportMode === "timelines" && <TimelineBatch key={projectPath ?? "draft"} project={rootProject} path={projectPath}
                    value={batchTimelines} onChange={setBatchTimelines} />}
                  {exportMode === "batch" && <fieldset className="export-variants">
                    <legend>Aspect ratios</legend>
                    {(Object.keys(exportVariants) as ExportVariant[]).map((variant) => {
                      const item = exportVariants[variant];
                      return <label key={variant}>
                        <input type="checkbox" checked={variants.includes(variant)} onChange={(event) => {
                          const selected = event.currentTarget.checked;
                          setVariants((current) => selected ? [...current, variant] : current.filter((key) => key !== variant));
                        }} />
                        <span>{item.name}</span>
                        <small>{item.width * exportScale} × {item.height * exportScale}</small>
                      </label>;
                    })}
                  </fieldset>}
                  {exportKind !== "audio" && <>
                    <label className="field">
                      <span>Resolution</span>
                      {exportMode === "batch"
                        ? <Select aria-label="Export resolution" value={exportScale} onChange={(value) => setExportScale(+value)}>
                          <option value={1}>Full preset resolution</option>
                          <option value={0.5}>Half resolution</option>
                        </Select>
                        : <Select aria-label="Export resolution" value={exportSize} onChange={(value) => {
                          if (value === "custom" && !exportWidth && !exportHeight) {
                            setExportWidth(String(project.width));
                            setExportHeight(String(project.height));
                          }
                          setExportSize(value as ExportResolution);
                        }}>
                          <option value="project">Project · {project.width} × {project.height}</option>
                          <option value="half">Half resolution</option>
                          {Object.entries(exportResolutions).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
                          <option value="custom">Custom resolution</option>
                        </Select>}
                    </label>
                    {customSize && <div className="canvas-dimensions">
                      <label>Width <input type="number" min={240} max={3840} step={2} value={exportWidth}
                        onChange={(event) => setExportWidth(event.target.value)} /></label>
                      <label>Height <input type="number" min={240} max={3840} step={2} value={exportHeight}
                        onChange={(event) => setExportHeight(event.target.value)} /></label>
                    </div>}
                    {exportKind !== "still" && <label className="field">
                      <span>Frame rate</span>
                      <Select aria-label="Export frame rate" value={exportFps} onChange={setExportFps}>
                        <option value="">Project · {project.fps} fps</option>
                        {[15, 24, 25, 30, 50, 60].filter((fps) => fps !== project.fps || exportFps === String(fps))
                          .map((fps) => <option key={fps} value={fps}>{fps} fps</option>)}
                      </Select>
                    </label>}
                    {exportKind === "video" && <label className="field">
                      <span>Frame rate conversion</span>
                      <Select aria-label="Frame rate conversion" value={exportExtras.frameConversion ?? "standard"} onChange={(value) =>
                        setExportExtras((extras) => ({ ...extras, frameConversion: value as DeliveryExtras["frameConversion"] }))}>
                        <option value="standard">Standard</option>
                        <option value="frameBlend">Frame blend for slower footage</option>
                        <option value="opticalFlow">Optical flow for slower footage</option>
                        <option value="inverseTelecine">Remove 3:2 pulldown from 29.97 fps footage</option>
                      </Select>
                    </label>}
                  </>}
                  {exportKind !== "still" && exportFormat !== "gif" && exportFormat !== "apng" && exportFormat !== "wav" &&
                    <label className="field">
                      <span>Quality</span>
                      <Select value={exportQuality} onChange={setExportQuality}>
                        <option value="balanced">Balanced</option>
                        <option value="fast">Fast</option>
                        <option value="high">High quality</option>
                      </Select>
                    </label>}
                  {bitrateAvailable && <label className="field">
                    <span>Maximum file size (MB)</span>
                    <input type="number" min={0.1} max={100000} step={0.1} aria-invalid={invalidSizeLimit}
                      placeholder="No limit" value={exportSizeMb} onChange={(event) => setExportSizeMb(event.target.value)} />
                  </label>}
                  {bitrateAvailable && maxSizeBytes === undefined && <label className="field">
                    <span>Video bitrate (kb/s)</span>
                    <input aria-label="Video bitrate" type="number" min={100} max={100000} step={1}
                      aria-invalid={invalidBitrate} placeholder="Automatic" value={exportBitrate} onChange={(event) => setExportBitrate(event.target.value)} />
                  </label>}
                  {exportMode === "single" && <ExportProfiles profiles={exportProfiles}
                    current={{ format: exportFormat, size: exportSize, fps: exportFps, quality: exportQuality,
                      width: exportWidth, height: exportHeight, bitrate: exportBitrate, maxSizeMb: exportSizeMb }}
                    update={(items) => { storeExportProfiles(items); setExportProfiles(items); }}
                    apply={(item) => {
                      setExportFormat(item.format); setExportSize(item.size); setExportFps(item.fps);
                      setExportQuality(item.quality); setExportWidth(item.width); setExportHeight(item.height); setExportBitrate(item.bitrate);
                      setExportSizeMb(item.maxSizeMb ?? "");
                    }} />}
                  {["av1", "hevc10"].includes(exportFormat) && <label className="field">
                    <span>{t("Output color space")}</span>
                    <Select aria-label={t("Output color space")} value={exportExtras.hdrPq ? "pq" : "sdr"}
                      onChange={(value) => setExportExtras((extras) => ({ ...extras, hdrPq: value === "pq" }))}>
                      <option value="sdr">{t("Rec.709 (SDR)")}</option>
                      <option value="pq">{t("BT.2020 PQ (HDR)")}</option>
                    </Select>
                  </label>}
                  {exportKind !== "audio" && <ReviewExport extras={exportExtras} metadata={exportKind === "video"}
                    broadcast={["prores", "prores4444", "dnxhr"].includes(exportFormat)} broadcast708={exportFormat === "h264"} change={setExportExtras} />}
                  {exportMode !== "stems" && (exportKind === "audio" || exportKind === "video") && <label className="field">
                    <span>Audio loudness target</span>
                    <Select aria-label="Audio loudness target" value={String(exportExtras.loudnessLufs ?? "")} onChange={(value) =>
                      setExportExtras((extras) => ({ ...extras, loudnessLufs: value ? Number(value) : undefined }))}>
                      <option value="">Keep mix level</option>
                      <option value="-14">Streaming and social · −14 LUFS</option>
                      <option value="-16">Podcast · −16 LUFS</option>
                      <option value="-23">EBU broadcast · −23 LUFS</option>
                    </Select>
                  </label>}
                  {exportMode !== "stems" && (exportKind === "video" || exportFormat === "wav") && <label className="field">
                    <span>Output audio channels</span>
                    <Select aria-label="Output audio channels" value={exportExtras.surround ? "5.1" : "stereo"} onChange={(value) =>
                      setExportExtras((extras) => ({ ...extras, surround: value === "5.1" }))}>
                      <option value="stereo">Stereo</option>
                      <option value="5.1">5.1 surround</option>
                    </Select>
                  </label>}
                  {exportMode !== "stems" && exportMode !== "timelines" && displayedEstimate !== undefined && (() => {
                    const mb = displayedEstimate / 1_000_000;
                    return <small className="minor-copy">{exactSizeEstimate === undefined ? "Approximate size" : "Estimated size"} · {mb.toFixed(mb < 100 ? 1 : 0)} MB</small>;
                  })()}
                  {exportMode === "single" && socialTarget && (() => {
                    const spec = socialUploadSpecs[socialTarget];
                    const warnings = checkSocialExport(socialTarget, {
                      ...resolveExportSize(exportSize, project, exportWidth, exportHeight),
                      seconds: exportSeconds, fps: Number(exportFps) || project.fps, format: exportFormat,
                      estimatedBytes: displayedEstimate, maxSizeBytes,
                      loudness: measuredExport?.report?.integrated, loudnessTarget: exportExtras.loudnessLufs,
                    });
                    return <div className="export-options" aria-label="Social delivery checks">
                      <a href={spec.guide} target="_blank" rel="noreferrer">{socialPlatformNames[socialTarget]} upload guidance</a>
                      {warnings.length > 0 && <ul role="status" className="minor-copy">
                        {warnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>}
                      {displayedEstimate === undefined && maxSizeBytes === undefined && <p className="minor-copy">
                        Set a bitrate or maximum size to check the {spec.maxBytes / 1_000_000_000} GB upload limit.
                      </p>}
                      {io.desktop && (exportKind === "video" || exportKind === "audio") &&
                        <button type="button" disabled={measuringLoudness || !!activeJob || !exportSeconds}
                          onClick={() => void measureLoudness(exportSource, markedExportRange)}>
                          {measuringLoudness ? "Measuring…" : "Measure export range loudness"}
                        </button>}
                      {measuredExport?.report?.integrated != null && <p className="minor-copy">
                        Mix before export normalization · {measuredExport.report.integrated.toFixed(1)} LUFS
                      </p>}
                      {measuredExport?.error && <p className="error">{measuredExport.error}</p>}
                    </div>;
                  })()}
                  {invalidBitrate && <p className="error">Enter a bitrate from 100 to 100,000 kb/s.</p>}
                  {invalidSizeLimit && <p className="error">Enter a file size from 0.1 to 100,000 MB.</p>}
                  {invalidExportSize && <p className="error">Enter even dimensions between 240 and 3840 pixels.</p>}
                  {!!notice && <p className="error">{notice}</p>}
                  </div>
                  <div className="capcut-export-footer">
                  {exportMode === "single" && (exportKind === "video" || exportKind === "sequence") &&
                    <button type="button" className="wide" disabled={!io.desktop || !!busy || !exportSeconds}
                      onClick={() => { setNotice(""); setDialog("delivery-qc"); }}>{t("Check delivery quality")}</button>}
                  {exportMode === "single" && <button type="button" className="wide"
                    disabled={!!busy || invalidBitrate || invalidExportSize || invalidSizeLimit} onClick={() => void exportVideo(true)}>{t("Add to export queue")}</button>}
                  <div className="capcut-export-actions">
                    <button
                      className="primary"
                      disabled={!!busy || activeJob || !!queuedRunning || invalidBitrate || invalidExportSize || invalidSizeLimit ||
                        (exportMode === "batch" && !variants.length) || (exportMode === "timelines" && !batchTimelines.length)}
                      onClick={() => void exportVideo()}
                    >
                      <Download size={15} /> {t(exportMode === "timelines" ? "Choose folder and queue batch" :
                        exportMode !== "single" || exportKind === "sequence" ? "Choose folder and export" : "Export")}
                    </button>
                    <button type="button" onClick={() => setDialog(null)}>{t("Cancel")}</button>
                  </div>
                  </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      )}
      <AiWorkingBlocker
        active={!home && mode !== "Photo" && aiBusy && aiConfig.blockAppWhileWorking}
        providerLabel={aiProviderLabel}
        summary={aiCurrentStep || aiSummary}
        sidebarWidth={aiStudioOpen ? aiSidebarWidth : 0}
        onStop={() => {
          aiAbortRef.current?.abort();
          setAiBusy(false);
          setAiCurrentStep("");
        }}
      />
      <ScreenTransitionOverlay transition={screenTransition} />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <EditorRecovery>
    <App />
  </EditorRecovery>,
);
