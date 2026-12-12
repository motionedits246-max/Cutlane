export const refineMatteId = "cutout-edge-refine";

export type MatteRefinement = { feather: number; smoothness: number; expansion: number; detail?: number };
export const initialMatteRefinement = { feather: .18, smoothness: .25, expansion: 0, detail: 0 };

export function refineMatte(input: ImageData, output: ImageData, options: MatteRefinement, guide?: ImageData) {
  const { width, height, data } = input;
  const out = output.data;
  const scale = Math.max(.35, Math.min(width, height) / 420);
  const radius = Math.max(1, Math.round(scale * (1 + 3 * Math.abs(options.expansion) + 2 * options.feather)));
  const steps = [-radius, 0, radius];
  const amount = Math.abs(options.expansion);
  const detail = options.detail ?? 0;
  const color = guide?.width === width && guide.height === height ? guide.data : data;
  out.set(data);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4;
    const base = data[index + 3];
    const centerLuma = .2126 * data[index] + .7152 * data[index + 1] + .0722 * data[index + 2];
    let minimum = base, maximum = base, nearest = index, background = index;
    let weighted = 4 * base, weights = 4, unweighted = 0;
    for (const dy of steps) for (const dx of steps) {
      const row = Math.max(0, Math.min(height - 1, y + dy));
      const column = Math.max(0, Math.min(width - 1, x + dx));
      const pos = (row * width + column) * 4;
      const alpha = data[pos + 3];
      if (alpha < minimum) { minimum = alpha; background = pos; }
      if (alpha > maximum) { maximum = alpha; nearest = pos; }
      unweighted += alpha;
      const luma = .2126 * data[pos] + .7152 * data[pos + 1] + .0722 * data[pos + 2];
      const weight = Math.max(.1, 1 - Math.abs(luma - centerLuma) / 120);
      weighted += weight * alpha;
      weights += weight;
    }
    if (minimum === maximum) continue;
    const adjusted = base + ((options.expansion < 0 ? minimum : maximum) - base) * amount;
    const smoothed = adjusted + (weighted / weights - base) * options.smoothness;
    let feathered = smoothed + (unweighted / 9 - base) * options.feather;
    if (detail > 0 && base > 4 && base < 251 && maximum - minimum > 42 && nearest !== background) {
      let magnitude = 0, correlation = 0;
      for (let channel = 0; channel < 3; channel++) {
        const contrast = color[nearest + channel] - color[background + channel];
        magnitude += contrast ** 2;
        correlation += contrast * (color[index + channel] - color[background + channel]);
      }
      if (magnitude > 1550) {
        const projected = minimum + (maximum - minimum) * Math.max(0, Math.min(1, correlation / magnitude));
        const delta = Math.max(-55, Math.min(55, projected - feathered));
        feathered += detail * delta * Math.min(1, (magnitude - 1550) / 4400);
      }
    }
    out[index + 3] = feathered;
    if (feathered > base && nearest !== index) {
      const colorMix = (feathered - base) / feathered;
      for (let channel = 0; channel < 3; channel++) {
        out[index + channel] = data[index + channel] * (1 - colorMix) + data[nearest + channel] * colorMix;
      }
    }
  }
}
