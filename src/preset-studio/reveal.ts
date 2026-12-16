import { frameProgress } from "./frame-spike";

export type Reveal = { riseStart: number; riseEnd: number; revealEnd: number };
export const defaultReveal: Reveal = { riseStart: .12, riseEnd: .62, revealEnd: .88 };

export function revealPose(reveal: Reveal, frame: number, count: number) {
  const { riseStart, riseEnd, revealEnd } = reveal;
  if (!(Number.isFinite(riseStart) && Number.isFinite(riseEnd) && Number.isFinite(revealEnd) &&
      0 <= riseStart && riseStart < riseEnd && riseEnd < revealEnd && revealEnd <= 1)) {
    throw new Error("Rise and reveal must be ordered and inside the effect.");
  }
  const u = frameProgress(frame, count);
  if (u <= riseStart) return { subject: false, offsetY: 1, fullB: 0 };
  if (u >= revealEnd) return { subject: false, offsetY: 0, fullB: 1 };
  if (u >= riseEnd) return { subject: true, offsetY: 0, fullB: (u - riseEnd) / (revealEnd - riseEnd) };
  const rise = (u - riseStart) / (riseEnd - riseStart);
  return { subject: true, offsetY: (1 - rise) ** 3, fullB: 0 };
}

/** Crossfade complete opaque frames, never overlay the subject on a blended B plate. */
export function revealPixel(a: number, b: number, matte: number, fullB: number): number {
  const openingWithSubject = a + (b - a) * matte;
  return openingWithSubject + (b - openingWithSubject) * fullB;
}
