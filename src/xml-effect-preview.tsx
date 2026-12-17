import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Viewer } from "./viewer";
import { emptyProject, newClip, type Asset } from "./model";
import { applyXmlEffectPreset, parseXmlEffectPreset } from "./xml-effect-preset";

const fps = 30;
const duration = 4;
const frames = fps * duration;
const assets: Asset[] = [
  { id: "preset-sample-landscape", name: "Mountain photo", path: "/demo/dolomites.jpg", kind: "image",
    width: 760, height: 507, duration, audio: false },
  { id: "preset-sample-chart", name: "Color chart", path: "/demo/effect-test-chart.svg", kind: "image",
    width: 640, height: 360, duration, audio: false },
];
const base = emptyProject();
const lane = base.tracks.find((track) => track.kind === "video")!;
const noEdit = () => {};

export function XmlEffectPreview({ xml }: { xml: string }) {
  const [sample, setSample] = useState(assets[0].id);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [before, setBefore] = useState(false);
  const result = useMemo(() => {
    const asset = assets.find(({ id }) => id === sample) ?? assets[0];
    try {
      const original = newClip(lane, 0, asset);
      const recipe = parseXmlEffectPreset(xml);
      const clip = before ? original : applyXmlEffectPreset(recipe, original);
      return { project: { ...base, width: 640, height: 360, fps, assets: [asset], clips: [clip] }, name: recipe.name };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [xml, sample, before]);

  useEffect(() => {
    setPlaying(false);
    setFrame(0);
  }, [xml, sample]);

  useEffect(() => {
    if (!playing) return;
    const from = frame;
    const started = performance.now();
    let animation = 0;
    const tick = () => {
      const next = Math.min(frames - 1, from + Math.floor((performance.now() - started) * fps / 1000));
      setFrame(next);
      if (next < frames - 1) animation = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
    // Begin from the current scrub position only when playback starts.
  }, [playing]);

  return <section className="xml-sample" aria-label="Sample effect preview">
    <div className="xml-effect-actions xml-preview-header">
      <label>Sample <select aria-label="Preview sample" value={sample} onChange={(event) => setSample(event.currentTarget.value)}>
        {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
      </select></label>
      <button type="button" className="subtle" aria-pressed={before} onClick={() => setBefore(!before)} disabled={!result.project}>
        {before ? "Show effect" : "Show original"}
      </button>
    </div>
    {result.project ? <>
      <div className="xml-sample-screen" aria-label={`Preview of ${result.name}`}>
        <Viewer project={result.project} time={frame / fps} playing={playing} playbackRate={1}
          quality="Auto" zoom="fit" guide="off" background="black" backgroundColor="#000000" onSelect={noEdit} onMove={noEdit} />
      </div>
      <div className="xml-effect-actions xml-preview-transport">
        <button type="button" className="subtle" aria-label={playing ? "Pause preview" : "Play preview"} onClick={() => {
          if (!playing && frame === frames - 1) setFrame(0);
          setPlaying(!playing);
        }}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
        <input type="range" aria-label="Preview frame" min={0} max={frames - 1} step={1} value={frame}
          onChange={(event) => { setPlaying(false); setFrame(Number(event.currentTarget.value)); }} />
        <output>{(frame / fps).toFixed(2)} s</output>
      </div>
    </> : <p className="xml-error" role="alert">{result.error}</p>}
    <p className="xml-hint">Preview on built-in media. Nothing is added to your timeline.</p>
  </section>;
}
