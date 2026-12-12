import { useEffect, useRef, useState } from "react";
import type { Asset } from "./model";
import { desktop } from "./desktop";
import { suggestSmartTags, suggestVisionTags, type SmartTagResult } from "./smart-bins";

export function SmartBinsPanel({ assets, apply }: {
  assets: Asset[];
  apply: (results: SmartTagResult[]) => void;
}) {
  const [results, setResults] = useState<SmartTagResult[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [vision, setVision] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  async function scan() {
    if (running) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);
    setResults([]);
    const found: SmartTagResult[] = [];
    let skipped = 0;
    let visionError = "";
    for (const [index, asset] of assets.entries()) {
      if (controller.signal.aborted) return;
      setNotice(`Scanning ${index + 1} of ${assets.length} media files…`);
      try {
        let result = await suggestSmartTags(asset, controller.signal);
        if (vision && !visionError) {
          try { result = await suggestVisionTags(result, controller.signal); }
          catch (error) {
            if (controller.signal.aborted) return;
            visionError = error instanceof Error ? error.message : String(error);
          }
        }
        found.push(result);
      }
      catch {
        if (controller.signal.aborted) return;
        skipped++;
      }
    }
    if (controller.signal.aborted) return;
    setResults(found);
    setSelected(new Set(found.map(({ asset }) => asset.id)));
    setNotice(`Scanned ${found.length} of ${assets.length} media files.${skipped ? " Some files could not be sampled." : ""}${
      visionError ? ` Object and shot analysis stopped. ${visionError}` : ""}`);
    setRunning(false);
  }

  return <div className="editor-form">
    <p className="minor-copy">Sample picture media for orientation, darkness, camera movement and scene changes. Saved tags appear as smart bins.</p>
    {desktop && <label className="field-check"><input type="checkbox" checked={vision} disabled={running}
      onChange={(event) => setVision(event.target.checked)} /> Include objects and shot sizes using local Ollama (moondream)</label>}
    <button type="button" disabled={running || !assets.length} onClick={() => void scan()}>Scan media for tags</button>
    {running && <button type="button" onClick={() => {
      request.current?.abort(); setRunning(false); setNotice("Media scan canceled.");
    }}>Cancel scan</button>}
    {notice && <p role="status">{notice}</p>}
    <div className="subtitle-cue-list">
      {results.map(({ asset, tags }) => <label key={asset.id} className="field-check">
        <input type="checkbox" checked={selected.has(asset.id)} onChange={(event) => {
          const next = new Set(selected);
          if (event.currentTarget.checked) next.add(asset.id); else next.delete(asset.id);
          setSelected(next);
        }} />
        <span>{asset.name} · {tags.join(", ") || "No suggested tags"}</span>
      </label>)}
    </div>
    {!!results.length && <button type="button" className="primary" disabled={!selected.size}
      onClick={() => apply(results.filter(({ asset }) => selected.has(asset.id)))}>Save selected media tags</button>}
  </div>;
}
