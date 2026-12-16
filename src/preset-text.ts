import type { TitleImageFill } from "./title-photo-fill";
import type { CSSProperties } from "react";
import type { Key } from "./model";
import { validTitleAnimation, type TitleAnimation } from "./title-motion";
import { validRichTitle, type RichTitle } from "./rich-title";
import { customFont, faceName, installedFont, type FontChoice } from "./project-fonts";
import type { LottieGraphic } from "./lottie-graphic";

export const textStyles = [
  "stroke", "shadow", "sticker", "neon", "extrude", "rgb", "raised", "inset", "glow", "underline",
] as const;
export const textReveals = ["characters", "words", "lines", "erase", "decode", "stagger"] as const;

const titleMasks = ["diagonal", "left", "right", "up", "down", "iris", "erase", "curtain", "shutter", "scan"] as const;

export type TextVisual = {
  animation?: TitleAnimation;
  svg?: string;
  lottie?: LottieGraphic;
  svgDraw?: number;
  rich?: RichTitle;
  titleImage?: TitleImageFill;
  autoFit?: { width: number; height: number };
  style?: (typeof textStyles)[number];
  layout?: "headline";
  align?: "left" | "center" | "right";
  font?: FontChoice;
  plate?: string;
  boxColor?: string;
  reveal?: (typeof textReveals)[number];
  revealTime?: number;
  blurIn?: boolean;
  mask?: (typeof titleMasks)[number];
  axis?: "width" | "height";
  scrollPeriod?: number;
  count?: "timestamp" | "countdown" | "counter";
};

export function titleFont(font: TextVisual["font"]) {
  const fallback = "'Nirmala UI', 'Leelawadee UI', 'Yu Gothic UI', 'Microsoft YaHei UI', 'Malgun Gothic', 'Segoe UI Emoji', 'Noto Color Emoji'";
  const id = customFont(font);
  if (id) return `'${faceName(id)}', ${fallback}, sans-serif`;
  const name = installedFont(font);
  if (name) return `${JSON.stringify(name)}, ${fallback}, sans-serif`;
  return font === "mono" ? `'Cascadia Mono', Consolas, ${fallback}, monospace` : font === "serif"
    ? `Georgia, 'Times New Roman', ${fallback}, serif` : `'Segoe UI', Arial, ${fallback}, sans-serif`;
}

export function textParts(content: string, reveal: TextVisual["reveal"]) {
  if (reveal === "lines") return content.match(/[^\n]+(?:\n|$)|\n/g) ?? [];
  if (reveal === "words") return content.match(/\S+\s*|\s+/g) ?? [];
  return Array.from(content);
}

export function revealText(content: string, settings: TextVisual, time: number) {
  if (settings.count === "timestamp") {
    const elapsed = Math.max(0, Math.floor(time));
    return [Math.floor(elapsed / 3600), Math.floor(elapsed / 60) % 60, elapsed % 60]
      .map((value) => String(value).padStart(2, "0")).join(":");
  }
  if (settings.count && /^\d{1,6}$/.test(content.trim())) {
    const target = Number(content.trim());
    const value = settings.count === "countdown"
      ? Math.max(0, target - Math.floor(Math.max(0, time)))
      : Math.floor(target * Math.min(1, Math.max(0, time / 1.2)));
    return String(value).padStart(settings.count === "counter" ? content.trim().length : 1, "0");
  }
  if (!settings.reveal || settings.reveal === "stagger") return content;
  if (settings.reveal === "decode") {
    const glyphs = Array.from(content);
    const step = Math.min(24, Math.max(0, Math.floor(24 * time / (settings.revealTime ?? 1))));
    const locked = Math.floor(glyphs.length * step / 24);
    const symbols = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    return glyphs.map((glyph, index) => index < locked || /^\s$/.test(glyph)
      ? glyph : symbols[(index * 17 + step * 11) % symbols.length]).join("");
  }
  const units = textParts(content, settings.reveal);
  const group = Math.ceil(units.length / 80);
  if (!group) return content;
  const steps = Math.ceil(units.length / group);
  const progress = Math.min(1, Math.max(0, time / (settings.revealTime ?? 1)));
  const step = Math.floor(progress * steps);
  const end = settings.reveal === "erase" ? units.length - step * group : step * group;
  return units.slice(0, Math.max(0, end)).join("");
}

export function validTextVisual(value: unknown): value is TextVisual {
  if (!value || typeof value !== "object") return false;
  const variant = value as TextVisual;
  const color = (input?: string) => input === undefined || /^#[0-9a-f]{6}$/i.test(input);
  return (variant.style === undefined || textStyles.includes(variant.style))
    // Project-local image bindings are not portable through the legacy clip preset format.
    && variant.titleImage === undefined
    && (variant.rich === undefined || validRichTitle(variant.rich))
    && (variant.svg === undefined || typeof variant.svg === "string" && variant.svg.length <= 450_000)
    && (variant.svgDraw === undefined || Number.isFinite(variant.svgDraw) && variant.svgDraw >= 0 && variant.svgDraw <= 8)
    && (variant.animation === undefined || validTitleAnimation(variant.animation))
    && (variant.autoFit === undefined || (!!variant.autoFit && Number.isFinite(variant.autoFit.width) &&
      variant.autoFit.width >= 15 && variant.autoFit.width <= 100 && Number.isFinite(variant.autoFit.height) &&
      variant.autoFit.height >= 5 && variant.autoFit.height <= 100))
    && (variant.layout === undefined || variant.layout === "headline")
    && (variant.align === undefined || ["left", "center", "right"].includes(variant.align))
    && (variant.font === undefined || ["mono", "sans", "serif"].includes(variant.font))
    && color(variant.plate) && color(variant.boxColor)
    && (variant.mask === undefined || titleMasks.includes(variant.mask))
    && (variant.axis === undefined || variant.axis === "width" || variant.axis === "height")
    && (variant.reveal === undefined || textReveals.includes(variant.reveal))
    && (variant.blurIn === undefined || typeof variant.blurIn === "boolean")
    && (variant.count === undefined || ["timestamp", "countdown", "counter"].includes(variant.count))
    && (variant.scrollPeriod === undefined || (Number.isFinite(variant.scrollPeriod) && variant.scrollPeriod >= 1 && variant.scrollPeriod <= 30))
    && (variant.revealTime === undefined || (Number.isFinite(variant.revealTime) && variant.revealTime >= .1 && variant.revealTime <= 8));
}

export function staggerAlpha(line: number, count: number, time: number, seconds: number) {
  const delay = seconds * .65 * line / Math.max(1, count - 1);
  return Math.min(1, Math.max(0, (time - delay) / (seconds * .35)));
}

export function titleFocus(visual: TextVisual | undefined, time: number) {
  if (!visual?.blurIn) return undefined;
  const phase = Math.min(1, Math.floor(6 * Math.max(0, time) / (visual.revealTime ?? 1)) / 6);
  return phase < 1 ? `blur(${.8 * (1 - phase) ** 2}cqh)` : undefined;
}

const limits = { x: [-150, 150], y: [-150, 150], scale: [5, 400], rotation: [-720, 720], opacity: [0, 100] } as const;
export function validTextKeys(keys: unknown, duration: number): keys is Key[] {
  return Array.isArray(keys) && keys.length <= 24 && keys.every((key, i) =>
    !!key && Number.isFinite(key.at)
    && key.at >= 0 && key.at <= duration && (i === 0 || keys[i - 1].at < key.at)
    && Object.entries(limits).every(([name, [min, max]]) =>
      key[name] === undefined || (Number.isFinite(key[name]) && min <= key[name] && key[name] <= max),
    ),
  );
}

export function titleMaskStyle(visual: TextVisual | undefined, time: number, length: number): CSSProperties | undefined {
  if (!visual?.mask) return undefined;
  const ease = (value: number) => Math.min(1, Math.max(0, value));
  const duration = visual.revealTime ?? 1;
  const p = visual.mask === "erase" ? ease((length - time) / duration) : ease(time / duration);
  if (p >= 1) return undefined;
  const edge = (1 - p) * 100;
  switch (visual.mask) {
    case "left": case "erase": return { clipPath: `inset(0 ${edge}% 0 0)` };
    case "right": return { clipPath: `inset(0 0 0 ${edge}%)` };
    case "up": return { clipPath: `inset(${edge}% 0 0 0)` };
    case "down": return { clipPath: `inset(0 0 ${edge}% 0)` };
    case "iris": return { clipPath: `ellipse(${p * 70.711}% ${p * 70.711}% at center)` };
    case "curtain": return { clipPath: `inset(0 ${edge / 2}%)` };
    case "shutter": return { maskImage: `repeating-linear-gradient(180deg, #000 0 ${p * 100 / 8}%, transparent ${p * 100 / 8}% 12.5%)` };
    case "scan": return { maskImage: `linear-gradient(180deg, #000 ${Math.max(0, p * 105 - 5)}%, transparent ${p * 105}%)` };
    case "diagonal": return { clipPath: p < 0.5
      ? `polygon(0 0,${p * 200}% 0,0 ${p * 200}%)`
      : `polygon(0 0,100% 0,100% ${p * 200 - 100}%, ${p * 200 - 100}% 100%,0 100%)` };
    default: return undefined;
  }
}

export function titleAxes(visual: TextVisual | undefined, time: number) {
  const p = Math.min(1, Math.max(0, time / (visual?.revealTime ?? 1)));
  const scale = Math.max(.01, p * p * (3 - 2 * p));
  return [visual?.axis === "width" ? scale : 1, visual?.axis === "height" ? scale : 1];
}

export function titleStyle(style: TextVisual["style"], color: string): CSSProperties {
  switch (style) {
    case "underline": return { textDecoration: "underline", textUnderlineOffset: ".18em" };
    case "stroke": return { color: "transparent", WebkitTextStroke: `0.045em ${color}` };
    case "sticker": return { WebkitTextStroke: "0.051em #fff", paintOrder: "stroke fill", textShadow: ".06em .08em #231c24" };
    case "shadow": return { textShadow: ".04em .07em .035em #000d" };
    case "neon": return { textShadow: `0 0 .08em ${color},0 0 .28em ${color}` };
    case "glow": return { WebkitTextStroke: `0.025em ${color}`, textShadow: `0 0 .24em ${color}` };
    case "extrude": return { textShadow: Array.from({ length: 8 }, (_, i) => `${(i + 1) / 48}em ${(i + 1) / 48}em #352831`).join(",") };
    case "rgb": return { textShadow: "-.045em .015em #ff3355,.045em -.015em #16ecec" };
    case "raised": return { textShadow: "-.023em -.023em #fff,.027em .031em #20252c" };
    case "inset": return { textShadow: "-.023em -.023em #20252c,.027em .031em #fff" };
    default: return {};
  }
}
