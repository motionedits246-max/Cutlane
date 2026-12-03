import { clamp, createTrack, cutPairs, endOf, roundTime, sliceClip, timecode, transitionAt, uid,
  type Asset, type Clip, type EditRange, type Marker, type Project } from "./model";

export const projectPresets = [
  { name: "YouTube · 1080p", width: 1920, height: 1080, fps: 30 },
  { name: "YouTube · 4K", width: 3840, height: 2160, fps: 30 },
  { name: "Shorts, Reels and TikTok", width: 1080, height: 1920, fps: 30 },
  { name: "Square · 1080p", width: 1080, height: 1080, fps: 30 },
  { name: "Cinema · 2.35:1", width: 1920, height: 816, fps: 24 },
  { name: "Match first clip", width: 1920, height: 1080, fps: 30, matchFirstClip: true },
];

export function matchCanvas(asset: Asset, fps: number) {
  if (!asset.width || !asset.height) return;
  const scale = Math.min(1, 3840 / Math.max(asset.width, asset.height));
  const even = (n: number) => Math.max(240, Math.round(n * scale / 2) * 2);
  return {
    width: even(asset.width), height: even(asset.height),
    fps: asset.fps ? clamp(Math.round(asset.fps), 15, 60) : fps, matchFirstClip: undefined,
  };
}

export function parseTimecode(input: string, fps: number): number | undefined {
  const value = input.trim();
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const seconds = Number(value);
    return Number.isFinite(seconds) ? roundTime(seconds, fps) : undefined;
  }
  const parts = value.split(":");
  if (parts.length < 2 || parts.length > 4 || parts.some((part) => !/^\d{1,8}$/.test(part))) return;
  const [hours, minutes, seconds, frames] = parts.length === 4
    ? parts.map(Number) : [...Array(3 - parts.length).fill(0), ...parts.map(Number), 0];
  if (minutes > 59 || seconds > 59 || frames >= fps) return;
  return hours * 3600 + minutes * 60 + seconds + frames / fps;
}

export function chaptersFromMarkers(markers: Marker[]) {
  return [...markers].sort((a, b) => a.at - b.at).map(({ at, name }) => {
    const seconds = Math.floor(Math.max(0, at));
    const hours = Math.floor(seconds / 3600);
    const pad = (value: number) => String(value).padStart(2, "0");
    const stamp = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
    return `${hours ? `${hours}:` : ""}${stamp} ${name.replace(/\s+/g, " ").trim()}`;
  }).join("\n");
}

function fixTransitions(clips: Clip[], tails: ReadonlyMap<string, string>, editable: (clip: Clip) => boolean) {
  const byId = new Map(clips.map((clip) => [clip.id, clip]));
  return clips.map((clip) => {
    if (!clip.transition || !editable(clip)) return clip;
    const from = tails.get(clip.transition.from) ?? clip.transition.from;
    if (!transitionAt(clip, byId.get(from))) return { ...clip, transition: undefined };
    return from === clip.transition.from ? clip : { ...clip, transition: { ...clip.transition, from } };
  });
}

export type NudgeMode = "move" | "head" | "tail";

export function trimClipEdge(clip: Clip, edge: "head" | "tail", delta: number, fps: number, asset?: Asset) {
  const minimum = 1 / fps;
  const sourceDuration = clip.compound?.duration ?? (asset?.kind === "image" ? undefined : asset?.duration);
  if (edge === "head") {
    const earlier = sourceDuration === undefined ? clip.start : Math.min(clip.start, clip.source / clip.rate);
    const offset = clamp(delta, -earlier, Math.max(0, clip.length - minimum));
    if (Math.abs(offset) < 0.00001) return clip;
    const result = sliceClip(clip, offset, clip.length - offset);
    return { ...result, source: Math.max(0, result.source) };
  }
  const available = sourceDuration === undefined ? 1800 : (sourceDuration - clip.source) / clip.rate;
  const length = clamp(clip.length + delta, minimum, Math.max(minimum, available));
  return Math.abs(length - clip.length) < 0.00001 ? clip : sliceClip(clip, 0, length);
}

export function cutTime(project: Project, time: number, direction: -1 | 1) {
  let next = direction < 0 ? 0 : Infinity;
  for (const clip of project.clips) {
    for (const point of [clip.start, endOf(clip)]) {
      if (direction < 0 && point < time - 0.00001) next = Math.max(next, point);
      if (direction > 0 && point > time + 0.00001) next = Math.min(next, point);
    }
  }
  return Number.isFinite(next) ? next : time;
}

export function nudgeClips(project: Project, ids: ReadonlySet<string>, mode: NudgeMode, frames: number) {
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const selected = project.clips.filter((clip) => ids.has(clip.id) && !locked.has(clip.trackId));
  if (!selected.length) return project;
  const delta = frames / project.fps;
  const active = new Set(selected.map(({ id }) => id));
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));

  if (mode === "move") {
    const moving = new Map<string, Clip[]>();
    for (const clip of selected) {
      const lane = moving.get(clip.trackId);
      if (lane) lane.push(clip);
      else moving.set(clip.trackId, [clip]);
      if (clip.start + delta < -0.00001) return project;
    }
    for (const other of project.clips) {
      if (active.has(other.id)) continue;
      for (const clip of moving.get(other.trackId) ?? []) {
        if (delta > 0 && endOf(clip) <= other.start + 0.00001 && endOf(clip) + delta > other.start + 0.00001) return project;
        if (delta < 0 && clip.start >= endOf(other) - 0.00001 && clip.start + delta < endOf(other) - 0.00001) return project;
      }
    }
  }
  const clips = project.clips.map((clip) => {
    if (!active.has(clip.id)) return clip;
    return mode === "move" ? { ...clip, start: Math.max(0, clip.start + delta) }
      : trimClipEdge(clip, mode, delta, project.fps, assets.get(clip.assetId ?? ""));
  });
  if (clips.every((clip, index) => clip === project.clips[index])) return project;
  const affected = new Set(selected.map(({ trackId }) => trackId));
  return { ...project, clips: fixTransitions(clips, new Map(), (clip) => affected.has(clip.trackId)) };
}

export function dissolveCuts(project: Project, selected: ReadonlySet<string>) {
  const cuts = cutPairs(project);
  const byId = new Map(project.clips.map((clip) => [clip.id, clip]));
  const step = 2 / project.fps;
  let count = 0;
  const clips = project.clips.map((clip): Clip => {
    const from = cuts.get(clip.id);
    if (!from || !selected.has(from) || !selected.has(clip.id)) return clip;
    const previous = byId.get(from)!;
    const existing = transitionAt(clip, previous);
    if (existing && !existing.centered) return clip;
    const max = Math.floor(Math.min(clip.length / 2, previous.length / 2, 5) / step) * step;
    if (max < step) return clip;
    const duration = clamp(Math.round(0.6 / step) * step, step, max);
    if (existing?.kind === "dissolve" && Math.abs(existing.duration - duration) < 0.00001) return clip;
    count++;
    return { ...clip, transition: { from, duration, kind: "dissolve", centered: true } };
  });
  return { project: count ? { ...project, clips } : project, count };
}

export function splitAt(project: Project, at: number, ids?: ReadonlySet<string>) {
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const byId = new Map(project.clips.map((clip) => [clip.id, clip]));
  const outgoing = new Map(project.clips.flatMap((clip) => {
    const cut = transitionAt(clip, byId.get(clip.transition?.from ?? ""));
    return cut ? [[cut.from, clip] as const] : [];
  }));
  const tails = new Map<string, string>();
  const minimum = 1 / project.fps - 0.00001;
  const clips = project.clips.flatMap((clip) => {
    const offset = at - clip.start;
    if ((ids && !ids.has(clip.id)) || locked.has(clip.trackId)
        || offset < minimum || clip.length - offset < minimum) return [clip];
    const next = outgoing.get(clip.id);
    const cut = transitionAt(clip, byId.get(clip.transition?.from ?? ""));
    if ((cut && offset <= cut.duration + minimum)
      || (next?.transition && at >= (next.transition.centered
        ? endOf(clip) - next.transition.duration / 2 : next.start) - minimum)) return [clip];
    const tail = { ...sliceClip(clip, offset, clip.length - offset), id: uid(), transition: undefined };
    tails.set(clip.id, tail.id);
    return [sliceClip(clip, 0, offset), tail];
  });
  return {
    project: tails.size ? { ...project, clips: fixTransitions(clips, tails, (clip) => !locked.has(clip.trackId)) } : project,
    right: [...tails.values()],
  };
}

function editSpan(project: Project, range: EditRange, shift: number, editable: (clip: Clip) => boolean) {
  const { start, end } = range;
  const minimum = 1 / project.fps - 0.00001;
  const tails = new Map<string, string>();
  const clips = project.clips.flatMap((clip): Clip[] => {
    if (!editable(clip) || endOf(clip) <= start + 0.00001) return [clip];
    if (clip.start >= end - 0.00001)
      return [shift ? { ...clip, start: Math.max(0, clip.start + shift) } : clip];
    const before = start - clip.start;
    const after = endOf(clip) - end;
    const left = before >= minimum ? sliceClip(clip, 0, before) : undefined;
    const right = after >= minimum ? sliceClip(clip, end - clip.start, after) : undefined;
    if (right) {
      right.start = end + shift;
      if (left) {
        right.id = uid();
        tails.set(clip.id, right.id);
      }
    }
    return [...(left ? [left] : []), ...(right ? [right] : [])];
  });
  return fixTransitions(clips, tails, editable);
}

export function tidyTimeline(project: Project) {
  const ordered = [...project.clips].sort((a, b) => a.start - b.start);
  const locked = new Set(project.tracks.filter((track) => track.locked).map(({ id }) => id));
  const earliest = ordered.reduce((last, clip) => locked.has(clip.trackId) ? Math.max(last, endOf(clip)) : last, 0);
  const gaps: EditRange[] = [];
  let edge = earliest;
  for (const clip of ordered) {
    if (clip.start > edge + 0.00001) gaps.push({ start: edge, end: clip.start });
    edge = Math.max(edge, endOf(clip));
  }
  const ids = new Set(ordered.map(({ trackId }) => trackId));
  const usedTracks = project.tracks.filter(({ id }) => ids.has(id) || locked.has(id));
  const tracks = usedTracks.length > 0 ? usedTracks : [project.tracks.find(({ kind }) => kind === "video") ?? createTrack("video", 1)];
  if (!gaps.length && tracks.length === project.tracks.length) return project;
  let removed = 0;
  const cumulative = gaps.map((gap) => {
    const before = removed;
    removed += gap.end - gap.start;
    return { ...gap, before };
  });
  function shift(at: number) {
    let left = 0, right = cumulative.length;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      if (cumulative[middle].start < at) left = middle + 1;
      else right = middle;
    }
    const gap = cumulative[left - 1];
    return gap ? at - gap.before - (Math.min(at, gap.end) - gap.start) : at;
  }
  const rangeIn = project.rangeIn == null ? project.rangeIn : shift(project.rangeIn);
  const rangeOut = project.rangeOut == null ? project.rangeOut : shift(project.rangeOut);
  return {
    ...project, tracks,
    clips: project.clips.map((clip) => gaps.length && clip.start > earliest
      ? { ...clip, start: shift(clip.start) } : clip),
    markers: project.markers?.map((marker) => ({ ...marker, at: shift(marker.at) })),
    rangeIn: rangeIn != null && rangeOut != null && rangeIn >= rangeOut ? undefined : rangeIn,
    rangeOut: rangeIn != null && rangeOut != null && rangeIn >= rangeOut ? undefined : rangeOut,
  };
}

export function editMarkedRange(project: Project, range: EditRange, extract: boolean): Project {
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  if (extract && project.clips.some((clip) => locked.has(clip.trackId) && endOf(clip) > range.start + 0.00001))
    throw new Error("Unlock tracks at or after the marked range before extracting.");
  const length = range.end - range.start;
  const clips = editSpan(project, range, extract ? -length : 0, (clip) => !locked.has(clip.trackId));
  const markers = extract ? project.markers?.filter(({ at }) => at < range.start || at >= range.end)
    .map((marker) => marker.at >= range.end ? { ...marker, at: marker.at - length } : marker) : project.markers;
  return { ...project, clips, markers, rangeIn: undefined, rangeOut: undefined };
}

export function placeSourceOnTrack(project: Project, incoming: Clip, overwrite: boolean): Project {
  const range = { start: incoming.start, end: incoming.start + (overwrite ? incoming.length : 0) };
  return {
    ...project, clips: [
      ...editSpan(project, range, overwrite ? 0 : incoming.length, (clip) => clip.trackId === incoming.trackId),
      incoming,
    ],
  };
}

export function selectedExport(project: Project, ids: ReadonlySet<string>): Project | undefined {
  const clips = project.clips.filter(({ id }) => ids.has(id));
  if (!clips.length) return;
  const first = clips.reduce((start, clip) => Math.min(start, clip.start), Infinity);
  return { ...project, clips: clips.map((clip) => ({
    ...clip, start: clip.start - first,
    transition: clip.transition && ids.has(clip.transition.from) ? clip.transition : undefined,
  })) };
}

export function mediaMetadata(asset: Asset, fps: number) {
  const detail: string[] = [asset.kind === "image" ? "Image" : asset.kind === "audio" ? "Audio" : "Video"];
  if (asset.width && asset.height) detail.push(`${asset.width} × ${asset.height}`);
  if (asset.fps) detail.push(`${Number(asset.fps.toFixed(2))} fps`);
  if (asset.videoCodec) detail.push(asset.videoCodec.toUpperCase());
  if (asset.audioCodec) detail.push(asset.audioCodec.toUpperCase());
  if (asset.channels) detail.push(`${asset.channels} ch`);
  if (asset.bytes !== undefined) detail.push(asset.bytes < 1048576 ? `${(asset.bytes / 1024).toFixed(1)} KB` : `${(asset.bytes / 1048576).toFixed(1)} MB`);
  if (asset.kind !== "image") detail.push(timecode(asset.duration, fps));
  return detail.join(" · ");
}

export function sourceReplace(clip: Clip, asset: Asset, range?: EditRange) {
  const source = range?.start ?? clip.source;
  if (asset.kind !== "image" && source + clip.length * clip.rate > (range?.end ?? asset.duration) + 0.00001)
    throw new Error("The replacement source range is shorter than this clip.");
  return { ...clip, assetId: asset.id, source: asset.kind === "image" ? 0 : source, label: asset.name };
}

export const attributeGroups = {
  transform: "Transform and masks", motion: "Animation and keyframes", effects: "Effects and color", audio: "Volume and fades",
};
export type AttributeGroup = keyof typeof attributeGroups;

export function pasteClipAttributes(target: Clip, source: Clip, groups: ReadonlySet<AttributeGroup>): Clip {
  const fitted = target.length < source.length ? sliceClip(source, 0, target.length) : source;
  const next = { ...target };
  if (groups.has("transform")) Object.assign(next, {
    x: source.x, y: source.y, scale: source.scale, rotation: source.rotation, opacity: source.opacity,
    fit: source.fit, flipX: source.flipX, flipY: source.flipY, crop: source.crop,
    masks: fitted.masks, chromaKey: source.chromaKey,
  });
  if (groups.has("motion")) Object.assign(next, {
    keys: fitted.keys, interpolation: source.interpolation, motions: source.motions,
    visualFadeIn: source.visualFadeIn, visualFadeOut: source.visualFadeOut, zoomIn: source.zoomIn, zoomOut: source.zoomOut,
  });
  if (groups.has("effects")) Object.assign(next, {
    look: source.look, effects: source.effects, frameInputs: source.frameInputs, grades: source.grades,
    exposure: source.exposure, contrast: source.contrast, saturation: source.saturation, temperature: source.temperature,
  });
  if (groups.has("audio")) Object.assign(next, {
    volume: source.volume, fadeIn: Math.min(source.fadeIn, target.length), fadeOut: Math.min(source.fadeOut, target.length),
  });
  return next;
}

export function removeRippleRanges(project: Project, ranges: EditRange[], target: Clip): Project {
  const frame = 1 / project.fps;
  const epsilon = 0.00001;
  const ordered = ranges.map(({ start, end }) => ({
    start: Math.max(target.start, roundTime(start, project.fps)),
    end: Math.min(endOf(target), roundTime(end, project.fps)),
  })).filter(({ start, end }) => end - start >= frame - epsilon).sort((a, b) => a.start - b.start);
  const cuts: EditRange[] = [];
  for (const cut of ordered) {
    const last = cuts.at(-1);
    if (last && cut.start <= last.end + epsilon) last.end = Math.max(last.end, cut.end);
    else cuts.push(cut);
  }
  if (!cuts.length) return project;
  const removed = cuts.reduce((total, { start, end }) => total + end - start, 0);
  if (target.length - removed < frame - epsilon) throw new Error("Leave at least one frame of the selected speech clip.");
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  if (project.clips.some((clip) => locked.has(clip.trackId) && endOf(clip) > cuts[0].start + epsilon))
    throw new Error("Unlock tracks affected by the speech edit to keep the timeline in sync.");

  const cumulative: number[] = [0];
  for (const cut of cuts) cumulative.push(cumulative.at(-1)! + cut.end - cut.start);
  function firstEndingAfter(at: number) {
    let start = 0, end = cuts.length;
    while (start < end) {
      const middle = (start + end) >>> 1;
      if (cuts[middle].end <= at + epsilon) start = middle + 1;
      else end = middle;
    }
    return start;
  }
  function adjusted(at: number) {
    const index = firstEndingAfter(at);
    return Math.max(0, at - cumulative[index] - Math.max(0, at - (cuts[index]?.start ?? at)));
  }

  const tails = new Map<string, string>();
  const clips = project.clips.flatMap((clip): Clip[] => {
    if (endOf(clip) <= cuts[0].start + epsilon) return [clip];
    const index = firstEndingAfter(clip.start);
    if (!cuts[index] || cuts[index].start >= endOf(clip) - epsilon)
      return [{ ...clip, start: adjusted(clip.start) }];
    const pieces: Clip[] = [];
    const end = endOf(clip);
    function keep(from: number, to: number) {
      if (to - from < frame - epsilon) return;
      const piece = sliceClip(clip, from - clip.start, to - from);
      piece.id = pieces.length ? uid() : clip.id;
      piece.start = adjusted(from);
      if (clip.wordTiming?.length && piece.wordTiming?.length && clip.text) {
        const words = piece.wordTiming.map((word) => word.text).join(" ");
        piece.text = words;
        piece.label = words.slice(0, 80);
      }
      if (clip.wordTiming?.length && clip.text && !piece.wordTiming?.length) return;
      pieces.push(piece);
    }
    let cursor = clip.start;
    for (let i = index; i < cuts.length && cuts[i].start < end - epsilon; i++) {
      keep(cursor, cuts[i].start);
      cursor = Math.max(cursor, cuts[i].end);
    }
    keep(cursor, end);
    const tail = pieces.at(-1);
    if (tail && tail.id !== clip.id) tails.set(clip.id, tail.id);
    return pieces;
  });
  return { ...project, clips: fixTransitions(clips, tails, (clip) => !locked.has(clip.trackId)),
    markers: project.markers?.map((marker) => ({ ...marker, at: adjusted(marker.at) })),
    rangeIn: project.rangeIn == null ? project.rangeIn : adjusted(project.rangeIn),
    rangeOut: project.rangeOut == null ? project.rangeOut : adjusted(project.rangeOut),
  };
}
