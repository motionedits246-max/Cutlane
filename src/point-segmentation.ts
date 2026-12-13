import { localPointMask, readModelFrames } from "./local-picture-models";
import type { Asset, Clip } from "./model";

export function encodeSelectedMask(values: Uint8Array, width: number, height: number, x: number, y: number) {
  if (width <= 0 || height <= 0 || values.length !== width * height) throw new Error("The model returned an invalid mask.");
  const px = Math.max(0, Math.min(width - 1, Math.floor(x * width)));
  const py = Math.max(0, Math.min(height - 1, Math.floor(y * height)));
  const startAt = py * width + px;
  const target = values[startAt];
  const connected = new Uint8Array(values.length);
  const queue = new Int32Array(values.length);
  connected[startAt] = 1;
  queue[0] = startAt;
  let end = 1;
  for (let read = 0; read < end; read++) {
    const pixel = queue[read], col = pixel % width;
    for (const neighbor of [col ? pixel - 1 : -1, col < width - 1 ? pixel + 1 : -1, pixel - width, pixel + width]) {
      if (neighbor >= 0 && neighbor < values.length && !connected[neighbor] && values[neighbor] === target) {
        connected[neighbor] = 1;
        queue[end++] = neighbor;
      }
    }
  }
  const brush: number[][] = [];
  let foreground = 0;
  for (let row = 0; row < height; row++) {
    const spans = [row];
    let start = -1;
    for (let col = 0; col <= width; col++) {
      if (col < width && connected[row * width + col]) {
        if (start < 0) start = col;
        foreground++;
      } else if (start >= 0) {
        spans.push(start, col);
        start = -1;
      }
    }
    if (spans.length > 1) brush.push(spans);
  }
  if (foreground < values.length * .004 || foreground > values.length * .995)
    throw new Error("The selected subject mask is implausibly small or large. Try a different point.");
  return { brush, columns: width, rows: height };
}

export async function segmentPoint(asset: Asset, clip: Clip, fps: number, point: {x: number; y: number}, signal: AbortSignal) {
  const model = await localPointMask();
  const x = .5 + point.x / 100, y = .5 + point.y / 100;
  let mask: ReturnType<typeof encodeSelectedMask> | undefined;
  try {
    await readModelFrames(asset, clip, fps, [0], signal, (frame) => {
      model.segment(frame, { keypoint: { x, y } }, ({ categoryMask }) => {
        if (!categoryMask) throw new Error("The model did not produce a subject mask.");
        mask = encodeSelectedMask(categoryMask.getAsUint8Array(), categoryMask.width, categoryMask.height, x, y);
      });
    }, 384);
  } finally {
    model.close();
  }
  if (!mask) throw new Error("The model did not produce a subject mask.");
  return mask;
}
