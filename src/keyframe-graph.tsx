import { useRef, useState } from "react";
import { clamp, keyChannels, poseAt, roundTime, type Clip, type Key, type KeyChannel } from "./model";
import { Select } from "./select";
import { resolveUnoccupiedKeyTime, type CurveHandles } from "./transform-curves";

const channels: Record<KeyChannel, { name: string; min: number; max: number }> = {
  x: { name: "Position X", min: -150, max: 150 },
  y: { name: "Position Y", min: -150, max: 150 },
  scale: { name: "Scale", min: 5, max: 400 },
  rotation: { name: "Rotation", min: -720, max: 720 },
  opacity: { name: "Opacity", min: 0, max: 100 },
};

export function KeyframeGraph({ clip, fps, playhead, seek, change }: {
  clip: Clip; fps: number; playhead: number; seek: (time: number) => void; change: (keys: Key[]) => void;
}) {
  const [channel, setChannel] = useState<KeyChannel>("x");
  const [requested, setRequested] = useState<number>();
  const [error, setError] = useState("");
  const [dragState, setDragState] = useState<{
    kind: "key";
    baseKeys: Key[];
    originAt: number;
    originCurves?: Key["curves"];
    occupiedAts: number[];
  } | { kind: "handle"; handle: 0 | 1 } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const config = channels[channel];
  const points = clip.keys.filter((key) => typeof key[channel] === "number");
  const selected = points.find(({ at }) => at === requested) ?? points[0];
  const index = points.indexOf(selected);
  const previous = index > 0 ? points[index - 1] : undefined;
  const values = [clip[channel], ...points.map((point) => point[channel]!)];
  const rawLow = Math.min(...values);
  const rawHigh = Math.max(...values);
  const span = Math.max(8, rawHigh - rawLow);
  const low = Math.max(config.min, rawLow - span * 0.15);
  const high = Math.min(config.max, rawHigh + span * 0.15);
  const safeSpan = Math.max(1, high - low);
  const x = (at: number) => 42 + 342 * at / Math.max(1 / fps, clip.length);
  const y = (value: number) => 150 - 130 * (value - low) / safeSpan;
  const atFromSvgX = (svgX: number) => clamp(roundTime(((svgX - 42) / 342) * clip.length, fps), 0, clip.length);
  const valueFromSvgY = (svgY: number) => Number(clamp(low + ((150 - svgY) / 130) * safeSpan, config.min, config.max).toFixed(1));
  const times = [...new Set([0, clip.length, ...Array.from({ length: 95 }, (_, i) => clip.length * (i + 1) / 96),
    ...points.flatMap(({ at }) => [Math.max(0, at - 1e-6), at])])].sort((a, b) => a - b);
  const line = times.map((at) => `${x(at)},${y(poseAt(clip, at)[channel])}`).join(" ");
  const handles = selected?.curves?.[channel];
  const begin = previous?.at ?? 0;
  const startValue = previous?.[channel] ?? clip[channel];
  const endValue = selected?.[channel] ?? startValue;
  const duration = (selected?.at ?? begin) - begin;

  function update(at: number, value: number, original?: number, curve?: CurveHandles) {
    const keys = clip.keys.map((key): Key => {
      if (key.at !== original) return key;
      const curves = { ...key.curves };
      delete curves[channel];
      return { ...key, [channel]: undefined, curves: Object.keys(curves).length ? curves : undefined };
    }).filter((key) => keyChannels.some((name) => typeof key[name] === "number"));
    const isMoving = original !== undefined && Math.abs(at - original) > 0.000001;
    const occupied = keys.filter((key) => typeof key[channel] === "number").map((key) => key.at);
    const targetAt = isMoving
      ? resolveUnoccupiedKeyTime(occupied, at, fps, clip.length, (t) => roundTime(t, fps))
      : at;
    if (targetAt === undefined) return;
    const target = keys.find((key) => Math.abs(key.at - targetAt) <= 0.000001);
    const updated = { ...target, at: targetAt, [channel]: clamp(value, config.min, config.max),
      curves: curve ? { ...target?.curves, [channel]: curve } : target?.curves };
    change([...keys.filter((key) => Math.abs(key.at - targetAt) > 0.000001), updated].sort((a, b) => a.at - b.at));
    setRequested(targetAt);
  }

  function remove() {
    if (!selected) return;
    change(clip.keys.flatMap((key) => {
      if (key.at !== selected.at) return [key];
      const curves = { ...key.curves };
      delete curves[channel];
      const remainder = { ...key, [channel]: undefined, curves: Object.keys(curves).length ? curves : undefined };
      return keyChannels.some((name) => typeof remainder[name] === "number") ? [remainder] : [];
    }));
    setRequested(undefined);
  }

  const pointerToSvg = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      sx: ((clientX - rect.left) / rect.width) * 400,
      sy: ((clientY - rect.top) / rect.height) * 180,
    };
  };

  return <div className="editor-form keyframe-graph">
    <label className="field">Parameter
      <Select aria-label="Graph parameter" value={channel} onChange={(value) => setChannel(value as KeyChannel)}>
        {keyChannels.map((name) => <option key={name} value={name}>{channels[name].name}</option>)}
      </Select>
    </label>
    <svg
      ref={svgRef}
      className="interactive-curve-svg"
      viewBox="0 0 400 180"
      role="img"
      aria-label={`${config.name} by time — drag points or handles with your cursor`}
      onPointerMove={(event) => {
        if (!dragState || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const pos = pointerToSvg(event.clientX, event.clientY);
        if (!pos) return;
        if (dragState.kind === "key") {
          const desiredAt = atFromSvgX(pos.sx);
          const safeAt = resolveUnoccupiedKeyTime(
            dragState.occupiedAts,
            desiredAt,
            fps,
            clip.length,
            (t) => roundTime(t, fps),
          );
          if (safeAt === undefined) return;
          const nextVal = clamp(valueFromSvgY(pos.sy), config.min, config.max);
          const host = dragState.baseKeys.find((entry) => Math.abs(entry.at - safeAt) <= 0.000001);
          const curveHandle = dragState.originCurves?.[channel];
          const updated: Key = {
            ...host,
            at: safeAt,
            [channel]: nextVal,
            curves: curveHandle ? { ...host?.curves, [channel]: curveHandle } : host?.curves,
          };
          change([
            ...dragState.baseKeys.filter((entry) => Math.abs(entry.at - safeAt) > 0.000001),
            updated,
          ].sort((a, b) => a.at - b.at));
          setRequested(safeAt);
          seek(clip.start + safeAt);
        } else if (selected && Math.abs(endValue - startValue) > 0.0001) {
          const valAtPos = low + ((150 - pos.sy) / 130) * safeSpan;
          const norm = clamp((valAtPos - startValue) / (endValue - startValue), 0, 1);
          const cur: CurveHandles = handles ? [...handles] : [0, 1];
          cur[dragState.handle] = dragState.handle === 0 ? Math.min(norm, cur[1]) : Math.max(norm, cur[0]);
          update(selected.at, endValue, selected.at, cur);
        }
      }}
      onPointerUp={() => setDragState(null)}
      onPointerCancel={() => setDragState(null)}
    >
      <line x1="42" x2="384" y1="150" y2="150" className="graph-axis" />
      <line x1="42" x2="42" y1="20" y2="150" className="graph-axis" />
      <text x="36" y="24" textAnchor="end">{Number(high.toFixed(1))}</text>
      <text x="36" y="150" textAnchor="end">{Number(low.toFixed(1))}</text>
      <text x="42" y="170">0 s</text>
      <text x="384" y="170" textAnchor="end">{Number(clip.length.toFixed(2))} s</text>
      <polyline className="graph-curve" points={line} />
      {handles && selected && duration > 0 && handles.map((position, handle) => {
        const t = x(begin + duration * (handle + 1) / 3);
        const v = y(startValue + (endValue - startValue) * position);
        return <g key={handle}>
          <line className="graph-axis" x1={x(handle ? selected.at : begin)} x2={t} y1={y(handle ? endValue : startValue)} y2={v} />
          <rect
            className="graph-point is-draggable"
            x={t - 5}
            y={v - 5}
            width="10"
            height="10"
            rx="2"
            onPointerDown={(event) => {
              event.stopPropagation();
              svgRef.current?.setPointerCapture(event.pointerId);
              setDragState({ kind: "handle", handle: handle as 0 | 1 });
            }}
          />
        </g>;
      })}
      {points.map((point) => (
        <circle
          key={point.at}
          cx={x(point.at)}
          cy={y(point[channel]!)}
          className={`${selected === point ? "graph-point selected" : "graph-point"} is-draggable`}
          r="6"
          onPointerDown={(event) => {
            event.stopPropagation();
            setRequested(point.at);
            seek(clip.start + point.at);
            const baseKeys = clip.keys
              .map((item): Key => {
                if (Math.abs(item.at - point.at) > 0.000001) return item;
                const curves = { ...item.curves };
                delete curves[channel];
                return { ...item, [channel]: undefined, curves: Object.keys(curves).length ? curves : undefined };
              })
              .filter((item) => keyChannels.some((name) => typeof item[name] === "number"));
            svgRef.current?.setPointerCapture(event.pointerId);
            setDragState({
              kind: "key",
              baseKeys,
              originAt: point.at,
              originCurves: point.curves,
              occupiedAts: points.filter((p) => Math.abs(p.at - point.at) > 0.000001).map((p) => p.at),
            });
          }}
        />
      ))}
    </svg>
    <button type="button" onClick={() => {
      const at = clamp(roundTime(playhead - clip.start, fps), 0, clip.length);
      const key = points.find((point) => point.at === at);
      if (key) setRequested(at);
      else update(at, poseAt(clip, at)[channel]);
    }}>Add parameter key at playhead</button>
    {selected && <form key={`${channel}:${selected.at}:${endValue}:${handles}`} className="editor-form" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const at = Number(data.get("at"));
      const value = Number(data.get("value"));
      if (!Number.isFinite(at) || !Number.isFinite(value)) return;
      const curve: CurveHandles | undefined = data.has("curve") ? [
        clamp(Number(data.get("outgoing")) / 100, 0, 1),
        clamp(Number(data.get("incoming")) / 100, 0, 1),
      ] : undefined;
      if (curve && curve[0] > curve[1]) {
        setError("The outgoing handle must be at or below the incoming handle.");
        return;
      }
      setError("");
      update(clamp(roundTime(at, fps), 0, clip.length), value, selected.at, curve);
    }}>
      <label className="field">Keyframe
        <Select aria-label="Graph keyframe" value={String(selected.at)} onChange={(value) => {
          setRequested(Number(value)); seek(clip.start + Number(value));
        }}>{points.map(({ at }) => <option key={at} value={String(at)}>{at.toFixed(3)} s</option>)}</Select>
      </label>
      <label className="field">Time (seconds)<input name="at" type="number" step="any" min={0} max={clip.length}
        defaultValue={selected.at} required /></label>
      <label className="field">Value<input name="value" type="number" step="any" min={config.min} max={config.max}
        defaultValue={endValue} required /></label>
      <label className="field-check"><input name="curve" type="checkbox" defaultChecked={!!handles} /> Bézier easing into this key</label>
      <label className="field">Outgoing handle (%)<input name="outgoing" type="number" min={0} max={100} step="any"
        defaultValue={100 * (handles?.[0] ?? 0)} required /></label>
      <label className="field">Incoming handle (%)<input name="incoming" type="number" min={0} max={100} step="any"
        defaultValue={100 * (handles?.[1] ?? 1)} required /></label>
      {error && <p role="alert">{error}</p>}
      <div className="job-actions">
        <button type="submit" className="primary">Apply keyframe</button>
        <button type="button" onClick={remove}>Remove parameter key</button>
      </div>
    </form>}
  </div>;
}
