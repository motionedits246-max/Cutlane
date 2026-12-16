import type { Key } from "../model";

export type TitleFinish = {
  outline?: { color: string; weight: number };
  shadow?: { color: string; blur: number; distance: number };
  gradientStop?: { color: string; position: number };
};
const color = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const bounded = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

/** Strict data-only controls. Sizes are percentages of the title's em size. */
export function titleFinishSnapshot(finish?: TitleFinish): TitleFinish | undefined {
  if (finish === undefined) return;
  if (!finish || typeof finish !== "object" || Array.isArray(finish)) throw new Error("Invalid title finish.");
  const { outline, shadow, gradientStop } = finish;
  if (outline !== undefined && (!outline || !color(outline.color) || !bounded(outline.weight, 1, 15))) {
    throw new Error("Invalid title outline.");
  }
  if (shadow !== undefined && (!shadow || !color(shadow.color) || !bounded(shadow.blur, 0, 40) || !bounded(shadow.distance, 0, 25))) {
    throw new Error("Invalid title shadow.");
  }
  if (gradientStop !== undefined && (!gradientStop || !color(gradientStop.color) || !bounded(gradientStop.position, .05, .95))) {
    throw new Error("Invalid middle gradient stop.");
  }
  if (!outline && !shadow && !gradientStop) return;
  return { ...(outline && { outline: { color: outline.color, weight: outline.weight } }),
    ...(shadow && { shadow: { color: shadow.color, blur: shadow.blur, distance: shadow.distance } }),
    ...(gradientStop && { gradientStop: { color: gradientStop.color, position: gradientStop.position } }) };
}

/** Add a bounded scale pulse inside the hold only, preserving the intro/outro keys. */
export function insertHoldPulse(keys: Key[], start: number, end: number, cycles: number): Key[] {
  if (!Number.isInteger(cycles) || cycles < 0 || cycles > 6) throw new Error("Choose zero to six hold pulses.");
  if (!cycles || !Number.isFinite(start) || !Number.isFinite(end) || end - start < .25) return keys;
  const next = keys.map((item) => ({ ...item }));
  for (let i = 0; i <= cycles * 2; i++) {
    const at = start + i * (end - start) / (cycles * 2);
    const value = i % 2 ? 106 : 100;
    const existing = next.find((item) => Math.abs(item.at - at) < .000001);
    if (existing) existing.scale = value;
    else next.push({ at, scale: value });
  }
  return next.sort((a,b) => a.at - b.at);
}
