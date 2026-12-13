import { createTrack, durationOf, endOf, newClip, roundTime, type Clip, type Project, type Track } from "./model";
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

export function addCaptionClips(project: Project, captions: Caption[], anchor: number, source?: Clip): Project {
  const lanes: { track: Track; end: number }[] = [];
  const clips: Clip[] = [];
  const first = source?.start ?? anchor;
  const rate = source?.rate ?? 1;
  const portrait = project.width < project.height;
  const cues = source ? captions.flatMap((caption) => speechPhrases(caption, portrait ? 26 : 36)) : captions.slice();
  for (const caption of cues.sort((a, b) => a.start - b.start)) {
    const start = first + caption.start / rate;
    const clipStart = source ? start : roundTime(start, project.fps);
    const cueEnd = first + caption.end / rate;
    const end = Math.min(
      source ? cueEnd : roundTime(cueEnd, project.fps),
      source ? endOf(source) : Infinity,
    );
    if (end - clipStart < (source ? 1 / 120 : 1 / project.fps) - 1e-9) continue;
    let lane = lanes.find(({ end }) => end <= clipStart + 0.00001);
    if (!lane) {
      lane = { track: { ...createTrack("text"), name: lanes.length ? `Captions ${lanes.length + 1}` : "Captions" }, end: 0 };
      lanes.push(lane);
    }
    lane.end = end;
    const laneIndex = Math.min(4, lanes.indexOf(lane));
    clips.push({
      ...newClip(lane.track, clipStart), label: caption.text.split("\n")[0].slice(0, 50),
      text: caption.text, caption: true, length: end - clipStart,
      fontSize: source ? (portrait ? 4.25 : 5.4) : 4.5,
      y: source ? 34 - laneIndex * 12 : 37 - laneIndex * 8,
      ...(source && { textBox: true, textVisual: { align: "center", boxColor: "#111318", autoFit: { width: 86, height: 19 } } }),
      wordTiming: caption.words?.map((word) => ({
        text: word.text, start: Math.max(0, first + word.start / rate - clipStart),
        end: Math.min(end - clipStart, first + word.end / rate - clipStart),
      })).filter((word) => word.end > word.start),
      textOutline: true,
    });
  }
  if (!clips.length) return project;
  return { ...project, tracks: [...lanes.map(({ track }) => track), ...project.tracks], clips: [...project.clips, ...clips] };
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

export type CaptionIssue = {
  kind: "Missing caption" | "Overlap" | "Fast reading" | "Long line";
  at: number;
  detail: string;
};

export function checkCaptions(project: Project, reference: Caption[] = []): CaptionIssue[] {
  const clips = captionClips(project);
  const issues: CaptionIssue[] = [];
  let activeEnd = -Infinity;
  const covered: { start: number; end: number }[] = [];
  for (const clip of clips) {
    const end = endOf(clip);
    if (clip.start < activeEnd - 0.001)
      issues.push({ kind: "Overlap", at: clip.start, detail: clip.label });
    const text = clip.text!.trim();
    const characters = Array.from(text.replace(/\s+/g, " ")).length;
    if (characters / Math.max(clip.length, 0.001) > 20)
      issues.push({ kind: "Fast reading", at: clip.start, detail: `${Math.round(characters / clip.length)} characters/sec` });
    const longest = Math.max(...text.split(/\r?\n/).map((line) => Array.from(line).length));
    if (longest > 42)
      issues.push({ kind: "Long line", at: clip.start, detail: `${longest} characters on one line` });
    const previous = covered.at(-1);
    if (previous && clip.start <= previous.end + 0.001) previous.end = Math.max(previous.end, end);
    else covered.push({ start: clip.start, end });
    activeEnd = Math.max(activeEnd, end);
  }
  for (const clip of project.clips) {
    if (clip.caption && !clip.text?.trim()) issues.push({ kind: "Missing caption", at: clip.start, detail: "Empty caption clip" });
  }

  let index = 0;
  for (const cue of [...reference].sort((a, b) => a.start - b.start)) {
    while (index < covered.length && covered[index].end <= cue.start) index++;
    let seconds = 0;
    for (let i = index; i < covered.length && covered[i].start < cue.end; i++) {
      seconds += Math.max(0, Math.min(cue.end, covered[i].end) - Math.max(cue.start, covered[i].start));
    }
    if (seconds < (cue.end - cue.start) * 0.8)
      issues.push({ kind: "Missing caption", at: cue.start, detail: cue.text });
  }
  return issues.sort((a, b) => a.at - b.at);
}

const graphemeSegmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : undefined;
const graphemes = (text: string) => graphemeSegmenter ? Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment) : Array.from(text);
const wordSegmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "word" }) : undefined;
const wordKey = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

function speechPhrases(caption: Caption, maxWidth: number): Caption[] {
  const text = caption.text.trim().replace(/\s+/gu, " ");
  if (!text || !Number.isFinite(caption.start) || !Number.isFinite(caption.end) || caption.start < 0 || caption.end <= caption.start) return [];
  const words = caption.words ?? [];
  const fallback = { ...caption, text: wrapCaption(text, maxWidth, true), words: undefined };
  if (!words.length || words.some((word, i) => !Number.isFinite(word.start) || !Number.isFinite(word.end) ||
    word.start < caption.start || word.end > caption.end || word.start >= word.end ||
    (i > 0 && (word.start < words[i - 1].start || word.end < words[i - 1].end)))) return [fallback];

  let spans = Array.from(text.matchAll(/\S+/gu), (match) => ({ index: match.index, key: wordKey(match[0]) }))
    .filter(({ key }) => key);
  const matchesWords = () => spans.length === words.length && spans.every(({ key }, i) => key === wordKey(words[i].text));
  if (!matchesWords() && wordSegmenter) {
    spans = Array.from(wordSegmenter.segment(text)).filter(({ isWordLike }) => isWordLike)
      .map(({ index, segment }) => ({ index, key: wordKey(segment) }));
  }
  if (!matchesWords()) return [fallback];

  const cues: Caption[] = [];
  let first = 0;
  for (let i = 1; i <= words.length; i++) {
    const from = first === 0 ? 0 : spans[first].index;
    const end = spans[i]?.index ?? text.length;
    const phrase = text.slice(from, end).trim();
    const next = words[i];
    if (next && next.start - words[i - 1].end < .35 && i - first < 6 &&
      next.end - words[first].start <= 2.4 &&
      graphemes(text.slice(from, spans[i + 1]?.index ?? text.length).trim()).length <= maxWidth * 1.55) continue;
    cues.push({
      start: words[first].start, end: words[i - 1].end,
      text: wrapCaption(phrase, maxWidth, true), words: words.slice(first, i),
    });
    first = i;
  }
  return cues;
}

export function wrapCaption(text: string, maxLength: number, keepTimedWords: boolean) {
  const lines: string[] = [];
  let line = "", length = 0;
  for (const word of text.trim().split(/\s+/u)) {
    const units = graphemes(word);
    if (units.length > maxLength && !keepTimedWords) {
      if (line) lines.push(line);
      for (let start = 0; start + maxLength < units.length; start += maxLength) lines.push(units.slice(start, start + maxLength).join(""));
      const last = (units.length - 1) % maxLength + 1;
      line = units.slice(-last).join("");
      length = last;
      continue;
    }
    if (line && length + 1 + units.length > maxLength) {
      lines.push(line);
      line = "";
      length = 0;
    }
    length += units.length + (line ? 1 : 0);
    line += line ? ` ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

export function formatCaptions(project: Project, maxLength: number, readingSpeed: number, selected?: ReadonlySet<string>) {
  if (!Number.isInteger(maxLength) || maxLength < 12 || maxLength > 100 || !(readingSpeed >= 5 && readingSpeed <= 35))
    throw new Error("Choose 12–100 characters per line and 5–35 characters per second.");
  const locked = new Set(project.tracks.filter((track) => track.locked).map(({ id }) => id));
  const captionIds = new Set(captionClips(project).filter((clip) => !locked.has(clip.trackId) &&
    (!selected || selected.has(clip.id))).map(({ id }) => id));
  const lanes = new Map<string, Clip[]>();
  const total = durationOf(project);
  for (const clip of [...project.clips].sort((a, b) => a.start - b.start)) {
    const lane = lanes.get(clip.trackId);
    if (lane) lane.push(clip); else lanes.set(clip.trackId, [clip]);
  }
  const updated = new Map<string, Clip>();
  let tooFast = 0, longWords = 0;
  for (const lane of lanes.values()) {
    for (let index = 0; index < lane.length; index++) {
      const item = lane[index];
      if (!captionIds.has(item.id) || !item.text) continue;
      const normalized = item.text.trim().replace(/\s+/gu, " ");
      const text = wrapCaption(normalized, maxLength, !!item.wordTiming?.length);
      const needed = graphemes(normalized).length / readingSpeed;
      const desiredEnd = Math.ceil((item.start + needed) * project.fps - 0.00001) / project.fps;
      const freeEnd = lane[index + 1]?.start ?? total;
      const length = Math.max(item.length, Math.min(freeEnd, desiredEnd) - item.start);
      if (length + 0.00001 < needed) tooFast++;
      if (text.split("\n").some((line) => graphemes(line).length > maxLength)) longWords++;
      if (text !== item.text || length > item.length + 0.00001) updated.set(item.id, { ...item, text, length });
    }
  }
  return { count: updated.size, tooFast, longWords, total: captionIds.size,
    project: updated.size ? { ...project, clips: project.clips.map((clip) => updated.get(clip.id) ?? clip) } : project };
}

export function editCaptionText(clip: Clip, text: string): Clip {
  return text === clip.text ? clip : {
    ...clip, text, label: text.trim().split("\n")[0].slice(0, 50) || clip.label, wordTiming: undefined,
  };
}

export function nudgeCaptions(project: Project, ids: ReadonlySet<string>, frames: number): Project {
  if (!Number.isSafeInteger(frames) || !frames || !ids.size) return project;
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const moving = captionClips(project).filter((clip) => ids.has(clip.id) && !locked.has(clip.trackId));
  const delta = frames / project.fps;
  const targets = new Set(moving.map(({ id }) => id));
  const stationary = new Map<string, Clip[]>();
  for (const clip of project.clips) {
    if (!targets.has(clip.id)) stationary.set(clip.trackId, [...(stationary.get(clip.trackId) ?? []), clip]);
  }
  for (const clip of moving) {
    const start = clip.start + delta;
    const end = start + clip.length;
    if (start < -.00001) throw new Error("These captions would start before the timeline.");
    for (const other of stationary.get(clip.trackId) ?? []) {
      const wasSeparate = clip.start >= endOf(other) - .00001 || endOf(clip) <= other.start + .00001;
      if (wasSeparate && start < endOf(other) - .00001 && end > other.start + .00001)
        throw new Error("This nudge would overlap another clip on the same track.");
    }
  }
  return moving.length ? { ...project, clips: project.clips.map((clip) =>
    targets.has(clip.id) ? { ...clip, start: Math.max(0, Math.round((clip.start + delta) * project.fps) / project.fps) } : clip) } : project;
}
