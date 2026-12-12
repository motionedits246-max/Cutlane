import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, AudioLines, GripVertical, Play, Scissors } from "lucide-react";
import { timecode, type EditRange } from "./model";
import type { Caption } from "./plugin-schema";
import { changeSentenceOrder, pauseCuts, sentenceBlocks, speechSentences } from "./speech-edit";

export type SpeechScan = "pauses" | "transcript";

export function SpeechPanel({ label, start, length, rate, fps, busy, result, scan, preview, applyCuts, reorder, cancel, initialTab = "pauses", onAddCaptions }:{
  label: string;
  start: number;
  length: number;
  rate: number;
  fps: number;
  busy: boolean;
  result: { pauses?: EditRange[]; captions?: Caption[]; running?: SpeechScan; error?: string };
  scan: (mode: SpeechScan, threshold: number, minimum: number) => void;
  cancel: () => void;
  preview: (range: EditRange) => void;
  applyCuts: (ranges: EditRange[], mode: SpeechScan) => void;
  reorder: (blocks: (EditRange & { id: string })[], order: string[]) => void;
  initialTab?: SpeechScan;
  onAddCaptions?: (captions: Caption[]) => void;
}) {
  const [tab, setTab] = useState<SpeechScan>(initialTab);
  const [threshold, setThreshold] = useState(-36);
  const [minimum, setMinimum] = useState(0.5);
  const [room, setRoom] = useState(0.18);
  const [unchecked, setUnchecked] = useState<Set<number>>(new Set());
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [moved, setMoved] = useState<string[]>();
  const [dragged, setDragged] = useState<string>();
  const sentences = useMemo(() => speechSentences(result.captions ?? [], rate), [result.captions, rate]);
  const words = useMemo(() => sentences.flatMap((sentence) => sentence.words), [sentences]);
  const blocks = useMemo(() => sentenceBlocks(sentences, length, fps), [sentences, length, fps]);
  const order = moved ?? sentences.map(({ id }) => id);
  const pauses = pauseCuts(result.pauses ?? [], rate, room);
  const selectedPauses = pauses.filter((_, index) => !unchecked.has(index));
  const selectedWords = words.filter(({ id }) => marked.has(id));
  const ordered = order.map((id) => sentences.find((sentence) => sentence.id === id)).filter((sentence) => !!sentence);
  const reorderPending = !!blocks && order.some((id, index) => id !== blocks[index].id);

  function startScan() {
    if (tab === "pauses") setUnchecked(new Set());
    else { setMarked(new Set()); setMoved(undefined); }
    scan(tab, threshold, minimum);
  }
  function move(id: string, into: string | undefined) {
    if (into && blocks) setMoved(changeSentenceOrder(order, id, into));
  }
  return <div className="speech-panel">
    <small className="muted">{label}</small>
    <div className="speech-tabs" role="group" aria-label="Speech tools">
      <button aria-pressed={tab === "pauses"} onClick={() => setTab("pauses")}>Pauses</button>
      <button aria-pressed={tab === "transcript"} onClick={() => setTab("transcript")}>Transcript</button>
    </div>

    {tab === "pauses" && <>
      <div className="speech-settings">
        <label>Threshold (dB)<input type="number" min={-70} max={-10} value={threshold} onChange={(event) => setThreshold(+event.currentTarget.value)} /></label>
        <label>Minimum pause (s)<input type="number" min={0.1} max={10} step={0.1} value={minimum} onChange={(event) => setMinimum(+event.currentTarget.value)} /></label>
        <label>Pause to keep (s)<input type="number" min={0} max={3} step={0.01} value={room} onChange={(event) => {
          setRoom(Math.max(0, +event.currentTarget.value)); setUnchecked(new Set());
        }} /></label>
      </div>
      <button disabled={busy || threshold < -70 || threshold > -10 || minimum < 0.1 || minimum > 10} onClick={startScan}><AudioLines size={15} /> Scan pauses</button>
      {result.pauses && <>
        <p role="status">{pauses.length ? `${selectedPauses.length} of ${pauses.length} pauses selected` : "No pauses meet these settings."}</p>
        <div className="speech-results">
          {pauses.map((pause, index) => <article className="speech-row" key={index}>
            <label><input type="checkbox" checked={!unchecked.has(index)} onChange={(event) => {
              const omit = !event.currentTarget.checked;
              setUnchecked((items) => { const next = new Set(items); if (omit) next.add(index); else next.delete(index); return next; });
            }} /> {timecode(start + pause.start, fps)} · {(pause.end - pause.start).toFixed(2)} s</label>
            <button title="Preview pause" aria-label={`Preview pause ${index + 1}`} onClick={() => preview(pause)}><Play size={14} /></button>
          </article>)}
        </div>
        <button className="primary" disabled={busy || !selectedPauses.length} onClick={() => applyCuts(selectedPauses, "pauses")}><Scissors size={15} /> Remove selected pauses</button>
      </>}
    </>}

    {tab === "transcript" && <>
      <button disabled={busy} onClick={startScan}><AudioLines size={15} /> Transcribe clip</button>
      {result.captions && <>
        {words.some(({ suggestion }) => suggestion) && <button disabled={busy} onClick={() => {
          setMarked(new Set(words.filter(({ suggestion }) => suggestion).map(({ id }) => id)));
        }}>Mark fillers, repeats and false starts</button>}
        {words.length > 0 && <p className="muted">Select words to cut. Preview a sentence with its play button.</p>}
        {blocks && <p className="muted">Drag sentences or use the arrows to change their order.</p>}
        <div className="speech-results">
          {ordered.map((sentence, index) => <article className="speech-sentence" key={sentence.id}
            onDragOver={(event) => { if (dragged && blocks) event.preventDefault(); }}
            onDrop={(event) => {
              if (!dragged || !blocks) return;
              event.preventDefault();
              move(dragged, sentence.id);
              setDragged(undefined);
            }}>
            <div className="speech-row">
              <button aria-label={`Preview sentence ${index + 1}`} onClick={() => preview(sentence)}><Play size={14} /></button>
              <small>{timecode(start + sentence.start, fps)}</small>
              {blocks && <div className="speech-order">
                <span draggable title="Drag to reorder sentence" className="speech-grip"
                  onDragStart={(event) => { event.dataTransfer.setData("text/plain", sentence.id); event.dataTransfer.effectAllowed = "move"; setDragged(sentence.id); }}
                  onDragEnd={() => setDragged(undefined)}><GripVertical size={15} /></span>
                <button aria-label={`Move sentence ${index + 1} earlier`} disabled={index === 0} onClick={() => move(sentence.id, order[index - 1])}><ArrowUp size={14} /></button>
                <button aria-label={`Move sentence ${index + 1} later`} disabled={index === order.length - 1} onClick={() => move(sentence.id, order[index + 1])}><ArrowDown size={14} /></button>
              </div>}
            </div>
            {sentence.words.length ? <div className="speech-words">
              {sentence.words.map((word) => <button key={word.id} aria-pressed={marked.has(word.id)} title={word.suggestion ?? "Mark word for removal"} onClick={() => {
                setMarked((items) => { const next = new Set(items); if (next.has(word.id)) next.delete(word.id); else next.add(word.id); return next; });
              }}>{word.text}</button>)}
            </div> : <p>{sentence.text}</p>}
          </article>)}
        </div>
        <button className="primary" disabled={busy || !selectedWords.length} onClick={() => applyCuts(selectedWords, "transcript")}><Scissors size={15} /> Cut {selectedWords.length} marked words</button>
        {onAddCaptions && <button type="button" disabled={busy || !result.captions.length} onClick={() => onAddCaptions(result.captions!)}>Add {result.captions.length} captions to timeline</button>}
        {blocks && reorderPending && <button disabled={busy} onClick={() => reorder(blocks, order)}>Apply sentence order</button>}
      </>}
    </>}
    {result.running && <div className="speech-row">
      <p role="status">{result.running === "pauses" ? "Scanning audio for pauses…" : "Transcribing with Windows speech recognition…"}</p>
      <button onClick={cancel}>Cancel</button>
    </div>}
    {result.error && <p className="error" role="alert">{result.error}</p>}
  </div>;
}
