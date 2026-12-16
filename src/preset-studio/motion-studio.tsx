import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Blend, Film, Save } from "lucide-react";
import { mediaUrl } from "../desktop";
import { animationScale, opacityAt, poseAt, type Clip, type Key, type Project } from "../model";
import { WindowCaptionControls } from "../window-chrome";
import { initialStudioMotion, makeStudioMotionKeys, motionSnapshot, type StudioMotion } from "./clip-motion-draft";

export type MotionTarget = { project: Project; clip: Clip };
const vault = "cutlane.preset-studio.motion.v1";
const problem = (error: unknown) => error instanceof Error ? error.message : String(error);
type Item = { name: string; recipe: StudioMotion };
function motionPresets(): Item[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(vault) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 40).flatMap((item) => {
      try { return typeof item?.name === "string" && item.name.trim() && item.name.length <= 60
        ? [{ name: item.name, recipe: motionSnapshot(item.recipe) }] : []; }
      catch { return []; }
    }) : [];
  } catch { return []; }
}

export function MotionStudio({ close, effects, text, target, apply }: {
  close: () => void; effects: () => void; text: () => void; target?: MotionTarget;
  apply: (recipe: StudioMotion) => void;
}) {
  const [recipe, setRecipe] = useState(initialStudioMotion);
  const [frame, setFrame] = useState(0);
  const [name, setName] = useState("My clip motion");
  const [saved, setSaved] = useState(motionPresets);
  const [graph, setGraph] = useState(false);
  const [notice, setNotice] = useState("");
  const clip = target?.clip;
  const project = target?.project;
  const fps = project?.fps ?? 30;
  const max = Math.max(0, Math.ceil((clip?.length ?? 0) * fps - .000001) - 1);
  const index = Math.min(max, frame);
  const source = clip && project?.assets.find((asset) => asset.id === clip.assetId);
  const url = mediaUrl(source?.path);
  const video = useRef<HTMLVideoElement>(null);
  const [readyFrame, setReadyFrame] = useState<number>();
  const [loadedImage, setLoadedImage] = useState("");
  const [mediaError, setMediaError] = useState("");

  const draft = useMemo((): { keys?: Key[]; error?: string; project?: Project } => {
    if (!clip || !project) return {};
    try {
      const keys = makeStudioMotionKeys(clip, recipe);
      const track = project.tracks.find((t) => t.id === clip.trackId);
      if (!track || track.locked || track.hidden) throw new Error("Choose an unlocked, visible video track.");
      const previewClip = { ...clip, start: 0, keys };
      return { keys, project: { ...project, clips: [previewClip], tracks: [{ ...track, solo: false }] } };
    } catch (error) { return { error: problem(error) }; }
  }, [clip, project, recipe]);

  useEffect(() => {
    setFrame(0);
  }, [clip?.id]);

  useEffect(() => {
    setMediaError("");
    setLoadedImage("");
    setReadyFrame(undefined);
  }, [url]);
  const at = index / fps;
  const localTime = clip ? clip.source + at * clip.rate : 0;
  function seek() {
    const element = video.current;
    if (!element || element.readyState < 1) return;
    const time = Math.max(0, Math.min(localTime, element.duration - .001));
    if (Math.abs(element.currentTime - time) < .001 && !element.seeking) {
      if (element.readyState >= 2) setReadyFrame(index);
      return;
    }
    setReadyFrame(undefined);
    element.currentTime = time;
  }
  useEffect(seek, [localTime, index, url]);
  const edited = draft.project?.clips[0];
  const pose = edited && poseAt(edited, at);
  const ready = !!url && (source?.kind === "image" ? loadedImage === url : readyFrame === index);
  const mediaStyle = edited && pose ? {
    transform: `translate(${pose.x}%, ${pose.y}%) rotate(${pose.rotation}deg) scale(${pose.scale * animationScale(edited, at) / 100 * (edited.flipX ? -1 : 1)}, ${pose.scale * animationScale(edited, at) / 100 * (edited.flipY ? -1 : 1)})`,
    opacity: ready ? opacityAt(edited, at) : 0,
    objectFit: edited.fit === "cover" ? "cover" as const : edited.fit === "stretch" ? "fill" as const : "contain" as const,
  } : undefined;
  function edit<K extends keyof StudioMotion>(key: K, value: StudioMotion[K]) {
    setRecipe((old) => ({ ...old, [key]: value }));
    setNotice("");
  }
  function save() {
    try {
      const preset = { name: name.trim(), recipe: motionSnapshot(recipe) };
      if (!preset.name) throw new Error("Name the motion preset first.");
      const next = [preset, ...saved.filter(({ name }) => name !== preset.name)].slice(0, 40);
      localStorage.setItem(vault, JSON.stringify(next));
      setSaved(next);
      setNotice(`Saved “${preset.name}” without the source clip.`);
    } catch (error) { setNotice(problem(error)); }
  }

  return <main className="ps-studio" aria-label="Preset Studio Clip Motion">
    <header className="ps-header" data-tauri-drag-region>
      <button onClick={close} aria-label="Leave Preset Studio"><ArrowLeft size={17} /></button>
      <Blend size={19} /><strong>Preset Studio</strong><span className="ps-divider" />
      <button onClick={effects}>Effects</button><button onClick={text}>Text Animation</button>
      <span aria-current="page">Clip Motion</span><div className="ps-spacer" /><WindowCaptionControls onClose={close} />
    </header>
    <div className="ps-workspace">
      <aside className="ps-panel">
        <h2>Input clip</h2>
        {clip ? <><b>{clip.label}</b><p>{clip.length.toFixed(2)} s · {fps} fps</p></>
          : <><p>Return to the editor and select one image or video clip on a visible, unlocked track.</p>
            <button onClick={close}>Return to editor</button></>}
        <h2>Steps</h2>
        <ol><li>Preview the selected picture</li><li>Animate {recipe.effect === "slide-up" ? "position" : recipe.effect === "zoom" ? "scale" : "opacity"} on the {recipe.phase}</li>
          <li>Apply editable keyframes</li></ol>
        <p>Applies to the selected clip only. Timing and audio stay unchanged.</p>
      </aside>
      <section className="ps-view" aria-label="Clip Motion preview">
        <div className="ps-screen ps-motion-screen" data-frame={ready ? index : undefined}>
          {url && edited && source?.kind === "image" && <img src={url} alt="Selected still preview" onLoad={() => setLoadedImage(url)}
            style={mediaStyle} onError={() => setMediaError("Could not load this still image.")} />}
          {url && edited && source?.kind === "video" && <video ref={video} key={url} src={url} style={mediaStyle} muted playsInline preload="auto"
            aria-label="Selected video preview" onLoadedMetadata={seek} onLoadedData={seek} onSeeked={seek}
            onError={() => setMediaError("Could not decode this video. Try a preview copy of the clip.")} />}
          {!ready && <p><Film size={23} />{draft.error || mediaError || (url ? "Loading this frame…" : "Select a timeline clip to preview motion")}</p>}
        </div>
        <div className="ps-transport"><input type="range" aria-label="Clip Motion frame" min={0} max={max} value={index}
          disabled={!draft.project} onChange={(e) => setFrame(Number(e.target.value))} />
          <output>{(index / fps).toFixed(2)} s</output></div>
      </section>
      <aside className="ps-panel ps-inspector">
        <h2>Motion</h2>
        <label>Phase<select value={recipe.phase} onChange={(e) => edit("phase", e.target.value as StudioMotion["phase"])}>
          <option value="enter">Enter</option><option value="exit">Exit</option><option value="loop">Loop</option></select></label>
        <label>Action<select value={recipe.effect} onChange={(e) => edit("effect", e.target.value as StudioMotion["effect"])}>
          <option value="slide-up">Slide up</option><option value="zoom">Zoom</option><option value="fade">Fade</option></select></label>
        <label>Amount · {recipe.amount}%<input type="range" min={1} max={100} value={recipe.amount} onChange={(e) => edit("amount", Number(e.target.value))} /></label>
        {recipe.phase === "loop" ? <label>Cycles · {recipe.cycles}<input type="range" min={1} max={8} value={recipe.cycles}
          onChange={(e) => edit("cycles", Number(e.target.value))} /></label>
          : <label>Duration · {Math.min(clip?.length ?? recipe.seconds, recipe.seconds).toFixed(2)} s
            <input type="range" min=".05" max="10" step=".05" value={recipe.seconds} onChange={(e) => edit("seconds", Number(e.target.value))} /></label>}
        <button aria-expanded={graph} onClick={() => setGraph(!graph)}>Edit curve</button>
        {graph && <div className="ps-text-curve">
          <svg role="img" aria-label="Clip easing curve" viewBox="0 0 100 70">
            <path d={`M0 66 C${recipe.curve[0] * 100} ${66 - recipe.curve[1] * 62} ${recipe.curve[2] * 100} ${66 - recipe.curve[3] * 62} 100 4`} />
          </svg>
          <div className="ps-text-curve-handles">{["X1", "Y1", "X2", "Y2"].map((label, i) =>
            <label key={label}>{label}<input aria-label={`Motion curve ${label}`} type="range" min="0" max="1" step=".01" value={recipe.curve[i]}
              onChange={(e) => { const curve: StudioMotion["curve"] = [...recipe.curve]; curve[i] = Number(e.target.value); edit("curve", curve); }} /></label>)}</div>
        </div>}
        <h2>My Motion Presets</h2>
        <label>Preset name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <button disabled={!name.trim()} onClick={save}><Save size={15} /> Save motion preset</button>
        {saved.length > 0 && <select aria-label="Load motion preset" value="" onChange={(e) => {
          const item = saved[Number(e.target.value)]; if (!item) return;
          setRecipe(motionSnapshot(item.recipe)); setName(item.name); setNotice(`Loaded “${item.name}”.`);
        }}><option value="" disabled>Choose a saved motion</option>{saved.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}</select>}
      </aside>
    </div>
    <footer className="ps-footer"><div role="status">{notice || draft.error || mediaError || "Preview shows the clip’s transforms. Other timeline layers and effects are not shown."}</div>
      <button className="ps-apply" disabled={!draft.keys || !ready} onClick={() => {
        try { apply(motionSnapshot(recipe)); } catch (error) { setNotice(problem(error)); }
      }}><Film size={15} /> Apply motion</button>
    </footer>
  </main>;
}
