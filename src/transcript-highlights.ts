import { emptyProject, newClip, uid, type Asset, type Project, type Sequence } from "./model";
import type { Caption } from "./plugin-schema";
import { addCaptionClips, wrapCaption } from "./subtitles";
import { hasCompleteWordTiming, transcriptPassages, type Passage } from "./transcript-assembly";

type Cue = { passage: Passage; startFrame: number; endFrame: number; words: Set<string> };
export type Highlight = {
  startFrame: number;
  endFrame: number;
  cues: Cue[];
  score: number;
};

export const highlightId = ({ startFrame, endFrame }: Highlight) => `${startFrame}:${endFrame}`;
export const highlightText = ({ cues }: Highlight) => cues.map(({ passage }) => passage.text.trim()).join(" ");

function transcriptCues(asset: Asset, fps: number) {
  const lastFrame = Math.floor(asset.duration * fps + 1e-7);
  const cues: Cue[] = [];
  for (const passage of transcriptPassages([asset])) {
    const startFrame = Math.max(Math.round(passage.start * fps), cues.at(-1)?.endFrame ?? 0);
    const endFrame = Math.min(lastFrame, Math.round(passage.end * fps));
    if (endFrame <= startFrame) continue;
    const words = new Set(passage.text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
    if (words.size) cues.push({ passage, startFrame, endFrame, words });
  }
  return cues;
}

const sentenceEnd = /[.!?。！？।]["'’”)]*$/u;

function rankHighlights(asset: Asset, fps: number, minimum: number, maximum: number, shorts: boolean) {
  const cues = transcriptCues(asset, fps);
  const frequency = new Map<string, number>();
  for (const { words } of cues) {
    for (const word of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const information = cues.map(({ words }) => {
    let total = 0;
    for (const word of words) total += Math.log1p(cues.length / frequency.get(word)!);
    return total / words.size / Math.log1p(cues.length);
  });

  const candidates: { first: number; last: number; startFrame: number; endFrame: number; score: number }[] = [];
  for (let first = 0; first < cues.length; first++) {
    const { startFrame } = cues[first];
    let spoken = 0;
    let significance = 0;
    let best: typeof candidates[number] | undefined;
    for (let last = first; last < cues.length; last++) {
      const cue = cues[last];
      const { endFrame } = cue;
      const length = endFrame - startFrame;
      if (length > maximum * fps || (last > first && cue.startFrame - cues[last - 1].endFrame > 2.5 * fps)) break;
      const cueLength = endFrame - cue.startFrame;
      spoken += cueLength;
      significance += information[last] * cueLength;
      if (length < minimum * fps) continue;

      const startsCleanly = first === 0 ||
        startFrame - cues[first - 1].endFrame >= .6 * fps ||
        sentenceEnd.test(cues[first - 1].passage.text.trim());
      const endsCleanly = sentenceEnd.test(cue.passage.text.trim()) || last === cues.length - 1;
      const score = .55 * significance / spoken + .2 * spoken / length +
        (startsCleanly ? .13 : 0) + (endsCleanly ? .12 : 0) +
        (shorts ? .2 : .08) * length / (maximum * fps);
      const candidate = { first, last, startFrame, endFrame, score };
      if (!shorts) candidates.push(candidate);
      else if (!best || score >= best.score) best = candidate;
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a, b) => b.score - a.score || a.startFrame - b.startFrame || b.endFrame - a.endFrame);
  return { candidates, cues };
}

function overlaps(a: Pick<Highlight, "startFrame" | "endFrame">, b: Pick<Highlight, "startFrame" | "endFrame">) {
  return a.startFrame < b.endFrame && b.startFrame < a.endFrame;
}

export function planHighlights(asset: Asset, fps: number, seconds: number, mode: "shorts" | "recap"): Highlight[] {
  if ((asset.kind !== "video" && asset.kind !== "audio") || !Number.isFinite(fps) || fps <= 0 || !Number.isFinite(seconds) || seconds <= 0) return [];
  const shorts = mode === "shorts";
  const { candidates, cues } = rankHighlights(asset, fps, shorts ? Math.min(6, seconds / 2) : 2, shorts ? seconds : 12, shorts);
  const chosen: Highlight[] = [];
  let budget = shorts ? Infinity : Math.round(seconds * fps);
  for (const { first, last, ...candidate } of candidates) {
    const length = candidate.endFrame - candidate.startFrame;
    if (length > budget || chosen.some((previous) => overlaps(previous, candidate))) continue;
    chosen.push({ ...candidate, cues: cues.slice(first, last + 1) });
    budget -= length;
    if (shorts ? chosen.length === 5 : budget < 2 * fps) break;
  }
  if (!shorts) chosen.sort((a, b) => a.startFrame - b.startFrame);
  return chosen;
}

export function buildHighlightTimelines(project: Project, asset: Asset, highlights: Highlight[], mode: "shorts" | "recap"): Sequence[] {
  const shorts = mode === "shorts";
  const { fps } = project;
  const lastFrame = Math.floor(asset.duration * fps + 1e-7);
  if (!highlights.length || asset.kind !== "video" || !project.assets.includes(asset) ||
      highlights.some(({ startFrame, endFrame }) => startFrame < 0 || endFrame <= startFrame || endFrame > lastFrame)) {
    throw new Error("Choose a highlight from an available video source.");
  }

  const groups = shorts ? highlights.map((highlight) => [highlight]) : [[...highlights].sort((a, b) => a.startFrame - b.startFrame)];
  return groups.map((group) => {
    const { tracks } = emptyProject();
    const video = tracks.find(({ kind }) => kind === "video")!;
    const name = shorts ? `Short · ${highlightText(group[0]).replace(/\s+/gu, " ").slice(0, 65)}` :
      `Recap · ${asset.name.slice(0, 65)}`;
    const canvas = shorts ? { width: 1080, height: 1920 } : undefined;
    let frames = 0;
    const captions: Caption[] = [];
    const clips = group.map(({ startFrame, endFrame, cues }) => {
      const length = endFrame - startFrame;
      const clip = { ...newClip(video, frames / fps, asset), source: startFrame / fps,
        length: length / fps, fit: shorts ? "cover" as const : "contain" as const, audioRole: "dialogue" as const };
      if (shorts) {
        const offset = (frames - startFrame) / fps;
        for (const cue of cues) {
          const { passage } = cue;
          const timed = hasCompleteWordTiming(passage);
          captions.push({ start: cue.startFrame / fps + offset, end: cue.endFrame / fps + offset,
            text: wrapCaption(passage.text, 24, timed),
            words: timed ? passage.words.map((word) => ({ ...word, start: word.start + offset, end: word.end + offset })) : undefined });
        }
      }
      frames += length;
      return clip;
    });
    const timeline = addCaptionClips({ ...project, ...canvas, tracks, clips }, captions, 0);
    return { id: uid(), name, canvas, tracks: timeline.tracks,
      clips: timeline.clips.map((clip) => clip.caption
        ? { ...clip, y: 29, fontSize: 3.2, textVisual: { autoFit: { width: 80, height: 21 } } }
        : clip),
    };
  });
}
