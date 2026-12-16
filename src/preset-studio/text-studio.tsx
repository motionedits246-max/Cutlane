import { decodeTitleImage, paintTitleImage, titleImageDefaults } from "../title-photo-fill";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Blend, Save, Type } from "lucide-react";
import { createTrack, newClip, type Clip } from "../model";
import { paintAdvancedTitle } from "../title-canvas";
import { WindowCaptionControls } from "../window-chrome";
import type { BezierHandles } from "../transform-curves";
import { editableStudioTitle, initialStudioText, type StudioText } from "./text-animation";

import { titleFinishSnapshot, type TitleFinish } from "./title-finish";

const vault = "cutlane.preset-studio.titles.v1";
const fps = 30;
type SavedTitle = { name: string; document: StudioText };

function snapshotTitle(document: StudioText): StudioText {
  editableStudioTitle(document);
  const { version, text, seconds, font, size, fill, intro, outro, travel, curve, holdPulses } = document;
  const finish = titleFinishSnapshot(document.finish);
  return { version, text, seconds, font, size,
    fill: fill.kind === "solid" ? { kind: "solid", first: fill.first } : { kind: "gradient", first: fill.first, second: fill.second },
    intro, outro, travel, curve: [...curve], ...(finish && { finish }), ...(holdPulses && { holdPulses }) };
}

function readTitles(): SavedTitle[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(vault) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 40).flatMap((item) => {
      try { return typeof item.name === "string" && item.name.trim() && item.name.length <= 60
        ? [{ name: item.name, document: snapshotTitle(item.document) }] : []; } catch { return []; }
    }) : [];
  } catch { return []; }
}

export function TextStudio({ width, height, close, effects, apply }: {
  width: number; height: number; close: () => void; effects: () => void; apply: (fields: Partial<Clip>, image?: File) => Promise<void>;
}) {
  const [doc, setDoc] = useState(initialStudioText);
  const [name, setName] = useState("Animated title");
  const [useImage, setUseImage] = useState(false);
  const [photo, setPhoto] = useState<{ file: File; image: HTMLImageElement }>();
  const [imageFit, setImageFit] = useState<{ x: number; y: number; zoom: number }>({ ...titleImageDefaults });
  const [preparing, setPreparing] = useState(false);
  const [applying, setApplying] = useState(false);
  const imageVersion = useRef(0);
  const [saved, setSaved] = useState(readTitles);
  const [notice, setNotice] = useState("Preview your title, then add it as editable text.");
  const [graph, setGraph] = useState(false);
  const [frame, setFrame] = useState(18);
  const [playing, setPlaying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = Math.ceil(doc.seconds * fps);
  const at = Math.min(frame, frames - 1) / fps;
  const dimensions = Math.max(1, width, height);
  const w = Math.max(1, Math.round(720 * width / dimensions)), h = Math.max(1, Math.round(720 * height / dimensions));
  const clip = useMemo(() => {
    try {
      const title = { ...newClip(createTrack("text"), 0), ...editableStudioTitle(useImage ? { ...doc, finish: undefined } : doc) };
      if (useImage) title.textVisual = { ...title.textVisual, titleImage: { ...imageFit, assetId: "studio-preview" } };
      return title;
    }
    catch { return undefined; }
  }, [doc, useImage, imageFit]);

  useEffect(() => {
    if (!playing) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const next = Math.floor((performance.now() - started) / (1000 / fps));
      setFrame(Math.min(next, frames - 1));
      if (next >= frames - 1) setPlaying(false);
    }, 1000 / fps);
    return () => window.clearInterval(timer);
  }, [frames, playing]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let current = true;
    const paint = () => {
      if (!current) return;
      ctx.clearRect(0, 0, w, h);
      if (clip && useImage && photo) paintTitleImage(ctx, clip, at, photo.image);
      else if (clip && !useImage) paintAdvancedTitle(ctx, clip, at);
    };
    paint();
    void document.fonts.ready.then(paint);
    return () => { current = false; };
  }, [clip, at, w, h, useImage, photo]);

  async function pickImage(file?: File) {
    if (!file || applying) return;
    const version = ++imageVersion.current;
    setPhoto(undefined);
    setPreparing(false);
    if (file.size > 20 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setNotice("Choose a PNG, JPEG or WebP under 20 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreparing(true);
    try {
      const image = await decodeTitleImage(url);
      if (version === imageVersion.current) { setPhoto({ file, image }); setNotice("Image clipped inside the text."); }
    } catch (error) {
      if (version === imageVersion.current) setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      URL.revokeObjectURL(url);
      if (version === imageVersion.current) setPreparing(false);
    }
  }
  async function submit() {
    if (!clip || applying || preparing || (useImage && !photo)) return;
    setApplying(true);
    try {
      const title = editableStudioTitle(useImage ? { ...doc, finish: undefined } : doc);
      if (useImage) title.textVisual = { ...title.textVisual, titleImage: { ...imageFit, assetId: "studio-preview" } };
      await apply(title, useImage ? photo?.file : undefined);
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setApplying(false); }
  }

  const change = <K extends keyof StudioText>(key: K, value: StudioText[K]) => {
    setDoc((prev) => ({ ...prev, [key]: value }));
  };
  const color = (index: "first" | "second", value: string) => {
    if (index === "first") change("fill", { ...doc.fill, first: value });
    else if (doc.fill.kind === "gradient") change("fill", { ...doc.fill, second: value });
  };
  const setFinish = <K extends keyof TitleFinish>(key: K, value: TitleFinish[K]) =>
    setDoc((previous) => ({ ...previous, finish: { ...previous.finish, [key]: value } }));
  const hold = Math.max(0, doc.seconds - doc.intro - doc.outro);
  const phase = (value: "intro" | "outro", input: number) =>
    change(value, Math.min(doc.seconds - doc[value === "intro" ? "outro" : "intro"], Math.max(0, input)));
  const save = () => {
    try {
      if (!name.trim()) throw new Error("Name this text preset first.");
      const item = { name: name.trim(), document: snapshotTitle(doc) };
      const next = [item, ...saved.filter((r) => r.name !== item.name)].slice(0, 40);
      localStorage.setItem(vault, JSON.stringify(next));
      setSaved(next);
      setNotice(`Saved “${item.name}” in My Text Presets.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
  };
  const setCurve = (index: number, value: number) => {
    const curve: BezierHandles = [...doc.curve];
    curve[index] = value;
    change("curve", curve);
  };

  return <main className="ps-studio" aria-label="Preset Studio Text Animation">
    <header className="ps-header" data-tauri-drag-region>
      <button onClick={close} disabled={applying} aria-label="Leave Preset Studio"><ArrowLeft size={17} /></button>
      <Blend size={19} /><strong>Preset Studio</strong><span className="ps-divider" />
      <button onClick={effects} disabled={applying}>Effects</button><span aria-current="page">Text Animation</span>
      <div className="ps-spacer" /><WindowCaptionControls onClose={applying ? undefined : close} />
    </header>
    <div className="ps-workspace">
      <aside className="ps-panel">
        <h2>Title</h2>
        <label>Text<textarea rows={4} maxLength={1000} value={doc.text} onChange={(event) => change("text", event.target.value)} /></label>
        <label>Font<select value={doc.font} onChange={(event) => change("font", event.target.value as StudioText["font"])}>
          <option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option></select></label>
        <label>Size · {doc.size}%<input type="range" min="3" max="30" value={doc.size} onChange={(event) => change("size", Number(event.target.value))} /></label>
        <h2>Steps</h2>
        <ol><li>Intro · {doc.intro.toFixed(2)} s</li><li>Hold · {Math.max(0, doc.seconds - doc.intro - doc.outro).toFixed(2)} s</li><li>Outro · {doc.outro.toFixed(2)} s</li></ol>
      </aside>
      <section className="ps-view" aria-label="Title preview">
        <div className="ps-screen ps-title-screen"><canvas ref={canvas} width={w} height={h} aria-label="Animated title preview" /></div>
        <div className="ps-transport">
          <button disabled={!clip} onClick={() => { if (!playing) setFrame(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play"}</button>
          <input type="range" aria-label="Title frame" min={0} max={frames - 1} value={Math.min(frame, frames - 1)}
            onChange={(event) => { setPlaying(false); setFrame(Number(event.target.value)); }} />
          <output>{at.toFixed(2)} s</output>
        </div>
      </section>
      <aside className="ps-panel ps-inspector">
        <h2>Appearance</h2>
        <label>Fill<select disabled={applying} value={useImage ? "image" : doc.fill.kind} onChange={(event) => {
          const kind = event.target.value;
          setUseImage(kind === "image");
          if (kind === "image") { setNotice("Choose a still to clip inside the glyphs."); return; }
          change("fill", kind === "gradient" ? { kind: "gradient", first: doc.fill.first, second: "#71D5E4" }
            : { kind: "solid", first: doc.fill.first });
        }}><option value="solid">Solid color</option><option value="gradient">Gradient</option>
          <option value="image">Image inside text</option></select></label>
        {useImage ? <>
          <label className="ps-input"><Type size={16} /><span>Choose fill image<small>{photo?.file.name ?? "PNG, JPEG or WebP"}</small></span>
            <input type="file" aria-label="Choose fill image" accept="image/png,image/jpeg,image/webp" disabled={applying}
              onChange={(e) => { void pickImage(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} /></label>
          {(["zoom", "x", "y"] as const).map((key) => <label key={key}>{key === "zoom" ? "Image zoom" : key === "x" ? "Image pan X" : "Image pan Y"}
            <input type="range" aria-label={`Image ${key}`} disabled={applying} min={key === "zoom" ? 100 : -100}
              max={key === "zoom" ? 300 : 100} value={imageFit[key]} onChange={(e) => setImageFit({ ...imageFit, [key]: Number(e.target.value) })} /></label>)}
        </> : <div className="ps-color-pair"><label>{doc.fill.kind === "solid" ? "Color" : "Top color"}<input type="color" value={doc.fill.first} onChange={(e) => color("first", e.target.value)} /></label>
          {doc.fill.kind === "gradient" && <label>Bottom color<input type="color" value={doc.fill.second} onChange={(e) => color("second", e.target.value)} /></label>}</div>}
        {useImage ? <p>Outline and shadow are unavailable with image fills.</p> : <details className="ps-text-finish">
          <summary>Outline, shadow and gradient</summary>
          {doc.fill.kind === "gradient" && <>
            <label><span>Middle gradient stop</span><input type="checkbox" checked={!!doc.finish?.gradientStop}
              onChange={(e) => setFinish("gradientStop", e.target.checked ? { color: "#AFA7FF", position: .5 } : undefined)} /></label>
            {doc.finish?.gradientStop && <><label>Middle color<input type="color" value={doc.finish.gradientStop.color}
              onChange={(e) => setFinish("gradientStop", { ...doc.finish!.gradientStop!, color: e.target.value })} /></label>
              <label>Stop position · {Math.round(doc.finish.gradientStop.position * 100)}%
                <input type="range" min=".05" max=".95" step=".01" value={doc.finish.gradientStop.position}
                  onChange={(e) => setFinish("gradientStop", { ...doc.finish!.gradientStop!, position: Number(e.target.value) })} /></label></>}
          </>}
          <label><span>Outline</span><input type="checkbox" checked={!!doc.finish?.outline}
            onChange={(e) => setFinish("outline", e.target.checked ? { color: "#1F2937", weight: 8 } : undefined)} /></label>
          {doc.finish?.outline && <><label>Outline color<input type="color" value={doc.finish.outline.color}
            onChange={(e) => setFinish("outline", { ...doc.finish!.outline!, color: e.target.value })} /></label>
            <label>Outline weight · {doc.finish.outline.weight}%<input type="range" min="1" max="15" value={doc.finish.outline.weight}
              onChange={(e) => setFinish("outline", { ...doc.finish!.outline!, weight: Number(e.target.value) })} /></label></>}
          <label><span>Shadow</span><input type="checkbox" checked={!!doc.finish?.shadow}
            onChange={(e) => setFinish("shadow", e.target.checked ? { color: "#000000", blur: 12, distance: 10 } : undefined)} /></label>
          {doc.finish?.shadow && <><label>Shadow color<input type="color" value={doc.finish.shadow.color}
            onChange={(e) => setFinish("shadow", { ...doc.finish!.shadow!, color: e.target.value })} /></label>
            {(["blur", "distance"] as const).map((key) => <label key={key}>Shadow {key} · {doc.finish!.shadow![key]}%
              <input type="range" min="0" max={key === "blur" ? 40 : 25} value={doc.finish!.shadow![key]}
                onChange={(e) => setFinish("shadow", { ...doc.finish!.shadow!, [key]: Number(e.target.value) })} /></label>)}</>}
        </details>}
        <h2>Timing</h2>
        <label>Duration · {doc.seconds.toFixed(1)} s<input type="range" min="1" max="12" step=".1" value={doc.seconds}
          onChange={(e) => setDoc((old) => { const seconds = Number(e.target.value); const scale = Math.min(1, seconds / (old.intro + old.outro || 1));
            return { ...old, seconds, intro: old.intro * scale, outro: old.outro * scale }; })} /></label>
        <label>Intro<input aria-label="Intro duration" type="range" min="0" max={doc.seconds - doc.outro} step=".01" value={doc.intro} onChange={(e) => phase("intro", Number(e.target.value))} /></label>
        <label>Outro<input aria-label="Outro duration" type="range" min="0" max={doc.seconds - doc.intro} step=".01" value={doc.outro} onChange={(e) => phase("outro", Number(e.target.value))} /></label>
        <label>Hold pulses · {hold < .25 ? 0 : doc.holdPulses ?? 0}<input type="range" min="0" max="6" step="1"
          value={hold < .25 ? 0 : doc.holdPulses ?? 0} disabled={hold < .25}
          onChange={(e) => change("holdPulses", Number(e.target.value))} /></label>
        {hold < .25 && <p>Hold pulses need at least 0.25 s of hold time.</p>}
        <button aria-expanded={graph} onClick={() => setGraph(!graph)}>Edit curve</button>
        {graph && <div className="ps-text-curve">
          <svg role="img" aria-label="Title easing curve" viewBox="0 0 100 70">
            <path d={`M0 66 C${doc.curve[0] * 100} ${66 - doc.curve[1] * 62} ${doc.curve[2] * 100} ${66 - doc.curve[3] * 62} 100 4`} />
          </svg>
          <div className="ps-text-curve-handles">{["X1", "Y1", "X2", "Y2"].map((label, i) =>
            <label key={label}>{label}<input aria-label={label} type="range" min="0" max="1" step=".01" value={doc.curve[i]} onChange={(e) => setCurve(i, Number(e.target.value))} /></label>)}</div>
        </div>}
        <h2>My Text Presets</h2>
        <label>Preset name<input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {useImage && <p>Image fills are saved in the project, not in the text preset library.</p>}
        <button disabled={!clip || !name.trim() || useImage || applying} onClick={save}><Save size={15} /> Save title preset</button>
        {saved.length > 0 && <select aria-label="Load text preset" value="" onChange={(e) => {
          const picked = saved[Number(e.target.value)]; if (!picked) return;
          setUseImage(false); setDoc(snapshotTitle(picked.document)); setName(picked.name); setFrame(18); setPlaying(false);
          setNotice(`Loaded “${picked.name}”.`);
        }}><option value="" disabled>Choose a saved title</option>{saved.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}</select>}
      </aside>
    </div>
    <footer className="ps-footer"><div role="status">{notice}</div>
      <button className="ps-apply" disabled={!clip || applying || preparing || (useImage && !photo)} onClick={() => void submit()}><Type size={15} /> Add editable title</button>
    </footer>
  </main>;
}
