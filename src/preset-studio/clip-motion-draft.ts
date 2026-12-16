import type { Clip, Key } from "../model";
import type { BezierHandles } from "../transform-curves";

export type StudioMotion = {
  version: 1;
  phase: "enter" | "exit" | "loop";
  effect: "slide-up" | "zoom" | "fade";
  seconds: number;
  amount: number;
  cycles: number;
  curve: BezierHandles;
};

export const initialStudioMotion: StudioMotion = {
  version: 1, phase: "enter", effect: "slide-up", seconds: .65, amount: 14, cycles: 2, curve: [.22, .61, .36, 1],
};

export function motionSnapshot(recipe: StudioMotion): StudioMotion {
  const { version, phase, effect, seconds, amount, cycles, curve } = recipe;
  if (version !== 1 || !["enter", "exit", "loop"].includes(phase) || !["slide-up", "zoom", "fade"].includes(effect)
      || !Number.isFinite(seconds) || seconds < .05 || seconds > 10 || !Number.isFinite(amount) || amount < 1 || amount > 100
      || !Number.isInteger(cycles) || cycles < 1 || cycles > 8 || !Array.isArray(curve) || curve.length !== 4
      || curve.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("Invalid Clip Motion preset settings.");
  }
  return { version, phase, effect, seconds, amount, cycles, curve: [...curve] };
}

function targetChannel(effect: StudioMotion["effect"]): "y" | "scale" | "opacity" {
  return effect === "slide-up" ? "y" : effect === "zoom" ? "scale" : "opacity";
}

export function makeStudioMotionKeys(clip: Pick<Clip, "length" | "keys" | "y" | "scale" | "opacity">, raw: StudioMotion): Key[] {
  const r = motionSnapshot(raw);
  if (!Number.isFinite(clip.length) || clip.length < .05) throw new Error("Choose a video or image clip at least 0.05 seconds long.");
  const channel = targetChannel(r.effect);
  if (clip.keys.some(k => k[channel] !== undefined || k.curves?.[channel] !== undefined)) {
    throw new Error(`The clip already has ${channel} keyframes. Remove them or choose a different motion.`);
  }
  const neutral = clip[channel];
  const delta = r.effect === "slide-up" ? r.amount : r.effect === "zoom" ? neutral * r.amount / 100 : neutral * r.amount / 100;
  const base = (at: number, value: number, animate = true): Key =>
    ({ at, [channel]: value, ...(animate && { curves: { [channel]: [...r.curve] } }) });
  const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
  const changed = r.effect === "zoom" ? clamp(neutral + delta, 5, 400)
    : r.effect === "fade" ? clamp(neutral - delta, 0, 100)
    : clamp(neutral + (r.phase === "exit" ? -delta : delta), -150, 150);
  const span = Math.min(clip.length, r.seconds);
  const added = r.phase === "enter"
    ? [base(0, changed), base(span, neutral, false)]
    : r.phase === "exit"
      ? [base(clip.length - span, neutral), base(clip.length, changed, false)]
      : Array.from({ length: r.cycles * 2 + 1 }, (_, i) =>
        base(clip.length * i / (r.cycles * 2), i % 2 === 0 ? neutral : changed, i < r.cycles * 2));
  const keys = new Map(clip.keys.map((key) => [key.at, { ...key, curves: key.curves && { ...key.curves } }]));
  for (const key of added) {
    const prior = keys.get(key.at);
    keys.set(key.at, { ...prior, ...key, curves: { ...prior?.curves, ...key.curves } });
  }
  return [...keys.values()].sort((a, b) => a.at - b.at);
}
