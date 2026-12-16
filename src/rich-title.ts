import { opacityAt, poseAt, type Clip } from "./model";
import { titleFont } from "./preset-text";
import type { CanvasContext } from "./title-canvas";

import { titleFinishSnapshot, type TitleFinish } from "./preset-studio/title-finish";

export const decorations = ["Fill", "Stroke", "Shadow", "Glow", "Gradient"] as const;
export type Decoration = typeof decorations[number];
type Span = { from: number; to: number; style: Decoration; color: string; accent: string };
export type RichTitle = { spans: Span[]; direction: "auto" | "ltr" | "rtl"; path: "straight" | "arch" | "wave"; appearance?: TitleFinish };
export const defaultRichTitle: RichTitle = { spans: [], direction: "auto", path: "straight" };
export const complexTitle = (value: string) => /[\u0300-\u036f\u0590-\u1fff\u2c00-\ud7ff\uf900-\ufdff\ufe70-\ufeff]|[\u{10000}-\u{10ffff}]/u.test(value);
const rtl = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

export function validRichTitle(value: unknown): value is RichTitle {
  if (!value || typeof value !== "object") return false;
  const item = value as RichTitle;
  try { titleFinishSnapshot(item.appearance); } catch { return false; }
  const color = (value: unknown) => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
  return ["auto", "ltr", "rtl"].includes(item.direction) && ["straight", "arch", "wave"].includes(item.path) &&
    Array.isArray(item.spans) && item.spans.length <= 128 && item.spans.every((span, index) => !!span &&
      Number.isInteger(span.from) && Number.isInteger(span.to) && 0 <= span.from && span.from < span.to && span.to <= 6000 &&
      (index === 0 || item.spans[index - 1].to <= span.from) && decorations.includes(span.style) && color(span.color) && color(span.accent));
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function styleTitleRange(rich: RichTitle, text: string, selection: Omit<Span, "from" | "to">, start: number, end: number) {
  if (start >= end) return rich;
  const boundaries = [...Array.from(graphemes.segment(text), ({ index }) => index), text.length];
  const from = boundaries.filter((index) => index <= start).at(-1) ?? 0;
  const to = boundaries.find((index) => index >= end) ?? text.length;
  const range = { from, to };
  if (!(range.from < range.to)) return rich;
  const retained = rich.spans.flatMap((span) => {
    if (span.to <= range.from || span.from >= range.to) return [span];
    const left = span.from < range.from ? [{ ...span, to: range.from }] : [];
    const right = span.to > range.to ? [{ ...span, from: range.to }] : [];
    return [...left, ...right];
  });
  if (retained.length >= 128) throw new Error("Use up to 128 styled ranges in one title.");
  return { ...rich, spans: [...retained, { ...selection, ...range }].sort((a, b) => a.from - b.from) };
}

function letters(ctx: CanvasContext, text: string, x: number, y: number, size: number, ink: string, span?: Span, width?: number, appearance?: TitleFinish) {
  ctx.save();
  ctx.fillStyle = span?.color ?? ink;
  if (span?.style === "Gradient") {
    const fill = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    fill.addColorStop(0, span.color);
    const middle = appearance?.gradientStop;
    if (middle) fill.addColorStop(middle.position, middle.color);
    fill.addColorStop(1, span.accent);
    ctx.fillStyle = fill;
  }
  if (span?.style === "Shadow" || span?.style === "Glow") {
    ctx.shadowColor = span.accent;
    ctx.shadowBlur = size * (span.style === "Glow" ? .19 : .11);
    ctx.shadowOffsetY = span.style === "Shadow" ? size * .09 : 0;
  }
  const shadow = appearance?.shadow;
  if (shadow) {
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = size * shadow.blur / 100;
    ctx.shadowOffsetY = size * shadow.distance / 100;
  }
  const outline = appearance?.outline;
  if (outline || span?.style === "Stroke") {
    ctx.strokeStyle = outline?.color ?? span?.accent ?? "#111113";
    ctx.lineWidth = Math.max(.75, size * (outline ? outline.weight / 100 : .085));
    ctx.lineJoin = "round";
    ctx.strokeText(text, x, y, width);
    if (shadow) ctx.shadowColor = "transparent";
  }
  ctx.fillText(text, x, y, width);
  ctx.restore();
}

export function paintRichTitle(ctx: CanvasContext, clip: Clip, at: number) {
  const rich = validRichTitle(clip.textVisual?.rich) ? clip.textVisual!.rich! : defaultRichTitle;
  const content = (clip.text ?? clip.label).slice(0, 6000);
  const { width, height } = ctx.canvas;
  const pose = poseAt(clip, at);
  const size = Math.max(1, height * clip.fontSize * pose.scale / 10000);
  const font = titleFont(clip.textVisual?.font);
  ctx.save();
  ctx.globalAlpha = opacityAt(clip, at);
  if (clip.textVisual?.plate) { ctx.fillStyle = clip.textVisual.plate; ctx.fillRect(0, 0, width, height); }
  ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
  ctx.rotate(pose.rotation * Math.PI / 180);
  ctx.font = `650 ${size}px ${font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let offset = 0;
  const rows = content.split("\n");
  rows.forEach((row, index) => {
    const base = offset;
    offset += row.length + 1;
    if (!row) return;
    const y = (index - (rows.length - 1) / 2) * size * 1.25;
    const direction = rich.direction === "auto" ? rtl.test(row.match(/\p{L}/u)?.[0] ?? "") ? "rtl" : "ltr" : rich.direction;
    ctx.direction = direction;
    const measured = ctx.measureText(row).width;
    const lineWidth = Math.min(width * .95, measured);
    const align = clip.textVisual?.align;
    const x = align === "left" ? -width * .47 : align === "right" ? width * .47 - lineWidth : -lineWidth / 2;
    if (clip.textBox) {
      ctx.fillStyle = clip.textVisual?.boxColor ?? "#171720d9";
      ctx.fillRect(x - size * .15, y - size * .58, lineWidth + size * .3, size * 1.16);
    }
    const spans = rich.spans.filter((span) => span.from < offset - 1 && span.to > base);
    if (rich.path !== "straight" && !complexTitle(row) && direction === "ltr") {
      let left = 0;
      const waveform = (u: number) => (rich.path === "arch" ? -4 * u * (1 - u) : Math.sin(u * Math.PI * 2)) * size * .60;
      for (const glyph of graphemes.segment(row)) {
        const advance = ctx.measureText(glyph.segment).width;
        const u = (left + advance / 2) / Math.max(1, measured);
        ctx.save();
        ctx.translate(x + lineWidth * u, y + waveform(u));
        ctx.rotate(Math.atan2(waveform(u + .005) - waveform(u - .005), lineWidth * .01));
        ctx.textAlign = "center";
        const style = spans.find((span) => span.from <= base + glyph.index && span.to > base + glyph.index);
        letters(ctx, glyph.segment, 0, 0, size, clip.color, style, Math.max(1, advance * lineWidth / measured), rich.appearance);
        ctx.restore();
        left += advance;
      }
      return;
    }
    if (!spans.length) {
      const style = clip.textOutline ? "Stroke" : clip.textVisual?.style === "glow" || clip.textVisual?.style === "neon" ? "Glow"
        : clip.textVisual?.style === "shadow" ? "Shadow" : "Fill";
      letters(ctx, row, x, y, size, clip.color, { from: 0, to: row.length, style, color: clip.color,
        accent: style === "Glow" ? clip.color : "#111113" }, lineWidth, rich.appearance);
      return;
    }
    // Whole-row styles need no range clip: preserve shaped text and paint
    // outline/shadow outside the measured advance, including RTL rows.
    if (rich.appearance && spans.length === 1 && spans[0].from <= base && spans[0].to >= offset - 1) {
      letters(ctx, row, x, y, size, clip.color, spans[0], lineWidth, rich.appearance);
      return;
    }
    const edges = [...new Set([0, row.length, ...spans.flatMap(({ from, to }) => [Math.max(0, from - base), Math.min(row.length, to - base)])])]
      .sort((a, b) => a - b);
    const position = (index: number) => {
      const distance = lineWidth * ctx.measureText(row.slice(0, index)).width / Math.max(1, measured);
      return x + (direction === "rtl" ? lineWidth - distance : distance);
    };
    for (let i = 1; i < edges.length; i++) {
      const prior = position(edges[i - 1]), next = position(edges[i]);
      const style = spans.find((span) => span.from <= base + edges[i - 1] && span.to > base + edges[i - 1]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.min(prior, next), y - size, Math.abs(prior - next), 2 * size);
      ctx.clip();
      letters(ctx, row, x, y, size, clip.color, style, lineWidth, rich.appearance);
      ctx.restore();
    }
  });
  ctx.restore();
}
