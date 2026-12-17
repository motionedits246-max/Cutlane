import { Select } from "./select";
import { resumePreviewAudio } from "./audio-mix";
import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Viewer } from "./viewer";
import { emptyProject, endOf, newClip, type Asset } from "./model";
import { applyXmlEffectPreset, parseXmlEffectPreset, type XmlEffectPreset } from "./xml-effect-preset";
import { applyXmlAudioSettings, placeXmlSound, renderXmlAudioPreview, renderXmlSound } from "./xml-audio-recipe";
import { createXmlTransitionPreviewProject } from "./xml-transition-recipe";

const fps = 30;
const duration = 4;
const assets: Asset[] = [
  { id: "preset-sample-landscape", name: "Mountain photo", path: "/demo/dolomites.jpg", kind: "image",
    width: 760, height: 507, duration, audio: false },
  { id: "preset-sample-chart", name: "Color chart", path: "/demo/effect-test-chart.svg", kind: "image",
    width: 640, height: 360, duration, audio: false },
];
const base = { ...emptyProject(), width: 640, height: 360, fps };
const lane = base.tracks.find((track) => track.kind === "video")!;
const titles = base.tracks.find((track) => track.kind === "text")!;
const noEdit = () => {};
const sampleSound = { kind: "rumble", duration, gain: 100 } as const;
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

function usePreviewAudio(preset: XmlEffectPreset | undefined) {
  const [state, setState] = useState<{ preset: XmlEffectPreset; wet?: Asset; dry?: Asset; error?: string }>();
  useEffect(() => {
    if (preset?.kind !== "audio" && preset?.kind !== "sound") return;
    const job = new AbortController();
    const urls: string[] = [];
    const toAsset = (file: File, length: number, id: string): Asset => {
      const path = URL.createObjectURL(file);
      urls.push(path);
      return { id, kind: "audio", audio: true, name: preset.name, duration: length, width: 0, height: 0, path };
    };
    void (async () => {
      try {
        if (preset.kind === "audio") {
          const dry = await renderXmlAudioPreview({}, job.signal);
          const wet = preset.audio.effect ? await renderXmlAudioPreview({ effect: preset.audio.effect }, job.signal) : dry;
          if (job.signal.aborted) return;
          const original = toAsset(dry, duration, "preset-sample-audio-dry");
          setState({ preset, dry: original, wet: wet === dry ? original : toAsset(wet, duration, "preset-sample-audio-wet") });
        } else {
          const file = await renderXmlSound(preset.sound, job.signal);
          if (!job.signal.aborted) setState({ preset, wet: toAsset(file, preset.sound.duration, "preset-sample-audio") });
        }
      } catch (error) {
        if (!job.signal.aborted) setState({ preset, error: errorText(error) });
      }
    })();
    return () => { job.abort(); urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [preset]);
  return state && state.preset === preset ? state : undefined;
}

export function XmlEffectPreview({ xml }: { xml: string }) {
  const [sample, setSample] = useState(assets[0].id);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [before, setBefore] = useState(false);
  const validation = useMemo(() => {
    try { return { preset: parseXmlEffectPreset(xml) }; }
    catch (error) { return { error: errorText(error) }; }
  }, [xml]);
  const audio = usePreviewAudio(validation.preset);
  const result = useMemo(() => {
    if (!validation.preset) return { error: validation.error };
    const preset = validation.preset;
    const asset = assets.find(({ id }) => id === sample) ?? assets[0];
    const original = { ...newClip(lane, 0, asset), id: "preset-preview-picture" };
    const sampleProject = { ...base, assets: [asset], clips: [original] };
    try {
      if (preset.kind === "transition") {
        return { project: createXmlTransitionPreviewProject(base, asset, assets.find(({ id }) => id !== asset.id)!, preset.transition, before) };
      }
      if (preset.kind === "audio" || preset.kind === "sound") {
        if (audio?.error) return { error: audio.error };
        const previewAsset = preset.kind === "audio" && before ? audio?.dry : audio?.wet;
        if (!previewAsset) return {};
        const trackProject = { ...sampleProject, clips: [{ ...original, length: previewAsset.duration }] };
        const sound = placeXmlSound(trackProject, previewAsset, preset.kind === "sound" ? preset.sound : sampleSound);
        const clip = { ...sound.clips[1], id: `preset-preview-audio-${previewAsset.id}` };
        return { project: { ...sound, clips: [sound.clips[0],
          !before && preset.kind === "audio" ? applyXmlAudioSettings(clip, { ...preset.audio, effect: undefined }) : clip] } };
      }
      if (preset.kind === "text") {
        const title = { ...newClip(titles, 0), id: "preset-preview-title", text: "Cutlane", y: 0, fontSize: 12 };
        return { project: { ...sampleProject, clips: [original, before ? title : applyXmlEffectPreset(preset, title)] } };
      }
      return { project: { ...sampleProject, clips: [before ? original : applyXmlEffectPreset(preset, original)] } };
    } catch (error) {
      return { error: errorText(error) };
    }
  }, [validation, sample, before, audio]);

  const frames = Math.max(1, Math.ceil((result.project ? Math.max(0, ...result.project.clips.map(endOf)) : duration) * fps));
  const displayedFrame = Math.min(frame, frames - 1);
  const isSound = validation.preset?.kind === "sound";
  useEffect(() => {
    setPlaying(false);
    setFrame(0);
    setBefore(false);
  }, [xml, sample]);

  useEffect(() => {
    if (!playing) return;
    const from = Math.min(frame, frames - 1);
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
  }, [playing, frames]);

  return <section className="xml-sample" aria-label="Sample effect preview">
    <div className="xml-effect-actions xml-preview-header">
      <label>Sample <Select aria-label="Preview sample" value={sample} onChange={(value) => setSample(value)}>
        {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
      </Select></label>
      {!isSound && <button type="button" className="subtle" aria-pressed={before} onClick={() => setBefore(!before)} disabled={!result.project}>
        {before ? "Show effect" : "Show original"}
      </button>}
    </div>
    {result.project ? <>
      <div className="xml-sample-screen" aria-label={`Preview of ${validation.preset?.name}`}>
        <Viewer project={result.project} time={displayedFrame / fps} playing={playing} playbackRate={1}
          quality="Auto" zoom="fit" guide="off" background="black" backgroundColor="#000000" onSelect={noEdit} onMove={noEdit} />
      </div>
      <div className="xml-effect-actions xml-preview-transport">
        <button type="button" className="subtle" aria-label={playing ? "Pause preview" : "Play preview"} onClick={() => {
          if (!playing) resumePreviewAudio();
          if (!playing && displayedFrame === frames - 1) setFrame(0);
          setPlaying(!playing);
        }}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
        <input type="range" aria-label="Preview frame" min={0} max={frames - 1} step={1} value={displayedFrame}
          onChange={(event) => { setPlaying(false); setFrame(Number(event.currentTarget.value)); }} />
        <output>{(displayedFrame / fps).toFixed(2)} s</output>
      </div>
    </> : result.error ? <p className="xml-error" role="alert">{result.error}</p>
      : <p className="xml-hint" role="status">Preparing preview audio…</p>}
    <p className="xml-hint">{validation.preset?.kind === "audio"
      ? "Listen to a built-in sample. Effect audition approximates the export filters. Your timeline is unchanged."
      : "Preview uses built-in media. Nothing is added to your timeline."}</p>
  </section>;
}
