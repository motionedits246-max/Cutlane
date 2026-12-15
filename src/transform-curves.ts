export type CurveHandles = [number, number];
export type BezierHandles = [number, number, number, number];
export type TransformCurve = CurveHandles | BezierHandles;

export const curvePresets = [
  { id: "none", label: "None" },
  { id: "linear", label: "Linear", curve: [1/3, 1/3, 2/3, 2/3] },
  { id: "ease-in", label: "Ease In", curve: [.42, 0, 1, 1] },
  { id: "quad-in", label: "Quad In", curve: [1/3, 0, 2/3, 1/3] },
  { id: "cubic-in", label: "Cubic In", curve: [1/3, 0, 2/3, 0] },
  { id: "ease-out", label: "Ease Out", curve: [0, 0, .58, 1] },
  { id: "quad-out", label: "Quad Out", curve: [1/3, 2/3, 2/3, 1] },
  { id: "cubic-out", label: "Cubic Out", curve: [1/3, 1, 2/3, 1] },
  { id: "ease", label: "Ease", curve: [.25, .1, .25, 1] },
  { id: "quad-ease", label: "Quad Ease", curve: [.455, .03, .515, .955] },
  { id: "ease-in-out", label: "Ease In–Out", curve: [.42, 0, .58, 1] },
  { id: "smooth", label: "Smooth", curve: [1/3, 0, 2/3, 1] },
  { id: "z", label: "Z Curve", curve: [1/3, .92, 2/3, .08] },
  { id: "expo-in", label: "Expo In", curve: [.72, 0, .84, .28] },
  { id: "expo-out", label: "Expo Out", curve: [.16, .72, .28, 1] },
  { id: "sine-in-out", label: "Sine In–Out", curve: [.37, 0, .63, 1] },
] satisfies { id: string; label: string; curve?: BezierHandles }[];

const unit = (value: number) => Math.min(1, Math.max(0, value));
export function bezierHandles(curve?: TransformCurve, smooth = false): BezierHandles {
  return curve?.length === 4 ? curve : [1/3, curve?.[0] ?? (smooth ? 0 : 1/3), 2/3, curve?.[1] ?? (smooth ? 1 : 2/3)];
}

function cubic(t: number, a: number, b: number) {
  return ((1 + 3 * (a - b)) * t * t + 3 * (b - 2 * a) * t + 3 * a) * t;
}

function parameter(x: number, a: number, b: number) {
  if (x <= 0 || x >= 1 || (a === 1/3 && b === 2/3)) return unit(x);
  let lo = 0, hi = 1;
  for (let i = 0; i < 26; i++) {
    const t = (lo + hi) / 2;
    if (cubic(t, a, b) < x) lo = t;
    else hi = t;
  }
  return (lo + hi) / 2;
}

export function curveProgress(at: number, curve: TransformCurve) {
  if (at <= 0 || at >= 1) return unit(at);
  if (curve.length === 2) return cubic(at, curve[0], curve[1]);
  const [x1, y1, x2, y2] = curve;
  return cubic(parameter(at, x1, x2), y1, y2);
}

// Restrict each Bézier coordinate to the retained subinterval, then normalize its endpoints.
export function cropCurve(handles: CurveHandles, start: number, end: number): CurveHandles;
export function cropCurve(handles: TransformCurve, start: number, end: number): TransformCurve;
export function cropCurve(handles: TransformCurve, start: number, end: number): TransformCurve {
  if (start === 0 && end === 1) return handles;
  const [x1, y1, x2, y2] = bezierHandles(handles);
  const first = parameter(start, x1, x2), last = parameter(end, x1, x2);
  function restrict(a: number, b: number): CurveHandles {
    const slope = (t: number) => {
      const u = 1 - t;
      return u * u * a + 2 * u * t * (b - a) + t * t * (1 - b);
    };
    const delta = cubic(last, a, b) - cubic(first, a, b);
    if (delta <= Number.EPSILON) return [1/3, 2/3];
    const scale = (last - first) / delta;
    return [scale * slope(first), 1 - scale * slope(last)];
  }
  const [out, into] = restrict(y1, y2);
  if (handles.length === 2) return [unit(out), unit(into)];
  const [xOut, xIn] = restrict(x1, x2);
  return [unit(xOut), out, unit(xIn), into];
}

/** Return desiredAt or the nearest frame-aligned timestamp not colliding with occupiedAts. */
export function resolveUnoccupiedKeyTime(
  occupiedAts: Iterable<number>,
  desiredAt: number,
  fps: number,
  maxTime: number,
  roundToFps: (time: number) => number,
): number | undefined {
  const occupied = [...occupiedAts];
  const collides = (t: number) => occupied.some((existing) => Math.abs(existing - t) <= 0.000001);
  const clamped = Math.max(0, Math.min(maxTime, desiredAt));
  if (!collides(clamped)) return clamped;
  const step = 1 / Math.max(1, fps);
  const maxSteps = Math.max(2, Math.ceil(maxTime / step) + 2);
  for (let i = 1; i <= maxSteps; i++) {
    const forward = Math.min(maxTime, roundToFps(clamped + i * step));
    if (!collides(forward)) return forward;
    const backward = Math.max(0, roundToFps(clamped - i * step));
    if (!collides(backward)) return backward;
  }
  return undefined;
}
