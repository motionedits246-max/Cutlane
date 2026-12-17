import { Select } from "./select";
import { CodeXml, Copy, Eye, Download, FileUp, Pencil, Plus, Trash2, WandSparkles, X } from "lucide-react";
import { useRef, useState } from "react";
import { XML_EFFECT_AI_PROMPT, XML_EFFECT_EXAMPLE, XML_EFFECT_EXAMPLES, XML_EFFECT_KINDS, XML_EFFECT_MAX_BYTES, parseXmlEffectPreset, type XmlEffectKind, type XmlEffectPreset } from "./xml-effect-preset";
import { desktop, saveXmlEffectPreset } from "./desktop";
import { XmlEffectPreview } from "./xml-effect-preview";
import "./xml-effect-panel.css";

const vaultKey = "cutlane.xml-effect-presets.v1";
const maxPresets = 50;
type SavedXml = { id: string; xml: string; name: string; preset: XmlEffectPreset };
const kindLabel: Record<XmlEffectKind, string> = {
  clip: "Clip effect", text: "Text animation", audio: "Audio effect", transition: "Two-clip transition", sound: "Generate sound",
};
type Draft = { id?: string; xml: string };
const failure = (error: unknown) => error instanceof Error ? error.message : String(error);

function readPresets(): SavedXml[] {
  try {
    const stored = localStorage.getItem(vaultKey);
    if (!stored || stored.length > maxPresets * (XML_EFFECT_MAX_BYTES * 2 + 256)) return [];
    const data: unknown = JSON.parse(stored);
    if (!Array.isArray(data)) return [];
    const ids = new Set<string>();
    return data.slice(0, maxPresets).flatMap((item) => {
      try {
        if (!item || typeof item.id !== "string" || !/^[a-z0-9-]{1,80}$/i.test(item.id)
            || typeof item.xml !== "string" || ids.has(item.id)) return [];
        const preset = parseXmlEffectPreset(item.xml);
        ids.add(item.id);
        return [{ id: item.id, xml: item.xml, name: preset.name, preset }];
      } catch { return []; }
    });
  } catch { return []; }
}

export function XmlEffectPanel({ blockedReason, apply, openTextThemes }: {
  blockedReason: (preset: XmlEffectPreset) => string | undefined;
  apply: (preset: XmlEffectPreset) => Promise<void>;
  openTextThemes: () => void;
}) {
  const [view, setView] = useState<"presets" | "preview">("presets");
  const [previewId, setPreviewId] = useState<string>();
  const [saved, setSaved] = useState(readPresets);
  const [draft, setDraft] = useState<Draft>();
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const [promptOpen, setPromptOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [example, setExample] = useState<XmlEffectKind>("clip");
  const fileInput = useRef<HTMLInputElement>(null);
  const promptInput = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const setError = (error: unknown) => setStatus({ text: failure(error), error: true });
  const report = (text: string) => setStatus({ text });
  function persist(items: SavedXml[]) {
    localStorage.setItem(vaultKey, JSON.stringify(items.map(({ id, xml }) => ({ id, xml }))));
    setSaved(items);
  }
  function save(xml: string, id?: string) {
    try {
      const preset = parseXmlEffectPreset(xml);
      const { name } = preset;
      const existing = saved.find((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase() && item.id !== id);
      if (existing?.xml === xml && !id) {
        report(`“${name}” is already in Presets.`);
        return;
      }
      if (existing) throw new Error("A preset with this name already exists. Change its name in the XML.");
      if (!id && saved.length >= maxPresets) throw new Error("Remove a saved preset before adding another (50 maximum).");
      const record = { id: id ?? crypto.randomUUID(), name, xml, preset };
      persist([record, ...saved.filter((item) => item.id !== record.id)]);
      setDraft(undefined);
      report(`Saved “${name}”.`);
    } catch (error) { setError(error); }
  }
  async function importXml(file?: File) {
    if (!file || working) return;
    setWorking(true);
    try {
      if (file.size > XML_EFFECT_MAX_BYTES) throw new Error("This XML preset is too large.");
      const xml = await new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (draft) {
        parseXmlEffectPreset(xml);
        setDraft({ xml });
        report("Loaded the file. Select Save preset to add it.");
      } else save(xml);
    } catch (error) { setError(error); }
    finally { setWorking(false); }
  }
  async function download(item: SavedXml) {
    if (working) return;
    setWorking(true);
    try {
      const name = (item.name.replace(/[^\p{L}\p{N} _-]/gu, "_").trim() || "Cutlane effect").slice(0, 64);
      if (desktop) {
        if (!(await saveXmlEffectPreset(name, item.xml))) return;
      } else {
        const url = URL.createObjectURL(new Blob([item.xml], { type: "application/xml;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `${name}.cutlane-effect.xml`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
      report(`Exported “${item.name}” as XML.`);
    } catch (error) { setError(error); }
    finally { setWorking(false); }
  }
  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(XML_EFFECT_AI_PROMPT);
      report("AI prompt copied.");
    } catch {
      setPromptOpen(true);
      report("Select and copy the prompt below.");
      requestAnimationFrame(() => promptInput.current?.select());
    }
  }
  async function applySaved(item: SavedXml) {
    setWorking(true);
    try {
      await apply(item.preset);
      report(item.preset.kind === "sound" ? `Generated “${item.name}” and added it at the playhead.` : `Applied “${item.name}”.`);
    } catch (error) { setError(error); }
    finally { setWorking(false); }
  }
  function start(next: Draft) {
    setDraft(next);
    setStatus(undefined);
    requestAnimationFrame(() => editor.current?.focus());
  }
  const previewCode = draft?.xml ?? saved.find(({ id }) => id === previewId)?.xml ?? saved[0]?.xml ?? XML_EFFECT_EXAMPLE;
  return <section className="xml-effect-panel" aria-label="XML effect presets">
    <div className="xml-effect-views" aria-label="Preset views">
      <button type="button" className="subtle" aria-pressed={view === "presets"} onClick={() => setView("presets")}>Library</button>
      <button type="button" className="subtle" aria-pressed={view === "preview"} onClick={() => setView("preview")}>Preview</button>
      <button type="button" className="subtle" onClick={openTextThemes}>Text themes</button>
    </div>
    {view === "preview" ? <XmlEffectPreview xml={previewCode} /> : <>
    <div className="xml-effect-actions">
      <button type="button" className="primary" onClick={() => start({ xml: "" })} disabled={working || !!draft}><Plus size={14} /> New XML</button>
      <button type="button" className="subtle" onClick={() => fileInput.current?.click()} disabled={working || !!draft}><FileUp size={14} /> Import XML</button>
      <button type="button" className="subtle" onClick={() => void copyPrompt()}><Copy size={14} /> Copy AI prompt</button>
      <input type="file" aria-label="Open XML effect preset" hidden accept=".xml,application/xml,text/xml" ref={fileInput}
        onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void importXml(file); }} />
    </div>
    {status && <p className={status.error ? "xml-status xml-error" : "xml-status"} role={status.error ? "alert" : "status"}>{status.text}</p>}
    {promptOpen && <div className="xml-editor">
      <label htmlFor="cutlane-xml-ai-prompt">Prompt for your AI</label>
      <textarea id="cutlane-xml-ai-prompt" rows={6} readOnly value={XML_EFFECT_AI_PROMPT} ref={promptInput} />
      <button type="button" className="subtle" onClick={() => setPromptOpen(false)}>Hide prompt</button>
    </div>}
    {draft && <form className="xml-editor" onSubmit={(event) => { event.preventDefault(); save(draft.xml, draft.id); }}>
      <label htmlFor="cutlane-effect-code">Effect XML</label>
      <textarea id="cutlane-effect-code" ref={editor} rows={9} value={draft.xml} maxLength={XML_EFFECT_MAX_BYTES}
        spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="<cutlane-effect …>"
        onChange={(event) => setDraft({ ...draft, xml: event.currentTarget.value })} />
      <div className="xml-effect-actions">
        {!draft.id && <>
          <Select aria-label="XML example type" value={example} onChange={(value) => setExample(value as XmlEffectKind)}>
            {XML_EFFECT_KINDS.map((kind) => <option key={kind} value={kind}>{kindLabel[kind]}</option>)}
          </Select>
          <button type="button" className="subtle" disabled={!!draft.xml.trim()} onClick={() => setDraft({ xml: XML_EFFECT_EXAMPLES[example] })}><CodeXml size={14} /> Use example</button>
        </>}
        <button type="button" className="subtle" onClick={() => { setDraft(undefined); setStatus(undefined); }}><X size={14} /> Cancel</button>
        <button type="submit" className="primary" disabled={working || !draft.xml.trim()}>Save preset</button>
      </div>
    </form>}
    {!saved.length && !draft && <p className="xml-hint">Paste XML or import a shared file to create your first preset.</p>}
    {!!saved.length && <p className="xml-hint">Select the matching clip or pair before applying. Sound presets create a WAV at the playhead.</p>}
    <ul className="xml-presets-list">
      {saved.map((item) => <li key={item.id}>
        <div className="xml-preset-row">
          <strong title={`${item.name} · ${kindLabel[item.preset.kind]}`}>{item.name} <small>{kindLabel[item.preset.kind]}</small></strong>
          <button type="button" title={blockedReason(item.preset) ?? kindLabel[item.preset.kind]} aria-label={`Apply ${item.name}`}
            disabled={working || !!draft || !!blockedReason(item.preset)}
            onClick={() => void applySaved(item)}><WandSparkles size={15} /></button>
          <button type="button" title="Preview on sample media" aria-label={`Preview ${item.name}`} disabled={!!draft}
            onClick={() => { setPreviewId(item.id); setView("preview"); }}><Eye size={15} /></button>
          <button type="button" title="Edit XML" aria-label={`Edit ${item.name}`} disabled={working || !!draft} onClick={() => start(item)}><Pencil size={14} /></button>
          <button type="button" title="Download XML" aria-label={`Download ${item.name} XML`} disabled={working} onClick={() => void download(item)}><Download size={15} /></button>
          <button type="button" title="Remove saved preset" aria-label={`Remove ${item.name}`} disabled={working || !!draft} onClick={() => setConfirmDelete(item.id)}><Trash2 size={14} /></button>
        </div>
        {confirmDelete === item.id && <div className="xml-effect-actions xml-confirm">
          <button type="button" className="subtle" onClick={() => setConfirmDelete(undefined)}>Keep</button>
          <button type="button" className="subtle" onClick={() => {
            try { persist(saved.filter(({ id }) => id !== item.id)); setConfirmDelete(undefined); report("Preset removed."); }
            catch (error) { setError(error); }
          }}>Remove preset</button>
        </div>}
      </li>)}
    </ul>
    </>}
  </section>;
}
