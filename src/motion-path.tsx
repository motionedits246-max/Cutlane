import { useRef, useState, type PointerEvent } from "react";
import { clamp, poseAt, type Clip, type Key } from "./model";
import { bezierHandles } from "./transform-curves";

type Point = { x: number; y: number };
type Control = Point & { name: string; edit: (point: Point) => Key[]; handle?: boolean };
const arrowSteps: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

export function MotionPath({ clip, time, fps, setKeys }: {
  clip: Clip; time: number; fps: number; setKeys: (keys: Key[]) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; control: Control; latest?: Key[] }>(undefined);
  const [draft, setDraft] = useState<Key[]>();
  const keys = draft ?? clip.keys;
  const painted = draft ? { ...clip, keys } : clip;
  const positional = keys.filter((key) => key.x !== undefined || key.y !== undefined);
  if (!positional.length) return null;
  const start = poseAt(painted, 0);
  const anchored = positional[0].at <= 0 ? positional : [{ at: 0, x: start.x, y: start.y }, ...positional];
  const next = anchored.findIndex((key) => key.at > time - clip.start);
  const active = next < 0 ? anchored.length - 1 : Math.max(1, next);
  const endKey = anchored[Math.min(active, anchored.length - 1)];
  const firstKey = anchored[Math.max(0, active - 1)];
  const endpoint = (key: Key) => poseAt(painted, key.at);
  const begin = endpoint(firstKey), end = endpoint(endKey);
  const positionControls = positional.filter((key, i) => i % Math.ceil(positional.length / 36) === 0 ||
    key === firstKey || key === endKey || key === positional.at(-1));
  const controls: Control[] = positionControls.map((key) => ({
    ...endpoint(key), name: `Move position keyframe at ${(Math.round(key.at * fps) / fps).toFixed(2)} seconds`,
    edit: ({ x, y }) => keys.map((entry) => entry.at === key.at ? { ...entry, x, y } : entry),
  }));
  if (endKey !== firstKey && (end.x !== begin.x || end.y !== begin.y)) {
    const handles = (axis: "x" | "y") => bezierHandles(endKey.curves?.[axis], clip.interpolation === "smooth");
    const centers = [0, 1].map((i) => ({
      x: begin.x + (end.x - begin.x) * handles("x")[2 * i + 1], y: begin.y + (end.y - begin.y) * handles("y")[2 * i + 1],
    }));
    centers.forEach((center, i) => controls.push({
      ...center, name: i ? "Drag incoming curve handle" : "Drag outgoing curve handle", handle: true,
      edit: (point) => {
        const curves = { ...endKey.curves };
        for (const axis of ["x", "y"] as const) {
          if (Math.abs(end[axis] - begin[axis]) < 0.001) continue;
          const values = [...handles(axis)] as ReturnType<typeof handles>;
          values[2 * i + 1] = clamp((point[axis] - begin[axis]) / (end[axis] - begin[axis]), 0, 1);
          curves[axis] = values;
        }
        return keys.map((entry) => entry.at === endKey.at ? { ...entry, x: end.x, y: end.y, curves } : entry);
      },
    }));
  }
  const path = Array.from({ length: 91 }, (_, i) => {
    const point = endpoint({ at: (anchored.at(-1)?.at ?? 0) * i / 90 });
    return `${point.x + 50},${point.y + 50}`;
  }).join(" ");
  function move(event: PointerEvent<HTMLButtonElement>) {
    const running = drag.current;
    const rect = surface.current?.getBoundingClientRect();
    if (!running || event.pointerId !== running.pointer || !rect) return;
    const point = {
      x: clamp((event.clientX - rect.left) / rect.width * 100 - 50, -150, 150),
      y: clamp((event.clientY - rect.top) / rect.height * 100 - 50, -150, 150),
    };
    running.latest = running.control.edit(point);
    setDraft(running.latest);
  }
  return <div className="viewer-motion-path" ref={surface} aria-label="Clip motion path">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={path} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
    {controls.map((control, index) => <button type="button" key={index}
      aria-label={control.name} title={control.name} className={control.handle ? "motion-handle" : "motion-key"}
      style={{ left: `${control.x + 50}%`, top: `${control.y + 50}%` }}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { control, pointer: event.pointerId };
      }}
      onPointerMove={move}
      onPointerUp={() => {
        const latest = drag.current?.latest;
        drag.current = undefined;
        setDraft(undefined);
        if (latest) setKeys(latest);
      }}
      onLostPointerCapture={() => { drag.current = undefined; setDraft(undefined); }}
      onKeyDown={(event) => {
        const delta = arrowSteps[event.key];
        if (!delta) return;
        event.stopPropagation();
        event.preventDefault();
        setKeys(control.edit({ x: clamp(control.x + delta[0], -150, 150), y: clamp(control.y + delta[1], -150, 150) }));
      }} />)}
  </div>;
}
