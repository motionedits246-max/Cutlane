// Slice 0 only. A frame-indexed 2-slot fixture, not the final preset schema.
export type Rgba = readonly [number, number, number, number];
export const spikeRate = { numerator: 30, denominator: 1 } as const;
export const spikeFrames = 5;
export const spikeSize = { width: 1920, height: 1080 } as const;

export function frameProgress(frame: number, count: number): number {
  if (!Number.isSafeInteger(count) || count < 1 ||
      !Number.isSafeInteger(frame) || frame < 0 || frame >= count) {
    throw new RangeError("Frame outside the preset range.");
  }
  return count === 1 ? 1 : frame / (count - 1);
}

/** Source-over in straight byte RGBA for this SDR fixture; color policy is not a Studio API. */
export function over(bottom: Rgba, top: Rgba, weight: number): Rgba {
  const bt = bottom[3] / 255;
  const tp = top[3] / 255 * weight;
  const alpha = tp + bt * (1 - tp);
  if (alpha === 0) return [0, 0, 0, 0];
  const channel = (i: 0 | 1 | 2) => Math.round((top[i] * tp + bottom[i] * bt * (1 - tp)) / alpha);
  return [channel(0), channel(1), channel(2), Math.round(alpha * 255)];
}

/** Four large swatches exercise opaque timing, half alpha, transparent black and edge registration. */
export function spikeSwatches(index: number): readonly Rgba[] {
  const u = frameProgress(index, spikeFrames);
  return [
    over([240, 20, 12, 255], [12, 40, 240, 255], u),
    over([0, 0, 0, 0], [255, 0, 255, 128], u),
    [0, 0, 0, 0],
    [0, 255, 0, 255],
  ];
}

export function spikeRgba(index: number): Uint8ClampedArray {
  const { width, height } = spikeSize;
  const [a, b, c, d] = spikeSwatches(index);
  const bytes = new Uint8ClampedArray(width * height * 4);
  const row = new Uint8ClampedArray(width * 4);
  const writeHalf = (left: Rgba, right: Rgba) => {
    for (let x = 0; x < width; x++) row.set(x < width / 2 ? left : right, x * 4);
  };
  writeHalf(a, b);
  for (let y = 0; y < height / 2; y++) bytes.set(row, y * row.length);
  writeHalf(c, d);
  for (let y = height / 2; y < height; y++) bytes.set(row, y * row.length);
  return bytes;
}
