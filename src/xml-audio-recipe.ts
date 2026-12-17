import { connectAudioEffectPreview } from "./audio-preview-preset";
import { parseAiSound, renderAiSound, type AiSoundEffect } from "./ai-audio";
import { createTrack, endOf, newClip, roundTime, type Asset, type Clip, type Project } from "./model";
import { audioPresets, type AudioPoint } from "./audio-mix";

export type XmlSoundKind = AiSoundEffect;
export type XmlAudioSettings = { gain?: number; fadeIn?: number; fadeOut?: number; pan?: number; effect?: keyof typeof audioPresets };
export type XmlSoundSettings = {
  kind: XmlSoundKind;
  duration?: number;
  gain?: number;
  title?: string;
  tone?: number;
  intensity?: number;
  seed?: number;
  start?: number;
};

function checked(value: number | undefined, lower: number, upper: number, label: string) {
  if (value === undefined) return;
  if (typeof value !== "number" || !Number.isFinite(value) || value < lower || value > upper) {
    throw new Error(`${label} must be between ${lower} and ${upper}.`);
  }
  return value;
}

function fadePoints(length: number, fadeIn: number, fadeOut: number): AudioPoint[] {
  // Fit both ramps to short clips without reversing points or changing their ratio.
  const scale = Math.min(1, length / (fadeIn + fadeOut));
  const head = fadeIn * scale;
  const tail = fadeOut * scale;
  const points: AudioPoint[] = [{ at: 0, value: head > 0 ? 0 : 100 }];
  if (head > 0) points.push({ at: head, value: 100 });
  if (tail > 0 && length - tail > (points.at(-1)?.at ?? 0) + 1e-7) {
    points.push({ at: length - tail, value: 100 });
  }
  if (tail > 0) points.push({ at: length, value: 0 });
  return points;
}

/** A recipe's audio fades must not touch visual opacity or overwrite hand-authored gain keyframes. */
export function applyXmlAudioSettings(clip: Clip, settings: XmlAudioSettings): Clip {
  const gain = checked(settings.gain, 0, 200, "Audio gain");
  const pan = checked(settings.pan, -100, 100, "Audio pan");
  const effect = settings.effect;
  if (effect !== undefined && !Object.hasOwn(audioPresets, effect)) throw new Error("Unknown audio effect preset.");
  const fadeIn = checked(settings.fadeIn, 0, 30, "Audio fade-in") ?? 0;
  const fadeOut = checked(settings.fadeOut, 0, 30, "Audio fade-out") ?? 0;
  let automation = clip.audioAutomation;
  if (fadeIn > 0 || fadeOut > 0) {
    if (!Number.isFinite(clip.length) || clip.length <= 0) throw new Error("Select a clip with a positive duration before adding sound fades.");
    const existing = automation?.gain;
    if (existing?.some((point) => point.value !== 100)) {
      throw new Error("This clip already has edited audio gain keyframes. Apply the recipe fades to another clip or adjust the existing gain envelope.");
    }
    automation = { ...automation, gain: fadePoints(clip.length, fadeIn, fadeOut) };
  }
  if (gain === undefined && pan === undefined && effect === undefined && automation === clip.audioAutomation) return clip;
  const audioStrip = pan === undefined && effect === undefined ? undefined : {
    ...clip.audioStrip,
    ...(pan === undefined ? {} : { pan }),
    ...(effect === undefined ? {} : { fx: { ...clip.audioStrip?.fx, preset: effect } }),
  };
  return {
    ...clip,
    ...(gain === undefined ? {} : { volume: gain }),
    ...(audioStrip === undefined ? {} : { audioStrip }),
    ...(automation === clip.audioAutomation ? {} : { audioAutomation: automation }),
  };
}

/** Generate the source audio only. Keep recipe gain on the editable clip, not baked into the source. */
export async function renderXmlSound(settings: XmlSoundSettings, signal?: AbortSignal): Promise<File> {
  checked(settings.gain, 0, 200, "Sound gain");
  checked(settings.start, 0, 24 * 3600, "Sound start");
  if (settings.seed !== undefined && !Number.isInteger(settings.seed)) throw new Error("Sound seed must be an integer.");
  const spec = parseAiSound({
    effect: settings.kind, duration: settings.duration, title: settings.title,
    tone: settings.tone, intensity: settings.intensity, seed: settings.seed,
  });
  return renderAiSound(spec, signal);
}

/** Import an already probed/generated audio asset and add a clip to an editable audio lane. */
export function placeXmlSound(project: Project, asset: Asset, settings: XmlSoundSettings, fallbackStart = 0): Project {
  if (asset.kind !== "audio" || !asset.audio || !Number.isFinite(asset.duration) || asset.duration <= 0) {
    throw new Error("The recipe sound is not readable audio.");
  }
  const gain = checked(settings.gain, 0, 200, "Sound gain") ?? 100;
  const at = checked(settings.start, 0, 24 * 3600, "Sound start") ?? (Number.isFinite(fallbackStart) ? Math.max(0, fallbackStart) : 0);
  const start = roundTime(at, project.fps);
  const audibleSolo = project.tracks.some((track) => track.kind === "audio" && track.solo && !track.muted);
  const existing = project.tracks.find((track) => track.kind === "audio" && !track.locked && !track.muted && !track.hidden
    && (!audibleSolo || track.solo)
    && !project.clips.some((clip) => clip.trackId === track.id && clip.start < start + asset.duration - .00001 && endOf(clip) > start + .00001));
  // If an existing track is soloed, the new lane must join the solo group without
  // unmuting or changing the state of any other track.
  const newLane = () => ({
    ...createTrack("audio", project.tracks.filter(({ kind }) => kind === "audio").length + 1),
    ...(audibleSolo ? { solo: true } : {}),
  });
  const lane = existing ?? newLane();
  const clip: Clip = { ...newClip(lane, start, asset), volume: gain, audioRole: "effects" };
  return {
    ...project,
    assets: project.assets.some(({ id }) => id === asset.id) ? project.assets : [...project.assets, asset],
    tracks: existing ? project.tracks : [...project.tracks, lane],
    clips: [...project.clips, clip],
  };
}

const auditionRate = 48_000;
const auditionLength = 4;

function previewPcm(buffer: AudioBuffer): File {
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const data = new ArrayBuffer(44 + left.length * 4);
  const view = new DataView(data);
  const text = (at: number, input: string) => [...input].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, data.byteLength - 8, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, auditionRate, true); view.setUint32(28, auditionRate * 4, true);
  view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, data.byteLength - 44, true);
  const pcm = (value: number) => Math.round(Math.min(1, Math.max(-1, value)) * 32767);
  for (let i = 0; i < left.length; ++i) {
    view.setInt16(44 + i * 4, pcm(left[i]), true);
    view.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  return new File([data], "Audio effect preview.wav", { type: "audio/wav" });
}

/** Create the same 4-second dry/wet sample, baking only the optional FX for
 * audition. The preview Viewer (and real timeline) applies gain, pan and fades
 * with the editable project mixer, exactly once. */
export async function renderXmlAudioPreview(settings: XmlAudioSettings, signal?: AbortSignal): Promise<File> {
  const stop = () => { if (signal?.aborted) throw new DOMException("Audio preview canceled.", "AbortError"); };
  stop();
  const preset = settings.effect;
  if (preset !== undefined && !Object.hasOwn(audioPresets, preset)) throw new Error("Unknown audio effect preset.");
  const dry = await renderAiSound(parseAiSound({
    title: "Audio effect preview", duration: auditionLength, intensity: .56, seed: 731,
    layers: [
      { wave: "triangle", fromHz: 102, toHz: 160, duration: 1.25, gain: .40, envelope: "fall" },
      { wave: "noise", fromHz: 6300, toHz: 900, duration: 1.01, gain: .52, envelope: "swell", pan: -.19 },
      { wave: "triangle", fromHz: 162, toHz: 93, start: 1.08, duration: 1.31, gain: .44, envelope: "fall" },
      { wave: "noise", fromHz: 3900, toHz: 410, start: 1.48, duration: 1.29, gain: .46, envelope: "swell", pan: .17 },
      { wave: "triangle", fromHz: 92, toHz: 145, start: 2.46, duration: 1.40, gain: .49, envelope: "fall" },
      { wave: "noise", fromHz: 7200, toHz: 980, start: 2.57, duration: 1.10, gain: .50, envelope: "swell" },
    ],
  }), signal);
  stop();
  if (!preset) return dry;
  if (typeof OfflineAudioContext !== "function") throw new Error("Audio effect preview isn’t supported by this browser.");
  const context = new OfflineAudioContext(2, auditionRate * auditionLength, auditionRate);
  const samples = await context.decodeAudioData(await dry.arrayBuffer());
  stop();
  const source = context.createBufferSource();
  source.buffer = samples;
  connectAudioEffectPreview(context, source, context.destination, preset);
  source.start(0);
  const filtered = await context.startRendering();
  stop();
  return previewPcm(filtered);
}
