export type CursorTheme =
  | "system"
  | "cutlane"
  | "high-contrast"
  | "neon"
  | "aurora"
  | "crimson"
  | "emerald"
  | "amber"
  | "cyber-violet"
  | "frost"
  | "minimal-dot"
  | "crosshair-pro"
  | "studio-arrow"
  | "sunset"
  | "monochrome";

export type CursorSize = "normal" | "large";

export interface CursorSettings {
  theme: CursorTheme;
  size: CursorSize;
}

const STORAGE_KEY = "cutlane-cursor-settings-v1";

export const CURSOR_THEMES: { id: CursorTheme; label: string; description: string }[] = [
  { id: "system", label: "System", description: "Default Windows pointer" },
  { id: "cutlane", label: "Cutlane", description: "Clean studio pointer with blue accent" },
  { id: "high-contrast", label: "High contrast", description: "Bold black & white outline for high visibility" },
  { id: "neon", label: "Neon", description: "Electric cyan glow pointer" },
  { id: "aurora", label: "Aurora", description: "Teal & mint northern lights pointer" },
  { id: "crimson", label: "Crimson", description: "Sharp studio red pointer" },
  { id: "emerald", label: "Emerald", description: "Vivid green editing pointer" },
  { id: "amber", label: "Amber Gold", description: "Warm gold & charcoal pointer" },
  { id: "cyber-violet", label: "Cyber Violet", description: "Ultraviolet purple accent pointer" },
  { id: "frost", label: "Frost", description: "Crisp ice-white glass pointer" },
  { id: "minimal-dot", label: "Minimal Dot", description: "Compact precision dot pointer" },
  { id: "crosshair-pro", label: "Crosshair Pro", description: "Always-ready precision reticle" },
  { id: "studio-arrow", label: "Studio Arrow", description: "Sleek angled dark-slate pointer" },
  { id: "sunset", label: "Sunset", description: "Coral-orange warm accent pointer" },
  { id: "monochrome", label: "Monochrome", description: "Pure silver & obsidian minimalist pointer" },
];

const VALID_THEMES = new Set<string>(CURSOR_THEMES.map((t) => t.id));

export function loadCursorSettings(): CursorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { theme: "system", size: "normal" };
    const parsed = JSON.parse(raw) as Partial<CursorSettings>;
    const theme: CursorTheme =
      typeof parsed.theme === "string" && VALID_THEMES.has(parsed.theme)
        ? (parsed.theme as CursorTheme)
        : "system";
    const size: CursorSize = parsed.size === "large" ? "large" : "normal";
    return { theme, size };
  } catch {
    return { theme: "system", size: "normal" };
  }
}

export function saveCursorSettings(settings: CursorSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

interface Palette {
  fill: string;
  stroke: string;
  accent: string;
  strokeWidth: number;
  variant?: "arrow" | "dot" | "crosshair";
}

function getPalette(theme: Exclude<CursorTheme, "system">): Palette {
  switch (theme) {
    case "high-contrast":
      return { fill: "#ffffff", stroke: "#000000", accent: "#000000", strokeWidth: 2.2 };
    case "neon":
      return { fill: "#0a1019", stroke: "#22d3ee", accent: "#38bdf8", strokeWidth: 1.8 };
    case "aurora":
      return { fill: "#071a18", stroke: "#34d399", accent: "#2dd4bf", strokeWidth: 1.7 };
    case "crimson":
      return { fill: "#1a090d", stroke: "#f43f5e", accent: "#fb7185", strokeWidth: 1.7 };
    case "emerald":
      return { fill: "#081910", stroke: "#22c55e", accent: "#4ade80", strokeWidth: 1.7 };
    case "amber":
      return { fill: "#1c1507", stroke: "#f59e0b", accent: "#fbbf24", strokeWidth: 1.7 };
    case "cyber-violet":
      return { fill: "#140c24", stroke: "#a855f7", accent: "#c084fc", strokeWidth: 1.8 };
    case "frost":
      return { fill: "#f8fafc", stroke: "#38bdf8", accent: "#0ea5e9", strokeWidth: 1.5 };
    case "minimal-dot":
      return { fill: "#4f8cff", stroke: "#ffffff", accent: "#4f8cff", strokeWidth: 1.6, variant: "dot" };
    case "crosshair-pro":
      return { fill: "#22d3ee", stroke: "#0b0f17", accent: "#22d3ee", strokeWidth: 1.6, variant: "crosshair" };
    case "studio-arrow":
      return { fill: "#1e293b", stroke: "#e2e8f0", accent: "#60a5fa", strokeWidth: 1.5 };
    case "sunset":
      return { fill: "#1f0e08", stroke: "#fb923c", accent: "#f472b6", strokeWidth: 1.7 };
    case "monochrome":
      return { fill: "#111318", stroke: "#e5e7eb", accent: "#9ca3af", strokeWidth: 1.6 };
    case "cutlane":
    default:
      return { fill: "#0e1218", stroke: "#eef2f6", accent: "#4f8cff", strokeWidth: 1.6 };
  }
}

function svgToCursor(svg: string, hotX: number, hotY: number, fallback: string): string {
  const encoded = encodeURIComponent(svg.replace(/\s+/g, " ").trim());
  return `url("data:image/svg+xml,${encoded}") ${hotX} ${hotY}, ${fallback}`;
}

function makeArrow(size: number, p: Palette): string {
  if (p.variant === "dot") {
    const c = Math.round(size / 2);
    const r = Math.max(4, Math.round(size * 0.2));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${c}" cy="${c}" r="${r + 2}" fill="none" stroke="${p.stroke}" stroke-width="1.5" opacity="0.9"/>
      <circle cx="${c}" cy="${c}" r="${r}" fill="${p.fill}"/>
    </svg>`;
    return svgToCursor(svg, c, c, "default");
  }
  if (p.variant === "crosshair") {
    const c = Math.round(size / 2);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
      <path d="M16 3v8M16 21v8M3 16h8M21 16h8" stroke="${p.stroke}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M16 3v8M16 21v8M3 16h8M21 16h8" stroke="${p.fill}" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="16" cy="16" r="2.2" fill="${p.accent}"/>
    </svg>`;
    return svgToCursor(svg, c, c, "crosshair");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="M5 3 L5 24 L10.5 18.8 L14.8 27.5 L18.2 25.8 L14 17.3 L21.5 17.3 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
    <circle cx="8.2" cy="8.2" r="1.7" fill="${p.accent}"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size * (5 / 32)), Math.round(size * (3 / 32)), "default");
}

function makePointer(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="M12 4 C10.8 4 10 4.9 10 6 L10 15.5 L7.7 13.4 C6.8 12.6 5.4 12.7 4.7 13.6 C4 14.5 4.2 15.8 5 16.6 L11.6 24.4 C12.8 25.8 14.5 26.6 16.4 26.6 L20 26.6 C23.2 26.6 25.6 24.2 25.6 21 L25.6 14.2 C25.6 13 24.7 12.2 23.6 12.2 C22.9 12.2 22.3 12.5 22 13 C21.8 11.9 20.9 11.2 19.8 11.2 C19.1 11.2 18.5 11.5 18.2 12 C18 10.9 17.1 10.2 16 10.2 C15.2 10.2 14.5 10.6 14 11.2 L14 6 C14 4.9 13.2 4 12 4 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
    <circle cx="12" cy="6.6" r="1.4" fill="${p.accent}"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size * (12 / 32)), Math.round(size * (4 / 32)), "pointer");
}

function makeText(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="M11 6 H21 M16 6 V26 M11 26 H21" fill="none" stroke="${p.stroke}" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M11 6 H21 M16 6 V26 M11 26 H21" fill="none" stroke="${p.accent}" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), "text");
}

function makeCrosshair(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="M16 4 V12 M16 20 V28 M4 16 H12 M20 16 H28" stroke="${p.stroke}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M16 4 V12 M16 20 V28 M4 16 H12 M20 16 H28" stroke="${p.accent}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="1.8" fill="${p.accent}"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), "crosshair");
}

function makeGrab(size: number, p: Palette, closed: boolean): string {
  const body = closed
    ? "M9 13 C9 11.4 10.2 10.4 11.6 10.4 L20.4 10.4 C21.8 10.4 23 11.6 23 13.2 L23 19.6 C23 22.8 20.6 25.2 17.4 25.2 L14.4 25.2 C11.4 25.2 9 22.8 9 19.8 Z"
    : "M9 11 C9 9.8 10 9 11 9 C12 9 12.8 9.8 12.8 11 L12.8 8.6 C12.8 7.5 13.6 6.8 14.6 6.8 C15.6 6.8 16.4 7.5 16.4 8.6 L16.4 8.2 C16.4 7.1 17.2 6.4 18.2 6.4 C19.2 6.4 20 7.1 20 8.2 L20 10.6 C20 9.6 20.8 9 21.8 9 C22.8 9 23.6 9.8 23.6 11 L23.6 19.4 C23.6 22.8 21 25.4 17.6 25.4 L14.2 25.4 C11 25.4 8.6 23 8.6 19.8 L8.6 14.5 Z";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="${body}" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), closed ? "grabbing" : "grab");
}

function makeEwResize(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <path d="M5 16 L11 11 V14 H21 V11 L27 16 L21 21 V18 H11 V21 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), "ew-resize");
}

function makeNotAllowed(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="10" fill="${p.fill}" stroke="#f45d6d" stroke-width="2.4"/>
    <line x1="9.5" y1="9.5" x2="22.5" y2="22.5" stroke="#f45d6d" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), "not-allowed");
}

function makeBusy(size: number, p: Palette): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="10" fill="${p.fill}" stroke="${p.stroke}" stroke-width="1.8" opacity="0.85"/>
    <path d="M16 6 A10 10 0 0 1 26 16" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
  return svgToCursor(svg, Math.round(size / 2), Math.round(size / 2), "wait");
}

export function applyCursorSettings(settings: CursorSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.cursorTheme = settings.theme;
  root.dataset.cursorSize = settings.size;

  const vars = [
    "--cutlane-cursor-arrow",
    "--cutlane-cursor-pointer",
    "--cutlane-cursor-text",
    "--cutlane-cursor-crosshair",
    "--cutlane-cursor-grab",
    "--cutlane-cursor-grabbing",
    "--cutlane-cursor-ew",
    "--cutlane-cursor-not-allowed",
    "--cutlane-cursor-busy",
  ];

  if (settings.theme === "system") {
    for (const v of vars) root.style.removeProperty(v);
    return;
  }

  const px = settings.size === "large" ? 44 : 30;
  const p = getPalette(settings.theme);

  root.style.setProperty("--cutlane-cursor-arrow", makeArrow(px, p));
  root.style.setProperty("--cutlane-cursor-pointer", makePointer(px, p));
  root.style.setProperty("--cutlane-cursor-text", makeText(px, p));
  root.style.setProperty("--cutlane-cursor-crosshair", makeCrosshair(px, p));
  root.style.setProperty("--cutlane-cursor-grab", makeGrab(px, p, false));
  root.style.setProperty("--cutlane-cursor-grabbing", makeGrab(px, p, true));
  root.style.setProperty("--cutlane-cursor-ew", makeEwResize(px, p));
  root.style.setProperty("--cutlane-cursor-not-allowed", makeNotAllowed(px, p));
  root.style.setProperty("--cutlane-cursor-busy", makeBusy(px, p));
}

export function makeBrushCursor(diameterPx: number, accent = "#ffffff"): string {
  const clamped = Math.max(8, Math.min(96, Math.round(diameterPx)));
  const box = clamped + 6;
  const c = Math.round(box / 2);
  const r = Math.max(3, Math.round(clamped / 2));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}">
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="rgba(0,0,0,0.85)" stroke-width="2.6"/>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${accent}" stroke-width="1.2"/>
    <circle cx="${c}" cy="${c}" r="1.2" fill="${accent}"/>
  </svg>`;
  return svgToCursor(svg, c, c, "crosshair");
}
