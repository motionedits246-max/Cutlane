import { useMemo, useState } from "react";
import { timecode, type Clip, type Project } from "./model";
import { captionClips, editCaptionText, nudgeCaptions } from "./subtitles";
import { TitleAppearance } from "./title-appearance";
import { Select } from "./select";

const looks = {
  plain: { textBox: false, textOutline: false, color: "#FFFFFF" },
  outline: { textBox: false, textOutline: true, color: "#FFFFFF" },
  boxed: { textBox: true, textOutline: false, color: "#FFFFFF" },
  amber: { textBox: false, textOutline: true, color: "#FFD882" },
} satisfies Record<string, Partial<Clip>>;

export function SubtitleEditor({ project, jump, commit }: {
  project: Project;
  jump: (clip: Clip) => void;
  commit: (update: (project: Project) => Project) => void;
}) {
  const [track, setTrack] = useState("");
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [active, setActive] = useState("");
  const [step, setStep] = useState("1");
  const [notice, setNotice] = useState("");
  const captions = useMemo(() => captionClips(project), [project]);
  const tracks = project.tracks.filter(({ id }) => captions.some((item) => item.trackId === id));
  const locked = new Set(project.tracks.filter(({ locked }) => locked).map(({ id }) => id));
  const scope = captions.filter((item) => !track || item.trackId === track);
  const search = query.toLocaleLowerCase();
  const matchesText = (item: Clip) => item.text?.toLocaleLowerCase().includes(search);
  const rows = scope.filter((item) => matchesText(item) || item.captionSpeaker?.toLocaleLowerCase().includes(search));
  const textMatches = scope.filter(matchesText);
  const current = captions.find(({ id }) => id === active);
  const ids = new Set(rows.filter((clip) => selection.has(clip.id) && !locked.has(clip.trackId)).map(({ id }) => id));
  const target = ids.size ? ids : new Set(current && !locked.has(current.trackId) ? [current.id] : []);

  function update(ids: ReadonlySet<string>, fn: (clip: Clip) => Clip) {
    setNotice("");
    commit((p) => {
      const protectedTracks = new Set(p.tracks.filter(({ locked }) => locked).map(({ id }) => id));
      const clips = p.clips.map((item) => ids.has(item.id) && !protectedTracks.has(item.trackId) ? fn(item) : item);
      return clips.some((item, i) => item !== p.clips[i]) ? { ...p, clips } : p;
    });
  }

  function move(direction: number) {
    try {
      const next = nudgeCaptions(project, target, Number(step) * direction);
      setNotice("");
      commit(() => next);
    } catch (error) { setNotice(String(error)); }
  }

  return <div className="editor-form">
    <div className="subtitle-toolbar">
      <Select aria-label="Subtitle track" value={track} onChange={(value) => { setTrack(value); setSelection(new Set()); setActive(""); }}>
        <option value="">All subtitle tracks</option>{tracks.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
      </Select>
      <input aria-label="Find subtitle text" value={query} placeholder="Find text or speaker" onChange={(event) => setQuery(event.target.value)} />
      <input aria-label="Replacement subtitle text" value={replacement} placeholder="Replace with" onChange={(event) => setReplacement(event.target.value)} />
      <button type="button" disabled={!query || !textMatches.length} onClick={() => {
        const text = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
        update(new Set(textMatches.map(({ id }) => id)), (clip) =>
          editCaptionText(clip, (clip.text ?? "").replace(text, () => replacement).slice(0, 1000)));
      }}>Replace all matches</button>
    </div>
    <div className="subtitle-cue-list">
      {rows.map((item) => <div key={item.id} className="subtitle-cue">
        <input type="checkbox" aria-label={`Select cue ${item.label}`} checked={selection.has(item.id)} disabled={locked.has(item.trackId)}
          onChange={(event) => {
            const next = new Set(selection);
            if (event.target.checked) next.add(item.id); else next.delete(item.id);
            setSelection(next);
          }} />
        <button type="button" aria-pressed={item.id === active} onClick={() => { setActive(item.id); jump(item); }}>
          <time>{timecode(item.start, project.fps)}</time><span>{item.captionSpeaker && <strong>{item.captionSpeaker} · </strong>}{item.text}</span>
        </button>
      </div>)}
    </div>
    {!rows.length && <p className="minor-copy">No matching captions.</p>}
    {current && <fieldset disabled={locked.has(current.trackId)} className="editor-form subtitle-cue-edit">
      <label className="field"><span>Cue text</span><textarea key={`${current.id}/${current.text}`} maxLength={1000} defaultValue={current.text}
        onBlur={(event) => { const text = event.currentTarget.value; update(new Set([current.id]), (item) => editCaptionText(item, text)); }} /></label>
      <label className="field"><span>Speaker</span><input key={`${current.id}/${current.captionSpeaker ?? ""}`}
        maxLength={52} defaultValue={current.captionSpeaker} onBlur={(event) => {
          const captionSpeaker = event.currentTarget.value.trim() || undefined;
          update(new Set([current.id]), (item) => item.captionSpeaker === captionSpeaker
            ? item : { ...item, captionSpeaker });
        }} /></label>
      <TitleAppearance clip={current} projectFonts={project.fonts ?? []} change={(delta) => update(new Set([current.id]), (item) => ({ ...item, ...delta }))} />
    </fieldset>}
    <div className="subtitle-toolbar">
      <Select aria-label="Caption style" value="" disabled={!target.size} onChange={(key) => {
        const look = looks[key as keyof typeof looks];
        if (look) update(target, (clip) => ({ ...clip, ...look }));
      }}>
        <option value="">Apply style</option><option value="plain">Plain</option><option value="outline">Outline</option>
        <option value="boxed">Boxed</option><option value="amber">Amber</option>
      </Select>
      <Select aria-label="Caption position" value="" disabled={!target.size} onChange={(value) => {
        if (!value) return;
        const y = Number(value);
        update(target, (clip) => ({ ...clip, y, keys: clip.keys.map((key) => key.y === undefined ? key : { ...key, y: key.y + y - clip.y }) }));
      }}>
        <option value="">Set position</option><option value="-35">Top</option><option value="0">Middle</option><option value="35">Bottom</option>
      </Select>
      <input type="number" min={1} max={240} aria-label="Nudge frames" value={step} onChange={(event) => setStep(event.currentTarget.value)} />
      <button type="button" disabled={!target.size || !(+step > 0)} onClick={() => move(-1)}>Nudge earlier</button>
      <button type="button" disabled={!target.size || !(+step > 0)} onClick={() => move(1)}>Nudge later</button>
    </div>
    {notice && <p className="error" role="alert">{notice}</p>}
  </div>;
}
