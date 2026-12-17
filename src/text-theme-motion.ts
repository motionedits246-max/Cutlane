import type { Clip, Key, KeyChannel } from "./model";
import type { BezierHandles } from "./transform-curves";

const channels = ["x", "y", "scale", "rotation", "opacity"] as const;
type MotionValues = Partial<Record<KeyChannel, number>>;
type Timing = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out";

export type TextThemeMotion = {
  /** The name is descriptive only. The only block applies to the complete clip. */
  name: string;
  points: { fraction: number; values: MotionValues; timing: Timing }[];
};

const namedTiming: Record<Timing, BezierHandles> = {
  linear: [1 / 3, 1 / 3, 2 / 3, 2 / 3],
  ease: [.25, .1, .25, 1],
  "ease-in": [.42, 0, 1, 1],
  "ease-out": [0, 0, .58, 1],
  "ease-in-out": [.42, 0, .58, 1],
};
const numeric = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const invalid = (message: string): never => { throw new Error("Title/caption motion: " + message); };

function value(raw: string, min: number, max: number, label: string) {
  if (!numeric.test(raw)) return invalid(label + " must be a number.");
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return invalid(label + " must be within " + min + "–" + max + ".");
  return n;
}

function unit(raw: string, suffix: "%" | "deg", min: number, max: number, label: string) {
  if (raw.endsWith(suffix)) return value(raw.slice(0, -suffix.length), min, max, label);
  if (numeric.test(raw) && Number(raw) === 0) return 0;
  return invalid(label + " must use " + suffix + " (unitless zero is allowed).");
}

function add(values: MotionValues, channel: KeyChannel, n: number) {
  if (Object.hasOwn(values, channel)) invalid("duplicate " + channel + " in a keyframe.");
  values[channel] = n;
}

function transform(raw: string, values: MotionValues) {
  const part = /\s*(translate|translatex|translatey|scale|rotate)\s*\(([^()]*)\)/iy;
  let cursor = 0, count = 0;
  while (cursor < raw.length && raw.slice(cursor).trim()) {
    part.lastIndex = cursor;
    const match = part.exec(raw);
    if (!match) return invalid("transform only supports translate, translateX, translateY, scale and rotate.");
    const name = match[1].toLowerCase();
    const args = match[2].split(",").map((arg) => arg.trim());
    if (name === "translate") {
      if (args.length !== 2) return invalid("translate requires two comma-separated percentages.");
      add(values, "x", unit(args[0], "%", -200, 200, "horizontal translation"));
      add(values, "y", unit(args[1], "%", -200, 200, "vertical translation"));
    } else {
      if (args.length !== 1) return invalid(name + " requires exactly one value.");
      if (name === "translatex") add(values, "x", unit(args[0], "%", -200, 200, "horizontal translation"));
      else if (name === "translatey") add(values, "y", unit(args[0], "%", -200, 200, "vertical translation"));
      else if (name === "scale") add(values, "scale", value(args[0], .05, 4, "scale"));
      else add(values, "rotation", unit(args[0], "deg", -720, 720, "rotation"));
    }
    cursor = part.lastIndex;
    ++count;
  }
  if (!count) invalid("transform cannot be empty.");
}

function declarations(raw: string): Pick<TextThemeMotion["points"][number], "values" | "timing"> {
  const values: MotionValues = {};
  let timing: Timing = "linear";
  const seen = new Set<string>();
  for (const input of raw.trim().replace(/;\s*$/, "").split(";")) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/is.exec(input);
    if (!m || !m[2]) return invalid("invalid keyframe declaration.");
    const prop = m[1].toLowerCase(), val = m[2];
    if (seen.has(prop)) return invalid("duplicate " + prop + " declaration.");
    seen.add(prop);
    if (prop === "opacity") add(values, "opacity", value(val, 0, 1, "opacity"));
    else if (prop === "transform") transform(val, values);
    else if (prop === "animation-timing-function") {
      const name = val.toLowerCase();
      if (!Object.hasOwn(namedTiming, name)) return invalid("timing function must be linear, ease, ease-in, ease-out or ease-in-out.");
      timing = name as Timing;
    } else return invalid(prop + " is not allowed in a keyframe.");
  }
  if (!Object.keys(values).length) return invalid("each point must set opacity or transform.");
  return { values, timing };
}

/** Strip the supported motion block before the caller validates the remaining styles.
 * No CSS is inserted into the document or evaluated as code.
 */
export function extractTextThemeMotion(css: string): { css: string; motion?: TextThemeMotion } {
  if (typeof css !== "string" || css.length > 32_000) return invalid("CSS is too large.");
  if (/\/\*|\*\//.test(css)) return invalid("CSS comments are not supported.");
  const start = css.indexOf("@");
  if (start < 0) return { css: css.trim() };

  const opening = /@keyframes\s+([a-z][a-z0-9_-]{0,47})\s*\{/iy;
  opening.lastIndex = start;
  const block = opening.exec(css);
  if (!block) return invalid("only one @keyframes block is supported; other CSS at-rules are not allowed.");

  // The block is permitted at stylesheet scope only; style rules are checked by the caller.
  let outerDepth = 0;
  let outsideQuote = "";
  for (let i = 0; i < start; ++i) {
    const ch = css[i];
    if (outsideQuote) {
      if (ch === "\\") { ++i; continue; }
      if (ch === outsideQuote) outsideQuote = "";
    } else if (ch === '"' || ch === "'") outsideQuote = ch;
    else if (ch === "{") ++outerDepth;
    else if (ch === "}") --outerDepth;
  }
  if (outerDepth !== 0 || outsideQuote) return invalid("place @keyframes at stylesheet scope.");

  const points: TextThemeMotion["points"] = [];
  const percentages = new Set<number>();
  const step = /\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))%\s*\{([^{}@]*)\}/y;
  let cursor = opening.lastIndex;
  while (true) {
    while (/\s/.test(css[cursor] ?? "")) ++cursor;
    if (css[cursor] === "}") { ++cursor; break; }
    if (points.length >= 16) return invalid("use at most 16 keyframe points.");
    step.lastIndex = cursor;
    const match = step.exec(css);
    if (!match) return invalid("use percentage points such as 0% { opacity: 0; }.");
    const pct = value(match[1], 0, 100, "keyframe percentage");
    if (percentages.has(pct)) return invalid("keyframe percentages must be unique.");
    percentages.add(pct);
    points.push({ fraction: pct / 100, ...declarations(match[2]) });
    cursor = step.lastIndex;
  }
  if (!percentages.has(0) || !percentages.has(100)) return invalid("include both 0% and 100% keyframes.");
  points.sort((a, b) => a.fraction - b.fraction);
  const required = channels.filter((channel) => Object.hasOwn(points[0].values, channel));
  if (points.some((point) => channels.some((channel) => Object.hasOwn(point.values, channel) !== required.includes(channel)))) {
    return invalid("every point must declare the same motion channels.");
  }
  const remainder = (css.slice(0, start) + "\n" + css.slice(cursor)).trim();
  if (remainder.includes("@")) return invalid("only one @keyframes block is supported; other CSS at-rules are not allowed.");
  return { css: remainder, motion: { name: block[1], points } };
}

const cap = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Convert authored values to native timeline keys, relative to the base clip pose. */
export function applyTextThemeMotion(clip: Clip, motion?: TextThemeMotion): Clip {
  if (!motion?.points.length || !Number.isFinite(clip.length) || clip.length <= 0) return clip;
  const controlled = channels.filter((channel) => Object.hasOwn(motion.points[0].values, channel));
  const keys = clip.keys.flatMap((source): Key[] => {
    const key = { ...source };
    const curves = source.curves && { ...source.curves };
    for (const channel of controlled) {
      delete key[channel];
      if (curves) delete curves[channel];
    }
    if (!channels.some((channel) => typeof key[channel] === "number")) return [];
    if (curves && Object.keys(curves).length) key.curves = curves;
    else delete key.curves;
    return [key];
  });
  const assigned = new Set<Key>();
  motion.points.forEach((point, idx) => {
    const at = point.fraction * clip.length;
    let key = keys.find((other) => !assigned.has(other) && Math.abs(other.at - at) < Math.min(1e-9, clip.length * 1e-9));
    if (!key) { key = { at }; keys.push(key); }
    assigned.add(key);
    if (idx) key.curves = { ...key.curves };
    for (const channel of controlled) {
      const n = point.values[channel]!;
      key[channel] = channel === "scale" ? cap(clip.scale * n, 5, 400)
        : channel === "opacity" ? cap(clip.opacity * n, 0, 100)
        : clip[channel] + n;
      // CSS easing on a point controls the next interval. Cutlane stores it on the destination key.
      if (idx) key.curves![channel] = [...namedTiming[motion.points[idx - 1].timing]];
    }
  });
  keys.sort((a, b) => a.at - b.at);
  const expressions = clip.transformExpressions && { ...clip.transformExpressions };
  if (expressions) for (const channel of controlled) delete expressions[channel];
  return { ...clip, keys, ...(expressions ? { transformExpressions: Object.keys(expressions).length ? expressions : undefined } : {}) };
}
