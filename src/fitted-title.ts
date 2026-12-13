import { clamp, opacityAt, poseAt, type Clip } from "./model";
import { titleFont } from "./preset-text";
import type { CanvasContext } from "./title-canvas";
import { typingUnits } from "./title-motion";

export function wrapTitleLines(text: string, maxWidth: number, measure: (line: string) => number) {
  const rows: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= maxWidth) { line = next; continue; }
      if (line) rows.push(line);
      line = "";
      if (measure(word) <= maxWidth) { line = word; continue; }
      for (const glyph of typingUnits(word, "characters")) {
        if (line && measure(line + glyph) > maxWidth) {
          rows.push(line);
          line = "";
        }
        line += glyph;
      }
    }
    rows.push(line);
  }
  return rows;
}

type Layout = { size: number; lines: string[] };
const layouts = new Map<string, Layout>();

function fittedLayout(ctx: CanvasContext, text: string, family: string, maximum: number, width: number, height: number) {
  const key = JSON.stringify([text, family, maximum, width, height]);
  const prior = layouts.get(key);
  if (prior) return prior;
  function layout(size: number) {
    ctx.font = `650 ${size}px ${family}`;
    return { size, lines: wrapTitleLines(text, width, (line) => ctx.measureText(line).width) };
  }
  let best = layout(maximum);
  if (best.lines.length * best.size * 1.2 > height) {
    let lo = .25, hi = maximum;
    best = layout(lo);
    for (let attempt = 0; attempt < 12; attempt++) {
      const mid = (lo + hi) / 2;
      const candidate = layout(mid);
      if (candidate.lines.length * mid * 1.2 <= height) { best = candidate; lo = mid; }
      else hi = mid;
    }
  }
  if (layouts.size >= 48) layouts.delete(layouts.keys().next().value!);
  layouts.set(key, best);
  return best;
}

export function paintFittedTitle(ctx: CanvasContext, clip: Clip, time: number) {
  const visual = clip.textVisual;
  if (!visual?.autoFit || visual.animation || !(clip.text ?? clip.label).trim()) return;
  const { width, height } = ctx.canvas;
  const pose = poseAt(clip, time);
  const wide = width * clamp(visual.autoFit.width, 15, 100) / 100;
  const tall = height * clamp(visual.autoFit.height, 5, 100) / 100;
  const maxFont = Math.max(1, height * clip.fontSize * pose.scale / 10000);
  const text = (clip.text ?? clip.label).slice(0, 6000);
  const family = titleFont(visual.font);
  ctx.save();
  const { size, lines } = fittedLayout(ctx, text, family, maxFont, wide * .94, tall * .94);
  ctx.font = `650 ${size}px ${family}`;
  ctx.globalAlpha = opacityAt(clip, time);
  if (visual.plate) {
    ctx.fillStyle = visual.plate;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
  ctx.rotate(pose.rotation * Math.PI / 180);
  ctx.beginPath();
  ctx.rect(-wide / 2, -tall / 2, wide, tall);
  ctx.clip();
  const align = visual.align ?? "center";
  const x = align === "left" ? -wide * .47 : align === "right" ? wide * .47 : 0;
  const lineHeight = size * 1.2;
  if (clip.textBox) {
    const blockWidth = Math.min(wide, Math.max(...lines.map((line) => ctx.measureText(line).width)) + size * (clip.caption ? .72 : .36));
    const blockHeight = lineHeight * lines.length + (clip.caption ? size * .22 : 0);
    const left = align === "left" ? -wide / 2 : align === "right" ? wide / 2 - blockWidth : -blockWidth / 2;
    ctx.fillStyle = visual.boxColor ?? "#171720d9";
    if (clip.caption && typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(left, -blockHeight / 2, blockWidth, blockHeight, size * .2);
      ctx.fill();
    } else {
      ctx.fillRect(left, -blockHeight / 2, blockWidth, blockHeight);
    }
  }
  ctx.fillStyle = clip.color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, size * .064);
  ctx.strokeStyle = "#111113";
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * lineHeight;
    if (clip.textOutline) ctx.strokeText(line, x, y, wide * .94);
    ctx.fillText(line, x, y, wide * .94);
  });
  ctx.restore();
}
