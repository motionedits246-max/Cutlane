import { Brackets, Plus, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";
import { mediaUrl } from "./desktop";
import { clamp, roundTime, timecode, type Asset, type EditRange, type Track } from "./model";

export type SourceEdit = (mode: "insert" | "overwrite") => boolean;

export function SourceViewer({ asset, fps, jump, playing, pauseProgram, close, add, drag, reveal, ignoreClick, tracks, edit, editRef }: {
  asset: Asset; fps: number; jump?: { time: number }; playing: boolean; pauseProgram: () => void; close: () => void;
  reveal?: (time: number) => void; ignoreClick: () => boolean;
  add: (range?: EditRange) => void; drag: (event: PointerEvent<HTMLButtonElement>, range?: EditRange) => void;
  tracks: Track[]; editRef: Ref<SourceEdit>; edit: (track: Track, mode: "insert" | "overwrite", range?: EditRange) => void;
}) {
  const media = useRef<HTMLMediaElement | null>(null);
  const [current, setCurrent] = useState(0);
  const [markIn, setIn] = useState<number>();
  const [markOut, setOut] = useState<number>();
  const [unavailable, setUnavailable] = useState(false);
  const [targetId, setTargetId] = useState("");
  const target = tracks.find(({ id }) => id === targetId) ?? tracks[0];
  const url = mediaUrl(asset.path);
  const frameRate = asset.fps ? clamp(Math.round(asset.fps), 1, 120) : fps;
  const minimum = Math.min(asset.duration, 1 / fps);
  const start = markIn ?? 0, end = markOut ?? asset.duration;
  const marked = markIn !== undefined || markOut !== undefined;
  const range = marked ? { start, end } : undefined;

  const apply: SourceEdit = (mode) => {
    if (!target || unavailable || !url) return false;
    edit(target, mode, range);
    return true;
  };
  useImperativeHandle(editRef, () => apply);

  function seek(time: number) {
    const value = clamp(time, 0, asset.duration);
    setCurrent(value);
    if (media.current?.readyState) media.current.currentTime = value;
  }
  useEffect(() => { if (jump) seek(jump.time); }, [jump]);
  useEffect(() => { if (playing) media.current?.pause(); }, [playing]);

  const handlers = {
    onLoadedMetadata: () => { if (jump) seek(jump.time); },
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => setCurrent(event.currentTarget.currentTime),
    onPlay: pauseProgram,
    onError: () => setUnavailable(true),
  };
  return <section className="source-viewer" aria-label="Source viewer">
    <header><strong title={asset.name}>{asset.name}</strong>
      <button className="icon-button" aria-label="Close source viewer" onClick={close}><X size={14} /></button></header>
    <div className="source-screen">
      {unavailable || !url ? <span>Source unavailable</span> : asset.kind === "image" ? <img src={url} alt="" onError={handlers.onError} />
        : asset.kind === "audio" ? <audio src={url} preload="metadata" controls ref={(node) => { media.current = node; }} {...handlers} />
          : <video src={url} preload="metadata" controls playsInline ref={(node) => { media.current = node; }} {...handlers} />}
    </div>
    <div className="source-tools">
      {asset.kind !== "image" && <>
        <input aria-label="Source playhead" type="range" min={0} max={asset.duration || 1} step={1 / frameRate}
          value={Math.min(current, asset.duration)} disabled={unavailable} onChange={(event) => seek(+event.currentTarget.value)} />
        <div className="source-marks">
          <button aria-label="Mark source in" disabled={unavailable} onClick={() => setIn(clamp(roundTime(current, frameRate), 0, Math.max(0, end - minimum)))}>In</button>
          <button aria-label="Mark source out" disabled={unavailable} onClick={() => setOut(clamp(roundTime(current, frameRate), start + minimum, asset.duration))}>Out</button>
          <button aria-label="Clear source marks" title="Clear source marks" disabled={!marked} onClick={() => { setIn(undefined); setOut(undefined); }}><Brackets size={13} /></button>
          <span>{timecode(current, frameRate)}</span>
        </div>
        {marked && <small>{timecode(start, frameRate)} – {timecode(end, frameRate)}</small>}
      </>}
      <button className="subtle" disabled={unavailable || !url} title="Click to add or drag onto the timeline"
        onPointerDown={(event) => drag(event, range)} onClick={() => { if (!ignoreClick()) add(range); }}>
        <Plus size={14} /> {marked ? "Add source range" : "Add full source"}
      </button>
      {target && <details className="source-edit">
        <summary>Edit at playhead</summary>
        <select aria-label="Source edit target" value={target.id} onChange={(event) => setTargetId(event.currentTarget.value)}>
          {tracks.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button disabled={unavailable || !url} onClick={() => apply("insert")}>Insert</button>
        <button disabled={unavailable || !url} onClick={() => apply("overwrite")}>Overwrite</button>
      </details>}
      {reveal && <button className="subtle" onClick={() => reveal(current)}>Reveal on timeline</button>}
    </div>
  </section>;
}
