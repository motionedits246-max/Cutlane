import { useEffect, useRef, useState } from "react";
import * as io from "./desktop";
import { Select } from "./select";
import type { Clip } from "./model";
import { translateCaptions, type TranslatedCaption, type TranslationLanguage } from "./caption-translation";

export function CaptionTranslationPanel({ captions, apply }: {
  captions: Clip[];
  apply: (translations: TranslatedCaption[]) => void;
}) {
  const [port, setPort] = useState(5000);
  const [languages, setLanguages] = useState<TranslationLanguage[]>([]);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [stacked, setStacked] = useState(true);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);
  const targets = languages.find(({ code }) => code === source)?.targets ?? [];
  const targetsAvailable = languages.filter(({ code }) => code !== source && targets.includes(code));
  const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

  async function loadLanguages() {
    if (pending || !Number.isInteger(port) || port < 1 || port > 65535) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setLanguages([]);
    setSource("");
    setTarget("");
    setNotice("Reading available translation languages…");
    try {
      const installed = await io.localTranslationLanguages(port);
      if (controller.signal.aborted) return;
      if (!installed.some(({ code, targets }) => targets.some((targetCode) => targetCode !== code))) throw new Error("Install a language pair in LibreTranslate first.");
      setLanguages(installed);
      setSource(installed.find(({ code, targets }) => code === "en" && targets.some((value) => value !== code))?.code ??
        installed.find(({ code, targets }) => targets.some((value) => value !== code))?.code ?? "");
      setNotice("");
    } catch (error) {
      if (!controller.signal.aborted) setNotice(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  async function translate() {
    if (pending || !captions.length || !source || !targetsAvailable.some(({ code }) => code === target)) return;
    if (captions.some(({ text }) => !text?.trim() || text.length > 1000)) {
      setNotice("Each caption needs text of 1,000 characters or fewer.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setNotice(`Translating 0 of ${captions.length} captions…`);
    try {
      const results = await translateCaptions(captions, stacked,
        (text) => io.translateCaptionBatch(port, source, target, text),
        (count) => setNotice(`Translating ${count} of ${captions.length} captions…`), controller.signal);
      if (!controller.signal.aborted) apply(results);
    } catch (error) {
      if (!controller.signal.aborted) setNotice(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <form className="editor-form" onSubmit={(event) => { event.preventDefault(); void translate(); }}>
    <p className="minor-copy">Start LibreTranslate on this PC and load its installed languages.</p>
    <label className="field"><span>LibreTranslate port</span><input type="number" min={1} max={65535} value={port || ""}
      disabled={pending} onChange={(event) => { setPort(Number(event.target.value)); setLanguages([]); setNotice(""); }} /></label>
    <button type="button" disabled={pending || !port} onClick={() => void loadLanguages()}>Load translation languages</button>
    {languages.length > 0 && <>
      <label className="field"><span>Source language</span>
        <Select aria-label="Source language" value={source} disabled={pending} onChange={(code) => { setSource(code); setTarget(""); }}>
          {languages.filter(({ code, targets }) => targets.some((value) => value !== code)).map(({ code, name }) =>
            <option key={code} value={code}>{name}</option>)}
        </Select>
      </label>
      <label className="field"><span>Target language</span>
        <Select aria-label="Target language" value={target} disabled={pending} onChange={setTarget}>
          <option value="">Choose language</option>
          {targetsAvailable.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </Select>
      </label>
      <label className="field-check"><input type="checkbox" checked={stacked} disabled={pending}
        onChange={(event) => setStacked(event.target.checked)} /> Stack the translation under the original</label>
      <button type="submit" className="primary" disabled={pending || !target || !captions.length}>
        Translate {captions.length} {captions.length === 1 ? "caption" : "captions"}
      </button>
    </>}
    {pending && <button type="button" onClick={() => {
      request.current?.abort();
      setPending(false);
      setNotice("Canceled.");
    }}>Cancel</button>}
    {notice && <p role="status">{notice}</p>}
  </form>;
}
