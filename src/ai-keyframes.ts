import { envelopeBounds } from "./audio-mix";
import { keyChannels, roundTime, type Clip, type Key, type KeyChannel, type Project } from "./model";
import type { CurveHandles, TransformCurve } from "./transform-curves";

const bounds = {
  x: { min: -150, max: 150 },
  y: { min: -150, max: 150 },
  scale: { min: 5, max: 400 },
  rotation: { min: -360, max: 360 },
  opacity: { min: 0, max: 100 },
  gain: envelopeBounds.gain,
  pan: envelopeBounds.pan,
} as const;
type Channel = keyof typeof bounds;
type KeyPoint = { at: number; value: number; curve?: TransformCurve };
const channels = [...keyChannels, "gain", "pan"] as const;
const easing = {
  linear: [1 / 3, 2 / 3],
  smooth: [0, 1],
  "ease-in": [0, 1 / 3],
  "ease-out": [2 / 3, 1],
} satisfies Record<string, CurveHandles>;

export const aiChannelSchema = "'x'|'y'|'scale'|'size'|'rotation'|'opacity'|'gain'|'volume'|'pan'";
export const aiKeyPointSchema = `{ channel: ${aiChannelSchema}, at?: number, timelineAt?: number, value: number, curve?: 'linear'|'smooth'|'ease-in'|'ease-out'|[number, number]|[number, number, number, number]|null }`;
const near = (a: number, b: number) => Math.abs(a - b) < 0.0001;
const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at;
const audioChannel = (channel: Channel): channel is "gain" | "pan" => channel === "gain" || channel === "pan";

function number(raw: unknown, label: string): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) throw new Error(`${label} must be a finite number.`);
  return raw;
}

function parseChannel(raw: unknown): Channel {
  const name = raw === "size" ? "scale" : raw === "volume" ? "gain" : raw;
  if (typeof name === "string" && Object.hasOwn(bounds, name)) return name as Channel;
  throw new Error("Choose x, y, scale (size), rotation, opacity, gain (volume), or pan for the keyframe.");
}

function parseCurve(raw: unknown, channel: Channel): TransformCurve | undefined {
  if (raw === null) return undefined;
  if (typeof raw === "string" && Object.hasOwn(easing, raw)) return [...easing[raw as keyof typeof easing]];
  if (Array.isArray(raw) && raw.every((item) => typeof item === "number" && item >= 0 && item <= 1)) {
    if (raw.length === 2) return [raw[0], raw[1]];
    if (raw.length === 4 && !audioChannel(channel) && raw[0] <= raw[2]) {
      return [raw[0], raw[1], raw[2], raw[3]];
    }
  }
  throw new Error("Choose linear, smooth, ease-in, ease-out, two handles from 0 to 1, four ordered transform controls [x1,y1,x2,y2] (x1 ≤ x2), or null for default easing.");
}

function pointsFor(clip: Clip, channel: Channel): KeyPoint[] {
  if (audioChannel(channel)) return clip.audioAutomation?.[channel] ?? [];
  return clip.keys.flatMap((key) => typeof key[channel] === "number"
    ? [{ at: key.at, value: key[channel], curve: key.curves?.[channel] }]
    : []);
}

function setPoint(clip: Clip, channel: Channel, at: number, point?: KeyPoint): Clip {
  if (audioChannel(channel)) {
    const points = (clip.audioAutomation?.[channel] ?? []).filter((existing) => !near(existing.at, at));
    if (point) {
      if (point.curve?.length === 4) throw new Error("Audio automation uses two vertical handles.");
      points.push({ ...point, curve: point.curve });
    }
    return { ...clip, audioAutomation: { ...clip.audioAutomation, [channel]: points.sort(byTime) } };
  }
  const slot = clip.keys.find((key) => near(key.at, at));
  const changed: Key = { ...slot, at: slot?.at ?? at };
  const curves: Partial<Record<KeyChannel, TransformCurve>> = { ...slot?.curves };
  if (point) changed[channel] = point.value;
  else delete changed[channel];
  if (point?.curve) curves[channel] = point.curve;
  else delete curves[channel];
  if (Object.keys(curves).length) changed.curves = curves;
  else delete changed.curves;
  const keys = clip.keys.filter((key) => !near(key.at, at));
  if (keyChannels.some((key) => typeof changed[key] === "number")) keys.push(changed);
  return { ...clip, keys: keys.sort(byTime) };
}

function timeFor(
  args: Record<string, unknown>,
  clip: Clip,
  fps: number,
  fallback: number | undefined,
  channel: Channel,
  destination = false,
) {
  const absolute = destination ? args.toTimelineAt : args.timelineAt;
  const relative = destination ? args.to : args.at;
  if (absolute !== undefined && relative !== undefined) throw new Error("Choose either clip-relative time or timeline time, not both.");
  const raw = absolute !== undefined ? number(absolute, "Timeline time") - clip.start
    : relative !== undefined ? number(relative, "Clip time") : fallback;
  if (raw === undefined || !Number.isFinite(raw) || raw < -0.0001 || raw > clip.length + 0.0001) {
    throw new Error(`Keyframe time must be within "${clip.label}" (0–${Number(clip.length.toFixed(3))}s relative to the clip).`);
  }
  const exact = pointsFor(clip, channel).find((point) => near(point.at, raw));
  if (exact) return exact.at; // can edit imported or retimed keys that fall between frames
  return Math.max(0, Math.min(clip.length, roundTime(raw, fps)));
}

export function resolveAiKeyframeClip(project: Project, selectedId: string | undefined, rawId: unknown, editing: boolean): Clip {
  if (rawId !== undefined && (typeof rawId !== "string" || !rawId.trim())) throw new Error("clipId must be a nonempty clip ID.");
  const id = rawId ?? selectedId;
  const clip = id ? project.clips.find((candidate) => candidate.id === id) : project.clips.length === 1 ? project.clips[0] : undefined;
  if (!clip) throw new Error(id ? "That clip ID does not exist in the current timeline." : "Select a clip or provide its clipId.");
  if (editing && !project.tracks.some(({ id, locked }) => id === clip.trackId && !locked)) {
    throw new Error("The source track is locked. Unlock it before editing keyframes.");
  }
  return clip;
}

export function listAiKeyframes(clip: Clip, args: Record<string, unknown>) {
  const wanted = args.channel === undefined ? channels : [parseChannel(args.channel)];
  const offset = args.offset === undefined ? 0 : number(args.offset, "Offset");
  const limit = args.limit === undefined ? 6 : number(args.limit, "Limit");
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 6) {
    throw new Error("Use a nonnegative integer offset and a limit from 1 to 6.");
  }
  const all = wanted.flatMap((channel) => pointsFor(clip, channel).map(({ at, value, curve }) => ({ channel, at, value, curve }))).sort(byTime);
  return JSON.stringify({
    clipId: clip.id, clipStart: clip.start, duration: clip.length,
    count: all.length, nextOffset: offset + limit < all.length ? offset + limit : null, keys: all.slice(offset, offset + limit),
  });
}

export function editAiKeyframes(
  tool: string, original: Clip, args: Record<string, unknown>, fps: number, playhead: number,
): { clip: Clip; output: string } {
  if (tool === "timeline.add_keyframe" || tool === "timeline.set_keyframes") {
    const points = tool === "timeline.add_keyframe" ? [args] : args.points;
    if (!Array.isArray(points) || !points.length || points.length > 64) throw new Error("Provide 1–64 keyframe points.");
    let clip = original;
    const labels: string[] = [];
    for (const entry of points) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Each keyframe point must be an object.");
      const channel = parseChannel(entry.channel);
      const at = timeFor(entry, clip, fps, playhead - clip.start, channel);
      const value = number(entry.value, "Keyframe value");
      const { min, max } = bounds[channel];
      if (value < min || value > max) throw new Error(`${channel} must be between ${min} and ${max}.`);
      const old = pointsFor(clip, channel).find((point) => near(point.at, at));
      const curve = entry.curve === undefined ? old?.curve : parseCurve(entry.curve, channel);
      clip = setPoint(clip, channel, at, { at, value, curve });
      labels.push(`${channel}=${value} at ${Number(at.toFixed(6))}s`);
    }
    return { clip, output: labels.length === 1
      ? `Set ${labels[0]} on "${clip.label}".`
      : `Set ${labels.length} keyframes on "${clip.label}".` };
  }

  const channel = parseChannel(args.channel);
  const at = timeFor(args, original, fps, undefined, channel);
  const current = pointsFor(original, channel).find((point) => near(point.at, at));
  if (!current) throw new Error(`No ${channel} keyframe exists at ${Number(at.toFixed(6))}s on "${original.label}".`);
  if (tool === "timeline.remove_keyframe") {
    return { clip: setPoint(original, channel, at), output: `Removed the ${channel} keyframe at ${Number(at.toFixed(6))}s on "${original.label}".` };
  }
  const to = timeFor(args, original, fps, undefined, channel, true);
  if (near(at, to)) throw new Error("The keyframe is already at that time.");
  if (pointsFor(original, channel).some((point) => near(point.at, to))) {
    throw new Error("That channel already has a keyframe at the destination. No keyframes were changed.");
  }
  const moved = setPoint(setPoint(original, channel, at), channel, to, { ...current, at: to });
  return { clip: moved, output: `Moved the ${channel} keyframe to ${Number(to.toFixed(6))}s on "${original.label}".` };
}
