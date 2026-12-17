import { Select } from "./select";
import { useState } from "react";
import { clamp, keyChannels, poseAt, type Clip, type Key, type KeyChannel } from "./model";

export function retuneTransformPreset(clip: Clip, strength: number, speed: number, anchor: "first" | "last") {
  if (!Number.isFinite(strength) || !Number.isFinite(speed) || strength < 0 || strength > 175 || speed < 0.25 || speed > 4) return {};
  const tracks = keyChannels.filter((name) => clip.keys.some((key) => typeof key[name] === "number"));
  const rest = poseAt(clip, anchor === "first" ? 0 : clip.length);
  const bounds: Record<KeyChannel, [number, number]> = {
    x: [-150, 150], y: [-150, 150], scale: [5, 400], rotation: [-720, 720], opacity: [0, 100],
  };
  const scaled = (name: KeyChannel, value: number) =>
    clamp(rest[name] + (value - rest[name]) * strength / 100, ...bounds[name]);
  const base = Object.fromEntries(tracks.map((name) => [name, scaled(name, clip[name])])) as Partial<Clip>;
  const keys = new Map<number, Key>();
  for (const key of clip.keys) {
    const at = Number(clamp(key.at / speed, 0, clip.length).toFixed(6));
    const point: Key = { ...keys.get(at), at };
    for (const name of tracks) {
      const value = key[name];
      if (typeof value === "number") point[name] = scaled(name, value);
    }
    if (key.curves) point.curves = { ...point.curves, ...key.curves };
    keys.set(at, point);
  }
  return { ...base, keys: [...keys.values()].sort((a, b) => a.at - b.at) };
}

export function TransformPresetControls({ clip, change }: { clip: Clip; change: (patch: Partial<Clip>) => void }) {
  const [strength, setStrength] = useState(100);
  const [speed, setSpeed] = useState(1);
  const [anchor, setAnchor] = useState<"first" | "last">("last");
  return <details className="frame-controls">
    <summary>Transform preset strength and speed</summary>
    <label className="field title-motion-slider">Strength (%)
      <input type="range" min={0} max={175} value={strength} onChange={(event) => setStrength(event.currentTarget.valueAsNumber)} />
      <output>{strength}%</output>
    </label>
    <label className="field title-motion-slider">Speed
      <input type="range" min={0.25} max={4} step={0.05} value={speed} onChange={(event) => setSpeed(event.currentTarget.valueAsNumber)} />
      <output>{speed.toFixed(2)}×</output>
    </label>
    <label className="field">Keep this pose fixed
      <Select aria-label="Scale anchor" value={anchor} onChange={(value) => setAnchor(value as typeof anchor)}>
        <option value="first">First pose</option><option value="last">Last pose</option>
      </Select>
    </label>
    <button type="button" disabled={strength === 100 && speed === 1} onClick={() => {
      change(retuneTransformPreset(clip, strength, speed, anchor));
      setStrength(100);
      setSpeed(1);
    }}>Apply to current keyframes</button>
  </details>;
}
