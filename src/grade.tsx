import { Blend, Eye, EyeOff, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "./select";
import type { Clip } from "./model";

export type CurvePoint = [number, number];
export type Grade = {
  id: string;
  enabled: boolean;
  lift: [number, number, number];
  gamma: [number, number, number];
  gain: [number, number, number];
  exposure: number;
  contrast?: number;
  temperature?: number;
  tint?: number;
  saturation: number;
  hue: number;
  curves: {
    all: CurvePoint[];
    red: CurvePoint[];
    green: CurvePoint[];
    blue: CurvePoint[];
  };
};

const clip01 = (value: number) => Math.min(1, Math.max(0, value));
export const freshGrade = (id: string = crypto.randomUUID()): Grade => ({
  id,
  enabled: true,
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  exposure: 0,
  contrast: 1,
  temperature: 0,
  tint: 0,
  saturation: 1,
  hue: 0,
  curves: { all: [], red: [], green: [], blue: [] },
});
const channels = ["red", "green", "blue"] as const;
type Channel = "all" | (typeof channels)[number];
const rgb = ["#e97977", "#85c5a6", "#8db4ec"];

function curveAt(value: number, points: CurvePoint[]) {
  let a = 0,
    b = 0;
  for (const [x, y] of points) {
    if (value <= x) return b + ((y - b) * (value - a)) / (x - a);
    a = x;
    b = y;
  }
  return b + ((1 - b) * (value - a)) / (1 - a);
}

export function gradeTables(grade: Grade) {
  return channels.map((name, index) =>
    Array.from({ length: 256 }, (_, i) => {
      const balanced = [
        1 + (grade.temperature ?? 0) * 0.25,
        1 - (grade.tint ?? 0) * 0.2,
        1 - (grade.temperature ?? 0) * 0.25,
      ][index];
      const contrast = (i / 255 - 0.5) * (grade.contrast ?? 1) + 0.5;
      const input = clip01(
        contrast * 2 ** grade.exposure * balanced + grade.lift[index],
      );
      const primary = clip01(
        input ** (1 / grade.gamma[index]) * grade.gain[index],
      );
      return (
        Math.round(
          clip01(
            curveAt(curveAt(primary, grade.curves.all), grade.curves[name]),
          ) * 255,
        ) / 255
      );
    }),
  );
}

export function activeGrades(clip: Clip) {
  return clip.grades?.filter((grade) => grade.enabled) ?? [];
}

export function GradeEffects({
  grades,
  id,
}: {
  grades: Grade[];
  id: string;
}) {
  const operations = useMemo(
    () => grades.map((grade) => ({ grade, tables: gradeTables(grade) })),
    [grades],
  );
  return (
    <svg width="0" height="0" aria-hidden="true" className="filter-defs">
      <defs>
        <filter
          id={id}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          {operations.map(({ grade, tables }) => (
            <GradePrimitives key={grade.id} grade={grade} tables={tables} />
          ))}
        </filter>
      </defs>
    </svg>
  );
}

function GradePrimitives({
  grade,
  tables,
}: {
  grade: Grade;
  tables: number[][];
}) {
  return (
    <>
      <feComponentTransfer>
        <feFuncR type="table" tableValues={tables[0].join(" ")} />
        <feFuncG type="table" tableValues={tables[1].join(" ")} />
        <feFuncB type="table" tableValues={tables[2].join(" ")} />
      </feComponentTransfer>
      <feColorMatrix type="saturate" values={String(grade.saturation)} />
      {grade.hue !== 0 && (
        <feColorMatrix type="hueRotate" values={String(grade.hue)} />
      )}
    </>
  );
}

type Scope = "Waveform" | "RGB parade" | "Histogram" | "Vectorscope";
function Scopes({
  clip,
  stamp,
  bypass,
}: {
  clip: Clip;
  stamp: number;
  bypass: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scope, setScope] = useState<Scope>("Waveform");
  const [available, setAvailable] = useState(false);
  const grade = useMemo(
    () =>
      activeGrades(clip).map((item) => ({
        ...item,
        tables: gradeTables(item),
      })),
    [clip],
  );
  useEffect(() => {
    const scopeCanvas = canvas.current;
    const ctx = scopeCanvas?.getContext("2d");
    if (!ctx || !scopeCanvas) return;
    function draw() {
      if (!ctx || !scopeCanvas) return;
      const elements = Array.from(
        document.querySelectorAll<HTMLImageElement | HTMLVideoElement>(
          ".viewer-canvas [data-view-key]",
        ),
      );
      const source = elements
        .reverse()
        .find(
          (item) =>
            (item.dataset.viewKey === clip.id ||
              item.dataset.viewKey?.startsWith(`${clip.id}/`)) &&
            (item instanceof HTMLVideoElement
              ? item.readyState >= 2
              : item instanceof HTMLImageElement &&
                item.complete &&
                item.naturalWidth > 0),
        );
      const { width, height } = scopeCanvas;
      ctx.fillStyle = "#101216";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "#30323b";
      for (let row = 1; row < 4; row++) {
        ctx.beginPath();
        ctx.moveTo(0, (height * row) / 4);
        ctx.lineTo(width, (height * row) / 4);
        ctx.stroke();
      }
      if (!source) {
        setAvailable(false);
        return;
      }
      try {
        const sample = document.createElement("canvas");
        sample.width = 112;
        sample.height = 64;
        const reader = sample.getContext("2d", { willReadFrequently: true })!;
        reader.drawImage(source, 0, 0, sample.width, sample.height);
        const pixels = reader.getImageData(
          0,
          0,
          sample.width,
          sample.height,
        ).data;
        const bins = [
          new Uint32Array(128),
          new Uint32Array(128),
          new Uint32Array(128),
        ];
        ctx.globalAlpha = 0.19;
        for (let i = 0; i < pixels.length; i += 4) {
          if (!pixels[i + 3]) continue;
          let r = pixels[i] / 255,
            g = pixels[i + 1] / 255,
            b = pixels[i + 2] / 255;
          if (!bypass)
            for (const stage of grade) {
              r = stage.tables[0][Math.round(r * 255)];
              g = stage.tables[1][Math.round(g * 255)];
              b = stage.tables[2][Math.round(b * 255)];
              const luma = 0.213 * r + 0.715 * g + 0.072 * b;
              [r, g, b] = [r, g, b].map((value) =>
                clip01(luma + (value - luma) * stage.saturation),
              );
              const y = 0.213 * r + 0.715 * g + 0.072 * b;
              const cos = Math.cos((stage.hue * Math.PI) / 180),
                sin = Math.sin((stage.hue * Math.PI) / 180);
              [r, g, b] = [
                y +
                  cos * (r - y) +
                  sin * (-0.213 * r - 0.715 * g + 0.928 * b),
                y + cos * (g - y) + sin * (0.143 * r + 0.14 * g - 0.283 * b),
                y +
                  cos * (b - y) +
                  sin * (-0.787 * r + 0.715 * g + 0.072 * b),
              ].map(clip01);
            }
          const y = 0.213 * r + 0.715 * g + 0.072 * b;
          const x = ((i / 4) % sample.width) / sample.width;
          if (scope === "Waveform") {
            ctx.fillStyle = "#bfe4cf";
            ctx.fillRect(x * width, (1 - y) * (height - 1), 2, 2);
          } else if (scope === "Vectorscope") {
            ctx.fillStyle = "#a7d9c5";
            ctx.fillRect(
              width / 2 + (b - y) * height * 0.72,
              height / 2 - (r - y) * height * 0.72,
              2,
              2,
            );
          } else {
            [r, g, b].forEach((value, channel) => {
              if (scope === "Histogram")
                bins[channel][Math.min(127, Math.round(value * 127))]++;
              else {
                ctx.fillStyle = rgb[channel];
                ctx.fillRect(
                  ((channel + x) * width) / 3,
                  (1 - value) * (height - 1),
                  2,
                  2,
                );
              }
            });
          }
        }
        ctx.globalAlpha = 1;
        if (scope === "Histogram")
          bins.forEach((bin, channel) => {
            const peak = Math.max(1, ...bin);
            ctx.strokeStyle = rgb[channel];
            ctx.beginPath();
            bin.forEach((value, i) =>
              ctx.lineTo(
                (i * width) / 127,
                height - 1 - (value / peak) * (height - 4),
              ),
            );
            ctx.stroke();
          });
        setAvailable(true);
      } catch {
        setAvailable(false);
      } finally {
        ctx.globalAlpha = 1;
      }
    }
    draw();
    const timer = window.setInterval(draw, 300);
    return () => window.clearInterval(timer);
  }, [bypass, clip.id, grade, scope, Math.floor(stamp * 5)]);
  return (
    <div className="scopes">
      <div className="grade-header">
        <strong>Source scopes</strong>
        <Select
          aria-label="Scope"
          value={scope}
          onChange={(value) => setScope(value as Scope)}
        >
          {(
            ["Waveform", "RGB parade", "Histogram", "Vectorscope"] as const
          ).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
      </div>
      <div className="scope-display">
        <canvas ref={canvas} width={320} height={124} />
        {!available && (
          <span>Move the playhead over readable source media.</span>
        )}
      </div>
    </div>
  );
}

export const filmLookEffects = {
  e191: "Film grain", e033: "Halation", e031: "Bloom",
  e474: "Vignette", e175: "Gate weave", e035: "Lens flare",
} as const;

export function ColorWorkspace({
  clip,
  time,
  locked,
  edit,
  bypass,
  compare,
  toggleFilmEffect,
  gallery,
  addTimelineGrade,
}: {
  clip?: Clip;
  time: number;
  locked: boolean;
  edit: (grades: Grade[]) => void;
  bypass: boolean;
  compare: () => void;
  toggleFilmEffect?: (id: keyof typeof filmLookEffects) => void;
  gallery: () => void;
  addTimelineGrade?: () => void;
}) {
  const [stageId, setStageId] = useState("");
  const [channel, setChannel] = useState<Channel>("all");
  const [tab, setTab] = useState<"Primaries" | "Curves">("Primaries");
  if (!clip)
    return (
      <div className="color-empty">
        <Blend size={27} />
        <p>Select a visual clip or compound on the timeline to grade it.</p>
        <button onClick={gallery}>Grade gallery</button>
        {addTimelineGrade && <button onClick={addTimelineGrade}>Add timeline grade</button>}
      </div>
    );
  const grades = clip.grades ?? [];
  const existingStage = grades.find((item) => item.id === stageId) ?? grades[0];
  const stage = existingStage ?? freshGrade("preview-grade");
  function patch(delta: Partial<Grade>) {
    if (!existingStage) {
      const created = { ...freshGrade(), ...delta };
      edit([...grades, created]);
      setStageId(created.id);
      return;
    }
    edit(
      grades.map((item) => (item === existingStage ? { ...item, ...delta } : item)),
    );
  }
  const points = stage.curves[channel] ?? [];
  function placeCurvePoint(x: number, y: number, remove = false) {
    if (locked || x < .02 || x > .98) return;
    const next = points.filter(([px]) => Math.abs(x - px) > .04);
    if (!remove && next.length < 12) next.push([Number(x.toFixed(4)), Number(y.toFixed(4))]);
    patch({ curves: { ...stage.curves, [channel]: next.sort((a, b) => a[0] - b[0]) } });
  }

  function number(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    set: (value: number) => void,
  ) {
    return (
      <input
        aria-label={label}
        key={`${label}-${value}`}
        type="number"
        min={min}
        max={max}
        step={step}
        defaultValue={value}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        onBlur={(event) => {
          const n = event.currentTarget.valueAsNumber;
          const next = Number.isFinite(n)
            ? Math.max(min, Math.min(max, n))
            : value;
          event.currentTarget.value = String(next);
          if (next !== value) set(next);
        }}
      />
    );
  }
  return (
    <div className="color-workspace">
      <div className="grade-header">
        <strong>{clip.label}</strong>
        <button onClick={compare} aria-pressed={bypass}>
          {bypass ? "Show grade" : "Bypass preview"}
        </button>
      </div>
      <div className="job-actions">
        <button type="button" onClick={gallery}>Grade gallery</button>
        {addTimelineGrade && <button type="button" onClick={addTimelineGrade}>Add timeline grade</button>}
      </div>
      <fieldset disabled={locked}>
        {toggleFilmEffect && <details className="export-options">
          <summary>Film look effects</summary>
          <div className="job-actions">
            {Object.entries(filmLookEffects).map(([id, label]) => <button type="button" key={id}
              aria-pressed={clip.effects.includes(id)} onClick={() => toggleFilmEffect(id as keyof typeof filmLookEffects)}>{label}</button>)}
          </div>
        </details>}
        <div className="grade-node-list">
          {grades.map((item, index) => (
            <button
              key={item.id}
              className={existingStage === item ? "on" : ""}
              onClick={() => setStageId(item.id)}
            >
              {item.enabled ? <Blend size={13} /> : <EyeOff size={13} />}{" "}
              Grade {index + 1}
            </button>
          ))}
          <button
            onClick={() => {
              const next = freshGrade();
              edit([...grades, next]);
              setStageId(next.id);
            }}
          >
            <Plus size={15} /> Add grade
          </button>
        </div>
        {stage && (
          <>
            <div className="grade-header grade-actions">
              <div>
                {(["Primaries", "Curves"] as const).map((name) => (
                  <button
                    key={name}
                    aria-pressed={tab === name}
                    onClick={() => setTab(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div>
                <button
                  title="Bypass node"
                  aria-label="Bypass node"
                  onClick={() => patch({ enabled: !stage.enabled })}
                >
                  {stage.enabled ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>
                <button
                  title="Reset node"
                  aria-label="Reset node"
                  disabled={!existingStage}
                  onClick={() => patch(freshGrade(stage.id))}
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  title="Delete node"
                  aria-label="Delete node"
                  disabled={!existingStage}
                  onClick={() =>
                    edit(grades.filter((item) => item !== existingStage))
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            {tab === "Primaries" ? (
              <div className="color-primaries-layout">
                <div className="primaries">
                  {(["lift", "gamma", "gain"] as const).map((key) => (
                    <div key={key} className="primary-wheel-card">
                      <strong>{key}</strong>
                      <ColorWheel
                        name={key}
                        values={stage[key]}
                        disabled={locked}
                        change={(value) => patch({ [key]: value })}
                      />
                      <div className="primary-rgb-row">
                        {channels.map((color, index) => (
                          <label key={color} style={{ color: rgb[index] }}>
                            <span>{color[0].toUpperCase()}</span>
                            {number(
                              `${key} ${color}`,
                              stage[key][index],
                              key === "lift" ? -0.5 : 0.1,
                              key === "lift" ? 0.5 : 3,
                              0.01,
                              (value) => {
                                const values = [
                                  ...stage[key],
                                ] as Grade[typeof key];
                                values[index] = value;
                                patch({ [key]: values });
                              },
                            )}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grade-values">
                  <label>
                    Exposure{" "}
                    {number(
                      "Exposure stops",
                      stage.exposure,
                      -4,
                      4,
                      0.1,
                      (v) => patch({ exposure: v }),
                    )}
                  </label>
                  <label>
                    Contrast{" "}
                    {number(
                      "Grade contrast",
                      stage.contrast ?? 1,
                      0.25,
                      2.5,
                      0.01,
                      (v) => patch({ contrast: v }),
                    )}
                  </label>
                  <label>
                    Temperature{" "}
                    {number(
                      "Grade temperature",
                      stage.temperature ?? 0,
                      -1,
                      1,
                      0.01,
                      (v) => patch({ temperature: v }),
                    )}
                  </label>
                  <label>
                    Tint{" "}
                    {number("Grade tint", stage.tint ?? 0, -1, 1, 0.01, (v) =>
                      patch({ tint: v }),
                    )}
                  </label>
                  <label>
                    Saturation{" "}
                    {number(
                      "Grade saturation",
                      stage.saturation,
                      0,
                      2,
                      0.01,
                      (v) => patch({ saturation: v }),
                    )}
                  </label>
                  <label>
                    Hue{" "}
                    {number("Grade hue", stage.hue, -180, 180, 1, (v) =>
                      patch({ hue: v }),
                    )}
                  </label>
                </div>
              </div>
            ) : (
              <div className="grade-curves">
                <div>
                  {(["all", ...channels] as Channel[]).map((name) => (
                    <button
                      key={name}
                      aria-pressed={channel === name}
                      onClick={() => setChannel(name)}
                    >
                      {name === "all" ? "Master" : name}
                    </button>
                  ))}
                  <button
                    aria-label="Reset curve"
                    onClick={() =>
                      patch({ curves: { ...stage.curves, [channel]: [] } })
                    }
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>
                <svg
                  viewBox="0 0 100 100"
                  aria-label="Color curve"
                  onPointerDown={(event) => {
                    if (locked) return;
                    const bounds =
                      event.currentTarget.getBoundingClientRect();
                    const x = clip01(
                        (event.clientX - bounds.left) / bounds.width,
                      ),
                      y = clip01(
                        1 - (event.clientY - bounds.top) / bounds.height,
                      );
                    placeCurvePoint(x, y, event.shiftKey);
                  }}
                >
                  {[25, 50, 75].map((v) => (
                    <path
                      key={v}
                      d={`M${v} 0V100 M0 ${v}H100`}
                      stroke="#31343d"
                      strokeWidth=".35"
                    />
                  ))}
                  <polyline
                    fill="none"
                    stroke={
                      channel === "all"
                        ? "#e6d4a5"
                        : rgb[channels.indexOf(channel)]
                    }
                    strokeWidth="1.25"
                    points={[[0, 0], ...points, [1, 1]]
                      .map(([x, y]) => `${x * 100},${100 - y * 100}`)
                      .join(" ")}
                  />
                  {points.map(([x, y]) => (
                    <circle
                      key={x}
                      cx={x * 100}
                      cy={100 - y * 100}
                      r="2"
                      fill="#f4eee1"
                    />
                  ))}
                </svg>
                <small>
                  Click to place a point. Shift-click near a point to remove
                  it.
                </small>
                <form className="editor-form" onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  placeCurvePoint(Number(data.get("input")) / 100, Number(data.get("output")) / 100);
                }}>
                  <label className="field">Curve input (%)
                    <input name="input" type="number" min={2} max={98} defaultValue={50} required />
                  </label>
                  <label className="field">Curve output (%)
                    <input name="output" type="number" min={0} max={100} defaultValue={50} required />
                  </label>
                  <button type="submit" disabled={locked}>Set curve point</button>
                </form>
                <div className="curve-points">
                  {points.map(([x, y], index) => (
                    <label key={x}>
                      Point {index + 1}
                      {number(
                        `Point ${index + 1} output`,
                        y,
                        0,
                        1,
                        0.01,
                        (v) =>
                          patch({
                            curves: {
                              ...stage.curves,
                              [channel]: points.map((p, i) =>
                                i === index ? [x, v] : p,
                              ),
                            },
                          }),
                      )}
                      <button type="button" disabled={locked} onClick={() => patch({
                        curves: { ...stage.curves, [channel]: points.filter((_point, at) => at !== index) },
                      })}>
                        Remove point {index + 1}
                      </button>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </fieldset>
      <Scopes clip={clip} stamp={time} bypass={bypass} />
    </div>
  );
}

function ColorWheel({
  name,
  values,
  disabled,
  change,
}: {
  name: "lift" | "gamma" | "gain";
  values: [number, number, number];
  disabled: boolean;
  change: (values: [number, number, number]) => void;
}) {
  const vector = {
    x: (values[0] - (values[1] + values[2]) / 2) / 0.45,
    y: ((values[2] - values[1]) * Math.sqrt(3)) / (0.45 * 2),
  };
  const average = values.reduce((sum, value) => sum + value, 0) / 3;
  function colorBalance(x: number, y: number) {
    const distance = Math.max(1, Math.hypot(x, y));
    const [lo, hi] = name === "lift" ? [-0.5, 0.5] : [0.1, 3];
    const output = [x, -0.5 * x - 0.866 * y, -0.5 * x + 0.866 * y].map(
      (value) => Number(Math.min(hi, Math.max(lo, average + (0.3 * value) / distance)).toFixed(2)),
    ) as [number, number, number];
    change(output);
  }
  return (
    <button
      type="button"
      className="color-wheel"
      disabled={disabled}
      aria-label={`${name} color balance · use arrow keys to adjust, Home to reset`}
      onDoubleClick={() => change([average, average, average])}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 0.25 : 0.08;
        const offset: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
        };
        const delta = offset[event.key];
        if (!delta && event.key !== "Home") return;
        event.preventDefault();
        event.stopPropagation();
        if (!delta) change([average, average, average]);
        else colorBalance(vector.x + delta[0], vector.y + delta[1]);
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const box = event.currentTarget.getBoundingClientRect();
        const x = (2 * (event.clientX - box.left)) / box.width - 1,
          y = (2 * (event.clientY - box.top)) / box.height - 1;
        colorBalance(x, y);
      }}
    >
      <span
        style={{
          left: `${50 + (40 * vector.x) / Math.max(1, Math.hypot(vector.x, vector.y))}%`,
          top: `${50 + (40 * vector.y) / Math.max(1, Math.hypot(vector.x, vector.y))}%`,
        }}
      />
    </button>
  );
}
