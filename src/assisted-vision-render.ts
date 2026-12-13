import { rowAt } from "./face-motion";
import type { FrameInput } from "./frame-effects";
import { trackedRegionPosition } from "./regional-restoration";

export function sourceWindow(width: number, height: number, settings: FrameInput) {
  const aspect = Number(settings.options?.aspect ?? width / height) || width / height;
  const horizontal = Number(settings.options?.cropX ?? 0);
  const vertical = Number(settings.options?.cropY ?? 0);
  const croppedAspect = aspect * (1 - horizontal * 2) / (1 - vertical * 2);
  const wide = croppedAspect > width / height;
  const fit = settings.options?.fit;
  const useWidth = fit === "cover" ? !wide : wide;
  const fittedWidth = fit === "stretch" || useWidth ? width : height * croppedAspect;
  const fittedHeight = fit === "stretch" || !useWidth ? height : width / croppedAspect;
  const w = fittedWidth / (1 - horizontal * 2), h = fittedHeight / (1 - vertical * 2);
  return { left: (width - w) / 2, top: (height - h) / 2, w, h };
}

export function paintFaceEffect(input: ImageData, output: ImageData, settings: FrameInput, at: number, eyeContact: boolean) {
  const {width, height, data} = input, out = output.data;
  const { left, top, w, h } = sourceWindow(width, height, settings);
  const amount = Math.max(0, Math.min(1, settings.amount ?? (eyeContact ? .7 : .85)));
  const index = (x: number, y: number) => (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))) * 4;
  out.set(data);
  if (!amount) return;
  for (const track of settings.regions ?? []) {
    const row = settings.options?.still ? track[0] : rowAt(track, at, Number(settings.options?.gap ?? .22));
    if (!row) continue;
    if (eyeContact) {
      for (let i = 1; i + 5 < row.length; i += 6) {
        const [rawX, rawY, rawW, rawH, dx, dy] = row.slice(i, i + 6);
        const x = left + w * rawX, y = top + h * rawY, rx = rawW * w, ry = rawH * h;
        if (!(rx >= 2 && ry >= 1)) continue;
        for (let py = Math.max(0, Math.floor(y - ry)); py < Math.min(height, y + ry); py++) {
          for (let px = Math.max(0, Math.floor(x - rx)); px < Math.min(width, x + rx); px++) {
            const radius = ((px - x) / rx) ** 2 + ((py - y) / ry) ** 2;
            if (radius >= 1) continue;
            const weight = (1 - radius) ** 1.4 * amount;
            const sx = px - dx * w * weight, sy = py - dy * h * weight;
            const ix = Math.floor(sx), iy = Math.floor(sy), fx = sx - ix, fy = sy - iy;
            const target = index(px, py);
            for (let channel = 0; channel < 3; channel++) {
              const a = data[index(ix, iy) + channel], b = data[index(ix + 1, iy) + channel];
              const c = data[index(ix, iy + 1) + channel], d = data[index(ix + 1, iy + 1) + channel];
              out[target + channel] = (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
            }
          }
        }
      }
    } else {
      const [, rawX, rawY, rawW, rawH] = row;
      const x = left + w * rawX, y = top + h * rawY, rx = rawW * w * .5, ry = rawH * h * .5;
      const stride = Math.max(3, Math.round(Math.min(rx, ry) * (.15 + amount * .38)));
      for (let py = Math.max(0, Math.floor(y - ry)); py < Math.min(height, y + ry); py++) {
        for (let px = Math.max(0, Math.floor(x - rx)); px < Math.min(width, x + rx); px++) {
          const normalized = Math.max(Math.abs((px - x) / rx), Math.abs((py - y) / ry));
          if (normalized >= 1) continue;
          const bx = Math.floor(px / stride) * stride, by = Math.floor(py / stride) * stride;
          const target = index(px, py);
          const coverage = Math.min(1, (1 - normalized) * 13);
          for (let channel = 0; channel < 3; channel++) {
            const shade = (data[index(bx, by) + channel] + data[index(bx + stride, by) + channel] +
              data[index(bx, by + stride) + channel] + data[index(bx + stride, by + stride) + channel]) * .25;
            out[target + channel] = data[target + channel] * (1 - coverage) + shade * coverage;
          }
        }
      }
    }
  }
}

const pointMasks = new WeakMap<number[][], Uint8Array>();
export function paintPointMask(frame: ImageData, settings: FrameInput, at: number, plate?: ImageData) {
  const rows = settings.brush;
  const columns = Number(settings.options?.columns), height = Number(settings.options?.rows);
  if (!rows?.length || !Number.isInteger(columns) || !Number.isInteger(height) ||
      columns < 1 || height < 1 || columns > 512 || height > 512) return;
  let mask = pointMasks.get(rows);
  if (!mask) {
    mask = new Uint8Array(columns * height);
    rows.forEach(([y, ...runs]) => {
      if (!Number.isInteger(y) || y < 0 || y >= height) return;
      for (let i = 0; i + 1 < runs.length; i += 2)
        mask!.fill(255, y * columns + Math.max(0, Math.min(columns, runs[i])),
          y * columns + Math.max(0, Math.min(columns, runs[i + 1])));
    });
    pointMasks.set(rows, mask);
  }
  const {left, top, w, h} = sourceWindow(frame.width, frame.height, settings);
  const position = trackedRegionPosition(settings, at);
  const dx = position.x - (settings.x ?? .5), dy = position.y - (settings.y ?? .5);
  const strength = Math.min(1, Math.max(0, settings.amount ?? 1));
  for (let y = 0; y < frame.height; y++) {
    const my = Math.floor(((y - top) / h - dy) * height);
    for (let x = 0; x < frame.width; x++) {
      const mx = Math.floor(((x - left) / w - dx) * columns);
      const selected = mx >= 0 && mx < columns && my >= 0 && my < height && mask[my * columns + mx];
      const at = (y * frame.width + x) * 4;
      if (plate) {
        if (!selected || !plate.data[at + 3]) continue;
        const blend = strength * (mask[my * columns + mx - 1] && mask[my * columns + mx + 1] &&
          mask[(my - 1) * columns + mx] && mask[(my + 1) * columns + mx] ? 1 : .72);
        for (let i = 0; i < 3; i++) frame.data[at + i] += (plate.data[at + i] - frame.data[at + i]) * blend;
      } else if (!selected) frame.data[at + 3] = 0;
    }
  }
}
