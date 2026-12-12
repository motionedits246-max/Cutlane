import { useRef, useState, type PointerEvent } from "react";
import { envelopeBounds, readEnvelope, type AudioEnvelope, type AudioPoint } from "./audio-mix";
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
