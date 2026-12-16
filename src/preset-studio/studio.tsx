import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Blend, Film, ImagePlus, Save } from "lucide-react";
import { WindowCaptionControls } from "../window-chrome";
import type { Asset } from "../model";
import { effectRate, initialEffect, outputSize, snapshot, studioVaultKey, type Effect } from "./effect";
import { imageFrom, paintEffect, renderEffect } from "./render-effect";
import "./studio.css";

export type Still = { name: string; image: HTMLImageElement };
function demo(slot: "A" | "B") {
  const a = slot === "A";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><rect width="960" height="540" fill="${a ? "#1b2a3d" : "#30283c"}"/><circle cx="${a ? 660 : 430}" cy="171" r="76" fill="${a ? "#f2c78b" : "#d4b4e0"}"/><path d="${a ? "M0 480 185 300 324 404 520 245 960 480V540H0Z" : "M0 490 238 356 380 413 655 255 960 433V540H0Z"}" fill="${a ? "#506d82" : "#806277"}"/><path d="M0 519 230 444 480 510 750 402 960 485V540H0Z" fill="${a ? "#243f56" : "#554057"}"/><text x="43" y="75" fill="#fff" font-family="sans-serif" font-size="23">Sample ${slot}</text></svg>`;
  return imageFrom("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
}
function savedEffects(): Effect[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(studioVaultKey) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 50).flatMap((x) => {
      try { return [snapshot(x)]; } catch { return []; }
    }) : [];
  } catch { return []; }
}
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function PresetStudio({ close, desktop, width, height, apply }: {
  close: () => void; desktop: boolean; width: number; height: number;
  apply: (asset: Asset) => void;
}) {
  const [recipe, setRecipe] = useState(initialEffect);
  const [stills, setStills] = useState<Partial<Record<"A" | "B", Still>>>({});
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [vault, setVault] = useState(savedEffects);
  const [status, setStatus] = useState("Choose two images or try the sample pair.");
  const [working, setWorking] = useState(false);
  const [encoding, setEncoding] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const version = useRef({ A: 0, B: 0 });
  const preview = useRef<HTMLCanvasElement>(null);
  const plate = useRef<HTMLCanvasElement | null>(null);
  const size = Math.max(1, width, height);
  const pw = Math.max(1, Math.round(640 * width / size));
  const ph = Math.max(1, Math.round(640 * height / size));
  const currentFrame = Math.min(frame, recipe.frames - 1);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const next = Math.floor((performance.now() - start) * effectRate / 1000);
      setFrame(Math.min(recipe.frames - 1, next));
      if (next >= recipe.frames - 1) setPlaying(false);
    }, 1000 / effectRate);
    return () => window.clearInterval(timer);
  }, [playing, recipe.frames]);
  useEffect(() => {
    const canvas = preview.current;
    if (!canvas) return;
    if (!stills.A || !stills.B) {
      canvas.getContext("2d")?.clearRect(0, 0, pw, ph);
      return;
    }
    const buffer = (plate.current ??= document.createElement("canvas"));
    if (buffer.width !== pw || buffer.height !== ph) { buffer.width = pw; buffer.height = ph; }
    try { paintEffect(canvas, buffer, stills.A.image, stills.B.image, recipe, currentFrame); }
    catch (error) { setStatus(message(error)); }
  }, [stills, recipe, currentFrame, pw, ph]);

  async function pick(slot: "A" | "B", file?: File) {
    if (!file) return;
    const stamp = ++version.current[slot];
    if (file.size > 20 * 1024 * 1024) { setStatus("Choose an image under 20 MB."); return; }
    const url = URL.createObjectURL(file);
    try {
      const image = await imageFrom(url);
      if (stamp === version.current[slot]) {
        setStills((old) => ({ ...old, [slot]: { name: file.name, image } }));
        setStatus(`Loaded image ${slot}.`);
      }
    } catch (error) { if (stamp === version.current[slot]) setStatus(message(error)); }
    finally { URL.revokeObjectURL(url); }
  }
  async function samples() {
    const va = ++version.current.A, vb = ++version.current.B;
    try {
      const [a, b] = await Promise.all([demo("A"), demo("B")]);
      if (va === version.current.A && vb === version.current.B) {
        setStills({ A: { name: "Sample A", image: a }, B: { name: "Sample B", image: b } });
        setStatus("Sample images loaded. Scrub to preview the dissolve.");
      }
    } catch (error) { setStatus(message(error)); }
  }
  function save() {
    try {
      const data = snapshot(recipe);
      const next = [data, ...vault.filter((item) => item.name !== data.name)].slice(0, 50);
      localStorage.setItem(studioVaultKey, JSON.stringify(next));
      setVault(next);
      setStatus(`Saved “${data.name}” in My Presets. No input images were saved.`);
    } catch (error) { setStatus(message(error)); }
  }
  async function render() {
    if (!stills.A || !stills.B || !desktop || pending.current) return;
    ++version.current.A; ++version.current.B;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true); setPlaying(false);
    try {
      const asset = await renderEffect(snapshot(recipe), stills.A.image, stills.B.image, outputSize(width, height),
        (progress) => { setStatus(progress); setEncoding(progress.startsWith("Encoding")); }, controller.signal);
      if (!controller.signal.aborted) apply(asset);
    } catch (error) { setStatus(controller.signal.aborted ? "Render canceled. No clips were added." : message(error)); }
    finally { pending.current = null; setWorking(false); setEncoding(false); }
  }

  return <main className="ps-studio" aria-label="Preset Studio">
    <header className="ps-header" data-tauri-drag-region>
      <button onClick={close} disabled={working} aria-label="Leave Preset Studio"><ArrowLeft size={17} /></button>
      <Blend size={19} /><strong>Preset Studio</strong><span className="ps-divider" /><span>Effects</span>
      <div className="ps-spacer" /><WindowCaptionControls onClose={working ? undefined : close} />
    </header>
    <div className="ps-workspace">
      <aside className="ps-panel">
        <h2>Inputs</h2>
        <p>Two still images, one reusable effect.</p>
        {(["A", "B"] as const).map((slot) => <label className="ps-input" key={slot}>
          <ImagePlus size={18} /><span><b>{slot} · {slot === "A" ? "Starting scene" : "Reveal scene"}</b>
          <small title={stills[slot]?.name}>{stills[slot]?.name ?? "Choose an image"}</small></span>
          <input type="file" accept=".png,.jpg,.jpeg,.webp" disabled={working} onChange={(event) => {
            void pick(slot, event.currentTarget.files?.[0]); event.currentTarget.value = "";
          }} />
        </label>)}
        <button onClick={() => void samples()} disabled={working}>Use sample pair</button>
        <h2>Steps</h2>
        <ol><li>Show image A</li><li>Dissolve to image B</li></ol>
      </aside>
      <section className="ps-view" aria-label="Preview">
        <div className="ps-screen"><canvas ref={preview} width={pw} height={ph} aria-label="A/B effect preview" />
          {(!stills.A || !stills.B) && <p><Film size={22} /> Add both images to preview</p>}</div>
        <div className="ps-transport">
          <button onClick={() => { if (!playing) setFrame(0); setPlaying(!playing); }} disabled={working || !stills.A || !stills.B}>{playing ? "Pause" : "Play"}</button>
          <input type="range" aria-label="Preview frame" min={0} max={recipe.frames - 1} value={currentFrame}
            onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)); }} />
          <output>{currentFrame + 1} / {recipe.frames}</output>
        </div>
      </section>
      <aside className="ps-panel ps-inspector">
        <h2>Effect settings</h2>
        <label>Preset name<input value={recipe.name} maxLength={64} disabled={working}
          onChange={(event) => setRecipe({ ...recipe, name: event.target.value })} /></label>
        <label>Duration · {(recipe.frames / effectRate).toFixed(1)} s<input type="range" min={30} max={150} step={3} value={recipe.frames}
          disabled={working} onChange={(event) => setRecipe({ ...recipe, frames: Number(event.target.value) })} /></label>
        {(["A", "B"] as const).map((slot) => <label key={slot}>Image {slot} fit<select disabled={working} value={recipe[`fit${slot}`]}
          onChange={(e) => setRecipe({ ...recipe, [`fit${slot}`]: e.target.value })}><option value="cover">Fill canvas</option><option value="contain">Fit inside</option></select></label>)}
        <button onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>Edit curve</button>
        {advanced && <label>Dissolve curve<select value={recipe.curve} disabled={working}
          onChange={(e) => setRecipe({ ...recipe, curve: e.target.value === "smooth" ? "smooth" : "linear" })}>
          <option value="linear">Linear</option><option value="smooth">Ease in and out</option></select></label>}
        <h2>My Presets</h2>
        <p>Pack summary: 2 image slots, 1 dissolve, 0 included images.</p>
        <button onClick={save} disabled={working || !recipe.name.trim()}><Save size={15} /> Save preset</button>
        {vault.length > 0 && <select aria-label="Load saved effect" disabled={working} value="" onChange={(event) => {
          setRecipe(vault[Number(event.target.value)]); setFrame(0); setPlaying(false);
        }}><option value="" disabled>Choose a saved effect</option>{vault.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select>}
      </aside>
    </div>
    <footer className="ps-footer"><div role="status">{status}{!desktop && <small> MP4 rendering is available in the Windows desktop app.</small>}</div>
      {working && !encoding && <button onClick={() => pending.current?.abort()}>Cancel</button>}
      <button className="ps-apply" disabled={!desktop || working || !stills.A || !stills.B || !recipe.name.trim()} onClick={() => void render()}>
        <Film size={15} /> Render &amp; Apply
      </button>
    </footer>
  </main>;
}
