import { useRef, useState, type PointerEvent } from "react";
import { editGainKey, envelopeBounds, gainKeyAt, gainKeyDecibels, gainKeyTime, readEnvelope, type AudioEnvelope, type AudioPoint } from "./audio-mix";
import { clamp, roundTime } from "./model";

export function AudioEnvelopeCurve({ channel, points = [], baseValue, displayMax, current, length, fps, onChange }: {
  channel: AudioEnvelope;
  points?: AudioPoint[];
  baseValue?: number;
  displayMax?: number;
  current: number;
  length: number;
  fps: number;
  onChange: (points: AudioPoint[]) => void;
}) {
  const [draft, setDraft] = useState<AudioPoint[]>();
  const drag = useRef<{ pointer: number; points: AudioPoint[] }>(null);
  const { min, max: defaultMax, fallback, label } = envelopeBounds[channel];
  const max = displayMax ?? defaultMax;
  const nominal = baseValue ?? fallback;
  const safeFps = Math.max(1, fps);
  const frameStep = 1 / safeFps;
  const frameEps = frameStep * 0.5;
  const selectedTime = clamp(roundTime(current, fps), 0, length);
  const valueAt = (at: number) => readEnvelope(draft ?? points, at, nominal);
  const curve = [
    { at: 0, value: valueAt(0) },
    ...(draft ?? points).filter(({ at }) => at > 0 && at < length),
    { at: length, value: valueAt(length) },
  ];
  const y = (value: number) => 4 + 24 * (max - value) / (max - min);
  const line = curve.map(({ at, value }) => `${1000 * at / length},${y(value)}`).join(" ");

  function insertDrawn(rows: AudioPoint[], at: number, value: number) {
    const existingIdx = rows.findIndex((point) => Math.abs(point.at - at) <= frameEps);
    if (existingIdx >= 0) {
      return rows.map((point, index) => (index === existingIdx ? { ...point, value } : point));
    }
    return [...rows, { at, value }].sort((a, b) => a.at - b.at).slice(0, 64);
  }

  function draw(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const at = clamp(roundTime(x * length, fps), 0, length);
    const vertical = (event.clientY - bounds.top) / bounds.height;
    const fraction = clamp((32 * vertical - 4) / 24, 0, 1);
    gesture.points = insertDrawn(gesture.points, at, Math.round(max - fraction * (max - min)));
    setDraft(gesture.points);
  }

  return <div className="audio-envelope" role="slider" tabIndex={0} aria-label={label}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(valueAt(selectedTime))}
    title={`${label} · drag to draw, Alt-click to remove a point`}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      if (event.altKey) {
        const bounds = event.currentTarget.getBoundingClientRect();
        const clickX = event.clientX - bounds.left;
        const clickTime = length * clamp(clickX / Math.max(1, bounds.width), 0, 1);
        const maxTimeDist = Math.max(frameStep, (12 / Math.max(1, bounds.width)) * length);
        let closestIdx = -1;
        let closestDist = Infinity;
        points.forEach((point, idx) => {
          const dist = Math.abs(point.at - clickTime);
          if (dist <= maxTimeDist && dist < closestDist) {
            closestDist = dist;
            closestIdx = idx;
          }
        });
        if (closestIdx >= 0) {
          onChange(points.filter((_, idx) => idx !== closestIdx));
        }
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointer: event.pointerId, points };
      draw(event);
    }}
    onPointerMove={(event) => { if (drag.current) { event.stopPropagation(); draw(event); } }}
    onPointerUp={(event) => {
      if (drag.current?.pointer !== event.pointerId) return;
      event.stopPropagation();
      onChange(drag.current.points);
      drag.current = null;
      setDraft(undefined);
    }}
    onLostPointerCapture={(event) => { event.stopPropagation(); drag.current = null; setDraft(undefined); }}
    onDoubleClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => {
      const delta = event.key === "ArrowUp" ? 5 : event.key === "ArrowDown" ? -5 : 0;
      if (!delta && event.key !== "Delete") return;
      event.preventDefault();
      event.stopPropagation();
      if (!delta) {
        const nextPoints = points.filter((point) => Math.abs(point.at - selectedTime) > frameEps);
        if (nextPoints.length !== points.length) onChange(nextPoints);
        return;
      }
      const existingIdx = points.findIndex((point) => Math.abs(point.at - selectedTime) <= frameEps);
      const baseCurrent = existingIdx >= 0 ? points[existingIdx].value : valueAt(selectedTime);
      const nextValue = Math.round(clamp(baseCurrent + delta, min, max));
      const nextPoints = existingIdx >= 0
        ? points.map((point, index) => (index === existingIdx ? { ...point, value: nextValue } : point))
        : [...points, { at: selectedTime, value: nextValue }].sort((a, b) => a.at - b.at).slice(0, 64);
      onChange(nextPoints);
    }}>
    <svg viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={line} vectorEffect="non-scaling-stroke" />
    </svg>
    {(draft ?? points).map((point, index) => <span key={index} aria-hidden="true"
      style={{ left: `${100 * point.at / length}%`, top: `${100 * y(point.value) / 32}%` }} />)}
  </div>;
}

const gainY = (gain: number) => 10 + 80 * (1 - clamp(gain, 0, 200) / 200);
const zeroLine = gainY(100);

export function VolumeKeyframes({ points = [], length, fps, editable, seek, onChange }: {
  points?: AudioPoint[];
  length: number;
  fps: number;
  editable: boolean;
  seek: (at: number) => void;
  onChange: (points: AudioPoint[]) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; base: AudioPoint[]; point: AudioPoint; next: AudioPoint[]; moved: boolean }>(null);
  const [draft, setDraft] = useState<AudioPoint[]>();
  const [readout, setReadout] = useState<AudioPoint>();
  const rows = draft ?? points;
  const x = (at: number) => 100 * at / length;
  const line: string[] = [];
  const steps = [gainKeyAt(rows, 0) ?? { at: 0, value: readEnvelope(rows, 0, 100) },
    ...rows.filter(({ at }) => at > 0 && at < length),
    gainKeyAt(rows, length) ?? { at: length, value: readEnvelope(rows, length, 100) }];
  for (const [index, point] of steps.entries()) {
    const prior = steps[index - 1];
    if (prior && point.curve) {
      for (let step = 1; step < 12; step++) {
        const at = prior.at + (point.at - prior.at) * step / 12;
        line.push(`${x(at)},${gainY(readEnvelope(rows, at, 100))}`);
      }
    }
    line.push(`${x(point.at)},${gainY(point.value)}`);
  }
  const path = line.join(" ");

  function start(event: PointerEvent<SVGPolylineElement | HTMLButtonElement>, point?: AudioPoint) {
    const box = root.current;
    if (!box || event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.stopPropagation();
    if (point && event.altKey) {
      setReadout(undefined);
      onChange(points.filter((item) => item !== point));
      return;
    }
    const bounds = box.getBoundingClientRect();
    const at = gainKeyTime((event.clientX - bounds.left) * length / bounds.width, length, fps);
    const base = point ? points : editGainKey(points, at, readEnvelope(points, at, 100), length, fps);
    const key = point ?? gainKeyAt(base, at);
    if (!key) return;
    box.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, base, point: key, next: base, moved: false };
    setDraft(base);
    setReadout(key);
  }

  function finish(event: PointerEvent<HTMLDivElement>, apply: boolean) {
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    event.stopPropagation();
    drag.current = null;
    setDraft(undefined);
    setReadout(undefined);
    if (apply) {
      if (gesture.next !== points) onChange(gesture.next);
      if (!gesture.moved) seek(gesture.point.at);
    }
  }

  return <div ref={root} className={`clip-volume-curve${editable ? " editable" : ""}`}
    role={editable ? "group" : undefined} aria-label={editable ? "Volume keyframes" : undefined}
    aria-hidden={editable ? undefined : true}
    onPointerMove={(event) => {
      const gesture = drag.current;
      if (!gesture || gesture.pointer !== event.pointerId) return;
      event.stopPropagation();
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 3) return;
      gesture.moved = true;
      const { width, height } = event.currentTarget.getBoundingClientRect();
      const { point, base } = gesture;
      const at = dx === 0 ? point.at : point.at + dx * length / width;
      const gain = clamp(point.value - dy * 250 / height, 0, 200);
      gesture.next = editGainKey(base, at, Math.round(gain * 10) / 10, length, fps, point);
      setDraft(gesture.next);
      setReadout(gesture.next[base.indexOf(point)]);
    }}
    onPointerUp={(event) => finish(event, true)}
    onPointerCancel={(event) => finish(event, false)}
    onLostPointerCapture={(event) => finish(event, false)}
    onDoubleClick={(event) => event.stopPropagation()}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {rows.length > 0 && <line className="clip-volume-reference" x1="0" y1={zeroLine} x2="100" y2={zeroLine} vectorEffect="non-scaling-stroke" />}
      <polyline className="clip-volume-line" points={path} vectorEffect="non-scaling-stroke" />
      {editable && <polyline className="clip-volume-hit" points={path} vectorEffect="non-scaling-stroke" onPointerDown={(event) => start(event)}>
        <title>Click the line to add a volume keyframe</title>
      </polyline>}
    </svg>
    {rows.filter(({ at }) => at >= 0 && at <= length).map((point, index) => {
      const style = { left: `${x(point.at)}%`, top: `${gainY(point.value)}%` };
      if (!editable) return <span key={index} className="clip-volume-key" style={style} />;
      const label = `Volume keyframe ${index + 1} · ${point.at.toFixed(2)} s · ${gainKeyDecibels(point.value)}`;
      return <button key={index} type="button" className="clip-volume-key" style={style} aria-label={label}
        title={`${label}\nDrag to adjust. Alt-click or Delete to remove.`}
        onFocus={() => setReadout(point)} onBlur={() => setReadout(undefined)}
        onPointerEnter={() => { if (!drag.current) setReadout(point); }}
        onPointerLeave={() => { if (!drag.current) setReadout(undefined); }}
        onPointerDown={(event) => start(event, point)}
        onClick={(event) => { event.stopPropagation(); if (event.detail === 0) seek(point.at); }}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Delete", "Backspace", "Enter", " "].includes(event.key)) return;
          event.stopPropagation();
          if (event.key === "Enter" || event.key === " ") return;
          event.preventDefault();
          if (event.key === "Delete" || event.key === "Backspace") {
            setReadout(undefined);
            onChange(points.filter((item) => item !== point));
            return;
          }
          const time = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
          const level = event.key === "ArrowDown" ? -1 : event.key === "ArrowUp" ? 1 : 0;
          const at = point.at + time * (event.shiftKey ? 10 : 1) / fps;
          const gain = level && point.value === 0 && level > 0 ? 1 :
            point.value * Math.pow(10, level * (event.shiftKey ? 3 : .5) / 20);
          const next = editGainKey(points, at, gain, length, fps, point);
          if (next !== points) {
            onChange(next);
            setReadout(next[points.indexOf(point)]);
          }
        }} />;
    })}
    {editable && readout && <small className="clip-volume-db" aria-hidden="true"
      style={{ left: `clamp(25px, ${x(readout.at)}%, calc(100% - 25px))` }}>{gainKeyDecibels(readout.value)}</small>}
  </div>;
}
