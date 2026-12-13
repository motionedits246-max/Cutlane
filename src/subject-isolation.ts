import type { FrameInput } from "./frame-effects";
import { clamp } from "./model";
import { trackedRegionPosition } from "./regional-restoration";

export function isolateForeground(frame: ImageData, x: number, y: number) {
  const { width, height, data } = frame;
  const factor = Math.min(1, 112 / Math.max(width, height));
  const columns = Math.max(1, Math.round(width * factor));
  const rows = Math.max(1, Math.round(height * factor));
  const state = new Uint8Array(columns * rows);
  let count = 0;
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const px = Math.min(width - 1, Math.floor((column + .5) * width / columns));
    const py = Math.min(height - 1, Math.floor((row + .5) * height / rows));
    if (data[(py * width + px) * 4 + 3] < 113) continue;
    state[row * columns + column] = 1;
    count++;
  }
  if (!count || count > .95 * state.length) return false;
  const originX = Math.floor(clamp(x, 0, .99999) * columns);
  const originY = Math.floor(clamp(y, 0, .99999) * rows);
  const nearby = Math.max(2, Math.floor(Math.min(columns, rows) * .065));
  let seed = -1, best = (nearby + 1) ** 2;
  for (let row = Math.max(0, originY - nearby); row <= Math.min(rows - 1, originY + nearby); row++) {
    for (let column = Math.max(0, originX - nearby); column <= Math.min(columns - 1, originX + nearby); column++) {
      const distance = (column - originX) ** 2 + (row - originY) ** 2;
      if (distance < best && state[row * columns + column] === 1) {
        seed = row * columns + column;
        best = distance;
      }
    }
  }
  if (seed < 0) return false;
  const queue = [seed];
  state[seed] = 2;
  function visit(index: number) {
    if (state[index] !== 1) return;
    state[index] = 2;
    queue.push(index);
  }
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i];
    const column = index % columns, row = Math.floor(index / columns);
    if (column > 0) visit(index - 1);
    if (column < columns - 1) visit(index + 1);
    if (row > 0) visit(index - columns);
    if (row < rows - 1) visit(index + columns);
  }
  if (queue.length === count) return true;

  const keep = new Uint8Array(state.length);
  for (const cell of queue) {
    const column = cell % columns, row = Math.floor(cell / columns);
    for (let j = Math.max(0, row - 1); j <= Math.min(rows - 1, row + 1); j++) {
      for (let i = Math.max(0, column - 1); i <= Math.min(columns - 1, column + 1); i++) {
        const neighbor = j * columns + i;
        if (state[neighbor] !== 1) keep[neighbor] = 1;
      }
    }
  }
  for (let row = 0; row < height; row++) {
    const offset = Math.min(rows - 1, Math.floor((row + .5) * rows / height)) * columns;
    for (let column = 0; column < width; column++) {
      const cell = offset + Math.min(columns - 1, Math.floor((column + .5) * columns / width));
      if (!keep[cell]) data[(row * width + column) * 4 + 3] = 0;
    }
  }
  return true;
}

export function selectForegroundRegion(frame: ImageData, settings: FrameInput, time: number) {
  const aspect = Number(settings.options?.aspect);
  const fit = settings.options?.fit;
  const scale = (fit === "cover" ? Math.max : Math.min)(frame.width / aspect, frame.height);
  const width = fit === "stretch" ? 1 : aspect * scale / frame.width;
  const height = fit === "stretch" ? 1 : scale / frame.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || !(aspect > 0)) return false;
  const point = trackedRegionPosition(settings, time);
  if (!isolateForeground(frame, .5 + (point.x - .5) * width, .5 + (point.y - .5) * height)) {
    frame.data.fill(0);
  }
  return true;
}
