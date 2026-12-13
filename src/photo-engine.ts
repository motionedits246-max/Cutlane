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
};

export const neutralTransform: PhotoTransform = {
  turns: 0,
  straighten: 0,
  flipX: false,
  flipY: false,
  ratio: 0,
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

export type LayerKind = "background" | "paint" | "text" | "shape" | "image";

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
  image?: { element: HTMLImageElement; name: string };
};

export type PhotoDocument = {
  name: string;
  width: number;
  height: number;
  baseImage?: HTMLImageElement;
  adjustments: PhotoAdjustments;
  transform: PhotoTransform;
  layers: PhotoLayer[];
  activeLayerId: string;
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

export function createDocumentFromImage(image: HTMLImageElement, name: string): PhotoDocument {
  const bgId = photoUid("bg");
  return {
    name,
    width: image.naturalWidth || 1280,
    height: image.naturalHeight || 720,
    baseImage: image,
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

export function createImageLayer(element: HTMLImageElement, name: string): PhotoLayer {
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
    image: { element, name },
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
  const width = quarterTurn ? doc.height : doc.width;
  const height = quarterTurn ? doc.width : doc.height;
  const ratio = doc.transform.ratio;
  return {
    width: ratio ? Math.max(1, Math.min(width, Math.round(height * ratio))) : width,
    height: ratio ? Math.max(1, Math.min(height, Math.round(width / ratio))) : height,
  };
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
    adj.grain > 0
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
