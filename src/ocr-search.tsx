import { useState } from "react";
import { scanVisibleText } from "./desktop";
import { timecode, type Asset } from "./model";
import { Select } from "./select";

type Result = { at: number; text: string };

export function OcrSearch({ assets, selected, fps, open }: {
  assets: Asset[];
  selected?: string | null;
  fps: number;
  open: (asset: Asset, at: number) => void;
}) {
  const [source, setSource] = useState(assets.find(({ id }) => id === selected)?.id ?? assets[0]?.id ?? "");
  const [language, setLanguage] = useState("eng");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [results, setResults] = useState<Record<string, Result[]>>({});
  async function scan() {
    const asset = assets.find(({ id }) => id === source);
    if (!asset || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const { start, end } = asset.initialRange ?? { start: 0, end: asset.duration };
      const frames = await scanVisibleText(asset, asset.kind === "image" ? 0 : start,
        asset.kind === "image" ? asset.duration : end - start, language.trim());
      setResults((items) => ({ ...items, [asset.id]: frames }));
      setNotice(`${frames.length} readable frames from ${asset.name}.`);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : String(cause));
    } finally { setBusy(false); }
  }
  const term = query.normalize("NFKC").trim().toLowerCase();
  const found = assets.flatMap((asset) => (results[asset.id] ?? [])
    .filter(({ text }) => text.normalize("NFKC").toLowerCase().includes(term))
    .map((hit) => ({ ...hit, asset })));
  return <div className="editor-form">
    <label className="field"><span>Source to index</span>
      <Select value={source} onChange={setSource} aria-label="Source to index">
        {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
      </Select>
    </label>
    <label className="field"><span>OCR languages</span>
      <input value={language} maxLength={32} placeholder="eng or eng+hin" onChange={(event) => setLanguage(event.currentTarget.value)} />
    </label>
    <button type="button" className="primary" onClick={() => void scan()} disabled={!source || busy || !language.trim()}>Index visible text</button>
    <label className="field"><span>Search indexed frames</span>
      <input type="search" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
    </label>
    {(busy || notice) && <p role="status">{busy ? "Sampling and reading source frames locally…" : notice}</p>}
    {found.slice(0, 200).map(({ at, text, asset }) => <button type="button" key={`${asset.id}/${at}`} className="job"
      onClick={() => open(asset, at)}>
      <strong>{text}</strong><small>{asset.name} · {timecode(at, fps)}</small>
    </button>)}
    {!!term && !found.length && <p className="quiet">No indexed frames contain this text.</p>}
  </div>;
}
