import { model, editor } from "./editor.mjs";
import { applyEdit } from "./edits.mjs";
import { checkTool } from "./tools.mjs";

export function validateProject(project) {
  const { version, width, height, fps, tracks, assets, clips } = project;
  if (version !== 1 || ![width, height].every(n => Number.isInteger(n) && n >= 240 && n <= 3840 && n % 2 === 0)
      || !Number.isInteger(fps) || fps < 15 || fps > 60)
    throw new Error("Unsupported Cutlane project settings.");
  for (const items of [tracks, assets, clips]) {
    if (!Array.isArray(items) || items.some(item => typeof item?.id !== "string" || !item.id)
        || new Set(items.map(item => item.id)).size !== items.length)
      throw new Error("Expected tracks, assets and clips with unique IDs.");
  }
  const lanes = new Map(tracks.map(t => [t.id, t]));
  for (const clip of clips) {
    const lane = lanes.get(clip.trackId);
    const minimum = lane?.kind === "audio" && !clip.compound ? 1 / 48000 : 1 / 120;
    if (!lane || ![clip.start, clip.length, clip.source, clip.rate, model.endOf(clip)].every(Number.isFinite)
        || clip.start < 0 || clip.source < 0 || clip.length + 1e-9 < minimum || clip.rate < 0.1 || clip.rate > 10)
      throw new Error(`Invalid track, time range or speed for ${clip.id}.`);
  }
}

export function inspect(project) {
  const { name, fps, width, height, tracks, assets, clips, markers = [] } = project;
  return {
    name, fps, width, height, duration: model.durationOf(project),
    tracks: tracks.length, assets: assets.length,
    lanes: tracks.map(({ id, kind, name, locked, muted, hidden, ripple, syncLock, audioRole, audioStrip }) =>
      ({ id, kind, name, locked, muted, hidden, ripple, syncLock, audioRole, audioStrip })),
    media: assets.map(({ id, kind, name, duration, audio, width, height, fps }) =>
      ({ id, kind, name, duration, audio, width, height, fps })),
    markers, audioMix: project.audioMix, gaps: editor.timelineGaps(project),
    clips: clips.map(c => ({
      id: c.id, label: c.label, trackId: c.trackId, assetId: c.assetId, linkId: c.linkId,
      start: c.start, end: model.endOf(c), source: c.source, length: c.length,
      rate: c.rate, volume: c.volume, text: c.text, caption: c.caption,
      x: c.x, y: c.y, scale: c.scale, opacity: c.opacity, rotation: c.rotation,
      look: c.look, basicLook: c.basicLook, exposure: c.exposure, contrast: c.contrast, saturation: c.saturation,
      temperature: c.temperature, tint: c.tint, transition: c.transition,
      effects: c.effects, masks: c.masks?.map(m => ({ id: m.id, shape: m.shape })), keyframes: c.keys?.length ?? 0, gradeNodes: (c.grades ?? []).map(g => g.label || g.id),
    })),
  };
}

export function executeEdit(project, tool, params, mode) {
  const result = {};
  let next = project;
  if (mode === "batch") {
    result.steps = params.edits.map(({ tool: name, args: input }, index) => {
      try {
        checkTool(name, input, true);
        const { project: updated, ...detail } = applyEdit(next, name, input);
        validateProject(updated);
        next = updated;
        return { tool: name, ...detail };
      } catch (error) {
        throw new Error(`Edit ${index + 1} (${name}): ${error.message}`);
      }
    });
  } else if (mode === "edit") {
    const { project: updated, ...detail } = applyEdit(project, tool, params);
    next = updated;
    Object.assign(result, detail);
  }
  validateProject(next);
  return { next, result };
}
