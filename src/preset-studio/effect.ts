import { frameProgress } from "./frame-spike";

import { revealPose, type Reveal } from "./reveal";

export type Fit = "cover" | "contain";
export type Effect = { version: 1; name: string; frames: number; fitA: Fit; fitB: Fit; curve: "linear" | "smooth"; reveal?: Reveal };
export const effectRate = 30;
export const initialEffect: Effect = { version: 1, name: "A/B dissolve", frames: 60, fitA: "cover", fitB: "cover", curve: "linear" };
export const studioVaultKey = "cutlane.preset-studio.effects.v1";

export function snapshot(value: unknown): Effect {
  if (!value || typeof value !== "object") throw new Error("Not a Studio effect.");
  const v = value as Record<string, unknown>;
  const fit = (x: unknown): x is Fit => x === "cover" || x === "contain";
  if (v.version !== 1 || typeof v.name !== "string" || !v.name.trim() || v.name.length > 64 ||
      typeof v.frames !== "number" || !Number.isInteger(v.frames) || v.frames < 30 || v.frames > 150 ||
      !fit(v.fitA) || !fit(v.fitB) || (v.curve !== "linear" && v.curve !== "smooth")) {
    throw new Error("Unsupported Studio effect settings.");
  }
  // Canonical allowlist: never serialize bindings, previews, or undo history.
  const recipe: Effect = { version: 1, name: v.name.trim(), frames: v.frames, fitA: v.fitA, fitB: v.fitB, curve: v.curve };
  if (v.reveal !== undefined) {
    if (!v.reveal || typeof v.reveal !== "object") throw new Error("Invalid reveal settings.");
    const r = v.reveal as Reveal;
    revealPose(r, 0, recipe.frames);
    recipe.reveal = { riseStart: r.riseStart, riseEnd: r.riseEnd, revealEnd: r.revealEnd };
    // The dissolve curve has no effect on this operation.
    recipe.curve = "linear";
  }
  return recipe;
}

export function opacityB(recipe: Effect, frame: number) {
  const u = frameProgress(frame, recipe.frames);
  return recipe.curve === "smooth" ? u * u * (3 - 2 * u) : u;
}

export function placement(width: number, height: number, sourceWidth: number, sourceHeight: number, fit: Fit) {
  const scale = (fit === "cover" ? Math.max : Math.min)(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale, h = sourceHeight * scale;
  return [(width - w) / 2, (height - h) / 2, w, h] as const;
}

export function outputSize(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 16 ||
    width > 1920 || height > 1920 || width * height > 1920 * 1080) {
    throw new Error("This preview supports project canvases up to 1920 pixels per side and 2.07 megapixels.");
  }
  if (width % 2 || height % 2) throw new Error("Use even project dimensions for MP4.");
  return { width, height };
}
