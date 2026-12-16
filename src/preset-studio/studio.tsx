import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Blend, Film, ImagePlus, Save } from "lucide-react";
import { WindowCaptionControls } from "../window-chrome";
import type { Asset, Clip } from "../model";
import { TextStudio } from "./text-studio";
import { MotionStudio, type MotionTarget } from "./motion-studio";
import { TransitionStudio, type TransitionTarget } from "./transition-studio";
import type { StudioTransition } from "./transition-draft";
import type { StudioMotion } from "./clip-motion-draft";
import { effectRate, initialEffect, outputSize, snapshot, studioVaultKey, type Effect } from "./effect";
import { extractSubject, imageFrom, paintEffect, renderEffect } from "./render-effect";
import { defaultReveal } from "./reveal";
import { cancelJob } from "../desktop";
import { exportPortableEffect, importPortableEffect, portableMaxBytes, portableSuffix } from "./portable";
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

type StudioProps = { initialRecipe?: Effect; close: () => void; desktop: boolean; width: number; height: number; apply: (asset: Asset) => void };
export function PresetStudio(props: StudioProps & {
  applyTitle: (fields: Partial<Clip>, image?: File) => Promise<void>;
  motionTarget?: MotionTarget;
  applyMotion: (recipe: StudioMotion) => void;
  transitionTarget?: TransitionTarget;
  applyTransition: (recipe: StudioTransition) => void;
}) {
  const [mode, setMode] = useState<"effects" | "text" | "motion" | "transitions">("effects");
  const [visitedText, setVisitedText] = useState(false);
  const showText = () => { setVisitedText(true); setMode("text"); };
  return <>
    <div hidden={mode !== "effects"}><EffectStudio {...props} text={showText} motion={() => setMode("motion")} transitions={() => setMode("transitions")} /></div>
    {visitedText && <div hidden={mode !== "text"}><TextStudio width={props.width} height={props.height} close={props.close}
      effects={() => setMode("effects")} apply={props.applyTitle} /></div>}
    {mode === "motion" && <MotionStudio close={props.close} effects={() => setMode("effects")} text={showText}
      target={props.motionTarget} apply={props.applyMotion} />}
    {mode === "transitions" && <TransitionStudio close={props.close} effects={() => setMode("effects")}
      text={showText} motion={() => setMode("motion")} target={props.transitionTarget} apply={props.applyTransition} />}
  </>;
}

function EffectStudio({ initialRecipe, close, desktop, width, height, apply, text, motion, transitions }: StudioProps & { text: () => void; motion: () => void; transitions: () => void }) {
  const [recipe, setRecipe] = useState(() => initialRecipe ?? initialEffect);
  const [stills, setStills] = useState<Partial<Record<"A" | "B", Still>>>({});
  const [subjectResult, setSubject] = useState<{ source: HTMLImageElement; image: HTMLImageElement }>();
  const currentB = useRef<HTMLImageElement | undefined>(undefined);
  const subject = subjectResult?.source === stills.B?.image ? subjectResult?.image : undefined;
  const [cutoutJob, setCutoutJob] = useState<string>();
  const cutoutId = useRef<string | undefined>(undefined);
  const hasPreview = !!stills.A && !!stills.B && (!recipe.reveal || !!subject);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [vault, setVault] = useState(savedEffects);
  const [status, setStatus] = useState(() => initialRecipe ? `Imported “${initialRecipe.name}”. Choose new images for A and B.` : "Choose two images or try the sample pair.");
  const [working, setWorking] = useState(false);
  const [encoding, setEncoding] = useState(false);
  const [presetIo, setPresetIo] = useState(false);
  const presetFile = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const version = useRef({ A: 0, B: 0 });
  const preview = useRef<HTMLCanvasElement>(null);
  const plate = useRef<HTMLCanvasElement | null>(null);
  const size = Math.max(1, width, height);
  const pw = Math.max(1, Math.round(640 * width / size));
  const ph = Math.max(1, Math.round(640 * height / size));
  const currentFrame = Math.min(frame, recipe.frames - 1);
  useEffect(() => () => {
    pending.current?.abort();
    if (cutoutId.current) void cancelJob(cutoutId.current).catch(() => {});
  }, []);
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
    if (!stills.A || !stills.B || (recipe.reveal && !subject)) {
      canvas.getContext("2d")?.clearRect(0, 0, pw, ph);
      return;
    }
    const buffer = (plate.current ??= document.createElement("canvas"));
    if (buffer.width !== pw || buffer.height !== ph) { buffer.width = pw; buffer.height = ph; }
    try { paintEffect(canvas, buffer, stills.A.image, stills.B.image, recipe, currentFrame, subject); }
    catch (error) { setStatus(message(error)); }
  }, [stills, recipe, currentFrame, subject, pw, ph]);

  async function pick(slot: "A" | "B", file?: File) {
    if (!file) return;
    const stamp = ++version.current[slot];
    if (file.size > 20 * 1024 * 1024) { setStatus("Choose an image under 20 MB."); return; }
    const url = URL.createObjectURL(file);
    try {
      const image = await imageFrom(url);
      if (stamp === version.current[slot]) {
        setStills((old) => ({ ...old, [slot]: { name: file.name, image } }));
        if (slot === "B") { currentB.current = image; setSubject(undefined); }
        setStatus(`Loaded image ${slot}.`);
      }
    } catch (error) { if (stamp === version.current[slot]) setStatus(message(error)); }
    finally { URL.revokeObjectURL(url); }
  }
  async function samples() {
    const va = ++version.current.A, vb = ++version.current.B;
    try {
      const source = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><circle cx="430" cy="171" r="76" fill="#d4b4e0"/></svg>';
      const [a, b, matte] = await Promise.all([demo("A"), demo("B"), imageFrom("data:image/svg+xml;charset=utf-8," + encodeURIComponent(source))]);
      if (va === version.current.A && vb === version.current.B) {
        setStills({ A: { name: "Sample A", image: a }, B: { name: "Sample B", image: b } });
        currentB.current = b;
        setSubject({ source: b, image: matte });
        setStatus("Sample images loaded. Scrub to preview the effect.");
      }
    } catch (error) { setStatus(message(error)); }
  }
  async function prepareSubject() {
    if (!stills.B || !desktop || pending.current) return;
    const source = stills.B.image;
    const controller = new AbortController();
    const id = crypto.randomUUID();
    pending.current = controller;
    cutoutId.current = id;
    setCutoutJob(id);
    setWorking(true);
    setPlaying(false);
    setStatus("Removing the background from image B locally. First use may download the model.");
    try {
      const image = await extractSubject(source, id, controller.signal);
      if (!controller.signal.aborted && currentB.current === source) {
        setSubject({ source, image });
        setStatus("Subject ready. Scrub to preview the reveal.");
      } else if (!controller.signal.aborted) {
        setStatus("Image B changed. Remove its background to prepare the new subject.");
      }
    } catch (error) { setStatus(controller.signal.aborted ? "Cutout canceled." : message(error)); }
    finally { cutoutId.current = undefined; setCutoutJob(undefined); pending.current = null; setWorking(false); }
  }
  function cancel() {
    pending.current?.abort();
    if (cutoutJob) void cancelJob(cutoutJob).catch(() => {});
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
  async function importPreset(file?: File) {
    if (!file || presetIo || working) return;
    if (file.size > portableMaxBytes) { setStatus("The preset file is too large."); return; }
    setPresetIo(true);
    try {
      const imported = importPortableEffect(await file.text());
      ++version.current.A; ++version.current.B;
      setRecipe(imported);
      // Never silently apply a shared recipe to the previous effect's media.
      setStills({});
      currentB.current = undefined;
      setSubject(undefined);
      setFrame(0);
      setPlaying(false);
      setAdvanced(false);
      setStatus(`Imported “${imported.name}”. Choose new images for A and B.`);
    } catch (error) { setStatus(message(error)); }
    finally { setPresetIo(false); }
  }
  async function exportPreset() {
    if (presetIo || working) return;
    setPresetIo(true);
    try {
      const data = snapshot(recipe), text = exportPortableEffect(data);
      if (desktop) {
        const saved = await invoke<string | null>("save_studio_effect_preset", { text });
        setStatus(saved ? "Preset exported. No images or mattes were included." : "Export canceled.");
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const link = document.createElement("a");
        const stem = data.name.replace(/[\\/:*?"<>|]/g, "_").replace(/[. ]+$/g, "") || "cutlane-effect";
        link.href = url;
        link.download = stem + portableSuffix;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        setStatus("Preset downloaded. No images or mattes were included.");
      }
    } catch (error) { setStatus(message(error)); }
    finally { setPresetIo(false); }
  }
  async function render() {
    if (!stills.A || !stills.B || !hasPreview || !desktop || pending.current || presetIo) return;
    ++version.current.A; ++version.current.B;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true); setPlaying(false);
    try {
      const asset = await renderEffect(snapshot(recipe), stills.A.image, stills.B.image, outputSize(width, height),
        (progress) => { setStatus(progress); setEncoding(progress.startsWith("Encoding")); }, controller.signal, subject);
      if (!controller.signal.aborted) apply(asset);
    } catch (error) { setStatus(controller.signal.aborted ? "Render canceled. No clips were added." : message(error)); }
    finally { pending.current = null; setWorking(false); setEncoding(false); }
  }

  return <main className="ps-studio" aria-label="Preset Studio">
    <header className="ps-header" data-tauri-drag-region>
      <button onClick={close} disabled={working || presetIo} aria-label="Leave Preset Studio"><ArrowLeft size={17} /></button>
      <Blend size={19} /><strong>Preset Studio</strong><span className="ps-divider" /><span aria-current="page">Effects</span><button disabled={working || presetIo} onClick={text}>Text Animation</button><button disabled={working || presetIo} onClick={motion}>Clip Motion</button><button disabled={working || presetIo} onClick={transitions}>Transitions</button>
      <div className="ps-spacer" /><WindowCaptionControls onClose={working || presetIo ? undefined : close} />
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
        {recipe.reveal ? <ol><li>Show image A</li><li>Raise subject from B</li><li>Reveal intact image B</li></ol>
          : <ol><li>Show image A</li><li>Dissolve to image B</li></ol>}
        {recipe.reveal && <button disabled={working || !stills.B || !desktop} onClick={() => void prepareSubject()}>
          {subject ? "Refresh subject from B" : "Remove background from B"}
        </button>}
      </aside>
      <section className="ps-view" aria-label="Preview">
        <div className="ps-screen"><canvas ref={preview} width={pw} height={ph} aria-label="A/B effect preview" />
          {!hasPreview && <p><Film size={22} />{stills.A && stills.B ? "Prepare the subject from image B" : "Add both images to preview"}</p>}</div>
        <div className="ps-transport">
          <button onClick={() => { if (!playing) setFrame(0); setPlaying(!playing); }} disabled={working || !hasPreview}>{playing ? "Pause" : "Play"}</button>
          <input type="range" aria-label="Preview frame" min={0} max={recipe.frames - 1} value={currentFrame}
            onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)); }} />
          <output>{currentFrame + 1} / {recipe.frames}</output>
        </div>
      </section>
      <aside className="ps-panel ps-inspector">
        <h2>Effect settings</h2>
        <label>Effect<select disabled={working} value={recipe.reveal ? "reveal" : "dissolve"} onChange={(event) => {
          const reveal = event.target.value === "reveal";
          setRecipe({ ...recipe, name: recipe.name === "A/B dissolve" || recipe.name === "Rising subject" ? (reveal ? "Rising subject" : "A/B dissolve") : recipe.name,
            reveal: reveal ? defaultReveal : undefined });
          setPlaying(false); setFrame(0); setAdvanced(false);
        }}><option value="dissolve">A/B dissolve</option><option value="reveal">Rising subject</option></select></label>
        <label>Preset name<input value={recipe.name} maxLength={64} disabled={working}
          onChange={(event) => setRecipe({ ...recipe, name: event.target.value })} /></label>
        <label>Duration · {(recipe.frames / effectRate).toFixed(1)} s<input type="range" min={30} max={150} step={3} value={recipe.frames}
          disabled={working} onChange={(event) => setRecipe({ ...recipe, frames: Number(event.target.value) })} /></label>
        {(["A", "B"] as const).map((slot) => <label key={slot}>Image {slot} fit<select disabled={working} value={recipe[`fit${slot}`]}
          onChange={(e) => setRecipe({ ...recipe, [`fit${slot}`]: e.target.value })}><option value="cover">Fill canvas</option><option value="contain">Fit inside</option></select></label>)}
        <button onClick={() => setAdvanced(!advanced)} aria-expanded={advanced}>{recipe.reveal ? "Edit reveal timing" : "Edit curve"}</button>
        {advanced && recipe.reveal && (["riseStart", "riseEnd", "revealEnd"] as const).map((key, index) => {
          const timing = recipe.reveal!;
          const min = index === 0 ? 0 : index === 1 ? timing.riseStart + .02 : timing.riseEnd + .02;
          const max = index === 0 ? timing.riseEnd - .02 : index === 1 ? timing.revealEnd - .02 : 1;
          return <label key={key}>{["Start rise", "Finish rise", "Full B"][index]} · {Math.round(timing[key] * 100)}%
            <input type="range" disabled={working} min={Math.round(min * 100)} max={Math.round(max * 100)}
              value={Math.round(timing[key] * 100)}
              onChange={(event) => setRecipe({ ...recipe, reveal: { ...timing, [key]: Number(event.target.value) / 100 } })} />
          </label>;
        })}
        {advanced && !recipe.reveal && <label>Dissolve curve<select value={recipe.curve} disabled={working}
          onChange={(e) => setRecipe({ ...recipe, curve: e.target.value === "smooth" ? "smooth" : "linear" })}>
          <option value="linear">Linear</option><option value="smooth">Ease in and out</option></select></label>}
        <h2>My Presets</h2>
        <p>Pack summary: 2 image slots, {recipe.reveal ? "1 subject rise and reveal" : "1 dissolve"}, no images or mattes.</p>
        <button onClick={save} disabled={working || presetIo || !recipe.name.trim()}><Save size={15} /> Save preset</button>
        <div className="ps-preset-file">
          <button disabled={working || presetIo} onClick={() => presetFile.current?.click()}>Import preset</button>
          <button disabled={working || presetIo || !recipe.name.trim()} onClick={() => void exportPreset()}>Export preset</button>
          <input hidden ref={presetFile} type="file" accept=".json,application/json" aria-label="Preset file"
            onChange={(event) => { void importPreset(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
        </div>
        {vault.length > 0 && <select aria-label="Load saved effect" disabled={working} value="" onChange={(event) => {
          setRecipe(vault[Number(event.target.value)]); setFrame(0); setPlaying(false); setAdvanced(false);
        }}><option value="" disabled>Choose a saved effect</option>{vault.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}</select>}
      </aside>
    </div>
    <footer className="ps-footer"><div role="status">{status}{!desktop && <small> MP4 rendering is available in the Windows desktop app.</small>}</div>
      {working && !encoding && <button onClick={cancel}>Cancel</button>}
      <button className="ps-apply" disabled={!desktop || working || presetIo || !hasPreview || !recipe.name.trim()} onClick={() => void render()}>
        <Film size={15} /> Render &amp; Apply
      </button>
    </footer>
  </main>;
}
