import { Check, Download, FolderOpen, Grid3X3, Keyboard, Layers, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  CANVAS_PRESETS,
  PHOTO_SHORTCUTS,
  defaultCurvePoints,
  defaultLevels,
  type Anchor9,
  type CurvePoint,
  type LevelsConfig,
  type ResampleQuality,
} from "./photo-advanced-engine";
import { neutralAdjustments, photoPresets, renderPhotoDocument, createDocumentFromImage } from "./photo-engine";
import { Select } from "./select";

function useEscapeToClose(onClose: () => void) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
}

export function NewCanvasDialog({
  onCreate,
  onClose,
}: {
  onCreate: (width: number, height: number, name: string, bg: string | null) => void;
  onClose: () => void;
}) {
  const [presetId, setPresetId] = useState("canvas");
  const [width, setWidth] = useState(1600);
  const [height, setHeight] = useState(1000);
  const [name, setName] = useState("Untitled canvas");
  const [bgMode, setBgMode] = useState<"transparent" | "white" | "black" | "custom">("transparent");
  const [bgColor, setBgColor] = useState("#1b1f26");

  function applyPreset(id: string) {
    setPresetId(id);
    const found = CANVAS_PRESETS.find((p) => p.id === id);
    if (found) {
      setWidth(found.width);
      setHeight(found.height);
    }
  }

  function submit() {
    const bg =
      bgMode === "transparent"
        ? null
        : bgMode === "white"
          ? "#ffffff"
          : bgMode === "black"
            ? "#000000"
            : bgColor;
    onCreate(width, height, name.trim() || "Untitled canvas", bg);
  }

  useEscapeToClose(onClose);

  return (
    <div className="photo-dialog-backdrop" role="dialog" aria-modal="true" aria-label="New canvas">
      <div className="photo-dialog-card">
        <div className="photo-dialog-head">
          <h3>New canvas</h3>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <label className="field">
          <span>Document name</span>
          <input type="text" value={name} onChange={(e) => setName(e.currentTarget.value)} />
        </label>
        <label className="field">
          <span>Size preset</span>
          <Select aria-label="Canvas size preset" value={presetId} onChange={applyPreset}>
            {CANVAS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </Select>
        </label>
        <div className="photo-inline-row">
          <label className="field">
            <span>Width (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              value={width}
              onChange={(e) => setWidth(Math.max(16, Math.min(8192, +e.currentTarget.value || 16)))}
            />
          </label>
          <label className="field">
            <span>Height (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              value={height}
              onChange={(e) => setHeight(Math.max(16, Math.min(8192, +e.currentTarget.value || 16)))}
            />
          </label>
        </div>
        <div className="photo-inline-row">
          <label className="field">
            <span>Background</span>
            <Select
              aria-label="Canvas background"
              value={bgMode}
              onChange={(v) => setBgMode(v as typeof bgMode)}
            >
              <option value="transparent">Transparent</option>
              <option value="white">White</option>
              <option value="black">Black</option>
              <option value="custom">Custom color</option>
            </Select>
          </label>
          {bgMode === "custom" && (
            <label className="field">
              <span>Color</span>
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.currentTarget.value)} />
            </label>
          )}
        </div>
        <div className="photo-dialog-actions">
          <button type="button" className="subtle" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" onClick={submit}>
            <Check size={14} /> Create canvas
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResizeImageDialog({
  currentWidth,
  currentHeight,
  onApply,
  onClose,
}: {
  currentWidth: number;
  currentHeight: number;
  onApply: (width: number, height: number, quality: ResampleQuality) => void;
  onClose: () => void;
}) {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [lockAspect, setLockAspect] = useState(true);
  const [quality, setQuality] = useState<ResampleQuality>("high");
  const aspect = currentWidth / Math.max(1, currentHeight);

  function changeW(val: number) {
    const nextW = Math.max(16, Math.min(8192, Math.round(val || 16)));
    setWidth(nextW);
    if (lockAspect) setHeight(Math.max(16, Math.round(nextW / aspect)));
  }

  function changeH(val: number) {
    const nextH = Math.max(16, Math.min(8192, Math.round(val || 16)));
    setHeight(nextH);
    if (lockAspect) setWidth(Math.max(16, Math.round(nextH * aspect)));
  }

  useEscapeToClose(onClose);

  return (
    <div className="photo-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Resize image">
      <div className="photo-dialog-card">
        <div className="photo-dialog-head">
          <h3>Resize image</h3>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="photo-inline-row">
          <label className="field">
            <span>Width (px)</span>
            <input type="number" min={16} max={8192} value={width} onChange={(e) => changeW(+e.currentTarget.value)} />
          </label>
          <label className="field">
            <span>Height (px)</span>
            <input type="number" min={16} max={8192} value={height} onChange={(e) => changeH(+e.currentTarget.value)} />
          </label>
        </div>
        <label className="photo-opt">
          <input type="checkbox" checked={lockAspect} onChange={(e) => setLockAspect(e.currentTarget.checked)} />
          <span>Lock aspect ratio</span>
        </label>
        <label className="field">
          <span>Resampling quality</span>
          <Select aria-label="Resampling quality" value={quality} onChange={(v) => setQuality(v as ResampleQuality)}>
            <option value="high">High (Bicubic / Lanczos smooth)</option>
            <option value="medium">Medium (Bilinear)</option>
            <option value="low">Low (Nearest neighbor / crisp pixels)</option>
          </Select>
        </label>
        <div className="photo-dialog-actions">
          <button type="button" className="subtle" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" onClick={() => onApply(width, height, quality)}>
            <Check size={14} /> Resize image
          </button>
        </div>
      </div>
    </div>
  );
}

const ANCHORS: Anchor9[] = ["tl", "t", "tr", "l", "c", "r", "bl", "b", "br"];

export function CanvasSizeDialog({
  currentWidth,
  currentHeight,
  currentBackground,
  onApply,
  onClose,
}: {
  currentWidth: number;
  currentHeight: number;
  currentBackground?: string | null;
  onApply: (width: number, height: number, anchor: Anchor9, bg: string | null) => void;
  onClose: () => void;
}) {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [anchor, setAnchor] = useState<Anchor9>("c");
  const [transparent, setTransparent] = useState(!currentBackground);
  const [bgColor, setBgColor] = useState(currentBackground || "#14171d");

  useEscapeToClose(onClose);

  return (
    <div className="photo-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Canvas size">
      <div className="photo-dialog-card">
        <div className="photo-dialog-head">
          <h3>Canvas size</h3>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="photo-inline-row">
          <label className="field">
            <span>Width (px)</span>
            <input type="number" min={16} max={8192} value={width} onChange={(e) => setWidth(Math.max(16, +e.currentTarget.value || 16))} />
          </label>
          <label className="field">
            <span>Height (px)</span>
            <input type="number" min={16} max={8192} value={height} onChange={(e) => setHeight(Math.max(16, +e.currentTarget.value || 16))} />
          </label>
        </div>
        <div>
          <div className="photo-section-label">Anchor point</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 36px)", gap: 4 }}>
            {ANCHORS.map((a) => (
              <button
                key={a}
                type="button"
                className={anchor === a ? "primary" : "subtle"}
                style={{ minHeight: 32, padding: 0, fontSize: 11, textTransform: "uppercase" }}
                onClick={() => setAnchor(a)}
              >
                {a}
              </button>
            ))}
          </div>
        </div>
        <div className="photo-inline-row">
          <label className="photo-opt">
            <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.currentTarget.checked)} />
            <span>Transparent fill</span>
          </label>
          {!transparent && (
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.currentTarget.value)} />
          )}
        </div>
        <div className="photo-dialog-actions">
          <button type="button" className="subtle" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" onClick={() => onApply(width, height, anchor, transparent ? null : bgColor)}>
            <Grid3X3 size={14} /> Apply canvas size
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useEscapeToClose(onClose);

  return (
    <div className="photo-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
      <div className="photo-dialog-card">
        <div className="photo-dialog-head">
          <h3><Keyboard size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />Photo Studio shortcuts</h3>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          {PHOTO_SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "4px 6px",
                borderRadius: 6,
                background: "var(--ps-surface)",
                fontSize: 12,
              }}
            >
              <span>{s.action}</span>
              <kbd
                style={{
                  fontSize: 11,
                  padding: "2px 6px",
                  borderRadius: 4,
                  background: "var(--ps-panel)",
                  border: "1px solid var(--ps-border)",
                }}
              >
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
        <div className="photo-dialog-actions">
          <button type="button" className="primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function BatchExportDialog({ onClose }: { onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [presetId, setPresetId] = useState(photoPresets[1]?.id ?? "neutral");
  const [format, setFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/jpeg");
  const [quality, setQuality] = useState(90);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [running, setRunning] = useState(false);

  async function runBatch() {
    if (!files.length || running) return;
    setRunning(true);
    const preset = photoPresets.find((p) => p.id === presetId) ?? photoPresets[0];
    const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
    setProgress({ done: 0, total: files.length });

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const tempDoc = {
          ...createDocumentFromImage(img, file.name),
          adjustments: { ...neutralAdjustments, ...preset.patch },
        };
        const canvas = document.createElement("canvas");
        renderPhotoDocument(canvas, tempDoc);
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob(res, format, format === "image/png" ? undefined : quality / 100),
        );
        if (blob) {
          const dlUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const stem = file.name.replace(/\.[^.]+$/, "");
          a.href = dlUrl;
          a.download = `${stem}-${preset.id}.${ext}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
        }
      } finally {
        URL.revokeObjectURL(url);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setRunning(false);
  }

  useEscapeToClose(onClose);

  return (
    <div className="photo-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Batch preset export">
      <div className="photo-dialog-card">
        <div className="photo-dialog-head">
          <h3><Sparkles size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />Batch preset export</h3>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => setFiles(Array.from(e.currentTarget.files ?? []))}
        />
        <button type="button" className="subtle" onClick={() => inputRef.current?.click()}>
          <FolderOpen size={14} /> {files.length ? `${files.length} photo(s) selected` : "Choose photos…"}
        </button>
        <label className="field">
          <span>Preset to apply</span>
          <Select aria-label="Batch preset" value={presetId} onChange={setPresetId}>
            {photoPresets.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </label>
        <div className="photo-inline-row">
          <label className="field">
            <span>Format</span>
            <Select aria-label="Batch format" value={format} onChange={(v) => setFormat(v as typeof format)}>
              <option value="image/jpeg">JPEG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
            </Select>
          </label>
          {format !== "image/png" && (
            <label className="field">
              <span>Quality ({quality}%)</span>
              <input type="range" min={50} max={100} value={quality} onChange={(e) => setQuality(+e.currentTarget.value)} />
            </label>
          )}
        </div>
        {progress && (
          <div style={{ fontSize: 12, color: "var(--ps-muted)" }}>
            Exported {progress.done} of {progress.total} photo(s)
          </div>
        )}
        <div className="photo-dialog-actions">
          <button type="button" className="subtle" onClick={onClose}>Close</button>
          <button type="button" className="primary" disabled={!files.length || running} onClick={() => void runBatch()}>
            <Download size={14} /> {running ? "Exporting…" : "Export batch"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CurvesLevelsControl({
  levels,
  curves,
  disabled,
  onChangeLevels,
  onChangeCurves,
  onCommit,
}: {
  levels?: LevelsConfig;
  curves?: CurvePoint[];
  disabled: boolean;
  onChangeLevels: (next: LevelsConfig) => void;
  onChangeCurves: (next: CurvePoint[]) => void;
  onCommit: (label: string) => void;
}) {
  const lv = levels ?? defaultLevels;
  const pts = curves && curves.length >= 3 ? curves : defaultCurvePoints;
  const shadowY = pts[0]?.y ?? 0;
  const midY = pts[1]?.y ?? 128;
  const highY = pts[2]?.y ?? 255;

  const updateCurve = (idx: number, y: number) => {
    const next = [
      { x: 0, y: shadowY },
      { x: 128, y: midY },
      { x: 255, y: highY },
    ];
    next[idx] = { ...next[idx], y };
    onChangeCurves(next);
  };

  const svgPoints = `0,${100 - (shadowY / 255) * 100} 50,${100 - (midY / 255) * 100} 100,${100 - (highY / 255) * 100}`;

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          width: "100%",
          height: 76,
          background: "#12151b",
          border: "1px solid var(--ps-border)",
          borderRadius: 6,
        }}
        aria-label="Tone curve preview"
      >
        <line x1="0" y1="100" x2="100" y2="0" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />
        <polyline fill="none" stroke="var(--ps-accent)" strokeWidth="2.2" points={svgPoints} />
        <circle cx="0" cy={100 - (shadowY / 255) * 100} r="3" fill="#eef2f6" />
        <circle cx="50" cy={100 - (midY / 255) * 100} r="3" fill="#eef2f6" />
        <circle cx="100" cy={100 - (highY / 255) * 100} r="3" fill="#eef2f6" />
      </svg>

      <label className="photo-adjustment">
        <span>Curve Shadows<output>{Math.round(shadowY)}</output></span>
        <input
          type="range"
          min={0}
          max={120}
          disabled={disabled}
          value={Math.round(shadowY)}
          onChange={(e) => updateCurve(0, +e.currentTarget.value)}
          onPointerUp={() => onCommit("Adjust tone curve")}
        />
      </label>
      <label className="photo-adjustment">
        <span>Curve Midtones<output>{Math.round(midY)}</output></span>
        <input
          type="range"
          min={30}
          max={225}
          disabled={disabled}
          value={Math.round(midY)}
          onChange={(e) => updateCurve(1, +e.currentTarget.value)}
          onPointerUp={() => onCommit("Adjust tone curve")}
        />
      </label>
      <label className="photo-adjustment">
        <span>Curve Highlights<output>{Math.round(highY)}</output></span>
        <input
          type="range"
          min={135}
          max={255}
          disabled={disabled}
          value={Math.round(highY)}
          onChange={(e) => updateCurve(2, +e.currentTarget.value)}
          onPointerUp={() => onCommit("Adjust tone curve")}
        />
      </label>

      <label className="photo-adjustment">
        <span>Levels Black<output>{lv.black}</output></span>
        <input
          type="range"
          min={0}
          max={120}
          disabled={disabled}
          value={lv.black}
          onChange={(e) => onChangeLevels({ ...lv, black: +e.currentTarget.value })}
          onPointerUp={() => onCommit("Adjust levels")}
        />
      </label>
      <label className="photo-adjustment">
        <span>Levels Gamma<output>{lv.gamma.toFixed(2)}</output></span>
        <input
          type="range"
          min={25}
          max={250}
          disabled={disabled}
          value={Math.round(lv.gamma * 100)}
          onChange={(e) => onChangeLevels({ ...lv, gamma: +e.currentTarget.value / 100 })}
          onPointerUp={() => onCommit("Adjust levels")}
        />
      </label>
      <label className="photo-adjustment">
        <span>Levels White<output>{lv.white}</output></span>
        <input
          type="range"
          min={135}
          max={255}
          disabled={disabled}
          value={lv.white}
          onChange={(e) => onChangeLevels({ ...lv, white: +e.currentTarget.value })}
          onPointerUp={() => onCommit("Adjust levels")}
        />
      </label>
    </div>
  );
}

export function NavigatorMinimap({
  sourceCanvas,
  zoom,
  pan,
  onPan,
}: {
  sourceCanvas: HTMLCanvasElement | null;
  zoom: number;
  pan: { x: number; y: number };
  onPan: (next: { x: number; y: number }) => void;
}) {
  const miniRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const mini = miniRef.current;
    if (!mini || !sourceCanvas || !sourceCanvas.width || !sourceCanvas.height) return;
    const ctx = mini.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, mini.width, mini.height);
    ctx.drawImage(sourceCanvas, 0, 0, mini.width, mini.height);
  }, [sourceCanvas, zoom, pan]);

  if (zoom <= 1.05 || !sourceCanvas) return null;
  const viewFrac = Math.min(1, 1 / zoom);
  const boxW = Math.round(136 * viewFrac);
  const boxH = Math.round(84 * viewFrac);
  const left = Math.max(0, Math.min(136 - boxW, Math.round((136 - boxW) / 2 - (pan.x / 600) * 68)));
  const top = Math.max(0, Math.min(84 - boxH, Math.round((84 - boxH) / 2 - (pan.y / 400) * 42)));

  return (
    <div
      className="photo-navigator"
      title="Navigator mini-map — click to pan"
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        onPan({ x: Math.round(-nx * 600), y: Math.round(-ny * 400) });
      }}
      style={{
        position: "absolute",
        right: 12,
        bottom: 12,
        width: 136,
        height: 84,
        borderRadius: 6,
        overflow: "hidden",
        border: "1px solid var(--ps-border)",
        background: "#101319",
        boxShadow: "0 8px 20px rgba(0,0,0,0.5)",
        cursor: "pointer",
        zIndex: 8,
      }}
    >
      <canvas ref={miniRef} width={136} height={84} style={{ width: "100%", height: "100%", display: "block" }} />
      <div
        style={{
          position: "absolute",
          left,
          top,
          width: boxW,
          height: boxH,
          border: "1.5px solid var(--ps-accent)",
          background: "rgba(79,140,255,0.15)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

export { Layers };
