import type { Asset } from "./model";

export function transcriptTitle(asset: Asset): string | undefined {
  const { start = 0, end = asset.duration } = asset.initialRange ?? {};
  const phrases = (asset.transcript ?? [])
    .filter((cue) => cue.end > start && cue.start < end && cue.text.trim())
    .sort((a, b) => a.start - b.start);
  let line = phrases[0]?.text;
  if (!line) {
    line = (asset.transcriptWords ?? [])
      .filter((word) => word.end > start && word.start < end)
      .sort((a, b) => a.start - b.start)
      .slice(0, 9)
      .map((word) => word.text)
      .join(" ");
  }
  const title = line.replace(/\s+/g, " ").trim().split(/(?<=[.!?।])\s+/u, 1)[0];
  if (!title) return;
  return Array.from(title).slice(0, 72).join("").trim();
}
