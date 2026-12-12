import { useEffect, useState } from "react";
import { timecode, type Asset, type EditRange } from "./model";
import { qualityFlags, sampleVisual, visualDistance, visualSignature } from "./visual-insights";

const rangeOf = (asset: Asset): EditRange => asset.initialRange ?? { start: 0, end: asset.duration };

export function VisualInsightsPanel({ asset, range, frame, assets, fps, mode, reveal, addMarker }: {
  asset: Asset;
  range: EditRange;
  frame: number;
  assets: Asset[];
  fps: number;
  mode: "quality" | "similar";
  reveal: (asset: Asset, at: number) => void;
  addMarker?: (flags: string[]) => void;
}) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [flags, setFlags] = useState<string[]>();
  const [matches, setMatches] = useState<{ asset: Asset; at: number; score: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!run) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function analyze() {
      setBusy(true);
      setError("");
      setMatches([]);
      setFlags(undefined);
      if (mode === "quality") {
        setStatus("Sampling nearby frames…");
        const samples = asset.kind === "audio" ? [] : await sampleVisual(asset,
          [frame - .12, frame, frame + .12].map((at) => Math.max(range.start, Math.min(range.end - .01, at))), signal);
        signal.throwIfAborted();
        setFlags(qualityFlags(asset, samples, range));
        return;
      }
      setStatus("Sampling the reference frame…");
      const [source] = await sampleVisual(asset, [frame], signal);
      const reference = visualSignature(source);
      const candidates = assets.filter((item) => item.kind !== "audio" && item.duration > 0 && item.path !== asset.path);
      const found: { asset: Asset; at: number; score: number }[] = [];
      for (const [i, item] of candidates.entries()) {
        setStatus(`Comparing ${i + 1} of ${candidates.length} sources…`);
        const window = rangeOf(item);
        const times = (item.kind === "image" ? [0] : [.15, .5, .85]).map((part) => window.start + (window.end - window.start) * part);
        try {
          const samples = await sampleVisual(item, times, signal);
          const sorted = samples.map((sample, index) => ({
            asset: item, at: times[index], score: visualDistance(reference, visualSignature(sample)),
          })).sort((a, b) => a.score - b.score);
          if (sorted[0]) found.push(sorted[0]);
        } catch (error) {
          if (signal.aborted) throw error;
        }
      }
      signal.throwIfAborted();
      setMatches(found.sort((a, b) => a.score - b.score).slice(0, 12));
      if (!found.length) setError("No other picture sources could be sampled.");
    }
    void analyze().catch((reason) => {
      if (!signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));
    }).finally(() => { if (!signal.aborted) setBusy(false); });
    return () => controller.abort();
  // This run uses the source and position captured when the dialog was opened.
  }, [run]);
  return <div className="editor-form">
    <p className="quiet">{asset.name} · {timecode(frame, fps)}</p>
    <button type="button" className="primary" disabled={busy} onClick={() => setRun((current) => current + 1)}>
      {mode === "quality" ? "Scan source" : "Compare library frames"}
    </button>
    {busy && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    {flags && (flags.length ? <>
      <ul>{flags.map((flag) => <li key={flag}>{flag}</li>)}</ul>
      {addMarker && <button type="button" onClick={() => addMarker(flags)}>Mark these quality flags on the timeline</button>}
    </> : <p role="status">No quality flags in the sampled frames and audio peaks.</p>)}
    {matches.map((match) => <button type="button" className="job" key={match.asset.id} onClick={() => reveal(match.asset, match.at)}>
      <strong>{match.asset.name}</strong><small>{timecode(match.at, fps)}</small>
    </button>)}
  </div>;
}
