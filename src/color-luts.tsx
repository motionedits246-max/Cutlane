import { useEffect, useRef, useState } from "react";
import { paintFrameEffects, readCube, resetMemory, type Cube, type FrameInput } from "./frame-effects";
import { makeFrameReader } from "./frame-reader";
import type { Asset, Clip } from "./model";

type Slot = "input-lut" | "output-lut";
const slots: { id: Slot; label: string }[] = [
  { id: "input-lut", label: "Input LUT" }, { id: "output-lut", label: "Output LUT" },
];

export const looks3d: { name: string; cube: Cube }[] = [
  { name: "Warm Film", cube: createLook(([r, g, b]) => [r * 1.13 + .025, g * .99 + .012, b * .83 + .02]) },
  { name: "Cool Dusk", cube: createLook(([r, g, b]) => [r * .83 + .015, g * .97 + .022, b * 1.08 + .04]) },
  { name: "Silver", cube: createLook(([r, g, b]) => Array(3).fill(.3 * r + .56 * g + .14 * b)) },
];

function createLook(transform: (rgb: [number, number, number]) => number[]): Cube {
  const size = 9;
  const last = size - 1;
  const values = Array.from({ length: size ** 3 }, (_, index) => {
    const rgb: [number, number, number] = [index % size / last, Math.floor(index / size) % size / last, Math.floor(index / size ** 2) / last];
    return transform(rgb).map((value) => Math.max(0, Math.min(1, value)));
  });
  return { size, min: [0, 0, 0], max: [1, 1, 1], data: values.flat() };
}

export function formatCube(cube: Cube) {
  const lines = [`LUT_3D_SIZE ${cube.size}`, `DOMAIN_MIN ${cube.min.join(" ")}`, `DOMAIN_MAX ${cube.max.join(" ")}`];
  for (let i = 0; i < cube.data.length; i += 3) lines.push(cube.data.slice(i, i + 3).join(" "));
  return lines.join("\n") + "\n";
}

export function updateLut(clip: Clip, id: Slot, input?: FrameInput): Partial<Clip> {
  const frameInputs = { ...clip.frameInputs };
  if (input) frameInputs[id] = input;
  else delete frameInputs[id];
  const ordered = clip.effects.filter((name) => name !== "input-lut" && name !== "output-lut");
  return {
    effects: [...(frameInputs["input-lut"] ? ["input-lut"] : []), ...ordered, ...(frameInputs["output-lut"] ? ["output-lut"] : [])],
    frameInputs,
  };
}

export function ColorLuts({ clip, asset, time, fps, locked, apply, preview }: {
  asset: Asset; time: number; fps: number;
  clip: Clip; locked: boolean; apply: (change: Partial<Clip>, isPreset: boolean) => void; preview: (change?: Partial<Clip>) => void;
}) {
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const tiles = useRef<(HTMLCanvasElement | null)[]>([]);
  const clearPreview = useRef(preview);
  clearPreview.current = preview;
  useEffect(() => () => clearPreview.current(), []);
  const intensity = clip.frameInputs?.["output-lut"]?.amount ?? .7;
  const at = Math.max(0, Math.min(clip.length - 1 / fps, Math.floor((time - clip.start) * 6) / 6));
  useEffect(() => {
    if (!open) return;
    let disposed = false;
    const input = { ...asset, path: asset.proxy ?? asset.optimized ?? asset.path };
    let frames: ReturnType<typeof makeFrameReader> | undefined;
    try { frames = makeFrameReader(input, [], 128, 72, fps, 128); }
    catch { return; }
    void frames.paint({ ...clip, effects: [], motions: [], chromaKey: undefined, fit: "cover" }, at).then(() => {
      if (disposed || !frames) return;
      for (const [index, look] of looks3d.entries()) {
        const context = tiles.current[index]?.getContext("2d");
        if (!context) continue;
        context.clearRect(0, 0, 128, 72);
        context.drawImage(frames.picture, 0, 0);
        paintFrameEffects(context, ["output-lut"], { "output-lut": { lut: look.cube, amount: intensity } }, new Map(), at, resetMemory(), fps);
      }
    }).catch(() => {});
    return () => { disposed = true; frames?.dispose(); };
  }, [asset, clip, open, at, fps, intensity]);
  const applyPresetLook = (name: string, cube: Cube) => ({
    lut: cube, amount: clip.frameInputs?.["output-lut"]?.amount ?? .7, options: { lutName: name },
  });
  async function importLut(id: Slot, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 3_000_000) throw new Error("Choose a cube file under 3 MB.");
      const lut = readCube(await file.text());
      apply(updateLut(clip, id, { lut, amount: 1, options: { lutName: file.name.replace(/\.cube$/i, "").slice(0, 100) } }), true);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  }
  function exportLut(lut: Cube, name: string) {
    const url = URL.createObjectURL(new Blob([formatCube(lut)], { type: "text/plain" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, "_") || "Cutlane Look"}.cube`;
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <details className="export-options" onToggle={(event) => setOpen(event.currentTarget.open)} onPointerLeave={() => preview()}>
    <summary>Look library and LUT slots</summary>
    <div className="lut-preview-grid">
      {looks3d.map(({ name, cube }, index) => <button type="button" key={name} disabled={locked}
        onPointerEnter={() => preview(updateLut(clip, "output-lut", applyPresetLook(name, cube)))}
        onFocus={() => preview(updateLut(clip, "output-lut", applyPresetLook(name, cube)))}
        onBlur={() => preview()} onClick={() => { preview(); apply(updateLut(clip, "output-lut", applyPresetLook(name, cube)), true); }}>
        <canvas aria-hidden="true" width={128} height={72} ref={(canvas) => { tiles.current[index] = canvas; }} />
        <span>{name}</span>
      </button>)}
    </div>
    {slots.map(({ id, label }) => {
      const entry = clip.frameInputs?.[id];
      const name = String(entry?.options?.lutName ?? label);
      return <fieldset key={id} disabled={locked}>
        <legend>{label}</legend>
        <input type="file" aria-label={`Import ${label.toLowerCase()}`} accept=".cube" onChange={(event) =>
          void importLut(id, event.currentTarget)} />
        {entry?.lut && <>
          <label className="field"><span>{name} · {Math.round((entry.amount ?? 1) * 100)}%</span>
            <input type="range" aria-label={`${label} intensity`} min={0} max={100}
              value={Math.round((entry.amount ?? 1) * 100)} onChange={(event) =>
                apply(updateLut(clip, id, { ...entry, amount: event.currentTarget.valueAsNumber / 100 }), false)} />
          </label>
          <div className="property-tools">
            <button type="button" onClick={() => exportLut(entry.lut!, name)}>Export .cube</button>
            <button type="button" onClick={() => apply(updateLut(clip, id), true)}>Remove {label.toLowerCase()}</button>
          </div>
        </>}
      </fieldset>;
    })}
    {error && <p className="error" role="alert">{error}</p>}
  </details>;
}
