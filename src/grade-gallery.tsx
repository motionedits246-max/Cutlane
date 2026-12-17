import { Select } from "./select";
import { useState } from "react";
import {
  captureGradeStill, importReferenceStill, matchColorLevels, readGradeGallery, writeGradeGallery,
  type GradeReference, type ReferenceStill,
} from "./color-reference";
import type { Grade } from "./grade";
import type { Asset, Clip } from "./model";

let clipboard: Omit<GradeReference, "id"> | undefined;

export function GradeGallery({ clip, asset, time, fps, locked, apply }: {
  clip?: Clip; asset?: Asset; time: number; fps: number; locked: boolean;
  apply: (grades: Grade[]) => void;
}) {
  const [entries, setEntries] = useState(readGradeGallery);
  const [selected, setSelected] = useState(entries[0]?.id);
  const [name, setName] = useState("");
  const [layout, setLayout] = useState<"side" | "wipe">("side");
  const [wipe, setWipe] = useState(50);
  const [current, setCurrent] = useState<ReferenceStill>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [hasCopy, setHasCopy] = useState(!!clipboard);
  const reference = entries.find((entry) => entry.id === selected);
  const canCapture = !!clip && !!asset && asset.kind !== "audio";

  function persist(next: GradeReference[]) {
    writeGradeGallery(next);
    setEntries(next);
  }

  function insert(value: Omit<GradeReference, "id">) {
    const entry = { ...value, id: crypto.randomUUID() };
    persist([entry, ...entries]);
    setSelected(entry.id);
    setName("");
  }

  async function run(action: () => void | Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  async function capture() {
    if (!clip || !asset || !canCapture) throw new Error("Select an image or video clip to capture a still.");
    const still = await captureGradeStill(clip, asset, fps, time);
    setCurrent(still);
    return still;
  }

  function pasteGrades(grades: Grade[]) {
    apply(grades.map((grade) => ({ ...grade, id: crypto.randomUUID() })));
    setCurrent(undefined);
    setNotice("Grade stack applied.");
  }

  return <div className="editor-form grade-gallery">
    <label className="field">Reference name
      <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder={clip?.label ?? "Reference"} />
    </label>
    <div className="job-actions">
      <button disabled={busy || !clip?.grades?.length} onClick={() => void run(() =>
        insert({ name: name.trim() || clip!.label, grades: clip!.grades! }))}>Save grade stack</button>
      <button disabled={busy || !canCapture} onClick={() => void run(async () =>
        insert({ name: name.trim() || clip!.label, grades: clip!.grades ?? [], still: await capture() }))}>Save graded still</button>
      <button disabled={busy || !hasCopy} onClick={() => void run(() => {
        if (clipboard) insert({ ...clipboard, name: name.trim() || clipboard.name });
      })}>Paste gallery entry</button>
      <button disabled={busy || locked || !clip || !clipboard?.grades.length} onClick={() => clipboard && pasteGrades(clipboard.grades)}>Paste copied grade</button>
    </div>
    <label className="field">Import reference still
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void run(async () => insert({ name: name.trim() || file.name, grades: [], still: await importReferenceStill(file) }));
      }} />
    </label>
    {entries.length > 0 && <label className="field">Saved grade or still
      <Select aria-label="Grade look" value={selected ?? ""} onChange={(value) => setSelected(value)} disabled={busy}>
        <option value="" disabled>Choose reference</option>
        {entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </Select>
    </label>}
    {reference && <div className="job-actions">
      <button disabled={busy} onClick={() => {
        clipboard = { name: reference.name, still: reference.still, grades: reference.grades };
        setHasCopy(true);
        setNotice("Gallery entry copied.");
      }}>Copy entry</button>
      <button disabled={busy || locked || !clip || !reference.grades.length} onClick={() => pasteGrades(reference.grades)}>Apply saved grade</button>
      <button disabled={busy} onClick={() => void run(() => {
        const next = entries.filter((entry) => entry.id !== reference.id);
        persist(next);
        setSelected(next[0]?.id);
      })}>Remove entry</button>
    </div>}
    {reference?.still && <>
      <div className="job-actions">
        <button disabled={busy || !canCapture} onClick={() => void run(async () => { await capture(); })}>Capture current shot</button>
        <button disabled={busy || locked || !canCapture} onClick={() => void run(async () => {
          const shot = await capture();
          apply([...(clip?.grades ?? []), matchColorLevels(shot.levels, reference.still!.levels)]);
          setCurrent(undefined);
          setNotice("Shot match added as an editable grade.");
        })}>Match shot to reference</button>
        <a className="subtle" href={reference.still.image} download="Cutlane-reference.jpg">Download reference still</a>
      </div>
      {current && <div className="job-actions" role="group" aria-label="Reference comparison mode">
        <button aria-pressed={layout === "side"} onClick={() => setLayout("side")}>Side by side</button>
        <button aria-pressed={layout === "wipe"} onClick={() => setLayout("wipe")}>Wipe</button>
      </div>}
      <div className={current && layout === "wipe" ? "grade-still-wipe" : "grade-still-pair"}>
        {current && <img src={current.image} alt="Current graded shot" />}
        <img src={reference.still.image} alt="Saved reference still"
          style={current && layout === "wipe" ? { clipPath: `inset(0 ${100 - wipe}% 0 0)` } : undefined} />
      </div>
      {current && layout === "wipe" && <label className="field">Wipe position
        <input type="range" aria-label="Wipe position" min={0} max={100} value={wipe}
          onChange={(event) => setWipe(event.currentTarget.valueAsNumber)} />
      </label>}
    </>}
    {(busy || notice) && <p role="status">{busy ? "Preparing reference…" : notice}</p>}
  </div>;
}
