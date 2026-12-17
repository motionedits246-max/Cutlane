import { connectAudioEffectPreview } from "./audio-preview-preset";
import { stockSounds } from "./stock-sounds";
import { cropCurve, curveProgress } from "./transform-curves";
import type { Asset, AudioRole, Clip, Project, Track } from "./model";

export const audioPresets = {
  podcast: "Podcast", radio: "Radio", phone: "Telephone", cinema: "Cinema", hall: "Hall", phonefix: "Fix phone mic",
} as const;

export type AudioFx = {
  preset?: keyof typeof audioPresets;
  voiceFix?: number;
  eqHz?: number;
  eqDb?: number;
  eqQ?: number;
  compressorDb?: number;
  ratio?: number;
  limiterDb?: number;
  gateDb?: number;
  deEss?: number;
  denoise?: number;
  hum?: 50 | 60;
  declick?: boolean;
  roomReduction?: number;
  reflectionMs?: number;
  reflectionDepth?: number;
  spectralNotches?: { start: number; end: number; low: number; high: number }[];
};

export const roleTools: Partial<Record<AudioRole, { name: string; fx: Partial<AudioFx> }>> = {
  dialogue: { name: "Clean and level dialogue", fx: { voiceFix: 65, preset: "podcast" } },
  description: { name: "Level narration", fx: { preset: "podcast" } },
  music: { name: "Protect music peaks", fx: { limiterDb: -2 } },
  effects: { name: "Tame effect transients", fx: { compressorDb: -15, ratio: 2, limiterDb: -2 } },
  ambience: { name: "Reduce background hiss", fx: { denoise: 6 } },
};

export function suggestedAudioRole(asset: Asset | undefined, label: string): AudioRole | undefined {
  if (asset?.recordingKind === "microphone" || asset?.transcript?.length) return "dialogue";
  const library = stockSounds.find(({ id }) => asset?.stockSound?.startsWith(`${id}/`));
  if (library) return library.kind === "music" ? "music" : "effects";
  const name = `${asset?.name ?? ""} ${label}`.replace(/[_-]/g, " ").toLowerCase();
  if (/(voice ?over|dialogue|narration|speech|interview|voice)/.test(name)) return "dialogue";
  if (/(music|song|instrumental|soundtrack|score|bgm)/.test(name)) return "music";
  if (/(ambient|ambience|room tone|roomtone|atmosphere)/.test(name)) return "ambience";
  if (/(sfx|foley|whoosh|hit|riser|sound effect)/.test(name)) return "effects";
}

export type AudioStrip = {
  gain?: number;
  pan?: number;
  channel?: "mono" | "left" | "right";
  surround?: "front" | "center" | "rear" | "lfe";
  fx?: AudioFx;
};

export type AudioMix = {
  buses?: Partial<Record<AudioRole | "unassigned", AudioStrip>>;
  master?: AudioStrip;
  duckDepthDb?: number;
  duckReleaseMs?: number;
  smoothEdges?: boolean;
};

export type AudioPoint = { at: number; value: number; curve?: import("./transform-curves").CurveHandles };
export type AudioEnvelope = "gain" | "pan";
export type AudioAutomation = Partial<Record<AudioEnvelope, AudioPoint[]>>;

export const envelopeBounds = {
  gain: { min: 0, max: 200, fallback: 100, label: "Volume envelope" },
  pan: { min: -100, max: 100, fallback: 0, label: "Pan envelope" },
};

export function readEnvelope(points: AudioPoint[] | undefined, at: number, fallback: number) {
  if (!points?.length) return fallback;
  const first = points[0];
  if (at <= first.at) return first.value;
  for (let i = 1; i < points.length; i++) {
    const next = points[i];
    if (at > next.at) continue;
    const prior = points[i - 1];
    const raw = (at - prior.at) / Math.max(0.000001, next.at - prior.at);
    const weight = next.curve ? curveProgress(raw, next.curve) : raw;
    return prior.value + (next.value - prior.value) * weight;
  }
  return points[points.length - 1].value;
}

export function sliceAudioAutomation(automation: AudioAutomation | undefined, from: number, length: number) {
  if (!automation) return;
  const slice = (channel: AudioEnvelope) => {
    const points = automation[channel];
    if (!points?.length) return undefined;
    const fallback = envelopeBounds[channel].fallback;
    const trimmed: AudioPoint[] = [
      { at: 0, value: readEnvelope(points, from, fallback) },
      ...points.filter(({ at }) => at > from && at < from + length).map(({ at, value }) => ({ at: at - from, value })),
      { at: length, value: readEnvelope(points, from + length, fallback) },
    ];
    for (let i = 1; i < trimmed.length; i++) {
      const at = from + trimmed[i].at;
      const index = points.findIndex((point) => point.at + 1e-8 >= at);
      if (index <= 0 || !points[index].curve) continue;
      const left = points[index - 1].at;
      const span = points[index].at - left;
      if (span > 0) trimmed[i].curve = cropCurve(points[index].curve!, Math.max(0, (from + trimmed[i - 1].at - left) / span),
        Math.min(1, (at - left) / span));
    }
    return trimmed;
  };
  return { gain: slice("gain"), pan: slice("pan") };
}

export type LoudnessReport = {
  integrated: number | null;
  momentaryMax: number | null;
  shortTermMax: number | null;
  truePeak: number | null;
  samples: { at: number; momentary: number | null; shortTerm: number | null }[];
};

export const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Convert clip/strip volume percentage (0-200%) to decibels (-60 to +6 dB). */
export function gainPercentToDb(percent: number): number {
  const safe = limit(percent, 0, 200);
  if (safe <= 0.05) return -60;
  return Number((20 * Math.log10(safe / 100)).toFixed(1));
}

/** Convert decibels (-60 to +6 dB) back to clip/strip volume percentage (0-200%). */
export function dbToGainPercent(db: number): number {
  if (!Number.isFinite(db) || db <= -59.5) return 0;
  return Math.round(limit(100 * Math.pow(10, limit(db, -60, 6) / 20), 0, 200));
}

/** Convert stereo peak pair to Left/Right channel dB levels (-60..0) and signed imbalance. */
export function channelDbReadout(leftPeak: number, rightPeak: number) {
  const toDb = (peak: number) => (peak <= 0.001 ? -60 : Number(Math.max(-60, 20 * Math.log10(peak)).toFixed(1)));
  const leftDb = toDb(leftPeak);
  const rightDb = toDb(rightPeak);
  return { leftDb, rightDb, deltaDb: Number((rightDb - leftDb).toFixed(1)) };
}
export const roleOf = (clip: Clip, track: Track, inherited?: AudioRole) => clip.audioRole ?? track.audioRole ?? inherited ?? "unassigned";

export function previewStrip(project: Project, clip: Clip, track: Track, outer?: Track, inheritedRole?: AudioRole, at = 0) {
  const bus = project.audioMix?.buses?.[roleOf(clip, track, inheritedRole)];
  const strips = [clip.audioStrip, track.audioStrip, outer?.audioStrip, bus, project.audioMix?.master];
  const automatedGain = limit(readEnvelope(clip.audioAutomation?.gain, at, 100), 0, 200) / 100;
  const automatedPan = limit(readEnvelope(clip.audioAutomation?.pan, at, 0), -100, 100) / 100;
  let left = automatedGain * (1 - Math.max(0, automatedPan));
  let right = automatedGain * (1 + Math.min(0, automatedPan));
  for (const strip of strips) {
    const gain = limit(strip?.gain ?? 100, 0, 200) / 100;
    const pan = limit(strip?.pan ?? 0, -100, 100) / 100;
    left *= gain * (1 - Math.max(0, pan));
    right *= gain * (1 + Math.min(0, pan));
  }
  return { left, right };
}

let previewContext: AudioContext | undefined;
let previewBus: GainNode | undefined;
let previewMeters: [AnalyserNode, AnalyserNode] | undefined;
const meterSamples = new Float32Array(1024);

export function previewPeaks(): [number, number] | undefined {
  if (!previewMeters || previewContext?.state !== "running") return;
  const peak = (meter: AnalyserNode) => {
    meter.getFloatTimeDomainData(meterSamples);
    let maximum = 0;
    for (const sample of meterSamples) maximum = Math.max(maximum, Math.abs(sample));
    return maximum;
  };
  return [peak(previewMeters[0]), peak(previewMeters[1])];
}
const routers = new WeakMap<HTMLMediaElement, {
  nodes: AudioNode[]; effectNodes: AudioNode[]; stereo: GainNode; splitter: ChannelSplitterNode;
  left: GainNode; right: GainNode; channel?: AudioStrip["channel"]; effect?: AudioFx["preset"];
}>();

export function resumePreviewAudio() {
  if (typeof AudioContext !== "function") return;
  try {
    if (!previewContext) {
      const context = new AudioContext();
      const bus = context.createGain();
      bus.channelCount = 2;
      bus.channelCountMode = "explicit";
      const splitter = context.createChannelSplitter(2);
      const meters: [AnalyserNode, AnalyserNode] = [context.createAnalyser(), context.createAnalyser()];
      bus.connect(context.destination);
      bus.connect(splitter);
      meters.forEach((meter, index) => { meter.fftSize = meterSamples.length; splitter.connect(meter, index); });
      previewContext = context;
      previewBus = bus;
      previewMeters = meters;
    }
    if (previewContext.state === "suspended") void previewContext.resume().catch(() => {});
  } catch { /* Element playback remains available. */ }
}

export function applyPreviewStrip(element: HTMLMediaElement, left: number, right: number, measure = true, channel?: AudioStrip["channel"], effect?: AudioFx["preset"]) {
  const context = previewContext;
  let router = routers.get(element);
  if (!router && measure && previewBus && context?.state === "running" && element.crossOrigin === "anonymous") {
    try {
      const stereo = context.createGain();
      stereo.channelCountMode = "explicit";
      stereo.channelCount = 2;
      const splitter = context.createChannelSplitter(2);
      const merger = context.createChannelMerger(2);
      const leftGain = context.createGain();
      const rightGain = context.createGain();
      const source = context.createMediaElementSource(element);
      source.connect(stereo).connect(splitter);
      splitter.connect(leftGain, 0).connect(merger, 0, 0);
      splitter.connect(rightGain, 1).connect(merger, 0, 1);
      merger.connect(previewBus);
      router = { nodes: [source, stereo, splitter, merger, leftGain, rightGain], effectNodes: [],
        stereo, splitter, left: leftGain, right: rightGain };
      routers.set(element, router);
    } catch { /* Fall back to the element where Web Audio is unavailable. */ }
  }
  if (router && context) {
    if (router.effect !== effect) {
      router.stereo.disconnect();
      router.effectNodes.forEach((node) => node.disconnect());
      try {
        router.effectNodes = connectAudioEffectPreview(context, router.stereo, router.splitter, effect);
      } catch {
        router.stereo.disconnect();
        router.stereo.connect(router.splitter);
        router.effectNodes = [];
      }
      router.effect = effect;
    }
    if (router.channel !== channel) {
      router.splitter.disconnect();
      router.splitter.connect(router.left, channel === "right" ? 1 : 0);
      router.splitter.connect(router.right, channel === "left" ? 0 : 1);
      router.channel = channel;
    }
    element.volume = 1;
    router.left.gain.setTargetAtTime(limit(left, 0, 2), context.currentTime, 0.006);
    router.right.gain.setTargetAtTime(limit(right, 0, 2), context.currentTime, 0.006);
  } else {
    element.volume = limit(Math.max(left, right), 0, 1);
  }
}

export function releasePreviewStrip(element: HTMLMediaElement) {
  const router = routers.get(element);
  if (router) [...router.nodes, ...router.effectNodes].forEach((node) => node.disconnect());
  routers.delete(element);
}

const maxGainKeys = 64;
const gainBounds = envelopeBounds.gain;

export function gainKeyTime(at: number, length: number, fps: number) {
  return limit(Math.round(at * fps) / fps, 0, length);
}

export function gainKeyAt(points: AudioPoint[], at: number) {
  return points.find((point) => Math.abs(point.at - at) < .000001);
}

export function editGainKey(points: AudioPoint[], at: number, value: number, length: number, fps: number, moving?: AudioPoint) {
  let time = gainKeyTime(at, length, fps);
  const original = moving ?? gainKeyAt(points, time);
  if (!original && points.length >= maxGainKeys) return points;
  if (moving) {
    const index = points.indexOf(moving);
    const previous = points[index - 1];
    const next = points[index + 1];
    // A trimmed edge may be between frames. Keep its current position available.
    const first = previous ? Math.min(moving.at, (Math.floor(previous.at * fps + 1e-7) + 1) / fps) : 0;
    const last = next ? Math.max(moving.at, (Math.ceil(next.at * fps - 1e-7) - 1) / fps) : length;
    time = at === moving.at ? moving.at : limit(time, first, last);
  }
  const next = { ...original, at: time, value: limit(value, gainBounds.min, gainBounds.max) };
  if (original?.at === next.at && original.value === next.value) return points;
  return [...points.filter((point) => point !== original), next].sort((a, b) => a.at - b.at);
}

export function gainKeyDecibels(value: number) {
  return value <= 0 ? "−∞ dB" : `${(20 * Math.log10(value / 100)).toFixed(1)} dB`;
}

export function clipWaveform(clip: Pick<Clip, "source" | "length" | "rate">, asset: Asset | undefined, pixels: number) {
  const peaks = asset?.peaks;
  if (!asset?.duration || !peaks?.length || clip.rate <= 0) return undefined;
  const first = limit(clip.source / asset.duration, 0, 1) * peaks.length;
  const last = limit((clip.source + clip.length * clip.rate) / asset.duration, 0, 1) * peaks.length;
  if (last <= first) return undefined;
  const count = Math.min(180, Math.max(1, Math.floor(pixels / 3)), Math.max(1, Math.ceil(last - first)));
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor(first + (last - first) * index / count);
    const end = Math.ceil(first + (last - first) * (index + 1) / count);
    let peak = 0;
    for (let i = start; i < end && i < peaks.length; i++) peak = Math.max(peak, peaks[i]);
    return peak;
  });
}
