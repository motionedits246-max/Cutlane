import { makeFrameReader } from "./frame-reader";
import { clamp, roundTime, type Asset, type Clip, type Key } from "./model";

export function foregroundCenter({ data, width, height }: ImageData) {
  let sum = 0, x = 0, y = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const alpha = data[(row * width + column) * 4 + 3];
      if (alpha < 96) continue;
      const weight = alpha / 255;
      sum += weight;
      x += (column + .5) * weight;
      y += (row + .5) * weight;
    }
  }
  const share = sum / (width * height);
  if (share < .012 || share > .92) return;
  return { x: (x / sum / width - .5) * 100, y: (y / sum / height - .5) * 100 };
}

export async function trackCutoutForReframe(asset: Asset, clip: Clip, fps: number) {
  const source = asset.alphaVideo ? { ...asset, proxy: undefined, optimized: undefined } : asset;
  const reader = makeFrameReader(source, [], asset.width, asset.height, fps, 120);
  const sample: Clip = { ...clip, effects: [], motions: undefined, fit: "stretch", sourceCrop: undefined };
  const seconds = Math.min(clip.length, Math.max(0, (source.duration - clip.source) / clip.rate));
  const last = Math.max(0, Math.floor(seconds * fps - .001) / fps);
  const count = Math.min(64, Math.max(2, Math.ceil(seconds * 5)));
  const marks = new Set(Array.from({ length: count }, (_, index) => roundTime(index / (count - 1) * last, fps)));
  const frames: Key[] = [];
  const context = reader.picture.getContext("2d", { willReadFrequently: true })!;
  try {
    for (const at of marks) {
      await reader.paint(sample, at);
      const center = foregroundCenter(context.getImageData(0, 0, reader.picture.width, reader.picture.height));
      if (center) frames.push({ at, ...center });
    }
  } finally {
    reader.dispose();
  }
  if (frames.length < Math.max(1, Math.ceil(marks.size / 3)))
    throw new Error("The selected clip needs a visible cutout across more of the shot.");
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const smoothed = frames.map(({ at, x, y }, index): Key => {
    const nearby = frames.slice(Math.max(0, index - 1), index + 2).filter((key) => Math.abs(key.at - at) < .7);
    if (nearby.length < 3) return { at, x, y };
    return { at, x: clamp(median(nearby.map((key) => key.x!)), -50, 50),
      y: clamp(median(nearby.map((key) => key.y!)), -50, 50) };
  });
  if (smoothed[0].at > 0) smoothed.unshift({ ...smoothed[0], at: 0 });
  return { keys: smoothed, covered: frames[0].at === 0 && frames.at(-1)?.at === last };
}
