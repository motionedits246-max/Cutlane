import { cropCurve, curveProgress, type TransformCurve } from "./transform-curves";
import type { Letterbox } from "./letterbox";
import type { SharedTextStyle } from "./shared-text-styles";
import type { TextVisual } from "./preset-text";
import { sliceAudioAutomation, type AudioAutomation, type AudioMix, type AudioStrip } from "./audio-mix";
import type { CutKind } from "./preset-downloads";
import type { ClipMotion } from "./clip-motion";
import { applyTransformExpression, type TransformExpression } from "./transform-expressions";
import { cornerPinAt, type CornerKey } from "./corner-pin";
import type { EditableRetime, RetimeInterpolation } from "./speed-ramps";
import type { ProjectFont } from "./project-fonts";
import type { FrameInput } from "./frame-effects";
import type { ChromaKey } from "./chroma";
import { cutEdit } from "./preset-cut-preview";
import type { Grade } from "./grade";
import {
  interpolate,
  sliceMask,
  type Mask,
  type Interpolation,
} from "./mask";

export type Kind = "video" | "audio" | "image";
export type TrackKind = "text" | "effect" | "video" | "audio";
export type Tab =
  | "Media"
  | "Presets"
  | "Audio"
  | "Text"
  | "Stickers"
  | "Effects"
  | "Transitions"
  | "Captions"
  | "Filters"
  | "Adjustment"
  | "Animations";

export type SourceSubclip = { id: string; name: string; start: number; end: number; people?: string[] };
export type MediaBin = { id: string; name: string; parentId?: string };
export type VisualDescription = { at: number; text: string; vector: string };
export type AssetOrganization = { binId?: string; favorite?: boolean; rating?: number; label?: string; addedAt?: number; smartTags?: string[]; visualDescriptions?: VisualDescription[]; people?: string[] };

export type Asset = {
  id: string;
  name: string;
  path: string;
  kind: Kind;
  duration: number;
  width: number;
  height: number;
  audio: boolean;
  fps?: number;
  videoCodec?: string;
  libraryDigest?: string;
  inputColor?: { signal?: "rec709" | "rec2020" | "srgb" | "hlg" | "pq"; cameraLog?: string; cameraGamut?: string; matrix?: string; fullRange: boolean };
  audioCodec?: string;
  sourceTimecode?: string;
  channels?: number;
  bytes?: number;
  poster?: string;
  proxy?: string;
  optimized?: string;
  peaks?: number[];
  transcript?: CaptionWord[];
  transcriptWords?: CaptionWord[];
  speechIndexed?: boolean;
  recordingKind?: "microphone" | "webcam" | "screen";
  stockSound?: string;
  beats?: number[];
  signal?: { step: number; data: string };
  alphaVideo?: boolean;
  originalAssetId?: string;
  reversedFrom?: { assetId: string; start: number; duration: number };
  organization?: AssetOrganization;
  sourceRanges?: SourceSubclip[];
  initialRange?: EditRange;
};

export const audioRoles = {
  dialogue: "Dialogue",
  music: "Music",
  effects: "Sound effects",
  ambience: "Ambience",
  description: "Audio description",
} as const;

export type AudioRole = keyof typeof audioRoles;

export type Track = {
  id: string;
  kind: TrackKind;
  name: string;
  locked: boolean;
  muted: boolean;
  hidden: boolean;
  solo?: boolean;
  ripple?: boolean;
  syncLock?: boolean;
  height?: number;
  audioRole?: AudioRole;
  audioStrip?: AudioStrip;
};
export type KeyChannel = "x" | "y" | "scale" | "rotation" | "opacity";
export type Key = {
  at: number;
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
  opacity?: number;
  curves?: Partial<Record<KeyChannel, TransformCurve>>;
};
export type CutTransition = {
  from: string;
  kind: CutKind;
  duration: number;
  centered?: boolean;
  whoosh?: boolean;
  matteAsset?: string;
  matteText?: string;
  matteShape?: Mask;
  scene?: { anchor?: [number,number]; target?: [number,number]; track?: Key[]; options?: Record<string, number | string> };
};
export const keyChannels: KeyChannel[] = [
  "x",
  "y",
  "scale",
  "rotation",
  "opacity",
];
export type Pose = { at: number } & Record<KeyChannel, number>;
export type CaptionWord = { start: number; end: number; text: string };
export type SourceCrop = { horizontal: number; vertical: number };
export type LayoutCell = { x: number; y: number; width: number; height: number };
export const layerBlendModes = {
  normal: "Normal", multiply: "Multiply", screen: "Screen", overlay: "Overlay", "soft-light": "Soft light",
  "hard-light": "Hard light", "plus-lighter": "Add", darken: "Darken", lighten: "Lighten",
  "color-dodge": "Color dodge", "color-burn": "Color burn", difference: "Difference", exclusion: "Exclusion",
  hue: "Hue", saturation: "Saturation", color: "Color", luminosity: "Luminosity",
} as const;
export type LayerBlendMode = keyof typeof layerBlendModes;
export type Clip = {
  id: string;
  linkId?: string;
  motionParent?: string;
  motionParentAt?: number;
  transformExpressions?: Partial<Record<KeyChannel, TransformExpression>>;
  expressionOffset?: number;
  trackId: string;
  assetId?: string;
  templateSlot?: { name: string };
  compound?: Compound;
  multicam?: Multicam;
  sequenceId?: string;
  grades?: Grade[];
  label: string;
  start: number;
  source: number;
  length: number;
  rate: number;
  retimeCurve?: EditableRetime;
  retimeInterpolation?: RetimeInterpolation;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  blendMode?: LayerBlendMode;
  anchor?: { x: number; y: number };
  plane?: { pitch: number; yaw: number; depth: number; perspective: number };
  cornerPin?: CornerKey[];
  shutterAngle?: number;
  chromaKey?: ChromaKey;
  volume: number;
  audioStrip?: AudioStrip;
  audioAutomation?: AudioAutomation;
  audioRole?: AudioRole;
  fit: "contain" | "cover" | "stretch" | "blur";
  layoutCell?: LayoutCell;
  look: string;
  basicLook?: string;
  letterbox?: Letterbox;
  effects: string[];
  frameInputs?: Record<string, FrameInput>;
  motions?: ClipMotion[];
  fadeIn: number;
  fadeOut: number;
  audioFadeCurve?: "linear" | "equalPower" | "smooth";
  visualFadeIn?: number;
  visualFadeOut?: number;
  zoomIn?: number;
  zoomOut?: number;
  keys: Key[];
  masks?: Mask[];
  interpolation?: Interpolation;
  transition?: CutTransition;
  exposure?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  tint?: number;
  flipX?: boolean;
  flipY?: boolean;
  crop?: number;
  sourceCrop?: SourceCrop;
  text?: string;
  caption?: boolean;
  captionSpeaker?: string;
  wordTiming?: CaptionWord[];
  textBox?: boolean;
  textOutline?: boolean;
  textVisual?: TextVisual;
  textStyleId?: string;
  color: string;
  fontSize: number;
};

export type TimelineContent = {
  tracks: Track[];
  clips: Clip[];
  markers?: Marker[];
  rangeIn?: number | null;
  rangeOut?: number | null;
};
export type Compound = TimelineContent & { duration: number };
export type Multicam = {
  angles: { name: string; clip: Clip }[];
  cuts: { at: number; angle: number }[];
  audio: "follow" | number;
};
export type Sequence = TimelineContent & { id: string; name: string; canvas?: { width: number; height: number } };

export function requiredSourceDuration(clips: Clip[], id: string): number {
  return clips.reduce((duration, clip) => {
    if (clip.compound)
      return Math.max(
        duration,
        requiredSourceDuration(clip.compound.clips, id),
      );
    if (clip.assetId === id)
      return Math.max(duration, clip.source + clip.rate * clip.length);
    return duration;
  }, 0);
}

export type RenderClip = {
  clip: Clip;
  track: Track;
  from: number;
  to: number;
  owner: string;
  key: string;
  cut?: CutTransition;
  audioTail?: number;
  audioWindow?: { from: number; to: number };
  outgoingCut?: CutTransition;
  groups: Clip[];
  audioOwner?: Track;
  inheritedAudioRole?: AudioRole;
};

const transformScope = new WeakMap<Clip, ReadonlyMap<string, Clip>>();

export function renderClips(project: Project): RenderClip[] {
  const layers: RenderClip[] = [];
  const assets = new Map(project.assets.map((asset) => [asset.id,asset]));
  function collect(
    tracks: Track[],
    clips: Clip[],
    shift: number,
    begin: number,
    end: number,
    hidden: boolean,
    muted: boolean,
    groups: Clip[] = [],
    audioOwner?: Track,
    inheritedAudioRole?: AudioRole,
  ) {
    const byId = new Map(clips.map((clip) => [clip.id, clip]));
    const byTrack = new Map<string, Clip[]>();
    const cuts = new Map<string, CutTransition>();
    const outgoingCuts = new Map<string, CutTransition>();
    const tails = new Map<string, number>();
    const holds = new Map<string, number>();
    for (const clip of clips) {
      const track = byTrack.get(clip.trackId);
      if (track) track.push(clip);
      else byTrack.set(clip.trackId, [clip]);
      const cut = transitionAt(clip, byId.get(clip.transition?.from ?? ""));
      if (cut) {
        cuts.set(clip.id, cut);
        outgoingCuts.set(cut.from, cut);
        if (cutEdit(cut.kind)) continue;
        const map = cut.centered ? holds : tails;
        const length = cut.centered ? cut.duration / 2 : cut.duration;
        map.set(cut.from, Math.max(map.get(cut.from) ?? 0, length));
      }
    }
    const pictureSolo = tracks.some((track) => track.kind !== "audio" && track.solo && !track.hidden);
    const audioSolo = tracks.some((track) => track.kind === "audio" && track.solo && !track.muted);
    for (const lane of [...tracks].reverse()) {
      const excluded = lane.kind !== "audio" && pictureSolo && !lane.solo;
      const track = {
        ...lane,
        hidden: lane.hidden || hidden || excluded,
        muted: lane.muted || muted || excluded || (audioSolo && (lane.kind !== "audio" || !lane.solo)),
      };
      for (const original of (byTrack.get(track.id) ?? []).sort(
        (a, b) => a.start - b.start,
      )) {
        const start = original.start + shift;
        const cut = cuts.get(original.id);
        const incomingEdit = cutEdit(cut?.kind);
        const head = cut?.centered && !incomingEdit ? cut.duration / 2 : 0;
        const from = Math.max(begin, start - head),
          to = Math.min(end, start + original.length + (holds.get(original.id) ?? 0));
        if (to <= from) continue;
        const compound = original.compound;
        if (compound) {
          collect(
            compound.tracks,
            compound.clips,
            start - original.source,
            from,
            to,
            track.hidden,
            track.muted,
            [...groups, original],
            audioOwner ?? track,
            original.audioRole ?? track.audioRole ?? inheritedAudioRole,
          );
        } else {
          const outgoing = outgoingCuts.get(original.id);
          const exitEdit = cutEdit(outgoing?.kind);
          const asset = assets.get(original.assetId ?? "");
          const lead = cut && (incomingEdit === "lead" || incomingEdit === "bridge")
            ? Math.min(cut.duration * (incomingEdit === "bridge" ? .5 : 1),original.source / original.rate) : 0;
          const follow = outgoing && (exitEdit === "tail" || exitEdit === "bridge")
            ? Math.min(outgoing.duration * (exitEdit === "bridge" ? .5 : 1),
              Math.max(0,((asset?.duration ?? 0) - original.source) / original.rate - original.length)) : 0;
          const freeze = exitEdit === "freeze" ? Math.min(outgoing!.duration, original.length - 1/project.fps) : 0;
          const rendered = { ...original, start };
          if (original.motionParent) transformScope.set(rendered, byId);
          layers.push({
            clip: rendered,
            track,
            from,
            to,
            owner: groups[0]?.id ?? original.id,
            key: [...groups.map((item) => item.id), original.id].join("/"),
            groups,
            audioOwner,
            inheritedAudioRole,
            cut,
            audioTail: tails.get(original.id),
            audioWindow: (lead || follow || freeze) && asset?.audio ? {
              from:Math.max(begin,start-lead),to:Math.min(end,start+original.length+follow-freeze),
            } : undefined,
            outgoingCut: outgoing,
          });
        }
      }
    }
  }
  collect(project.tracks, project.clips, 0, 0, Infinity, false, false);
  return layers;
}

export type Marker = { id: string; at: number; name: string; color: string; comment?: string; resolved?: boolean; kind?: "beat" | "bar" };
export type EditRange = { start: number; end: number };
export type AutomationEdit = { id: string; action: string; clip: string };
export type ProjectActivity = { id: string; at: string; actor: string; summary: string };
export type ReviewStatus = "draft" | "inReview" | "approved";
export type BrandKit = {
  name: string; primary: string; accent: string; font: NonNullable<TextVisual["font"]>; logo?: string;
  captionSize?: number; boxedCaptions?: boolean; watermark?: string;
};
export type Project = {
  version: 1;
  name: string;
  reviewStatus?: ReviewStatus;
  brandKit?: BrandKit;
  width: number;
  height: number;
  fps: number;
  matchFirstClip?: boolean;
  reduceTextMotion?: boolean;
  reduceClipMotion?: boolean;
  automationEdits?: AutomationEdit[];
  activity?: ProjectActivity[];
  fonts?: ProjectFont[];
  textStyles?: SharedTextStyle[];
  bins?: MediaBin[];
  assets: Asset[];
  audioMix?: AudioMix;
  sequences?: Sequence[];
  tracks: Track[];
  clips: Clip[];
  markers?: Marker[];
  rangeIn?: number | null;
  rangeOut?: number | null;
};
export type Job = {
  canCancel?: boolean;
  id: string;
  name: string;
  state: "running" | "done" | "failed" | "canceled";
  progress: number;
  detail?: string;
  deliverable?: "file" | "folder";
  startedAt?: number;
  eta?: number;
};

export const uid = () => crypto.randomUUID();
export const endOf = (clip: Clip) => clip.start + clip.length;
export const durationOf = (project: Pick<Project, "clips">) =>
  project.clips.reduce((latest, clip) => Math.max(latest, endOf(clip)), 0);
export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
export const roundTime = (seconds: number, fps: number) =>
  Math.round(seconds * fps) / fps;

export function createTrack(kind: TrackKind, count = 1): Track {
  const heading = {
    text: "Titles",
    effect: "Effects",
    video: "Video",
    audio: "Audio",
  }[kind];
  return {
    id: uid(),
    kind,
    name: count > 1 ? `${heading} ${count}` : heading,
    locked: false,
    muted: false,
    hidden: false,
  };
}

export function emptyProject(): Project {
  return {
    version: 1,
    name: "Untitled project",
    width: 1920,
    height: 1080,
    fps: 30,
    assets: [],
    clips: [],
    tracks: [
      createTrack("text"),
      createTrack("effect"),
      createTrack("video"),
      createTrack("audio"),
    ],
  };
}

export function newClip(track: Track, start: number, asset?: Asset): Clip {
  return {
    id: uid(),
    trackId: track.id,
    assetId: asset?.id,
    label: asset?.name ?? (track.kind === "text" ? "Title" : "Soft glow"),
    start,
    source: asset?.initialRange?.start ?? 0,
    length: asset?.initialRange ? asset.initialRange.end - asset.initialRange.start : asset?.duration || 4,
    rate: 1,
    x: 0,
    y: 0,
    scale: 100,
    rotation: 0,
    opacity: 100,
    volume: 100,
    fit: "contain",
    look: "none",
    effects: [],
    fadeIn: 0,
    fadeOut: 0,
    keys: [],
    color: "#FFFFFF",
    fontSize: 7,
    ...(track.kind === "text" ? { text: "", y: 29 } : {}),
    ...(track.kind === "effect" ? { effects: ["glow"] } : {}),
  };
}

export const looks = [
  { id: "none", name: "Original", css: "" },
  {
    id: "blue",
    name: "Blue Hour",
    css: "saturate(1.22) contrast(1.12) hue-rotate(12deg)",
  },
  {
    id: "frost",
    name: "Frost",
    css: "saturate(.66) brightness(1.13) contrast(.91)",
  },
  {
    id: "amber",
    name: "Amber Film",
    css: "sepia(.32) saturate(1.2) contrast(1.13)",
  },
  {
    id: "soft",
    name: "Soft Contrast",
    css: "contrast(.85) brightness(1.08) saturate(.9)",
  },
  {
    id: "nordic",
    name: "Nordic",
    css: "saturate(.72) contrast(1.22) brightness(.96)",
  },
  {
    id: "cinema",
    name: "Cinema",
    css: "saturate(1.32) contrast(1.29) brightness(.91)",
  },
  {
    id: "warm",
    name: "Warm Glow",
    css: "sepia(.22) brightness(1.14) saturate(1.28)",
  },
  {
    id: "vintage",
    name: "Vintage",
    css: "sepia(.48) contrast(.89) saturate(.79)",
  },
  { id: "matte", name: "Matte", css: "contrast(.79) saturate(.86)" },
  { id: "mono", name: "Silver", css: "grayscale(1) contrast(1.23)" },
  { id: "high", name: "High Key", css: "brightness(1.24) saturate(.82)" },
];

export const neutralColorAdjustments = { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0 };
type ColorAdjustments = typeof neutralColorAdjustments;

const basicLooks = new Map<string, Partial<ColorAdjustments>>([
  ["none", {}],
  ["blue", { exposure: -8, contrast: 15, saturation: 22, temperature: -36 }],
  ["frost", { exposure: 26, contrast: -11, saturation: -34, temperature: -34 }],
  ["amber", { exposure: 6, contrast: 16, saturation: 20, temperature: 54 }],
  ["soft", { exposure: 16, contrast: -19, saturation: -10 }],
  ["nordic", { exposure: -8, contrast: 28, saturation: -28, temperature: -24 }],
  ["cinema", { exposure: -18, contrast: 36, saturation: 32, temperature: -12, tint: 8 }],
  ["warm", { exposure: 28, saturation: 28, temperature: 41 }],
  ["vintage", { exposure: 4, contrast: -14, saturation: -21, temperature: 76 }],
  ["matte", { contrast: -26, saturation: -14 }],
  ["mono", { contrast: 29, saturation: -100 }],
  ["high", { exposure: 48, saturation: -18 }],
]);

export function applyClipLook(clip: Clip, id: string): Partial<Clip> {
  const values = basicLooks.get(id);
  if (values) {
    return { ...neutralColorAdjustments, ...values, look: "none", basicLook: id === "none" ? undefined : id };
  }
  return { ...(clip.basicLook && neutralColorAdjustments), look: id, basicLook: undefined };
}

export const effects = [
  { id: "glow", name: "Soft Glow", css: "brightness(1.08) saturate(1.16)" },
  { id: "blur", name: "Lens Blur", css: "blur(4px)" },
  { id: "detail", name: "Detail", css: "contrast(1.18)" },
  { id: "noir", name: "Noir", css: "grayscale(1) contrast(1.32)" },
  { id: "warmth", name: "Heat", css: "sepia(.22) saturate(1.38)" },
  { id: "cold", name: "Cold Shift", css: "hue-rotate(17deg) saturate(1.28)" },
  { id: "wash", name: "Color Wash", css: "contrast(.79) brightness(1.14)" },
  { id: "dark", name: "Low Light", css: "brightness(.73) contrast(1.15)" },
  { id: "bleach", name: "Bleach Bypass", css: "saturate(.35) contrast(1.36)" },
  { id: "moonlight", name: "Day for Night", css: "brightness(.65) contrast(.9) sepia(.32) hue-rotate(170deg)" },
  { id: "golden", name: "Golden Hour", css: "sepia(.28) saturate(1.26) contrast(.93)" },
  { id: "steel", name: "Cold Steel", css: "saturate(.54) sepia(.20) hue-rotate(165deg)" },
  { id: "sepia", name: "Sepia", css: "sepia(1)" },
  { id: "monochrome", name: "Monochrome", css: "grayscale(1)" },
  { id: "hue-shift", name: "Hue Rotate", css: "hue-rotate(45deg)" },
  { id: "saturation-crush", name: "Saturation Crush", css: "saturate(.17)" },
  { id: "vibrance", name: "Vibrance Pop", css: "saturate(1.46)" },
  { id: "faded-matte", name: "Faded Matte", css: "contrast(.76) saturate(.86)" },
  { id: "pastel-wash", name: "Pastel Wash", css: "contrast(.86) saturate(.6) brightness(1.12)" },
  { id: "gaussian", name: "Gaussian Blur", css: "blur(3px)" },
  { id: "box-blur", name: "Box Blur", css: "blur(6px)" },
  { id: "defocus", name: "Defocus", css: "blur(9px)" },
  { id: "half-tone", name: "Soft Monochrome", css: "grayscale(1) contrast(.88) brightness(1.06)" },
];

function rawPose(clip: Clip, t: number): Pose {
  const pose: Pose = {
    at: t,
    x: clip.x,
    y: clip.y,
    scale: clip.scale,
    rotation: clip.rotation,
    opacity: clip.opacity,
  };
  for (const channel of keyChannels) {
    let before = 0;
    let value = clip[channel];
    for (const key of clip.keys) {
      const next = key[channel];
      if (typeof next !== "number") continue;
      if (key.at > t) {
        const amount =
          key.at > before ? clamp((t - before) / (key.at - before), 0, 1) : 0;
        const curve = key.curves?.[channel];
        value += (next - value) * (curve ? curveProgress(amount, curve) : interpolate(amount, clip.interpolation));
        break;
      }
      before = key.at;
      value = next;
    }
    pose[channel] = value;
  }
  return pose;
}

function evaluatedPose(clip: Clip, time: number): Pose {
  const base = rawPose(clip, time);
  if (!clip.transformExpressions) return base;
  const pose = { ...base };
  for (const channel of keyChannels) {
    const expression = clip.transformExpressions?.[channel];
    if (expression) {
      const value = applyTransformExpression(expression, base, channel, time + (clip.expressionOffset ?? 0));
      if (Number.isFinite(value)) pose[channel] = value;
    }
  }
  if (clip.transformExpressions?.scale) pose.scale = clamp(pose.scale, 5, 400);
  if (clip.transformExpressions?.opacity) pose.opacity = clamp(pose.opacity, 0, 100);
  return pose;
}

export function poseAt(clip: Clip, time: number): Pose {
  const pose = evaluatedPose(clip, time);
  const peers = transformScope.get(clip);
  if (!peers || !clip.motionParent) return pose;
  let current = peers?.get(clip.id);
  let referenceTime = clip.motionParentAt ?? 0;
  const seen = new Set([clip.id]);
  while (current?.motionParent && !seen.has(current.motionParent) && seen.size <= 8) {
    const parent = peers?.get(current.motionParent);
    if (!parent) break;
    const shift = current.start - parent.start;
    time = clamp(time + shift, 0, parent.length);
    referenceTime = clamp(referenceTime + shift, 0, parent.length);
    const at = evaluatedPose(parent, time);
    const origin = evaluatedPose(parent, referenceTime);
    pose.x += at.x - origin.x;
    pose.y += at.y - origin.y;
    pose.rotation += at.rotation - origin.rotation;
    pose.scale *= at.scale / Math.max(5, origin.scale);
    current = parent;
    seen.add(parent.id);
  }
  if (seen.size > 1) pose.scale = clamp(pose.scale, 5, 400);
  return pose;
}

export function preserveTransformScope(source: Clip, copy: Clip): Clip {
  const scope = transformScope.get(source);
  if (scope && source !== copy) transformScope.set(copy, scope);
  return copy;
}

export function transitionAt(
  clip: Clip,
  source?: Clip,
): CutTransition | undefined {
  const transition = clip.transition;
  if (
    !transition ||
    !source ||
    source.trackId !== clip.trackId ||
    clip.start <= source.start ||
    transition.duration <= 0 ||
    Math.abs(endOf(source) - clip.start - (transition.centered || cutEdit(transition.kind) ? 0 : transition.duration)) > 0.002
  )
    return;
  return transition;
}

export function cutPairs(project: Project): Map<string, string> {
  const map = new Map<string, string>();
  const lanes = new Map<string, Clip[]>();
  for (const clip of project.clips) {
    if (!clip.assetId) continue;
    const clips = lanes.get(clip.trackId);
    if (clips) clips.push(clip);
    else lanes.set(clip.trackId, [clip]);
  }
  for (const track of project.tracks) {
    if (track.kind !== "video" || track.locked) continue;
    const clips = lanes.get(track.id) ?? [];
    clips.sort((a, b) => a.start - b.start);
    for (let index = 1; index < clips.length; index++) {
      const from = clips[index - 1],
        to = clips[index];
      if (to.start <= from.start) continue;
      if (
        Math.abs(endOf(from) - to.start) < 0.002 ||
        transitionAt(to, from)
      )
        map.set(to.id, from.id);
    }
  }
  return map;
}

export function animationScale(clip: Clip, offset: number) {
  const inProgress = clip.zoomIn ? clamp(offset / clip.zoomIn, 0, 1) : 1;
  const outProgress = clip.zoomOut
    ? clamp((clip.length - offset) / clip.zoomOut, 0, 1)
    : 1;
  return 1 + 0.2 * Math.max(1 - inProgress, 1 - outProgress);
}

export function opacityAt(clip: Clip, offset: number, skipFadeIn = false) {
  const fadeIn = Math.max(skipFadeIn ? 0 : clip.fadeIn, clip.visualFadeIn ?? 0);
  const fadeOut = Math.max(clip.fadeOut, clip.visualFadeOut ?? 0);
  return (
    (poseAt(clip, offset).opacity / 100) *
    Math.min(
      1,
      fadeIn > 0 ? offset / fadeIn : 1,
      fadeOut > 0 ? (clip.length - offset) / fadeOut : 1,
    )
  );
}

export function sliceClip(clip: Clip, from: number, length: number): Clip {
  const pose = rawPose(clip, from);
  const animated = keyChannels.filter((channel) =>
    clip.keys.some((key) => typeof key[channel] === "number"),
  );
  const boundary = (time: number, at: number): Key => {
    const values = rawPose(clip, time);
    return Object.assign(
      { at },
      Object.fromEntries(
        animated.map((channel) => [channel, values[channel]]),
      ),
    );
  };
  const keys: Key[] = clip.keys.length ? [
    boundary(from, 0),
    ...clip.keys.filter((key) => key.at > from && key.at < from + length)
      .map(({ curves: _curves, ...key }) => ({ ...key, at: key.at - from })),
    boundary(from + length, length),
  ] : [];
  const keysByTime = new Map(keys.map((key) => [key.at, key]));
  const cutBands = clip.audioStrip?.fx?.spectralNotches;
  const frameInputs = from && clip.frameInputs ? Object.fromEntries(Object.entries(clip.frameInputs).map(([id, input]) => {
    if (input.track?.length && ["subject-isolation", "point-mask", "point-repair", "object-repair", "portrait-relight", "portrait-retouch"].includes(id))
      return [id, { ...input, track: input.track.map((key) => ({ ...key, at: key.at - from })) }];
    if (input.regions?.length && ["face-obscure", "screen-obscure", "plate-obscure", "eye-contact"].includes(id))
      return [id, { ...input, regions: input.regions.map((track) => track.map(([at, ...values]) => [at - from, ...values])) }];
    return [id, input];
  })) : clip.frameInputs;
  for (const channel of animated) {
    let previous = 0;
    for (const key of clip.keys) {
      if (typeof key[channel] !== "number") continue;
      const width = key.at - previous;
      const handles = key.curves?.[channel];
      const keptStart = Math.max(from, previous);
      const keptEnd = Math.min(from + length, key.at);
      if (handles && width > 0 && keptEnd > keptStart) {
        const destination = keptEnd === from + length ? keys.at(-1) : keysByTime.get(keptEnd - from);
        if (destination) destination.curves = {
          ...destination.curves,
          [channel]: cropCurve(handles, (keptStart - previous) / width, (keptEnd - previous) / width),
        };
      }
      previous = key.at;
    }
  }
  return {
    ...clip,
    start: clip.start + from,
    ...(clip.motionParent && { motionParentAt: (clip.motionParentAt ?? 0) - from }),
    ...(clip.transformExpressions && { expressionOffset: (clip.expressionOffset ?? 0) + from }),
    ...(clip.cornerPin?.length && { cornerPin: [{ at: 0, corners: cornerPinAt(clip.cornerPin, from) },
      ...clip.cornerPin.filter(({ at }) => at > from && at < from + length).map((key) => ({ ...key, at: key.at - from })),
      { at: length, corners: cornerPinAt(clip.cornerPin, from + length) }] }),
    source: clip.source + from * clip.rate,
    length,
    x: pose.x,
    y: pose.y,
    scale: pose.scale,
    rotation: pose.rotation,
    opacity: pose.opacity,
    masks: clip.masks?.map((mask) => sliceMask(mask, from, length)),
    frameInputs,
    audioAutomation: sliceAudioAutomation(clip.audioAutomation, from, length),
    audioStrip: clip.audioStrip && cutBands ? { ...clip.audioStrip, fx: { ...clip.audioStrip.fx,
      spectralNotches: cutBands.map((band) => ({ ...band, start: Math.max(0, band.start - from), end: Math.min(length, band.end - from) }))
        .filter((band) => band.end > band.start) } } : clip.audioStrip,
    transition:
      from === 0 && clip.transition && clip.transition.duration < length
        ? clip.transition
        : undefined,
    keys,
    fadeIn: Math.min(length, Math.max(0, clip.fadeIn - from)),
    fadeOut: Math.min(
      length,
      Math.max(0, from + length - (clip.length - clip.fadeOut)),
    ),
    wordTiming: clip.wordTiming?.map((word) => ({
      ...word, start: Math.max(0, word.start - from), end: Math.min(length, word.end - from),
    })).filter((word) => word.end > word.start),
  };
}

export function timecode(value: number, fps: number) {
  const frames = Math.max(0, Math.floor(value * fps + 0.00001));
  const fields = [
    Math.floor(frames / fps / 3600),
    Math.floor(frames / fps / 60) % 60,
    Math.floor(frames / fps) % 60,
    frames % fps,
  ];
  return fields.map((n) => String(n).padStart(2, "0")).join(":");
}

export function editRange(project: Project): EditRange | undefined {
  if (project.rangeIn == null || project.rangeOut == null) return;
  const duration = durationOf(project);
  const start = clamp(project.rangeIn, 0, duration),
    end = clamp(project.rangeOut, 0, duration);
  return end - start >= 1 / project.fps - 0.0001 ? { start, end } : undefined;
}
