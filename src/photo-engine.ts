import {
  anchorOffsets,
  applySharpenAndDenoise,
  buildCurveLut,
  buildLevelsLut,
  defaultCurvePoints,
  defaultLevels,
  type Anchor9,
  type CurvePoint,
  type FreeCropRect,
  type GradientSpec,
  type LevelsConfig,
  type PhotoGuide,
} from "./photo-advanced-engine";
export type BlendMode =
  | "source-over"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft-light"
  | "hard-light"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "difference";

export const blendModeLabels: Record<BlendMode, string> = {
  "source-over": "Normal",
  multiply: "Multiply",
  screen: "Screen",
  overlay: "Overlay",
  "soft-light": "Soft Light",
  "hard-light": "Hard Light",
  darken: "Darken",
  lighten: "Lighten",
  "color-dodge": "Color Dodge",
  difference: "Difference",
};

export type PhotoAdjustments = {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  warmth: number;
  tint: number;
  vibrance: number;
  saturation: number;
  hue: number;
  clarity: number;
  vignette: number;
  grain: number;
  blur: number;
  grayscale: boolean;
  invert: boolean;
  sharpen?: number;
  denoise?: number;
  levels?: LevelsConfig;
  curves?: CurvePoint[];
};

export const neutralAdjustments: PhotoAdjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  warmth: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  hue: 0,
  clarity: 0,
  vignette: 0,
  grain: 0,
  blur: 0,
  grayscale: false,
  invert: false,
  sharpen: 0,
  denoise: 0,
  levels: { ...defaultLevels },
  curves: defaultCurvePoints.map((p) => ({ ...p })),
};

export type PhotoPreset = {
  id: string;
  name: string;
  patch: Partial<PhotoAdjustments>;
};

export const photoPresets: PhotoPreset[] = [
  { id: "neutral", name: "Original", patch: {} },
  {
    id: "vivid",
    name: "Vivid",
    patch: { exposure: 8, contrast: 18, vibrance: 32, saturation: 14, clarity: 16 },
  },
  {
    id: "matte-film",
    name: "Matte Film",
    patch: { contrast: -10, blacks: 22, shadows: 14, warmth: 16, saturation: -12, grain: 18, vignette: 20 },
  },
  {
    id: "moody-teal",
    name: "Moody Teal",
    patch: { exposure: -8, contrast: 22, highlights: -18, warmth: -22, tint: -10, saturation: -8, vignette: 30 },
  },
  {
    id: "bw-studio",
    name: "B&W Studio",
    patch: { grayscale: true, contrast: 32, clarity: 24, blacks: -12, whites: 14, vignette: 18 },
  },
  {
    id: "warm-portrait",
    name: "Warm Portrait",
    patch: { exposure: 10, shadows: 18, highlights: -10, warmth: 20, tint: 6, vibrance: 14, vignette: 14 },
  },
  {
    id: "crisp-editorial",
    name: "Crisp Editorial",
    patch: { exposure: 5, contrast: 20, whites: 12, blacks: -10, clarity: 26, vibrance: 10 },
  },
];

export type PhotoTransform = {
  turns: number;
  straighten: number;
  flipX: boolean;
  flipY: boolean;
  ratio: number;
  freeCrop?: FreeCropRect | null;
  perspectiveX?: number;
  perspectiveY?: number;
};

export const neutralTransform: PhotoTransform = {
  turns: 0,
  straighten: 0,
  flipX: false,
  flipY: false,
  ratio: 0,
  freeCrop: null,
  perspectiveX: 0,
  perspectiveY: 0,
};

export type BrushPoint = { x: number; y: number };

export type BrushStroke = {
  id: string;
  mode: "brush" | "eraser";
  color: string;
  size: number; // Normalized to canvas max dimension (0.001..0.25)
  hardness: number; // 0..100
  opacity: number; // 0..100
  points: BrushPoint[]; // Normalized 0..1 coordinates
};

export type TextLayerData = {
  content: string;
  fontFamily: string;
  fontSize: number; // Relative to 1000px base height
  fontWeight: "400" | "600" | "700";
  color: string;
  align: CanvasTextAlign;
  shadow: boolean;
  shadowColor?: string;
  shadowBlur?: number;
};

export type ShapeVariant = "rect" | "ellipse" | "rounded" | "line";

export type ShapeLayerData = {
  variant: ShapeVariant;
  width: number; // Normalized 0..1
  height: number; // Normalized 0..1
  fill: string;
  fillEnabled: boolean;
  stroke: string;
  strokeWidth: number;
  radius: number;
};

export type LayerKind = "background" | "paint" | "text" | "shape" | "image" | "group" | "gradient";

export type PhotoLayer = {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..100
  blendMode: BlendMode;
  x: number; // Normalized offset (-1..1)
  y: number; // Normalized offset (-1..1)
  scale: number; // 0.1..4
  rotation: number; // Degrees
  strokes?: BrushStroke[];
  text?: TextLayerData;
  shape?: ShapeLayerData;
  image?: { element: HTMLImageElement; name: string; source?: PhotoImageSource };
  gradient?: GradientSpec;
  groupId?: string;
  collapsed?: boolean;
  maskDataUrl?: string;
  maskEnabled?: boolean;
};

export type PhotoImageSource = {
  id: string;
  mimeType: string;
  base64: string;
};

export type PhotoDocument = {
  name: string;
  width: number;
  height: number;
  baseImage?: HTMLImageElement;
  baseImageSource?: PhotoImageSource;
  adjustments: PhotoAdjustments;
  transform: PhotoTransform;
  layers: PhotoLayer[];
  activeLayerId: string;
  backgroundColor?: string | null;
  guides?: PhotoGuide[];
};

export type HistoryEntry = {
  id: string;
  label: string;
  doc: PhotoDocument;
};

export type PhotoHistory = {
  entries: HistoryEntry[];
  index: number;
};

export type HistogramData = {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
};

const MAX_HISTORY = 40;

let seq = 1;
export function photoUid(prefix = "pl") {
  return `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;
}

export function clampNum(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function createDocumentFromImage(
  image: HTMLImageElement,
  name: string,
  source?: PhotoImageSource,
): PhotoDocument {
  const bgId = photoUid("bg");
  return {
    name,
    width: image.naturalWidth || 1280,
    height: image.naturalHeight || 720,
    baseImage: image,
    baseImageSource: source,
    adjustments: { ...neutralAdjustments },
    transform: { ...neutralTransform },
    layers: [
      {
        id: bgId,
        name: "Background",
        kind: "background",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    ],
    activeLayerId: bgId,
  };
}

export function createBlankDocument(width = 1600, height = 1000, name = "Untitled canvas"): PhotoDocument {
  const paintId = photoUid("paint");
  return {
    name,
    width,
    height,
    adjustments: { ...neutralAdjustments },
    transform: { ...neutralTransform },
    layers: [
      {
        id: paintId,
        name: "Layer 1",
        kind: "paint",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        strokes: [],
      },
    ],
    activeLayerId: paintId,
  };
}

export function createPaintLayer(name = "Paint Layer"): PhotoLayer {
  return {
    id: photoUid("paint"),
    name,
    kind: "paint",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "source-over",
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    strokes: [],
  };
}

export function createTextLayer(
  content = "Headline",
  x = 0,
  y = 0,
  color = "#eef2f6",
  fontSize = 64,
): PhotoLayer {
  return {
    id: photoUid("text"),
    name: content.slice(0, 20) || "Text Layer",
    kind: "text",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "source-over",
    x,
    y,
    scale: 1,
    rotation: 0,
    text: {
      content,
      fontFamily: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
      fontSize,
      fontWeight: "700",
      color,
      align: "center",
      shadow: true,
    },
  };
}

export function createShapeLayer(
  variant: ShapeVariant = "rounded",
  x = 0,
  y = 0,
  fill = "#4f8cff",
  stroke = "#eef2f6",
): PhotoLayer {
  return {
    id: photoUid("shape"),
    name: `${variant[0].toUpperCase()}${variant.slice(1)} Shape`,
    kind: "shape",
    visible: true,
    locked: false,
    opacity: 90,
    blendMode: "source-over",
    x,
    y,
    scale: 1,
    rotation: 0,
    shape: {
      variant,
      width: 0.28,
      height: variant === "line" ? 0.01 : 0.2,
      fill,
      fillEnabled: variant !== "line",
      stroke,
      strokeWidth: 4,
      radius: 18,
    },
  };
}

export function createImageLayer(
  element: HTMLImageElement,
  name: string,
  source?: PhotoImageSource,
): PhotoLayer {
  return {
    id: photoUid("img"),
    name: name.replace(/\.[^.]+$/, "") || "Image Layer",
    kind: "image",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "source-over",
    x: 0,
    y: 0,
    scale: 0.65,
    rotation: 0,
    image: { element, name, source },
  };
}

export function createHistory(doc: PhotoDocument, label = "Open image"): PhotoHistory {
  return { entries: [{ id: photoUid("h"), label, doc }], index: 0 };
}

export function pushHistory(history: PhotoHistory, doc: PhotoDocument, label: string): PhotoHistory {
  const head = history.entries.slice(0, history.index + 1);
  const next = [...head, { id: photoUid("h"), label, doc }];
  const trimmed = next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
  return { entries: trimmed, index: trimmed.length - 1 };
}

export function undoHistory(history: PhotoHistory): PhotoHistory {
  if (history.index <= 0) return history;
  return { ...history, index: history.index - 1 };
}

export function redoHistory(history: PhotoHistory): PhotoHistory {
  if (history.index >= history.entries.length - 1) return history;
  return { ...history, index: history.index + 1 };
}

export function jumpHistory(history: PhotoHistory, index: number): PhotoHistory {
  const safe = clampNum(index, 0, Math.max(0, history.entries.length - 1));
  return { ...history, index: safe };
}

export function updateLayer(
  doc: PhotoDocument,
  layerId: string,
  updater: (layer: PhotoLayer) => PhotoLayer,
): PhotoDocument {
  return {
    ...doc,
    layers: doc.layers.map((layer) => (layer.id === layerId ? updater(layer) : layer)),
  };
}

export function reorderLayer(doc: PhotoDocument, layerId: string, direction: 1 | -1): PhotoDocument {
  const idx = doc.layers.findIndex((l) => l.id === layerId);
  if (idx < 0) return doc;
  const target = idx + direction;
  if (target < 0 || target >= doc.layers.length) return doc;
  if (doc.layers[idx].kind === "background" || doc.layers[target].kind === "background") return doc;
  const layers = [...doc.layers];
  const [moved] = layers.splice(idx, 1);
  layers.splice(target, 0, moved);
  return { ...doc, layers };
}

export function duplicateLayer(doc: PhotoDocument, layerId: string): PhotoDocument {
  const idx = doc.layers.findIndex((l) => l.id === layerId);
  if (idx < 0) return doc;
  const src = doc.layers[idx];
  if (src.kind === "background") return doc;
  const copy: PhotoLayer = {
    ...src,
    id: photoUid(src.kind),
    name: `${src.name} copy`,
    x: clampNum(src.x + 0.025, -0.9, 0.9),
    y: clampNum(src.y + 0.025, -0.9, 0.9),
    strokes: src.strokes ? src.strokes.map((s) => ({ ...s, id: photoUid("st"), points: [...s.points] })) : undefined,
    text: src.text ? { ...src.text } : undefined,
    shape: src.shape ? { ...src.shape } : undefined,
    image: src.image ? { ...src.image } : undefined,
  };
  const layers = [...doc.layers];
  layers.splice(idx + 1, 0, copy);
  return { ...doc, layers, activeLayerId: copy.id };
}

export function removeLayer(doc: PhotoDocument, layerId: string): PhotoDocument {
  if (doc.layers.length <= 1) return doc;
  const target = doc.layers.find((l) => l.id === layerId);
  if (!target || target.kind === "background") return doc;
  const layers = doc.layers.filter((l) => l.id !== layerId);
  const activeLayerId = doc.activeLayerId === layerId ? layers[layers.length - 1].id : doc.activeLayerId;
  return { ...doc, layers, activeLayerId };
}

export function photoDimensions(doc: Pick<PhotoDocument, "width" | "height" | "transform">) {
  const quarterTurn = Math.abs(doc.transform.turns % 2) === 1;
  let width = quarterTurn ? doc.height : doc.width;
  let height = quarterTurn ? doc.width : doc.height;
  if (doc.transform.freeCrop) {
    width = Math.max(1, Math.round(width * clampNum(doc.transform.freeCrop.w, 0.05, 1)));
    height = Math.max(1, Math.round(height * clampNum(doc.transform.freeCrop.h, 0.05, 1)));
  }
  const ratio = doc.transform.ratio;
  return {
    width: ratio ? Math.max(1, Math.min(width, Math.round(height * ratio))) : width,
    height: ratio ? Math.max(1, Math.min(height, Math.round(width / ratio))) : height,
  };
}

function hasNonDefaultLevels(levels?: LevelsConfig) {
  return Boolean(levels && (levels.black !== 0 || levels.white !== 255 || Math.abs(levels.gamma - 1) > 0.01));
}
function hasNonDefaultCurves(curves?: CurvePoint[]) {
  if (!curves || curves.length < 2) return false;
  return curves.some((p) => Math.abs(p.x - p.y) > 0.5);
}
function hasPixelAdjustments(adj: PhotoAdjustments) {
  return (
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.whites !== 0 ||
    adj.blacks !== 0 ||
    adj.warmth !== 0 ||
    adj.tint !== 0 ||
    adj.vibrance !== 0 ||
    adj.clarity !== 0 ||
    adj.grain > 0 ||
    (adj.sharpen ?? 0) > 0 ||
    (adj.denoise ?? 0) > 0 ||
    hasNonDefaultLevels(adj.levels) ||
    hasNonDefaultCurves(adj.curves)
  );
}

function applyPixelAdjustments(ctx: CanvasRenderingContext2D, width: number, height: number, adj: PhotoAdjustments) {
  const frame = ctx.getImageData(0, 0, width, height);
  const data = frame.data;
  const redMul = 1 + adj.warmth * 0.002 + adj.tint * 0.0012;
  const greenMul = 1 - adj.tint * 0.002;
  const blueMul = 1 - adj.warmth * 0.0024 + adj.tint * 0.0012;
  const hi = adj.highlights / 100;
  const sh = adj.shadows / 100;
  const wh = adj.whites * 0.65;
  const bl = adj.blacks * 0.65;
  const vib = adj.vibrance / 100;
  const clar = adj.clarity / 100;
  const grainAmp = adj.grain * 0.55;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] * redMul;
    let g = data[i + 1] * greenMul;
    let b = data[i + 2] * blueMul;

    const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

    if (hi !== 0 || sh !== 0 || wh !== 0 || bl !== 0) {
      const hiWeight = Math.max(0, (luma - 0.5) * 2);
      const shWeight = Math.max(0, (0.5 - luma) * 2);
      const delta = hi * hiWeight * 55 + sh * shWeight * 55 + wh * (hiWeight * hiWeight) + bl * (shWeight * shWeight);
      r += delta;
      g += delta;
      b += delta;
    }

    if (clar !== 0) {
      const midWeight = 1 - Math.abs(luma - 0.5) * 2;
      const factor = 1 + clar * 0.45 * midWeight;
      r = (r - 128) * factor + 128;
      g = (g - 128) * factor + 128;
      b = (b - 128) * factor + 128;
    }

    if (vib !== 0) {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const avg = (r + g + b) / 3;
      const boost = vib * (1 - sat) * 0.85;
      r += (r - avg) * boost;
      g += (g - avg) * boost;
      b += (b - avg) * boost;
    }

    if (grainAmp > 0) {
      // Deterministic lightweight hash grain per pixel
      const n = Math.sin(i * 12.9898) * 43758.5453;
      const gDelta = ((n - Math.floor(n)) - 0.5) * 2 * grainAmp;
      r += gDelta;
      g += gDelta;
      b += gDelta;
    }

    data[i] = clampNum(r, 0, 255);
    data[i + 1] = clampNum(g, 0, 255);
    data[i + 2] = clampNum(b, 0, 255);
  }
  const useLevels = hasNonDefaultLevels(adj.levels);
  const useCurves = hasNonDefaultCurves(adj.curves);
  if (useLevels || useCurves) {
    const levelsLut = useLevels && adj.levels ? buildLevelsLut(adj.levels) : null;
    const curvesLut = useCurves && adj.curves ? buildCurveLut(adj.curves) : null;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        let v = data[i + c];
        if (levelsLut) v = levelsLut[v];
        if (curvesLut) v = curvesLut[v];
        data[i + c] = v;
      }
    }
  }
  if ((adj.sharpen ?? 0) > 0 || (adj.denoise ?? 0) > 0) {
    applySharpenAndDenoise(data, width, height, adj.sharpen ?? 0, adj.denoise ?? 0);
  }
  ctx.putImageData(frame, 0, 0);
}

function drawStrokesLayer(
  ctx: CanvasRenderingContext2D,
  strokes: BrushStroke[],
  width: number,
  height: number,
  scratch?: HTMLCanvasElement,
) {
  if (!strokes.length) return;
  const off = scratch ?? document.createElement("canvas");
  if (off.width !== width || off.height !== height) {
    off.width = width;
    off.height = height;
  }
  const sctx = off.getContext("2d");
  if (!sctx) return;
  sctx.clearRect(0, 0, width, height);
  const maxDim = Math.max(width, height);

  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    const pxSize = Math.max(1, stroke.size * maxDim);
    const softness = clampNum((100 - stroke.hardness) / 100, 0, 1);
    sctx.save();
    sctx.globalCompositeOperation = stroke.mode === "eraser" ? "destination-out" : "source-over";
    sctx.globalAlpha = clampNum(stroke.opacity / 100, 0.01, 1);
    sctx.lineCap = "round";
    sctx.lineJoin = "round";
    sctx.lineWidth = pxSize;
    sctx.strokeStyle = stroke.mode === "eraser" ? "#000000" : stroke.color;
    sctx.fillStyle = stroke.mode === "eraser" ? "#000000" : stroke.color;
    if (softness > 0.05) {
      sctx.shadowColor = stroke.mode === "eraser" ? "#000000" : stroke.color;
      sctx.shadowBlur = pxSize * softness * 0.55;
    }

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      sctx.beginPath();
      sctx.arc(p.x * width, p.y * height, pxSize / 2, 0, Math.PI * 2);
      sctx.fill();
    } else {
      sctx.beginPath();
      sctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        const midX = ((prev.x + curr.x) / 2) * width;
        const midY = ((prev.y + curr.y) / 2) * height;
        sctx.quadraticCurveTo(prev.x * width, prev.y * height, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      sctx.lineTo(last.x * width, last.y * height);
      sctx.stroke();
    }
    sctx.restore();
  }
  ctx.drawImage(off, 0, 0);
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, shape: ShapeLayerData, width: number, height: number) {
  const w = shape.width * width;
  const h = shape.height * height;
  const x = -w / 2;
  const y = -h / 2;
  ctx.beginPath();
  if (shape.variant === "ellipse") {
    ctx.ellipse(0, 0, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
  } else if (shape.variant === "line") {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w, 0);
  } else if (shape.variant === "rounded") {
    const r = Math.min(shape.radius * (width / 1000), Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.roundRect(x, y, w, h, Math.max(0, r));
  } else {
    ctx.rect(x, y, w, h);
  }
  if (shape.fillEnabled && shape.variant !== "line") {
    ctx.fillStyle = shape.fill;
    ctx.fill();
  }
  if (shape.strokeWidth > 0) {
    ctx.strokeStyle = shape.stroke;
    ctx.lineWidth = Math.max(1, shape.strokeWidth * (width / 1000));
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

function drawTextLayer(ctx: CanvasRenderingContext2D, text: TextLayerData, height: number) {
  const px = Math.max(10, Math.round((text.fontSize * height) / 1000));
  ctx.font = `${text.fontWeight} ${px}px ${text.fontFamily}`;
  ctx.fillStyle = text.color;
  ctx.textAlign = text.align;
  ctx.textBaseline = "middle";
  if (text.shadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = Math.max(4, px * 0.16);
    ctx.shadowOffsetY = Math.max(2, px * 0.06);
  }
  const lines = text.content.split("\n");
  const lineHeight = px * 1.18;
  const startY = -((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, 0, startY + i * lineHeight);
  });
}

export function renderPhotoDocument(
  canvas: HTMLCanvasElement,
  doc: PhotoDocument,
  options: { limit?: number; showOriginal?: boolean; activeStroke?: { layerId: string; stroke: BrushStroke } } = {},
) {
  const { limit = Infinity, showOriginal = false, activeStroke } = options;
  const effDoc = showOriginal
    ? { ...doc, adjustments: neutralAdjustments }
    : doc;
  const { width, height } = photoDimensions(effDoc);
  const scale = Math.min(1, limit / Math.max(width, height));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));
  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("A 2D canvas could not be opened.");
  ctx.clearRect(0, 0, outW, outH);
  if (doc.backgroundColor) {
    ctx.fillStyle = doc.backgroundColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  const adj = effDoc.adjustments;
  const cssFilters = [
    `brightness(${2 ** (adj.exposure / 100)})`,
    `contrast(${Math.max(0, 1 + adj.contrast / 125)})`,
    `saturate(${Math.max(0, 1 + adj.saturation / 100)})`,
    adj.hue ? `hue-rotate(${adj.hue}deg)` : "",
    adj.blur > 0 ? `blur(${(adj.blur * scale * 0.25).toFixed(2)}px)` : "",
    adj.grayscale ? "grayscale(1)" : "",
    adj.invert ? "invert(1)" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const scratch = document.createElement("canvas");

  for (const layer of doc.layers) {
    if (!layer.visible && !(showOriginal && layer.kind === "background")) continue;
    if (showOriginal && layer.kind !== "background") continue;

    ctx.save();
    ctx.globalAlpha = clampNum(layer.opacity / 100, 0, 1);
    ctx.globalCompositeOperation = layer.blendMode;

    if (layer.kind === "background" && doc.baseImage) {
      const tr = doc.transform;
      const rad = (tr.turns * Math.PI) / 2 + (tr.straighten * Math.PI) / 180;
      const straightenBoost = tr.straighten ? 1 + Math.abs(Math.sin((tr.straighten * Math.PI) / 180)) * 0.65 : 1;
      ctx.translate(outW / 2 + layer.x * outW, outH / 2 + layer.y * outH);
      ctx.scale(
        (tr.flipX ? -scale : scale) * layer.scale * straightenBoost,
        (tr.flipY ? -scale : scale) * layer.scale * straightenBoost,
      );
      ctx.rotate(rad + (layer.rotation * Math.PI) / 180);
      ctx.filter = cssFilters || "none";
      ctx.drawImage(doc.baseImage, -doc.baseImage.naturalWidth / 2, -doc.baseImage.naturalHeight / 2);
      ctx.restore();

      if (!showOriginal && hasPixelAdjustments(adj)) {
        applyPixelAdjustments(ctx, outW, outH, adj);
      }
      if (!showOriginal && adj.vignette > 0) {
        ctx.save();
        const grad = ctx.createRadialGradient(
          outW / 2,
          outH / 2,
          Math.min(outW, outH) * 0.28,
          outW / 2,
          outH / 2,
          Math.hypot(outW, outH) * 0.56,
        );
        grad.addColorStop(0, "rgba(0, 0, 0, 0)");
        grad.addColorStop(1, `rgba(0, 0, 0, ${(adj.vignette / 100) * 0.85})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, outW, outH);
        ctx.restore();
      }
      continue;
    }

    if (layer.kind === "group") {
      ctx.restore();
      continue;
    }
    if (layer.groupId) {
      const parentGroup = doc.layers.find((g) => g.id === layer.groupId && g.kind === "group");
      if (parentGroup) {
        if (!parentGroup.visible) {
          ctx.restore();
          continue;
        }
        ctx.globalAlpha *= clampNum(parentGroup.opacity, 0, 100) / 100;
      }
    }
    if (layer.kind === "gradient" && layer.gradient) {
      const g = layer.gradient;
      const grad =
        g.kind === "radial"
          ? ctx.createRadialGradient(
              g.x0 * outW,
              g.y0 * outH,
              0,
              g.x0 * outW,
              g.y0 * outH,
              Math.max(10, Math.hypot((g.x1 - g.x0) * outW, (g.y1 - g.y0) * outH)),
            )
          : ctx.createLinearGradient(g.x0 * outW, g.y0 * outH, g.x1 * outW, g.y1 * outH);
      grad.addColorStop(0, g.startColor);
      grad.addColorStop(1, g.endTransparent ? "rgba(0,0,0,0)" : g.endColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
      ctx.restore();
      continue;
    }
        if (layer.kind === "paint") {
      const strokes =
        activeStroke && activeStroke.layerId === layer.id
          ? [...(layer.strokes ?? []), activeStroke.stroke]
          : (layer.strokes ?? []);
      if (layer.x || layer.y || layer.scale !== 1 || layer.rotation) {
        ctx.translate(outW / 2 + layer.x * outW, outH / 2 + layer.y * outH);
        ctx.rotate((layer.rotation * Math.PI) / 180);
        ctx.scale(layer.scale, layer.scale);
        ctx.translate(-outW / 2, -outH / 2);
      }
      drawStrokesLayer(ctx, strokes, outW, outH, scratch);
      ctx.restore();
      continue;
    }

    ctx.translate(outW / 2 + layer.x * outW, outH / 2 + layer.y * outH);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.scale(layer.scale, layer.scale);

    if (layer.kind === "text" && layer.text) {
      drawTextLayer(ctx, layer.text, outH);
    } else if (layer.kind === "shape" && layer.shape) {
      drawShapeLayer(ctx, layer.shape, outW, outH);
    } else if (layer.kind === "image" && layer.image) {
      const img = layer.image.element;
      const fit = Math.min(outW / Math.max(1, img.naturalWidth), outH / Math.max(1, img.naturalHeight));
      const dw = img.naturalWidth * fit;
      const dh = img.naturalHeight * fit;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    }

    ctx.restore();
  }
}

export function computeHistogram(canvas: HTMLCanvasElement, bins = 64): HistogramData {
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const luma = new Array<number>(bins).fill(0);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return { r, g, b, luma };

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const step = Math.max(1, Math.floor((canvas.width * canvas.height) / 18000)) * 4;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] === 0) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv);
    r[Math.min(bins - 1, Math.floor((rv * bins) / 256))]++;
    g[Math.min(bins - 1, Math.floor((gv * bins) / 256))]++;
    b[Math.min(bins - 1, Math.floor((bv * bins) / 256))]++;
    luma[Math.min(bins - 1, Math.floor((lv * bins) / 256))]++;
  }
  const peak = Math.max(1, ...r, ...g, ...b, ...luma);
  return {
    r: r.map((v) => v / peak),
    g: g.map((v) => v / peak),
    b: b.map((v) => v / peak),
    luma: luma.map((v) => v / peak),
  };
}

export function samplePixelHex(canvas: HTMLCanvasElement, normX: number, normY: number): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return null;
  const px = clampNum(Math.floor(normX * canvas.width), 0, canvas.width - 1);
  const py = clampNum(Math.floor(normY * canvas.height), 0, canvas.height - 1);
  const [r, g, b] = ctx.getImageData(px, py, 1, 1).data;
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function createCustomDocument(
  width: number,
  height: number,
  name = "Untitled canvas",
  backgroundColor: string | null = null,
): PhotoDocument {
  const doc = createBlankDocument(
    clampNum(Math.round(width), 16, 8192),
    clampNum(Math.round(height), 16, 8192),
    name,
  );
  return { ...doc, backgroundColor, guides: [] };
}

export function createGroupLayer(name = "Group"): PhotoLayer {
  return {
    id: photoUid("grp"),
    name,
    kind: "group",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "source-over",
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    collapsed: false,
  };
}

export function createGradientLayer(gradient: GradientSpec, name = "Gradient"): PhotoLayer {
  return {
    id: photoUid("grad"),
    name,
    kind: "gradient",
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: "source-over",
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    gradient,
  };
}

export function moveLayerToIndex(doc: PhotoDocument, fromIndex: number, toIndex: number): PhotoDocument {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.layers.length ||
    toIndex >= doc.layers.length
  ) {
    return doc;
  }
  const layers = [...doc.layers];
  const [moved] = layers.splice(fromIndex, 1);
  layers.splice(toIndex, 0, moved);
  return { ...doc, layers };
}

export function toggleGroupCollapsed(doc: PhotoDocument, groupId: string): PhotoDocument {
  return {
    ...doc,
    layers: doc.layers.map((l) => (l.id === groupId && l.kind === "group" ? { ...l, collapsed: !l.collapsed } : l)),
  };
}

export function assignLayerToGroup(doc: PhotoDocument, layerId: string, groupId?: string): PhotoDocument {
  return {
    ...doc,
    layers: doc.layers.map((l) => (l.id === layerId && l.kind !== "group" ? { ...l, groupId } : l)),
  };
}

export function mergeLayerDownDoc(
  doc: PhotoDocument,
  layerId: string,
  mergedImage: HTMLImageElement,
  mergedSource?: PhotoImageSource,
): PhotoDocument {
  const idx = doc.layers.findIndex((l) => l.id === layerId);
  if (idx <= 0) return doc;
  const below = doc.layers[idx - 1];
  const mergedLayer: PhotoLayer = {
    ...below,
    id: photoUid("mrg"),
    name: `${below.name} (Merged)`,
    kind: "image",
    opacity: 100,
    blendMode: "source-over",
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    strokes: undefined,
    text: undefined,
    shape: undefined,
    gradient: undefined,
    image: { element: mergedImage, name: `${below.name}.png`, source: mergedSource },
  };
  const layers = [...doc.layers];
  layers.splice(idx - 1, 2, mergedLayer);
  return { ...doc, layers, activeLayerId: mergedLayer.id };
}

export function flattenPhotoDocument(
  doc: PhotoDocument,
  flattenedImage: HTMLImageElement,
  flattenedSource?: PhotoImageSource,
): PhotoDocument {
  const bgId = photoUid("bg");
  return {
    ...doc,
    baseImage: flattenedImage,
    baseImageSource: flattenedSource,
    adjustments: { ...neutralAdjustments },
    transform: { ...neutralTransform },
    layers: [
      {
        id: bgId,
        name: "Flattened",
        kind: "background",
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: "source-over",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    ],
    activeLayerId: bgId,
  };
}

export function resizeDocumentDimensions(
  doc: PhotoDocument,
  newWidth: number,
  newHeight: number,
): PhotoDocument {
  return {
    ...doc,
    width: clampNum(Math.round(newWidth), 16, 8192),
    height: clampNum(Math.round(newHeight), 16, 8192),
  };
}

export function resizeCanvasWithAnchor(
  doc: PhotoDocument,
  newWidth: number,
  newHeight: number,
  anchor: Anchor9,
  backgroundColor: string | null = doc.backgroundColor ?? null,
): PhotoDocument {
  const w = clampNum(Math.round(newWidth), 16, 8192);
  const h = clampNum(Math.round(newHeight), 16, 8192);
  const { dx, dy } = anchorOffsets(doc.width, doc.height, w, h, anchor);
  const normDx = dx / w;
  const normDy = dy / h;
  return {
    ...doc,
    width: w,
    height: h,
    backgroundColor,
    layers: doc.layers.map((l) => ({
      ...l,
      x: l.x + normDx,
      y: l.y + normDy,
    })),
  };
}

export const PHOTO_PROJECT_FORMAT = "cutlane-photo";
export const PHOTO_PROJECT_VERSION = 2;
export const PHOTO_PROJECT_EXTENSION = ".clphoto";

export type PhotoProjectAsset = {
  mimeType: string;
  base64: string;
};

export type SerializedPhotoLayer = Omit<PhotoLayer, "image"> & {
  image?: { name: string; assetId: string };
};

export type PhotoProjectFile = {
  format: typeof PHOTO_PROJECT_FORMAT;
  formatVersion: typeof PHOTO_PROJECT_VERSION;
  name: string;
  width: number;
  height: number;
  baseImageAssetId?: string;
  adjustments: PhotoAdjustments;
  transform: PhotoTransform;
  layers: SerializedPhotoLayer[];
  activeLayerId: string;
  backgroundColor?: string | null;
  guides?: PhotoGuide[];
  assets: Record<string, PhotoProjectAsset>;
};

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString("base64");
}

export function base64ToBytes(base64: string): Uint8Array {
  if (typeof atob === "function") {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(base64, "base64"));
}

export function createImageSource(
  bytes: Uint8Array,
  mimeType = "image/png",
  id = photoUid("asset"),
): PhotoImageSource {
  return {
    id,
    mimeType: mimeType || "image/png",
    base64: bytesToBase64(bytes),
  };
}

export function serializePhotoProject(doc: PhotoDocument): string {
  const assets: Record<string, PhotoProjectAsset> = {};
  const registerAsset = (source: PhotoImageSource | undefined, label: string): string => {
    if (!source || !source.id || !source.base64) {
      throw new Error(`Missing original image bytes for ${label}. Re-import the image to save.`);
    }
    if (!assets[source.id]) {
      assets[source.id] = {
        mimeType: source.mimeType || "image/png",
        base64: source.base64,
      };
    }
    return source.id;
  };

  let baseImageAssetId: string | undefined;
  if (doc.baseImage || doc.baseImageSource) {
    baseImageAssetId = registerAsset(doc.baseImageSource, "background image");
  }

  const layers: SerializedPhotoLayer[] = doc.layers.map((layer) => {
    const base: SerializedPhotoLayer = {
      id: layer.id,
      name: layer.name,
      kind: layer.kind,
      visible: layer.visible,
      locked: layer.locked,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      x: layer.x,
      y: layer.y,
      scale: layer.scale,
      rotation: layer.rotation,
    };
    if (layer.strokes) {
      base.strokes = layer.strokes.map((s) => ({
        ...s,
        points: s.points.map((pt) => ({ x: pt.x, y: pt.y })),
      }));
    }
    if (layer.text) base.text = { ...layer.text };
    if (layer.shape) base.shape = { ...layer.shape };
    if (layer.kind === "gradient" && layer.gradient) {
      base.gradient = { ...layer.gradient };
    }
    if (layer.groupId) base.groupId = layer.groupId;
    if (layer.collapsed !== undefined) base.collapsed = layer.collapsed;
    if (layer.maskDataUrl) base.maskDataUrl = layer.maskDataUrl;
    if (layer.maskEnabled !== undefined) base.maskEnabled = layer.maskEnabled;
    if (layer.kind === "image" && layer.image) {
      const assetId = registerAsset(layer.image.source, `layer "${layer.name}"`);
      base.image = { name: layer.image.name, assetId };
    }
    return base;
  });

  const payload: PhotoProjectFile = {
    format: PHOTO_PROJECT_FORMAT,
    formatVersion: PHOTO_PROJECT_VERSION,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    ...(baseImageAssetId ? { baseImageAssetId } : {}),
    adjustments: { ...doc.adjustments },
    transform: { ...doc.transform },
    layers,
    activeLayerId: doc.activeLayerId,
    backgroundColor: doc.backgroundColor ?? null,
    guides: doc.guides ? doc.guides.map((g) => ({ ...g })) : [],
    assets,
  };

  return JSON.stringify(payload, null, 2);
}

const validBlendModes = new Set<string>(Object.keys(blendModeLabels));
const validLayerKinds = new Set<string>(["background", "paint", "text", "shape", "image", "group", "gradient"]);
const validShapeVariants = new Set<string>(["rect", "ellipse", "rounded", "line"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function parsePhotoProject(raw: string): PhotoProjectFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("This photo project file is damaged or not valid JSON.");
  }
  if (!isRecord(parsed)) {
    throw new Error("This photo project file is damaged.");
  }
  if (parsed.format !== PHOTO_PROJECT_FORMAT) {
    throw new Error("This file is not a Cutlane photo project (.clphoto).");
  }
  if (typeof parsed.formatVersion !== "number" || !Number.isInteger(parsed.formatVersion) || parsed.formatVersion < 1) {
    throw new Error("This photo project has an invalid format version.");
  }
  if (parsed.formatVersion > PHOTO_PROJECT_VERSION) {
    throw new Error(
      `This photo project uses format version ${parsed.formatVersion}, which is newer than this version of Cutlane supports.`,
    );
  }
  if (typeof parsed.name !== "string" || !parsed.name.trim()) {
    throw new Error("This photo project is missing a document name.");
  }
  const width = parsed.width;
  const height = parsed.height;
  if (typeof width !== "number" || !Number.isFinite(width) || width <= 0 || typeof height !== "number" || !Number.isFinite(height) || height <= 0) {
    throw new Error("This photo project has invalid canvas dimensions.");
  }
  if (!isRecord(parsed.adjustments) || !isRecord(parsed.transform) || !Array.isArray(parsed.layers) || parsed.layers.length === 0) {
    throw new Error("This photo project is missing required document data.");
  }
  if (!isRecord(parsed.assets)) {
    throw new Error("This photo project is missing its embedded assets table.");
  }

  const assets: Record<string, PhotoProjectAsset> = {};
  for (const [assetId, entry] of Object.entries(parsed.assets)) {
    if (!isRecord(entry) || typeof entry.mimeType !== "string" || !entry.mimeType || typeof entry.base64 !== "string" || !entry.base64) {
      throw new Error(`Embedded image asset "${assetId}" is damaged.`);
    }
    assets[assetId] = { mimeType: entry.mimeType, base64: entry.base64 };
  }

  let baseImageAssetId: string | undefined;
  if (parsed.baseImageAssetId !== undefined) {
    if (typeof parsed.baseImageAssetId !== "string" || !assets[parsed.baseImageAssetId]) {
      throw new Error("The background image asset referenced by this photo project is missing.");
    }
    baseImageAssetId = parsed.baseImageAssetId;
  }

  const adjRaw = parsed.adjustments;
  const adjustments: PhotoAdjustments = {
    exposure: asFiniteNumber(adjRaw.exposure, neutralAdjustments.exposure),
    contrast: asFiniteNumber(adjRaw.contrast, neutralAdjustments.contrast),
    highlights: asFiniteNumber(adjRaw.highlights, neutralAdjustments.highlights),
    shadows: asFiniteNumber(adjRaw.shadows, neutralAdjustments.shadows),
    whites: asFiniteNumber(adjRaw.whites, neutralAdjustments.whites),
    blacks: asFiniteNumber(adjRaw.blacks, neutralAdjustments.blacks),
    warmth: asFiniteNumber(adjRaw.warmth, neutralAdjustments.warmth),
    tint: asFiniteNumber(adjRaw.tint, neutralAdjustments.tint),
    vibrance: asFiniteNumber(adjRaw.vibrance, neutralAdjustments.vibrance),
    saturation: asFiniteNumber(adjRaw.saturation, neutralAdjustments.saturation),
    hue: asFiniteNumber(adjRaw.hue, neutralAdjustments.hue),
    clarity: asFiniteNumber(adjRaw.clarity, neutralAdjustments.clarity),
    vignette: asFiniteNumber(adjRaw.vignette, neutralAdjustments.vignette),
    grain: asFiniteNumber(adjRaw.grain, neutralAdjustments.grain),
    blur: asFiniteNumber(adjRaw.blur, neutralAdjustments.blur),
    grayscale: typeof adjRaw.grayscale === "boolean" ? adjRaw.grayscale : neutralAdjustments.grayscale,
    invert: typeof adjRaw.invert === "boolean" ? adjRaw.invert : neutralAdjustments.invert,
    sharpen: asFiniteNumber(adjRaw.sharpen, 0),
    denoise: asFiniteNumber(adjRaw.denoise, 0),
    levels: isRecord(adjRaw.levels)
      ? {
          black: asFiniteNumber(adjRaw.levels.black, 0),
          gamma: asFiniteNumber(adjRaw.levels.gamma, 1),
          white: asFiniteNumber(adjRaw.levels.white, 255),
        }
      : { ...defaultLevels },
    curves: Array.isArray(adjRaw.curves)
      ? adjRaw.curves
          .filter(isRecord)
          .map((pt) => ({ x: asFiniteNumber(pt.x, 0), y: asFiniteNumber(pt.y, 0) }))
      : defaultCurvePoints.map((p) => ({ ...p })),
  };

  const trRaw = parsed.transform;
  const transform: PhotoTransform = {
    turns: asFiniteNumber(trRaw.turns, neutralTransform.turns),
    straighten: asFiniteNumber(trRaw.straighten, neutralTransform.straighten),
    flipX: typeof trRaw.flipX === "boolean" ? trRaw.flipX : neutralTransform.flipX,
    flipY: typeof trRaw.flipY === "boolean" ? trRaw.flipY : neutralTransform.flipY,
    ratio: asFiniteNumber(trRaw.ratio, neutralTransform.ratio),
    ...(isRecord(trRaw.freeCrop)
      ? {
          freeCrop: {
            x: asFiniteNumber(trRaw.freeCrop.x, 0),
            y: asFiniteNumber(trRaw.freeCrop.y, 0),
            w: asFiniteNumber(trRaw.freeCrop.w, 1),
            h: asFiniteNumber(trRaw.freeCrop.h, 1),
          },
        }
      : trRaw.freeCrop === null
        ? { freeCrop: null }
        : {}),
    ...(typeof trRaw.perspectiveX === "number" ? { perspectiveX: asFiniteNumber(trRaw.perspectiveX, 0) } : {}),
    ...(typeof trRaw.perspectiveY === "number" ? { perspectiveY: asFiniteNumber(trRaw.perspectiveY, 0) } : {}),
  };

  const layers: SerializedPhotoLayer[] = parsed.layers.map((rawLayer, idx) => {
    if (!isRecord(rawLayer)) {
      throw new Error(`Layer ${idx + 1} is damaged.`);
    }
    if (typeof rawLayer.id !== "string" || !rawLayer.id || typeof rawLayer.name !== "string") {
      throw new Error(`Layer ${idx + 1} is missing an id or name.`);
    }
    if (typeof rawLayer.kind !== "string" || !validLayerKinds.has(rawLayer.kind)) {
      throw new Error(`Layer "${rawLayer.name}" has an unsupported kind.`);
    }
    const kind = rawLayer.kind as LayerKind;
    const blendMode =
      typeof rawLayer.blendMode === "string" && validBlendModes.has(rawLayer.blendMode)
        ? (rawLayer.blendMode as BlendMode)
        : "source-over";

    const layer: SerializedPhotoLayer = {
      id: rawLayer.id,
      name: rawLayer.name,
      kind,
      visible: typeof rawLayer.visible === "boolean" ? rawLayer.visible : true,
      locked: typeof rawLayer.locked === "boolean" ? rawLayer.locked : false,
      opacity: clampNum(asFiniteNumber(rawLayer.opacity, 100), 0, 100),
      blendMode,
      x: asFiniteNumber(rawLayer.x, 0),
      y: asFiniteNumber(rawLayer.y, 0),
      scale: clampNum(asFiniteNumber(rawLayer.scale, 1), 0.1, 4),
      rotation: asFiniteNumber(rawLayer.rotation, 0),
    };

    if (kind === "paint") {
      if (!Array.isArray(rawLayer.strokes)) {
        throw new Error(`Paint layer "${rawLayer.name}" is missing stroke data.`);
      }
      layer.strokes = rawLayer.strokes.map((st, sIdx) => {
        if (!isRecord(st) || !Array.isArray(st.points)) {
          throw new Error(`Stroke ${sIdx + 1} on layer "${rawLayer.name}" is damaged.`);
        }
        return {
          id: typeof st.id === "string" && st.id ? st.id : photoUid("st"),
          mode: st.mode === "eraser" ? "eraser" : "brush",
          color: typeof st.color === "string" ? st.color : "#eef2f6",
          size: clampNum(asFiniteNumber(st.size, 0.02), 0.001, 0.25),
          hardness: clampNum(asFiniteNumber(st.hardness, 75), 0, 100),
          opacity: clampNum(asFiniteNumber(st.opacity, 100), 0, 100),
          points: st.points.map((pt) => {
            if (!isRecord(pt) || typeof pt.x !== "number" || typeof pt.y !== "number") {
              throw new Error(`Stroke point on layer "${rawLayer.name}" is damaged.`);
            }
            return { x: pt.x, y: pt.y };
          }),
        };
      });
    } else if (kind === "text") {
      if (!isRecord(rawLayer.text) || typeof rawLayer.text.content !== "string") {
        throw new Error(`Text layer "${rawLayer.name}" is missing text data.`);
      }
      const t = rawLayer.text;
      const content = rawLayer.text.content;
      layer.text = {
        content,
        fontFamily: typeof t.fontFamily === "string" ? t.fontFamily : '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
        fontSize: clampNum(asFiniteNumber(t.fontSize, 64), 8, 400),
        fontWeight: t.fontWeight === "400" || t.fontWeight === "600" || t.fontWeight === "700" ? t.fontWeight : "700",
        color: typeof t.color === "string" ? t.color : "#eef2f6",
        align: t.align === "left" || t.align === "right" || t.align === "center" ? t.align : "center",
        shadow: typeof t.shadow === "boolean" ? t.shadow : true,
      };
    } else if (kind === "shape") {
      if (!isRecord(rawLayer.shape) || typeof rawLayer.shape.variant !== "string" || !validShapeVariants.has(rawLayer.shape.variant)) {
        throw new Error(`Shape layer "${rawLayer.name}" is missing shape data.`);
      }
      const s = rawLayer.shape;
      layer.shape = {
        variant: s.variant as ShapeVariant,
        width: clampNum(asFiniteNumber(s.width, 0.28), 0.01, 2),
        height: clampNum(asFiniteNumber(s.height, 0.2), 0.005, 2),
        fill: typeof s.fill === "string" ? s.fill : "#4f8cff",
        fillEnabled: typeof s.fillEnabled === "boolean" ? s.fillEnabled : true,
        stroke: typeof s.stroke === "string" ? s.stroke : "#eef2f6",
        strokeWidth: clampNum(asFiniteNumber(s.strokeWidth, 4), 0, 100),
        radius: clampNum(asFiniteNumber(s.radius, 18), 0, 200),
      };
    } else if (kind === "image") {
      if (!isRecord(rawLayer.image) || typeof rawLayer.image.assetId !== "string" || !assets[rawLayer.image.assetId]) {
        throw new Error(`Image layer "${rawLayer.name}" references a missing image asset.`);
      }
      layer.image = {
        name: typeof rawLayer.image.name === "string" ? rawLayer.image.name : layer.name,
        assetId: rawLayer.image.assetId,
      };
    }

    return layer;
  });

  const activeLayerId =
    typeof parsed.activeLayerId === "string" && layers.some((l) => l.id === parsed.activeLayerId)
      ? parsed.activeLayerId
      : layers[layers.length - 1].id;

  return {
    format: PHOTO_PROJECT_FORMAT,
    formatVersion: PHOTO_PROJECT_VERSION,
    name: parsed.name,
    width,
    height,
    ...(baseImageAssetId ? { baseImageAssetId } : {}),
    adjustments,
    transform,
    layers,
    activeLayerId,
    backgroundColor: typeof parsed.backgroundColor === "string" ? parsed.backgroundColor : null,
    guides: Array.isArray(parsed.guides) ? parsed.guides.filter(isRecord).map((g) => ({ id: typeof g.id === "string" ? g.id : photoUid("g"), axis: g.axis === "v" ? "v" : "h", position: asFiniteNumber(g.position, 0) })) : [],
    assets,
  };
}

export async function hydratePhotoProject(
  project: PhotoProjectFile,
  decodeImage: (asset: PhotoImageSource) => Promise<HTMLImageElement>,
): Promise<PhotoDocument> {
  const decodedCache = new Map<string, Promise<HTMLImageElement>>();
  const loadAsset = (assetId: string): { source: PhotoImageSource; promise: Promise<HTMLImageElement> } => {
    const raw = project.assets[assetId];
    if (!raw) {
      throw new Error(`Missing embedded image asset "${assetId}".`);
    }
    const source: PhotoImageSource = { id: assetId, mimeType: raw.mimeType, base64: raw.base64 };
    let promise = decodedCache.get(assetId);
    if (!promise) {
      promise = decodeImage(source);
      decodedCache.set(assetId, promise);
    }
    return { source, promise };
  };

  let baseImage: HTMLImageElement | undefined;
  let baseImageSource: PhotoImageSource | undefined;
  if (project.baseImageAssetId) {
    const loaded = loadAsset(project.baseImageAssetId);
    baseImageSource = loaded.source;
    baseImage = await loaded.promise;
  }

  const layers: PhotoLayer[] = await Promise.all(
    project.layers.map(async (layer) => {
      const { image: serializedImage, ...rest } = layer;
      const hydrated: PhotoLayer = {
        ...rest,
        ...(layer.strokes ? { strokes: layer.strokes.map((s) => ({ ...s, points: s.points.map((pt) => ({ ...pt })) })) } : {}),
        ...(layer.text ? { text: { ...layer.text } } : {}),
        ...(layer.shape ? { shape: { ...layer.shape } } : {}),
      };
      if (layer.kind === "gradient" && layer.gradient) {
        hydrated.gradient = { ...layer.gradient };
      }
      if (layer.kind === "image" && serializedImage) {
        const loaded = loadAsset(serializedImage.assetId);
        hydrated.image = {
          element: await loaded.promise,
          name: serializedImage.name,
          source: loaded.source,
        };
      }
      return hydrated;
    }),
  );

  return {
    name: project.name,
    width: project.width,
    height: project.height,
    ...(baseImage ? { baseImage } : {}),
    ...(baseImageSource ? { baseImageSource } : {}),
    adjustments: { ...project.adjustments },
    transform: { ...project.transform },
    layers,
    activeLayerId: project.activeLayerId,
    backgroundColor: project.backgroundColor ?? null,
    guides: project.guides ? project.guides.map((g) => ({ ...g })) : [],
  };
}
