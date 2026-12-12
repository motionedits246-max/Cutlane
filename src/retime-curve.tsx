import { useRef, useState } from "react";
import { clamp, type Clip } from "./model";
import { Select } from "./select";
import { type RetimeInterpolation, type SpeedControls } from "./speed-ramps";

const labels = ["Start speed", "Ease out", "Ease in", "End speed"];
const curvePresets: { name: string; controls: SpeedControls }[] = [
  { name: "Default", controls: [1.5, 0.4, 0.4, 1.5] },
  { name: "Montage", controls: [0.5, 1.8, 1.8, 0.5] },
  { name: "Hero", controls: [1.0, 3.2, 0.35, 1.0] },
  { name: "Bullet", controls: [3.2, 0.35, 0.35, 3.2] },
  { name: "Jump Cut", controls: [0.6, 3.6, 3.6, 0.6] },
  { name: "Flash In", controls: [3.6, 2.2, 1.0, 1.0] },
];

const xFor = (index: number) => 22 + index * 85;
const yFor = (value: number) => 126 - ((clamp(value, 0.25, 4) - 0.25) / 3.75) * 102;
const valueFromY = (svgY: number) => {
  const ratio = clamp((126 - svgY) / 102, 0, 1);
  return Number((Math.round((0.25 + ratio * 3.75) * 20) / 20).toFixed(2));
};

export function RetimeCurve({ clip, apply }: { clip: Clip; apply: (controls: SpeedControls, interpolation: RetimeInterpolation) => void }) {
  const [controls, setControls] = useState<SpeedControls>(clip.retimeCurve?.controls ?? [1.5, 0.4, 0.4, 1.5]);
  const [interpolation, setInterpolation] = useState<RetimeInterpolation>(clip.retimeCurve?.interpolation ?? "frameBlend");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const coords = controls.map((value, index) => ({ x: xFor(index), y: yFor(value), value }));
  const pathPoints = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const oneX = yFor(1);

  const updatePointFromClient = (index: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.height <= 0) return;
    const svgY = ((clientY - rect.top) / rect.height) * 144;
    const nextValue = valueFromY(svgY);
    setControls((prev) => {
      const next: SpeedControls = [...prev];
      next[index] = nextValue;
      return next;
    });
  };

  return (
    <div className="editor-form retime-curve-editor">
      <div className="curve-preset-strip" role="group" aria-label="Speed curve presets">
        {curvePresets.map((preset) => {
          const active = preset.controls.every((v, i) => Math.abs(controls[i] - v) < 0.03);
          return (
            <button
              key={preset.name}
              type="button"
              className={active ? "is-active" : ""}
              onClick={() => setControls([...preset.controls])}
            >
              {preset.name}
            </button>
          );
        })}
      </div>

      <svg
        ref={svgRef}
        className="interactive-curve-svg"
        viewBox="0 0 300 144"
        width="100%"
        height="156"
        role="img"
        aria-label="Interactive Bézier speed curve — drag any point with your cursor"
        onPointerMove={(event) => {
          if (activeIndex === null || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          updatePointFromClient(activeIndex, event.clientY);
        }}
        onPointerUp={() => setActiveIndex(null)}
        onPointerCancel={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id="retime-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00d2d3" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#00d2d3" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d="M22 24H278M22 58H278M22 92H278M22 126H278" className="curve-grid-line" />
        <line x1="22" x2="278" y1={oneX} y2={oneX} className="curve-baseline" />
        <text x="4" y={oneX + 3} className="curve-axis-label">1×</text>
        <text x="4" y="28" className="curve-axis-label">4×</text>
        <path
          d={`M${pathPoints[0]}C${pathPoints.slice(1).join(" ")} L277,126 L22,126 Z`}
          fill="url(#retime-area-fill)"
        />
        <path d={`M${pathPoints[0]}L${pathPoints[1]}M${pathPoints[2]}L${pathPoints[3]}`} className="curve-tangent-line" />
        <path d={`M${pathPoints[0]}C${pathPoints.slice(1).join(" ")}`} className="curve-spline-path" />
        {coords.map((pt, index) => (
          <g key={index}>
            <line x1={pt.x} x2={pt.x} y1="18" y2="132" className="curve-drop-guide" />
            <circle
              cx={pt.x}
              cy={pt.y}
              r="11"
              fill="transparent"
              className="curve-hit-target"
              onPointerDown={(event) => {
                event.preventDefault();
                svgRef.current?.setPointerCapture(event.pointerId);
                setActiveIndex(index);
                updatePointFromClient(index, event.clientY);
              }}
              onDoubleClick={() => {
                const resetVal = index === 0 || index === 3 ? 1.5 : 0.4;
                setControls((prev) => {
                  const next: SpeedControls = [...prev];
                  next[index] = resetVal;
                  return next;
                });
              }}
            />
            <circle
              cx={pt.x}
              cy={pt.y}
              r={activeIndex === index ? 5.5 : 4.5}
              className={`curve-handle-dot${index === 1 || index === 2 ? " is-tangent" : ""}${activeIndex === index ? " is-active" : ""}`}
            />
            <text x={pt.x} y={Math.max(12, pt.y - 9)} textAnchor="middle" className="curve-point-value">
              {pt.value.toFixed(2)}×
            </text>
          </g>
        ))}
      </svg>

      {labels.map((label, index) => (
        <label className="field title-motion-slider" key={label}>
          <span>{label}</span>
          <input
            type="range"
            aria-label={label}
            min={0.25}
            max={4}
            step={0.05}
            value={controls[index]}
            onChange={(event) => {
              const next: SpeedControls = [...controls];
              next[index] = event.currentTarget.valueAsNumber;
              setControls(next);
            }}
          />
          <output>{controls[index].toFixed(2)}×</output>
        </label>
      ))}
      <label className="field">
        <span>Slow-motion export</span>
        <Select aria-label="Slow-motion export" value={interpolation} onChange={(value) => setInterpolation(value as RetimeInterpolation)}>
          <option value="standard">Repeat frames</option>
          <option value="frameBlend">Frame blend</option>
          <option value="opticalFlow">Optical flow</option>
        </Select>
      </label>
      <p className="minor-copy">Drag handles directly on the curve or adjust sliders below to sculpt speed.</p>
      <button type="button" className="primary" onClick={() => apply(controls, interpolation)}>
        Apply speed curve
      </button>
    </div>
  );
}
