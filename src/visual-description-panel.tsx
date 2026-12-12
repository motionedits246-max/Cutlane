import { useEffect, useRef, useState } from "react";
import * as io from "./desktop";
import { type Asset, timecode } from "./model";
import { describeAsset, findDescriptions, packDescriptionVector, type DescriptionIndex } from "./visual-description-search";

export function VisualDescriptionPanel({ assets, fps, index, reveal }: {
  assets: Asset[];
  fps: number;
  index: (entries: DescriptionIndex[]) => void;
  reveal: (asset: Asset, at: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ReturnType<typeof findDescriptions>>([]);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);
  const candidates = assets.filter((asset) => !asset.organization?.visualDescriptions?.length);
  const indexed = assets.length - candidates.length;

  async function perform(action: (signal: AbortSignal) => Promise<void>) {
    if (pending) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setNotice("");
    try { await action(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : String(error));
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  async function build(signal: AbortSignal) {
    const entries: DescriptionIndex[] = [];
    let skipped = 0;
    try {
      for (const [i, asset] of candidates.entries()) {
        signal.throwIfAborted();
        setNotice(`Indexing ${i + 1} of ${candidates.length} media files. ${asset.name}`);
        const entry = await describeAsset(asset, signal);
        if (entry) entries.push(entry);
        else skipped++;
      }
      if (!signal.aborted) setNotice(`Indexed ${entries.length} of ${candidates.length} media files.${
        skipped ? " Some files could not be sampled." : ""}`);
    } finally {
      if (!signal.aborted && entries.length) index(entries);
    }
  }

  async function search(signal: AbortSignal) {
    const phrase = query.trim();
    if (!phrase) return;
    setMatches([]);
    setNotice("Searching indexed frame descriptions…");
    const [vector] = await io.embedPictureText([phrase]);
    if (signal.aborted) return;
    const results = findDescriptions(assets, packDescriptionVector(vector));
    setMatches(results);
    setNotice(results.length ? `Found ${results.length} matching sources.` : "No close matches in indexed frames.");
  }

  return <div className="editor-form">
    <p className="minor-copy">Runs on this PC through Ollama with the moondream and all-minilm models. Indexing samples up to three frames per source.</p>
    <div className="subtitle-toolbar">
      <button type="button" disabled={pending || !candidates.length} onClick={() => void perform(build)}>
        Index {candidates.length} new {candidates.length === 1 ? "source" : "sources"}
      </button>
      {pending && <button type="button" onClick={() => {
        request.current?.abort(); setPending(false); setNotice("Canceled.");
      }}>Cancel</button>}
    </div>
    <form className="subtitle-toolbar" onSubmit={(event) => { event.preventDefault(); void perform(search); }}>
      <input aria-label="Describe footage to find" placeholder="Describe footage to find" maxLength={500} value={query}
        onChange={(event) => setQuery(event.currentTarget.value)} />
      <button type="submit" className="primary" disabled={pending || !query.trim() || !indexed}>Search {indexed} indexed</button>
    </form>
    {notice && <p role="status">{notice}</p>}
    <div className="subtitle-cue-list">
      {matches.map(({ asset, at, text }) => <button type="button" className="job" key={asset.id} onClick={() => reveal(asset, at)}>
        <strong>{asset.name} · {timecode(at, fps)}</strong><small>{text}</small>
      </button>)}
    </div>
  </div>;
}
