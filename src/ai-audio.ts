/** Bounded, offline audio synthesis for model-authored and local effects. No scripts,
 * URLs, external audio, microphone permission, WebAudio, or server are required. */
const EFFECTS = ["whoosh", "impact", "riser", "chime", "click", "rumble"] as const;
export type AiSoundEffect = typeof EFFECTS[number];
const WAV_RATE = 48000;
const MAX_DURATION = 12;
const DEFAULT_LENGTH: Record<AiSoundEffect, number> = { whoosh: 1.1, impact: 0.72, riser: 2.4, chime: 1.4, click: 0.12, rumble: 2 };
const LAYER_FIELDS = new Set(["wave", "start", "duration", "gain", "fromHz", "toHz", "pan", "envelope"]);
const WAVES = ["sine", "triangle", "noise"] as const;
const ENVELOPES = ["rise", "fall", "swell", "flat"] as const;
type Layer = {
  wave: typeof WAVES[number]; envelope: typeof ENVELOPES[number];
  start: number; duration: number; gain: number; fromHz: number; toHz: number; pan: number;
};
export type AiSound = {
  effect?: AiSoundEffect;
  title: string;
  duration: number;
  intensity: number;
  tone: number;
  seed: number;
  layers: Layer[];
  at?: number;
  addToTimeline: boolean;
};
export const AI_AUDIO_PROMPT = "Generate new sound effects with assets.generate_audio; no existing clip is needed. Use an effect and/or design a new sound with bounded layers (sine, triangle, or filtered noise, timed amplitude envelopes, and frequency sweeps). This creates real stereo WAV audio in Media and on the timeline; use addToTimeline:false only if asked to keep it in Media. Do not claim to synthesize speech or full songs with this tool.";

function range(value: unknown, fallback: number, lo: number, hi: number, field: string) {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || value < lo || value > hi) {
    throw new Error(`Sound ${field} must be between ${lo} and ${hi}.`);
  }
  return value;
}

function matches<const T extends readonly string[]>(list: T, value: unknown): value is T[number] {
  return typeof value === "string" && list.includes(value);
}

export function parseAiSound(args: Record<string, unknown>): AiSound {
  const effect = args.effect;
  if (effect !== undefined && !matches(EFFECTS, effect)) throw new Error("Unknown sound effect.");
  const duration = range(args.duration, effect === undefined ? 1 : DEFAULT_LENGTH[effect], .1, MAX_DURATION, "duration");
  if (args.addToTimeline !== undefined && typeof args.addToTimeline !== "boolean") {
    throw new Error("Sound addToTimeline must be true or false.");
  }
  if (args.title !== undefined && (typeof args.title !== "string" || args.title.length > 120)) {
    throw new Error("Use a short title for the generated sound.");
  }
  const layers = args.layers === undefined ? [] : args.layers;
  if (!Array.isArray(layers) || layers.length > 6 || (!layers.length && !effect)) {
    throw new Error("Choose a sound effect or describe one to six synthesis layers.");
  }
  const parsedLayers: Layer[] = layers.map((layer) => {
    if (!layer || typeof layer !== "object" || Array.isArray(layer) || Object.keys(layer).some((key) => !LAYER_FIELDS.has(key))) {
      throw new Error("Sound layers only accept bounded synthesis settings, not code, links, or files.");
    }
    if (!matches(WAVES, layer.wave)) throw new Error("Sound waveform must be sine, triangle, or noise.");
    const envelope = layer.envelope ?? "swell";
    if (!matches(ENVELOPES, envelope)) throw new Error("Sound envelope must be rise, fall, swell, or flat.");
    const start = range(layer.start, 0, 0, duration - .03, "layer start");
    const available = Math.round((duration - start) * 1e6) / 1e6;
    const fromHz = range(layer.fromHz, 220, 20, 11000, "frequency");
    return { wave: layer.wave, envelope, start,
      duration: range(layer.duration, available, .03, available, "layer duration"),
      gain: range(layer.gain, .55, 0, 1, "layer gain"),
      fromHz, toHz: range(layer.toHz, fromHz, 20, 11000, "frequency"),
      pan: range(layer.pan, 0, -1, 1, "layer pan") };
  });
  const defaultTitle = effect ? effect[0].toUpperCase() + effect.slice(1) : "Designed sound";
  const title = (typeof args.title === "string" ? args.title : "").replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").trim() || defaultTitle;
  return {
    effect, title, duration, layers: parsedLayers,
    intensity: range(args.intensity, .76, .05, 1, "intensity"),
    tone: range(args.tone, .5, 0, 1, "tone"),
    seed: Math.floor(range(args.seed, 18661, 1, 2147483647, "seed")),
    at: args.at === undefined ? undefined : range(args.at, 0, 0, 24 * 3600, "timeline position"),
    addToTimeline: args.addToTimeline !== false,
  };
}

function defaultLayers(spec: AiSound): Layer[] {
  const d = spec.duration;
  const layer = (wave: Layer["wave"], envelope: Layer["envelope"], fromHz: number, toHz: number, gain: number,
    pan = 0, start = 0, duration = d): Layer => ({ wave, envelope, fromHz, toHz, start, duration, gain, pan });
  switch (spec.effect) {
    case "whoosh": return [
      layer("noise", "swell", 2300, 270, .72, -.38),
      layer("noise", "swell", 1100, 210, .52, .42, d * .05, d * .94),
      layer("sine", "swell", 190, 54, .16, 0, d * .12, d * .79),
    ];
    case "riser": return [
      layer("noise", "rise", 430, 5600, .78, -.3),
      layer("noise", "rise", 370, 3400, .51, .4, d * .09, d * .91),
      layer("triangle", "rise", 57, 410, .20),
    ];
    case "impact": return [
      layer("sine", "fall", 142, 42, .73),
      layer("noise", "fall", 3200, 240, .58, .16, 0, d * .66),
      layer("triangle", "fall", 112, 48, .17, -.24),
    ];
    case "chime": return [
      layer("sine", "fall", 523.25, 523.25, .51, -.24),
      layer("sine", "fall", 659.25, 659.25, .35, .22, d * .13, d * .87),
      layer("sine", "fall", 783.99, 783.99, .29, 0, d * .27, d * .73),
    ];
    case "click": return [
      layer("noise", "fall", 8000, 1800, .62, 0, 0, Math.min(d, .075)),
      layer("sine", "fall", 820, 370, .35, 0, 0, Math.min(d, .11)),
    ];
    case "rumble": return [
      layer("noise", "swell", 145, 62, .58, -.22),
      layer("noise", "swell", 125, 76, .62, .24),
      layer("sine", "swell", 54, 35, .19),
    ];
    default: return [];
  }
}

function envelopeAt(u: number, shape: Layer["envelope"], duration: number) {
  const fadeIn = Math.min(1, u * duration / .004);
  const fadeOut = Math.min(1, (1 - u) * duration / .023);
  const body = shape === "rise" ? u ** 1.55 : shape === "fall" ? Math.exp(-5.9 * u)
    : shape === "swell" ? Math.sin(Math.PI * u) ** 1.7 : 1;
  return fadeIn * fadeOut * body;
}

export async function renderAiSound(spec: AiSound, signal?: AbortSignal): Promise<File> {
  const stopped = () => { if (signal?.aborted) throw new DOMException("Sound generation canceled.", "AbortError"); };
  stopped();
  const length = Math.round(WAV_RATE * spec.duration);
  const samples = new Float32Array(length * 2);
  const tone = .64 + spec.tone * .72;
  const renderLayers = spec.layers.length ? spec.layers : defaultLayers(spec);
  for (const [n, layer] of renderLayers.entries()) {
    let random = (spec.seed + (n + 1) * 6397) >>> 0;
    let phase = 0, filtered = 0, low = 0;
    const first = Math.min(length - 1, Math.round(layer.start * WAV_RATE));
    const count = Math.min(length - first, Math.round(layer.duration * WAV_RATE));
    const l = Math.sqrt((1 - layer.pan) / 2), r = Math.sqrt((1 + layer.pan) / 2);
    for (let i = 0; i < count; i++) {
      if (i > 0 && i % WAV_RATE === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        stopped();
      }
      const u = i / Math.max(1, count - 1);
      const hz = Math.min(12000, tone * (layer.fromHz + (layer.toHz - layer.fromHz) * u));
      let sample: number;
      if (layer.wave === "noise") {
        random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
        const white = random / 2147483648 - 1;
        filtered += Math.min(.88, hz * 2 * Math.PI / WAV_RATE) * (white - filtered);
        low += Math.min(.53, hz * .58 * Math.PI / WAV_RATE) * (filtered - low);
        sample = Math.tanh((filtered - low * .7) * 3.1);
      } else {
        phase = (phase + hz / WAV_RATE) % 1;
        sample = layer.wave === "sine" ? Math.sin(phase * 2 * Math.PI) : 1 - 4 * Math.abs(phase - .5);
      }
      const volume = sample * layer.gain * envelopeAt(u, layer.envelope, layer.duration);
      const at = (first + i) * 2;
      samples[at] += l * volume;
      samples[at + 1] += r * volume;
    }
  }
  stopped();
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak < .0001) throw new Error("The generated sound was silent. Raise a layer’s gain or give it more time.");
  const scale = (.14 + spec.intensity * .75) / peak;
  const wav = new ArrayBuffer(44 + samples.length * 2);
  const writer = new DataView(wav);
  const ascii = (offset: number, data: string) => [...data].forEach((c, i) => writer.setUint8(i + offset, c.charCodeAt(0)));
  ascii(0, "RIFF"); writer.setUint32(4, wav.byteLength - 8, true); ascii(8, "WAVEfmt ");
  writer.setUint32(16, 16, true); writer.setUint16(20, 1, true); writer.setUint16(22, 2, true);
  writer.setUint32(24, WAV_RATE, true); writer.setUint32(28, WAV_RATE * 4, true);
  writer.setUint16(32, 4, true); writer.setUint16(34, 16, true);
  ascii(36, "data"); writer.setUint32(40, wav.byteLength - 44, true);
  for (let i = 0; i < samples.length; i++) writer.setInt16(44 + i * 2, Math.round(samples[i] * scale * 32767), true);
  return new File([wav], `${spec.title}.wav`, { type: "audio/wav" });
}

/** Restrict offline synthesis to an explicit creation/add request with a known effect. */
export function offlineAiSound(prompt: string): Record<string, unknown> | undefined {
  const q = prompt.toLowerCase();
  if (/^(?:how |do you |what |is |are |why |explain )/.test(q.trim())
    || /\b(?:do not|don't|never|without)\s+(?:make|generate|create|synthesize|add|design|produce)\b/.test(q)
    || /\b(?:voiceover|voice-over|narration|speech|song|music|dialogue|podcast)\b/.test(q)
    || /\b(?:make|generate|create|design|produce|render)\b\s+(?:(?:me|a|an|new|short|3d|animated)\s+){0,4}(?:video|intro|outro|animation)\b/.test(q)
    || !/\b(make|generate|create|synthesize|add|design|produce)\b/.test(q)) return;
  const effect = EFFECTS.find((name) => new RegExp(`\\b${name}\\b`).test(q)) ??
    (/\b(swoosh|swish)\b/.test(q) ? "whoosh" : undefined);
  if (!effect) return;
  const explicitEffect = effect === "whoosh" ? "whoosh|swoosh|swish" : effect;
  if (!new RegExp(`\\b(?:make|generate|create|synthesize|add|design|produce)\\b(?:\\s+(?:me|a|an|some|one|new|short|long|subtle|strong|bright|soft|dark|gentle|dramatic|heavy|bass|cinematic|quick|aerial|the|[\\d.]+(?:-seconds?|-secs?|-s)?)){0,6}\\s+(?:${explicitEffect})\\b`).test(q)
    && !/\b(?:sfx|sound effects?|audio effects?|transition sounds?)\b/.test(q)) return;
  const seconds = q.match(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:seconds?|secs?|s)\b/);
  const at = q.match(/\bat\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/);
  const lengthText = at ? q.replace(at[0], "") : q;
  const length = (at ? lengthText.match(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:seconds?|secs?|s)\b/) : seconds)?.[1];
  return { effect, ...(length ? { duration: Math.max(.1, Math.min(MAX_DURATION, Number(length))) } : {}),
    ...(at ? { at: Math.min(86400, Number(at[1])) } : {}),
    ...(/\b(loud|strong|heavy|dramatic)\b/.test(q) ? { intensity: .92 } : /\b(soft|gentle|subtle)\b/.test(q) ? { intensity: .42 } : {}),
    ...(/\b(bright|sharp)\b/.test(q) ? { tone: .8 } : /\b(dark|deep|bass)\b/.test(q) ? { tone: .24 } : {}),
    ...(/\bmedia(?: library)? only\b|\bnot (?:on |to )?(?:the )?timeline\b/.test(q) ? { addToTimeline: false } : {}),
  };
}
