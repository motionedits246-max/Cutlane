import { model, editor, subtitles, masks, geometry, keyframes, color } from "./editor.mjs";

const { uid, newClip, createTrack, durationOf, endOf, sliceClip, transitionAt } = model;
const epsilon = 1e-5;

function unlockedTrack(project, kind, id) {
  const track = project.tracks.find(t => t.kind === kind && !t.locked && (!id || t.id === id));
  if (!track) throw new Error(`Choose an unlocked ${kind} track.`);
  return track;
}

function targetClip(project, id) {
  if (!id && project.clips.length > 1) throw new Error("Specify clipId. Inspect the project for IDs.");
  const target = id ? project.clips.find(c => c.id === id) : project.clips[0];
  if (!target) throw new Error(`Clip not found: ${id ?? "(empty timeline)"}`);
  if (project.tracks.find(t => t.id === target.trackId)?.locked) throw new Error("The target track is locked.");
  return target;
}

function checkSpace(project, item) {
  if (project.clips.some(c => c.trackId === item.trackId && c.id !== item.id
      && c.start < endOf(item) - epsilon && endOf(c) > item.start + epsilon))
    throw new Error("This edit would overlap another clip on the same track.");
}

function placeAsset(project, args) {
  const asset = project.assets.find(a => a.id === args.assetId);
  if (!asset) throw new Error("Unknown assetId. Inspect the project's media list.");
  const track = unlockedTrack(project, asset.kind === "audio" ? "audio" : "video", args.trackId);
  const end = Math.max(0, ...project.clips.filter(c => c.trackId === track.id).map(endOf));
  const item = newClip(track, args.start ?? end, asset);
  item.source = args.source ?? item.source;
  item.length = args.duration ?? (args.source === undefined ? item.length : asset.duration - item.source);
  if (item.length < 1 / project.fps - epsilon ||
      (asset.kind !== "image" && item.source + item.length > asset.duration + epsilon))
    throw new Error("Placement needs at least one frame within the source media.");
  return { project: editor.placeSourceOnTrack(project, item, !!args.overwrite), clipId: item.id };
}

function cutRange(project, args, keep) {
  const duration = durationOf(project);
  const { start, end } = args;
  if (end - start < 1 / project.fps - epsilon || end > duration + epsilon)
    throw new Error("Choose an interval of at least one frame within the timeline.");
  if (!keep) {
    const next = editor.editMarkedRange(project, { start, end }, args.ripple);
    if (!args.ripple && next.clips.every((c, i) => c === project.clips[i]) && next.clips.length === project.clips.length)
      throw new Error("No unlocked clips intersect this range.");
    return { project: next };
  }
  if (end < duration - epsilon) project = editor.editMarkedRange(project, { start: end, end: duration }, true);
  if (start > epsilon) project = editor.editMarkedRange(project, { start: 0, end: start }, true);
  if (!project.clips.length) throw new Error("The requested interval contains no clips.");
  return { project };
}

function trim(project, clip, args) {
  if (args.start === undefined && args.duration === undefined) throw new Error("Specify start or duration.");
  const start = args.start ?? clip.start;
  const length = args.duration ?? endOf(clip) - start;
  if (start < clip.start - epsilon || length < 1 / project.fps - epsilon || start + length > endOf(clip) + epsilon)
    throw new Error("Trim must retain at least one frame inside the clip. Use move_clip to reposition.");
  const trimmed = sliceClip(clip, Math.max(0, start - clip.start), length);
  // Remove transitions invalidated at either end of the trimmed clip.
  const clips = project.clips.map(c => c === clip ? trimmed : c);
  const byId = new Map(clips.map(c => [c.id, c]));
  return { ...project, clips: clips.map(c => c.transition && (c === trimmed || c.transition.from === clip.id)
    && !transitionAt(c, byId.get(c.transition.from)) ? { ...c, transition: undefined } : c) };
}

function grade(label, extra = {}) {
  return {
    id: uid(), label, enabled: true,
    lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
    exposure: 0, contrast: 1, pivot: 0.435, temperature: 0, tint: 0, saturation: 1, hue: 0,
    ...extra, curves: { all: [], red: [], green: [], blue: [], ...extra.curves },
  };
}


export function inspectKeys(project, tool, args) {
  const target = keyframes.resolveAiKeyframeClip(project, undefined, args.clipId, false);
  return JSON.parse(tool === "timeline.list_keyframes"
    ? keyframes.listAiKeyframes(target, args)
    : geometry.listAiGeometryKeyframes(target, args));
}

function mergeStrip(current, next) {
  if (!next) return current;
  return { ...current, ...next, fx: next.fx ? { ...current?.fx, ...next.fx } : current?.fx };
}

function styleClip(tool, clip, args) {
  switch (tool) {
    case "timeline.set_chroma_key": {
      if (args.color && !/^#[0-9a-f]{6}$/i.test(args.color)) throw new Error("Use a #RRGGBB color.");
      const { enabled, ...settings } = args;
      return { chromaKey: enabled === false ? undefined : { color: "#00ff00", tolerance: 10, feather: 8, ...settings } };
    }
    case "timeline.set_fades":
      if (Object.values(args).some(t => t < 0 || t > clip.length)) throw new Error("Fade exceeds clip bounds.");
      return args;
    case "timeline.set_effects":
    case "timeline.set_framing":
    case "timeline.set_transform":
      if (!Object.keys(args).length) throw new Error("Provide a transform channel.");
      return args;
    case "audio.set_volume":
      return { volume: Math.round(args.volume > 0 && args.volume <= 2 ? args.volume * 100 : args.volume) };
    case "color.apply_grade":
      return { grades: [...(clip.grades ?? []), grade("AI CLI Grade", args)] };

    case "audio.set_strip":
      return { audioStrip: mergeStrip(clip.audioStrip, args.strip) };
    case "color.set_look":
      return model.applyClipLook(clip, args.look);
    case "color.apply_resolve_tree":
      return { grades: color.createResolveNodeTree(() => grade(), args.stock) };
    case "color.apply_cst": {
      const preset = color.RESOLVE_CST_PRESETS.find(p => p.id === args.presetId);
      return { grades: [...(clip.grades ?? []), grade(preset.name, preset.patch)] };
    }
    case "color.edit_node":
    case "color.remove_node": {
      const { index, ...changes } = args;
      const grades = [...(clip.grades ?? [])];
      const node = grades[index];
      if (!node) throw new Error("Unknown grade index.");
      if (tool === "color.remove_node") grades.splice(index, 1);
      else grades[index] = { ...node, ...changes, curves: { ...node.curves, ...changes.curves } };
      return { grades };
    }
    default: throw new Error(`Unsupported edit: ${tool}`);
  }
}

export function applyEdit(project, tool, { clipId, ...args }) {
  switch (tool) {
    case "timeline.add_track": {
      const track = createTrack(args.kind, project.tracks.filter(t => t.kind === args.kind).length + 1);
      if (args.name) track.name = args.name;
      return { project: { ...project, tracks: [track, ...project.tracks] }, trackId: track.id };
    }
    case "audio.master": {
      const { master, ...mix } = args;
      return { project: { ...project, audioMix: { ...project.audioMix, ...mix, master: mergeStrip(project.audioMix?.master, master) } } };
    }
    case "audio.set_bus": {
      const buses = project.audioMix?.buses;
      const bus = mergeStrip(buses?.[args.role], args.strip);
      return { project: { ...project, audioMix: { ...project.audioMix, buses: { ...buses, [args.role]: bus } } } };
    }
    case "audio.set_strip":
    case "timeline.set_track": {
      if (tool === "audio.set_strip" && !args.trackId) break;
      if (clipId) throw new Error("Choose either trackId or clipId.");
      const { trackId, ...changes } = args;
      const track = project.tracks.find(t => t.id === trackId && !t.locked);
      if (!track) throw new Error("Choose an unlocked track.");
      const patch = args.strip ? { audioStrip: mergeStrip(track.audioStrip, args.strip) } : changes;
      return { project: { ...project, tracks: project.tracks.map(t => t === track ? { ...t, ...patch } : t) } };
    }
    case "timeline.place_asset": return placeAsset(project, args);
    case "timeline.cut_range": return cutRange(project, args, false);
    case "timeline.keep_range": return cutRange(project, args, true);
    case "timeline.close_gaps": return { project: editor.tidyTimeline(project, false) };
    case "timeline.split_all":
    case "timeline.split_clip": {
      const target = tool === "timeline.split_clip" ? targetClip(project, clipId) : undefined;
      if (target && (args.at <= target.start || args.at >= endOf(target))) throw new Error("Split must be inside the target clip.");
      const result = editor.splitAt(project, args.at, target && new Set([target.id]));
      if (!result.right.length) throw new Error("No eligible split. Check clip bounds, locks, transitions and one-frame minimum.");
      return { project: result.project, rightClipIds: result.right };
    }
    case "timeline.add_marker": {
      if (args.at > durationOf(project) + epsilon) throw new Error("Marker lies beyond the timeline.");
      const marker = { id: uid(), color: "#F5B942", ...args };
      return { project: { ...project, markers: [...(project.markers ?? []), marker].sort((a, b) => a.at - b.at) }, markerId: marker.id };
    }
    case "timeline.add_captions": {
      const next = subtitles.addCaptionClips(project, subtitles.parseSubtitles(args.subtitles), args.start ?? 0);
      if (next === project) throw new Error("No captions at least one frame long.");
      return { project: next, count: next.clips.length - project.clips.length };
    }
    case "timeline.add_text_title": {
      const length = args.duration ?? 3.5;
      if (length < 1 / project.fps - epsilon) throw new Error("Title must last at least one frame.");
      const start = args.start ?? 0;
      const track = project.tracks.find(t => t.kind === "text" && !t.locked && !/^Captions(?: \d+)?$/.test(t.name)
        && !project.clips.some(c => c.trackId === t.id && c.start < start + length && endOf(c) > start));
      const lane = track ?? createTrack("text");
      const title = { ...newClip(lane, start), text: args.text, length, label: args.text.slice(0, 28),
        x: args.x ?? 0, y: args.y ?? 29, color: args.color ?? "#FFFFFF", fontSize: model.clamp(args.fontSize ?? 7, 2, 24) };
      return { project: { ...project, tracks: track ? project.tracks : [lane, ...project.tracks], clips: [...project.clips, title] }, clipId: title.id };
    }
  }

  const clip = targetClip(project, clipId);
  const ids = new Set([clip.id]);
  switch (tool) {
    case "timeline.advanced_trim":
      return { project: editor.advancedTrim(project, ids, args.mode, args.frames) };
    case "timeline.set_transition": {
      const from = model.cutPairs(project).get(clip.id);
      if (!from || args.duration <= 0) throw new Error("Select the incoming clip of an adjacent video cut and a positive duration.");
      const result = editor.styleSelectedCuts(project, new Set([from, clip.id]), [args]);
      if (!result.count) throw new Error("Transition unchanged. Check duration and clip handles.");
      return { project: result.project };
    }
    case "timeline.add_mask": {
      const mask = { ...masks.createMask(args.shape), ...args };
      const updated = { ...clip, masks: [...(clip.masks ?? []), mask] };
      return { project: { ...project, clips: project.clips.map(c => c === clip ? updated : c) }, maskId: mask.id };
    }
    case "timeline.edit_corner_pin_keyframe":
    case "timeline.edit_mask_keyframe":
    case "timeline.add_keyframe":
    case "timeline.move_keyframe":
    case "timeline.remove_keyframe":
    case "timeline.set_keyframes": {
      const result = tool.startsWith("timeline.edit_")
        ? geometry.editAiGeometryKeyframe(tool, project, clip, args, clip.start)
        : keyframes.editAiKeyframes(tool, clip, args, project.fps, clip.start);
      return { project: { ...project, clips: project.clips.map(c => c === clip ? result.clip : c) },
        clipId: clip.id, message: result.output };
    }
    case "timeline.trim_clip":
      return { project: trim(project, clip, args), clipId: clip.id };
    case "timeline.move_clip": {
      const delta = args.start - clip.start;
      const next = editor.nudgeClips(project, ids, "move", delta * project.fps);
      if (next === project && Math.abs(delta) > epsilon) throw new Error("Move blocked by another clip or locked track.");
      return { project: next, clipId: clip.id };
    }
    case "timeline.delete_clip": {
      const next = editor.deleteClips(project, ids, !!args.ripple);
      if (next === project) throw new Error("Delete blocked by a locked linked track.");
      return { project: next, deletedClipId: clip.id };
    }
    case "timeline.duplicate_clip": {
      const copy = { ...clip, id: uid(), start: endOf(clip), transition: undefined, linkId: undefined };
      checkSpace(project, copy);
      return { project: { ...project, clips: [...project.clips, copy] }, clipId: copy.id };
    }
    case "timeline.set_speed": {
      if (clip.compound || clip.retimeCurve) throw new Error("Use the editor for compounds or speed ramps.");
      let next = editor.batchClipSpeed(project, ids, args.speed);
      // Older bridge documents can have unlinked placeholders without an asset.
      if (!clip.assetId && !clip.linkId && !clip.text && !clip.sequenceId && !clip.multicam)
        next = { ...project, clips: project.clips.map(c => c === clip
          ? { ...clip, rate: args.speed, length: clip.length * clip.rate / args.speed } : c) };
      if (next.clips.find(c => c.id === clip.id).rate !== args.speed) throw new Error("Cannot retime this source or locked link.");
      for (const [i, c] of next.clips.entries()) {
        if (c !== project.clips[i] && c.length > project.clips[i].length) checkSpace(next, c);
      }
      return { project: next, clipId: clip.id, message: `Set speed on ${clip.label} to ${args.speed}x` };
    }
    default: {
      const patch = styleClip(tool, clip, args);
      return { project: { ...project, clips: project.clips.map(c => c === clip ? { ...clip, ...patch } : c) }, clipId: clip.id };
    }
  }
}
