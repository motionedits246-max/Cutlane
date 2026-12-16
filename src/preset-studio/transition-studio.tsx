import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Blend, Film, Save } from "lucide-react";
import { renderClips, type Clip, type Project } from "../model";
import { makeSceneReader } from "../scene-reader";
import { WindowCaptionControls } from "../window-chrome";
import { analyzeStudioCut, applyStudioTransition, initialStudioTransition, transitionSnapshot, type StudioTransition } from "./transition-draft";

export type TransitionTarget = { project: Project; a: Clip; b: Clip };
const vault = "cutlane.preset-studio.transitions.v1";
const problem = (error: unknown) => error instanceof Error ? error.message : String(error);
type Item = { name: string; recipe: StudioTransition };
function readPresets(): Item[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(vault) ?? "[]");
    return Array.isArray(data) ? data.slice(0,40).flatMap((item) => {
      try {
        return typeof item?.name === "string" && item.name.trim() && item.name.length <= 60
          ? [{ name: item.name, recipe: transitionSnapshot(item.recipe) }] : [];
      } catch { return []; }
    }) : [];
  } catch { return []; }
}
const handle = (seconds: number, fps: number) => Number.isFinite(seconds)
  ? `${Math.floor(seconds * fps + .000001)} frames` : "Still image";

export function TransitionStudio({ target, close, effects, text, motion, apply }: {
  target?: TransitionTarget; close: () => void; effects: () => void; text: () => void; motion: () => void;
  apply: (recipe: StudioTransition) => void;
}) {
  const [recipe, setRecipe] = useState(initialStudioTransition);
  const [frame, setFrame] = useState(0);
  const [saved, setSaved] = useState(readPresets);
  const [name, setName] = useState("My transition");
  const [notice, setNotice] = useState("");
  const [screen, setScreen] = useState<{ draft: object; frame: number; error?: string }>();
  const output = useRef<HTMLCanvasElement>(null);
  const wake = useRef<() => void>(() => {});
  const draft = useMemo(() => {
    if (!target) return {};
    try {
      const info = analyzeStudioCut(target.project, target.a.id, target.b.id, recipe);
      if (info.frames < 2) return { info, error: "No spare footage. Trim the outgoing end and incoming start, then close the gap." };
      const applied = applyStudioTransition(target.project, target.a.id, target.b.id, recipe);
      const layers = renderClips(applied);
      const incoming = layers.find((layer) => layer.clip.id === target.b.id && layer.track.id === target.b.trackId);
      if (!incoming?.cut) return { info, error: "The selected transition could not be rendered." };
      return { info, applied, layers, incoming };
    } catch (error) { return { error: problem(error) }; }
  }, [target, recipe]);
  const max = Math.max(0,(draft.info?.frames ?? 1)-1);
  const index = Math.min(max,frame);
  const indexRef = useRef(index);
  indexRef.current = index;
  const rendered = screen?.draft === draft && screen.frame === index ? screen : undefined;
  const ready = rendered && !rendered.error;

  useEffect(() => {
    const canvas = output.current;
    const ctx = canvas?.getContext("2d");
    const { info, applied, incoming, layers } = draft;
    if (!canvas || !ctx || !applied || !incoming || !layers || !info) return;
    const reader = makeSceneReader(applied, layers, incoming, 640);
    if (!reader) {
      setScreen({ draft, frame: indexRef.current, error: "Could not read both transition sources." });
      return;
    }
    canvas.width = reader.picture.width;
    canvas.height = reader.picture.height;
    let live = true, pending = false, running = false;
    async function renderFrame() {
      pending = true;
      if (running) return;
      running = true;
      while (live && pending) {
        pending = false;
        const current = indexRef.current;
        try {
          await reader!.paint(info!.at - info!.seconds / 2 + current / info!.fps);
          if (!live || current !== indexRef.current) continue;
          ctx!.clearRect(0,0,canvas!.width,canvas!.height);
          ctx!.drawImage(reader!.picture,0,0);
          setScreen({ draft, frame: current });
        } catch (error) {
          if (live && current === indexRef.current) setScreen({ draft, frame: current, error: problem(error) });
        }
      }
      running = false;
    }
    wake.current = () => { void renderFrame(); };
    wake.current();
    return () => { live = false; reader.dispose(); wake.current = () => {}; };
  }, [draft]);
  useEffect(() => wake.current(), [index]);

  function save() {
    try {
      const item = { name: name.trim(), recipe: transitionSnapshot(recipe) };
      if (!item.name) throw new Error("Name the transition preset first.");
      const next = [item,...saved.filter((v) => v.name !== item.name)].slice(0,40);
      localStorage.setItem(vault,JSON.stringify(next));
      setSaved(next);
      setNotice(`Saved “${item.name}” without the source clips.`);
    } catch (error) { setNotice(problem(error)); }
  }

  return <main className="ps-studio" aria-label="Preset Studio Transitions">
    <header className="ps-header" data-tauri-drag-region>
      <button onClick={close} aria-label="Leave Preset Studio"><ArrowLeft size={17} /></button>
      <Blend size={19} /><strong>Preset Studio</strong><span className="ps-divider" />
      <button onClick={effects}>Effects</button><button onClick={text}>Text Animation</button><button onClick={motion}>Clip Motion</button>
      <span aria-current="page">Transitions</span><div className="ps-spacer" /><WindowCaptionControls onClose={close} />
    </header>
    <div className="ps-workspace">
      <aside className="ps-panel">
        <h2>Selected cut</h2>
        {target ? <><b>A · {target.a.label}</b><b>B · {target.b.label}</b></> :
          <><p>Select two adjacent picture clips, or the incoming clip at a straight cut, on one visible unlocked video track.</p>
            <button onClick={close}>Return to editor</button></>}
        {draft.info && <>
          <p>Cut at {draft.info.at.toFixed(2)} s</p>
          <p>A’s spare tail: {handle(draft.info.aTail,draft.info.fps)}</p>
          <p>B’s spare head: {handle(draft.info.bHead,draft.info.fps)}</p>
        </>}
        <h2>Steps</h2><ol><li>Use available source frames</li><li>Build a centered transition</li><li>Keep the cut and audio timing</li></ol>
      </aside>
      <section className="ps-view" aria-label="Transition preview">
        <div className="ps-screen ps-transition-screen" data-frame={ready ? index : undefined}>
          <canvas ref={output} aria-label="Transition frame" style={{ visibility: ready ? "visible" : "hidden" }} />
          {!ready && <p><Film size={23} />{draft.error ?? rendered?.error ?? (draft.applied ? "Loading this frame…" : "Select a cut to preview")}</p>}
        </div>
        <div className="ps-transport"><input type="range" aria-label="Transition frame number" min={0} max={max} value={index}
          disabled={!draft.applied} onChange={(e) => setFrame(Number(e.target.value))} />
          <output>{draft.applied ? `${index+1} / ${max+1}` : "—"}</output></div>
      </section>
      <aside className="ps-panel ps-inspector">
        <h2>Transition</h2>
        <label>Effect<select value={recipe.kind} onChange={(e) => {
          setRecipe({ ...recipe, kind: e.target.value as StudioTransition["kind"] }); setNotice("");
        }}><option value="dissolve">Dissolve</option><option value="wipe">Wipe left to right</option><option value="t041">Push left</option></select></label>
        <label>Requested duration · {recipe.seconds.toFixed(2)} s<input aria-label="Transition duration" type="range" min=".10" max="5" step=".05"
          value={recipe.seconds} onChange={(e) => { setRecipe({ ...recipe, seconds: Number(e.target.value) }); setNotice(""); }} /></label>
        {draft.info && <p>Actual duration: {draft.info.seconds.toFixed(2)} s ({draft.info.frames} frames){draft.info.shortened ? " · limited by footage" : ""}.</p>}
        <h2>My Transition Presets</h2>
        <label>Name<input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button disabled={!name.trim()} onClick={save}><Save size={15} /> Save transition preset</button>
        {saved.length > 0 && <select aria-label="Load transition preset" value="" onChange={(e) => {
          const item = saved[Number(e.target.value)]; if (!item) return;
          setName(item.name); setRecipe(transitionSnapshot(item.recipe)); setFrame(0); setNotice(`Loaded “${item.name}”.`);
        }}><option value="" disabled>Choose a saved transition</option>{saved.map((item,i) => <option key={item.name} value={i}>{item.name}</option>)}</select>}
      </aside>
    </div>
    <footer className="ps-footer"><div role="status">{notice || draft.error || rendered?.error || "No cut, clip length, source trim, or audio timing is changed."}</div>
      <button className="ps-apply" disabled={!draft.applied || !ready} onClick={() => {
        try { apply(transitionSnapshot(recipe)); } catch (error) { setNotice(problem(error)); }
      }}><Film size={15} /> Apply transition</button>
    </footer>
  </main>;
}
