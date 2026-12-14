export type Anchor9 = "tl" | "t" | "tr" | "l" | "c" | "r" | "bl" | "b" | "br";
export type ResampleQuality = "low" | "medium" | "high";

export interface CanvasPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: "hd", label: "HD 16:9 (1920 × 1080)", width: 1920, height: 1080 },
  { id: "uhd", label: "4K UHD (3840 × 2160)", width: 3840, height: 2160 },
  { id: "square", label: "Square (1080 × 1080)", width: 1080, height: 1080 },
  { id: "portrait", label: "Portrait 4:5 (1080 × 1350)", width: 1080, height: 1350 },
  { id: "story", label: "Story 9:16 (1080 × 1920)", width: 1080, height: 1920 },
  { id: "canvas", label: "Default (1600 × 1000)", width: 1600, height: 1000 },
  { id: "a4", label: "A4 Print 300dpi (2480 × 3508)", width: 2480, height: 3508 },
];

export interface FreeCropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.05..1
  h: number; // 0.05..1
}

export interface LevelsConfig {
  black: number; // 0..120
  gamma: number; // 0.25..3.0 (default 1.0)
  white: number; // 135..255 (default 255)
}

export interface CurvePoint {
  x: number; // 0..255
  y: number; // 0..255
}

export interface PhotoGuide {
  id: string;
  axis: "h" | "v";
  position: number; // pixels in document space
}

export interface PhotoSelection {
  kind: "rect" | "ellipse" | "lasso" | "mask";
  rect: { x: number; y: number; w: number; h: number };
  points?: { x: number; y: number }[];
  mask?: Uint8Array;
  maskWidth?: number;
  maskHeight?: number;
  inverted?: boolean;
}

export interface GradientSpec {
  kind: "linear" | "radial";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  startColor: string;
  endColor: string;
  endTransparent: boolean;
}

export const defaultLevels: LevelsConfig = { black: 0, gamma: 1, white: 255 };
export const defaultCurvePoints: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 128, y: 128 },
  { x: 255, y: 255 },
];

export function computeExportDimensions(
  srcWidth: number,
  srcHeight: number,
  mode: "pixels" | "percent",
  targetWidth: number,
  targetHeight: number,
  percent: number,
  lockAspect: boolean,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(srcWidth));
  const safeH = Math.max(1, Math.round(srcHeight));
  if (mode === "percent") {
    const scale = Math.max(5, Math.min(400, percent)) / 100;
    return {
      width: Math.max(1, Math.round(safeW * scale)),
      height: Math.max(1, Math.round(safeH * scale)),
    };
  }
  const w = Math.max(1, Math.min(8192, Math.round(targetWidth || safeW)));
  if (lockAspect) {
    return { width: w, height: Math.max(1, Math.round((w * safeH) / safeW)) };
  }
  const h = Math.max(1, Math.min(8192, Math.round(targetHeight || safeH)));
  return { width: w, height: h };
}

export function anchorOffsets(
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
  anchor: Anchor9,
): { dx: number; dy: number } {
  const col = anchor.endsWith("l") ? 0 : anchor.endsWith("r") ? 2 : 1;
  const row = anchor.startsWith("t") ? 0 : anchor.startsWith("b") ? 2 : 1;
  const dx = col === 0 ? 0 : col === 2 ? newW - oldW : Math.round((newW - oldW) / 2);
  const dy = row === 0 ? 0 : row === 2 ? newH - oldH : Math.round((newH - oldH) / 2);
  return { dx, dy };
}

export function snapCoordinate(value: number, targets: number[], threshold = 8): number {
  let best = value;
  let bestDist = threshold + 0.001;
  for (const target of targets) {
    const d = Math.abs(value - target);
    if (d < bestDist) {
      bestDist = d;
      best = target;
    }
  }
  return best;
}

export function buildCurveLut(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const sorted = [...points].sort((a, b) => a.x - b.x);
  if (sorted.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  for (let x = 0; x < 256; x++) {
    if (x <= sorted[0].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(sorted[0].y)));
      continue;
    }
    const last = sorted[sorted.length - 1];
    if (x >= last.x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(last.y)));
      continue;
    }
    let idx = 0;
    while (idx < sorted.length - 2 && x > sorted[idx + 1].x) idx++;
    const p0 = sorted[idx];
    const p1 = sorted[idx + 1];
    const span = Math.max(1, p1.x - p0.x);
    const t = (x - p0.x) / span;
    // Smoothstep Hermite blend for natural tone curve
    const smooth = t * t * (3 - 2 * t);
    const y = p0.y + (p1.y - p0.y) * (0.5 * t + 0.5 * smooth);
    lut[x] = Math.max(0, Math.min(255, Math.round(y)));
  }
  return lut;
}

export function buildLevelsLut(levels: LevelsConfig): Uint8Array {
  const lut = new Uint8Array(256);
  const b = Math.max(0, Math.min(240, levels.black));
  const w = Math.max(b + 1, Math.min(255, levels.white));
  const invGamma = 1 / Math.max(0.2, Math.min(3.0, levels.gamma));
  const range = w - b;
  for (let i = 0; i < 256; i++) {
    const norm = Math.max(0, Math.min(1, (i - b) / range));
    lut[i] = Math.max(0, Math.min(255, Math.round(Math.pow(norm, invGamma) * 255)));
  }
  return lut;
}

export function applySharpenAndDenoise(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sharpenAmount: number,
  denoiseAmount: number,
): void {
  if ((sharpenAmount <= 0 && denoiseAmount <= 0) || width < 3 || height < 3) return;
  const src = new Uint8ClampedArray(data);

  if (denoiseAmount > 0) {
    const blend = Math.min(1, denoiseAmount / 100) * 0.7;
    const edgeThreshold = 34;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const cr = src[idx];
        const cg = src[idx + 1];
        const cb = src[idx + 2];
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nIdx = ((y + dy) * width + (x + dx)) * 4;
            const diff =
              Math.abs(src[nIdx] - cr) +
              Math.abs(src[nIdx + 1] - cg) +
              Math.abs(src[nIdx + 2] - cb);
            if (diff < edgeThreshold * 3) {
              const weight = 1 / (1 + diff / 24);
              sr += src[nIdx] * weight;
              sg += src[nIdx + 1] * weight;
              sb += src[nIdx + 2] * weight;
              wSum += weight;
            }
          }
        }
        if (wSum > 0) {
          data[idx] = Math.round(cr + (sr / wSum - cr) * blend);
          data[idx + 1] = Math.round(cg + (sg / wSum - cg) * blend);
          data[idx + 2] = Math.round(cb + (sb / wSum - cb) * blend);
        }
      }
    }
  }

  if (sharpenAmount > 0) {
    const base = denoiseAmount > 0 ? new Uint8ClampedArray(data) : src;
    const amount = (sharpenAmount / 100) * 1.4;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const up = ((y - 1) * width + x) * 4;
        const dn = ((y + 1) * width + x) * 4;
        const lf = (y * width + (x - 1)) * 4;
        const rt = (y * width + (x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const avg = (base[up + c] + base[dn + c] + base[lf + c] + base[rt + c]) * 0.25;
          const val = base[idx + c] + (base[idx + c] - avg) * amount;
          data[idx + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
        }
      }
    }
  }
}

export function computeAutoEnhance(data: Uint8ClampedArray): {
  exposure: number;
  contrast: number;
  shadows: number;
  highlights: number;
  vibrance: number;
} {
  let count = 0;
  let sumLum = 0;
  let low = 255;
  let high = 0;
  let sumSat = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 20) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    sumLum += lum;
    sumSat += maxC > 0 ? (maxC - minC) / maxC : 0;
    if (lum < low) low = lum;
    if (lum > high) high = lum;
    count++;
  }
  if (!count) return { exposure: 0, contrast: 0, shadows: 0, highlights: 0, vibrance: 0 };
  const avgLum = sumLum / count;
  const avgSat = sumSat / count;
  const span = Math.max(20, high - low);
  const exposure = Math.max(-35, Math.min(35, Math.round(((128 - avgLum) / 128) * 32)));
  const contrast = Math.max(0, Math.min(35, Math.round(((220 - span) / 220) * 32)));
  const shadows = low > 18 ? 0 : Math.min(25, Math.round((24 - low) * 0.8));
  const highlights = high > 240 ? -12 : 0;
  const vibrance = avgSat < 0.35 ? Math.round((0.35 - avgSat) * 65) : 6;
  return { exposure, contrast, shadows, highlights, vibrance };
}

export function computeAutoWhiteBalance(data: Uint8ClampedArray): { warmth: number; tint: number } {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 20) continue;
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
    count++;
  }
  if (!count) return { warmth: 0, tint: 0 };
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const gray = (avgR + avgG + avgB) / 3;
  const warmth = Math.max(-50, Math.min(50, Math.round(((avgB - avgR) / Math.max(1, gray)) * 70)));
  const tint = Math.max(-40, Math.min(40, Math.round(((avgG - gray) / Math.max(1, gray)) * 85)));
  return { warmth, tint };
}

export function pointInSelection(sel: PhotoSelection | null | undefined, x: number, y: number): boolean {
  if (!sel) return true;
  let inside = false;
  if (sel.kind === "rect") {
    inside = x >= sel.rect.x && x <= sel.rect.x + sel.rect.w && y >= sel.rect.y && y <= sel.rect.y + sel.rect.h;
  } else if (sel.kind === "ellipse") {
    const cx = sel.rect.x + sel.rect.w / 2;
    const cy = sel.rect.y + sel.rect.h / 2;
    const rx = Math.max(1, sel.rect.w / 2);
    const ry = Math.max(1, sel.rect.h / 2);
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    inside = nx * nx + ny * ny <= 1;
  } else if (sel.kind === "lasso" && sel.points && sel.points.length >= 3) {
    const pts = sel.points;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y;
      const xj = pts[j].x, yj = pts[j].y;
      const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-6) + xi;
      if (intersect) inside = !inside;
    }
  } else if (sel.kind === "mask" && sel.mask && sel.maskWidth && sel.maskHeight) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px >= 0 && py >= 0 && px < sel.maskWidth && py < sel.maskHeight) {
      inside = sel.mask[py * sel.maskWidth + px] > 0;
    }
  }
  return sel.inverted ? !inside : inside;
}

export function magicWandSelect(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance = 32,
): PhotoSelection {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  const mask = new Uint8Array(width * height);
  const visited = new Uint8Array(width * height);
  const baseIdx = (sy * width + sx) * 4;
  const br = data[baseIdx], bg = data[baseIdx + 1], bb = data[baseIdx + 2], ba = data[baseIdx + 3];
  const tolSq = tolerance * tolerance * 3;

  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const startPos = sy * width + sx;
  queue[tail++] = startPos;
  visited[startPos] = 1;

  let minX = sx, maxX = sx, minY = sy, maxY = sy;

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    const idx = pos * 4;
    const dr = data[idx] - br;
    const dg = data[idx + 1] - bg;
    const db = data[idx + 2] - bb;
    const da = data[idx + 3] - ba;
    if (dr * dr + dg * dg + db * db + da * da * 0.5 > tolSq) continue;

    mask[pos] = 255;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    if (x > 0 && !visited[pos - 1]) { visited[pos - 1] = 1; queue[tail++] = pos - 1; }
    if (x < width - 1 && !visited[pos + 1]) { visited[pos + 1] = 1; queue[tail++] = pos + 1; }
    if (y > 0 && !visited[pos - width]) { visited[pos - width] = 1; queue[tail++] = pos - width; }
    if (y < height - 1 && !visited[pos + width]) { visited[pos + width] = 1; queue[tail++] = pos + width; }
  }

  return {
    kind: "mask",
    rect: { x: minX, y: minY, w: Math.max(1, maxX - minX + 1), h: Math.max(1, maxY - minY + 1) },
    mask,
    maskWidth: width,
    maskHeight: height,
  };
}

export function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
  const num = parseInt(full.slice(0, 6), 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, alpha];
}

export function floodFillImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillRgba: [number, number, number, number],
  tolerance = 28,
  selection?: PhotoSelection | null,
): number {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  if (!pointInSelection(selection, sx, sy)) return 0;

  const baseIdx = (sy * width + sx) * 4;
  const br = data[baseIdx], bg = data[baseIdx + 1], bb = data[baseIdx + 2], ba = data[baseIdx + 3];
  const [fr, fg, fb, fa] = fillRgba;
  if (Math.abs(br - fr) < 2 && Math.abs(bg - fg) < 2 && Math.abs(bb - fb) < 2 && Math.abs(ba - fa) < 2) {
    return 0;
  }

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const startPos = sy * width + sx;
  queue[tail++] = startPos;
  visited[startPos] = 1;
  const tolSq = tolerance * tolerance * 3;
  let filled = 0;

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    if (selection && !pointInSelection(selection, x, y)) continue;
    const idx = pos * 4;
    const dr = data[idx] - br;
    const dg = data[idx + 1] - bg;
    const db = data[idx + 2] - bb;
    const da = data[idx + 3] - ba;
    if (dr * dr + dg * dg + db * db + da * da * 0.5 > tolSq) continue;

    data[idx] = fr;
    data[idx + 1] = fg;
    data[idx + 2] = fb;
    data[idx + 3] = fa;
    filled++;

    if (x > 0 && !visited[pos - 1]) { visited[pos - 1] = 1; queue[tail++] = pos - 1; }
    if (x < width - 1 && !visited[pos + 1]) { visited[pos + 1] = 1; queue[tail++] = pos + 1; }
    if (y > 0 && !visited[pos - width]) { visited[pos - width] = 1; queue[tail++] = pos - width; }
    if (y < height - 1 && !visited[pos + width]) { visited[pos + width] = 1; queue[tail++] = pos + width; }
  }
  return filled;
}

export function cloneStampPatch(
  srcData: Uint8ClampedArray,
  dstData: Uint8ClampedArray,
  width: number,
  height: number,
  srcX: number,
  srcY: number,
  dstX: number,
  dstY: number,
  radius: number,
  opacity = 1,
): void {
  const r = Math.max(2, Math.round(radius));
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      const tx = Math.round(dstX + dx);
      const ty = Math.round(dstY + dy);
      const sx = Math.round(srcX + dx);
      const sy = Math.round(srcY + dy);
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
      if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
      const falloff = Math.min(1, (1 - dist / r) * 2.2) * opacity;
      const sIdx = (sy * width + sx) * 4;
      const dIdx = (ty * width + tx) * 4;
      dstData[dIdx] = Math.round(dstData[dIdx] * (1 - falloff) + srcData[sIdx] * falloff);
      dstData[dIdx + 1] = Math.round(dstData[dIdx + 1] * (1 - falloff) + srcData[sIdx + 1] * falloff);
      dstData[dIdx + 2] = Math.round(dstData[dIdx + 2] * (1 - falloff) + srcData[sIdx + 2] * falloff);
      dstData[dIdx + 3] = Math.max(dstData[dIdx + 3], Math.round(srcData[sIdx + 3] * falloff));
    }
  }
}

export function healSpotPatch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  const r = Math.max(3, Math.round(radius));
  let ringR = 0, ringG = 0, ringB = 0, ringCount = 0;
  const outer = r + Math.max(2, Math.round(r * 0.4));
  for (let dy = -outer; dy <= outer; dy++) {
    for (let dx = -outer; dx <= outer; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist < r || dist > outer) continue;
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const idx = (y * width + x) * 4;
      ringR += data[idx];
      ringG += data[idx + 1];
      ringB += data[idx + 2];
      ringCount++;
    }
  }
  if (!ringCount) return;
  const avgR = ringR / ringCount;
  const avgG = ringG / ringCount;
  const avgB = ringB / ringCount;

  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const t = Math.pow(1 - dist / r, 0.75);
      const idx = (y * width + x) * 4;
      data[idx] = Math.round(data[idx] * (1 - t) + avgR * t);
      data[idx + 1] = Math.round(data[idx + 1] * (1 - t) + avgG * t);
      data[idx + 2] = Math.round(data[idx + 2] * (1 - t) + avgB * t);
    }
  }
}

export function removeRedEyePatch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): number {
  const r = Math.max(3, Math.round(radius));
  let fixed = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = Math.round(cx + dx);
      const y = Math.round(cy + dy);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const idx = (y * width + x) * 4;
      const red = data[idx];
      const green = data[idx + 1];
      const blue = data[idx + 2];
      const gbAvg = (green + blue) * 0.5;
      if (red > 80 && red > gbAvg * 1.45) {
        const neutral = Math.round(gbAvg * 0.65);
        data[idx] = neutral;
        data[idx + 1] = Math.round(green * 0.85);
        data[idx + 2] = Math.round(blue * 0.85);
        fixed++;
      }
    }
  }
  return fixed;
}

/**
 * Local border-seeded background removal (PF59) — runs 100% locally in-browser.
 * Flood-fills from all four image borders using color distance against border samples
 * and softens edge alpha for clean subject cutouts.
 */
export function removeBackgroundLocally(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 42,
): number {
  if (width < 2 || height < 2) return 0;
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  // Estimate dominant border background color
  let brSum = 0, bgSum = 0, bbSum = 0, bCount = 0;
  const seed = (x: number, y: number) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    queue[tail++] = pos;
    const idx = pos * 4;
    brSum += data[idx];
    bgSum += data[idx + 1];
    bbSum += data[idx + 2];
    bCount++;
  };
  for (let x = 0; x < width; x++) { seed(x, 0); seed(x, height - 1); }
  for (let y = 1; y < height - 1; y++) { seed(0, y); seed(width - 1, y); }

  const meanR = brSum / Math.max(1, bCount);
  const meanG = bgSum / Math.max(1, bCount);
  const meanB = bbSum / Math.max(1, bCount);
  const tolSq = tolerance * tolerance * 3;
  let removed = 0;

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    const idx = pos * 4;
    const dr = data[idx] - meanR;
    const dg = data[idx + 1] - meanG;
    const db = data[idx + 2] - meanB;
    if (dr * dr + dg * dg + db * db > tolSq) continue;

    bgMask[pos] = 1;
    data[idx + 3] = 0;
    removed++;

    if (x > 0 && !visited[pos - 1]) { visited[pos - 1] = 1; queue[tail++] = pos - 1; }
    if (x < width - 1 && !visited[pos + 1]) { visited[pos + 1] = 1; queue[tail++] = pos + 1; }
    if (y > 0 && !visited[pos - width]) { visited[pos - width] = 1; queue[tail++] = pos - width; }
    if (y < height - 1 && !visited[pos + width]) { visited[pos + width] = 1; queue[tail++] = pos + width; }
  }

  // Soften 1px halo along foreground/background boundary
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const pos = y * width + x;
      if (bgMask[pos]) continue;
      const bgNeighbors =
        bgMask[pos - 1] + bgMask[pos + 1] + bgMask[pos - width] + bgMask[pos + width];
      if (bgNeighbors > 0) {
        const idx = pos * 4;
        data[idx + 3] = Math.round(data[idx + 3] * (1 - bgNeighbors * 0.16));
      }
    }
  }

  return removed;
}

const AUTOSAVE_KEY = "cutlane.photo-autosave.v1";

export function savePhotoAutosave(name: string, serializedJson: string): boolean {
  try {
    if (serializedJson.length > 3_500_000) return false;
    localStorage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({ name, savedAt: Date.now(), payload: serializedJson }),
    );
    return true;
  } catch {
    return false;
  }
}

export function loadPhotoAutosave(): { name: string; savedAt: number; payload: string } | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.payload === "string" && typeof parsed.name === "string") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPhotoAutosave(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export const PHOTO_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "V", action: "Move & Transform tool" },
  { keys: "H / Space", action: "Pan canvas (Hand tool)" },
  { keys: "Z", action: "Zoom tool" },
  { keys: "B", action: "Brush tool" },
  { keys: "E", action: "Eraser tool" },
  { keys: "I", action: "Eyedropper tool" },
  { keys: "T", action: "Text tool" },
  { keys: "U", action: "Shape tool" },
  { keys: "C", action: "Crop tool" },
  { keys: "M", action: "Rectangle / Ellipse selection" },
  { keys: "L", action: "Lasso selection" },
  { keys: "W", action: "Magic Wand selection" },
  { keys: "G", action: "Paint Bucket / Gradient tool" },
  { keys: "S", action: "Clone Stamp (Alt+Click source)" },
  { keys: "J", action: "Spot Healing / Red-Eye tool" },
  { keys: "Ctrl + Z / Ctrl + Y", action: "Undo / Redo" },
  { keys: "Ctrl + S", action: "Save .clphoto project" },
  { keys: "Ctrl + V", action: "Paste image from clipboard" },
  { keys: "Ctrl + Shift + C", action: "Copy flattened image to clipboard" },
  { keys: "Ctrl + 0", action: "Reset zoom & pan" },
  { keys: "\\", action: "Toggle before / after split view" },
  { keys: "?", action: "Show keyboard shortcuts" },
];
