import { endOf, type Clip, type Project } from "./model";
import type { Caption } from "./plugin-schema";

export type SubtitleFormat = "srt" | "vtt";
export const subtitleImportLimit = 256_000;
const timestamp = /^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/;
const entities = { amp: "&", lt: "<", gt: ">", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f" };

function seconds(value: string) {
  const match = timestamp.exec(value);
  return match ? Number(match[1] ?? 0) * 3600 + +match[2] * 60 + +match[3] + +match[4] / 1000 : NaN;
}

export function parseSubtitles(value: string): Caption[] {
  if (typeof value !== "string" || value.length > subtitleImportLimit)
    throw new Error("Caption file exceeds 256 KB.");
  const source = value.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  const captions: Caption[] = [];
  for (const block of source.split(/\n[ \t]*\n+/)) {
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
    const lines = block.split("\n");
    const index = lines.findIndex((line) => line.includes("-->"));
    if (index < 0) continue;
    const [from, to] = lines[index].trim().split(/\s+-->\s+/);
    const start = seconds(from), end = seconds(to?.split(/\s+/)[0] ?? "");
    const text = lines.slice(index + 1).join("\n").replace(/<[^>\n]*>/g, "")
      .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name: keyof typeof entities) => entities[name]).trim();
    if (!(end > start && end <= 24 * 3600) || !text || text.length > 1000)
      throw new Error("A caption has invalid timing or text.");
    captions.push({ start, end, text });
    if (captions.length > 2000) throw new Error("Import up to 2,000 captions at a time.");
  }
  if (!captions.length) throw new Error("No timed SRT or WebVTT captions were found.");
  return captions.sort((a, b) => a.start - b.start);
}

export function captionClips(project: Project) {
  const legacy = new Set(project.tracks.filter(({ name, kind }) => kind === "text" && /^Captions(?: \d+)?$/.test(name))
    .map(({ id }) => id));
  return project.clips.filter((clip) => clip.text?.trim() &&
    (clip.caption || clip.wordTiming?.length || legacy.has(clip.trackId))).sort((a, b) => a.start - b.start);
}

function stamp(time: number, format: SubtitleFormat) {
  const ms = Math.max(0, Math.round(time * 1000));
  const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
  return `${parts.map((part) => String(part).padStart(2, "0")).join(":")}${format === "srt" ? "," : "."}${String(ms % 1000).padStart(3, "0")}`;
}

export function writeSubtitles(clips: Clip[], format: SubtitleFormat) {
  const cues = clips.map((clip, index) => {
    const text = clip.text!.trim().split(/\r?\n/).filter((line) => line.trim()).join("\n")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `${format === "srt" ? `${index + 1}\n` : ""}${stamp(clip.start, format)} --> ${stamp(endOf(clip), format)}\n${text}`;
  });
  return `${format === "vtt" ? "WEBVTT\n\n" : ""}${cues.join("\n\n")}\n`;
}
