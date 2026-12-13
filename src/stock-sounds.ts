export type Sound = {
  id: string;
  name: string;
  kind: "effect" | "music";
  mood: string;
  genre: string;
  duration: number;
  seed: number;
  tempo?: number;
  root?: number;
  minor?: boolean;
};

export const stockSounds: Sound[] = [
  { id: "air-sweep", name: "Air sweep", kind: "effect", mood: "Bright", genre: "Whoosh", duration: .56, seed: 73 },
  { id: "low-sweep", name: "Low sweep", kind: "effect", mood: "Dark", genre: "Whoosh", duration: .8, seed: 41 },
  { id: "bass-hit", name: "Bass hit", kind: "effect", mood: "Dark", genre: "Hit", duration: .7, seed: 29 },
  { id: "snap", name: "Snap impact", kind: "effect", mood: "Energetic", genre: "Hit", duration: .4, seed: 81 },
  { id: "tension-rise", name: "Tension rise", kind: "effect", mood: "Dark", genre: "Riser", duration: 2.4, seed: 81 },
  { id: "spark-rise", name: "Spark rise", kind: "effect", mood: "Bright", genre: "Riser", duration: 1.45, seed: 57 },
  { id: "selection", name: "Selection tick", kind: "effect", mood: "Clean", genre: "UI", duration: .22, seed: 37 },
  { id: "complete", name: "Confirmation chime", kind: "effect", mood: "Bright", genre: "UI", duration: .46, seed: 13 },
  { id: "afterglow", name: "Afterglow", kind: "music", mood: "Calm", genre: "Ambient", duration: 32, tempo: 60, root: 48, seed: 79 },
  { id: "early-train", name: "Early Train", kind: "music", mood: "Warm", genre: "Lo-fi", duration: 32, tempo: 90, root: 45, minor: true, seed: 27 },
  { id: "forward", name: "Forward", kind: "music", mood: "Energetic", genre: "Electronic", duration: 32, tempo: 120, root: 48, seed: 57 },
  { id: "nocturne", name: "Nocturne", kind: "music", mood: "Dark", genre: "Cinematic", duration: 32, tempo: 80, root: 43, minor: true, seed: 83 },
];

export const stockRate = 22_050;
export const maxStockDuration = 1800;
const wave = (cycles: number) => Math.sin(Math.PI * 2 * cycles);
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const unit = (x: number) => Math.min(1, Math.max(0, x));

export function stockWav(sound: Sound, duration = sound.duration): ArrayBuffer {
  if (!Number.isFinite(duration) || duration <= 0 || duration > maxStockDuration) throw new Error("Choose an audio length up to 30 minutes.");
  const frames = Math.max(1, Math.ceil(duration * stockRate));
  const audio = new ArrayBuffer(44 + frames * 2);
  const file = new DataView(audio);
  const tag = (at: number, text: string) => Array.from(text).forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF"); file.setUint32(4, audio.byteLength - 8, true);
  tag(8, "WAVE"); tag(12, "fmt "); file.setUint32(16, 16, true);
  file.setUint16(20, 1, true); file.setUint16(22, 1, true);
  file.setUint32(24, stockRate, true); file.setUint32(28, stockRate * 2, true);
  file.setUint16(32, 2, true); file.setUint16(34, 16, true);
  tag(36, "data"); file.setUint32(40, frames * 2, true);

  let seed = sound.seed, low = 0, sample = 0, freq = 0, bass = 0, chord = 0, note = -1;
  const beatSeconds = 60 / (sound.tempo ?? 100);
  const ending = Math.max(0, duration - Math.min(2 * beatSeconds, duration * .3));
  const progression = sound.minor ? [0, 8, 3, 10] : [0, 7, 9, 5];
  const third = sound.minor ? 3 : 4;
  const intervals = [0, 7, third + 12, 12, 7, 19, third + 12, 7];
  const root = sound.root ?? 48;
  const [tonic, harmony, fifth, lowTonic] = [root, root + third, root + 7, root - 12].map(hz);
  for (let i = 0; i < frames; i++) {
    const at = i / stockRate;
    const p = at / duration;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = seed / 2147483648;
    low += (noise - low) * (.03 + .2 * p);
    if (sound.kind === "music") {
      const t = at / beatSeconds;
      const landing = at >= ending;
      const next = Math.floor(t * 2);
      if (next !== note || (landing && chord !== 0)) {
        note = next;
        chord = landing ? 0 : progression[Math.floor(t / 4) % progression.length];
        freq = hz(root + chord + intervals[note % intervals.length]);
        bass = hz(root - 12 + chord);
      }
      const frac = t - Math.floor(t);
      const pluck = t * 2 - note;
      const decay = Math.min(pluck * 28, 1) * Math.exp(-3.3 * pluck);
      const drive = sound.genre === "Electronic" || sound.genre === "Lo-fi" ? 1 : .35;
      if (landing) {
        const resolved = at - ending;
        const endGain = unit(resolved * 45) * Math.exp(-2 * resolved / (duration - ending)) * unit((duration - at) * 19);
        sample = endGain * (.22 * wave(resolved * tonic) + .15 * wave(resolved * harmony) +
          .13 * wave(resolved * fifth) + .10 * wave(resolved * lowTonic));
      } else {
        const kick = drive * Math.exp(-13 * frac) * unit(frac * 90) * wave(beatSeconds * frac * (58 + 40 * Math.exp(-10 * frac)));
        const backbeat = drive * (Math.floor(t) % 2 ? .2 * Math.exp(-22 * frac) * noise : 0);
        const main = .28 * decay * (wave(at * freq) + .23 * wave(at * 2 * freq));
        const sub = .27 * wave(at * bass) * (.6 + .4 * Math.exp(-3 * frac));
        sample = unit(at * 18) * unit((ending - at) * 30) * (main + sub + .27 * kick + backbeat);
      }
    } else {
      const env = Math.pow(Math.sin(Math.PI * p), sound.genre === "Whoosh" ? 1.9 : .9);
      if (sound.id === "word-bleep") {
        sample = .48 * wave(at * 1000);
      } else if (sound.genre === "Whoosh") {
        const bright = sound.id === "air-sweep" ? .65 : .2;
        sample = env * (bright * (noise - low) + .9 * low + .11 * wave(80 * at + 480 * at * p));
      } else if (sound.genre === "Hit") {
        sample = unit(at * 500) * (Math.exp(-p * 6) * .66 * wave(48 * at + 12 * (1 - Math.exp(-8 * at))) +
          Math.exp(-p * 19) * (sound.id === "snap" ? .55 : .2) * noise);
      } else if (sound.genre === "Riser") {
        const pitch = sound.id === "spark-rise" ? 440 : 105;
        sample = env * (.30 * (low + p * noise) + .25 * wave(pitch * at * (1 + p * p * 3)));
      } else {
        const complete = sound.id === "complete", second = Math.max(0, at - .12);
        sample = .47 * unit(at * 330) * Math.exp(-9 * p) * wave(at * (complete ? 660 : 960));
        if (complete) sample += .45 * unit(second * 200) * Math.exp(-12 * second) * wave(second * 988);
      }
      sample *= unit((duration - at) * 50);
    }
    file.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 27_800), true);
  }
  return audio;
}
