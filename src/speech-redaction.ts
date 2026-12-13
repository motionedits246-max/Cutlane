import { readEnvelope, sliceAudioAutomation, type AudioPoint } from "./audio-mix";
import { clamp, newClip, createTrack, type Asset, type Clip, type EditRange, type Project } from "./model";

const term = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
export const defaultRedactionTerms = "fuck, fucking, shit, bullshit, asshole, bitch";

export type WordMatch = EditRange & { id: string; text: string };

export function wordMatches(clip: Clip, asset: Asset, query: string): WordMatch[] {
  const phrases = query.split(/[,\n]+/).map((text) => text.trim().split(/\s+/).map(term).filter(Boolean)).filter(({ length }) => length);
  const words = [...(asset.transcriptWords ?? [])]
    .filter((word) => Number.isFinite(word.start) && Number.isFinite(word.end) && word.end > word.start && term(word.text))
    .sort((a, b) => a.start - b.start);
  const tokens = words.map(({ text }) => term(text));
  return words.flatMap((word, index) => {
    const phrase = phrases.find((input) => input.every((text, offset) => tokens[index + offset] === text &&
      (!offset || words[index + offset].start - words[index + offset - 1].end <= .45)));
    if (!phrase) return [];
    const last = index + phrase.length - 1;
    const start = clamp((word.start - clip.source) / clip.rate - .025, 0, clip.length);
    const end = clamp((words[last].end - clip.source) / clip.rate + .025, 0, clip.length);
    if (end - start < .008) return [];
    return [{ id: `${index}/${last}`, start, end, text: words.slice(index, last + 1).map(({ text }) => text).join(" ") }];
  });
}

export function redactionRanges(matches: readonly EditRange[]): EditRange[] {
  const grouped: EditRange[] = [];
  for (const match of [...matches].sort((a, b) => a.start - b.start)) {
    const last = grouped.at(-1);
    if (last && match.start <= last.end + .016) last.end = Math.max(match.end, last.end);
    else grouped.push({ start: match.start, end: match.end });
  }
  return grouped;
}

export function muteWordRanges(clip: Clip, ranges: readonly EditRange[]): Clip {
  if (!ranges.length) return clip;
  const existing = clip.audioAutomation?.gain;
  const points: AudioPoint[] = [];
  const original = (at: number) => readEnvelope(existing, at, 100);
  function copySpan(from: number, to: number) {
    if (to - from <= .000001) {
      points.push({ at: from, value: original(from) });
      return;
    }
    const cropped = sliceAudioAutomation(clip.audioAutomation, from, to - from)?.gain;
    if (cropped) {
      for (const key of cropped) points.push({ ...key, at: key.at + from });
    } else {
      points.push({ at: from, value: 100 }, { at: to, value: 100 });
    }
  }
  let from = 0;
  for (const { start, end } of ranges) {
    if (start > from) copySpan(from, Math.max(from, start - .008));
    points.push({ at: start, value: 0 }, { at: end, value: 0 });
    from = Math.min(clip.length, end + .008);
  }
  if (from < clip.length) copySpan(from, clip.length);
  else if ((points.at(-1)?.at ?? 0) < clip.length) points.push({ at: clip.length, value: original(clip.length) });
  const final = points.filter((key, index) => index === 0 || key.at - points[index - 1].at > .000001);
  if (final.length > 64) {
    throw new Error("This clip would exceed 64 volume keyframes. Select fewer matches or split the clip first.");
  }
  return { ...clip, audioAutomation: { ...clip.audioAutomation, gain: final } };
}

export function applyWordRedaction(project: Project, clipId: string, ranges: readonly EditRange[], tone?: Asset): Project {
  const clip = project.clips.find((item) => item.id === clipId);
  if (!clip || !ranges.length || project.tracks.find((track) => track.id === clip.trackId)?.locked) return project;
  const updated = muteWordRanges(clip, ranges);
  const clips = project.clips.map((item) => item === clip ? updated : item);
  if (!tone) return { ...project, clips };
  const track = { ...createTrack("audio"), name: "Speech bleeps", audioRole: "effects" as const };
  return {
    ...project,
    assets: project.assets.some((asset) => asset.id === tone.id) ? project.assets : [...project.assets, tone],
    tracks: [...project.tracks, track],
    clips: [...clips, ...ranges.map(({ start, end }) => ({
      ...newClip(track, clip.start + start, tone),
      length: Math.min(tone.duration, end - start),
      fadeIn: .008,
      fadeOut: .008,
      volume: 55,
    }))],
  };
}
