import { effectStyle } from "./effect-styles";
import { ClipMotionControls } from "./clip-motion-controls";
import { clipMotionProfile } from "./clip-motion";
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
import { ColorWorkspace } from "./grade";
import { EditorRecovery } from "./recovery";
import { VersionsPanel } from "./project-versions";
import { exportFormats, exportResolutions, exportVariants, type ExportFormat, type ExportResolution, type ExportVariant } from "./export-variants";
import { recordEdit, redoEdit, restoreHistory, saveHistory, undoEdit,
  type HistoryState, type SavedHistory } from "./project-history";
import {
  ShortcutEditor,
  readKeys,
  shortcutFor,
  type KeyMap,
} from "./shortcuts";
import {
  changeTimeline,
  clipboardMedia,
  clearVacatedTracks,
  compoundAt,
  insertClips,
  listCompounds,
  mainTimeline,
  resolveClipboardMedia,
  timelineKey,
  timelineView,
  type ClipBundle,
  type TimelineAddress,
} from "./sequences";
import { Select } from "./select";
import { EditorSearch, type SearchEntry } from "./editor-search";
import { PlayheadTimecode, ProjectStart } from "./editor-dialogs";
import { SourceViewer, type SourceEdit } from "./source-viewer";
import { VoiceOver } from "./voice-over";
import { audioAt } from "./timeline-signal";
import { MediaHoverPreview, AssetOrganizationControls, LibraryControls, ManageBins } from "./library-controls";
import { addMediaBin, defaultLibraryFilter, libraryMatches, mediaLabels, removeMediaBin, renameMediaBin } from "./media-library";
import { SpeechPanel, type SpeechScan } from "./speech-panel";
import { reorderSpeech, trimSpeech } from "./speech-edit";
import { attributeGroups, chaptersFromMarkers, editMarkedRange, matchCanvas, mediaMetadata, pasteClipAttributes,
  cutTime, dissolveCuts, nudgeClips, placeSourceOnTrack, selectedExport, sourceReplace, splitAt, tidyTimeline, type AttributeGroup, type NudgeMode } from "./editor-tools";
import { captionClips, parseSubtitles, subtitleImportLimit, writeSubtitles, type SubtitleFormat } from "./subtitles";
import { TitleMotionControls } from "./title-motion-controls";
import { titleAnimation } from "./title-motion";
import { trackPoint } from "./point-tracking";
import { reframeClip, reframeSourcePoint } from "./reframe";
import { isEditorialCut, cutScene, cutEdit, cutVisual } from "./preset-cut-preview";
import { TransitionMatteControls, initialMatte } from "./transition-matte-controls";
import {
  AudioLines,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Keyboard,
  Command,
  ListFilter,
  ScanLine,
  Image as ImageIcon,
  House,
  Trash2,
  Clapperboard,
  Copy,
  Diamond,
  Download,
  RotateCcw,
  Film,
  FolderOpen,
  History,
  Layers,
  Flag,
  Repeat,
  Brackets,
  PanelTopOpen,
  LoaderCircle,
  Magnet,
  Mic,
  Maximize,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Puzzle,
  Redo2,
  Save,
  Scissors,
  Search,
  Settings2,
  SlidersHorizontal,
  Star,
  Sparkles,
  SquarePlus,
  Type,
  Undo2,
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
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import * as io from "./desktop";
import {
  clamp,
  createTrack,
  durationOf,
  editRange,
  type Marker,
  cutPairs,
  keyChannels,
  transitionAt,
  effects,
  emptyProject,
  endOf,
  looks,
  newClip,
  poseAt,
  renderClips,
  roundTime,
  requiredSourceDuration,
  sliceClip,
  timecode,
  uid,
  type Asset,
  type AssetOrganization,
  type EditRange,
  type Clip,
  type Job,
  type Key,
  type KeyChannel,
  type CutTransition,
  type Project,
  type Tab,
  type Track,
} from "./model";
import { useLibraryDrag, type Payload, type DropTarget } from "./drag";
import { Presets, PresetPreview, transitionNames } from "./presets";
import { CanvasMenu } from "./canvas-menu";
import { Timeline, Wave } from "./timeline";
import { MaskPanel } from "./mask-panel";
import {
  editGeometry,
  toggleMaskKey,
  type Geometry,
  type MaskPoint,
  type Interpolation,
  maskAt,
} from "./mask";
import { Viewer, type ViewerGuide, type ViewerBackground, type ViewerZoom } from "./viewer";
import { PhotoEditor } from "./photo-editor";
import { CutoutPanel } from "./cutout-panel";
import { PluginManager, PluginPanel, loadPlugins, savePlugins, type OpenPluginPanel } from "./plugins";
import type { Caption, PluginAction } from "./plugin-schema";
import { usePresetDownloads, type PresetKind, type PresetLibrary } from "./preset-downloads";
import "./styles.css";

const tabs = [
  { label: "Media" as const, icon: Film },
  { label: "Text" as const, icon: Type },
  { label: "Audio" as const, icon: Music2 },
  { label: "Transitions" as const, icon: Workflow },
  { label: "Animations" as const, icon: Play },
  { label: "Effects" as const, icon: Sparkles },
  { label: "Filters" as const, icon: SlidersHorizontal },
];
const formats = [
  { name: "Landscape 16:9", w: 1920, h: 1080 },
  { name: "Portrait 9:16", w: 1080, h: 1920 },
  { name: "Square 1:1", w: 1080, h: 1080 },
  { name: "Landscape 720p", w: 1280, h: 720 },
];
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
  | "jobs"
  | "plugins"
  | "canvas"
  | "shortcuts"
  | "track"
  | "marker"
  | "commands"
  | "timeline-index"
  | "captions"
  | "timecode"
  | "paste-attributes"
  | "speech"
  | "edit-log"
  | "media-bins"
  | "versions"
  | "voice-over"
  | null;

const dialogNames: Record<Exclude<Dialog, null>, string> = {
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
  timecode: "Go to timecode",
  "paste-attributes": "Paste clip attributes",
  speech: "Speech editing",
  "edit-log": "Edit log",
  "media-bins": "Media bins",
  versions: "Project versions",
  "voice-over": "Record voice-over",
  compound: "Compound clips",
  "new-project": "Start a new project",
  "delete-track": "Delete track",
};

function dragPreview(item: Payload, project: Project, library: PresetLibrary) {
  const asset = item.kind === "media"
    ? project.assets.find((media) => media.id === item.id)
    : undefined;
  const kind = item.kind === "effect" && item.look ? "filter"
    : item.kind === "transition" && !item.cut ? "animation" : item.kind;
  const entry = kind === "media" ? undefined : library.find(kind, item.id);
  return (
    <>
      <div className="drag-art">
        {entry ? <PresetPreview preview={library.preview(entry)} />
          : asset?.poster ? <img src={io.mediaUrl(asset.poster)} alt="" />
          : asset?.kind === "video" ? <video src={io.mediaUrl(asset.path)} muted preload="metadata" />
          : asset?.kind === "audio" ? (
            <div className="drag-wave"><Wave peaks={asset.peaks} /><Music2 size={19} /></div>
          ) : <Film size={19} />}
      </div>
      <small>{item.label}</small>
    </>
  );
}

type SpeechDraft = {
  clip: Clip;
  address: string;
  id?: string;
  running?: SpeechScan;
  pauses?: EditRange[];
  captions?: Caption[];
  error?: string;
};

type PluginJob = {
  id: string;
  plugin: OpenPluginPanel["plugin"];
  address: TimelineAddress;
  epoch: number;
  anchor: number;
  clip?: Clip;
  worker?: Worker;
};

function addCaptionClips(project: Project, captions: Caption[], anchor: number, source?: Clip): Project {
  const lanes: { track: Track; end: number }[] = [];
  const clips: Clip[] = [];
  const first = source?.start ?? anchor;
  const rate = source?.rate ?? 1;
  for (const caption of captions.slice().sort((a, b) => a.start - b.start)) {
    const start = roundTime(first + caption.start / rate, project.fps);
    const end = Math.min(
      roundTime(first + caption.end / rate, project.fps),
      source ? endOf(source) : Infinity,
    );
    if (end - start < 1 / project.fps - 0.00001) continue;
    let lane = lanes.find(({ end }) => end <= start + 0.00001);
    if (!lane) {
      lane = { track: { ...createTrack("text"), name: lanes.length ? `Captions ${lanes.length + 1}` : "Captions" }, end: 0 };
      lanes.push(lane);
    }
    lane.end = end;
    clips.push({
      ...newClip(lane.track, start), label: caption.text.split("\n")[0].slice(0, 50),
      text: caption.text, caption: true, length: end - start, fontSize: 4.5, y: 37 - Math.min(4, lanes.indexOf(lane))*8,
      wordTiming: caption.words?.map((word) => ({
        text: word.text, start: Math.max(0, first + word.start / rate - start),
        end: Math.min(end - start, first + word.end / rate - start),
      })).filter((word) => word.end > word.start),
      textOutline: true,
    });
  }
  if (!clips.length) return project;
  return { ...project, tracks: [...lanes.map(({ track }) => track), ...project.tracks], clips: [...project.clips, ...clips] };
}

function homeCover(p: Project) {
  return io.mediaUrl(
    p.assets.find((asset) => asset.kind !== "audio" && asset.poster)?.poster,
  );
}

function IconButton({
  children,
  label,
  onClick,
  active,
  disabled,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? "on" : ""}`}
      title={label}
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
  maskTools,
  cutoutTools,
  filterReady,
  textValue,
  onTextDraft,
  onTextCommit,
  openSettings,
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
  maskTools?: ReactNode;
  cutoutTools?: ReactNode;
  filterReady: (id: string) => boolean;
  textValue?: string;
  onTextDraft: (value: string) => void;
  onTextCommit: (value: string) => void;
  openSettings: () => void;
  seek: (time: number) => void;
  onTrackPoint: () => void;
  onTrackEffect: (id: string) => void;
}) {
  const asset = project.assets.find((item) => item.id === clip?.assetId);
  if (!clip)
    return (
      <>
        <header className="panel-header">Project details</header>
        <dl className="details">
          <div>
            <dt>Name</dt>
            <dd title={project.name}>{project.name}</dd>
          </div>
          <div>
            <dt>Storage</dt>
            <dd>Local files</dd>
          </div>
          <div>
            <dt>Canvas</dt>
            <dd>
              {project.width} × {project.height}
            </dd>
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
            <dt>Proxies</dt>
            <dd>
              {project.assets.filter((asset) => asset.proxy).length || "None"}
            </dd>
          </div>
        </dl>
        <div className="details-footer">
          <button type="button" onClick={openSettings}>
            <Settings2 size={14} /> Project settings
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
                : item}
          </button>
        ))}
      </nav>
      <div className="clip-title" title={clip.label}>
        {clip.label}
        {locked ? <span>Locked</span> : null}
      </div>
      <fieldset disabled={locked} className="inspector-fields" key={clip.id}>
        {tab === "Mask" && maskTools}
        {tab === "Cutout" && cutoutTools}
        {tab === "Video" && (
          <>
            <div className="section-label property-heading">
              Position &amp; size
              <IconButton
                label="Reset transform"
                onClick={() =>
                  patch({
                    x: 0,
                    y: 0,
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
            {isText ? (
              <>
                <label className="field title-field">
                  <span>Title text</span>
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
                {numeric("Size", "fontSize", 1, 30, 1)}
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
                  <option value="stretch">Stretch</option>
                </Select>
              </label>
            )}
            {numeric("X position (%)", "x", -150, 150)}
            {numeric("Y position (%)", "y", -150, 150)}
            {numeric("Scale (%)", "scale", 5, 400)}
            {!isText && numeric("Rotation (°)", "rotation", -360, 360)}
            {!isText && (
              <>
                <div className="property-tools">
                  <button
                    className={clip.flipX ? "on" : ""}
                    onClick={() => patch({ flipX: !clip.flipX })}
                  >
                    Flip horizontal
                  </button>
                  <button
                    className={clip.flipY ? "on" : ""}
                    onClick={() => patch({ flipY: !clip.flipY })}
                  >
                    Flip vertical
                  </button>
                </div>
                {numeric("Crop edges (%)", "crop", 0, 45, 0.5)}
              </>
            )}
            {numeric("Opacity (%)", "opacity", 0, 100)}
            <div className="section-label">Position presets</div>
            <div className="property-tools">
              <button onClick={() => patch({ x: -25 })}>Left quarter</button>
              <button onClick={() => patch({ x: 0, y: 0 })}>Center</button>
              <button onClick={() => patch({ x: 25 })}>Right quarter</button>
              <button onClick={() => patch({ y: -25 })}>Upper quarter</button>
              <button onClick={() => patch({ y: 25 })}>Lower quarter</button>
            </div>
          </>
        )}
        {tab === "Color" && (
          <>
            <label className="field">
              <span>Look</span>
              <Select
                value={clip.look}
                onChange={(value) => patch({ look: value })}
              >
                {looks.filter((look) => look.id === "none" || look.id === clip.look || filterReady(look.id)).map((look) => (
                  <option value={look.id} key={look.id}>
                    {look.name}
                  </option>
                ))}
              </Select>
            </label>
            <div className="section-label">Color adjustment</div>
            {numeric("Exposure", "exposure", -100, 100)}
            {numeric("Contrast", "contrast", -100, 100)}
            {numeric("Saturation", "saturation", -100, 100)}
            {numeric("Temperature", "temperature", -100, 100)}
            <button
              className="wide"
              onClick={() =>
                patch({
                  exposure: 0,
                  contrast: 0,
                  saturation: 0,
                  temperature: 0,
                })
              }
            >
              Reset adjustments
            </button>
            <div className="section-label">Applied effects</div>
            {clip.effects.length === 0 && (
              <p className="quiet">Apply an effect from the library.</p>
            )}
            {clip.effects.map((id, i) => (
              <div key={`${id}-${i}`}>
              <div className="effect-row">
                {effects.find((x) => x.id === id)?.name ?? id}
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
              <FrameControls id={id} clip={clip} assets={project.assets} trackPoint={onTrackEffect} change={(value)=>
                patch({frameInputs:{ ...clip.frameInputs,[id]:value }})} />
              </div>
            ))}
            {numeric("Fade in (s)", "fadeIn", 0, clip.length, 0.1)}
            {numeric("Fade out (s)", "fadeOut", 0, clip.length, 0.1)}
          </>
        )}
        {tab === "Motion" && (
          <>
            {isText && clip.textVisual?.animation && <>
              {clip.textVisual.animation.id === "x115" && <>
                <p className="quiet">Place the title over a distinct point on the first video frame.</p>
                <button className="wide" type="button" onClick={onTrackPoint}>Track point from title position</button>
              </>}
              <TitleMotionControls animation={clip.textVisual.animation}
                onChange={(animation) => patch({ textVisual: { ...clip.textVisual, animation } })} />
            </>}
            {clip.assetId && track?.kind === "video" &&
              (clip.visualFadeIn || clip.visualFadeOut || clip.zoomIn || clip.zoomOut) ? (
                <>
                  <div className="section-label">Clip animation</div>
                  {clip.visualFadeIn ? numeric("Fade in duration (s)", "visualFadeIn", 0, clip.length, 0.01) : null}
                  {clip.visualFadeOut ? numeric("Fade out duration (s)", "visualFadeOut", 0, clip.length, 0.01) : null}
                  {clip.zoomIn ? numeric("Zoom reveal duration (s)", "zoomIn", 0, clip.length, 0.01) : null}
                  {clip.zoomOut ? numeric("Zoom exit duration (s)", "zoomOut", 0, clip.length, 0.01) : null}
                  <button className="wide" onClick={() => patch({
                    visualFadeIn: undefined, visualFadeOut: undefined, zoomIn: undefined, zoomOut: undefined,
                  })}>Remove clip animation</button>
                </>
              ) : null}
            {!!clip.motions?.length && <ClipMotionControls motions={clip.motions} length={clip.length} assets={project.assets}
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
              change={(motions)=>patch({motions})} />}
            <div className="section-label">Transform keyframes</div>
            <label className="field">
              <span>Interpolation</span>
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
              className="wide"
              disabled={relative < 0 || relative >= clip.length}
              onClick={() => toggleKey()}
            >
              <SquarePlus size={15} />
              {clip.keys.some((k) => Math.abs(k.at - relative) < 0.0001)
                ? "Remove key at playhead"
                : "Add key at playhead"}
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
            <div className="section-label">Playback speed</div>
            {numeric("Speed (×)", "rate", 0.25, 4, 0.05)}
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
            <p className="quiet">Clip duration follows playback speed.</p>
          </>
        )}
        {tab === "Audio" && (
          <>
            <div className="section-label">Volume and fades</div>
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
            {numeric("Volume (%)", "volume", 0, 100)}
            {numeric("Fade in (s)", "fadeIn", 0, clip.length, 0.1)}
            {numeric("Fade out (s)", "fadeOut", 0, clip.length, 0.1)}
          </>
        )}
      </fieldset>
    </>
  );
}

function App() {
  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    current: emptyProject(),
    future: [],
  }));
  const rootProject = history.current;
  const [home, setHome] = useState(true);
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
  }>();
  const [textDraft, setTextDraft] = useState<{ id: string; value: string }>();
  const [maskPath, setMaskPath] = useState<MaskPoint[]>();
  const [maskVertices, setMaskVertices] = useState<MaskPoint[]>();
  const [chosenEffect, setChosenEffect] = useState<string>();
  const [editTrackId, setEditTrackId] = useState<string | null>(null);
  const [transitionSelected, setTransitionSelected] = useState<string | null>(
    null,
  );
  const [mediaSelected, setMediaSelected] = useState<string | null>(null);
  const [source, setSource] = useState<{ asset: string; jump?: { time: number }; clip?: string }>();
  const sourceEdit = useRef<SourceEdit>(null);
  const voiceStart = useRef(0);
  const [mediaFilter, setMediaFilter] = useState("all");
  const [libraryFilter, setLibraryFilter] = useState(defaultLibraryFilter);
  const [mediaList, setMediaList] = useState(false);
  const [missingMedia, setMissingMedia] = useState<ReadonlySet<string>>(() => new Set());
  const captionInput = useRef<HTMLInputElement>(null);
  const attributesClipboard = useRef<{ clip: Clip; kind: Track["kind"] } | undefined>(undefined);
  const [attributes, setAttributes] = useState(() => new Set(Object.keys(attributeGroups) as AttributeGroup[]));
  const [panel, setPanel] = useState<Panel>("Video");
  const [tab, setTab] = useState<Tab>("Media");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("added");
  const [sampleLook, setSampleLook] = useState<string>();
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [saved, setSaved] = useState<Project>();
  const [time, setTime] = useState(0);
  const position = useRef(0);
  const transitionPreviewEnd = useRef<number | null>(null);
  const [playing, setPlayback] = useState(false);
  const [shuttleRate, setShuttleRate] = useState(1);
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
  const [jobs, setJobs] = useState<Job[]>([]);
  const [plugins, setPlugins] = useState(loadPlugins);
  const [pluginPanel, setPluginPanel] = useState<OpenPluginPanel>();
  const pluginJobs = useRef(new Map<string, PluginJob>());
  const [speech, setSpeech] = useState<SpeechDraft>();
  const speechJobs = useRef(new Set<string>());

  const [colorPickClip, setColorPickClip] = useState<string | null>(null);
  const [reframePick, setReframePick] = useState<{ clip: string; ratio: "portrait" | "square" }>();
  const latestProject = useRef(rootProject);
  latestProject.current = rootProject;
  const [cutoutForClip, setCutoutForClip] = useState<Record<string, string>>({});
  const cutoutRequests = useRef(new Map<string, { clip: string; asset: string; address: TimelineAddress; epoch: number }>());
  const projectEpoch = useRef(0);
  const presets = usePresetDownloads();
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [recover, setRecover] = useState<HistoryState | null>(null);
  const [exportQuality, setExportQuality] = useState("balanced");
  const [exportScale, setExportScale] = useState(1);
  const [exportMode, setExportMode] = useState("single");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("h264");
  const [exportFps, setExportFps] = useState("");
  const [exportSize, setExportSize] = useState<ExportResolution>("project");
  const [exportWidth, setExportWidth] = useState("");
  const [exportHeight, setExportHeight] = useState("");
  const [exportBitrate, setExportBitrate] = useState("");
  const exportKind = exportFormats[exportFormat].kind;
  const advancedBitrate = exportBitrate && exportKind === "video" ? Number(exportBitrate) : undefined;
  const invalidBitrate = advancedBitrate !== undefined &&
    (!Number.isInteger(advancedBitrate) || advancedBitrate < 100 || advancedBitrate > 100000);
  const customSize = exportMode === "single" && exportKind !== "audio" && exportSize === "custom";
  const validSize = (dimension: number) => dimension >= 240 && dimension <= 3840 && dimension % 2 === 0;
  const invalidExportSize = customSize && (!validSize(Number(exportWidth)) || !validSize(Number(exportHeight)));
  const [variants, setVariants] = useState<ExportVariant[]>(["landscape", "portrait", "square"]);
  const batchProjects = useRef(new Map<string, Project>());
  const [timelineHeight, setTimelineHeight] = useState(41);
  const [fileMenu, setFileMenu] = useState(false);
  const [trackMenu, setTrackMenu] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const duration = useMemo(() => durationOf(project), [project]);
  const range = useMemo(() => editRange(project), [project]);
  const meterLayers = useMemo(() => renderClips(project), [project]);
  const sourceAsset = project.assets.find(({ id }) => id === source?.asset);
  const timelineCaptions = useMemo(() => captionClips(project), [project]);
  const exportSelection = exportScope === "selected" ? selectedExport(project, selectedIds) : undefined;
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
    void withBusy("Importing dropped media", async () =>
      addAssets(await io.importPaths(paths)),
    );
  };
  const activeWorkspace = useRef({ home, returnHome: () => {} });
  activeWorkspace.current = { home, returnHome };
  const activeJob = jobs.some((job) => job.state === "running");
  const pluginAsset = project.assets.find((asset) => asset.id === clip?.assetId);
  const canTranscribe = !!(io.desktop && pluginAsset?.audio && clip && !isLocked &&
    clip.length * clip.rate >= 0.05 && clip.length * clip.rate <= 1800);
  const renderPlugin = (slot: "library" | "inspector" | "toolbar") =>
    pluginPanel?.panel.slot === slot ? <PluginPanel key={`${pluginPanel.plugin.id}/${pluginPanel.panel.id}`}
      opened={pluginPanel} close={() => setPluginPanel(undefined)}
      canTranscribe={canTranscribe} busy={activeJob}
      run={(action, input) => runPlugin(pluginPanel, action, input)}
    /> : null;

  const commitRoot = useCallback((update: (current: Project) => Project) => {
    setHistory((old) => recordEdit(old, update));
  }, []);
  const commit = useCallback(
    (update: (current: Project) => Project) => {
      commitRoot((root) => changeTimeline(root, activeAddress, update));
    },
    [activeAddress, commitRoot],
  );
  const undo = () => setHistory(undoEdit);
  const redo = () => setHistory(redoEdit);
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
    setSource(undefined);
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
    if (project.clips.some((clip) => clip.id === id && clip.compound)) {
      switchTimeline({ ...activeAddress, path: [...activeAddress.path, id] });
    }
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
    setScrubbing(true);
    window.clearTimeout(scrubTimer.current);
    scrubTimer.current = window.setTimeout(() => setScrubbing(false), 110);
  }
  function setClipSelection(id: string | null, extend = false) {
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
              }
            : clip,
        ),
      };
    });
  }

  function showContext(id: string, x: number, y: number) {
    if (!selectedIds.has(id)) setClipSelection(id);
    setContext({ x, y, id });
  }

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
    function tick(now: number) {
      const previewEnd = transitionPreviewEnd.current;
      if (previewEnd !== null && previewEnd !== lastPreviewEnd) {
        clock = now;
        origin = position.current;
      }
      lastPreviewEnd = previewEnd;
      let next = origin + ((now - clock) / 1000) * shuttleRate;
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
    return () => cancelAnimationFrame(frame);
  }, [playing, shuttleRate, duration, setPosition, setPlaying, loopStart, loopEnd]);

  useEffect(() => {
    if (!Number.isFinite(time) || time < 0 || time > duration) setPosition(Number.isFinite(time) ? time : 0);
  }, [duration, setPosition, time]);

  useEffect(() => {
    if (!io.desktop) return;
    let stopped = false;
    const cleanup = io.watchJobs((job) => {
      if (job.state !== "running") batchProjects.current.delete(job.id);
      if (job.state === "canceled" || job.state === "failed") {
        cutoutRequests.current.delete(job.id);
        pluginJobs.current.delete(job.id);
        if (speechJobs.current.delete(job.id)) setSpeech((draft) => draft?.id === job.id
          ? { ...draft, running: undefined, error: job.state === "failed" ? job.detail : "Analysis canceled." } : draft);
      }
      setJobs((items) => {
        const previous = items.find((item) => item.id === job.id);
        const startedAt = previous?.startedAt ?? Date.now();
        const eta = job.state === "running" && job.progress > 0.01
          ? Math.ceil((Date.now() - startedAt) * (1 - job.progress) / (1000 * job.progress)) : undefined;
        return [{ ...job, startedAt, eta }, ...items.filter((item) => item.id !== job.id)].slice(0, 15);
      });
    });
    const frames = io.watchBatchFrames(({ batch, frames, width, height }) => {
      const snapshot = batchProjects.current.get(batch);
      if (!snapshot) return;
      void prepareFrames({ ...snapshot, width, height }, frames, batch);
    });
    const pauses = io.watchPauses(({ id, pauses }) => {
      speechJobs.current.delete(id);
      setSpeech((draft) => draft?.id === id ? { ...draft, pauses, running: undefined } : draft);
    });
    const captions = io.watchCaptions(({ id, captions }) => {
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
        return {
          ...p,
          assets: [...p.assets, asset],
          clips: requested && !locked
            ? p.clips.map((item) => item === requested ? { ...item, assetId: asset.id } : item)
            : p.clips,
        };
      }));
      setNotice(`Background removed from ${asset.name.replace(/ · Cutout$/, "")}.`);
    });
    const drops = io.watchFileDrops((paths) => {
      if (!paths.length) return;
      latestDrop.current(paths);
    });
    const importErrors = io.watchImportErrors((errors) => {
      if (errors.length) setNotice(errors[0]);
    });
    const close = io.watchCloseRequest((event) => {
      if (activeWorkspace.current.home) return;
      event.preventDefault();
      activeWorkspace.current.returnHome();
    });
    for (const task of [cleanup, frames, pauses, captions, cutouts, drops, importErrors, close])
      void task.catch((error) => setNotice(errorMessage(error)));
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
      for (const task of [cleanup, frames, pauses, captions, cutouts, drops, importErrors, close])
        void task.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!io.desktop || (!history.past.length && !history.future.length &&
        !rootProject.assets.length && !rootProject.clips.length && !rootProject.sequences?.length)) return;
    const timer = window.setTimeout(() => {
      void queueBackup(history).catch((error) =>
        setNotice(
          `Recovery draft could not be saved. ${errorMessage(error)}`,
        ),
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [history]);

  useEffect(() => {
    function failed(event: PromiseRejectionEvent) {
      setNotice(
        `Cutlane could not complete the operation. ${errorMessage(event.reason)}`,
      );
    }
    window.addEventListener("unhandledrejection", failed);
    return () => window.removeEventListener("unhandledrejection", failed);
  }, []);

  function queueBackup(value: HistoryState) {
    const result = backupQueue.current
      .catch(() => {})
      .then(() => io.backupProject(value.current, saveHistory(value)));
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
  function newProject() {
    setFileMenu(false);
    setDialog("new-project");
  }

  function confirmNew(next: Project) {
    if (!dirty) {
      load(next, null, false);
      return;
    }
    if (!io.desktop) {
      const snapshot = history;
      load(next, null, false);
      setRecover(snapshot);
      return;
    }
    void withBusy("Saving recovery draft", async () => {
      await queueBackup(history);
      const snapshot = history;
      load(next, null, false);
      setRecover(snapshot);
    });
  }
  function launchTool(tool: HomeTool) {
    setHome(false);
    setMode(tool === "Photo" || tool === "Color" ? tool : "Edit");

    setPanel(tool === "Color" ? "Color" : tool === "Cutout" ? "Cutout" : "Video");
    setTab(tool === "Motion" ? "Animations" : "Media");
    setQuery("");
  }
  function returnHome() {
    transitionPreviewEnd.current = null;
    setHome(true);
    setPlaying(false);
    setDialog(null);
    setFileMenu(false);
    setTrackMenu(false);
    setContext(undefined);
    if (mode === "Photo") setMode("Edit");
    if (dirty && mode !== "Photo") {
      setRecover(history);
      if (io.desktop)
        void queueBackup(history).catch((error) => setNotice(errorMessage(error)));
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

  function load(p: Project, path: string | null, didSave: boolean, edits?: SavedHistory | null) {
    projectEpoch.current++;
    setCutoutForClip({});
    setSpeech(undefined);
    setHistory(restoreHistory(p, edits));
    setHome(false);
    setMode("Edit");

    setDialog(null);
    if (path && didSave) remember(path, p);
    setAddress(mainTimeline);
    setWorkspaceTabs([mainTimeline, ...(p.sequences ?? []).map(({ id }) => ({ sequence: id, path: [] }))]);
    attributesClipboard.current = undefined;
    setProjectPath(path);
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
    setSource(undefined);
    setMediaFilter("all");
    setLibraryFilter(defaultLibraryFilter);
    setRecover(null);
    setFileMenu(false);
    setNotice("");
  }
  function loadRecovery() {
    if (!recover) return;
    load(recover.current, null, false);
    setHistory(recover);
  }
  function open(path?: string) {
    if (!io.desktop) {
      setNotice(
        "Open this editor in the Cutlane desktop app to load a project.",
      );
      return;
    }
    void withBusy("Opening project", async () => {
      if (dirty) await queueBackup(history);
      const result = await io.openProject(path);
      if (result) load(result.project, result.path, true, result.history);
    });
  }
  function save(as = false, copy = false) {
    if (!io.desktop) {
      setNotice("Use the Cutlane desktop app to save local projects.");
      return;
    }
    void withBusy("Saving project", async () => {
      const result = await io.saveProject(
        rootProject,
        as || copy ? null : projectPath,
        saveHistory(history),
      );
      if (result && copy) setNotice("Project copy saved.");
      else if (result) {
        setProjectPath(result);
        setSaved(rootProject);
        remember(result, rootProject);
      }
    });
  }
  function addAssets(assets: Asset[]) {
    if (!assets.length) return;
    const addedAt = Date.now();
    const binId = libraryFilter.bin && libraryFilter.bin !== "unfiled" &&
      rootProject.bins?.some((bin) => bin.id === libraryFilter.bin) ? libraryFilter.bin : undefined;
    const imported = assets.map((asset) => ({
      ...asset, organization: { addedAt, binId, ...asset.organization },
    }));
    commitRoot((p) => ({ ...p, assets: [...p.assets, ...imported] }));
    setMediaSelected(imported[0].id);
    setTab("Media");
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

  function importMedia() {
    if (!io.desktop) {
      fileInput.current?.click();
      return;
    }
    void withBusy("Importing media", async () =>
      addAssets(await io.localMedia()),
    );
  }
  function importFolder() {
    void withBusy("Importing media folder", async () => addAssets(await io.localMediaFolder()));
  }

  function collectProject() {
    void withBusy("Collecting project and media", async () => {
      const output = await io.collectProject(rootProject, saveHistory(history));
      if (output) setNotice(`Project copy saved to ${output}`);
    });
  }

  async function browserImport(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    const results = await Promise.all(
      files.map(
        (file) =>
          new Promise<Asset | undefined>((resolve) => {
            const path = URL.createObjectURL(file);
            const kind = file.type.startsWith("image")
              ? "image"
              : file.type.startsWith("audio")
                ? "audio"
                : "video";
            const transfer = {
              id: uid(),
              name: file.name,
              bytes: file.size,
              path,
              kind,
              audio: kind !== "image",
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
                  width:
                    player instanceof HTMLVideoElement
                      ? player.videoWidth
                      : 0,
                  height:
                    player instanceof HTMLVideoElement
                      ? player.videoHeight
                      : 0,
                });
              player.onerror = () => {
                URL.revokeObjectURL(path);
                resolve(undefined);
              };
              player.src = path;
            }
          }),
      ),
    );
    addAssets(results.filter((asset) => asset !== undefined));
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
  ) {
    const asset = project.assets.find((item) => item.id === id);
    if (!asset) return;
    const kind = asset.kind === "audio" ? "audio" : "video";
    let lane =
      track ??
      project.tracks.find((item) => item.kind === kind && !item.locked);
    const canvas = project.matchFirstClip && asset.kind !== "audio" ? matchCanvas(asset, project.fps) : undefined;
    const fps = canvas?.fps ?? project.fps;
    const sourceStart = sourceRange ? clamp(sourceRange.start, 0, asset.duration) : 0;
    const length = sourceRange ? Math.min(sourceRange.end, asset.duration) - sourceStart : asset.duration || 4;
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
    const item = { ...newClip(lane, at, asset), source: sourceStart, length };
    commit((p) => ({ ...p, ...canvas, tracks, clips: [...p.clips, item] }));
    setClipSelection(item.id);
    setPlaying(false);
    position.current = at;
    setTime(at);
    setPanel(kind === "audio" ? "Audio" : panel === "Cutout" ? "Cutout" : "Video");
  }

  function showSource(asset: Asset, from?: Clip) {
    setMediaSelected(asset.id);
    const offset = from ? clamp(position.current - from.start, 0, Math.max(0, from.length - 1 / project.fps)) : 0;
    setSource({ asset: asset.id, clip: from?.id, jump: from ? { time: from.source + offset * from.rate } : undefined });
  }

  function placeSource(asset: Asset, track: Track, mode: "insert" | "overwrite", sourceRange?: EditRange) {
    if (track.locked) return;
    const canvas = project.matchFirstClip && asset.kind !== "audio" ? matchCanvas(asset, project.fps) : undefined;
    const fps = canvas?.fps ?? project.fps;
    const source = sourceRange?.start ?? 0;
    const at = roundTime(position.current, fps);
    const length = (sourceRange?.end ?? asset.duration) - source;
    if (length < 1 / fps - 0.00001) {
      setNotice("Select at least one timeline frame in the source.");
      return;
    }
    const incoming = { ...newClip(track, at, asset), source, length };
    commit((p) => placeSourceOnTrack({ ...p, ...canvas }, incoming, mode === "overwrite"));
    seek(at);
    setClipSelection(incoming.id);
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
    const scroller = document.querySelector(".timeline-scroll");
    if (!scroller) return;
    const x = Math.max(0, at * pps);
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + scroller.clientWidth - 160)
      scroller.scrollLeft = Math.max(0, x - (scroller.clientWidth - 132) / 2);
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

  async function importCaptionFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const epoch = projectEpoch.current;
    const anchor = roundTime(position.current, project.fps);
    try {
      if (file.size > subtitleImportLimit) throw new Error("Caption file exceeds 256 KB.");
      const captions = parseSubtitles(await file.text());
      if (projectEpoch.current !== epoch) return;
      const next = addCaptionClips(project, captions, anchor);
      const imported = next.clips.slice(project.clips.length);
      if (!imported.length) throw new Error("No captions span a full frame at this frame rate.");
      const tracks = next.tracks.slice(0, next.tracks.length - project.tracks.length);
      commit((p) => ({ ...p, tracks: [...tracks, ...p.tracks], clips: [...p.clips, ...imported] }));
      setNotice(`Imported ${imported.length} captions.`);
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

  function selectMatching(matches: (item: Clip) => boolean) {
    const ids = project.clips.filter(matches).map(({ id }) => id);
    setClipSelection(ids.at(-1) ?? null);
    setSelection(ids);
    if (!ids.length) setNotice("No matching clips in this timeline.");
  }

  function searchEntries(commands: boolean): SearchEntry[] {
    const entries: SearchEntry[] = [];
    const add = (id: string, label: string, category: string, run: () => void, detail?: string, keywords?: string) => {
      entries.push({ id, label, category, detail, keywords, run: () => { setDialog(null); run(); } });
    };
    const action = (id: string, label: string, run: () => void, shortcut?: keyof KeyMap, keywords?: string) =>
      add(id, label, "Command", run, shortcut && shortcuts[shortcut], keywords);
    const effectName = (id: string) => effectStyle(id)?.name
      ?? effects.find((item) => item.id === id)?.name ?? looks.find((item) => item.id === id)?.name ?? id;
    if (commands) {
      action("new", "New project", newProject);
      action("open", "Open project", open, "open");
      action("save", "Save project", () => save(), "save");
      action("save-as", "Save project as", () => save(true), "saveAs");
      if (io.desktop) {
        action("save-copy", "Save a project copy", () => save(true, true));
        action("collect", "Collect project with media", collectProject);
        action("folder", "Import media folder", importFolder);
        if (missingMedia.size) action("relink-folder", "Relink missing media from folder", relinkMediaFolder);
      }
      action("import", "Import media", importMedia);
      action("index", "Open timeline index", () => setDialog("timeline-index"), "timelineIndex");
      action("captions", "Import or export caption files", () => { setNotice(""); setDialog("captions"); }, undefined, "srt webvtt subtitles");
      action("timecode", "Go to timecode", () => setDialog("timecode"), "goToTimecode");
      action("fit", "Fit timeline", fitTimeline, "fit");
      action("tidy", "Remove empty tracks and close timeline gaps", () => commit(tidyTimeline), undefined, "tidy timeline");
      action("select-forward", "Select clips forward from playhead", () => selectMatching((item) => item.start >= position.current - 0.00001), "selectForward");
      action("source-insert", "Insert source range at playhead", () => editSource("insert"), "sourceInsert");
      action("source-overwrite", "Overwrite with source range at playhead", () => editSource("overwrite"), "sourceOverwrite");
      action("split", "Split selection at playhead", () => split(), "split");
      action("split-all", "Split all unlocked tracks", () => split(true), "splitAll");
      action("quick-dissolve", "Apply cross dissolve at cut", quickDissolve, "quickDissolve");
      if (selectedIds.size > 1) action("dissolve-selected", "Cross dissolve all selected cuts", dissolveSelected);
      action("flag", "Add timeline marker", addMarker, "marker");
      action("sequence", "Add timeline", addTimeline);
      action("titles", "Select all text clips", () => selectMatching((item) => item.text !== undefined));
      action("short", "Select clips shorter than one second", () => selectMatching((item) => item.length < 1));
      if (clip) action("copy-attributes", "Copy clip attributes", () => copyAttributes(clip));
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
      if (canReframe) {
        action("reframe-portrait", "Track subject and reframe to 9:16", () => beginReframe("portrait"));
        action("reframe-square", "Track subject and reframe to 1:1", () => beginReframe("square"));
      }
      if (canTranscribe) action("speech", "Speech editing", openSpeech, undefined, "silence pauses transcript filler words");
      if (io.desktop && clip && !isLocked && pluginAsset?.kind === "video")
        action("freeze-frame", "Insert freeze frame", () => void freezeFrame(clip), undefined, "hold still frame");
      if (io.desktop) action("voice-over", "Record voice-over", openVoiceOver, undefined, "microphone narration");
      if (io.desktop && projectPath) action("versions", "Project versions", () => setDialog("versions"));
      if (rootProject.automationEdits?.length) action("edit-log", "Open edit log", () => setDialog("edit-log"));
      if (history.past.length) action("undo", "Undo", undo, "undo");
      if (history.future.length) action("redo", "Redo", redo, "redo");
      if (range) {
        action("lift", "Lift marked range", () => applyMarkedEdit(false), undefined, "delete leave gap");
        action("extract", "Extract marked range", () => applyMarkedEdit(true), undefined, "ripple delete");
      }
      if (project.markers?.length) action("chapters", "Copy chapters from markers", copyChapters, undefined, "youtube timestamp");
      if (duration) action("export", "Export", () => setDialog("export"));
      action("settings", "Project settings", () => setDialog("settings"), undefined, "canvas resolution frame rate");
      action("preferences", "Editor preferences", () => setDialog("preferences"));
      action("shortcuts", "Keyboard shortcuts", () => setDialog("shortcuts"));
    }

    const captionIds = new Set(timelineCaptions.map(({ id }) => id));
    const tracks = new Map(project.tracks.map(({ id, name }) => [id, name]));
    for (const item of [...project.clips].sort((a, b) => a.start - b.start)) {
      const category = captionIds.has(item.id) ? "Caption" : item.text !== undefined ? "Title" : "Clip";
      const at = timecode(item.start, project.fps);
      const jump = () => { setClipSelection(item.id); jumpToTimeline(item.start); };
      add(item.id, item.label, category, jump, at, `${item.text ?? ""} ${tracks.get(item.trackId) ?? ""}`);
      for (const effect of new Set([...(item.look === "none" ? [] : [item.look]), ...item.effects]))
        add(`${item.id}/${effect}`, effectName(effect), "Applied effect", jump, at, item.label);
      if (item.transition)
        add(`${item.id}/cut`, transitionNames[item.transition.kind] ?? item.transition.kind, "Applied transition", jump, at, item.label);
    }
    for (const marker of [...(project.markers ?? [])].sort((a, b) => a.at - b.at))
      add(marker.id, marker.name, "Marker", () => jumpToTimeline(marker.at), timecode(marker.at, project.fps));

    if (commands) for (const entry of presets.catalog?.entries ?? []) {
      if (!entry.package) continue;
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
    if (item.kind === "transition") {
      if (!target.clip) return;
      transition(item.id, item.cut ? "transition" : "animation", target.clip);
      return;
    }
    if (item.kind === "effect" && item.look) {
      if (target.clip) addEffect(item.id, true, target.clip);
      return;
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
      (target.x - timeline.getBoundingClientRect().left + timeline.scrollLeft - 132) / pps,
    );
    const at = roundTime(rawTime, project.fps);
    const lane = project.tracks.find((track) => track.id === target.track);
    if (item.kind === "text") addText(item.id, at, lane, target.before);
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
  ) {
    let lane =
      target ??
      project.tracks.find((track) => track.kind === kind && !track.locked);
    let tracks = project.tracks;
    const length = properties.length ?? 4;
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
    commit((p) => ({ ...p, tracks, clips: [...p.clips, item] }));
    setClipSelection(item.id);
    setPlaying(false);
    position.current = at;
    setTime(at);
    setPanel(kind === "text" ? "Video" : "Color");
    return item;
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
      patchClip(active.id, { textVisual: {
        ...active.textVisual,
        reveal: undefined, mask: undefined, axis: undefined, blurIn: undefined,
        font: recipe.visual?.font ?? active.textVisual?.font,
        animation: titleMotion,
      } }, false);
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
    placeOverlay("text", at, {
      label: entry.name, text: recipe.sample, color: recipe.color, fontSize: recipe.size,
      x, y, length: recipe.duration, textBox: recipe.box, textOutline: recipe.outline, textVisual: recipe.visual,
      interpolation: motion === "crawl" || motion === "roll" ? "linear" : "smooth",
      ...entrance,
    }, target, before);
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
    if (selected) patchClip(selected, delta);
  }

  async function followTitlePoint() {
    if (!clip || clip.textVisual?.animation?.id !== "x115" || busy || isLocked) return;
    const title = clip;
    const asset = (item: Clip) => project.assets.find((entry) => entry.id === item.assetId);
    const plate = project.tracks.filter((track) => track.kind === "video" && !track.hidden)
      .map((track) => project.clips.find((item) => item.trackId === track.id &&
        item.start <= title.start && endOf(item) > title.start && asset(item)?.kind === "video"))
      .find((item) => item !== undefined);
    const url = plate && io.mediaUrl(asset(plate)?.path);
    if (!plate || !url) {
      setNotice("Place the title over a video clip before tracking.");
      return;
    }
    const epoch = projectEpoch.current;
    setPlaying(false);
    seek(title.start);
    await withBusy("Tracking the point in your video", async () => {
      const result = await trackPoint(url, title, plate, project.width, project.height, project.fps);
      if (projectEpoch.current !== epoch) return;
      const keys = new Map<number, Key>(title.keys.map((key) => [key.at, { at:key.at, rotation:key.rotation, opacity:key.opacity }]));
      for (const key of result.keys) keys.set(key.at,{ ...keys.get(key.at), ...key });
      patchClip(title.id,{ keys:[...keys.values()].sort((a,b)=>a.at-b.at), interpolation:"linear" },false);
      if (!result.covered) setNotice("The title holds its position after the last tracked frame.");
    });
  }

  async function followEffectPoint(id: string) {
    if (!clip || isLocked || busy || !clip.effects.includes(id) || (frameType(id) !== "reticle" && !effectStyle(id)?.track)) return;
    const owner = clip;
    const footage = project.assets.find(({id})=>id===owner.assetId);
    const url = footage?.kind === "video" && io.mediaUrl(footage.path);
    if (!url) { setNotice("Choose a video clip to track a reticle."); return; }
    const settings = owner.frameInputs?.[id];
    const plate = { ...owner, x:0,y:0,scale:100,rotation:0,keys:[], flipX:false,flipY:false,zoomIn:undefined,zoomOut:undefined };
    const target = { ...plate,x:(settings?.x ?? Number(settings?.options?.x ?? 50)/100)*100-50,
      y:(settings?.y ?? Number(settings?.options?.y ?? 50)/100)*100-50 };
    const epoch = projectEpoch.current;
    setPlaying(false);
    seek(owner.start);
    await withBusy("Tracking reticle", async ()=>{
      const result=await trackPoint(url,target,plate,project.width,project.height,project.fps);
      if (projectEpoch.current !== epoch) return;
      patchClip(owner.id,{frameInputs:{ ...owner.frameInputs,[id]:{ ...settings,track:result.keys } }},false);
      if (!result.covered) setNotice("The reticle holds its position after the last tracked frame.");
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
        delta.length = Math.max(
          1 / project.fps,
          Math.min(
            (clip.length * clip.rate) / delta.rate,
            (a.duration - clip.source) / delta.rate,
          ),
        );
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
            : ripple &&
                c.trackId === before.trackId &&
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

  function openVoiceOver() {
    if (!io.desktop) { setNotice("Open the Cutlane desktop app to record a voice-over."); return; }
    voiceStart.current = roundTime(position.current, project.fps);
    seek(voiceStart.current);
    setDialog("voice-over");
  }

  async function saveVoiceOver(audio: Blob, target: string) {
    const at = voiceStart.current;
    const epoch = projectEpoch.current;
    const asset = await io.saveVoiceTake(await audio.arrayBuffer());
    if (projectEpoch.current !== epoch) return;
    const existing = project.tracks.find(({ id, locked }) => id === target && !locked);
    const free = existing && !project.clips.some((item) => item.trackId === existing.id && item.start < at + asset.duration && endOf(item) > at);
    const { layer, tracks } = free ? { layer: existing, tracks: project.tracks } : newLayer(project, "audio", "bottom");
    const take = { ...newClip(layer, at, asset), length: Math.max(1 / project.fps, asset.duration) };
    commit((p) => ({ ...p, assets: [...p.assets, asset], tracks, clips: [...p.clips, take] }));
    setClipSelection(take.id);
    setDialog(null);
  }

  function detachAudio(item: Clip) {
    const asset = project.assets.find(({ id }) => id === item.assetId);
    const track = project.tracks.find(({ id }) => id === item.trackId);
    if (!asset?.audio || track?.kind !== "video" || track.locked || item.volume <= 0) return;
    const { tracks, layer } = newLayer(project, "audio", "bottom");
    const audio = { ...newClip(layer, item.start, asset), label: `${item.label} · Audio`,
      source: item.source, length: item.length, rate: item.rate, volume: item.volume,
      fadeIn: item.fadeIn, fadeOut: item.fadeOut };
    commit((p) => ({ ...p, tracks,
      clips: [...p.clips.map((clip) => clip.id === item.id ? { ...clip, volume: 0 } : clip), audio] }));
    setClipSelection(audio.id);
    setPanel("Audio");
  }

  function split(all = false) {
    const result = splitAt(project, roundTime(position.current, project.fps), all ? undefined : selectedIds);
    if (!result.right.length) return;
    commit(() => result.project);
    setSelection(result.right);
    setTransitionSelected(null);
  }
  function remove(id?: string) {
    if (!id && selectedIds.size > 1) {
      commit((p) => ({
        ...p,
        clips: p.clips.filter(
          (clip) =>
            !selectedIds.has(clip.id) ||
            p.tracks.some(
              (track) => track.id === clip.trackId && track.locked,
            ),
        ),
      }));
      setClipSelection(null);
      return;
    }
    const clip = project.clips.find((item) => item.id === (id ?? selected));
    if (
      !clip ||
      project.tracks.some(
        (track) => track.id === clip.trackId && track.locked,
      )
    )
      return;
    commit((p) => ({
      ...p,
      clips: p.clips
        .filter((c) => c.id !== clip.id)
        .map((c) =>
          ripple && c.trackId === clip.trackId && c.start >= endOf(clip)
            ? { ...c, start: c.start - clip.length }
            : c,
        ),
    }));
    setClipSelection(null);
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
    setSampleLook(undefined);
    const kind = look ? "filter" : "effect";
    const recipe = presets.recipe(kind, presetId);
    const id = presetId === "none" && look ? "none" : recipe?.operation;
    if (!id) return;
    if (!look) setChosenEffect(presetId);
    const raster = frameType(id);
    const ids = target ? new Set([target]) : selectedIds;
    if (id === "e252") {
      const text = project.clips.find((clip)=>ids.has(clip.id) &&
        project.tracks.some((track)=>track.id===clip.trackId && track.kind==="text" && !track.locked));
      const animation = { id:"x116", options:{ depth:43 } };
      if (text) {
        patchClip(text.id,{textVisual:{...text.textVisual,animation}},false);
        setClipSelection(text.id);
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
            ? { ...c, look: id }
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
    selectedItems.length >= 2 &&
    selectedItems.every((item) => {
      const lane = project.tracks.find((track) => track.id === item.trackId);
      return (
        lane &&
        !lane.locked &&
        (lane.kind === "video" || lane.kind === "audio")
      );
    });

  function makeCompound() {
    if (!canCompound) return;
    const included = new Set(selectedItems.map((item) => item.trackId));
    const layers = project.tracks.filter((lane) => included.has(lane.id));
    const visual = layers.find((lane) => lane.kind === "video");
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

  function quickDissolve() {
    const pairs = cutPairs(project);
    const byId = new Map(project.clips.map((item) => [item.id, item]));
    const at = position.current;
    const cut = [...pairs].find(([, from]) => Math.abs(endOf(byId.get(from)!) - at) <= 1 / project.fps);
    const id = transitionSelected ?? (selected && pairs.has(selected) ? selected : cut?.[0]);
    if (!id) { setNotice("Select a cut or move the playhead to it."); return; }
    applyTransition(id, "dissolve");
  }

  function dissolveSelected() {
    const result = dissolveCuts(project, selectedIds);
    if (!result.count) {
      setNotice("Select adjacent clips on unlocked video tracks with enough room for a cross dissolve.");
      return;
    }
    commit(() => result.project);
    setNotice(`Cross dissolve applied to ${result.count} ${result.count === 1 ? "cut" : "cuts"}.`);
  }

  function applyTransition(
    id: string,
    kind: CutTransition["kind"] | "remove",
    duration?: number,
  ) {
    const incoming = project.clips.find((item) => item.id === id);
    const outgoingId = cutPairs(project).get(id);
    const outgoing = project.clips.find((item) => item.id === outgoingId);
    if (!incoming || !outgoing) {
      setNotice(
        "Drop the transition on the cut between two adjacent visual clips.",
      );
      return;
    }
    const previous = transitionAt(incoming, outgoing);
    const edit = kind === "remove" ? undefined : cutEdit(kind);
    const mediaIn = project.assets.find((asset) => asset.id === incoming.assetId);
    const mediaOut = project.assets.find((asset) => asset.id === outgoing.assetId);
    const headroom = mediaIn?.audio ? incoming.source / incoming.rate : 0;
    const tailroom = mediaOut?.audio ? (mediaOut.duration - outgoing.source) / outgoing.rate - outgoing.length : 0;
    if ((edit === "lead" && headroom <= 0) || (edit === "tail" && tailroom <= 0)
        || (edit === "bridge" && Math.max(headroom,tailroom) <= 0)) {
      setNotice("Trim the source footage to leave an audio handle at this cut.");
      return;
    }
    if (edit === "jump" && (mediaIn?.kind !== "video" || incoming.assetId !== outgoing.assetId)) {
      setNotice("Place two segments of the same video together for a jump cut.");
      return;
    }
    const legacy = !!previous && !previous.centered;
    const editorial = isEditorialCut(kind);
    const step = editorial || legacy ? 1 / project.fps : 2 / project.fps;
    const max = Math.floor(
      Math.min(incoming.length / 2, outgoing.length / 2, 5) / step,
    ) * step;
    if (kind !== "remove" && !editorial && max < step) {
      setNotice("These clips are too short for a transition.");
      return;
    }
    const length = kind === "remove"
      ? 0
      : editorial ? step
      : clamp(Math.round((duration ?? previous?.duration ?? 0.6) / step) * step, step, max);
    if (previous?.kind === kind && Math.abs(previous.duration - length) < 0.0001) return;
    const shift = legacy ? endOf(outgoing) - (edit ? 0 : length) - incoming.start : 0;
    const cutAt = endOf(outgoing);
    let adjust = 0;
    let sourceJump = 0;
    if (edit === "beat") {
      const tracks = renderClips(project);
      const frame = 1 / project.fps;
      const allowed = tracks.flatMap(({ clip, track, from, to }) => {
        const asset = project.assets.find((item) => clip.assetId === item.id);
        if (!asset?.audio || track.muted || clip.volume <= 0) return [];
        return (asset.beats ?? []).map((beat) => roundTime(clip.start + (beat - clip.source)/clip.rate,project.fps))
          .filter((beat) => beat >= from && beat < to && Math.abs(beat-cutAt) <= (duration ?? .46));
      }).filter((beat) => {
        const delta = beat - cutAt;
        const need = incoming.source + delta * incoming.rate;
        return outgoing.length + delta >= frame && incoming.length - delta >= frame
          && (!mediaOut || mediaOut.kind === "image" || outgoing.source+(outgoing.length+delta)*outgoing.rate <= mediaOut.duration)
          && (mediaIn?.kind === "image" || need >= 0);
      });
      const beat = allowed.sort((a,b) => Math.abs(a-cutAt)-Math.abs(b-cutAt))[0];
      if (beat === undefined) { setNotice("No detected beat with enough source footage near this cut."); return; }
      adjust = beat - cutAt;
    }
    if (edit === "jump" && mediaIn) {
      sourceJump = Math.max(0,outgoing.source + outgoing.length * outgoing.rate - incoming.source + length * incoming.rate);
      if (mediaIn.duration - incoming.source - sourceJump < incoming.rate/project.fps) {
        setNotice("The incoming clip needs unused source frames for the jump.");
        return;
      }
    }
    commit((p) => ({
      ...p,
      clips: p.clips.map((clip) => {
        if (adjust && clip.id === outgoing.id) {
          return adjust < 0 ? sliceClip(clip,0,clip.length+adjust) : { ...clip, length:clip.length+adjust };
        }
        if (clip.id === incoming.id) {
          const adjusted = adjust > 0 ? sliceClip(clip,adjust,clip.length-adjust) : adjust < 0 ? {
            ...clip, length:clip.length-adjust, source:mediaIn?.kind === "image" ? clip.source : clip.source + adjust*clip.rate,
            keys:clip.keys.map((key)=>({ ...key,at:key.at-adjust })),
          } : clip;
          const source = adjusted.source + sourceJump;
          return {
            ...adjusted,
            start: clip.start + shift + adjust,
            source,
            length: sourceJump > 0 && mediaIn ? Math.min(adjusted.length,(mediaIn.duration-source)/clip.rate) : adjusted.length,
            transition: kind === "remove"
              ? undefined
              : { ...initialMatte(kind,outgoing,clip), ...(previous?.kind === kind ? previous : {}),
                  from: outgoing.id, kind, duration: length, centered: !!edit || !legacy },
          };
        }
        if (shift && clip.trackId === incoming.trackId && clip.start > incoming.start)
          return { ...clip, start: clip.start + shift };
        return clip;
      }),
    }));
    setClipSelection(incoming.id);
    setTransitionSelected(kind === "remove" ? null : id);
    setPlaying(false);
    transitionPreviewEnd.current = null;
    const nextTime = Math.max(0, cutAt + adjust - (legacy && !edit ? length / 2 : 0));
    position.current = nextTime;
    setTime(nextTime);
  }

  function transition(preset: string, kind: "animation" | "transition", target?: string) {
    const recipe = presets.recipe(kind, preset);
    if (!recipe) return;
    const item = project.clips.find((clip) => clip.id === (target ?? selected));
    const track = project.tracks.find((lane) => lane.id === item?.trackId);
    if (!item || track?.locked || !item.assetId || track?.kind !== "video") {
      setNotice(kind === "transition"
        ? "Click the plus at a shared cut or drag a transition onto it."
        : "Select a video or image clip, or drag the animation onto it.");
      return;
    }
    if (kind === "transition") {
      const pairs = cutPairs(project);
      const next = [...pairs].find(([, from]) => from === item.id)?.[0];
      applyTransition(
        target ?? transitionSelected ?? (pairs.has(item.id) ? item.id : next ?? item.id),
        recipe.operation as CutTransition["kind"] | "remove",
        recipe.duration,
      );
      return;
    }
    const profile = clipMotionProfile(recipe.operation);
    if (profile && recipe.operation) {
      const id = recipe.operation;
      const stack = item.motions ?? [];
      const existing = stack.find((motion)=>motion.id===id);
      const slot = profile.phase;
      const delay = slot === "hit" ? clamp(time-item.start,0,Math.max(0,item.length-profile.duration)) : 0;
      const others=stack.filter((motion)=>motion.id!==id &&
        (slot==="hit" || clipMotionProfile(motion.id)?.phase!==slot));
      patchClip(item.id,{motions:[...others,existing ?? {id,delay}],
        ...(slot==="enter" ? {visualFadeIn:undefined,zoomIn:undefined} : {}),
        ...(slot==="exit" ? {visualFadeOut:undefined,zoomOut:undefined} : {}),
      },false);
      setClipSelection(item.id);
      setPanel("Motion");
      seek(item.start+(slot==="exit" ? Math.max(0,item.length-profile.duration*.65) : delay+Math.min(profile.duration*.42,item.length*.5)));
      return;
    }
    const length = Math.min(recipe.duration, item.length / 2);
    const zoom = recipe.style === "zoom";
    const hasIn = recipe.enter;
    const hasOut = recipe.exit;
    patchClip(item.id, {
      ...(hasIn && { visualFadeIn: zoom ? undefined : length, zoomIn: zoom ? length : undefined }),
      ...(hasOut && { visualFadeOut: zoom ? undefined : length, zoomOut: zoom ? length : undefined }),
    });
    setClipSelection(item.id);
    setPanel("Motion");
    seek(hasIn ? item.start : endOf(item) - length);
  }

  function toggleKey(channel?: KeyChannel) {
    if (!clip || isLocked) return;
    const at = roundTime(time - clip.start, project.fps);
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

  function proxy() {
    if (!selectedAsset || selectedAsset.kind !== "video") return;
    void withBusy("Building 540p proxy", async () => {
      if (!io.desktop)
        throw new Error(
          "Proxy generation is available in the desktop build.",
        );
      const asset = await io.createProxy(selectedAsset);
      commit((p) => ({
        ...p,
        assets: p.assets.map((a) => (a.id === asset.id ? asset : a)),
      }));
      setNotice(`Proxy ready for ${asset.name}`);
    });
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
    if (!sourceEdit.current?.(mode)) setNotice("Open media in the Source viewer and choose an unlocked track.");
  }

  function togglePlay() {
    transitionPreviewEnd.current = null;
    if (duration <= 0) return;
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

  function beginReframe(ratio: "portrait" | "square") {
    if (!canReframe || !clip || busy) return;
    setColorPickClip(null);
    seek(clip.start);
    setReframePick({ clip: clip.id, ratio });
  }

  function sampleReframe(x: number, y: number) {
    if (!clip || !reframeAsset || !reframePick) return;
    const url = io.mediaUrl(reframeAsset.proxy ?? reframeAsset.path);
    if (!url) { setNotice("The selected video is unavailable."); return; }
    const item = clip, original = rootProject;
    const ratio = reframePick.ratio;
    let point: { x: number; y: number };
    try {
      point = reframeSourcePoint(item, reframeAsset, project.width, project.height, x, y);
    } catch (error) { setNotice(errorMessage(error)); return; }
    setReframePick(undefined);
    const source = { ...item, x: 0, y: 0, scale: 100, rotation: 0, fit: "contain" as const,
      flipX: false, flipY: false, zoomIn: undefined, zoomOut: undefined, keys: [] };
    const tracker = { ...source, ...point };
    void withBusy("Following the subject", async () => {
      const tracked = await trackPoint(url, tracker, source, reframeAsset.width, reframeAsset.height, project.fps);
      if (latestProject.current !== original) {
        setNotice("Project changed. Select the subject again to reframe.");
        return;
      }
      const { width, height } = exportVariants[ratio];
      const framed = reframeClip(item, reframeAsset, tracked.keys, width, height);
      const entry = { id: uid(), action: `Reframed shot to ${ratio === "portrait" ? "9:16" : "1:1"}`, clip: item.label };
      commitRoot((root) => {
        if (root !== original) return root;
        return {
          ...changeTimeline(root, activeAddress, (timeline) => ({
            ...timeline, width, height, matchFirstClip: undefined,
            clips: timeline.clips.map((candidate) => candidate === item ? framed : candidate),
          })),
          automationEdits: [...(root.automationEdits ?? []), entry],
        };
      });
      setNotice(tracked.covered ? entry.action : "The framing holds after the last tracked frame.");
    });
  }

  function openSpeech() {
    if (!clip || !canTranscribe) {
      setNotice("Select an unlocked local clip with audio, up to 30 minutes long.");
      return;
    }
    const key = timelineKey(activeAddress);
    setSpeech((draft) => draft?.clip === clip && draft.address === key ? draft : { clip, address: key });
    setPlaying(false);
    setDialog("speech");
  }

  function scanSpeech(mode: SpeechScan, threshold: number, minimum: number) {
    if (!speech || speech.running || activeJob || speech.clip !== clip || !canTranscribe || !pluginAsset) return;
    const id = uid();
    const seconds = Math.min(speech.clip.length * speech.clip.rate, pluginAsset.duration - speech.clip.source);
    const total = mode === "pauses" ? minimum * speech.clip.rate : minimum;
    speechJobs.current.add(id);
    setSpeech({ ...speech, id, running: mode, error: undefined,
      pauses: mode === "pauses" ? undefined : speech.pauses, captions: mode === "transcript" ? undefined : speech.captions });
    const task = mode === "pauses" ? io.startPauseScan(id, pluginAsset, speech.clip.source, seconds, threshold, total)
      : io.startCaptions(id, pluginAsset, speech.clip.source, seconds, true);
    void task.catch((error) => {
      speechJobs.current.delete(id);
      setSpeech((draft) => draft?.id === id ? { ...draft, running: undefined, error: errorMessage(error) } : draft);
    });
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

  function startBackgroundRemoval(item: Clip, asset: Asset) {
    if (!io.desktop || activeJob || isLocked) return;
    const id = uid();
    cutoutRequests.current.set(id, {
      clip: item.id, asset: asset.id, address: activeAddress, epoch: projectEpoch.current,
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

  function applyPluginCaptions(id: string, captions: Caption[]) {
    const job = pluginJobs.current.get(id);
    pluginJobs.current.delete(id);
    job?.worker?.terminate();
    if (!job || job.epoch !== projectEpoch.current) {
      if (job?.worker) setPluginJob(id, { state: "canceled", progress: 0, detail: "Project changed" });
      return;
    }
    commitRoot((root) => {
      if ((job.address.sequence && !root.sequences?.some(({ id }) => id === job.address.sequence)) ||
          (job.address.path.length && !compoundAt(root, job.address))) return root;
      return changeTimeline(root, job.address, (p) => {
        const requested = job.clip && p.clips.find(({ id }) => id === job.clip?.id);
        if (job.clip && (!requested || requested.assetId !== job.clip.assetId ||
            requested.rate !== job.clip.rate || requested.source !== job.clip.source ||
            requested.length !== job.clip.length || p.tracks.find((track) => track.id === requested.trackId)?.locked)) return p;
        return addCaptionClips(p, captions, job.anchor, requested);
      });
    });
    if (job.worker) setPluginJob(id, { state: "done", progress: 1, detail: `${captions.length} captions parsed` });
  }

  function stopJob(id: string) {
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
        if (!next.some(({ plugin, enabled }) => enabled && plugin === job.plugin)) stopJob(id);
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
      void io.startCaptions(id, pluginAsset, clip.source, Math.min(clip.length * clip.rate, pluginAsset.duration - clip.source))
        .catch(fail);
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
    if (drag.preventDragClick()) return;
    if (presets.recipe(kind, id) || (id === "none" && kind === "filter")) {
      apply();
      return;
    }
    void presets.download(kind, id).then(() => {
      setNotice("Preset downloaded and ready to use.");
    }).catch((error) => setNotice(`Could not download the preset. ${errorMessage(error)}`));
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

  async function exportVideo() {
    if (!io.desktop) {
      setNotice("Export from the Cutlane desktop app.");
      return;
    }
    if (exportKind !== "still" && ((exportScope === "selected" && !exportSelection) || (exportScope === "marked" && !range))) {
      setNotice("Choose a valid export range.");
      return;
    }
    await withBusy("Starting export", async () => {
      if (invalidBitrate || invalidExportSize) return;
      const source = exportKind === "still" ? project : exportSelection ?? project;
      const snapshot = { ...source, fps: exportKind === "audio" || exportKind === "still" ? source.fps : Number(exportFps) || source.fps };
      const frame = 1 / snapshot.fps;
      const lastFrame = Math.max(0, Math.floor((duration + 0.000001) / frame) - 1);
      const stillAt = Math.min(Math.floor((position.current + 0.000001) / frame), lastFrame) * frame;
      const exportRange = exportKind === "still" ? { start: stillAt, end: stillAt + frame }
        : exportScope === "marked" ? range : undefined;
      if (exportMode === "batch") {
        if (!variants.length) return;
        const id = uid();
        batchProjects.current.set(id, snapshot);
        let started = false;
        try {
          started = await io.startBatchExport(id, snapshot, exportQuality, variants, exportScale === 0.5, exportRange, exportFormat, advancedBitrate);
          if (started) setDialog("jobs");
        } finally {
          if (!started) batchProjects.current.delete(id);
        }
        return;
      }
      const half = (size: number) => Math.max(240, Math.round(size / 4) * 2);
      const resolution = exportKind === "audio" || exportSize === "project" ? snapshot
        : exportSize === "half" ? { width: half(snapshot.width), height: half(snapshot.height) }
        : exportSize === "custom" ? { width: Number(exportWidth), height: Number(exportHeight) }
        : exportResolutions[exportSize];
      const exportProject = { ...snapshot, width: resolution.width, height: resolution.height };
      const job = await io.startExport(exportProject, exportQuality, exportRange, exportFormat, advancedBitrate);
      if (job) {
        setDialog("jobs");
        if (job.titles.length) void prepareFrames(exportProject, job);
      }
    });
  }
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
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
        setDialog(null);
        return;
      }
      if (context && event.key === "Escape") {
        setContext(undefined);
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

        return;
      }
      if (dialog || home || mode === "Photo") return;
      const actions: Record<keyof KeyMap, () => void> = {
        play: togglePlay,
        shuttleBack: () => shuttle(-1),
        shuttleStop: () => setPlaying(false),
        shuttleForward: () => shuttle(1),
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
            : setNotice("Select at least two unlocked video or audio clips."),
        split: () => split(),
        splitAll: () => split(true),
        commands: () => setDialog("commands"),
        timelineIndex: () => setDialog("timeline-index"),
        matchFrame,
        quickDissolve,
        goToTimecode: () => setDialog("timecode"),
        remove: () => remove(),
        undo,
        redo,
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
      const combo = shortcutFor(event);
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
      if (action) {
        event.preventDefault();
        if (
          !event.repeat ||
          action === "previousFrame" ||
          action === "nextFrame" ||
          action === "nudgePrevious" || action === "nudgeNext" ||
          action === "nudgePreviousTen" || action === "nudgeNextTen"
        )
          actions[action]();
      }
    }
    function playback(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.key !== " " ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        dialog ||
        home ||
        mode === "Photo" ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            'input:not([type="range"]), textarea, select, [contenteditable="true"]',
          ))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setFileMenu(false);
      setTrackMenu(false);
      setContext(undefined);
      togglePlay();
    }
    window.addEventListener("keydown", playback, true);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("keydown", playback, true);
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
  const meter = (playing && shuttleRate > 0 || scrubbing) ? audioAt(project, meterLayers, time) : undefined;
  const peak = meter?.available ? meter.waveform.reduce((value, sample) => Math.max(value, Math.abs(sample)), 0) : 0;
  const meterDb = 20 * Math.log10(Math.max(0.001, peak));
  const libraryKind: PresetKind =
    tab === "Text" ? "text" : tab === "Animations" ? "animation" :
    tab === "Effects" ? "effect" : tab === "Filters" ? "filter" : "transition";
  const bins = rootProject.bins ?? [];
  const visibleLibraryFilter = libraryFilter.bin !== "unfiled" && !bins.some(({ id }) => libraryFilter.bin === id)
    ? { ...libraryFilter, bin: "" } : libraryFilter;
  const filteredAssets = libraryMatches(project.assets, bins, visibleLibraryFilter).filter(
    (asset) =>
      (tab === "Audio" ? asset.kind === "audio" : asset.kind !== "audio") &&
      (tab !== "Media" || mediaFilter === "all" || asset.kind === mediaFilter ||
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
    setContext(undefined);
    action();
  }

  return (
    <main
      className={`app ${home ? "home-mode" : ""} ${mode === "Color" ? "grading-mode" : ""} ${mode === "Photo" && !home ? "photo-mode" : ""}`}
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
      <input type="file" ref={captionInput} accept=".srt,.vtt,text/vtt" className="hidden" onChange={importCaptionFile} />
      {home ? (
        <Dashboard
          recent={recent}
          recover={
            recover
              ? { name: recover.current.name, cover: homeCover(recover.current) }
              : undefined
          }
          resume={dirty || saved ? rootProject.name : undefined}
          notice={notice}
          busy={busy}
          create={newProject}
          open={() => open()}
          openRecent={(path) => open(path)}
          pinRecent={(path) => setRecent((items) => storeRecent(items.map((item) =>
            item.path === path ? { ...item, pinned: !item.pinned } : item)))}
          restore={() => {
            if (recover) loadRecovery();
          }}
          continueEdit={() => {
            if (mode === "Photo") setMode("Edit");
            setHome(false);
          }}
          settings={() => setDialog("preferences")}
          shortcuts={() => setDialog("shortcuts")}
          tool={launchTool}
        />
      ) : mode === "Photo" ? (
        <PhotoEditor close={returnHome} />
      ) : (
        <>
          <header className="project-bar">
            <div className="project-left" ref={fileMenuRef}>
              <IconButton
                label="Home"
                onClick={returnHome}
              >
                <House />
              </IconButton>
              <button
                className="brand"
                aria-label="Project menu"
                title="Project menu"
                onClick={() => setFileMenu((v) => !v)}
              >
                <Clapperboard size={19} />
              </button>
              {fileMenu && (
                <div className="menu file-menu">
                  <button onClick={newProject}>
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
                    <button disabled={!!busy} onClick={() => { setFileMenu(false); importFolder(); }}><FolderOpen /> Import media folder</button>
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
                </div>
              )}
              <button
                className="project-name"
                onClick={() => setDialog("settings")}
                title="Project settings"
              >
                {project.name}
              </button>
              <span
                className={`saved-status ${saved === rootProject ? "saved" : ""}`}
              >
                {saved === rootProject
                  ? "Saved"
                  : project.assets.length || project.clips.length
                    ? "Unsaved"
                    : "Local"}
              </span>
            </div>
            <nav className="workspaces" aria-label="Workspaces">
              <button
                className={mode === "Edit" ? "current" : ""}
                onClick={() => {
                  setMode("Edit");
                  setPanel("Video");
                  setTab("Media");
                  setQuery("");
                }}
              >
                Edit
              </button>
              <button onClick={() => setDialog("compound")}>
                Compound clips
              </button>
              <button
                className={mode === "Color" ? "current" : ""}
                onClick={() => {
                  setMode("Color");
                  setPanel("Color");
                  setQuery("");
                }}
              >
                Color
              </button>
              <button
                className={mode === "Audio" ? "current" : ""}
                onClick={() => {
                  setMode("Audio");
                  setPanel("Audio");
                  setTab("Audio");
                  setQuery("");
                }}
              >
                Audio
              </button>
            </nav>
            <div className="project-actions">
              <IconButton label={`Command palette (${shortcuts.commands})`} onClick={() => setDialog("commands")}><Command /></IconButton>
              <IconButton label="Plugins" onClick={() => setDialog("plugins")}><Puzzle /></IconButton>
              <IconButton
                label="Keyboard shortcuts"
                onClick={() => setDialog("shortcuts")}
              >
                <Keyboard />
              </IconButton>
              <IconButton label="Open project" onClick={() => open()}>
                <FolderOpen />
              </IconButton>
              <IconButton label="Save project" onClick={() => save()}>
                <Save />
              </IconButton>
              <button
                className="jobs-button"
                onClick={() => setDialog("jobs")}
              >
                <Layers size={15} /> Jobs {activeJob && (
                  <span className="job-progress-badge">{Math.floor((jobs.find((job) => job.state === "running")?.progress ?? 0) * 100)}%</span>
                )}
              </button>
              <button
                className="primary export-button"
                disabled={!duration}
                onClick={() => {
                  setNotice("");
                  if ((exportScope === "selected" && !selectedIds.size) || (exportScope === "marked" && !range)) setExportScope("full");
                  setDialog("export");
                }}
              >
                <Download size={15} /> Export
              </button>
            </div>
          </header>
          <div className={`workspace${pluginPanel?.panel.slot === "toolbar" ? " with-plugin-toolbar" : ""}`}>
            {pluginPanel?.panel.slot === "toolbar" && (
              <div className="plugin-toolbar-dock pane">{renderPlugin("toolbar")}</div>
            )}
            <section className="assets pane" aria-label="Asset library">
              {pluginPanel?.panel.slot === "library" ? renderPlugin("library") : mode === "Color" ? (
                <div className="color-sidebar">
                  <h2>Color</h2>
                  {!project.clips.some((item) =>
                    project.tracks.some(
                      (track) =>
                        track.id === item.trackId && track.kind === "video",
                    ),
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("Edit");
                        setPanel("Video");
                      }}
                    >
                      <Film size={14} /> Add footage in Edit
                    </button>
                  )}
                  <div className="color-clip-list" aria-label="Color targets">
                    {project.clips
                      .filter((item) =>
                        project.tracks.some(
                          (track) =>
                            track.id === item.trackId &&
                            track.kind === "video",
                        ),
                      )
                      .map((item) => {
                        const asset = project.assets.find(
                          (media) => media.id === item.assetId,
                        );
                        return (
                          <button
                            key={item.id}
                            aria-pressed={item.id === selected}
                            onClick={() => {
                              setClipSelection(item.id);
                              seek(item.start);
                            }}
                          >
                            {asset?.poster ? (
                              <img src={io.mediaUrl(asset.poster)} alt="" />
                            ) : (
                              <Layers size={15} />
                            )}
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                  </div>
                  {activeAddress.path.length > 0 && (
                    <button
                      onClick={() =>
                        switchTimeline({
                          ...activeAddress,
                          path: activeAddress.path.slice(0, -1),
                        })
                      }
                    >
                      <ChevronLeft size={14} /> Parent timeline
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <nav className="asset-tabs">
                    {tabs.map(({ label, icon: Icon }) => (
                      <button
                        key={label}
                        className={tab === label ? "selected-tab" : ""}
                        onClick={() => {
                          setTab(label);
                          setQuery("");
                          setSampleLook(undefined);
                        }}
                        title={label}
                      >
                        <Icon size={18} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </nav>
                  <div className="asset-controls">
                    <label className="search">
                      <Search size={15} />
                      <input
                        placeholder={`Search ${tab.toLowerCase()}…`}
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
                          <option value="all">All media</option><option value="video">Video</option><option value="image">Images</option>
                          {!!missingMedia.size && <option value="missing">Missing files</option>}
                        </Select>}
                        <button
                          className="subtle"
                          onClick={importMedia}
                          disabled={!!busy}
                        >
                          <Plus size={15} /> Import
                        </button>
                      </>
                    ) : null}
                  </div>
                  <div className={`asset-content${tab === "Media" || tab === "Audio" ? "" : " preset-content"}`}>
                    {tab === "Media" || tab === "Audio" ? (
                      <>
                        <LibraryControls filters={visibleLibraryFilter} setFilters={setLibraryFilter} bins={bins}
                          list={mediaList} setList={setMediaList} manage={() => setDialog("media-bins")} />
                        {!filteredAssets.length && (
                          <div className="empty-library">
                            {tab === "Audio" ? <Music2 /> : <Film />}
                            <strong>
                              {project.assets.length
                                ? "No matching files"
                                : "Import your media"}
                            </strong>
                            <p>
                              Bring in clips, photos, and audio. Drag media
                              onto the timeline to start editing.
                            </p>
                            <button
                              className="primary"
                              disabled={!!busy}
                              onClick={importMedia}
                            >
                              <Plus size={16} /> Import media
                            </button>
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
                          {filteredAssets.map((a) => (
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
                                onDoubleClick={() => showSource(a)}
                                title={`${a.name} · Double-click to preview · Alt-drag to replace a timeline clip`}
                              >
                                <MediaHoverPreview url={a.kind === "video" && !missingMedia.has(a.path)
                                  ? io.mediaUrl(a.proxy || a.path) : undefined} duration={a.duration}>
                                  {a.poster ? (
                                    <img
                                      loading="lazy"
                                      src={io.mediaUrl(a.poster)}
                                      alt=""
                                    />
                                  ) : a.kind === "audio" ? (
                                    <Wave peaks={a.peaks} />
                                  ) : (
                                    <Film size={24} />
                                  )}
                                </MediaHoverPreview>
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
                                <IconButton
                                  label={`Add ${a.name} to timeline`}
                                  onClick={() => addAsset(a.id)}
                                >
                                  <Plus />
                                </IconButton>
                              </div>
                            </article>
                          ))}
                        </div>
                        {selectedAsset && (
                          <div className="media-metadata" aria-label="Media metadata">
                            <strong title={selectedAsset.name}>{selectedAsset.name}</strong>
                            <span>{mediaMetadata(selectedAsset, project.fps)}</span>
                            <AssetOrganizationControls asset={selectedAsset} bins={bins}
                              update={(delta) => organizeAsset(selectedAsset.id, delta)} />
                            <button className="subtle" onClick={() => showSource(selectedAsset)}><ScanLine size={14} /> Open source viewer</button>
                          </div>
                        )}
                        {io.desktop && missingMedia.size > 0 && (
                          <button className="proxy-button wide" disabled={!!busy} onClick={relinkMediaFolder}>
                            <FolderOpen size={14} /> Relink missing media from folder
                          </button>
                        )}
                        {selectedAsset && io.desktop && (
                          <button
                            className="proxy-button wide"
                            disabled={!!busy}
                            onClick={relink}
                          >
                            <FolderOpen size={14} /> Relink selected media
                          </button>
                        )}
                        {selectedAsset?.kind === "video" && !selectedAsset.alphaVideo && (
                          <button
                            className="proxy-button wide"
                            disabled={!!busy || !!selectedAsset.proxy}
                            onClick={proxy}
                          >
                            {selectedAsset.proxy
                              ? "Proxy ready"
                              : "Create 540p preview proxy"}
                          </button>
                        )}
                      </>
                    ) : (
                      <Presets key={tab} kind={libraryKind} query={query} library={presets}
                        selected={chosenEffect} targeted={!!transitionSelected}
                        resetFilter={() => addEffect("none", true)}
                        sample={(id) => setSampleLook(id ? presets.recipe("filter", id)?.operation : undefined)}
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
                    )}
                  </div>
                </>
              )}
            </section>

            <section className="preview pane" aria-label="Project viewer">
              <div className="viewer-bar">
                <span>Preview</span>
                <div>
                  <Select aria-label="Viewer guides" value={viewerGuide} onChange={(value) => setViewerGuide(value as ViewerGuide)}>
                    <option value="off">Guides off</option>
                    <option value="grid">Thirds grid</option>
                    <option value="title">Title safe</option>
                    <option value="social">Vertical social safe</option>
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
                    <option>Proxy</option>
                  </Select>
                </div>
              </div>
              <div className={`viewer-pair${sourceAsset ? " with-source" : ""}`}>
                {sourceAsset && <SourceViewer key={sourceAsset.path} asset={sourceAsset} fps={project.fps}
                  editRef={sourceEdit} jump={source?.jump} playing={playing} pauseProgram={() => setPlaying(false)} close={() => setSource(undefined)}
                  reveal={source?.clip && project.clips.some(({ id }) => id === source.clip) ? (at) => revealSourceFrame(source.clip!, at) : undefined}
                  add={(range) => addAsset(sourceAsset.id, undefined, undefined, undefined, false, range)}
                  tracks={project.tracks.filter((track) => track.kind === (sourceAsset.kind === "audio" ? "audio" : "video") && !track.locked)}
                  edit={(track, mode, range) => placeSource(sourceAsset, track, mode, range)}
                  drag={(event, range) => drag.begin(event, { kind: "media", id: sourceAsset.id, label: sourceAsset.name, range })}
                  ignoreClick={drag.preventDragClick} />}
              <div className="viewer-body">
                <Viewer
                  project={project}
                  time={time}
                  playing={playing || scrubbing}
                  playbackRate={shuttleRate}
                  scrubbing={scrubbing}
                  quality={quality}
                  zoom={viewerZoom}
                  guide={viewerGuide}
                  background={viewerBackground}
                  backgroundColor={viewerColor}
                  sampleLook={sampleLook}
                  selected={selected}
                  maskEdit={maskEdit}
                  bypassGrade={bypassGrade && mode === "Color"}
                  textDraft={textDraft}
                  pointPicker={pickingReframe && clip ? {
                    clipId: clip.id, choose: sampleReframe, cancel: () => setReframePick(undefined),
                  } : undefined}
                  colorPicker={pickingChroma ? {
                    clipId: clip.id,
                    choose: choosePreviewColor,
                    cancel: () => setColorPickClip(null),
                  } : undefined}
                  onSelect={(id) => {
                    setPlaying(false);
                    if (id !== selected || selectedIds.size > 1)
                      setClipSelection(id);
                    if (panel === "Mask" || id !== selected)
                      setPanel("Video");
                  }}
                  onMove={(id, change) => patchClip(id, change, false)}
                />
                {!project.clips.length && (
                  <div className="viewer-empty">
                    <Clapperboard size={31} />
                    <strong>Your timeline starts here</strong>
                    <span>Add media from the library.</span>
                  </div>
                )}
              </div>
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
                            .querySelector(".viewer-body")
                            ?.requestFullscreen()
                            .catch((error) => setNotice(errorMessage(error)));
                      }}
                    >
                      <Maximize />
                    </IconButton>
                  </div>
                  <div className="transport-actions">
                    <IconButton
                      label="Previous frame"
                      onClick={() => seek(time - 1 / project.fps)}
                    >
                      <ChevronLeft />
                    </IconButton>
                    <IconButton
                      label={playing ? "Pause" : "Play"}
                      disabled={!duration}
                      onClick={togglePlay}
                    >
                      {playing ? <Pause /> : <Play />}
                    </IconButton>
                    <IconButton
                      label="Next frame"
                      onClick={() => seek(time + 1 / project.fps)}
                    >
                      <ChevronRight />
                    </IconButton>
                  </div>
                  <div className="timecode">
                    <meter className="program-peak-meter" min={-60} max={0} low={-18} high={-3} optimum={-12}
                      value={meterDb} aria-label="Program peak level" title={`Program peak ${Math.round(meterDb)} dBFS`} />
                    <button type="button" title={`Go to timecode (${shortcuts.goToTimecode})`}
                      aria-label="Go to timecode" onClick={() => setDialog("timecode")}>{timecode(time, project.fps)}</button>
                    <span> / {timecode(duration, project.fps)}</span>
                    {playing && shuttleRate !== 1 && <span className="shuttle-rate"> {shuttleRate}×</span>}
                  </div>
                </div>
              </div>
            </section>

            <aside className="inspector pane">
              {pluginPanel?.panel.slot === "inspector" ? renderPlugin("inspector") : mode === "Color" ? (
                <ColorWorkspace
                  key={selected ?? "empty"}
                  clip={
                    project.tracks.some(
                      (t) => t.id === clip?.trackId && t.kind === "video",
                    )
                      ? clip
                      : undefined
                  }
                  time={time}
                  locked={isLocked}
                  edit={(grades) => patchSelected({ grades })}
                  bypass={bypassGrade}
                  compare={() => setBypassGrade(!bypassGrade)}
                />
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
                          <option value={id} key={id}>{label}</option>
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
                    {!isEditorialCut(transitionClip.transition.kind) && <label className="field">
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
                    <button className="subtle wide" onClick={() => {
                      const cut = transitionClip.transition!;
                      const from = transitionClip.start - (cut.centered ? cut.duration / 2 : 0);
                      seek(from - 0.25);
                      transitionPreviewEnd.current = Math.min(duration, from + cut.duration + 0.25);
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
                  filterReady={(id) => presets.state("filter", id) === "ready"}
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
                        if (project.assets.some((item) => item.id === asset.originalAssetId))
                          patchSelected({ assetId: asset.originalAssetId });
                      }}
                      patch={patchSelected} jobs={() => setDialog("jobs")} />;
                  })()}
                  maskTools={
                    clip && (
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
                        fps={project.fps}
                        seek={(at) => seek(clip.start + at)}
                        guides={maskGuides}
                        drawing={maskPath?.length}
                        setDrawing={drawMask}
                        finishDrawing={finishMask}
                        undoPoint={() =>
                          setMaskPath((points) => points?.slice(0, -1))
                        }
                        toggleGuides={() => {
                          setMaskDraft(null);
                          setMaskPath(undefined);
                          setMaskGuides((value) => !value);
                        }}
                      />
                    )
                  }
                  openSettings={() => setDialog("settings")}
                  seek={seek}
                />
              )}
            </aside>
          </div>
          <div
            className="timeline-resize"
            title="Resize timeline"
            onPointerDown={(event) =>
              event.currentTarget.setPointerCapture(event.pointerId)
            }
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                setTimelineHeight(
                  clamp(
                    100 - (event.clientY / window.innerHeight) * 100,
                    27,
                    64,
                  ),
                );
            }}
          />
          <section className="timeline pane" aria-label="Timeline">
            <div className="sequence-tabs" aria-label="Timeline tabs">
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
            </div>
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
              <button
                onClick={() => split()}
                className="tool-text"
                disabled={!selectedIds.size}
                title={`Split selection (${shortcuts.split})`}
              >
                <Scissors size={15} /> Split
              </button>
              <button
                onClick={() => setSnap((s) => !s)}
                className={`tool-text ${snap ? "on" : ""}`}
              >
                <Magnet size={15} /> Snap
              </button>
              <button
                onClick={() => setRipple((r) => !r)}
                className={`tool-text ${ripple ? "on" : ""}`}
              >
                <AudioLines size={15} /> Ripple
              </button>
              <Select aria-label="Nudge mode" value={nudgeMode}
                onChange={(value) => setNudgeMode(value as NudgeMode)}>
                <option value="move">Nudge clip</option>
                <option value="head">Nudge start</option>
                <option value="tail">Nudge end</option>
              </Select>
              {io.desktop && <IconButton label="Record voice-over" disabled={!!busy} onClick={openVoiceOver}><Mic size={16} /></IconButton>}
              <div className="separator" />
              <IconButton
                label="Undo"
                disabled={!history.past.length}
                onClick={undo}
              >
                <Undo2 />
              </IconButton>
              <IconButton
                label="Redo"
                disabled={!history.future.length}
                onClick={redo}
              >
                <Redo2 />
              </IconButton>
              <IconButton
                label="Duplicate clip"
                disabled={!clip || isLocked}
                onClick={duplicate}
              >
                <Copy />
              </IconButton>
              <IconButton
                label="Delete clip"
                disabled={!clip || isLocked}
                onClick={remove}
              >
                <X />
              </IconButton>
              <IconButton
                label="Previous keyframe (Alt+Left)"
                onClick={() => jumpKey(-1)}
                disabled={!clip?.keys.length}
              >
                <ChevronLeft />
              </IconButton>
              <IconButton
                label="Toggle transform keyframe (Alt+K)"
                onClick={() => toggleKey()}
                disabled={!clip || isLocked}
              >
                <Diamond />
              </IconButton>
              <IconButton
                label="Next keyframe (Alt+Right)"
                onClick={() => jumpKey(1)}
                disabled={!clip?.keys.length}
              >
                <ChevronRight />
              </IconButton>
              <div className="range-tools">
                <IconButton
                  label="Add marker (M)"
                  onClick={addMarker}
                  disabled={!duration}
                >
                  <Flag />
                </IconButton>
                <button
                  type="button"
                  className={`tool-text ${project.rangeIn != null ? "on" : ""}`}
                  title="Set In (I)"
                  aria-label="Set In"
                  disabled={!duration}
                  onClick={() => setRangePoint("rangeIn")}
                >
                  In
                </button>
                <button
                  type="button"
                  className={`tool-text ${project.rangeOut != null ? "on" : ""}`}
                  title="Set Out (O)"
                  aria-label="Set Out"
                  disabled={!duration}
                  onClick={() => setRangePoint("rangeOut")}
                >
                  Out
                </button>
                <IconButton
                  label={range ? "Loop marked range" : "Loop selected clips"}
                  active={loopRange && !!playbackRange}
                  disabled={!playbackRange}
                  onClick={() => setLoopRange((v) => !v)}
                >
                  <Repeat />
                </IconButton>
                <IconButton
                  label="Clear marked range"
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
              <IconButton label="Fit timeline (F)" onClick={fitTimeline}>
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
              editTrack={(id) => {
                setEditTrackId(id);
                setDialog("track");
              }}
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
          </section>

          <footer className="status-bar">
            <span>
              {busy ? (
                <>
                  <LoaderCircle size={13} className="spin" /> {busy}
                </>
              ) : (
                notice ||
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
            <i />
            <span>
              {project.width} × {project.height} · {project.fps} fps
            </span>
          </footer>
        </>
      )}

      {!home && mode !== "Photo" &&
        context &&
        menuItem &&
        createPortal(
          <div
            className="clip-menu menu"
            role="group"
            aria-label="Clip actions"
            style={{
              position: "fixed",
              left: clamp(context.x, 8, Math.max(8, window.innerWidth - 210)),
              top: clamp(context.y, 8, Math.max(8, window.innerHeight - 185)),
            }}
          >
            <button
              autoFocus
              title={shortcuts.compound}
              onClick={() => contextAction(makeCompound)}
              disabled={!canCompound}
            >
              <Layers size={15} /> Create compound clip
            </button>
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
            {attributeSource && attributeTargets().length > 0 &&
              <button onClick={() => contextAction(() => setDialog("paste-attributes"))}><Copy size={15} /> Paste attributes</button>}
            {!menuLocked && menuItem.volume > 0
              && project.tracks.some(({ id, kind }) => id === menuItem.trackId && kind === "video")
              && project.assets.some(({ id, audio }) => id === menuItem.assetId && audio) &&
              <button onClick={() => contextAction(() => detachAudio(menuItem))}><AudioLines size={15} /> Detach audio</button>}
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
      {dialog && (
        <div
          className={dialog === "speech" ? "modal-background speech-background" : "modal-background"}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={dialogNames[dialog]}
          >
            <header>
              <h2>{dialogNames[dialog]}</h2>
              <IconButton
                label="Close dialog"
                onClick={() => setDialog(null)}
              >
                <X />
              </IconButton>
            </header>
            <div className="modal-body">
              {dialog === "plugins" ? (
                <PluginManager installed={plugins} change={changePlugins} open={(opened) => {
                  setPluginPanel(opened);
                  setDialog(null);
                }} />
              ) : dialog === "new-project" ? (
                <ProjectStart dirty={dirty} busy={!!busy} create={confirmNew} />
              ) : dialog === "commands" || dialog === "timeline-index" ? (
                <EditorSearch key={dialog} entries={searchEntries(dialog === "commands")} index={dialog === "timeline-index"} />
              ) : dialog === "timecode" ? (
                <PlayheadTimecode fps={project.fps} duration={duration} time={time} jump={(at) => { jumpToTimeline(at); setDialog(null); }} />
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
              ) : dialog === "captions" ? (
                <div className="editor-form">
                  <button className="subtle" onClick={() => captionInput.current?.click()}><FolderOpen size={15} /> Import SRT or WebVTT</button>
                  <button className="subtle" disabled={!timelineCaptions.length || !!busy} onClick={() => saveCaptionFile("srt")}><Download size={15} /> Export SRT</button>
                  <button className="subtle" disabled={!timelineCaptions.length || !!busy} onClick={() => saveCaptionFile("vtt")}><Download size={15} /> Export WebVTT</button>
                  <small className="minor-copy">Caption files use the active timeline. Imports start at the playhead.</small>
                  {notice && <p role="status">{notice}</p>}
                </div>
              ) : dialog === "preferences" ? (
                <div className="preferences">
                  <label>
                    <input
                      type="checkbox"
                      checked={autoTracks}
                      onChange={(e) => {
                        setAutoTracks(e.target.checked);
                        localStorage.setItem(
                          "cutlane.autoTracks",
                          String(e.target.checked),
                        );
                      }}
                    />{" "}
                    Remove vacant tracks after moving clips
                  </label>
                  <button
                    className="wide"
                    onClick={() => setDialog("shortcuts")}
                  >
                    <Keyboard size={15} /> Keyboard shortcuts
                  </button>
                  <label className="field">
                    <span>Reduce clip animation motion</span>
                    <input type="checkbox" checked={!!project.reduceClipMotion}
                      onChange={(event) => {
                        const reduceClipMotion = event.currentTarget.checked;
                        commit((p) => ({ ...p, reduceClipMotion }));
                      }} />
                  </label>
                  <button
                    className="primary wide"
                    onClick={() => setDialog(null)}
                  >
                    Done
                  </button>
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
                    commit((p) => ({
                      ...p,
                      markers: p.markers?.map((marker) =>
                        marker.id === editingMarker.id
                          ? { ...marker, name, color }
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
                    if (!name) return;
                    commit((p) => ({
                      ...p,
                      tracks: p.tracks.map((track) =>
                        track.id === editingTrack.id
                          ? { ...track, name, height }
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
              ) : dialog === "shortcuts" ? (
                <ShortcutEditor
                  keys={shortcuts}
                  change={(value) => {
                    setShortcuts(value);
                    localStorage.setItem(
                      "cutlane.shortcuts",
                      JSON.stringify(value),
                    );
                  }}
                />
              ) : dialog === "settings" ? (
                <>
                  <label className="field">
                    <span>Project name</span>
                    <input
                      defaultValue={project.name}
                      onChange={(event) => {
                        const name = event.currentTarget.value;
                        commit((p) => ({ ...p, name: name.slice(0, 90) }));
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>Canvas</span>
                    <Select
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
                    <span>Frame rate</span>
                    <Select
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
                    <span>Reduce text motion</span>
                    <input type="checkbox" checked={!!project.reduceTextMotion}
                      onChange={(event) => {
                        const reduceTextMotion = event.currentTarget.checked;
                        commit((p) => ({ ...p, reduceTextMotion }));
                      }} />
                  </label>
                  <button
                    className="primary wide"
                    onClick={() => setDialog(null)}
                  >
                    Done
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
                <ManageBins bins={bins} create={addBin} rename={renameBin} remove={removeBin} />
              ) : dialog === "voice-over" ? (
                <VoiceOver tracks={project.tracks.filter(({ kind, locked }) => kind === "audio" && !locked)} start={voiceStart.current} save={saveVoiceOver} />
              ) : dialog === "speech" ? (
                speech && speech.clip === clip ? <SpeechPanel key={speech.clip.id} label={speech.clip.label}
                  start={speech.clip.start} length={speech.clip.length} rate={speech.clip.rate} fps={project.fps}
                  busy={activeJob || !!speech.running} result={speech} scan={scanSpeech} preview={previewSpeech}
                  cancel={() => { if (speech.id) stopJob(speech.id); }}
                  applyCuts={(ranges, mode) => applySpeech(mode === "pauses" ? "Removed selected pauses" : "Cut marked words",
                    (timeline, item) => trimSpeech(timeline, item, ranges))}
                  reorder={(blocks, order) => applySpeech("Reordered speech sentences",
                    (timeline, item) => reorderSpeech(timeline, item, blocks, order))} /> :
                  <p className="quiet">Select the speech clip again to continue editing.</p>
              ) : dialog === "edit-log" ? (
                <div className="editor-form">
                  {[...(rootProject.automationEdits ?? [])].reverse().map((entry) =>
                    <article className="job" key={entry.id}>
                      <strong>{entry.action}</strong><small>{entry.clip}</small>
                    </article>)}
                  {!!rootProject.automationEdits?.length && history.past.length > 0 &&
                    history.past.at(-1)?.automationEdits?.at(-1)?.id !== rootProject.automationEdits.at(-1)?.id &&
                    <button onClick={undo}>Revert latest logged edit</button>}
                </div>
              ) : dialog === "export" ? (
                <>
                  <div className="export-details">
                    <span>{exportKind === "still" ? "Playhead" : "Duration"}</span>
                    <b>
                      {timecode(exportKind === "still" ? time : exportSelection ? durationOf(exportSelection) :
                        exportScope === "marked" && range ? range.end - range.start : duration, project.fps)}
                    </b>
                  </div>
                  {exportKind !== "still" && (range || selectedIds.size > 0) && (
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
                    }}>
                      <option value="single">One file</option>
                      <option value="batch">Multiple aspect ratios</option>
                    </Select>
                  </label>
                  <label className="field">
                    <span>Format</span>
                    <Select aria-label="Export format" value={exportFormat} onChange={(format) => setExportFormat(format as ExportFormat)}>
                      {(Object.keys(exportFormats) as ExportFormat[]).filter((id) =>
                        exportMode !== "batch" || exportFormats[id].kind === "video"
                      ).map((id) => <option value={id} key={id}>{exportFormats[id].label}</option>)}
                    </Select>
                  </label>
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
                  {exportKind === "video" && <label className="field">
                    <span>Video bitrate (kb/s)</span>
                    <input aria-label="Video bitrate" type="number" min={100} max={100000} step={1}
                      aria-invalid={invalidBitrate} placeholder="Automatic" value={exportBitrate} onChange={(event) => setExportBitrate(event.target.value)} />
                  </label>}
                  {!invalidBitrate && (advancedBitrate !== undefined || exportKind === "audio") && (() => {
                    const seconds = exportSelection ? durationOf(exportSelection) :
                      exportScope === "marked" && range ? range.end - range.start : duration;
                    const audioRate = exportFormat === "wav" ? 1536 : exportQuality === "high" ? 320 : exportQuality === "fast" ? 128 : 192;
                    const kbps = advancedBitrate === undefined ? audioRate : advancedBitrate + (exportFormat === "webm" ? 128 : 192);
                    const mb = Math.max(0.01, seconds * kbps * (exportMode === "batch" ? variants.length : 1) / 8000);
                    return <small className="minor-copy">Estimated size · {mb.toFixed(mb < 100 ? 1 : 0)} MB</small>;
                  })()}
                  {invalidBitrate && <p className="error">Enter a bitrate from 100 to 100,000 kb/s.</p>}
                  {invalidExportSize && <p className="error">Enter even dimensions between 240 and 3840 pixels.</p>}
                  {!!notice && <p className="error">{notice}</p>}
                  <button
                    className="primary wide"
                    disabled={!!busy || activeJob || invalidBitrate || invalidExportSize || (exportMode === "batch" && !variants.length)}
                    onClick={() => void exportVideo()}
                  >
                    <Download size={16} /> {exportMode === "batch" ? "Choose folder and export" : "Choose destination and export"}
                  </button>
                </>
              ) : (
                <>
                  {jobs.length === 0 && (
                    <p className="quiet">No background jobs.</p>
                  )}
                  {jobs.map((job) => (
                    <article className="job" key={job.id}>
                      <div>
                        <strong>{job.name}</strong>
                        <small>
                          {job.state === "running"
                            ? `${Math.round(job.progress * 100)}%`
                            : job.state}
                        </small>
                      </div>
                      <progress value={job.progress} max={1} />
                      {job.state === "running" && job.eta !== undefined && job.eta > 0 &&
                        <small>{`About ${job.eta >= 60 ? `${Math.ceil(job.eta / 60)} min` : `${job.eta} s`} remaining`}</small>}
                      {job.deliverable && <div className="job-actions">
                        <button onClick={() => void io.openExportOutput(job.id, true).catch((error) => setNotice(errorMessage(error)))}>Open folder</button>
                        {job.deliverable === "file" && <button onClick={() => void io.openExportOutput(job.id, false)
                          .catch((error) => setNotice(errorMessage(error)))}>Open file</button>}
                      </div>}
                      {job.detail && (
                        <p className={job.state === "failed" ? "error" : ""}>
                          {job.detail}
                        </p>
                      )}
                      {job.state === "running" && (
                        <button
                          onClick={() => stopJob(job.id)}
                        >
                          Cancel
                        </button>
                      )}
                    </article>
                  ))}
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <EditorRecovery>
    <App />
  </EditorRecovery>,
);
