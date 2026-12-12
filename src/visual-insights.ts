import { makeFrameReader } from "./frame-reader";
import { createTrack, newClip, type Asset, type EditRange } from "./model";

export async function sampleVisual(asset: Asset, times: number[], signal: AbortSignal, sampleSize = 72): Promise<ImageData[]> {
  const width = Math.max(1, asset.width || 1280);
  const height = Math.max(1, asset.height || 720);
  const source = { ...asset, path: asset.optimized || asset.proxy || asset.path };
  const reader = makeFrameReader(source, [], width, height, asset.fps || 30, sampleSize);
  const clip = { ...newClip(createTrack("video"), 0, source), source: 0, length: asset.duration, fit: "stretch" as const };
  const abort = () => reader.dispose();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const ctx = reader.picture.getContext("2d")!;
    const frames: ImageData[] = [];
    for (const at of times) {
      signal.throwIfAborted();
      await reader.paint(clip, at);
      frames.push(ctx.getImageData(0, 0, reader.picture.width, reader.picture.height));
    }
    return frames;
  } finally {
    signal.removeEventListener("abort", abort);
    reader.dispose();
  }
}

export function jpegForAnalysis(frame: ImageData) {
  const canvas = document.createElement("canvas");
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cutlane could not start frame analysis.");
  context.putImageData(frame, 0, 0);
  return canvas.toDataURL("image/jpeg", .82).split(",", 2)[1];
}

function luminance(frame: ImageData) {
  const light = new Float32Array(frame.width * frame.height);
  for (let i = 0; i < light.length; i++) {
    const at = i * 4;
    light[i] = (.2126 * frame.data[at] + .7152 * frame.data[at + 1] + .0722 * frame.data[at + 2]) * frame.data[at + 3] / 65025;
  }
  return light;
}

export function visualSignature(frame: ImageData) {
  const light = luminance(frame);
  const colors = new Float32Array(24);
  const layout = new Float32Array(36);
  const cells = new Uint32Array(36);
  const { width, height, data } = frame;
  const count = light.length;
  for (let i = 0; i < count; i++) {
    const x = i % width, y = Math.floor(i / width);
    const cell = Math.floor(x / width * 6) + Math.floor(y / height * 6) * 6;
    cells[cell]++;
    layout[cell] += light[i];
    for (let channel = 0; channel < 3; channel++) colors[channel * 8 + (data[i * 4 + channel] >> 5)] += 1 / count;
  }
  for (let i = 0; i < layout.length; i++) layout[i] /= Math.max(1, cells[i]);
  return { colors, layout };
}

export function visualDistance(a: ReturnType<typeof visualSignature>, b: ReturnType<typeof visualSignature>) {
  const histogram = a.colors.reduce((sum, value, i) => sum + Math.abs(value - b.colors[i]), 0) / 6;
  const composition = a.layout.reduce((sum, value, i) => sum + Math.abs(value - b.layout[i]), 0) / a.layout.length;
  return .62 * histogram + .38 * composition;
}

export function frameQuality(frame: ImageData) {
  const { width, height } = frame;
  const light = luminance(frame);
  const ordered = light.slice().sort();
  const bright = ordered[Math.floor((ordered.length - 1) * .9)];
  let edges = 0, detail = 0, count = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    const horizontal = light[i + 1] - light[i - 1];
    const vertical = light[i + width] - light[i - width];
    edges += Math.abs(horizontal) + Math.abs(vertical);
    detail += Math.abs(4 * light[i] - light[i - 1] - light[i + 1] - light[i - width] - light[i + width]);
    count++;
  }
  return { dark: bright < .22, soft: count > 0 && edges / count < .09 && (edges < .03 || detail / edges < .62) };
}

export function cameraMotion(from: ImageData, to: ImageData) {
  const { width, height } = from;
  const prior = luminance(from), next = luminance(to);
  if (width < 16 || height < 16) return;
  let score = Infinity, baseline = 0, bestX = 0, bestY = 0;
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
    let distance = 0, n = 0;
    for (let y = 6; y < height - 6; y += 3) for (let x = 6; x < width - 6; x += 3) {
      distance += Math.abs(prior[y * width + x] - next[(y + dy) * width + x + dx]);
      n++;
    }
    distance = distance / n + .001 * Math.hypot(dx, dy);
    if (!dx && !dy) baseline = distance;
    if (distance < score) {
      score = distance;
      bestX = dx;
      bestY = dy;
    }
  }
  if (baseline > .03 && score < baseline * .77 && score < .13 && Math.hypot(bestX, bestY) >= 2) {
    return [bestX, bestY];
  }
}

export function qualityFlags(asset: Asset, frames: ImageData[], range: EditRange) {
  const quality = frames.map(frameQuality);
  const flags: string[] = [];
  if (frames.length && quality.every(({ dark }) => dark)) flags.push("Dark footage");
  if (frames.length && quality.every(({ soft }) => soft)) flags.push("Low sharpness");
  if (frames.length >= 3) {
    const a = cameraMotion(frames[0], frames[1]);
    const b = cameraMotion(frames[1], frames[2]);
    if (a && b && a[0] * b[0] + a[1] * b[1] < -2) flags.push("Possible camera shake");
  }
  const peaks = asset.peaks ?? [];
  const from = Math.max(0, Math.floor(range.start / Math.max(.001, asset.duration) * peaks.length));
  const to = Math.min(peaks.length, Math.ceil(range.end / Math.max(.001, asset.duration) * peaks.length));
  if (asset.audio && peaks.slice(from, to).filter((peak) => peak >= .997).length >= 2) flags.push("Possible clipped audio");
  return flags;
}
