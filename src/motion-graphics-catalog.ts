import type { Clip, Key } from "./model";

export interface VideoMotionGraphicPreset {
  id: string;
  name: string;
  category: "Lower Thirds" | "Titles" | "Social" | "Callouts" | "HUD & Tech" | "Transitions";
  text: string;
  accent: string;
  bgColor: string;
  fontSize: number;
  animation: "slide" | "pop" | "fade" | "typewriter" | "wipe" | "zoom";
  durationSec: number;
}

export interface PhotoMotionGraphicPreset {
  id: string;
  name: string;
  category: "Frames" | "Typography" | "Badges" | "Gradients" | "Social" | "Cinematic";
  layerKind: "text" | "shape" | "gradient";
  previewColor: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  shapeVariant?: "rect" | "ellipse" | "rounded" | "line";
  fill?: string;
  stroke?: string;
  gradientStart?: string;
  gradientEnd?: string;
  gradientKind?: "linear" | "radial";
}

export const VIDEO_MOTION_GRAPHICS: VideoMotionGraphicPreset[] = [
  // Lower Thirds (6)
  { id: "vmg-lt-clean", name: "Clean Lower Third", category: "Lower Thirds", text: "Speaker Name · Host", accent: "#4f8cff", bgColor: "#0e1218", fontSize: 44, animation: "slide", durationSec: 4 },
  { id: "vmg-lt-news", name: "Breaking News Bar", category: "Lower Thirds", text: "LIVE UPDATE", accent: "#ef4444", bgColor: "#140c0e", fontSize: 42, animation: "wipe", durationSec: 5 },
  { id: "vmg-lt-minimal", name: "Minimal Accent Line", category: "Lower Thirds", text: "Creative Director", accent: "#38bdf8", bgColor: "transparent", fontSize: 38, animation: "fade", durationSec: 4 },
  { id: "vmg-lt-pill", name: "Glass Pill Tag", category: "Lower Thirds", text: "@cutlane.studio", accent: "#a855f7", bgColor: "#181526", fontSize: 36, animation: "pop", durationSec: 4 },
  { id: "vmg-lt-split", name: "Dual Split Banner", category: "Lower Thirds", text: "CHAPTER 01 · INTRO", accent: "#22c55e", bgColor: "#0f1713", fontSize: 40, animation: "slide", durationSec: 4.5 },
  { id: "vmg-lt-cinematic", name: "Cinematic Subtitle Bar", category: "Lower Thirds", text: "NEW DELHI · 2026", accent: "#f59e0b", bgColor: "#12100c", fontSize: 36, animation: "fade", durationSec: 5 },

  // Titles (6)
  { id: "vmg-title-kinetic", name: "Kinetic Slam Title", category: "Titles", text: "MAKE IT MOVE", accent: "#eef2f6", bgColor: "transparent", fontSize: 92, animation: "zoom", durationSec: 3 },
  { id: "vmg-title-cinema", name: "Cinema Wide Title", category: "Titles", text: "A CUTLANE FILM", accent: "#f8fafc", bgColor: "transparent", fontSize: 78, animation: "fade", durationSec: 4 },
  { id: "vmg-title-type", name: "Typewriter Headline", category: "Titles", text: "Building the Future_", accent: "#34d399", bgColor: "#0a0e12", fontSize: 64, animation: "typewriter", durationSec: 4 },
  { id: "vmg-title-neon", name: "Neon Glow Intro", category: "Titles", text: "NIGHT DRIVE", accent: "#22d3ee", bgColor: "transparent", fontSize: 88, animation: "pop", durationSec: 3.5 },
  { id: "vmg-title-editorial", name: "Editorial Serif Opener", category: "Titles", text: "The Visual Story", accent: "#fde68a", bgColor: "transparent", fontSize: 82, animation: "slide", durationSec: 4 },
  { id: "vmg-title-bold", name: "Bold Impact Card", category: "Titles", text: "WATCH THIS", accent: "#f43f5e", bgColor: "#140a0e", fontSize: 96, animation: "zoom", durationSec: 2.5 },

  // Social (6)
  { id: "vmg-soc-sub", name: "Subscribe Pill", category: "Social", text: "SUBSCRIBE · 🔔", accent: "#ef4444", bgColor: "#1a0b0e", fontSize: 42, animation: "pop", durationSec: 3.5 },
  { id: "vmg-soc-like", name: "Like & Share Prompt", category: "Social", text: "LIKE & SHARE", accent: "#4f8cff", bgColor: "#0d1424", fontSize: 40, animation: "slide", durationSec: 3 },
  { id: "vmg-soc-handle", name: "Creator Handle Card", category: "Social", text: "@yourchannel", accent: "#ec4899", bgColor: "#1d0f1a", fontSize: 44, animation: "pop", durationSec: 4 },
  { id: "vmg-soc-reel", name: "Vertical Hook Banner", category: "Social", text: "WAIT FOR THE END", accent: "#facc15", bgColor: "#1a1708", fontSize: 54, animation: "zoom", durationSec: 2.5 },
  { id: "vmg-soc-poll", name: "Comment Question Box", category: "Social", text: "WHICH ONE WINS?", accent: "#38bdf8", bgColor: "#0c1824", fontSize: 46, animation: "slide", durationSec: 4 },
  { id: "vmg-soc-outro", name: "Next Video Card", category: "Social", text: "UP NEXT →", accent: "#a78bfa", bgColor: "#151226", fontSize: 52, animation: "fade", durationSec: 5 },

  // Callouts (6)
  { id: "vmg-call-pointer", name: "Spotlight Callout", category: "Callouts", text: "KEY DETAIL", accent: "#38bdf8", bgColor: "#0c141d", fontSize: 38, animation: "pop", durationSec: 3.5 },
  { id: "vmg-call-price", name: "Price / Stat Badge", category: "Callouts", text: "100% LOCAL", accent: "#22c55e", bgColor: "#0d1a12", fontSize: 46, animation: "zoom", durationSec: 3 },
  { id: "vmg-call-quote", name: "Pull Quote Frame", category: "Callouts", text: "“Design is how it works.”", accent: "#f8fafc", bgColor: "#12151d", fontSize: 48, animation: "fade", durationSec: 5 },
  { id: "vmg-call-step", name: "Step Counter Badge", category: "Callouts", text: "STEP 01", accent: "#f97316", bgColor: "#1f120a", fontSize: 44, animation: "slide", durationSec: 3 },
  { id: "vmg-call-tip", name: "Pro Tip Ribbon", category: "Callouts", text: "PRO TIP · CTRL+S", accent: "#eab308", bgColor: "#1b1709", fontSize: 38, animation: "wipe", durationSec: 4 },
  { id: "vmg-call-compare", name: "Before / After Tag", category: "Callouts", text: "BEFORE  |  AFTER", accent: "#e2e8f0", bgColor: "#0f1218", fontSize: 42, animation: "fade", durationSec: 4 },

  // HUD & Tech (3)
  { id: "vmg-hud-rec", name: "REC Camera Overlay", category: "HUD & Tech", text: "● REC  00:00:12:04", accent: "#ef4444", bgColor: "transparent", fontSize: 32, animation: "fade", durationSec: 6 },
  { id: "vmg-hud-telemetry", name: "Telemetry Readout", category: "HUD & Tech", text: "60 FPS · 4K · HDR", accent: "#22d3ee", bgColor: "#08141a", fontSize: 30, animation: "typewriter", durationSec: 5 },
  { id: "vmg-hud-countdown", name: "3-2-1 Countdown", category: "HUD & Tech", text: "03", accent: "#f8fafc", bgColor: "#0a0d12", fontSize: 120, animation: "zoom", durationSec: 3 },

  // Transitions (3)
  { id: "vmg-tr-water", name: "Water Sweep Stinger", category: "Transitions", text: "CUTLANE", accent: "#38bdf8", bgColor: "#0a1c2e", fontSize: 72, animation: "wipe", durationSec: 1.4 },
  { id: "vmg-tr-flash", name: "Whip Flash Card", category: "Transitions", text: "NEXT SCENE", accent: "#ffffff", bgColor: "#0e1013", fontSize: 68, animation: "zoom", durationSec: 1.2 },
  { id: "vmg-tr-glitch", name: "Chromatic Cut Title", category: "Transitions", text: "/// TRANSITION", accent: "#f43f5e", bgColor: "#0d0912", fontSize: 60, animation: "pop", durationSec: 1.5 },
];

/** Convert catalog artwork to the same title properties preview and export use. */
export function videoMotionGraphicClip(preset: VideoMotionGraphicPreset): Partial<Clip> {
  const motionTime = Math.min(0.65, preset.durationSec * 0.35);
  const y = preset.category === "Lower Thirds" ? 30 :
    preset.category === "HUD & Tech" ? -27 :
    preset.category === "Callouts" ? 20 : 0;
  const textVisual: NonNullable<Clip["textVisual"]> = {
    align: "center",
    font: preset.category === "HUD & Tech" ? "mono" : preset.id === "vmg-title-editorial" ? "serif" : "sans",
    autoFit: { width: preset.category === "Lower Thirds" ? 66 : 83, height: 19 },
    ...(preset.bgColor !== "transparent" && (preset.category === "Transitions"
      ? { plate: preset.bgColor } : { boxColor: preset.bgColor })),
  };
  const keys: Key[] = [];
  let x = 0, opacity = 100, scale = 100;
  switch (preset.animation) {
    case "slide":
      x = -28; opacity = 0;
      keys.push({ at: motionTime, x: 0, opacity: 100 });
      break;
    case "pop":
      scale = 55; opacity = 0;
      keys.push({ at: motionTime * 0.63, scale: 111, opacity: 100 }, { at: motionTime, scale: 100 });
      break;
    case "fade":
      opacity = 0;
      keys.push({ at: motionTime, opacity: 100 });
      break;
    case "zoom":
      scale = 150; opacity = 10;
      keys.push({ at: motionTime, scale: 100, opacity: 100 });
      break;
    case "typewriter":
      textVisual.reveal = "characters";
      textVisual.revealTime = Math.min(preset.durationSec * 0.5, 1.35);
      break;
    case "wipe":
      textVisual.mask = "right";
      textVisual.revealTime = motionTime;
      break;
  }
  return {
    label: preset.name, text: preset.text, length: preset.durationSec, color: preset.accent,
    fontSize: preset.fontSize / 10.8, x, y, opacity, scale, keys, interpolation: "smooth",
    textBox: Boolean(textVisual.boxColor), textVisual,
  };
}

export const PHOTO_MOTION_GRAPHICS: PhotoMotionGraphicPreset[] = [
  // Frames (6)
  { id: "pmg-frame-polaroid", name: "Polaroid Border", category: "Frames", layerKind: "shape", previewColor: "#f8fafc", shapeVariant: "rect", fill: "transparent", stroke: "#f8fafc" },
  { id: "pmg-frame-cinema", name: "Cinema Letterbox", category: "Frames", layerKind: "shape", previewColor: "#0e1013", shapeVariant: "rect", fill: "transparent", stroke: "#0e1013" },
  { id: "pmg-frame-neon", name: "Neon Cyber Frame", category: "Frames", layerKind: "shape", previewColor: "#22d3ee", shapeVariant: "rounded", fill: "transparent", stroke: "#22d3ee" },
  { id: "pmg-frame-gold", name: "Luxury Gold Border", category: "Frames", layerKind: "shape", previewColor: "#f5b041", shapeVariant: "rect", fill: "transparent", stroke: "#f5b041" },
  { id: "pmg-frame-glass", name: "Frosted Card Frame", category: "Frames", layerKind: "shape", previewColor: "#94a3b8", shapeVariant: "rounded", fill: "#1e293b", stroke: "#cbd5e1" },
  { id: "pmg-frame-focus", name: "Spotlight Ring", category: "Frames", layerKind: "shape", previewColor: "#4f8cff", shapeVariant: "ellipse", fill: "transparent", stroke: "#4f8cff" },

  // Typography (6)
  { id: "pmg-type-magazine", name: "Magazine Cover Masthead", category: "Typography", layerKind: "text", previewColor: "#f8fafc", text: "VOGUE EDITION", fontFamily: "Georgia, serif", fontSize: 112 },
  { id: "pmg-type-poster", name: "Bold Poster Headline", category: "Typography", layerKind: "text", previewColor: "#f43f5e", text: "NEW DROP", fontFamily: "Inter, system-ui, sans-serif", fontSize: 96 },
  { id: "pmg-type-stamp", name: "Studio Date Stamp", category: "Typography", layerKind: "text", previewColor: "#f59e0b", text: "DEC 14 · 2026", fontFamily: "'JetBrains Mono', monospace", fontSize: 44 },
  { id: "pmg-type-quote", name: "Editorial Pull Quote", category: "Typography", layerKind: "text", previewColor: "#e2e8f0", text: "Light shapes emotion.", fontFamily: "Georgia, serif", fontSize: 68 },
  { id: "pmg-type-minimal", name: "Minimal Watermark", category: "Typography", layerKind: "text", previewColor: "#cbd5e1", text: "© CUTLANE STUDIO", fontFamily: "Inter, system-ui, sans-serif", fontSize: 34 },
  { id: "pmg-type-vertical", name: "Kinetic Impact Tag", category: "Typography", layerKind: "text", previewColor: "#22d3ee", text: "EDITION 01", fontFamily: "Inter, system-ui, sans-serif", fontSize: 84 },

  // Badges (6)
  { id: "pmg-badge-new", name: "NEW Release Pill", category: "Badges", layerKind: "text", previewColor: "#22c55e", text: "● NEW RELEASE", fontFamily: "Inter, system-ui, sans-serif", fontSize: 48 },
  { id: "pmg-badge-sale", name: "Limited Offer Tag", category: "Badges", layerKind: "text", previewColor: "#ef4444", text: "LIMITED 50% OFF", fontFamily: "Inter, system-ui, sans-serif", fontSize: 56 },
  { id: "pmg-badge-hdr", name: "4K HDR Pro Badge", category: "Badges", layerKind: "text", previewColor: "#38bdf8", text: "4K · HDR PRO", fontFamily: "'JetBrains Mono', monospace", fontSize: 40 },
  { id: "pmg-badge-live", name: "LIVE Stream Badge", category: "Badges", layerKind: "text", previewColor: "#f43f5e", text: "● LIVE", fontFamily: "Inter, system-ui, sans-serif", fontSize: 52 },
  { id: "pmg-badge-verified", name: "Verified Creator Mark", category: "Badges", layerKind: "text", previewColor: "#4f8cff", text: "✓ VERIFIED", fontFamily: "Inter, system-ui, sans-serif", fontSize: 46 },
  { id: "pmg-badge-raw", name: "RAW Shot Stamp", category: "Badges", layerKind: "text", previewColor: "#f59e0b", text: "RAW · 35MM", fontFamily: "'JetBrains Mono', monospace", fontSize: 42 },

  // Gradients (6)
  { id: "pmg-grad-sunset", name: "Sunset Leak Overlay", category: "Gradients", layerKind: "gradient", previewColor: "#f97316", gradientKind: "linear", gradientStart: "#f97316", gradientEnd: "#ec4899" },
  { id: "pmg-grad-ocean", name: "Deep Ocean Wash", category: "Gradients", layerKind: "gradient", previewColor: "#0ea5e9", gradientKind: "linear", gradientStart: "#0ea5e9", gradientEnd: "#1e3a8a" },
  { id: "pmg-grad-aurora", name: "Aurora Glow", category: "Gradients", layerKind: "gradient", previewColor: "#34d399", gradientKind: "radial", gradientStart: "#34d399", gradientEnd: "#6366f1" },
  { id: "pmg-grad-cyber", name: "Cyberpunk Duotone", category: "Gradients", layerKind: "gradient", previewColor: "#a855f7", gradientKind: "linear", gradientStart: "#ec4899", gradientEnd: "#06b6d4" },
  { id: "pmg-grad-vignette", name: "Studio Spotlight", category: "Gradients", layerKind: "gradient", previewColor: "#fde047", gradientKind: "radial", gradientStart: "#fde047", gradientEnd: "#0f172a" },
  { id: "pmg-grad-noir", name: "Noir Shadow Fade", category: "Gradients", layerKind: "gradient", previewColor: "#334155", gradientKind: "linear", gradientStart: "#020617", gradientEnd: "#475569" },

  // Social (3)
  { id: "pmg-soc-thumb", name: "YouTube Hook Banner", category: "Social", layerKind: "text", previewColor: "#facc15", text: "YOU NEED THIS!", fontFamily: "Inter, system-ui, sans-serif", fontSize: 102 },
  { id: "pmg-soc-story", name: "Story Swipe Callout", category: "Social", layerKind: "text", previewColor: "#a78bfa", text: "SWIPE UP ↑", fontFamily: "Inter, system-ui, sans-serif", fontSize: 54 },
  { id: "pmg-soc-quote", name: "Instagram Quote Card", category: "Social", layerKind: "shape", previewColor: "#4f8cff", shapeVariant: "rounded", fill: "#0f172a", stroke: "#4f8cff" },

  // Cinematic (3)
  { id: "pmg-cin-anamorphic", name: "Anamorphic Flare Bar", category: "Cinematic", layerKind: "shape", previewColor: "#38bdf8", shapeVariant: "line", fill: "#38bdf8", stroke: "#38bdf8" },
  { id: "pmg-cin-credits", name: "Film Credit Block", category: "Cinematic", layerKind: "text", previewColor: "#e2e8f0", text: "DIRECTED & EDITED IN CUTLANE", fontFamily: "'JetBrains Mono', monospace", fontSize: 34 },
  { id: "pmg-cin-rec", name: "Viewfinder REC Overlay", category: "Cinematic", layerKind: "text", previewColor: "#ef4444", text: "● REC  ISO 400  f/1.8", fontFamily: "'JetBrains Mono', monospace", fontSize: 36 },
];
