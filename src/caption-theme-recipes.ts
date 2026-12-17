import type { Clip, Project } from "./model";
import type { TextVisual } from "./preset-text";
import { defaultRichTitle, validRichTitle, type RichTitle } from "./rich-title";
import { captionClips } from "./subtitles";
import type { TitleAnimation } from "./title-motion";

type CaptionSpan = RichTitle["spans"][number];
type PaletteColor = Omit<CaptionSpan, "from" | "to">;
type BaseCaptionStyle = {
  color?: string;
  font?: "sans" | "serif" | "mono";
  fontSize?: number;
  align?: "left" | "center" | "right";
  textBox?: boolean;
  boxColor?: string;
  textOutline?: boolean;
};
export type CaptionThemeStyle = BaseCaptionStyle & {
  palette?: readonly PaletteColor[];
  activeWord?: { accent: string; scale?: number };
};
export type CaptionThemeRecipe = {
  id: string;
  name: string;
  description: string;
  style: CaptionThemeStyle;
};
export type CompiledCaptionStyle = {
  text: string;
  color: string;
  fontSize?: number;
  textBox?: boolean;
  textVisual: Pick<TextVisual, "align" | "font" | "boxColor"> & { rich: RichTitle };
};

const ink = (color: string): PaletteColor => ({ style: "Fill", color, accent: color });
const gradient = (color: string, accent: string): PaletteColor => ({ style: "Gradient", color, accent });
const stroke = (color: string, accent: string): PaletteColor => ({ style: "Stroke", color, accent });
const glow = (color: string, accent: string): PaletteColor => ({ style: "Glow", color, accent });
const shadow = (color: string, accent: string): PaletteColor => ({ style: "Shadow", color, accent });

/** Distinct static looks. All output is normal, editable Cutlane title styling. */
export const captionThemeRecipes: readonly CaptionThemeRecipe[] = [
  {
    id: "midnight-signal", name: "Midnight Signal", description: "Ice blue and mint accents on a navy panel.",
    style: { color: "#F2FCFF", font: "sans", fontSize: 5.2, textBox: true, boxColor: "#101B30", textOutline: false,
      palette: [gradient("#FCFFFF", "#9DD9FF"), stroke("#8BF0E1", "#193C55"), ink("#D9E6FF")] },
  },
  {
    id: "paper-headline", name: "Paper Headline", description: "Editorial serif in charcoal, vermilion and ink blue.",
    style: { color: "#1F2328", font: "serif", fontSize: 4.85, textBox: true, boxColor: "#FCF2D9", textOutline: false,
      palette: [ink("#1F2328"), ink("#A43531"), ink("#2A4D6E"), ink("#523E35")] },
  },
  {
    id: "after-hours", name: "After Hours", description: "Lilac gradients, rose glow and warm lettering on plum.",
    style: { color: "#FFF3F9", font: "sans", fontSize: 5.2, textBox: true, boxColor: "#2A1932", textOutline: false,
      palette: [gradient("#FFF7FF", "#DBB9FF"), glow("#FFD5E7", "#AA467D"), ink("#EFE2FF")] },
  },
  {
    id: "field-notes", name: "Field Notes", description: "Monospaced cream, olive and cinnamon with a notebook backing.",
    style: { color: "#253126", font: "mono", fontSize: 4.55, textBox: true, boxColor: "#F5E9CA", textOutline: false,
      palette: [ink("#253126"), ink("#5A481E"), ink("#8C3C29"), ink("#30464A")] },
  },
  {
    id: "cinema-gold", name: "Cinema Gold", description: "Film-credit serif with metallic gold and red contrast accents.",
    style: { color: "#FFF3D8", font: "serif", fontSize: 4.95, textBox: true, boxColor: "#181514", textOutline: false,
      palette: [gradient("#FFF8E5", "#E7BC6C"), shadow("#F8E7C4", "#3F261A"), stroke("#FFC1AE", "#592C25")] },
  },
  {
    id: "active-word-pop", name: "Active-Word Pop", description: "Cream words with a golden pulse on each spoken word.",
    style: { color: "#FFF4E2", font: "sans", fontSize: 5.4, textBox: true, boxColor: "#152333", textOutline: false,
      activeWord: { accent: "#FFD064", scale: 118 } },
  },
  {
    id: "print-contrast", name: "Print Contrast", description: "High-contrast print blue, cherry and soft yellow.",
    style: { color: "#202755", font: "sans", fontSize: 5.15, textBox: true, boxColor: "#FFF9D9", textOutline: false,
      palette: [ink("#202755"), ink("#9F2A47"), ink("#0C575C")] },
  },
];

const colorPattern = /^#[\da-f]{6}$/i;
const wordSegments = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "word" }) : undefined;
function tokenRanges(text: string) {
  const tokens = wordSegments && [...wordSegments.segment(text)].filter((item) => item.isWordLike);
  if (tokens?.length) return tokens.map(({ index, segment }) => ({ from: index, to: index + segment.length }));
  return Array.from(text.matchAll(/\S+/gu), (item) => ({ from: item.index, to: item.index + item[0].length }));
}

function richPalette(clip: Clip, palette: readonly PaletteColor[]): RichTitle {
  // Native styled ranges are UTF-16 offsets in the untouched caption. Use the
  // locale-aware word segmenter; do not split Thai, Hindi or decomposed glyphs.
  const text = clip.text ?? "";
  const spans = palette.length ? tokenRanges(text).filter(({ to }) => to <= 6000).slice(0, 128)
    .map((range, i) => ({ ...range, ...palette[i % palette.length] })) : [];
  const rich = { ...(clip.textVisual?.rich ?? defaultRichTitle), spans };
  if (!validRichTitle(rich)) throw new Error("The caption theme contains unsupported character styles.");
  return rich;
}

function applyStyle<T extends Clip>(
  clip: T, style: BaseCaptionStyle, rich: RichTitle | null | undefined, animation?: TitleAnimation,
): T {
  for (const color of [style.color, style.boxColor]) {
    if (color !== undefined && (typeof color !== "string" || !colorPattern.test(color))) throw new Error("Use six-digit caption colors.");
  }
  if (style.fontSize !== undefined && (!Number.isFinite(style.fontSize) || style.fontSize < 1 || style.fontSize > 30)) {
    throw new Error("Caption font size must be between 1 and 30 percent of canvas height.");
  }
  if (style.align && !["left", "center", "right"].includes(style.align)) throw new Error("Unknown caption alignment.");
  if (style.font && !["sans", "serif", "mono"].includes(style.font)) throw new Error("Unknown caption font family.");
  const visual = clip.textVisual;
  const patchVisual = (style.font !== undefined && style.font !== visual?.font)
    || (style.align !== undefined && style.align !== visual?.align)
    || (style.boxColor !== undefined && style.boxColor !== visual?.boxColor)
    || (rich === null ? visual?.rich !== undefined : rich !== undefined && !sameRich(rich, visual?.rich))
    || (animation !== undefined && !sameActiveWord(animation, visual?.animation));
  const topUnchanged = (style.color ?? clip.color) === clip.color
    && (style.fontSize ?? clip.fontSize) === clip.fontSize
    && (style.textBox ?? clip.textBox) === clip.textBox
    && (style.textOutline ?? clip.textOutline) === clip.textOutline;
  if (!patchVisual && topUnchanged) return clip;
  return {
    ...clip,
    ...(style.color === undefined ? {} : { color: style.color }),
    ...(style.fontSize === undefined ? {} : { fontSize: style.fontSize }),
    ...(style.textBox === undefined ? {} : { textBox: style.textBox }),
    ...(style.textOutline === undefined ? {} : { textOutline: style.textOutline }),
    ...(patchVisual ? {
      textVisual: {
        ...visual,
        ...(style.font === undefined ? {} : { font: style.font }),
        ...(style.align === undefined ? {} : { align: style.align }),
        ...(style.boxColor === undefined ? {} : { boxColor: style.boxColor }),
        ...(rich === undefined ? {} : { rich: rich ?? undefined }),
        ...(animation === undefined ? {} : { animation }),
      },
    } : {}),
  };
}

function sameRich(a: RichTitle, b?: RichTitle) {
  return a.direction === b?.direction && a.path === b.path && a.spans.length === b.spans.length
    && a.spans.every(({ from, to, style, color, accent }, i) => {
      const span = b.spans[i];
      return from === span.from && to === span.to && style === span.style && color === span.color && accent === span.accent;
    });
}

function sameActiveWord(a: TitleAnimation, b?: TitleAnimation) {
  if (!b || a.id !== b.id) return false;
  // Existing user animation timing/options are an edit, not a matching built-in.
  return Object.keys(b).length === 2
    && b.parameters?.accent === a.parameters?.accent && b.parameters?.scale === a.parameters?.scale;
}

/** Change only presentation properties. An explicit palette replaces character styling,
 * not the text, word timing, authoring range, reading direction or text path. */
export function applyCaptionTheme(clip: Clip, style: CaptionThemeStyle): Clip {
  if (!clip.text?.trim()) return clip;
  if (style.activeWord) {
    const { accent, scale = 120 } = style.activeWord;
    if (!colorPattern.test(accent) || !Number.isFinite(scale) || scale < 100 || scale > 175) {
      throw new Error("Active-word color or scale is outside its supported range.");
    }
    // A rich overlay takes precedence over the common title animation renderer.
    // Clear it for this one explicitly animated recipe; its original state is undoable.
    return applyStyle(clip, style, null, { id: "ta048", parameters: { accent, scale } });
  }
  return applyStyle(clip, style, style.palette ? richPalette(clip, style.palette) : undefined);
}

/** A custom theme may decorate a caption, but may not alter even one character. */
export function applyCompiledCaptionTheme(clip: Clip, compiled: CompiledCaptionStyle): Clip {
  if (typeof clip.text !== "string" || compiled.text !== clip.text) {
    throw new Error("The theme must keep the complete caption text and whitespace unchanged.");
  }
  if (!clip.text.trim()) return clip;
  const { rich, align, font, boxColor } = compiled.textVisual;
  if (!validRichTitle(rich)) throw new Error("The custom caption theme contains unsupported character styles.");
  const boundaries = typeof Intl.Segmenter === "function"
    ? new Set([clip.text.length, ...Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(clip.text), ({ index }) => index)])
    : new Set(Array.from(clip.text).reduce((positions, glyph) => [...positions, positions.at(-1)! + glyph.length], [0]));
  if (rich.spans.some(({ from, to }) => !boundaries.has(from) || !boundaries.has(to))) {
    throw new Error("Character colors must cover complete caption characters.");
  }
  const previous = clip.textVisual?.rich ?? defaultRichTitle;
  // Preserve a pre-existing author-defined script direction and baseline path.
  const nextRich = { ...previous, spans: rich.spans };
  return applyStyle(clip, { color: compiled.color, fontSize: compiled.fontSize, textBox: compiled.textBox, align,
    // The restricted compiler emits only these three built-in font families.
    font: font === "sans" || font === "serif" || font === "mono" ? font : undefined, boxColor }, nextRich);
}

export function applyCaptionThemeToProject(
  project: Project, style: CaptionThemeStyle | ((clip: Clip) => Clip), selection?: ReadonlySet<string>,
): Project {
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const targets = new Set(captionClips(project).filter(({ id, trackId }) => !locked.has(trackId)
    && (!selection || selection.has(id))).map(({ id }) => id));
  if (!targets.size) return project;
  const apply = typeof style === "function" ? style : (clip: Clip) => applyCaptionTheme(clip, style);
  const clips = project.clips.map((clip) => {
    if (!targets.has(clip.id)) return clip;
    const next = apply(clip);
    const unchanged = ["id", "trackId", "assetId", "label", "start", "source", "length", "rate",
      "text", "caption", "captionSpeaker", "wordTiming"] as const;
    if (unchanged.some((field) => next[field] !== clip[field])) {
      throw new Error("A caption theme may change only presentation, not captions or timing.");
    }
    return next;
  });
  return clips.some((clip, i) => clip !== project.clips[i]) ? { ...project, clips } : project;
}
