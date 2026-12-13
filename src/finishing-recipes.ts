import { createTrack, endOf, newClip, type Asset, type Clip, type Project } from "./model";
import type { Letterbox } from "./letterbox";

export const finishingRecipes = {
  "Warm film": { look: "amber", aspect: "2.39", grain: .4, level: 34 },
  "Cool trailer": { look: "nordic", aspect: "2.39", grain: .65, level: 51 },
  "Silver newsreel": { look: "mono", aspect: "1.85", grain: .9, level: 27 },
} satisfies Record<string, { look: string; aspect: Letterbox["aspect"]; grain: number; level: number }>;
export type FinishingRecipe = keyof typeof finishingRecipes;

export function recipeTargets(project: Project, selected: ReadonlySet<string>) {
  const picture = new Set(project.tracks.filter(({ kind, locked }) => kind === "video" && !locked).map(({ id }) => id));
  return project.clips.filter(({ id, assetId, trackId }) => selected.has(id) && !!assetId && picture.has(trackId));
}

export function applyFinishingRecipe(project: Project, selected: ReadonlySet<string>, name: FinishingRecipe, sound: Asset): Project {
  const targets = recipeTargets(project, selected);
  if (!targets.length) throw new Error("Select at least one unlocked picture clip.");
  if (sound.kind !== "audio" || sound.duration < 1 / project.fps) throw new Error("The recipe sound is unavailable.");
  const settings = finishingRecipes[name];
  const bars = { ...createTrack("effect"), name: `${name} · Bars` };
  const audio = { ...createTrack("audio"), name: `${name} · Whoosh` };
  const ids = new Set(targets.map(({ id }) => id));
  const starts = [...new Set(targets.map(({ start }) => start))];
  const spans: { start: number; end: number }[] = [];
  for (const clip of [...targets].sort((a, b) => a.start - b.start)) {
    const last = spans.at(-1);
    if (last && clip.start <= last.end + 1e-6) last.end = Math.max(last.end, endOf(clip));
    else spans.push({ start: clip.start, end: endOf(clip) });
  }
  const overlay: Clip[] = spans.map(({ start, end }) => ({ ...newClip(bars, start), label: `${name} · Letterbox`,
    length: end - start, effects: [], letterbox: { aspect: settings.aspect, fade: .25 } }));
  const whooshes: Clip[] = starts.map((start) => ({ ...newClip(audio, start, sound), volume: settings.level,
    audioRole: "effects", label: `${name} · Whoosh`, length: sound.duration }));
  const clips = project.clips.map((clip) => !ids.has(clip.id) ? clip : { ...clip, look: settings.look, basicLook: undefined,
    effects: [...new Set([...clip.effects, "recipe-grain"])],
    frameInputs: { ...clip.frameInputs, "recipe-grain": { amount: settings.grain } } });
  return { ...project, tracks: [bars, ...project.tracks, audio], clips: [...clips, ...overlay, ...whooshes],
    assets: project.assets.some(({ id }) => id === sound.id) ? project.assets : [...project.assets, sound] };
}
