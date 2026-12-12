import type { ClipMotion } from "./clip-motion";
import { clamp, createTrack, newClip, roundTime, type Asset, type Clip, type Project } from "./model";

const terms = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const noiseWords = new Set(["video", "still", "audio", "image", "footage", "unsorted", "vertical", "landscape", "untitled", "export", "with", "from", "this", "that", "about"]);
const punchSeed = 83192;

export type EmphasisPoint = { at: number; label: string };

export function emphasisPoints(clip: Clip, asset: Asset, fps: number, keywords: string): EmphasisPoint[] {
  const wanted = new Set(terms(keywords));
  const keywordsOnly = wanted.size > 0;
  const matches = (text: string) => terms(text).some((term) => wanted.has(term));
  const words = asset.transcriptWords ?? [];
  const cues = (asset.transcript ?? []).filter((cue) => keywordsOnly ? matches(cue.text)
    : /[!！]|\blaugh(?:s|ter|ing)?\b/i.test(cue.text));
  const wordHits = words.filter((word) => keywordsOnly ? matches(word.text) : /\d|[!！]/u.test(word.text));
  const events = [
    ...wordHits,
    ...cues.flatMap((cue) => {
      if (wordHits.some((word) => word.start >= cue.start && word.start < cue.end)) return [];
      return [{ ...cue, start: cue.start + Math.min(.6, (cue.end - cue.start) * .35) }];
    }),
  ].sort((a, b) => a.start - b.start);

  const points: EmphasisPoint[] = [];
  for (const event of events) {
    const at = roundTime((event.start - clip.source) / clip.rate, fps);
    if (!Number.isFinite(at) || at < 0 || at > clip.length - .22 || at - (points.at(-1)?.at ?? -2) < 1.15) continue;
    points.push({ at, label: event.text.trim() });
    if (points.length >= 30) break;
  }
  return points;
}

export function punchAtEmphasis(clip: Clip, points: readonly EmphasisPoint[], fps: number, strength: number): Clip {
  if (!points.length) return clip;
  const kept = (clip.motions ?? []).filter((motion) => motion.id !== "a031" || motion.seed !== punchSeed);
  const hits: ClipMotion[] = points.map(({ at }) => ({
    id: "a031",
    seed: punchSeed,
    options: { size: 100 + clamp(strength, 5, 20) },
    delay: Math.max(0, roundTime(at - .1, fps)),
    duration: .34,
    ease: "Smooth",
  }));
  return { ...clip, motions: [...kept, ...hits] };
}

export type BRollSuggestion = { id: string; at: number; length: number; asset: Asset; match: string };

export function suggestBRoll(project: Project, clip: Clip, speech: Asset, sources: Asset[]): BRollSuggestion[] {
  const library = sources.filter((asset) => asset.id !== speech.id && asset.path !== speech.path &&
    (asset.kind === "video" || asset.kind === "image"));
  const index = library.map((asset) => ({
    asset,
    tags: new Set(terms(asset.name.replace(/\.[a-z0-9]{1,10}$/i, "")).filter((tag) =>
      tag.length >= 3 && !noiseWords.has(tag) && !/^\d+$/u.test(tag))),
  }));
  const used = new Set<string>();
  const suggestions: BRollSuggestion[] = [];
  const cues = [...(speech.transcript ?? [])].sort((a, b) => a.start - b.start);
  const words = speech.transcriptWords ?? [];
  for (const cue of cues) {
    const cueTerms = new Set(terms(cue.text));
    const best = index.filter(({ asset }) => !used.has(asset.id))
      .map(({ asset, tags }) => ({ asset, hits: [...tags].filter((tag) => cueTerms.has(tag)) }))
      .filter(({ hits }) => hits.length > 0)
      .sort((a, b) => b.hits.length - a.hits.length || a.asset.name.localeCompare(b.asset.name))[0];
    if (!best) continue;
    const match = new Set(best.hits);
    const word = words.find((word) => word.start >= cue.start && word.start < cue.end &&
      terms(word.text).some((term) => match.has(term)));
    const relative = roundTime(((word?.start ?? cue.start) - clip.source) / clip.rate, project.fps);
    if (!Number.isFinite(relative) || relative < 0 || relative >= clip.length) continue;
    const at = clip.start + relative;
    if (at < (suggestions.at(-1)?.at ?? -2) + (suggestions.at(-1)?.length ?? 0) + .2) continue;
    const available = best.asset.initialRange ? best.asset.initialRange.end - best.asset.initialRange.start : best.asset.duration;
    const clipLimit = best.asset.kind === "image" ? 3 : available;
    const length = Math.floor(Math.min(3, clipLimit, clip.length - relative) * project.fps + 1e-7) / project.fps;
    if (length < 1 / project.fps) continue;
    suggestions.push({ id: best.asset.id, at, length, asset: best.asset, match: best.hits.join(", ") });
    used.add(best.asset.id);
    if (suggestions.length >= 24) break;
  }
  return suggestions;
}

export function insertBRoll(project: Project, suggestions: readonly BRollSuggestion[]): Project {
  if (!suggestions.length) return project;
  const track = { ...createTrack("video"), name: "B-roll suggestions" };
  const clips = suggestions.map(({ at, length, asset }) => ({
    ...newClip(track, at, asset),
    length,
    volume: 0,
  }));
  const index = Math.max(0, project.tracks.findIndex(({ kind }) => kind === "video"));
  return {
    ...project,
    tracks: [...project.tracks.slice(0, index), track, ...project.tracks.slice(index)],
    clips: [...project.clips, ...clips],
  };
}
