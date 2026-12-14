export type CursorTheme = "system" | "cutlane" | "high-contrast" | "neon";
export type CursorSize = "normal" | "large";

export interface CursorSettings {
  theme: CursorTheme;
  size: CursorSize;
}

const THEME_KEY = "cutlane.cursor-theme";
const SIZE_KEY = "cutlane.cursor-size";
const STYLE_ELEMENT_ID = "cutlane-cursor-theme-style";

export const CURSOR_THEMES: { id: CursorTheme; label: string; description: string }[] = [
  { id: "system", label: "System", description: "Default OS mouse pointers" },
  { id: "cutlane", label: "Cutlane", description: "Clean dark graphite pointer with teal edge" },
  { id: "high-contrast", label: "High contrast", description: "Bold black and white high-visibility pointer" },
  { id: "neon", label: "Neon", description: "Luminous cyan & electric blue pointer" },
];

export function loadCursorSettings(): CursorSettings {
  try {
    const rawTheme = localStorage.getItem(THEME_KEY);
    const rawSize = localStorage.getItem(SIZE_KEY);
    const theme: CursorTheme =
      rawTheme === "cutlane" || rawTheme === "high-contrast" || rawTheme === "neon" || rawTheme === "system"
        ? rawTheme
        : "system";
    const size: CursorSize = rawSize === "large" ? "large" : "normal";
    return { theme, size };
  } catch {
    return { theme: "system", size: "normal" };
  }
}

export function saveCursorSettings(settings: CursorSettings): void {
  try {
    localStorage.setItem(THEME_KEY, settings.theme);
    localStorage.setItem(SIZE_KEY, settings.size);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

interface ThemePalette {
  fill: string;
  stroke: string;
  accent: string;
  strokeWidth: number;
}

function getPalette(theme: Exclude<CursorTheme, "system">): ThemePalette {
  switch (theme) {
    case "cutlane":
      return { fill: "#161b24", stroke: "#5eead4", accent: "#4f8cff", strokeWidth: 1.75 };
    case "high-contrast":
      return { fill: "#000000", stroke: "#ffffff", accent: "#ffea00", strokeWidth: 2.2 };
    case "neon":
      return { fill: "#0b1220", stroke: "#00f5ff", accent: "#7c3aed", strokeWidth: 2 };
  }
}

function toCursorUrl(svg: string, hotX: number, hotY: number, fallback: string): string {
  const encoded = encodeURIComponent(svg.replace(/\s+/g, " ").trim());
  return `url("data:image/svg+xml,${encoded}") ${hotX} ${hotY}, ${fallback}`;
}

function buildThemeCursors(theme: Exclude<CursorTheme, "system">, px: number): Record<string, string> {
  const p = getPalette(theme);
  const s = px / 32;
  const h = (v: number) => Math.max(0, Math.min(px - 1, Math.round(v * s)));

  const arrowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M4 3 L4 26 L10.2 20.4 L14.5 28.5 L18.2 26.6 L13.8 18.5 L22.5 18.5 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const handSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M12 4 C12 2.8 14.5 2.8 14.5 4 L14.5 13 L16.5 11.8 C17.7 11.2 19 12.1 19 13.4 L19 14 L20.8 13.2 C22 12.7 23.2 13.6 23.2 14.9 L23.2 16 L24.6 15.6 C25.8 15.3 26.8 16.2 26.8 17.5 L26.2 23.5 C25.7 27 23 29 19.5 29 L13.5 29 C10.5 29 8.5 26.8 7.4 23.8 L5.3 18.4 C4.8 17.1 5.7 15.8 7 16 L12 17 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const grabSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M10 14 L10 8.5 C10 7.2 12.4 7.2 12.4 8.5 L12.4 13 M12.4 12 L12.4 6.5 C12.4 5.2 15.2 5.2 15.2 6.5 L15.2 12 M15.2 12 L15.2 7 C15.2 5.7 18 5.7 18 7 L18 12.5 M18 12.5 L18 9 C18 7.7 20.6 7.7 20.6 9 L20.6 14 L23 12.2 C24.2 11.5 25.4 12.6 24.8 13.8 L22.5 22 C21.8 25.5 19.2 27.5 15.8 27.5 L12.5 27.5 C9.5 27.5 7.4 25.2 7 22 L6.5 16.5 C6.3 15.2 8.2 14.6 9.2 15.4 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const grabbingSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M9 14.5 C9 12.5 11.8 12.5 11.8 14.2 L11.8 13.5 C11.8 11.8 14.8 11.8 14.8 13.5 C14.8 11.8 17.8 11.8 17.8 13.5 C17.8 12.2 20.6 12.2 20.6 14 L21 15 L23 14.2 C24.2 13.8 25 14.8 24.6 16 L22.8 22.5 C22 25.5 19.4 27.5 16 27.5 L13 27.5 C9.8 27.5 7.6 25.2 7.2 22 L7 17 C6.9 15.5 8 14.5 9 14.5 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const textSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M11 6 L21 6 M11 26 L21 26 M16 6 L16 26" stroke="${p.fill}" stroke-width="${p.strokeWidth + 2.4}" stroke-linecap="round"/>
    <path d="M11 6 L21 6 M11 26 L21 26 M16 6 L16 26" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linecap="round"/>
  </svg>`;

  const crosshairSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M16 4 L16 12 M16 20 L16 28 M4 16 L12 16 M20 16 L28 16" stroke="${p.fill}" stroke-width="${p.strokeWidth + 2}" stroke-linecap="round"/>
    <path d="M16 4 L16 12 M16 20 L16 28 M4 16 L12 16 M20 16 L28 16" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linecap="round"/>
    <circle cx="16" cy="16" r="1.8" fill="${p.accent}" stroke="${p.stroke}" stroke-width="1"/>
  </svg>`;

  const ewSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M3 16 L10 10 L10 14 L22 14 L22 10 L29 16 L22 22 L22 18 L10 18 L10 22 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const nsSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M16 3 L22 10 L18 10 L18 22 L22 22 L16 29 L10 22 L14 22 L14 10 L10 10 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const nwseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M6 6 L15 6 L12 9 L23 20 L26 17 L26 26 L17 26 L20 23 L9 12 L6 15 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const neswSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <path d="M26 6 L26 15 L23 12 L12 23 L15 26 L6 26 L6 17 L9 20 L20 9 L17 6 Z" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linejoin="round"/>
  </svg>`;

  const notAllowedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="10" fill="${p.fill}" stroke="#ff5c6c" stroke-width="${p.strokeWidth + 0.5}"/>
    <line x1="9" y1="9" x2="23" y2="23" stroke="#ff5c6c" stroke-width="${p.strokeWidth + 0.5}" stroke-linecap="round"/>
  </svg>`;

  const busySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="10" fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}"/>
    <path d="M16 10 L16 16 L20.5 18.5" fill="none" stroke="${p.accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

  return {
    arrow: toCursorUrl(arrowSvg, h(4), h(3), "default"),
    pointer: toCursorUrl(handSvg, h(13), h(4), "pointer"),
    grab: toCursorUrl(grabSvg, h(15), h(14), "grab"),
    grabbing: toCursorUrl(grabbingSvg, h(15), h(15), "grabbing"),
    text: toCursorUrl(textSvg, h(16), h(16), "text"),
    crosshair: toCursorUrl(crosshairSvg, h(16), h(16), "crosshair"),
    ew: toCursorUrl(ewSvg, h(16), h(16), "ew-resize"),
    ns: toCursorUrl(nsSvg, h(16), h(16), "ns-resize"),
    nwse: toCursorUrl(nwseSvg, h(16), h(16), "nwse-resize"),
    nesw: toCursorUrl(neswSvg, h(16), h(16), "nesw-resize"),
    notAllowed: toCursorUrl(notAllowedSvg, h(16), h(16), "not-allowed"),
    busy: toCursorUrl(busySvg, h(16), h(16), "wait"),
  };
}

export function applyCursorSettings(settings: CursorSettings): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.cursorTheme = settings.theme;
  root.dataset.cursorSize = settings.size;

  let styleEl = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (settings.theme === "system") {
    if (styleEl) styleEl.textContent = "";
    return;
  }

  const px = settings.size === "large" ? 48 : 32;
  const c = buildThemeCursors(settings.theme, px);
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
:root[data-cursor-theme="${settings.theme}"] {
  --cutlane-cursor-arrow: ${c.arrow};
  --cutlane-cursor-pointer: ${c.pointer};
  --cutlane-cursor-grab: ${c.grab};
  --cutlane-cursor-grabbing: ${c.grabbing};
  --cutlane-cursor-text: ${c.text};
  --cutlane-cursor-crosshair: ${c.crosshair};
  --cutlane-cursor-ew: ${c.ew};
  --cutlane-cursor-ns: ${c.ns};
  --cutlane-cursor-nwse: ${c.nwse};
  --cutlane-cursor-nesw: ${c.nesw};
  --cutlane-cursor-not-allowed: ${c.notAllowed};
  --cutlane-cursor-busy: ${c.busy};
}
`;
}

/**
 * Generates an SVG cursor matching the exact diameter of a brush/eraser at the current zoom.
 * Capped at 128px (browser cursor limit); larger brushes fall back to a crosshair with ring.
 */
export function makeBrushCursor(diameterPx: number, accent = "#ffffff"): string {
  const clamped = Math.max(8, Math.min(124, Math.round(diameterPx)));
  const size = clamped + 4;
  const r = clamped / 2;
  const center = size / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${center}" cy="${center}" r="${r}" fill="none" stroke="#000000" stroke-width="2.4" stroke-opacity="0.7"/>
    <circle cx="${center}" cy="${center}" r="${r}" fill="none" stroke="${accent}" stroke-width="1.2"/>
    <circle cx="${center}" cy="${center}" r="1.2" fill="${accent}"/>
  </svg>`;
  return toCursorUrl(svg, Math.round(center), Math.round(center), "crosshair");
}
