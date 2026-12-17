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
export const XML_EFFECT_KINDS = ["clip", "text", "audio", "transition", "sound"] as const;
export type XmlEffectKind = typeof XML_EFFECT_KINDS[number];
const transitionStyles = ["dissolve", "wipe", "push-left"] as const;
const soundKinds = ["whoosh", "impact", "riser", "chime", "click", "rumble"] as const;
const audioEffects = ["podcast", "radio", "phone", "cinema", "hall", "phonefix"] as const;
const titleAnimations = { typewriter: "ta019", "letter-pop": "ta021", "word-slide": "ta032", "fade-in": "ta001", pop: "ta004" } as const;

type VisualPreset = {
  name: string;
  settings: Partial<Record<Property, number>>;
  keyframes: { property: KeyChannel; at: number; value: number; easing: Easing }[];
};
type XmlAudioSettings = { gain?: number; fadeIn?: number; fadeOut?: number; pan?: number; effect?: typeof audioEffects[number] };
export type XmlEffectPreset =
  | (VisualPreset & { kind: "clip"; look?: Look })
  | (VisualPreset & { kind: "text"; text?: string; animation?: { style: keyof typeof titleAnimations; speed: number } })
  | { kind: "audio"; name: string; audio: XmlAudioSettings }
  | { kind: "transition"; name: string; transition: { style: typeof transitionStyles[number]; duration: number } }
  | { kind: "sound"; name: string; sound: { kind: typeof soundKinds[number]; duration: number; gain: number } };

export const XML_EFFECT_EXAMPLE = `<cutlane-effect version="1" name="Silver push-in">
  <look name="mono"/>
  <set property="exposure" value="6"/>
  <keyframe property="scale" at="0" value="100"/>
  <keyframe property="scale" at="0.6" value="116" easing="ease-out"/>
  <keyframe property="scale" at="1" value="120"/>
</cutlane-effect>`;
export const XML_EFFECT_EXAMPLES: Record<XmlEffectKind, string> = {
  clip: XML_EFFECT_EXAMPLE,
  text: `<cutlane-effect version="2" kind="text" name="Title rise">
  <text value="Your title here"/>
  <title-animation style="typewriter" speed="1"/>
  <keyframe property="y" at="0" value="12"/>
  <keyframe property="y" at="0.25" value="0" easing="ease-out"/>
</cutlane-effect>`,
  audio: `<cutlane-effect version="2" kind="audio" name="Radio dialogue">
  <audio effect="radio" gain="70" fade-in="0.2" fade-out="0.5"/>
</cutlane-effect>`,
  transition: `<cutlane-effect version="2" kind="transition" name="Quick dissolve">
  <transition style="dissolve" duration="0.4"/>
</cutlane-effect>`,
  sound: `<cutlane-effect version="2" kind="sound" name="Soft whoosh">
  <sound kind="whoosh" duration="1.1" gain="80"/>
</cutlane-effect>`,
};
const transformProperties = Object.keys(channelLimits).join(", ");
export const XML_EFFECT_AI_PROMPT = `Write one Cutlane XML effect preset. Return only XML, no Markdown. Root: <cutlane-effect version="2" kind="TARGET" name="NAME">. Name: 1–64 characters, one line. Body: documented self-closing tags only. Use plain decimals without units. Limit: ${MAX_OPERATIONS} operations and 32 KiB UTF-8.

Targets:
- clip: picture or video. <set property="PROPERTY" value="NUMBER"/> supports ${Object.entries(limits).map(([p,[a,b]]) => `${p} ${a}..${b}`).join(", ")}. Optional <look name="LOOK"/> with ${looks.join(", ")}. Also supports the legacy version="1" root without kind.
- text: existing title. Use transform <set> and <keyframe> only, optional <text value="TITLE"/> (1–1000 characters; omit to preserve the title), and optional <title-animation style="typewriter" speed="1"/>. Styles: ${Object.keys(titleAnimations).join(", ")}. Speed .25–4, default 1. No grade or look on text.
- audio: audio or video with sound. One <audio effect="radio" gain="70" pan="0" fade-in="0.2" fade-out="0.5"/>. All attributes optional but at least one required. Effects: ${audioEffects.join(", ")}. Gain 0–200%, pan −100 (left) to 100 (right), fades 0–30 seconds and fitted to the clip.
- transition: two adjacent video/image clips on the same track. One <transition style="dissolve" duration="0.4"/>. Styles: ${transitionStyles.join(", ")}. Duration .04–5 seconds, fitted to the cut.
- sound: creates local audio at the playhead. One <sound kind="whoosh" duration="1.1" gain="80"/>; all three required. Sounds: ${soundKinds.join(", ")}. Duration .1–12 seconds; gain 0–200%. Synthesized sound effects only, not speech or music.

For clip/title keyframes, <keyframe property="PROPERTY" at="0..1" value="NUMBER" easing="EASING"/> animates only ${transformProperties}. x/y are canvas percentages, scale/opacity are percentages, rotation in degrees. Time is relative to clip duration: 0=start, 1=end. Each animated property needs at least two distinct times and a key at 0. Do not also set a fixed value for that property. Easing on a key controls the segment ending at that key. Easing: ${Object.keys(easings).join(", ")}; default linear.

Do not include media paths, URLs, scripts, Python, HTML, shaders, DTD, external entities, or unlisted operations. Escape ampersands and quotes as &amp; and &quot;.

Examples (return one only):
${Object.values(XML_EFFECT_EXAMPLES).join("\n\n")}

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
  if (!root) invalid('Use one <cutlane-effect> root with a supported version.');
  const header = attributes(root[1]);
  if (header.version !== "1" && header.version !== "2") invalid("Use preset version 1 or 2.");
  exact(header, header.version === "1" ? ["name", "version"] : ["name", "version", "kind"]);
  const name = header.name.trim();
  if (!name || [...name].length > 64 || /[\r\n\t]/.test(name)) invalid("Use a single-line name of 1–64 characters.");
  const kind = header.version === "1" ? "clip" : XML_EFFECT_KINDS.find(value => value === header.kind);
  if (!kind) invalid("Unsupported preset target.");
  const items = trim(root[2]);
  if (kind === "audio" || kind === "transition" || kind === "sound") {
    const match = /^<(audio|transition|sound)([ \t\r\n][^<>]*?)\/>$/.exec(items);
    if (!match || match[1] !== kind) invalid(`Use exactly one self-closing <${kind}> operation.`);
    const attrs = attributes(match[2]);
    if (kind === "audio") {
      exact(attrs, [], ["gain", "pan", "effect", "fade-in", "fade-out"]);
      if (!Object.keys(attrs).length) invalid("Audio needs at least one adjustment.");
      const audio: XmlAudioSettings = {};
      if (Object.hasOwn(attrs, "gain")) audio.gain = numeric(attrs.gain, 0, 200, "Gain");
      if (Object.hasOwn(attrs, "pan")) audio.pan = numeric(attrs.pan, -100, 100, "Pan");
      if (Object.hasOwn(attrs, "effect")) {
        const effect = audioEffects.find(value => value === attrs.effect);
        if (!effect) invalid("Unknown audio effect.");
        audio.effect = effect;
      }
      if (Object.hasOwn(attrs, "fade-in")) audio.fadeIn = numeric(attrs["fade-in"], 0, 30, "Fade in");
      if (Object.hasOwn(attrs, "fade-out")) audio.fadeOut = numeric(attrs["fade-out"], 0, 30, "Fade out");
      return { kind, name, audio };
    }
    if (kind === "transition") {
      exact(attrs, ["style", "duration"]);
      const style = transitionStyles.find(value => value === attrs.style);
      if (!style) invalid("Unknown transition style.");
      return { kind, name, transition: { style, duration: numeric(attrs.duration, .04, 5, "Transition duration") } };
    }
    exact(attrs, ["kind", "duration", "gain"]);
    const sound = soundKinds.find(value => value === attrs.kind);
    if (!sound) invalid("Unknown sound kind.");
    return { kind, name, sound: { kind: sound, duration: numeric(attrs.duration, .1, 12, "Sound duration"),
      gain: numeric(attrs.gain, 0, 200, "Sound gain") } };
  }
  const result: Extract<XmlEffectPreset, { kind: "clip" | "text" }> = kind === "clip"
    ? { kind, name, settings: {}, keyframes: [] } : { kind, name, settings: {}, keyframes: [] };
  const next = /[ \t\r\n]*<(set|keyframe|look|text|title-animation)([ \t\r\n][^<>]*?)\/>/y;
  const times = new Map<KeyChannel, Set<number>>();
  for (let count = 0; next.lastIndex < items.length; count++) {
    if (count >= MAX_OPERATIONS) invalid(`Use at most ${MAX_OPERATIONS} operations.`);
    const match = next.exec(items);
    if (!match) invalid("Unsupported operation. Use the documented tags for this target.");
    const attrs = attributes(match[2]);
    if (match[1] === "title-animation") {
      if (result.kind !== "text" || result.animation) invalid("Only a text preset can have one title animation.");
      exact(attrs, ["style"], ["speed"]);
      if (!Object.hasOwn(titleAnimations, attrs.style)) invalid("Unknown title animation style.");
      result.animation = { style: attrs.style as keyof typeof titleAnimations,
        speed: Object.hasOwn(attrs, "speed") ? numeric(attrs.speed, .25, 4, "Title speed") : 1 };
      continue;
    }
    if (match[1] === "text") {
      if (result.kind !== "text" || result.text !== undefined) invalid("Only a text preset can include one text value.");
      exact(attrs, ["value"]);
      if (!attrs.value.trim() || [...attrs.value].length > 1000) invalid("Use 1–1000 characters of title text.");
      result.text = attrs.value;
      continue;
    }
    if (match[1] === "look") {
      if (result.kind !== "clip") invalid("Looks are supported only on picture clips.");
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
    if (result.kind === "text" && !isChannel(property)) invalid("Text presets can set only transform or opacity properties.");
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
  if (preset.kind !== "clip" && preset.kind !== "text") invalid("This preset needs its specific target.");
  let visual: Partial<Clip> = {};
  if (preset.kind === "clip") {
    if (preset.look) visual = { look: preset.look, basicLook: undefined };
  } else {
    const textChanged = preset.text !== undefined && preset.text !== clip.text;
    const style = clip.textVisual;
    if ((textChanged || preset.animation) && (style?.svg || style?.animation?.id === "vector-shape"
      || style?.animation?.id === "animated-background" || style?.animation?.id === "timeline-generator")) {
      invalid("Choose a regular text title, not a graphic or generator.");
    }
    if (preset.animation && style?.rich) invalid("Use a plain title for the built-in letters and words animations, or use transform keyframes on this title.");
    if (textChanged) {
      visual = { text: preset.text, wordTiming: undefined };
      if (style?.rich) visual.textVisual = { ...style, rich: { ...style.rich, spans: [] } };
    }
    if (preset.animation) visual.textVisual = { ...style,
      animation: { id: titleAnimations[preset.animation.style], speed: preset.animation.speed },
    };
  }
  const affected = new Set<KeyChannel>([...Object.keys(preset.settings).filter(isChannel), ...preset.keyframes.map(key => key.property)]);
  const conflict = [...affected].find(channel => clip.transformExpressions?.[channel]);
  if (conflict) throw new Error(`Disable the ${conflict} expression before applying this preset.`);
  if (affected.size === 0) return { ...clip, ...visual, ...preset.settings };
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
  return { ...clip, ...visual, ...preset.settings, keys };
}
