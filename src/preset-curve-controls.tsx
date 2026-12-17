import { Select } from "./select";
import { maxPresetKeys, validPresetCurve, type PresetKey } from "./preset-curve";

export function PresetCurveControls({ value, length, change }: {
  value?: PresetKey[];
  length: number;
  change: (keys?: PresetKey[]) => void;
}) {
  const keys = validPresetCurve(value) ? value ?? [] : [];
  function edit(index: number, patch: Partial<PresetKey>) {
    const next = keys.map((key, i) => i === index ? { ...key, ...patch } : key).sort((a, b) => a.at - b.at);
    if (validPresetCurve(next)) change(next);
  }
  function add() {
    if (!keys.length) {
      change([{ at: 0, value: 1, ease: "smooth" }, { at: 1, value: 1, ease: "linear" }]);
      return;
    }
    const positions = [0, ...keys.map((key) => key.at), 1];
    const gaps = positions.slice(0, -1).map((at, index) => [at, positions[index + 1]])
      .sort(([a, b], [c, d]) => (d - c) - (b - a));
    const [start, end] = gaps[0];
    const key: PresetKey = { at: (start + end) / 2, value: 1, ease: "smooth" };
    change([...keys, key].sort((a, b) => a.at - b.at));
  }
  return <details className="frame-controls">
    <summary>Edit keyframes</summary>
    <div className="editor-form">
      {keys.map((key, index) => <fieldset key={index} className="preset-curve-key">
        <legend>Strength key {index + 1}</legend>
        <label className="field">Time (s)
          <input type="number" min={0} max={length} step={0.001}
            value={Number((key.at * length).toFixed(3))}
            onChange={(event) => {
              const seconds = event.currentTarget.valueAsNumber;
              if (Number.isFinite(seconds) && length > 0) edit(index, { at: Math.min(1, Math.max(0, seconds / length)) });
            }} />
        </label>
        <label className="field">Strength multiplier (%)
          <input type="range" min={0} max={100} value={key.value * 100}
            onChange={(event) => edit(index, { value: event.currentTarget.valueAsNumber / 100 })} />
          <output>{Math.round(key.value * 100)}%</output>
        </label>
        {index < keys.length - 1 && <label className="field">Curve to next key
          <Select aria-label="Keyframe easing" value={key.ease} onChange={(value) => edit(index, { ease: value as PresetKey["ease"] })}>
            <option value="linear">Linear</option>
            <option value="smooth">Smooth</option>
            <option value="hold">Hold</option>
          </Select>
        </label>}
        <button type="button" onClick={() => {
          const remaining = keys.filter((_, i) => i !== index);
          change(remaining.length ? remaining : undefined);
        }}>Remove strength key {index + 1}</button>
      </fieldset>)}
      <button type="button" onClick={add} disabled={keys.length >= maxPresetKeys}>
        {keys.length ? "Add strength key" : "Add strength curve"}
      </button>
    </div>
  </details>;
}
