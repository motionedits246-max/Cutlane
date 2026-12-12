import type { FrameInput } from "./frame-effects";

type Mode = "relight" | "skin" | "teeth" | "inpaint";

const unit = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const luma = (r: number, g: number, b: number) => .2126 * r + .7152 * g + .0722 * b;

export function restorationRadius(mode: Mode) {
  return mode === "inpaint" ? .035 : mode === "teeth" ? .063 : .25;
}

export function trackedRegionPosition(settings: FrameInput, time: number) {
  const track = settings.track ?? [];
  const right = track.findIndex((key) => key.at >= time);
  const after = track[right] ?? track.at(-1);
  const before = track[Math.max(0, right - 1)] ?? after;
  const mix = before && after && after.at > before.at ? unit((time - before.at) / (after.at - before.at)) : 0;
  const position = (axis: "x" | "y") => {
    if (!before || !after) return unit(settings[axis] ?? .5);
    return unit(.5 + lerp(before[axis] ?? 0, after[axis] ?? before[axis] ?? 0, mix) / 100);
  };
  return { x: position("x"), y: position("y") };
}

export function regionalRestoration(input: ImageData, output: ImageData, settings: FrameInput, time: number, mode: Mode, plate?: ImageData) {
  const { width, height, data } = input;
  const out = output.data;
  const minimum = Math.min(width, height);
  const radius = Math.max(1, minimum * unit(settings.radius ?? restorationRadius(mode)));
  const strength = unit(settings.amount ?? (mode === "skin" || mode === "teeth" || settings.mode === "blemish" ? .26 : .65));
  const softness = unit(Number(settings.options?.feather ?? .36));
  const { x, y } = trackedRegionPosition(settings, time);
  const centerX = x * (width - 1), centerY = y * (height - 1);
  const index = (x: number, y: number) => (Math.max(0, Math.min(height - 1, Math.round(y))) * width +
    Math.max(0, Math.min(width - 1, Math.round(x)))) * 4;
  const lower = Math.max(0, Math.floor(centerY - radius));
  const upper = Math.min(height - 1, Math.ceil(centerY + radius));
  const left = Math.max(0, Math.floor(centerX - radius));
  const rightEdge = Math.min(width - 1, Math.ceil(centerX + radius));
  const warming = Math.max(-1, Math.min(1, Number(settings.options?.warmth ?? .08)));
  const smoothing = Math.max(1, Math.round(minimum / 320));
  out.set(data);
  for (let y = lower; y <= upper; y++) for (let x = left; x <= rightEdge; x++) {
    const dx = (x - centerX) / radius, dy = (y - centerY) / radius;
    const distance = dx * dx + dy * dy;
    if (distance >= 1) continue;
    const at = index(x, y);
    if (!data[at + 3]) continue;
    const blend = strength * unit((1 - distance) / Math.max(.01, softness));
    const red = data[at], green = data[at + 1], blue = data[at + 2];
    const light = luma(red, green, blue);
    if (mode === "relight") {
      const brightness = (1 - light / 255) * (1 - light / 255) * 91 * blend;
      out[at] = red + brightness * (1 + .25 * warming);
      out[at + 1] = green + brightness;
      out[at + 2] = blue + brightness * (1 - .25 * warming);
    } else if (mode === "teeth") {
      const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
      const pale = unit((light - 115) / 83) * unit((93 - saturation) / 63) * blend;
      out[at] = lerp(red, light + 40, pale);
      out[at + 1] = lerp(green, light + 40, pale);
      out[at + 2] = lerp(blue, light + 43, pale);
    } else if (mode === "skin") {
      const tone = unit((red - blue + 8) / 32) * unit((131 - red + blue) / 70);
      let smoothRed = 2 * red, smoothGreen = 2 * green, smoothBlue = 2 * blue, total = 2;
      for (let direction = 0; direction < 4; direction++) {
        const sample = index(x + (direction === 0 ? -smoothing : direction === 1 ? smoothing : 0),
          y + (direction === 2 ? -smoothing : direction === 3 ? smoothing : 0));
        const edge = unit(1 - Math.abs(luma(data[sample], data[sample + 1], data[sample + 2]) - light) / 35)
          * data[sample + 3] / 255;
        smoothRed += data[sample] * edge;
        smoothGreen += data[sample + 1] * edge;
        smoothBlue += data[sample + 2] * edge;
        total += edge;
      }
      out[at] = lerp(red, smoothRed / total, blend * tone);
      out[at + 1] = lerp(green, smoothGreen / total, blend * tone);
      out[at + 2] = lerp(blue, smoothBlue / total, blend * tone);
    } else if (plate?.data[at + 3]) {
      const coverage = blend * plate.data[at + 3] / 255;
      for (let channel = 0; channel < 3; channel++)
        out[at + channel] = lerp(data[at + channel], plate.data[at + channel], coverage);
    } else {
      const xRadius = Math.sqrt(1 - dy * dy) * radius + 1;
      const yRadius = Math.sqrt(1 - dx * dx) * radius + 1;
      const x1 = centerX - xRadius, x2 = centerX + xRadius, y1 = centerY - yRadius, y2 = centerY + yRadius;
      const hasLeft = x1 >= 0, hasRight = x2 <= width - 1, hasTop = y1 >= 0, hasBottom = y2 <= height - 1;
      const horizontalWeight = Number(hasLeft || hasRight);
      const verticalWeight = Number(hasTop || hasBottom);
      if (horizontalWeight + verticalWeight === 0) continue;
      for (let channel = 0; channel < 3; channel++) {
        const h = lerp(data[index(x1, y) + channel], data[index(x2, y) + channel],
          hasLeft && hasRight ? (x - x1) / (x2 - x1) : Number(hasRight));
        const v = lerp(data[index(x, y1) + channel], data[index(x, y2) + channel],
          hasTop && hasBottom ? (y - y1) / (y2 - y1) : Number(hasBottom));
        out[at + channel] = lerp(data[at + channel], (h * horizontalWeight + v * verticalWeight) /
          (horizontalWeight + verticalWeight), blend);
      }
    }
  }
}
