import { useMemo, useState } from "react";
import { timecode, type Asset, type Clip, type Project } from "./model";
import { emphasisPoints, suggestBRoll, type BRollSuggestion, type EmphasisPoint } from "./transcript-visual-edits";

export function AutoPunchPanel({ asset, clip, fps, apply }: {
  asset: Asset;
  clip: Clip;
  fps: number;
  apply: (points: EmphasisPoint[], strength: number) => void;
}) {
  const [keywords, setKeywords] = useState("");
  const [strength, setStrength] = useState(8);
  const points = useMemo(() => emphasisPoints(clip, asset, fps, keywords), [clip, asset, fps, keywords]);
  return <div className="editor-form">
    <label className="field"><span>Keywords</span>
      <input value={keywords} maxLength={240} placeholder="Detect numbers, laughter and emphatic lines" onChange={(event) => setKeywords(event.currentTarget.value)} />
    </label>
    <label className="field"><span>Zoom increase</span>
      <input type="range" min={5} max={20} value={strength} onChange={(event) => setStrength(event.currentTarget.valueAsNumber)} />
      <output>{strength}%</output>
    </label>
    {points.map(({ at, label }) => <div className="job" key={at}>
      <strong>{timecode(clip.start + at, fps)}</strong><small>{label}</small>
    </div>)}
    {!points.length && <p role="status">No matching emphasis in this clip. Try a word from the indexed transcript.</p>}
    <button type="button" className="primary" disabled={!points.length} onClick={() => apply(points, strength)}>
      Apply {points.length || ""} punch-ins
    </button>
  </div>;
}

export function BRollPanel({ project, clip, speech, sources, apply }: {
  project: Project;
  clip: Clip;
  speech: Asset;
  sources: Asset[];
  apply: (suggestions: BRollSuggestion[]) => void;
}) {
  const suggestions = useMemo(() => suggestBRoll(project, clip, speech, sources), [project, clip, speech, sources]);
  const [excluded, setExcluded] = useState(new Set<string>());
  const chosen = suggestions.filter(({ id }) => !excluded.has(id));
  return <div className="editor-form">
    {suggestions.map(({ id, asset, at, match }) => <label className="job" key={id}>
      <span className="field-check">
        <input type="checkbox" checked={!excluded.has(id)} onChange={(event) => {
          const next = new Set(excluded);
          if (event.currentTarget.checked) next.delete(id);
          else next.add(id);
          setExcluded(next);
        }} />
        <strong>{asset.name}</strong>
      </span>
      <small>{timecode(at, project.fps)} · {match}</small>
    </label>)}
    {!suggestions.length && <p role="status">No library matches. Name picture assets with words from the clip transcript to get suggestions.</p>}
    <button type="button" className="primary" disabled={!chosen.length} onClick={() => apply(chosen)}>
      Add selected B-roll
    </button>
  </div>;
}
