import { useState } from "react";
import { Select } from "./select";
import type { BackgroundChoice } from "./background-replacement";
import { Eraser, Pipette, RotateCcw, ScanLine } from "lucide-react";
import { defaultChroma } from "./chroma";
import { initialMatteRefinement, refineMatteId, type MatteRefinement } from "./matte-refinement";
import type { Asset, Clip, Job } from "./model";

export function CutoutPanel({ clip, asset, job, ready, desktop, start, restore, patch, jobs, pickingColor, toggleColorPicker, backgrounds, replace }: {
  clip: Clip;
  asset: Asset;
  job?: Job;
  ready: boolean;
  desktop: boolean;
  start: () => void;
  restore: () => void;
  patch: (change: Partial<Clip>) => void;
  jobs: () => void;
  pickingColor: boolean;
  toggleColorPicker: () => void;
  backgrounds: Asset[];
  replace: (choice: BackgroundChoice, balance: boolean) => void;
}) {
  const key = clip.chromaKey ?? defaultChroma;
  const running = job?.state === "running";
  const original = !!asset.originalAssetId;
  const [mode, setMode] = useState<BackgroundChoice["kind"]>("color");
  const [color, setColor] = useState("#161923");
  const [backdrop, setBackdrop] = useState("");
  const [balance, setBalance] = useState(true);
  const refine = clip.effects.includes(refineMatteId);
  const matte = clip.frameInputs?.[refineMatteId];
  const updateMatte = (property: keyof MatteRefinement, value: number) => patch({
    frameInputs: { ...clip.frameInputs, [refineMatteId]: { ...matte, options: { ...matte?.options, [property]: value } } },
  });

  return (
    <div className="cutout-controls">
      <div className="section-label">Automatic cutout</div>
      {original ? (
        <button className="wide" onClick={restore}>
          <RotateCcw size={15} /> Restore original media
        </button>
      ) : (
        <button className="wide" disabled={!desktop || !ready || running} onClick={start}>
          <ScanLine size={15} /> {running ? "Removing background…" : "Remove background"}
        </button>
      )}
      {!desktop && <small>Automatic cutout is available in the Windows app.</small>}
      {desktop && !original && !job && <small>The first use downloads a 27 MB cutout engine. Processing runs on this PC.</small>}
      {running && (
        <div className="cutout-progress" role="status">
          <span>{job.detail ?? "Working"} <strong>{Math.floor(job.progress * 100)}%</strong></span>
          <progress aria-label="Background removal progress" value={job.progress} max={1} />
          <button className="subtle" onClick={jobs}>View background job</button>
        </div>
      )}
      {job?.state === "failed" && <p className="error" role="status">{job.detail}</p>}
      <details className="inspector-accordion">
        <summary>Replace background</summary>
        <div className="inspector-accordion-body">
          <Select aria-label="Background replacement type" value={mode} onChange={(value) => setMode(value as BackgroundChoice["kind"])}>
            <option value="color">Solid color</option>
            <option value="blur">Blur the original</option>
            <option value="media">Picture from media bin</option>
          </Select>
          {mode === "color" && <label className="field"><span>Background color</span>
            <input type="color" value={color} onChange={(event) => setColor(event.currentTarget.value)} /></label>}
          {mode === "media" && <Select aria-label="Replacement picture" value={backdrop} onChange={setBackdrop}>
            <option value="">Choose image or video</option>
            {backgrounds.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>}
          {mode !== "blur" && <label className="field-check"><input type="checkbox" checked={balance}
            onChange={(event) => setBalance(event.currentTarget.checked)} /> Blend foreground lighting</label>}
          <button type="button" className="wide" disabled={!ready || running || mode === "media" && !backdrop ||
              (!desktop && !original && !asset.alphaVideo && !clip.chromaKey)} onClick={() =>
                replace(mode === "color" ? { kind: "color", color } :
                  mode === "media" ? { kind: "media", assetId: backdrop } : { kind: "blur" }, balance)}>Apply replacement</button>
        </div>
      </details>
      {(original || asset.alphaVideo || !!clip.chromaKey) && <>
        <div className="section-label">Matte edges</div>
        <button type="button" className="wide" aria-pressed={refine}
          onClick={() => patch({ effects: refine ? clip.effects.filter((effect) => effect !== refineMatteId) : [...clip.effects, refineMatteId] })}>
          {refine ? "Disable edge refinement" : "Refine matte edges"}
        </button>
        {refine && ([["feather", "Feather", 0], ["smoothness", "Smoothness", 0], ["expansion", "Shrink or grow", -100],
          ["detail", "Hair and edge detail", 0]] as const)
          .map(([property, label, min]) => {
            const value = Math.round(Number(matte?.options?.[property] ?? initialMatteRefinement[property]) * 100);
            return <label key={property} className="chroma-adjust">
              <span>{label} <output>{value}%</output></span>
              <input type="range" aria-label={label} min={min} max={100} value={value}
                onChange={(event) => updateMatte(property, event.currentTarget.valueAsNumber / 100)} />
            </label>;
          })}
      </>}
      <div className="section-label">Chroma key</div>
      <button type="button" className="wide" aria-pressed={!!clip.chromaKey}
        onClick={() => patch({ chromaKey: clip.chromaKey ? undefined : defaultChroma })}>
        <Eraser size={15} /> {clip.chromaKey ? "Disable chroma key" : "Enable chroma key"}
      </button>
      {clip.chromaKey && (
        <>
          <div className="field">
            <label htmlFor={`key-color-${clip.id}`}>Color to remove</label>
            <div className="chroma-pick">
              <input id={`key-color-${clip.id}`} type="color" value={key.color}
                onChange={(event) => patch({ chromaKey: { ...key, color: event.currentTarget.value } })} />
              <button
                className={`icon-button ${pickingColor ? "on" : ""}`}
                type="button"
                title={pickingColor ? "Cancel color picking (Esc)" : "Pick color from preview"}
                aria-label={pickingColor ? "Cancel color picking" : "Pick color from preview"}
                aria-pressed={pickingColor}
                onClick={toggleColorPicker}
              >
                <Pipette size={15} />
              </button>
            </div>
          </div>
          {(["tolerance", "feather"] as const).map((id) => (
            <label className="chroma-adjust" key={id}>
              <span>{id === "tolerance" ? "Tolerance" : "Edge softness"} <output>{key[id]}%</output></span>
              <input type="range" aria-label={id === "tolerance" ? "Tolerance" : "Edge softness"}
                min={id === "tolerance" ? 1 : 0} max={100} value={key[id]}
                onChange={(event) => patch({ chromaKey: { ...key, [id]: +event.currentTarget.value } })} />
            </label>
          ))}
        </>
      )}
    </div>
  );
}
