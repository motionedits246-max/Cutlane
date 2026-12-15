import type { PhotoSelection } from "./photo-advanced-engine";
import type { PhotoAdjustments } from "./photo-engine";

export type ParametricFilterKind = "oil-paint" | "halftone" | "chromatic" | "tilt-shift";

export interface ProLutPreset {
  id: string;
  name: string;
  patch: Partial<PhotoAdjustments>;
}

/**
 * Photoshop-inspired cinema & film emulation LUT looks (non-destructive).
 */
export const PRO_COLOR_LUTS: ProLutPreset[] = [
  {
    id: "lut-portra",
    name: "Kodak Portra 400",
    patch: { warmth: 14, tint: 4, contrast: 8, shadows: 18, highlights: -12, vibrance: 10, grain: 14 },
  },
  {
    id: "lut-velvia",
    name: "Fuji Velvia",
    patch: { contrast: 22, saturation: 28, vibrance: 24, blacks: -10, clarity: 16 },
  },
  {
    id: "lut-teal-orange",
    name: "Teal & Orange",
    patch: { warmth: 18, tint: -12, contrast: 18, shadows: -8, highlights: 10, vibrance: 22 },
  },
  {
    id: "lut-matte-noir",
    name: "Matte Noir",
    patch: { grayscale: true, contrast: 24, blacks: 22, whites: -10, grain: 22, vignette: 32 },
  },
  {
    id: "lut-golden",
    name: "Golden Hour",
    patch: { warmth: 32, exposure: 8, highlights: -8, shadows: 16, vibrance: 18, vignette: 18 },
  },
  {
    id: "lut-cyber",
    name: "Cyberpunk Neon",
    patch: { warmth: -18, tint: 24, contrast: 26, saturation: 30, clarity: 22, vignette: 26 },
  },
];

/**
 * Photoshop-inspired 1-click "Select Subject":
 * Samples image border to model background color distribution, then flood-marks
 * border-connected background pixels and returns the inverted foreground subject mask.
 */
export function selectSubjectLocally(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sensitivity = 42,
): PhotoSelection {
  const total = width * height;
  const bg = new Uint8Array(total);
  const visited = new Uint8Array(total);

  // Average border pixels as background reference
  let br = 0;
  let bgc = 0;
  let bb = 0;
  let count = 0;
  for (let x = 0; x < width; x++) {
    for (const y of [0, height - 1]) {
      const idx = (y * width + x) * 4;
      br += data[idx];
      bgc += data[idx + 1];
      bb += data[idx + 2];
      count += 1;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (const x of [0, width - 1]) {
      const idx = (y * width + x) * 4;
      br += data[idx];
      bgc += data[idx + 1];
      bb += data[idx + 2];
      count += 1;
    }
  }
  const refR = br / Math.max(1, count);
  const refG = bgc / Math.max(1, count);
  const refB = bb / Math.max(1, count);
  const threshSq = sensitivity * sensitivity * 3;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    visited[p] = 1;
    const i = p * 4;
    const dr = data[i] - refR;
    const dg = data[i + 1] - refG;
    const db = data[i + 2] - refB;
    if (dr * dr + dg * dg + db * db <= threshSq * 1.4) {
      bg[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    const pi = p * 4;
    const pr = data[pi];
    const pg = data[pi + 1];
    const pb = data[pi + 2];

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x + 1 < width ? p + 1 : -1,
      y > 0 ? p - width : -1,
      y + 1 < height ? p + width : -1,
    ];
    for (const np of neighbors) {
      if (np < 0 || visited[np]) continue;
      const ni = np * 4;
      const dr = data[ni] - pr;
      const dg = data[ni + 1] - pg;
      const db = data[ni + 2] - pb;
      const dRefR = data[ni] - refR;
      const dRefG = data[ni + 1] - refG;
      const dRefB = data[ni + 2] - refB;
      if (
        dr * dr + dg * dg + db * db <= threshSq * 0.65 ||
        dRefR * dRefR + dRefG * dRefG + dRefB * dRefB <= threshSq
      ) {
        visited[np] = 1;
        bg[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  // Invert background mask -> foreground subject mask (255 = subject)
  const mask = new Uint8Array(total);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let p = 0; p < total; p++) {
    if (!bg[p]) {
      mask[p] = 255;
      const x = p % width;
      const y = (p - x) / width;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const hasSubject = maxX >= minX && maxY >= minY;
  return {
    kind: "mask",
    rect: hasSubject
      ? {
          x: minX / Math.max(1, width),
          y: minY / Math.max(1, height),
          w: (maxX - minX + 1) / Math.max(1, width),
          h: (maxY - minY + 1) / Math.max(1, height),
        }
      : { x: 0.15, y: 0.15, w: 0.7, h: 0.7 },
    mask,
    maskWidth: width,
    maskHeight: height,
  };
}

/**
 * Photoshop-inspired Remove Tool / Distraction Removal:
 * Multi-directional boundary-weighted content-aware patch inpainting.
 */
export function removeDistractionPatch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  const r = Math.max(4, Math.round(radius));
  const orig = new Uint8ClampedArray(data);
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.707, 0.707],
    [-0.707, 0.707],
    [0.707, -0.707],
    [-0.707, -0.707],
  ];

  const minY = Math.max(0, cy - r);
  const maxY = Math.min(height - 1, cy + r);
  const minX = Math.max(0, cx - r);
  const maxX = Math.min(width - 1, cx + r);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > r) continue;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let wSum = 0;

      for (const [ux, uy] of dirs) {
        const sx = Math.max(0, Math.min(width - 1, Math.round(cx + ux * (r + 3))));
        const sy = Math.max(0, Math.min(height - 1, Math.round(cy + uy * (r + 3))));
        const dSample = Math.max(1, Math.hypot(x - sx, y - sy));
        const weight = 1 / (dSample * dSample);
        const si = (sy * width + sx) * 4;
        sr += orig[si] * weight;
        sg += orig[si + 1] * weight;
        sb += orig[si + 2] * weight;
        wSum += weight;
      }

      if (wSum <= 0) continue;
      const feather = Math.max(0, Math.min(1, 1 - (dist / r) * (dist / r)));
      const di = (y * width + x) * 4;
      data[di] = Math.round(orig[di] * (1 - feather) + (sr / wSum) * feather);
      data[di + 1] = Math.round(orig[di + 1] * (1 - feather) + (sg / wSum) * feather);
      data[di + 2] = Math.round(orig[di + 2] * (1 - feather) + (sb / wSum) * feather);
    }
  }
}

/**
 * Photoshop-inspired Parametric Creative Filters:
 * Oil Paint, Halftone Dots, Chromatic Aberration, and Tilt-Shift Miniature Blur.
 */
export function applyParametricFilter(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  filter: ParametricFilterKind,
): void {
  const orig = new Uint8ClampedArray(data);

  if (filter === "chromatic") {
    const shift = Math.max(2, Math.round(width * 0.005));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const rx = Math.min(width - 1, x + shift);
        const bx = Math.max(0, x - shift);
        data[i] = orig[(y * width + rx) * 4];
        data[i + 2] = orig[(y * width + bx) * 4 + 2];
      }
    }
    return;
  }

  if (filter === "halftone") {
    const step = 6;
    for (let by = 0; by < height; by += step) {
      for (let bx = 0; bx < width; bx += step) {
        const ci = (Math.min(height - 1, by + 3) * width + Math.min(width - 1, bx + 3)) * 4;
        const luma = (0.299 * orig[ci] + 0.587 * orig[ci + 1] + 0.114 * orig[ci + 2]) / 255;
        const dotR = (1 - luma) * (step * 0.58);
        for (let dy = 0; dy < step && by + dy < height; dy++) {
          for (let dx = 0; dx < step && bx + dx < width; dx++) {
            const d = Math.hypot(dx - step / 2, dy - step / 2);
            const idx = ((by + dy) * width + (bx + dx)) * 4;
            if (d <= dotR) {
              data[idx] = Math.round(orig[ci] * 0.28);
              data[idx + 1] = Math.round(orig[ci + 1] * 0.28);
              data[idx + 2] = Math.round(orig[ci + 2] * 0.28);
            } else {
              data[idx] = Math.min(255, orig[ci] + 45);
              data[idx + 1] = Math.min(255, orig[ci + 1] + 45);
              data[idx + 2] = Math.min(255, orig[ci + 2] + 45);
            }
          }
        }
      }
    }
    return;
  }

  if (filter === "tilt-shift") {
    // Keep horizontal center band sharp; smoothly blur top & bottom bands
    for (let y = 0; y < height; y++) {
      const distFromCenter = Math.abs(y / Math.max(1, height) - 0.5);
      const blurR = distFromCenter < 0.16 ? 0 : Math.min(5, Math.round((distFromCenter - 0.16) * 14));
      if (blurR <= 0) continue;
      for (let x = 0; x < width; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let ky = -blurR; ky <= blurR; ky += 2) {
          const sy = Math.max(0, Math.min(height - 1, y + ky));
          for (let kx = -blurR; kx <= blurR; kx += 2) {
            const sx = Math.max(0, Math.min(width - 1, x + kx));
            const si = (sy * width + sx) * 4;
            r += orig[si];
            g += orig[si + 1];
            b += orig[si + 2];
            n += 1;
          }
        }
        const di = (y * width + x) * 4;
        data[di] = Math.round(r / n);
        data[di + 1] = Math.round(g / n);
        data[di + 2] = Math.round(b / n);
      }
    }
    return;
  }

  // Oil-paint intensity quantization in 3x3 neighborhood
  const levels = 8;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const counts = new Int32Array(levels);
      const sumR = new Int32Array(levels);
      const sumG = new Int32Array(levels);
      const sumB = new Int32Array(levels);
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const si = ((y + ky) * width + (x + kx)) * 4;
          const intensity = Math.min(
            levels - 1,
            Math.floor(((orig[si] + orig[si + 1] + orig[si + 2]) / 3 / 256) * levels),
          );
          counts[intensity] += 1;
          sumR[intensity] += orig[si];
          sumG[intensity] += orig[si + 1];
          sumB[intensity] += orig[si + 2];
        }
      }
      let best = 0;
      for (let k = 1; k < levels; k++) {
        if (counts[k] > counts[best]) best = k;
      }
      const di = (y * width + x) * 4;
      const c = Math.max(1, counts[best]);
      data[di] = Math.round(sumR[best] / c);
      data[di + 1] = Math.round(sumG[best] / c);
      data[di + 2] = Math.round(sumB[best] / c);
    }
  }
}
