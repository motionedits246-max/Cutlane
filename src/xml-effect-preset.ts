import type { Clip, Key, KeyChannel } from "./model";

export const XML_EFFECT_MAX_BYTES = 32 * 1024;
const MAX_OPERATIONS = 160;
const channelLimits = { x: [-150, 150], y: [-150, 150], scale: [5, 400], rotation: [-360, 360], opacity: [0, 100] } as const;
const grades = { exposure: [-100, 100], contrast: [-100, 100], saturation: [-100, 100], temperature: [-100, 100], tint: [-100, 100] } as const;
const limits = { ...channelLimits, ...grades };
const looks = ["mono", "matte", "frost", "none"] as const;
const easings = {
  linear: [1/3, 1/3, 2/3, 2/3], "ease-in": [.42, 0, 1, 1], "ease-out": [0, 0, .58, 1],
  "ease-in-out": [.42, 0, .58, 1], smooth: [1/3, 0, 2/3, 1],
} as const;
type Property = keyof typeof limits;
type Easing = keyof typeof easings;
type Look = typeof looks[number];
export type XmlEffectPreset = {
  name: string;
  settings: Partial<Record<Property, number>>;
  keyframes: { property: KeyChannel; at: number; value: number; easing: Easing }[];
  look?: Look;
};
export const XML_EFFECT_EXAMPLE = `<cutlane-effect version="1" name="Silver push-in">
  <look name="mono"/>
  <set property="exposure" value="6"/>
  <keyframe property="scale" at="0" value="100"/>
  <keyframe property="scale" at="0.6" value="116" easing="ease-out"/>
  <keyframe property="scale" at="1" value="120"/>
</cutlane-effect>`;
export const XML_EFFECT_AI_PROMPT = `Write a Cutlane XML Effect preset for the effect I describe. Return only XML, no Markdown or explanation.
Use one <cutlane-effect version="1" name="DESCRIPTIVE NAME"> root (name: 1–64 characters). Inside, use only these self-closing tags, at most ${MAX_OPERATIONS} total:
- <set property="PROPERTY" value="NUMBER"/> sets a fixed value. Supported properties/ranges: ${Object.entries(limits).map(([p,[a,b]]) => `${p} ${a}..${b}`).join(", ")}.
- <keyframe property="PROPERTY" at="0..1" value="NUMBER" easing="EASING"/> animates only ${Object.keys(channelLimits).join(", ")}. Time is relative to the clip: 0 is the start, 0.5 halfway, 1 the end. Include at least two distinct times for each animated property and start it at 0. Do not use <set> for the same property. x/y are percent offsets of the canvas, scale and opacity are percentages, and rotation is degrees. Easing is optional (linear by default); ${Object.keys(easings).join(", ")} are the only choices. Easing controls the segment ending at that key (omit it on the first key). Use plain decimal numbers, without units.
- <look name="LOOK"/> optionally selects one look: ${looks.join(", ")}. Color adjustments can be set separately.
Use at least one operation. No media references, custom shaders, JavaScript, HTML, extra tags, DTD, or external entities. For effects outside this grammar, approximate with supported operations; do not invent tags.
Example:
${XML_EFFECT_EXAMPLE}

My effect: [describe the effect you want]`;

const ws = "[ \\t\\r\\n]";
const trim = (value: string) => value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
function invalid(what: string): never { throw new Error(what); }
const attribute = new RegExp(`${ws}+([a-zA-Z][a-zA-Z0-9-]*)${ws}*=${ws}*(?:"([^"<>]*)"|'([^'<>]*)')`, "y");
const entity: Record<string,string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function attributes(source: string): Record<string,string> {
  const out: Record<string,string> = Object.create(null);
  attribute.lastIndex = 0;
  while (attribute.lastIndex < source.length) {
    const start = attribute.lastIndex;
    if (!trim(source.slice(start))) break;
    const match = attribute.exec(source);
    if (!match || Object.hasOwn(out, match[1])) invalid("Invalid or duplicate XML attribute.");
    out[match[1]] = (match[2] ?? match[3]).replace(/&(amp|lt|gt|quot|apos);|&/g, (_, key?: string) =>
      key ? entity[key] : invalid("Unsupported XML entity."));
  }
  return out;
}
function exact(actual: Record<string,string>, required: readonly string[], optional: readonly string[] = []) {
  if (required.some(key => !Object.hasOwn(actual, key)) || Object.keys(actual).some(key => !required.includes(key) && !optional.includes(key))) {
    invalid(`Expected attributes: ${[...required, ...optional].join(", ")}.`);
  }
}
function numeric(value: string, lo: number, hi: number, label: string) {
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) || value.length > 24) invalid(`${label} must be a plain decimal.`);
  const n = Number(value);
  if (!Number.isFinite(n) || n < lo || n > hi) invalid(`${label} must be between ${lo} and ${hi}.`);
  return n;
}
function isChannel(property: string): property is KeyChannel { return Object.hasOwn(channelLimits, property); }

export function parseXmlEffectPreset(text: string): XmlEffectPreset {
  if (text.length > XML_EFFECT_MAX_BYTES || new TextEncoder().encode(text).length > XML_EFFECT_MAX_BYTES) invalid("Effect XML must be 32 KiB or less.");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(text)) invalid("Invalid XML character.");
  const source = trim(text.replace(/^\uFEFF/, "")).replace(/^<\?xml[ \t]+version=(?:"1\.0"|'1\.0')(?:[ \t]+encoding=(?:"UTF-8"|'UTF-8'))?[ \t]*\?>[ \t\r\n]*/, "");
  const root = /^<cutlane-effect([ \t\r\n][^<>]*)>([\s\S]*)<\/cutlane-effect>$/.exec(source);
  if (!root) throw new Error('Use one <cutlane-effect version="1" name="..."> root.');
  const header = attributes(root[1]);
  exact(header, ["name", "version"]);
  const name = header.name.trim();
  if (header.version !== "1" || !name || [...name].length > 64 || /[\r\n\t]/.test(name)) invalid("Use version 1 and a single-line name of 1–64 characters.");
  const result: XmlEffectPreset = { name, settings: {}, keyframes: [] };
  const items = trim(root[2]);
  const next = /[ \t\r\n]*<(set|keyframe|look)([ \t\r\n][^<>]*?)\/>/y;
  const times = new Map<KeyChannel, Set<number>>();
  for (let count = 0; next.lastIndex < items.length; count++) {
    if (count >= MAX_OPERATIONS) invalid(`Use at most ${MAX_OPERATIONS} operations.`);
    const match = next.exec(items);
    if (!match) throw new Error("Only self-closing <set>, <keyframe> and <look> tags are supported.");
    const attrs = attributes(match[2]);
    if (match[1] === "look") {
      exact(attrs, ["name"]);
      const look = looks.find(value => value === attrs.name);
      if (!look || result.look) invalid("Choose at most one look: mono, matte, frost or none.");
      result.look = look;
      continue;
    }
    const keyed = match[1] === "keyframe";
    exact(attrs, keyed ? ["property","at","value"] : ["property","value"], keyed ? ["easing"] : []);
    if (!Object.hasOwn(limits, attrs.property)) invalid("Unknown effect property.");
    const property = attrs.property as Property;
    const [lo, hi] = limits[property];
    const value = numeric(attrs.value, lo, hi, property);
    if (!keyed) {
      if (Object.hasOwn(result.settings, property)) invalid(`Only one fixed value is allowed for ${property}.`);
      result.settings[property] = value;
    } else {
      if (!isChannel(property)) throw new Error(`${property} cannot be animated.`);
      const at = numeric(attrs.at, 0, 1, "Keyframe time");
      const easing = attrs.easing ?? "linear";
      if (!Object.hasOwn(easings, easing)) invalid("Unsupported keyframe easing.");
      const seen = times.get(property) ?? new Set<number>();
      if (seen.has(at)) invalid(`Duplicate ${property} keyframe.`);
      seen.add(at);
      times.set(property, seen);
      result.keyframes.push({ property, at, value, easing: easing as Easing });
    }
  }
  if (!items.length) invalid("Include at least one effect operation.");
  for (const [channel, seen] of times) {
    if (Object.hasOwn(result.settings, channel) || seen.size < 2 || !seen.has(0)) invalid(`${channel} needs two or more keyframes starting at 0, without a fixed value.`);
  }
  return result;
}

/** Replace only channels explicitly controlled by the preset. All other clip state remains editable. */
export function applyXmlEffectPreset(preset: XmlEffectPreset, clip: Clip): Clip {
  if (!Number.isFinite(clip.length) || clip.length < 0.001) throw new Error("Choose a clip with a valid duration.");
  const affected = new Set<KeyChannel>([...Object.keys(preset.settings).filter(isChannel), ...preset.keyframes.map(key => key.property)]);
  const conflict = [...affected].find(channel => clip.transformExpressions?.[channel]);
  if (conflict) throw new Error(`Disable the ${conflict} expression before applying this preset.`);
  if (affected.size === 0) return { ...clip, ...(preset.look && { look: preset.look, basicLook: undefined }), ...preset.settings };
  const keys: Key[] = [];
  for (const original of clip.keys) {
    const key: Key = { ...original };
    const curves = key.curves && { ...key.curves };
    for (const channel of affected) {
      delete key[channel];
      if (curves) delete curves[channel];
    }
    key.curves = curves && Object.keys(curves).length ? curves : undefined;
    if (Object.keys(channelLimits).some(channel => key[channel as KeyChannel] !== undefined)) keys.push(key);
  }
  for (const { property, at, value, easing } of preset.keyframes) {
    const time = at * clip.length;
    const key = keys.find(item => Math.abs(item.at - time) <= 0.000001) ?? { at: time };
    if (key[property] !== undefined) invalid(`The ${property} keyframes are too close for this clip.`);
    if (!keys.includes(key)) keys.push(key);
    key[property] = value;
    key.curves = { ...key.curves, [property]: [...easings[easing]] };
  }
  keys.sort((a,b) => a.at - b.at);
  return { ...clip, ...(preset.look && { look: preset.look, basicLook: undefined }), ...preset.settings, keys };
}
