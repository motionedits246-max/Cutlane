import type { Asset, Project, RenderClip } from "./model";
import { previewStrip, roleOf } from "./audio-mix";

const frameBytes = 37;
const cache = new WeakMap<Asset, Uint8Array>();
const zeroWave = Array.from({ length:24 }, () => 0);

export type ProgramAudio = {
  available?: boolean;
  bands: number[]; waveform: number[]; energy: number;
  kick: number; snare: number; hat: number; transient: number;
};

function unpack(asset: Asset) {
  const known = cache.get(asset);
  if (known) return known;
  const payload = asset.signal?.data;
  if (!payload || payload.length % (2 * frameBytes) !== 0) return;
  const decoded = new Uint8Array(payload.length / 2);
  for (let i = 0; i < decoded.length; i++) decoded[i] = parseInt(payload.slice(2*i,2*i+2),16);
  cache.set(asset,decoded);
  return decoded;
}

export function sourceVoiceEnergy(asset: Asset, time: number) {
  if (time < 0 || time >= asset.duration) return 0;
  const data = unpack(asset);
  const step = asset.signal?.step;
  if (data && step && step > 0) {
    const offset = Math.floor(time / step) * frameBytes;
    if (offset + frameBytes <= data.length) {
      const energy = data[offset + 36] / 255;
      const vocal = (data[offset + 5] + data[offset + 6] + data[offset + 7] + data[offset + 8]) / (4 * 255);
      return energy * (.4 + .6 * vocal);
    }
  }
  const peaks = asset.peaks ?? [];
  return (peaks[Math.min(peaks.length - 1, Math.floor(time / asset.duration * peaks.length))] ?? 0) * .8;
}

export function previewDucking(project: Project, layers: RenderClip[], time: number): number {
  const depth = Math.min(30, Math.max(0, project.audioMix?.duckDepthDb ?? 0));
  if (!depth) return 1;
  const release = Math.min(2.5, Math.max(.05, (project.audioMix?.duckReleaseMs ?? 350) / 1000));
  let level = 0;
  for (const layer of layers) {
    const { clip, track, inheritedAudioRole, audioOwner } = layer;
    const { from, to } = layer.audioWindow ?? { from: Math.max(layer.from, clip.start), to: Math.min(layer.to, clip.start + clip.length) };
    if (track.muted || roleOf(clip, track, inheritedAudioRole) !== "dialogue" || time < from || time > to + release || clip.volume <= 0) continue;
    const asset = project.assets.find(({ id }) => id === clip.assetId);
    if (!asset?.audio) continue;
    const bytes = unpack(asset);
    const step = asset.signal?.step || .064;
    const strip = previewStrip(project, clip, track, audioOwner, inheritedAudioRole, time - clip.start);
    const gain = Math.max(strip.left, strip.right) * clip.volume / 100;
    for (let sample = 0; sample <= 8; sample++) {
      const lag = release * sample / 8;
      const at = time - lag;
      if (at < from || at >= to) continue;
      const source = clip.source + (at - clip.start) * clip.rate;
      const encoded = bytes?.[Math.floor(source / step) * frameBytes + 36];
      const peak = encoded === undefined ? (asset.peaks?.[Math.floor(source / asset.duration * 256)] ?? 0) * .67
        : (18 ** (encoded / 255) - 1) / 17;
      level = Math.max(level, Math.min(1, peak * gain / .045) * (1 - lag / release));
    }
  }
  return 10 ** (-depth * level / 20);
}

export function audioAt(timeline: Project, layers: RenderClip[], time: number): ProgramAudio {
  const signal: ProgramAudio = {
    bands: Array(12).fill(0), waveform: zeroWave.slice(), energy:0,
    kick:0,snare:0,hat:0,transient:0,
  };
  let strongest = 0;
  for (const layer of layers) {
    const { clip, track } = layer;
    const { from, to } = layer.audioWindow ?? { from:Math.max(layer.from,clip.start), to:Math.min(layer.to,clip.start+clip.length) };
    if (!clip.assetId || track.muted || time < from || time >= to || clip.volume <= 0) continue;
    const asset = timeline.assets.find((entry) => entry.id === clip.assetId);
    const grid = asset?.signal;
    if (!asset?.audio || !grid || !Number.isFinite(grid.step) || grid.step <= 0) continue;
    const bytes = unpack(asset);
    if (!bytes) continue;
    const elapsed = time - clip.start;
    const source = clip.source + elapsed * clip.rate;
    const frame = Math.floor(source / grid.step);
    const fade = Math.max(0,Math.min(1, clip.fadeIn > 0 ? elapsed / clip.fadeIn : 1,
      clip.fadeOut > 0 ? (clip.length - elapsed) / clip.fadeOut : 1));
    const strip = previewStrip(timeline, clip, track, layer.audioOwner, layer.inheritedAudioRole, elapsed);
    const gain = (time < clip.start || time >= clip.start+clip.length ? 1 : fade) * Math.min(2, clip.volume / 100) * Math.max(strip.left, strip.right);
    const offset = frameBytes * frame;
    if (offset < 0 || offset + frameBytes > bytes.length) continue;
    signal.available = true;
    const last = Math.max(0,frame - 1) * frameBytes;
    const older = Math.max(0,frame - 3) * frameBytes;
    const fraction = source / grid.step - frame;
    const sample = (bin: number) => {
      const current = bytes[offset + bin];
      const next = bytes[offset + frameBytes + bin] ?? current;
      return (current + (next - current) * fraction) * gain / 255;
    };
    const bump = (bin: number) => Math.max(0, (bytes[offset+bin] - .6*bytes[last+bin] - .4*bytes[older+bin])*gain / 255);
    for (let i = 0; i < 12; i++) signal.bands[i] = Math.min(1,signal.bands[i] + sample(i));
    const energy = sample(36);
    signal.energy = Math.min(1, signal.energy + energy);
    signal.kick = Math.min(1,signal.kick + 2.7 * Math.max(bump(0),bump(1),bump(2)));
    signal.snare = Math.min(1,signal.snare + 2.9 * Math.max(bump(4),bump(6),bump(7)));
    signal.hat = Math.min(1,signal.hat + 3.2 * Math.max(bump(10),bump(11)));
    signal.transient = Math.min(1,signal.transient + 3.0 * bump(36));
    if (energy <= strongest) continue;
    strongest = energy;
    for (let i = 0; i < 24; i++) signal.waveform[i] = Math.max(-1,Math.min(1,(bytes[offset+12+i]-128)/127*gain));
  }
  return signal;
}

export function audioStrength(control: string | undefined, audio?: ProgramAudio) {
  if (!control) return 1;
  if (!audio) return 0;
  const bins = audio.bands;
  switch (control) {
    case "sub": return bins[0];
    case "bass": return Math.max(bins[0],bins[1],bins[2]);
    case "voice": return Math.min(1,bins.slice(4,9).reduce((sum,bin)=>sum+bin,0)/3);
    case "spectrum": return Math.min(1,bins.reduce((sum,bin,i)=>sum+bin*(.45+.09*i),0)/3);
    case "kick": return audio.kick;
    case "energy": return audio.energy;
    default: return audio.transient;
  }
}
