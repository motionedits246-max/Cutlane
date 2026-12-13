import { useState } from "react";
import type { Asset } from "./model";
import { transcriptTitle } from "./transcript-titles";

export function TranscriptTitlePanel({ assets, selected, apply }: {
  assets: Asset[];
  selected: string | null;
  apply: (names: ReadonlyMap<string, string>) => void;
}) {
  const proposals = assets.flatMap((asset) => {
    const name = transcriptTitle(asset);
    return name && name !== asset.name ? [{ asset, name }] : [];
  });
  const [chosen, setChosen] = useState<Set<string>>(() => {
    const ids = proposals.map(({ asset }) => asset.id);
    return new Set(selected && ids.includes(selected) ? [selected] : ids);
  });
  return <div className="editor-form">
    {!proposals.length && <p role="status">No new titles found. Index speech for your media to generate titles.</p>}
    {!!proposals.length && <div className="job-actions">
      <button type="button" onClick={() => setChosen(new Set(proposals.map(({ asset }) => asset.id)))}>Select all</button>
      <button type="button" onClick={() => setChosen(new Set())}>Clear selection</button>
    </div>}
    {proposals.map(({ asset, name }) => <label className="job" key={asset.id}>
      <span className="field-check">
        <input type="checkbox" checked={chosen.has(asset.id)} onChange={(event) => {
          const next = new Set(chosen);
          if (event.currentTarget.checked) next.add(asset.id);
          else next.delete(asset.id);
          setChosen(next);
        }} />
        <strong>{name}</strong>
      </span>
      <small>{asset.name}</small>
    </label>)}
    {!!proposals.length && <button type="button" className="primary" disabled={!chosen.size}
      onClick={() => apply(new Map(proposals.filter(({ asset }) => chosen.has(asset.id)).map(({ asset, name }) => [asset.id, name])))}>
      Apply selected titles
    </button>}
  </div>;
}
