import { useState } from "react";
import type { Asset, SourceSubclip } from "./model";
import { personMatches, personNames } from "./person-tags";
import { Select } from "./select";

export function PersonTagsPanel({ assets, selected, save, open }: {
  assets: Asset[];
  selected?: string | null;
  save: (asset: string, shot: string, people: string[]) => void;
  open: (asset: Asset, shot?: SourceSubclip) => void;
}) {
  const [assetId, setAssetId] = useState(assets.find(({ id }) => id === selected)?.id ?? assets[0]?.id ?? "");
  const [shotId, setShotId] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const asset = assets.find(({ id }) => id === assetId);
  const shot = asset?.sourceRanges?.find(({ id }) => id === shotId);
  const names = (shot ? shot.people : asset?.organization?.people) ?? [];
  const hits = personMatches(assets, query);

  return <div className="editor-form">
    <form className="editor-form" onSubmit={(event) => {
      event.preventDefault();
      if (!asset) return;
      try {
        const people = personNames(String(new FormData(event.currentTarget).get("people") ?? ""));
        save(asset.id, shot?.id ?? "", people);
        setNotice(people.length ? "People tags saved." : "People tags cleared.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : String(error));
      }
    }}>
      <label className="field"><span>Media</span>
        <Select aria-label="Media to tag" value={assetId} onChange={(id) => { setAssetId(id); setShotId(""); setNotice(""); }}>
          {assets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </label>
      {!!asset?.sourceRanges?.length && <label className="field"><span>Shot</span>
        <Select aria-label="Shot to tag" value={shotId} onChange={(id) => { setShotId(id); setNotice(""); }}>
          <option value="">Whole source</option>
          {asset.sourceRanges.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </label>}
      <label className="field"><span>People, one name per line</span>
        <textarea key={JSON.stringify([assetId, shotId, names])} name="people" rows={3} defaultValue={names.join("\n")} />
      </label>
      <button className="primary" disabled={!asset}>Save people tags</button>
      {notice && <p role="status">{notice}</p>}
    </form>
    <label className="field"><span>Find tagged people</span>
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>
    <div className="subtitle-cue-list">
      {hits.map(({ asset: item, shot: range, names: people }) => <button type="button" className="job"
        key={JSON.stringify([item.id, range?.id])} onClick={() => open(item, range)}>
        <strong>{item.name}{range ? ` · ${range.name}` : ""}</strong><small>{people.join(", ")}</small>
      </button>)}
      {!hits.length && <small className="minor-copy">No matching people tags.</small>}
    </div>
  </div>;
}
