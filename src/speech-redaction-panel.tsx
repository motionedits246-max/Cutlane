import { useMemo, useState } from "react";
import { timecode, type Asset, type Clip } from "./model";
import { defaultRedactionTerms, wordMatches, type WordMatch } from "./speech-redaction";

export function SpeechRedactionPanel({ asset, clip, fps, busy, notice, canBleep, apply }: {
  asset: Asset;
  clip: Clip;
  fps: number;
  busy: boolean;
  notice: string;
  canBleep: boolean;
  apply: (matches: WordMatch[], bleep: boolean) => void;
}) {
  const [query, setQuery] = useState(defaultRedactionTerms);
  const [excluded, setExcluded] = useState(new Set<string>());
  const matches = useMemo(() => wordMatches(clip, asset, query), [clip, asset, query]);
  const chosen = matches.filter(({ id }) => !excluded.has(id));
  return <div className="editor-form">
    <label className="field"><span>Words or phrases, separated by commas</span>
      <textarea value={query} maxLength={1000} onChange={(event) => {
        setQuery(event.currentTarget.value);
        setExcluded(new Set());
      }} />
    </label>
    {!matches.length && <p role="status">No matching words in the selected clip.</p>}
    {matches.map(({ id, start, text }) => <label className="job" key={id}>
      <span className="field-check">
        <input type="checkbox" checked={!excluded.has(id)} onChange={(event) => {
          const next = new Set(excluded);
          if (event.currentTarget.checked) next.delete(id);
          else next.add(id);
          setExcluded(next);
        }} />
        <strong>{text}</strong>
      </span>
      <small>{timecode(clip.start + start, fps)}</small>
    </label>)}
    <div className="job-actions">
      <button type="button" className="primary" disabled={busy || !chosen.length} onClick={() => apply(chosen, false)}>Mute selected words</button>
      {canBleep && <button type="button" disabled={busy || !chosen.length} onClick={() => apply(chosen, true)}>Bleep selected words</button>}
    </div>
    {(busy || notice) && <p role="status">{busy ? "Preparing audio edit…" : notice}</p>}
  </div>;
}
