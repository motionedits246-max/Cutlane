import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { clamp, keyChannels, poseAt, roundTime, type Clip, type Key, type KeyChannel } from "./model";
import { Select } from "./select";
import { bezierHandles, curvePresets, resolveUnoccupiedKeyTime, type BezierHandles, type TransformCurve } from "./transform-curves";

const channels: Record<KeyChannel, { name: string; min: number; max: number; unit: string }> = {
  x: { name: "Position X", min: -150, max: 150, unit: "%" },
  y: { name: "Position Y", min: -150, max: 150, unit: "%" },
  scale: { name: "Scale", min: 5, max: 400, unit: "%" },
  rotation: { name: "Rotation", min: -720, max: 720, unit: "°" },
  opacity: { name: "Opacity", min: 0, max: 100, unit: "%" },
};
const fmt = (time: number) => time.toFixed(2);
const near = (a: number, b: number) => Math.abs(a - b) < .000001;
type UserCurve = { name: string; curve: BezierHandles };
const customStore = "cutlane.transform-curve-presets.v1";
function readCustomCurves(): UserCurve[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(customStore) ?? "[]");
    return Array.isArray(raw) ? raw.filter((p): p is UserCurve =>
      typeof p?.name === "string" && p.name.length > 0 && p.name.length <= 26 &&
      Array.isArray(p.curve) && p.curve.length === 4 && p.curve.every((v: unknown) => typeof v === "number" && Number.isFinite(v)) &&
      p.curve[0] >= 0 && p.curve[2] <= 1 && p.curve[0] <= p.curve[2] &&
      p.curve[1] >= -2 && p.curve[1] <= 3 && p.curve[3] >= -2 && p.curve[3] <= 3).slice(0, 16) : [];
  } catch { return []; }
}
function SavedCurves({ current, commit }: { current: BezierHandles; commit: (curve: BezierHandles) => void }) {
  const [saved, setSaved] = useState(readCustomCurves);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  function write(next: UserCurve[]) {
    try {
      localStorage.setItem(customStore, JSON.stringify(next));
      setSaved(next);
      return true;
    } catch { setStatus("Could not save on this device."); return false; }
  }
  const trimmed = name.trim();
  const conflict = saved.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  return <div className="curve-custom">
    <div className="curve-custom-toolbar">
      <input aria-label="Custom graph name" placeholder="Name your curve" maxLength={26} value={name}
        onChange={(event) => { setName(event.currentTarget.value); setStatus(""); }} />
      <button type="button" disabled={!trimmed || (!conflict && saved.length >= 16)} onClick={() => {
        const next = [{ name: trimmed, curve: current }, ...saved.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase())];
        if (write(next)) { setName(""); setStatus(`Saved ${trimmed}`); }
      }}>{conflict ? "Replace preset" : "Save custom preset"}</button>
      <span role="status">{status}</span>
    </div>
    {!!saved.length && <div className="curve-custom-list" aria-label="Saved custom presets">{saved.map(({ name: label, curve }) =>
      <div key={label} className="curve-custom-chip">
        <button type="button" aria-pressed={sameCurve(current, curve)} onClick={() => commit(curve)}>{label}</button>
        <button type="button" aria-label={`Remove preset ${label}`} onClick={() => {
          if (write(saved.filter((p) => p.name !== label))) setStatus(`Removed ${label}`);
        }}><Trash2 size={12} /></button>
      </div>)}</div>}
  </div>;
}
const sameCurve = (a: BezierHandles, b: BezierHandles) => a.every((v, i) => near(v, b[i]));
const graphSize = { left: 48, right: 460, top: 14, bottom: 120, width: 478, height: 145 };
const curveSize = { left: 11, right: 251, top: 9, bottom: 91, width: 262, height: 100 };
const ratio = (v: number) => clamp(v, 0, 1);
function xy(event: PointerEvent<SVGSVGElement>, width: number, height: number) {
  const box = event.currentTarget.getBoundingClientRect();
  return [(event.clientX - box.left) / Math.max(1, box.width) * width, (event.clientY - box.top) / Math.max(1, box.height) * height];
}

function withoutChannel(keys: Key[], channel: KeyChannel, at: number) {
  return keys.flatMap((key) => {
    if (!near(key.at, at)) return [key];
    const curves = { ...key.curves };
    delete curves[channel];
    const next = { ...key, [channel]: undefined, curves: Object.keys(curves).length ? curves : undefined };
    return keyChannels.some((name) => typeof next[name] === "number") ? [next] : [];
  });
}

function withChannel(keys: Key[], channel: KeyChannel, at: number, value: number, curve?: TransformCurve, from = at) {
  const base = withoutChannel(keys, channel, from);
  const slot = base.find((key) => near(key.at, at));
  return [...base.filter((key) => !near(key.at, at)), {
    ...slot, at, [channel]: value, curves: curve ? { ...slot?.curves, [channel]: curve } : slot?.curves,
  }].sort((a, b) => a.at - b.at);
}

function CurveCards({ current, onChange }: { current?: TransformCurve; onChange: (curve?: TransformCurve) => void }) {
  return <div className="curve-preset-grid" aria-label="Easing presets">
    {curvePresets.map(({ id, label, curve }) => {
      const chosen = curve ? !!current && sameCurve(bezierHandles(current), curve) : !current;
      return <button key={id} type="button" aria-pressed={chosen} title={id === "none" ? "Use the clip’s default interpolation" : label}
        onClick={() => onChange(curve)}>
        <svg className="curve-preset-icon" viewBox="0 0 32 20" aria-hidden="true">
          {curve ? <>
            <path className="curve-guide" d="M2,18H30V2 M2,10H30" />
            <path d={`M2,18 C${2 + 28*curve[0]},${18 - 16*curve[1]} ${2 + 28*curve[2]},${18 - 16*curve[3]} 30,2`} />
          </> : <path d="M21.5,10a5.5,5.5 0 1 1-11,0a5.5,5.5 0 1 1 11,0M12,6l8,8" />}
        </svg>
        <span>{label}</span>
      </button>;
    })}
  </div>;
}

function HandleEditor({ points, draft, commit, disabled }: {
  points: BezierHandles; draft: (curve?: BezierHandles) => void; commit: (curve: BezierHandles) => void; disabled: boolean;
}) {
  const active = useRef<{ pointer: number; slot: 0 | 2; initial: BezierHandles; latest?: BezierHandles } | undefined>(undefined);
  const { left, right, top, bottom, width, height } = curveSize;
  const x = (v: number) => left + v * (right - left);
  const low = Math.min(0, points[1], points[3]);
  const high = Math.max(1, points[1], points[3]);
  const y = (v: number) => bottom - (v - low) / (high - low) * (bottom - top);
  const numeric = (values: BezierHandles, slot: number, value: number) => {
    const copy = [...values] as BezierHandles;
    const bounded = ratio(Math.round(value * 1000) / 1000);
    copy[slot] = slot === 0 ? Math.min(bounded, copy[2]) : slot === 2 ? Math.max(bounded, copy[0]) : bounded;
    return copy;
  };
  return <fieldset className="curve-handle-editor" disabled={disabled}>
    <legend>Free curve</legend>
    <svg className="curve-handle-plot" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="group"
      aria-label="Bézier control handles"
      onPointerMove={(event) => {
        const move = active.current;
        if (!move || move.pointer !== event.pointerId) return;
        const [sx, sy] = xy(event, width, height);
        move.latest = numeric(numeric(move.initial, move.slot, (sx-left)/(right-left)), move.slot+1, low + (bottom-sy)/(bottom-top) * (high-low));
        draft(move.latest);
      }}
      onPointerUp={(event) => {
        const move = active.current;
        if (!move || move.pointer !== event.pointerId) return;
        active.current = undefined;
        if (move.latest && !sameCurve(move.latest, move.initial)) commit(move.latest);
        draft(undefined);
      }}
      onLostPointerCapture={() => { if (active.current) { active.current = undefined; draft(undefined); } }}>
      <path className="curve-guide" d={`M${left} ${y(1)}V${y(0)}H${right} M${left} ${y(.5)}H${right} M${x(.5)} ${top}V${bottom}`} />
      <path className="graph-curve" d={`M${left} ${y(0)} C${x(points[0])} ${y(points[1])} ${x(points[2])} ${y(points[3])} ${right} ${y(1)}`} />
      {([0, 2] as const).map((slot) => <g key={slot}>
        <line className="curve-arm" x1={slot ? right : left} y1={y(slot ? 1 : 0)} x2={x(points[slot])} y2={y(points[slot+1])} />
        <circle className="curve-handle" aria-label={slot === 0 ? "Outgoing handle" : "Incoming handle"}
          cx={x(points[slot])} cy={y(points[slot+1])} r="6" role="button" tabIndex={disabled ? -1 : 0}
          onPointerDown={(event) => {
            if (disabled || event.button !== 0) return;
            event.stopPropagation();
            active.current = { pointer: event.pointerId, slot, initial: points };
            event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
          }}
          onKeyDown={(event) => {
            if (disabled || !["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(event.key)) return;
            event.stopPropagation();
            event.preventDefault();
            const axis = event.key === "ArrowUp" || event.key === "ArrowDown" ? slot + 1 : slot;
            const direction = event.key === "ArrowUp" || event.key === "ArrowRight" ? 1 : -1;
            commit(numeric(points, axis, points[axis] + direction * (event.shiftKey ? .05 : .01)));
          }} />
      </g>)}
    </svg>
    <div className="curve-handle-labels"><span>Start</span><span>Time →</span><span>End</span></div>
  </fieldset>;
}

export function KeyframeGraph({ clip, fps, playhead, seek, change }: {
  clip: Clip; fps: number; playhead: number; seek: (time: number) => void; change: (keys: Key[]) => void;
}) {
  const [channel, setChannel] = useState<KeyChannel>(() => keyChannels.find((k) => clip.keys.some((key) => typeof key[k] === "number")) ?? "scale");
  const [requested, setRequested] = useState<number>();
  const [keyDraft, setKeyDraft] = useState<Key[]>();
  const [curveDraft, setCurveDraft] = useState<BezierHandles>();
  const drag = useRef<{ pointer: number; original: number; curve?: TransformCurve; latest?: Key[]; low: number; span: number } | undefined>(undefined);
  const config = channels[channel];
  const current = clamp(playhead - clip.start, 0, clip.length);
  const keys = keyDraft ?? clip.keys;
  const points = keys.filter((key) => typeof key[channel] === "number");
  const selected = points.find(({ at }) => requested !== undefined && near(at, requested)) ??
    points.find(({ at }) => at >= current && at > 0) ?? points.at(-1);
  const index = selected ? points.indexOf(selected) : -1;
  const begin = points[index - 1]?.at ?? 0;
  const end = selected?.at ?? begin;
  const duration = end - begin;
  const stored = selected?.curves?.[channel];
  const curveClip = curveDraft && selected ? { ...clip, keys: withChannel(keys, channel, end, selected[channel]!, curveDraft) } : { ...clip, keys };
  const currentCurve = curveDraft ?? stored;
  const handles = bezierHandles(currentCurve, clip.interpolation === "smooth");
  const base = clip[channel];
  const lowKey = Math.min(base, ...points.map((key) => key[channel]!));
  const highKey = Math.max(base, ...points.map((key) => key[channel]!));
  const margin = Math.max((highKey - lowKey) * .12, 2);
  const low = drag.current?.low ?? Math.max(config.min, lowKey - margin);
  const span = drag.current?.span ?? Math.max(1, Math.min(config.max, highKey + margin) - low);
  const { left, right, top, bottom, width, height } = graphSize;
  const x = (at: number) => left + (right-left) * at / Math.max(1/fps, clip.length);
  const y = (v: number) => bottom - (bottom-top) * ratio((v-low)/span);
  const fromX = (pos: number) => clamp(roundTime((pos-left)/(right-left) * clip.length, fps), 0, clip.length);
  const evaluated = (at: number) => poseAt(curveClip, at)[channel];
  const draw = (a: number, b: number, n: number, addKeys = false) => {
    const samples = Array.from({ length: n + 1 }, (_, i) => a + (b-a) * i/n);
    if (addKeys) samples.push(...points.flatMap(({ at }) => [Math.max(a, at-1e-7), at]));
    return samples.sort((a, b) => a-b).map((at) => `${x(at)},${y(evaluated(at))}`).join(" ");
  };
  function curveEdit(next?: TransformCurve) {
    if (selected && duration > 0) change(withChannel(clip.keys, channel, end, selected[channel]!, next));
  }
  function place(at: number, value: number, from?: number, curve?: TransformCurve) {
    const occupied = points.filter((key) => from === undefined || !near(key.at, from)).map((key) => key.at);
    const to = from === undefined || near(at, from)
      ? at : resolveUnoccupiedKeyTime(occupied, at, fps, clip.length, (t) => roundTime(t, fps));
    if (to !== undefined) {
      setRequested(to);
      change(withChannel(clip.keys, channel, to, clamp(value, config.min, config.max), curve, from));
      seek(clip.start + to);
    }
  }
  return <div className="editor-form keyframe-graph transform-keyframe-graph">
    <div className="graph-toolbar">
      <Select aria-label="Graph parameter" value={channel} onChange={(value) => { setChannel(value as KeyChannel); setRequested(undefined); }}>
        {keyChannels.map((name) => <option key={name} value={name}>{channels[name].name}</option>)}
      </Select>
      <button type="button" onClick={() => {
        const at = clamp(roundTime(current, fps), 0, clip.length);
        if (points.some((point) => near(point.at, at))) setRequested(at);
        else place(at, evaluated(at));
      }}><Plus size={14} /> Add keyframe</button>
    </div>
    <svg className="interactive-curve-svg transform-value-plot" viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none" role="group" aria-label={`${config.name} by time`}
      onPointerDown={(event) => { if (event.button === 0) seek(clip.start + fromX(xy(event, width, height)[0])); }}
      onPointerMove={(event) => {
        const move = drag.current;
        if (!move || move.pointer !== event.pointerId) return;
        const [sx, sy] = xy(event, width, height);
        const at = resolveUnoccupiedKeyTime(clip.keys.filter((key) => typeof key[channel] === "number" && !near(key.at, move.original))
          .map((key) => key.at), fromX(sx), fps, clip.length, (t) => roundTime(t, fps));
        if (at === undefined) return;
        const value = Number(clamp(move.low + (bottom-sy)/(bottom-top)*move.span, config.min, config.max).toFixed(2));
        move.latest = withChannel(clip.keys, channel, at, value, move.curve, move.original);
        setKeyDraft(move.latest); setRequested(at); seek(clip.start + at);
      }}
      onPointerUp={(event) => {
        const move = drag.current;
        if (!move || move.pointer !== event.pointerId) return;
        drag.current = undefined;
        setKeyDraft(undefined);
        if (move.latest) change(move.latest);
      }}
      onLostPointerCapture={() => {
        const move = drag.current;
        if (!move) return;
        drag.current = undefined; setKeyDraft(undefined); setRequested(move.original);
      }}>
      {duration > 0 && <rect className="graph-interval" x={x(begin)} y={top} width={x(end)-x(begin)} height={bottom-top} />}
      {[0, .25, .5, .75, 1].map((tick) => <g key={tick}>
        <line className="curve-guide" x1={left} x2={right} y1={y(low+span*tick)} y2={y(low+span*tick)} />
        <text x={left-5} y={y(low+span*tick)+3} textAnchor="end">{Math.round(low+span*tick)}{config.unit}</text>
      </g>)}
      <polyline className="graph-curve graph-overview" points={draw(0, clip.length, 112, true)} />
      {duration > 0 && <polyline className="graph-curve graph-highlight" points={draw(begin, end, 72)} />}
      <line className="graph-playhead" x1={x(current)} x2={x(current)} y1={top} y2={bottom} />
      <text x={left} y={height-7}>0 s</text>
      <text x={right} y={height-7} textAnchor="end">{fmt(clip.length)} s</text>
      {points.map((point) => <rect key={point.at} role="button" tabIndex={0} aria-label={`Select ${config.name} key at ${fmt(point.at)} seconds`}
        x={x(point.at)-4.5} y={y(point[channel]!)-4.5} width="9" height="9" rx="1"
        transform={`rotate(45 ${x(point.at)} ${y(point[channel]!)})`}
        className={`graph-point is-draggable ${selected === point ? "selected" : ""}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          setRequested(point.at); seek(clip.start + point.at);
          drag.current = { pointer: event.pointerId, original: point.at, curve: point.curves?.[channel], low, span };
          event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault(); setRequested(point.at); seek(clip.start + point.at);
          }
        }} />)}
    </svg>
    <div className="graph-scrub"><label htmlFor="graph-preview-time">Preview</label><input id="graph-preview-time" type="range" min={0}
      max={clip.length} step={1/fps} value={current} onChange={(event) => seek(clip.start + event.currentTarget.valueAsNumber)} />
      <output>{fmt(current)} s</output></div>
    {selected ? <form key={`${channel}:${end}:${selected[channel]}`} className="graph-key-form" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      place(clamp(roundTime(Number(data.get("at")), fps), 0, clip.length), Number(data.get("value")), end, stored);
    }}>
      <Select aria-label="Graph keyframe" value={String(end)} onChange={(value) => { setRequested(Number(value)); seek(clip.start + Number(value)); }}>
        {points.map(({ at }) => <option key={at} value={String(at)}>{fmt(at)} s</option>)}
      </Select>
      <label>Time (s)<input name="at" type="number" min={0} max={clip.length} step="any" defaultValue={end} required /></label>
      <label>Value ({config.unit})<input name="value" type="number" min={config.min} max={config.max} step="any" defaultValue={selected[channel]} required /></label>
      <button type="submit">Apply</button>
      <button type="button" title="Remove parameter key" aria-label="Remove parameter key" onClick={() => {
        change(withoutChannel(clip.keys, channel, end)); setRequested(undefined);
      }}><Trash2 size={15} /></button>
    </form> : <p className="curve-help">Add a keyframe at the start, scrub ahead, then add another and change its value.</p>}
    {duration > 0 ? <section className="curve-easing" aria-label="Interval easing">
      <header><strong>Interval easing</strong><span>{fmt(begin)} → {fmt(end)} s</span></header>
      <div className="curve-easing-layout">
        <CurveCards current={currentCurve} onChange={curveEdit} />
        <HandleEditor points={handles} draft={setCurveDraft} commit={curveEdit} disabled={false} />
      </div>
      <SavedCurves current={handles} commit={curveEdit} />
      <p className="curve-help">Drag both handles to change the timing without moving either keyframe. Arrow keys fine-tune a focused handle.</p>
    </section> : selected && <p className="curve-help">Select the keyframe at the end of the interval to edit its easing.</p>}
  </div>;
}
