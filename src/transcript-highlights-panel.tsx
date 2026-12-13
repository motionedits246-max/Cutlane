import { Play } from "lucide-react";
import { useMemo, useState } from "react";
import { timecode, type Asset } from "./model";
import { Select } from "./select";
import { PassagePreview } from "./transcript-assembly-panel";
import { highlightId, highlightText, planHighlights, type Highlight } from "./transcript-highlights";

type Mode = "shorts" | "recap";

function HighlightResults({ asset, fps, mode, seconds, create }: {
  asset: Asset;
  fps: number;
  mode: Mode;
  seconds: number;
  create: (asset: Asset, highlights: Highlight[]) => void;
}) {
  const highlights = useMemo(() => planHighlights(asset, fps, seconds, mode), [asset, fps, seconds, mode]);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(() => new Set());
  const [previewId, setPreviewId] = useState("");
  const [error, setError] = useState("");
  const chosen = highlights.filter((highlight) => !excluded.has(highlightId(highlight)));
  const preview = highlights.find((highlight) => highlightId(highlight) === previewId);
  const total = chosen.reduce((frames, { startFrame, endFrame }) => frames + endFrame - startFrame, 0) / fps;
  const shorts = mode === "shorts";

  if (!highlights.length) {
    return <p>No continuous transcript passages fit this duration. Try a longer duration for shorts or index a different source.</p>;
  }

  return <>
    <ol className="speech-results assembly-edits">
      {highlights.map((highlight, rank) => {
        const id = highlightId(highlight);
        const { startFrame, endFrame } = highlight;
        return <li className="speech-sentence" key={id}>
          <div className="speech-row">
            <label>
              <input type="checkbox" checked={!excluded.has(id)} onChange={(event) => {
                const include = event.currentTarget.checked;
                setExcluded((current) => {
                  const next = new Set(current);
                  if (include) next.delete(id);
                  else next.add(id);
                  return next;
                });
              }} />
              <span>{shorts ? `Rank ${rank + 1}` : `Shot ${rank + 1}`} · {timecode(startFrame / fps, fps)}–{timecode(endFrame / fps, fps)}</span>
            </label>
            <button type="button" aria-label={`Preview ${shorts ? "highlight" : "shot"} ${rank + 1}`}
              onClick={() => setPreviewId(id)}><Play size={14} /></button>
          </div>
          <p>{highlightText(highlight)}</p>
        </li>;
      })}
    </ol>
    {preview && <PassagePreview key={previewId} asset={asset} passage={{ start: preview.startFrame / fps, end: preview.endFrame / fps }}
      close={() => setPreviewId("")} />}
    {!shorts && <small role="status">{timecode(total, fps)} selected · {seconds}s target</small>}
    {error && <p className="error" role="alert">{error}</p>}
    <button type="button" className="primary" disabled={!chosen.length} onClick={() => {
      setError("");
      try { create(asset, chosen); }
      catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    }}>{shorts ? `Create ${chosen.length} vertical ${chosen.length === 1 ? "short" : "shorts"}` : "Create recap timeline"}</button>
  </>;
}

export function TranscriptHighlightsPanel({ assets, fps, mode, notice, indexing, index, cancel, create }: {
  assets: Asset[];
  fps: number;
  mode: Mode;
  notice?: string;
  indexing: boolean;
  index?: (assets: Asset[]) => void;
  cancel: () => void;
  create: (asset: Asset, highlights: Highlight[]) => void;
}) {
  const shorts = mode === "shorts";
  const [source, setSource] = useState(() => assets.find(({ transcript }) => transcript?.length)?.id ?? assets[0]?.id ?? "");
  const [seconds, setSeconds] = useState(shorts ? 30 : 60);
  const asset = assets.find(({ id }) => id === source);
  const ready = !!asset?.transcript?.length;
  return <div className="editor-form">
    <div className="speech-settings">
      <label>Source video<Select aria-label="Source video" value={source} onChange={setSource}>
        <option value="">Choose a video</option>
        {assets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Select></label>
      <label>{shorts ? "Maximum length per short" : "Target length"}
        <Select aria-label={shorts ? "Maximum length per short" : "Target length"} value={String(seconds)}
          onChange={(value) => setSeconds(+value)}>
          {(shorts ? [15, 30, 45, 60] : [30, 60, 90]).map((value) => <option key={value} value={value}>{value} seconds</option>)}
        </Select>
      </label>
    </div>
    {asset && !ready && <p>{asset.speechIndexed ? "The speech index found no spoken passages in this video." : "Index the source speech to find highlights."}</p>}
    {asset && index && !ready && <button type="button" disabled={indexing} onClick={() => index([asset])}>
      {asset.speechIndexed ? "Reindex source speech" : "Index source speech"}
    </button>}
    {indexing && <button type="button" onClick={cancel}>Cancel speech indexing</button>}
    {notice && <small role="status">{notice}</small>}
    {asset && ready && <HighlightResults key={`${asset.id}/${seconds}`} asset={asset} fps={fps} mode={mode} seconds={seconds} create={create} />}
  </div>;
}
