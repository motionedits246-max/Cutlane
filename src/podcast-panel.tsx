import { useMemo, useState } from "react";
import { timecode, type Asset, type EditRange } from "./model";
import { Select } from "./select";
import { highlightId, highlightText, planHighlights } from "./transcript-highlights";

export function PodcastPanel({ assets, fps, create }: {
  assets: Asset[];
  fps: number;
  create: (asset: Asset, ranges: EditRange[], speaker: string, portrait: boolean) => void;
}) {
  const [selected, setSelected] = useState(assets[0]?.id ?? "");
  const [speaker, setSpeaker] = useState("");
  const [portrait, setPortrait] = useState(true);
  const [shorts, setShorts] = useState(false);
  const [disabled, setDisabled] = useState(new Set<string>());
  const asset = assets.find(({ id }) => id === selected);
  const cuts = useMemo(() => asset && shorts ? planHighlights(asset, fps, 30, "shorts") : [], [asset, fps, shorts]);
  const ranges = shorts ? cuts.filter((cut) => !disabled.has(highlightId(cut))).map((cut) =>
    ({ start: cut.startFrame / fps, end: cut.endFrame / fps })) :
    asset ? [asset.initialRange ?? { start: 0, end: asset.duration }] : [];
  return <div className="editor-form">
    <label className="field"><span>Indexed audio</span>
      <Select aria-label="Podcast audio" value={selected} onChange={(value) => {
        setSelected(value);
        setDisabled(new Set());
      }}>
        {assets.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </Select>
    </label>
    <label className="field"><span>Speaker name</span>
      <input value={speaker} maxLength={52} placeholder="Speaker" onChange={(event) => setSpeaker(event.currentTarget.value)} />
    </label>
    <label className="field-check"><input type="checkbox" checked={portrait}
      onChange={(event) => setPortrait(event.currentTarget.checked)} /> Portrait video</label>
    <label className="field-check"><input type="checkbox" checked={shorts}
      onChange={(event) => setShorts(event.currentTarget.checked)} /> Create highlight clips</label>
    {cuts.map((cut) => {
      const id = highlightId(cut);
      return <label className="job" key={id}>
        <span className="field-check"><input type="checkbox" checked={!disabled.has(id)} onChange={(event) => {
          const next = new Set(disabled);
          if (event.currentTarget.checked) next.delete(id);
          else next.add(id);
          setDisabled(next);
        }} /><strong>{highlightText(cut).slice(0, 160)}</strong></span>
        <small>{timecode(cut.startFrame / fps, fps)}</small>
      </label>;
    })}
    {shorts && !cuts.length && <p role="status">No continuous highlights were found in the transcript.</p>}
    <button type="button" className="primary" disabled={!asset || !ranges.length}
      onClick={() => asset && create(asset, ranges, speaker, portrait)}>Create podcast video{ranges.length > 1 ? " clips" : ""}</button>
  </div>;
}
