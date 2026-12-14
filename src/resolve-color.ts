import type { Grade } from "./grade";

export type ColorSliceChannel = "red" | "yellow" | "green" | "cyan" | "blue" | "magenta";

export interface ColorSliceVector {
  sat: number; // -1..1
  density: number; // -1..1 (subtractive film density)
}

export type ColorSliceState = Record<ColorSliceChannel, ColorSliceVector>;

export type FilmStockId =
  | "none"
  | "kodak-2383"
  | "cinema-35mm"
  | "imax-65mm"
  | "slog3-709"
  | "logc3-709"
  | "vlog-709"
  | "redlog-709"
  | "dwg-709"
  | "teal-orange";

export interface FilmLookSettings {
  stock: FilmStockId;
  blend: number; // 0..1
  splitTone: number; // -1..1 (cool shadows / warm highlights)
  halation: number; // 0..1
  glow: number; // 0..1
  grain: number; // 0..1
  vignette: number; // 0..1
}

export interface HslQualifierSettings {
  enabled: boolean;
  hueCenter: number; // 0..360
  hueWidth: number; // 5..180
  satLow: number; // 0..1
  satHigh: number; // 0..1
  lumLow: number; // 0..1
  lumHigh: number; // 0..1
  softness: number; // 0..1
  invert: boolean;
  showMatte: boolean;
}

export interface PowerWindowSettings {
  shape: "off" | "circle" | "linear" | "vignette";
  x: number; // 0..1
  y: number; // 0..1
  size: number; // 0.1..1.5
  softness: number; // 0..1
  invert: boolean;
}

export interface ResolveCstPreset {
  id: FilmStockId;
  name: string;
  category: "CST" | "Film Look";
  description: string;
  patch: Partial<Grade>;
}

export const DEFAULT_COLOR_SLICE: ColorSliceState = {
  red: { sat: 0, density: 0 },
  yellow: { sat: 0, density: 0 },
  green: { sat: 0, density: 0 },
  cyan: { sat: 0, density: 0 },
  blue: { sat: 0, density: 0 },
  magenta: { sat: 0, density: 0 },
};

export const DEFAULT_FILM_LOOK: FilmLookSettings = {
  stock: "none",
  blend: 0.75,
  splitTone: 0,
  halation: 0,
  glow: 0,
  grain: 0,
  vignette: 0,
};

export const DEFAULT_QUALIFIER: HslQualifierSettings = {
  enabled: false,
  hueCenter: 28,
  hueWidth: 42,
  satLow: 0.15,
  satHigh: 0.95,
  lumLow: 0.1,
  lumHigh: 0.9,
  softness: 0.25,
  invert: false,
  showMatte: false,
};

export const DEFAULT_POWER_WINDOW: PowerWindowSettings = {
  shape: "off",
  x: 0.5,
  y: 0.5,
  size: 0.55,
  softness: 0.35,
  invert: false,
};

export const COLOR_SLICE_META: { id: ColorSliceChannel; label: string; color: string }[] = [
  { id: "red", label: "Red", color: "#ef5350" },
  { id: "yellow", label: "Yellow", color: "#f6c945" },
  { id: "green", label: "Green", color: "#52c484" },
  { id: "cyan", label: "Cyan", color: "#3ec6d8" },
  { id: "blue", label: "Blue", color: "#4f8cff" },
  { id: "magenta", label: "Magenta", color: "#d966c8" },
];

export const RESOLVE_CST_PRESETS: ResolveCstPreset[] = [
  {
    id: "slog3-709",
    name: "Sony S-Log3 → Rec.709",
    category: "CST",
    description: "Expands flat S-Log3 dynamic range with filmlike roll-off",
    patch: {
      label: "CST: S-Log3 → 709",
      contrast: 1.32,
      pivot: 0.43,
      saturation: 1.24,
      shadows: -0.08,
      highlights: -0.06,
      lift: [-0.02, -0.02, -0.02],
      gain: [1.06, 1.05, 1.04],
    },
  },
  {
    id: "logc3-709",
    name: "ARRI LogC3 → Rec.709",
    category: "CST",
    description: "Classic ARRI Alexa tone mapping with natural skin roll-off",
    patch: {
      label: "CST: LogC3 → 709",
      contrast: 1.26,
      pivot: 0.44,
      saturation: 1.18,
      temperature: 0.04,
      shadows: -0.04,
      highlights: -0.05,
    },
  },
  {
    id: "vlog-709",
    name: "Panasonic V-Log → Rec.709",
    category: "CST",
    description: "Balances V-Log midtones and restores crisp shadow toe",
    patch: {
      label: "CST: V-Log → 709",
      contrast: 1.28,
      pivot: 0.45,
      saturation: 1.2,
      tint: -0.03,
      shadows: -0.06,
    },
  },
  {
    id: "redlog-709",
    name: "RED IPP2 → Rec.709",
    category: "CST",
    description: "Punchy RED cinema curve with clean highlight compression",
    patch: {
      label: "CST: RED IPP2 → 709",
      contrast: 1.34,
      pivot: 0.42,
      saturation: 1.22,
      highlights: -0.1,
    },
  },
  {
    id: "dwg-709",
    name: "DaVinci Wide Gamut → 709",
    category: "CST",
    description: "Neutral DWG Intermediate tone mapping for grading",
    patch: {
      label: "CST: DWG → 709",
      contrast: 1.22,
      pivot: 0.435,
      saturation: 1.16,
    },
  },
  {
    id: "kodak-2383",
    name: "Kodak 2383 Print Film",
    category: "Film Look",
    description: "Iconic Resolve 2383 print curve: rich blacks, warm skin, cool shadows",
    patch: {
      label: "Film: Kodak 2383",
      contrast: 1.18,
      pivot: 0.45,
      saturation: 1.12,
      lift: [-0.02, -0.005, 0.015],
      gain: [1.05, 1.01, 0.94],
      filmLook: {
        stock: "kodak-2383",
        blend: 0.85,
        splitTone: 0.32,
        halation: 0.28,
        glow: 0.12,
        grain: 0.18,
        vignette: 0.22,
      },
    },
  },
  {
    id: "cinema-35mm",
    name: "35mm Cinema Stock",
    category: "Film Look",
    description: "Organic 35mm halation, subtle gate contrast, and warm highlights",
    patch: {
      label: "Film: 35mm Cinema",
      contrast: 1.14,
      pivot: 0.46,
      saturation: 1.08,
      temperature: 0.08,
      filmLook: {
        stock: "cinema-35mm",
        blend: 0.8,
        splitTone: 0.22,
        halation: 0.35,
        glow: 0.18,
        grain: 0.26,
        vignette: 0.18,
      },
    },
  },
  {
    id: "imax-65mm",
    name: "65mm Large Format",
    category: "Film Look",
    description: "Ultra-clean large-format density with deep shadows and fine grain",
    patch: {
      label: "Film: 65mm IMAX",
      contrast: 1.16,
      pivot: 0.44,
      saturation: 1.14,
      colorBoost: 0.15,
      filmLook: {
        stock: "imax-65mm",
        blend: 0.78,
        splitTone: 0.14,
        halation: 0.12,
        glow: 0.08,
        grain: 0.08,
        vignette: 0.14,
      },
    },
  },
  {
    id: "teal-orange",
    name: "Blockbuster Teal & Orange",
    category: "Film Look",
    description: "High-separation split tone keeping skin tones warm against cyan shadows",
    patch: {
      label: "Look: Teal & Orange",
      contrast: 1.2,
      pivot: 0.46,
      saturation: 1.15,
      lift: [-0.035, 0.005, 0.03],
      gain: [1.08, 1.01, 0.9],
      filmLook: {
        stock: "teal-orange",
        blend: 0.85,
        splitTone: 0.55,
        halation: 0.16,
        glow: 0.1,
        grain: 0.12,
        vignette: 0.25,
      },
    },
  },
];

/**
 * Creates a professional 4-node DaVinci Resolve serial node tree:
 * 1. CST & Balance -> 2. Contrast & Pivot -> 3. ColorSlice 6-Vector -> 4. Film Look Creator
 */
export function createResolveNodeTree(fresh: (id?: string) => Grade, stock: FilmStockId = "kodak-2383"): Grade[] {
  const lookPreset = RESOLVE_CST_PRESETS.find((p) => p.id === stock) ?? RESOLVE_CST_PRESETS[5];
  return [
    {
      ...fresh(),
      label: "01 Balance / CST",
      exposure: 0,
      temperature: 0,
      tint: 0,
    },
    {
      ...fresh(),
      label: "02 Contrast & Pivot",
      contrast: 1.12,
      pivot: 0.44,
      shadows: -0.04,
      highlights: -0.04,
    },
    {
      ...fresh(),
      label: "03 ColorSlice",
      colorBoost: 0.12,
      colorSlice: {
        ...DEFAULT_COLOR_SLICE,
        red: { sat: 0.08, density: 0.12 },
        blue: { sat: 0.05, density: 0.16 },
      },
    },
    {
      ...fresh(),
      ...lookPreset.patch,
      label: `04 ${lookPreset.name}`,
    },
  ];
}

/**
 * Computes per-channel Resolve tone & film-density adjustment for gradeTables(grade).
 */
export function resolveChannelTransfer(
  value: number,
  channelIndex: number,
  grade: Grade,
): number {
  const pivot = grade.pivot ?? 0.435;
  const offset = grade.offset ?? 0;
  const shadows = grade.shadows ?? 0;
  const highlights = grade.highlights ?? 0;
  const colorBoost = grade.colorBoost ?? 0;
  const contrast = grade.contrast ?? 1;

  // Pivot-centered Resolve S-contrast
  let v = (value - pivot) * contrast + pivot + offset;

  // Shadow & Highlight zonal recovery (smooth Hermite weights)
  const shadowWeight = Math.pow(Math.max(0, 1 - v * 1.6), 2);
  const highlightWeight = Math.pow(Math.max(0, (v - 0.35) / 0.65), 2);
  v += shadows * 0.28 * shadowWeight + highlights * 0.28 * highlightWeight;

  // ColorSlice subtractive density per RGB channel
  if (grade.colorSlice) {
    const cs = grade.colorSlice;
    const channelDensity =
      channelIndex === 0
        ? cs.red.density * 0.6 + cs.yellow.density * 0.25 + cs.magenta.density * 0.25
        : channelIndex === 1
          ? cs.green.density * 0.6 + cs.yellow.density * 0.25 + cs.cyan.density * 0.25
          : cs.blue.density * 0.6 + cs.cyan.density * 0.25 + cs.magenta.density * 0.25;
    // Subtractive density darkens rich hues slightly like photochemical film
    v *= 1 - channelDensity * 0.14 * Math.min(1, v * 1.4);
  }

  // Film Look Creator split tone & halation glow lift
  const fl = grade.filmLook;
  if (fl && fl.stock !== "none" && fl.blend > 0) {
    const b = fl.blend;
    if (fl.splitTone !== 0) {
      const st = fl.splitTone * b * 0.08;
      // Warm highlights (+R, -B), Cool shadows (-R, +B)
      if (channelIndex === 0) v += st * (highlightWeight - shadowWeight * 0.7);
      if (channelIndex === 2) v -= st * (highlightWeight - shadowWeight * 0.7);
    }
    if (fl.halation > 0 && channelIndex === 0) {
      v += fl.halation * b * 0.09 * Math.pow(Math.max(0, v - 0.62) / 0.38, 2);
    }
    if (fl.glow > 0) {
      v += fl.glow * b * 0.06 * highlightWeight;
    }
  }

  // Color boost subtle midtone vibrancy lift
  if (colorBoost !== 0) {
    const midWeight = 1 - Math.abs(v - 0.5) * 2;
    v += colorBoost * 0.04 * Math.max(0, midWeight);
  }

  return Math.min(1, Math.max(0, v));
}
