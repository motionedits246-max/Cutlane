import type { Clip, Key, KeyChannel } from "../model";
import type { BezierHandles } from "../transform-curves";

import { insertHoldPulse, titleFinishSnapshot, type TitleFinish } from "./title-finish";

export type StudioText = {
  version: 1;
  text: string;
  seconds: number;
  font: "sans" | "serif" | "mono";
  size: number;
  fill: { kind: "solid"; first: string } | { kind: "gradient"; first: string; second: string };
  intro: number;
  outro: number;
  travel: number;
  curve: BezierHandles;
  finish?: TitleFinish;
  holdPulses?: number;
};

export const initialStudioText: StudioText = {
  version: 1, text: "Your title", seconds: 3, font: "sans", size: 11,
  fill: { kind: "solid", first: "#F4F7FB" }, intro: .5, outro: .45, travel: 8,
  curve: [.22, 1, .36, 1],
};
const channelCurve = (curve: BezierHandles): Partial<Record<KeyChannel, BezierHandles>> =>
  ({ y: [...curve], opacity: [...curve] });

/** Produces normal, editable Cutlane title fields. No prerendered video is inserted. */
export function editableStudioTitle(document: StudioText): Partial<Clip> {
  const { version, seconds, text, size, font, fill, intro, outro, travel, curve } = document;
  const finish = titleFinishSnapshot(document.finish);
  const color = (value: string) => /^#[a-fA-F0-9]{6}$/.test(value);
  const validCurve = curve.length === 4 && curve.every(Number.isFinite) &&
    curve[0] >= 0 && curve[0] <= 1 && curve[2] >= 0 && curve[2] <= 1 &&
    curve[1] >= 0 && curve[1] <= 1 && curve[3] >= 0 && curve[3] <= 1;
  if (version !== 1 || !text.trim() || text.length > 1000 || !["sans", "serif", "mono"].includes(font) ||
      !Number.isFinite(seconds) || seconds < 1 || seconds > 30 ||
      !Number.isFinite(size) || size < 3 || size > 30 ||
      !Number.isFinite(travel) || travel < 0 || travel > 35 || !color(fill.first) ||
      !(fill.kind === "solid" || (fill.kind === "gradient" && color(fill.second))) ||
      !Number.isFinite(intro) || !Number.isFinite(outro) || intro < 0 || outro < 0 || intro + outro > seconds + .000001 ||
      !validCurve) throw new Error("Invalid Text Animation settings.");

  const keys: Key[] = intro > 0
    ? [{ at: 0, y: travel, opacity: 0, curves: channelCurve(curve) }, { at: intro, y: 0, opacity: 100 }]
    : [{ at: 0, y: 0, opacity: 100 }];
  const tail = seconds - outro;
  if (outro > 0) {
    if (tail > keys.at(-1)!.at + .000001) keys.push({ at: tail, y: 0, opacity: 100 });
    keys.at(-1)!.curves = channelCurve(curve);
    keys.push({ at: seconds, y: -travel, opacity: 0 });
  }
  return {
    label: text.trim().split("\n")[0].slice(0, 64), text, length: seconds, x: 0, y: 0,
    fontSize: size, color: fill.first, keys: insertHoldPulse(keys, intro, tail, document.holdPulses ?? 0),
    textVisual: {
      ...(font !== "sans" && { font }), align: "center",
      rich: { direction: "auto", path: "straight", appearance: finish, spans: fill.kind === "gradient"
        // The title can be reworded in the editor; keep the full-title fill.
        ? [{ from: 0, to: 6000, style: "Gradient", color: fill.first, accent: fill.second }] : [] },
    },
  };
}
