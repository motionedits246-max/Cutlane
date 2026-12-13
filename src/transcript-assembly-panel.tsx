import { ArrowDown, ArrowUp, GripVertical, Play, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { mediaUrl } from "./desktop";
import { timecode, uid, type Asset, type EditRange } from "./model";
import { Select } from "./select";
import { changeSentenceOrder } from "./speech-edit";
import { findTranscriptRetakes, hasCompleteWordTiming, matchScriptLines, transcriptPassages, transcriptPieces, type Passage, type TranscriptEdit } from "./transcript-assembly";

type TranscriptTab = "passages" | "retakes" | "script";

export function PassagePreview({ asset, passage, close }: { asset: Asset; passage: EditRange; close: () => void }) {
  const url = mediaUrl(asset.proxy ?? asset.path);
  if (!url) return null;
  const props = {
    src: url,
    controls: true,
    preload: "auto",
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => { event.currentTarget.currentTime = passage.start; },
    onPlay: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      if (event.currentTarget.currentTime < passage.start || event.currentTarget.currentTime >= passage.end) {
        event.currentTarget.currentTime = passage.start;
      }
    },
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      if (event.currentTarget.currentTime >= passage.end) event.currentTarget.pause();
    },
  };
  return <article className="speech-sentence assembly-preview">
    <div className="speech-row">
      <strong>{asset.name}</strong>
      <button type="button" aria-label="Close passage preview" onClick={close}><X size={15} /></button>
    </div>
    {asset.kind === "audio" ? <audio {...props} /> : <video {...props} playsInline />}
  </article>;
}

export function TranscriptAssemblyPanel({ assets, fps, scanning, notice, index, cancel, create }: {
  assets: Asset[];
  fps: number;
  scanning: boolean;
  notice?: string;
  index?: (files: Asset[]) => void;
  cancel: () => void;
  create: (edits: TranscriptEdit[], name: string) => void;
}) {
  const [tab, setTab] = useState<TranscriptTab>("passages");
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(60);
  const [preview, setPreview] = useState<Passage>();
  const [script, setScript] = useState("");
  const [matches, setMatches] = useState<ReturnType<typeof matchScriptLines>>();
  const [edits, setEdits] = useState<TranscriptEdit[]>([]);
  const [dragged, setDragged] = useState<string>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const passages = useMemo(() => transcriptPassages(assets), [assets]);
  const byId = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const retakes = useMemo(() => tab === "retakes" ? findTranscriptRetakes(passages) : [], [tab, passages]);
  const needle = query.trim().toLocaleLowerCase();
  const visible = passages.filter((passage) => (!source || passage.assetId === source) &&
    (!needle || passage.text.toLocaleLowerCase().includes(needle)));
  const pending = assets.filter((asset) => (tab !== "passages" || !source || asset.id === source) && !asset.speechIndexed);
  const matched = (matches ?? []).flatMap(({ match }) => match ? [match] : []);
  const previewAsset = preview && byId.get(preview.assetId);
  const editSeconds = edits.reduce((total, edit) => {
    const asset = byId.get(edit.passage.assetId);
    return asset ? transcriptPieces(edit, asset, fps).reduce((sum, part) => sum + part.end - part.start, total) : total;
  }, 0);

  function add(...passages: Passage[]) {
    const items = passages.map((passage) => ({ id: uid(), passage, removed: [] }));
    setEdits((current) => [...current, ...items]);
  }

  function move(id: string, destination: string) {
    setEdits((current) => {
      const entries = new Map(current.map((edit) => [edit.id, edit]));
      return changeSentenceOrder([...entries.keys()], id, destination).map((id) => entries.get(id)!);
    });
  }

  function changeTab(next: TranscriptTab) {
    setTab(next);
    setLimit(60);
  }

  function renderPassage(passage: Passage, recommended = false) {
    const asset = byId.get(passage.assetId);
    return <article className="speech-sentence" key={passage.id}>
      <div className="speech-row">
        <small>{asset?.name} · {timecode(passage.start, fps)}{recommended && <> · Suggested take</>}</small>
        <div className="speech-order">
          <button type="button" aria-label="Preview passage" onClick={() => setPreview(passage)}><Play size={14} /></button>
          <button type="button" aria-label="Add passage to rough cut" onClick={() => add(passage)}><Plus size={15} /></button>
        </div>
      </div>
      <p>{passage.text}</p>
    </article>;
  }

  return <div className="editor-form transcript-assembly">
    <div className="speech-tabs" role="group" aria-label="Transcript assembly mode">
      <button type="button" aria-pressed={tab === "passages"} onClick={() => changeTab("passages")}>Passages</button>
      <button type="button" aria-pressed={tab === "retakes"} onClick={() => changeTab("retakes")}>Retakes</button>
      <button type="button" aria-pressed={tab === "script"} onClick={() => changeTab("script")}>Script match</button>
    </div>
    <div className="assembly-columns">
      <section className="editor-form" aria-label="Transcript sources">
        {tab === "passages" && <div className="subtitle-toolbar">
          <input type="search" aria-label="Filter transcript passages" placeholder="Filter transcript passages" value={query}
            onChange={(event) => { setQuery(event.currentTarget.value); setLimit(60); }} />
          <Select aria-label="Transcript source" value={source} onChange={(id) => { setSource(id); setLimit(60); }}>
            <option value="">All sources</option>
            {assets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </Select>
        </div>}
        {index && <div className="speech-order">
          <button type="button" disabled={scanning || !pending.length} onClick={() => index(pending)}>
            Index {pending.length} {pending.length === 1 ? "source" : "sources"}
          </button>
          {scanning && <button type="button" onClick={cancel}>Cancel indexing</button>}
        </div>}
        {notice && <small role="status">{notice}</small>}
        {!passages.length && <p>Index speech in your media to build a transcript rough cut.</p>}
        {tab === "passages" && <>
          <div className="speech-results">{visible.slice(0, limit).map((passage) => renderPassage(passage))}</div>
          {visible.length > limit && <button type="button" onClick={() => setLimit(limit + 60)}>Show more passages</button>}
        </>}
        {tab === "retakes" && !!passages.length && <>
          <p className="quiet">Suggestions favor takes with fewer fillers or repeated words. Preview a take before adding it.</p>
          {!retakes.length && <p>No repeated lines found in the indexed speech.</p>}
          <div className="speech-results">{retakes.slice(0, limit).map(({ id, takes }) => <details key={id} className="speech-sentence">
            <summary>{takes[0].text} · {takes.length} takes</summary>
            <div className="speech-results">{takes.map((take, index) => renderPassage(take, index === 0))}</div>
          </details>)}</div>
          {retakes.length > limit && <button type="button" onClick={() => setLimit(limit + 60)}>Show more retakes</button>}
        </>}
        {tab === "script" && <>
          <label className="field">Script lines<textarea value={script} rows={5} maxLength={12000} placeholder="Enter one line per shot"
            onChange={(event) => { setScript(event.currentTarget.value); setMatches(undefined); }} /></label>
          <button type="button" disabled={!passages.length || !script.trim()} onClick={() => {
            setMatches(matchScriptLines(script, passages));
            setLimit(60);
          }}>Match script to transcripts</button>
          {matches && <>
            <div className="speech-row">
              <small role="status">{matched.length} of {matches.length} lines matched</small>
              <button type="button" disabled={!matched.length} onClick={() => add(...matched)}>Add matches in script order</button>
            </div>
            <div className="speech-results">{matches.slice(0, limit).map(({ line, match, score }, index) =>
              <section className="speech-sentence" key={index}>
                <strong>{index + 1}. {line}</strong>
                {match ? <><small>{Math.round(score * 100)}% wording match</small>{renderPassage(match)}</> : <small>No match</small>}
              </section>)}</div>
            {matches.length > limit && <button type="button" onClick={() => setLimit(limit + 60)}>Show more script lines</button>}
          </>}
        </>}
        {preview && previewAsset && <PassagePreview key={preview.id} asset={previewAsset} passage={preview} close={() => setPreview(undefined)} />}
      </section>
      <section className="editor-form" aria-label="Rough cut passages">
        <div className="speech-row"><strong>Rough cut</strong><small>{timecode(editSeconds, fps)}</small></div>
        {!edits.length && <p>Add passages from your source media.</p>}
        <ol className="speech-results assembly-edits">
          {edits.map(({ id, passage, removed }, index) => <li className="speech-sentence" key={id}
            onDragOver={(event) => { if (dragged) event.preventDefault(); }}
            onDrop={(event) => {
              if (!dragged) return;
              event.preventDefault(); move(dragged, id); setDragged(undefined);
            }}>
            <div className="speech-row">
              <small>{index + 1}. {byId.get(passage.assetId)?.name}</small>
              <div className="speech-order">
                <span className="speech-grip" draggable onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", id); event.dataTransfer.effectAllowed = "move"; setDragged(id);
                }} onDragEnd={() => setDragged(undefined)} title="Drag to reorder passage"><GripVertical size={15} /></span>
                <button type="button" aria-label="Move passage earlier" disabled={index === 0}
                  onClick={() => move(id, edits[index - 1].id)}><ArrowUp size={14} /></button>
                <button type="button" aria-label="Move passage later" disabled={index === edits.length - 1}
                  onClick={() => move(id, edits[index + 1].id)}><ArrowDown size={14} /></button>
                <button type="button" aria-label="Remove passage" onClick={() => setEdits((items) => items.filter((item) => item.id !== id))}><X size={14} /></button>
              </div>
            </div>
            {(!passage.words.length || !hasCompleteWordTiming(passage)) && <p>{passage.text}</p>}
            {!!passage.words.length && <div className="speech-words">
              {passage.words.map(({ text }, word) => <button type="button" key={word} aria-pressed={removed.includes(word)} title="Toggle word cut"
                onClick={() => setEdits((items) => items.map((item) => item.id !== id ? item : {
                  ...item, removed: item.removed.includes(word) ? item.removed.filter((index) => index !== word) : [...item.removed, word],
                }))}>{text}</button>)}
            </div>}
          </li>)}
        </ol>
        {!!edits.length && <small className="quiet">Click a timed word to cut it. Drag an entry or use the arrows to reorder it.</small>}
        <label className="field">Timeline name<input value={name} maxLength={80} placeholder="Transcript rough cut" onChange={(event) => setName(event.currentTarget.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="button" className="primary" disabled={editSeconds <= 0} onClick={() => {
          setError("");
          try { create(edits, name); } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
        }}>Create rough-cut timeline</button>
      </section>
    </div>
  </div>;
}
