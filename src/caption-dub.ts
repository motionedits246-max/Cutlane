import { createTrack, newClip, type Asset, type Clip, type Project } from "./model";

export type DubVoice = { name: string; language: string };
export type DubCue = { text: string; seconds: number };

export function captionDubCues(captions: readonly Clip[]): DubCue[] {
  if (!captions.length || captions.length > 48) {
    throw new Error("Select 1 to 48 captions at a time.");
  }
  let end = 0;
  return captions.map(({ start, length, text }, index) => {
    const cue = index + 1;
    const line = text?.replace(/\s+/g, " ").trim();
    // A single dub track can play only one line at a time.
    if (!Number.isFinite(start) || start < 0 || start + 0.000001 < end) {
      throw new Error(`Cue ${cue} overlaps another caption. Select one set of non-overlapping captions.`);
    }
    if (!line || line.length > 500 || !Number.isFinite(length) || length < 0.2 || length > 30) {
      throw new Error(`Cue ${cue} needs 1 to 500 characters and a duration of 0.2 to 30 seconds.`);
    }
    end = start + length;
    return { text: line, seconds: length };
  });
}

export function addCaptionDub(project: Project, captions: readonly Clip[], assets: readonly Asset[], voice: DubVoice): Project {
  if (captions.length !== assets.length || !assets.length || assets.some((asset, index) =>
    asset.kind !== "audio" || !asset.audio || !Number.isFinite(asset.duration) ||
    Math.abs(asset.duration - captions[index].length) > 0.002)) {
    throw new Error("The generated audio does not match the selected caption cues.");
  }
  const captionTracks = new Set(project.tracks.filter(({ locked }) => !locked).map(({ id }) => id));
  if (captions.some((clip) => !captionTracks.has(clip.trackId) || !project.clips.includes(clip))) {
    throw new Error("The captions changed while generating the dub.");
  }
  const track = { ...createTrack("audio"), name: `Dub · ${voice.language || voice.name}`, audioRole: "dialogue" as const };
  const clips = captions.map((caption, index) => ({
    ...newClip(track, caption.start, assets[index]),
    label: caption.text!.replace(/\s+/g, " ").trim().slice(0, 64),
    length: caption.length,
  }));
  return { ...project, tracks: [...project.tracks, track], assets: [...project.assets, ...assets], clips: [...project.clips, ...clips] };
}
