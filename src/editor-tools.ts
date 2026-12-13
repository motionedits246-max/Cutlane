import { hasWhoosh } from "./preset-cut-preview";
import { clamp, createTrack, cutPairs, endOf, roundTime, sliceClip, timecode, transitionAt, uid,
  type Asset, type Clip, type CutTransition, type EditRange, type Marker, type Project, type Track } from "./model";

export function linkedSelection(project: Project, ids: ReadonlySet<string>) {
  const links = new Set(project.clips.filter((clip) => ids.has(clip.id)).flatMap((clip) => clip.linkId ? [clip.linkId] : []));
  return new Set(project.clips.filter((clip) => ids.has(clip.id) || clip.linkId && links.has(clip.linkId)).map(({ id }) => id));
}

export function retimedLength(clip: Clip, asset: Asset, rate: number, fps: number) {
  return Math.max(1 / fps, Math.min(clip.length * clip.rate, asset.duration - clip.source) / rate);
}

export function batchClipSpeed(project: Project, selected: ReadonlySet<string>, rate: number) {
  if (!Number.isFinite(rate) || rate < 0.1 || rate > 10) return project;
  const ids = linkedSelection(project, selected);
  const locked = new Set(project.tracks.filter((track) => track.locked).map((track) => track.id));
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const canRetime = (clip: Clip) => {
    const asset = assets.get(clip.assetId ?? "");
    return asset && asset.kind !== "image" && !locked.has(clip.trackId) ? asset : undefined;
  };
  const blockedLinks = new Set(project.clips.flatMap((clip) =>
    ids.has(clip.id) && clip.linkId && !canRetime(clip) ? [clip.linkId] : []));
  const clips = project.clips.map((clip) => {
    if (!ids.has(clip.id) || clip.rate === rate || clip.linkId && blockedLinks.has(clip.linkId)) return clip;
    const asset = canRetime(clip);
    return asset ? { ...clip, rate, length: retimedLength(clip, asset, rate, project.fps) } : clip;
  });
  return clips.some((clip, index) => clip !== project.clips[index]) ? { ...project, clips } : project;
}

export function setClipLinks(project: Project, ids: ReadonlySet<string>, link: boolean) {
  const expanded = linkedSelection(project, ids);
  const items = project.clips.filter((clip) => expanded.has(clip.id));
  if (link && items.length < 2) throw new Error("Select at least two clips to link.");
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  if (items.some(({ trackId }) => locked.has(trackId))) throw new Error("Unlock the tracks in the link first.");
  const linkId = link ? uid() : undefined;
  return { ...project, clips: project.clips.map((clip) => expanded.has(clip.id) ? { ...clip, linkId } : clip) };
}

export function sourcePatchClips(picture: Clip, source: Asset, audio: Track | undefined, channel: "stereo" | "left" | "right") {
  if (!audio) return [picture];
  if (audio.locked || audio.kind !== "audio" || !source.audio) throw new Error("Choose an unlocked audio track for the source patch.");
  const linkId = uid();
  return [{ ...picture, linkId, volume: 0 }, {
    ...picture, id: uid(), linkId, trackId: audio.id, label: `${picture.label} · Audio`,
    audioStrip: channel === "stereo" ? undefined : { channel },
  }];
}

export function splitAudioDuration(kind: "lead" | "tail" | "bridge", headroom: number, tailroom: number,
  fps: number, outgoing: Clip, incoming: Clip, requested = .44) {
  const handle = kind === "lead" ? headroom : kind === "tail" ? tailroom : 2 * Math.max(headroom, tailroom);
  const maximum = Math.floor(Math.min(handle, incoming.length / 2, outgoing.length / 2, 5) * fps + 1e-7);
  if (maximum < 1) return 0;
  return clamp(Math.round(requested * fps), 1, maximum) / fps;
}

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

export const trimModes = {
  "ripple-head": "Ripple trim start",
  "ripple-tail": "Ripple trim end",
  roll: "Roll previous cut",
  slip: "Slip source",
  slide: "Slide clip",
};

export type TrimMode = keyof typeof trimModes;

export function advancedTrim(project: Project, selected: ReadonlySet<string>, mode: TrimMode, frames: number) {
  if (!Number.isSafeInteger(frames) || frames === 0) throw new Error("Enter a positive or negative number of frames.");
  const delta = frames / project.fps;
  const tracks = new Map(project.tracks.map((track) => [track.id, track]));
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const chosen = project.clips.filter((clip) => selected.has(clip.id));
  if (!chosen.length) throw new Error("Select one or more timeline clips.");
  if (chosen.some((clip) => tracks.get(clip.trackId)?.locked)) throw new Error("Unlock the selected tracks before trimming.");
  const lanes = new Map<string, Clip[]>();
  for (const clip of [...project.clips].sort((a, b) => a.start - b.start)) {
    const lane = lanes.get(clip.trackId) ?? [];
    if (!lanes.has(clip.trackId)) lanes.set(clip.trackId, lane);
    lane.push(clip);
  }
  const changed = new Map<string, Clip>();
  const epsilon = 0.0001;
  const adjacent = (left?: Clip, right?: Clip) => !!left && !!right && Math.abs(endOf(left) - right.start) < epsilon;
  function replace(clip: Clip) {
    if (changed.has(clip.id)) throw new Error("Select trim points that do not share a clip.");
    changed.set(clip.id, clip);
  }
  function edge(clip: Clip, side: "head" | "tail", amount: number) {
    const next = trimClipEdge(clip, side, amount, project.fps, assets.get(clip.assetId ?? ""));
    const moved = side === "head" ? next.start - clip.start : endOf(next) - endOf(clip);
    if (Math.abs(moved - amount) > epsilon) throw new Error(`${clip.label} needs more source handles for this trim.`);
    return { ...next, transition: clip.transition };
  }
  const ripple = mode === "ripple-head" || mode === "ripple-tail";
  for (const clip of chosen) {
    const lane = lanes.get(clip.trackId)!;
    const index = lane.indexOf(clip);
    const previous = lane[index - 1];
    const following = lane[index + 1];
    if (mode === "slip") {
      const asset = assets.get(clip.assetId ?? "");
      const available = clip.compound?.duration ?? (asset?.kind === "image" ? undefined : asset?.duration);
      const source = clip.source + delta * clip.rate;
      if (available === undefined || source < -epsilon || source + clip.length * clip.rate > available + epsilon)
        throw new Error(`${clip.label} needs more source material to slip by ${frames} frames.`);
      replace({ ...clip, source: Math.max(0, source) });
    } else if (mode === "roll") {
      if (!adjacent(previous, clip)) throw new Error("For a roll trim, select the clip immediately after a cut.");
      replace(edge(previous, "tail", delta));
      replace(edge(clip, "head", delta));
    } else if (mode === "slide") {
      if (!adjacent(previous, clip) || !adjacent(clip, following))
        throw new Error("For a slide trim, the selected clip must touch clips on both sides.");
      replace(edge(previous, "tail", delta));
      replace({ ...clip, start: clip.start + delta });
      replace(edge(following, "head", delta));
    } else {
      const head = mode === "ripple-head";
      const next = edge(head && delta < 0 && clip.start < -delta ? { ...clip, start: -delta } : clip,
        head ? "head" : "tail", delta);
      replace(head ? { ...next, start: clip.start } : next);
    }
  }
  const shifts = new Map<string, { end: number; delta: number }[]>();
  if (ripple) {
    for (const clip of chosen) {
      const lane = lanes.get(clip.trackId)!;
      const next = lane[lane.indexOf(clip) + 1];
      if (next && next.start < endOf(clip) - epsilon)
        throw new Error("Remove overlapping clips on the ripple track before trimming.");
      const points = shifts.get(clip.trackId) ?? [];
      if (!shifts.has(clip.trackId)) shifts.set(clip.trackId, points);
      points.push({ end: endOf(clip), delta: changed.get(clip.id)!.length - clip.length });
    }
  }
  const clips = project.clips.map((clip) => {
    const track = tracks.get(clip.trackId);
    const next = changed.get(clip.id) ?? clip;
    const points = shifts.get(clip.trackId) ?? (track?.syncLock && !track.locked && track.ripple !== false
      ? [...new Map([...shifts.values()].flat().map((point) => [point.end, point])).values()] : []);
    const shift = points.reduce((sum, point) =>
      point.end <= clip.start + epsilon ? sum + point.delta : sum, 0);
    return shift ? { ...next, start: Math.max(0, next.start + shift) } : next;
  });
  return { ...project, clips: fixTransitions(clips, new Map(), (clip) => !tracks.get(clip.trackId)?.locked) };
}

export function transferKeyframes(clip: Clip, source: Clip["keys"], offset: number, speed: number, fps: number) {
  if (!Number.isFinite(offset) || !Number.isFinite(speed) || speed <= 0) throw new Error("Enter a valid frame offset and time scale.");
  const keys = new Map(clip.keys.map((key) => [Math.round(key.at * fps), key]));
  let inserted = 0;
  for (const key of source) {
    const frame = Math.round((key.at * speed + offset) * fps);
    const at = frame / fps;
    if (at < 0 || at > clip.length + 0.00001) continue;
    keys.set(frame, { ...keys.get(frame), ...key, at });
    inserted++;
  }
  if (!inserted) return clip;
  return { ...clip, keys: [...keys.values()].sort((a, b) => a.at - b.at) };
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
  if (mode === "move") ids = linkedSelection(project, ids);
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const lockedLinks = new Set(project.clips.filter((clip) => locked.has(clip.trackId)).map((clip) => clip.linkId));
  const selected = project.clips.filter((clip) => ids.has(clip.id) && !locked.has(clip.trackId)
    && !(mode === "move" && clip.linkId && lockedLinks.has(clip.linkId)));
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

export type BatchCutStyle = Pick<CutTransition, "kind" | "duration">;

export function styleSelectedCuts(project: Project, selected: ReadonlySet<string>, styles: BatchCutStyle[], random = Math.random) {
  if (!styles.length) return { project, count: 0 };
  const cuts = cutPairs(project);
  const byId = new Map(project.clips.map((clip) => [clip.id, clip]));
  const step = 2 / project.fps;
  let count = 0;
  const clips = project.clips.map((clip): Clip => {
    const from = cuts.get(clip.id);
    if (!from || !selected.has(from) || !selected.has(clip.id)) return clip;
    const previous = byId.get(from)!;
    const existing = transitionAt(clip, previous);
    const max = Math.floor(Math.min(clip.length / 2, previous.length / 2, 5) / step) * step;
    const legacy = existing && !existing.centered;
    if (!legacy && max < step) return clip;
    const style = styles[Math.min(styles.length - 1, Math.floor(random() * styles.length))];
    const duration = legacy ? existing.duration : clamp(Math.round(style.duration / step) * step, step, max);
    if (existing?.kind === style.kind && Math.abs(existing.duration - duration) < 0.00001) return clip;
    count++;
    return { ...clip, transition: { ...style, from, duration, centered: !legacy,
      whoosh: existing?.kind === style.kind ? existing.whoosh : hasWhoosh(style.kind) || undefined } };
  });
  return { project: count ? { ...project, clips } : project, count };
}


export function dissolveCuts(project: Project, selected: ReadonlySet<string>) {
  return styleSelectedCuts(project, selected, [{ kind: "dissolve", duration: 0.6 }]);
}

export function splitAt(project: Project, at: number, ids?: ReadonlySet<string>) {
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const byId = new Map(project.clips.map((clip) => [clip.id, clip]));
  const outgoing = new Map(project.clips.flatMap((clip) => {
    const cut = transitionAt(clip, byId.get(clip.transition?.from ?? ""));
    return cut ? [[cut.from, clip] as const] : [];
  }));
  if (ids) ids = linkedSelection(project, ids);
  const tails = new Map<string, string>();
  const links = new Map<string, string>();
  const minimum = 1 / project.fps - 0.00001;
  const eligible = (clip: Clip) => {
    const offset = at - clip.start;
    if ((ids && !ids.has(clip.id)) || locked.has(clip.trackId)
        || offset < minimum || clip.length - offset < minimum) return false;
    const next = outgoing.get(clip.id);
    const cut = transitionAt(clip, byId.get(clip.transition?.from ?? ""));
    return !(cut && offset <= cut.duration + minimum)
      && !(next?.transition && at >= (next.transition.centered
        ? endOf(clip) - next.transition.duration / 2 : next.start) - minimum);
  };
  const blockedLinks = new Set(project.clips.filter((clip) => clip.linkId && at > clip.start && at < endOf(clip)
    && !eligible(clip)).map((clip) => clip.linkId));
  const clips = project.clips.flatMap((clip) => {
    if (!eligible(clip) || blockedLinks.has(clip.linkId)) return [clip];
    const offset = at - clip.start;
    if (clip.linkId && !links.has(clip.linkId)) links.set(clip.linkId, uid());
    const tail = { ...sliceClip(clip, offset, clip.length - offset), id: uid(),
      linkId: clip.linkId && links.get(clip.linkId), transition: undefined };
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
  const links = new Map<string, string>();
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
        if (clip.linkId && !links.has(clip.linkId)) links.set(clip.linkId, uid());
        right.linkId = clip.linkId && links.get(clip.linkId);
        tails.set(clip.id, right.id);
      }
    }
    return [...(left ? [left] : []), ...(right ? [right] : [])];
  });
  return fixTransitions(clips, tails, editable);
}

export function deleteClips(project: Project, selected: ReadonlySet<string>, ripple: boolean) {
  const tracks = new Map(project.tracks.map((track) => [track.id, track]));
  selected = linkedSelection(project, selected);
  const blockedLinks = new Set(project.clips.filter((clip) => clip.linkId && tracks.get(clip.trackId)?.locked)
    .map((clip) => clip.linkId));
  const removed = new Map<string, Clip[]>();
  const kept = project.clips.filter((clip) => {
    if (!selected.has(clip.id) || tracks.get(clip.trackId)?.locked || blockedLinks.has(clip.linkId)) return true;
    const group = removed.get(clip.trackId) ?? [];
    if (!removed.has(clip.trackId)) removed.set(clip.trackId, group);
    group.push(clip);
    return false;
  });
  if (!removed.size) return project;
  const gaps = new Map<string, { end: number; shift: number }[]>();
  const syncWindows: EditRange[] = [];
  if (ripple) {
    const byTrack = new Map<string, Clip[]>();
    for (const clip of kept) {
      if (!removed.has(clip.trackId)) continue;
      const group = byTrack.get(clip.trackId) ?? [];
      if (!byTrack.has(clip.trackId)) byTrack.set(clip.trackId, group);
      group.push(clip);
    }
    for (const [id, group] of removed) {
      if (tracks.get(id)?.ripple === false) continue;
      const occupied = (byTrack.get(id) ?? []).sort((a, b) => a.start - b.start);
      const windows: EditRange[] = [];
      for (const clip of group.sort((a, b) => a.start - b.start)) {
        const last = windows.at(-1);
        if (last && clip.start <= last.end) last.end = Math.max(last.end, endOf(clip));
        else windows.push({ start: clip.start, end: endOf(clip) });
      }
      let index = 0, shift = 0;
      const updates: { end: number; shift: number }[] = [];
      for (const gap of windows) {
        while (index < occupied.length && endOf(occupied[index]) <= gap.start + 0.0001) index++;
        if (occupied[index]?.start < gap.end - 0.0001) continue;
        syncWindows.push(gap);
        shift += gap.end - gap.start;
        updates.push({ end: gap.end, shift });
      }
      gaps.set(id, updates);
    }
  }
  let clips = kept.map((clip) => {
    const points = gaps.get(clip.trackId);
    if (!points?.length) return clip;
    let start = 0, end = points.length;
    while (start < end) {
      const middle = (start + end) >> 1;
      if (points[middle].end <= clip.start + 0.0001) start = middle + 1;
      else end = middle;
    }
    return start > 0 ? { ...clip, start: Math.max(0, clip.start - points[start - 1].shift) } : clip;
  });
  const sync = new Set(project.tracks.filter((track) => track.syncLock && !track.locked && track.ripple !== false
    && !removed.has(track.id)).map(({ id }) => id));
  if (sync.size) {
    const windows: EditRange[] = [];
    for (const gap of syncWindows.sort((a, b) => a.start - b.start)) {
      const previous = windows.at(-1);
      if (previous && gap.start <= previous.end) previous.end = Math.max(previous.end, gap.end);
      else windows.push({ ...gap });
    }
    for (const gap of windows.reverse()) {
      clips = editSpan({ ...project, clips }, gap, gap.start - gap.end, (clip) => sync.has(clip.trackId));
    }
  }
  return { ...project, clips: fixTransitions(clips, new Map(), (clip) => removed.has(clip.trackId)) };
}

export function timelineGaps(project: Project): EditRange[] {
  const ordered = [...project.clips].sort((a, b) => a.start - b.start);
  const gaps: EditRange[] = [];
  let edge = 0;
  for (const clip of ordered) {
    if (clip.start > edge + 0.00001) gaps.push({ start: edge, end: clip.start });
    edge = Math.max(edge, endOf(clip));
  }
  return gaps;
}

export function tidyTimeline(project: Project, removeEmptyTracks = true) {
  const locked = new Set(project.tracks.filter((track) => track.locked).map(({ id }) => id));
  const earliest = project.clips.reduce((last, clip) => locked.has(clip.trackId) ? Math.max(last, endOf(clip)) : last, 0);
  const gaps = timelineGaps(project).filter(({ start }) => start >= earliest - 0.00001);
  const ids = new Set(project.clips.map(({ trackId }) => trackId));
  const usedTracks = project.tracks.filter(({ id }) => ids.has(id) || locked.has(id));
  const tracks = !removeEmptyTracks ? project.tracks
    : usedTracks.length ? usedTracks : [project.tracks.find(({ kind }) => kind === "video") ?? createTrack("video", 1)];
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

export function placeSourceOnTrack(project: Project, item: Clip | Clip[], overwrite: boolean): Project {
  const incoming = Array.isArray(item) ? item : [item];
  if (!incoming.length) return project;
  const lanes = new Set(incoming.map(({ trackId }) => trackId));
  const sync = new Set(project.tracks.filter((track) => track.syncLock && !track.locked && track.ripple !== false).map(({ id }) => id));
  const { start, length } = incoming[0];
  const range = { start, end: start + (overwrite ? length : 0) };
  return {
    ...project, clips: [
      ...editSpan(project, range, overwrite ? 0 : length, (clip) => lanes.has(clip.trackId) || !overwrite && sync.has(clip.trackId)),
      ...incoming,
    ],
  };
}

export function fourPointEdit(project: Project, item: Clip, target: EditRange, mode: "fit" | "ripple") {
  const targetLength = target.end - target.start;
  const frame = 1 / project.fps;
  if (!Number.isFinite(targetLength) || targetLength < frame - 0.00001 || target.start < 0)
    throw new Error("Set valid timeline In and Out points.");
  const track = project.tracks.find(({ id }) => id === item.trackId);
  if (!track || track.locked) throw new Error("Choose an unlocked target track.");
  const asset = project.assets.find(({ id }) => id === item.assetId);
  const rate = mode === "fit" && asset?.kind !== "image" ? item.length * item.rate / targetLength : item.rate;
  if (rate < 0.1 || rate > 10) throw new Error("The fit needs a speed outside 0.10×–10×.");
  const length = mode === "fit" ? targetLength : item.length;
  const sync = new Set(project.tracks.filter((lane) => lane.syncLock && !lane.locked && lane.ripple !== false)
    .map(({ id }) => id));
  return { ...project, rangeIn: target.start, rangeOut: target.start + length,
    clips: [...editSpan(project, target, mode === "ripple" ? length - targetLength : 0,
      (clip) => clip.trackId === item.trackId || mode === "ripple" && length !== targetLength && sync.has(clip.trackId)),
      { ...item, start: target.start, length, rate }] };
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
  if (asset.inputColor?.cameraLog) detail.push(asset.inputColor.cameraLog);
  else if (asset.inputColor?.signal) detail.push(({ rec709: "Rec.709", rec2020: "Rec.2020", srgb: "sRGB", hlg: "HDR HLG", pq: "HDR PQ" })[asset.inputColor.signal]);
  if (asset.audioCodec) detail.push(asset.audioCodec.toUpperCase());
  if (asset.channels) detail.push(`${asset.channels} ch`);
  if (asset.bytes !== undefined) detail.push(asset.bytes < 1048576 ? `${(asset.bytes / 1024).toFixed(1)} KB` : `${(asset.bytes / 1048576).toFixed(1)} MB`);
  if (asset.kind !== "image") detail.push(timecode(asset.duration, fps));
  return detail.join(" · ");
}

export function sourceReplace(clip: Clip, asset: Asset, range?: EditRange) {
  range ??= asset.initialRange;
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
    look: source.look, basicLook: source.basicLook, effects: source.effects, frameInputs: source.frameInputs, grades: source.grades,
    exposure: source.exposure, contrast: source.contrast, saturation: source.saturation, temperature: source.temperature,
    tint: source.tint,
  });
  if (groups.has("audio")) Object.assign(next, {
    volume: source.volume, fadeIn: Math.min(source.fadeIn, target.length), fadeOut: Math.min(source.fadeOut, target.length),
  });
  return next;
}

export function removeRippleRanges(project: Project, ranges: EditRange[], target: Clip,
  mapTargetPiece?: (piece: Clip, index: number) => Clip): Project {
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
      pieces.push(clip.id === target.id && mapTargetPiece ? mapTargetPiece(piece, pieces.length) : piece);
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
