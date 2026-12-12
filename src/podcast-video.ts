import { draftChapters, insertChapters } from "./chapter-draft";
import { clamp, createTrack, emptyProject, endOf, newClip, uid, type Asset, type Clip, type EditRange, type Project, type Sequence } from "./model";
import type { Caption } from "./plugin-schema";
import { addCaptionClips, captionClips, wrapCaption } from "./subtitles";
import { hasCompleteWordTiming, transcriptPassages } from "./transcript-assembly";

export function waveArtwork(asset: Asset, range: EditRange) {
  const peaks = asset.peaks ?? [];
  const width = 600;
  const height = 120;
  const bars = 72;
  const strokes = Array.from({ length: bars }, (_, i) => {
    const from = (range.start + (range.end - range.start) * i / bars) / asset.duration * peaks.length;
    const to = (range.start + (range.end - range.start) * (i + 1) / bars) / asset.duration * peaks.length;
    const peak = peaks.slice(Math.floor(from), Math.ceil(to)).reduce((max, value) => Math.max(max, Number.isFinite(value) ? value : 0), 0);
    const x = (i + .5) * width / bars;
    const amplitude = Math.max(3, Math.sqrt(clamp(peak, 0, 1)) * 52);
    return `M${x.toFixed(2)} ${(height / 2 - amplitude).toFixed(2)}v${(2 * amplitude).toFixed(2)}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><path d="${strokes}" fill="none" stroke="#57d6de" stroke-width="4" stroke-linecap="round"/></svg>`;
}

function speakerPlate(track: Project["tracks"][number], start: number, length: number, name: string): Clip {
  return {
    ...newClip(track, start), length, label: name, text: name, fontSize: 4.2, y: 17,
    textOutline: true, textBox: true, color: "#e8fbff",
  };
}

export function addSpeakerLabels(project: Project, captions: readonly Clip[], name: string): Project {
  const label = name.trim().slice(0, 52);
  const ids = new Set(captions.map((clip) => clip.id));
  const unlocked = new Set(project.tracks.filter(({ locked }) => !locked).map(({ id }) => id));
  const eligible = captionClips(project).filter((clip) => ids.has(clip.id) && unlocked.has(clip.trackId));
  if (!label || !eligible.length) return project;
  const track = { ...createTrack("text"), name: "Speaker labels" };
  const spans: EditRange[] = [];
  for (const clip of [...eligible].sort((a, b) => a.start - b.start)) {
    const last = spans.at(-1);
    if (last && clip.start <= last.end + .1) last.end = Math.max(last.end, endOf(clip));
    else spans.push({ start: clip.start, end: endOf(clip) });
  }
  const assigned = new Set(eligible.map(({ id }) => id));
  const clips = project.clips.map((clip) => assigned.has(clip.id) ? { ...clip, captionSpeaker: label } : clip);
  return {
    ...project,
    tracks: [track, ...project.tracks],
    clips: [...clips, ...spans.map(({ start, end }) => speakerPlate(track, start, end - start, label))],
  };
}

export function buildPodcastVideo(project: Project, asset: Asset, range: EditRange, speaker: string, portrait: boolean): Sequence {
  const { fps } = project;
  const duration = Math.floor(asset.duration * fps + 1e-7) / fps;
  const start = clamp(Math.round(range.start * fps) / fps, 0, duration);
  const end = clamp(Math.round(range.end * fps) / fps, start, duration);
  const length = end - start;
  if (asset.kind !== "audio" || !asset.peaks?.length || !(length >= 1 / fps - .000001)) {
    throw new Error("Choose a valid range in an audio file with a waveform.");
  }
  const { tracks } = emptyProject();
  const audio = tracks.find(({ kind }) => kind === "audio")!;
  audio.name = "Podcast audio";
  const art = { ...createTrack("text"), name: "Waveform" };
  const name = speaker.trim().slice(0, 52) || "Speaker";
  const captions: Caption[] = transcriptPassages([asset]).flatMap((passage) => {
    const from = Math.max(start, passage.start), to = Math.min(end, passage.end);
    if (to - from < 1 / fps) return [];
    const timed = hasCompleteWordTiming(passage) && passage.start >= start && passage.end <= end;
    return [{
      start: from - start, end: to - start, text: wrapCaption(passage.text, portrait ? 25 : 40, timed),
      words: timed ? passage.words.map((word) => ({ ...word, start: word.start - start, end: word.end - start })) : undefined,
    }];
  });
  const canvas = portrait ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
  const waveform: Clip = {
    ...newClip(art, 0), length, y: -7, text: "Waveform", label: "Podcast waveform",
    textVisual: { svg: waveArtwork(asset, { start, end }) },
  };
  const clip: Clip = { ...newClip(audio, 0, asset), length, source: start, audioRole: "dialogue" };
  const captioned = addCaptionClips({ ...project, ...canvas, tracks: [art, ...tracks], clips: [clip, waveform], markers: [] }, captions, 0);
  const identified = addSpeakerLabels(captioned, captioned.clips.filter((item) => item.caption), name);
  const chapters = draftChapters(captions, 45, fps);
  const result = insertChapters(identified, chapters, true);
  return {
    id: uid(), name: `Podcast · ${asset.name.slice(0, 50)}`, canvas,
    tracks: result.tracks, clips: result.clips, markers: result.markers,
  };
}
