import { validQuad, type CornerKey, type Quad } from "./corner-pin";
import { maskAt, type Geometry, type Mask, type MaskKey } from "./mask";
import { roundTime, type Clip, type Project } from "./model";

const ranges = {
  x: [-100, 200], y: [-100, 200], width: [1, 200], height: [1, 200], rotation: [-360, 360],
  feather: [0, 100], expansion: [-100, 100], rounding: [0, 100], opacity: [0, 100],
} satisfies Record<keyof Geometry, [number, number]>;
const tolerance = 0.0001;
const exact = (a: number, b: number) => Math.abs(a - b) < tolerance;
const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at;

function maskFor(clip: Clip, id: unknown): Mask {
  if (id !== undefined && (typeof id !== "string" || !id.trim())) throw new Error("maskId must be a nonempty mask ID.");
  const mask = id ? clip.masks?.find((candidate) => candidate.id === id) : clip.masks?.length === 1 ? clip.masks[0] : undefined;
  if (!mask) throw new Error("Add a mask first, or inspect the clip and select its maskId.");
  return mask;
}

function resolveTime(
  keys: readonly { at: number }[], clip: Clip, args: Record<string, unknown>, fps: number,
  fallback?: number, destination = false,
) {
  const relative = destination ? args.to : args.at;
  const absolute = destination ? args.toTimelineAt : args.timelineAt;
  if (relative !== undefined && absolute !== undefined) throw new Error("Choose either clip-relative time or timeline time, not both.");
  if (absolute !== undefined && (typeof absolute !== "number" || !Number.isFinite(absolute))) {
    throw new Error("Timeline time must be a finite number.");
  }
  const time = typeof absolute === "number" ? absolute - clip.start : relative === undefined ? fallback : relative;
  if (typeof time !== "number" || !Number.isFinite(time) || time < -tolerance || time > clip.length + tolerance) {
    throw new Error(`Keyframe time must be within the clip (0–${Number(clip.length.toFixed(3))}s relative to its start).`);
  }
  return keys.find(({ at }) => exact(at, time))?.at ?? Math.max(0, Math.min(clip.length, roundTime(time, fps)));
}

function editKeys<T extends { at: number }>(
  keys: readonly T[], clip: Clip, args: Record<string, unknown>, fps: number, playhead: number,
  upsert: (at: number, existing?: T) => T, limit: number,
) {
  const op = args.operation;
  if (op !== "set" && op !== "move" && op !== "remove") throw new Error("Choose keyframe operation set, move, or remove.");
  const at = resolveTime(keys, clip, args, fps, op === "set" ? playhead - clip.start : undefined);
  const current = keys.find((key) => exact(at, key.at));
  const next = keys.filter((key) => !exact(at, key.at));
  if (op === "set") {
    if (next.length >= limit) throw new Error("This clip has reached its geometry keyframe limit.");
    next.push(upsert(at, current));
    return { keys: next.sort(byTime), label: `Set keyframe at ${Number(at.toFixed(6))}s` };
  }
  if (!current) throw new Error(`No keyframe exists at ${Number(at.toFixed(6))}s on this clip.`);
  if (op === "remove") return { keys: next, label: `Removed keyframe at ${Number(at.toFixed(6))}s` };
  const to = resolveTime(keys, clip, args, fps, undefined, true);
  if (exact(at, to)) throw new Error("The keyframe is already at that time.");
  if (next.some((key) => exact(to, key.at))) throw new Error("A keyframe already exists at the destination.");
  return { keys: [...next, { ...current, at: to }].sort(byTime), label: `Moved keyframe to ${Number(to.toFixed(6))}s` };
}

function parseGeometry(raw: unknown, mask: Mask): Partial<Geometry> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Object.keys(raw).length) {
    throw new Error("Provide one or more mask geometry values.");
  }
  const values: Partial<Geometry> = {};
  for (const [name, value] of Object.entries(raw)) {
    if (!Object.hasOwn(ranges, name)) throw new Error(`Unknown mask geometry property: ${name}.`);
    const key = name as keyof Geometry;
    const [low, high] = ranges[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high) {
      throw new Error(`Mask ${key} must be between ${low} and ${high}.`);
    }
    values[key] = value;
  }
  if (mask.shape === "circle" || mask.shape === "square") {
    if (values.width !== undefined && values.height !== undefined && values.width !== values.height) {
      throw new Error("Circle and square masks have one shared width and height.");
    }
    const size = values.width ?? values.height;
    if (size !== undefined) values.width = values.height = size;
  }
  return values;
}

function parseCorners(raw: unknown): Quad {
  if (!Array.isArray(raw) || raw.length !== 4 || raw.some((corner: unknown) => !Array.isArray(corner)
    || corner.length !== 2 || corner.some((value: unknown) => typeof value !== "number" || !Number.isFinite(value)))) {
    throw new Error("Provide all four corner positions in order: top-left, top-right, bottom-left, bottom-right.");
  }
  const quad = raw as Quad;
  if (!validQuad(quad)) throw new Error("Corner positions must form a convex quadrilateral in top-left, top-right, bottom-left, bottom-right order. Each coordinate must be between −0.5 and 1.5.");
  return quad.map(([x, y]) => [x, y]) as Quad;
}

/** Every oriented edge cross-product is quadratic along a linear corner-pin segment. */
function validSegment(first: Quad, last: Quad) {
  const ring = [0, 1, 3, 2];
  const cross = (quad: Quad, i: number) => {
    const [a,b,c] = [0, 1, 2].map((j) => quad[ring[(i + j) % 4]]);
    return (b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0]);
  };
  const middle = first.map(([x, y], i) => [(x + last[i][0]) / 2, (y + last[i][1]) / 2]) as Quad;
  return ring.every((_, i) => {
    const start = cross(first, i), end = cross(last, i);
    const a = 2 * (start + end - 2 * cross(middle, i)), b = end - start - a;
    const minAt = a > 0 ? -b / (2 * a) : 0;
    return minAt <= 0 || minAt >= 1 || ((a * minAt + b) * minAt + start) > 0.00005;
  });
}

function page<T>(keys: readonly T[], rawOffset: unknown) {
  const offset = rawOffset ?? 0;
  if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0) {
    throw new Error("Use a nonnegative integer offset.");
  }
  const end = offset + 4;
  return { count: keys.length, nextOffset: end < keys.length ? end : null, keys: keys.slice(offset, end) };
}

export function listAiGeometryKeyframes(clip: Clip, args: Record<string, unknown>): string {
  const clipInfo = { clipId: clip.id, clipStart: clip.start, duration: clip.length };
  if (args.kind === "cornerPin") return JSON.stringify({ ...clipInfo, ...page(clip.cornerPin ?? [], args.offset) });
  if (args.kind === "mask") {
    if (args.maskId === undefined && clip.masks?.length !== 1) {
      return JSON.stringify({ ...clipInfo, masks: (clip.masks ?? []).map(({ id, shape, enabled, keys }) => ({ id, shape, enabled, count: keys.length })) });
    }
    const mask = maskFor(clip, args.maskId);
    return JSON.stringify({ ...clipInfo, maskId: mask.id, shape: mask.shape, enabled: mask.enabled, ...page(mask.keys, args.offset) });
  }
  throw new Error("Choose mask or cornerPin to inspect geometry keyframes.");
}

export function editAiGeometryKeyframe(
  tool: string, project: Project, clip: Clip, args: Record<string, unknown>, playhead: number,
): { clip: Clip; output: string } {
  if (tool === "timeline.edit_mask_keyframe") {
    const mask = maskFor(clip, args.maskId);
    const { keys, label } = editKeys<MaskKey>(mask.keys, clip, args, project.fps, playhead,
      (at, old) => ({ ...maskAt(mask, at), ...parseGeometry(args.geometry, mask), at, curves: old?.curves }), 1000);
    return {
      clip: { ...clip, masks: clip.masks?.map((item) => item.id === mask.id ? { ...mask, keys } : item) },
      output: `${label} on the ${mask.shape} mask in "${clip.label}".`,
    };
  }
  const source = project.assets.find((asset) => asset.id === clip.assetId);
  if (!source || source.kind === "audio" || clip.layoutCell || clip.compound) {
    throw new Error("Corner pin requires a video or image clip outside a grid layout or compound.");
  }
  if (args.operation === "set" && clip.plane) {
    throw new Error("Remove the clip's existing 3D plane transform before applying a corner pin.");
  }
  const { keys, label } = editKeys<CornerKey>(clip.cornerPin ?? [], clip, args, project.fps, playhead,
    (at) => ({ at, corners: parseCorners(args.corners) }), 1000);
  if (keys.some((key, i) => i > 0 && !validSegment(keys[i - 1].corners, key.corners))) {
    throw new Error("These corner pins cross or collapse between keyframes. No corners were changed.");
  }
  return {
    clip: { ...clip, cornerPin: keys.length ? keys : undefined, ...(args.operation === "set" ? { fit: "stretch" as const } : {}) },
    output: `${label} for corner pin on "${clip.label}".`,
  };
}
