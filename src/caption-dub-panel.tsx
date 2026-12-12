import { useEffect, useRef, useState } from "react";
import { installedDubVoices } from "./desktop";
import { captionDubCues, type DubCue, type DubVoice } from "./caption-dub";
import type { Clip } from "./model";
import { Select } from "./select";

export function CaptionDubPanel({ captions, busy, error, generate }: {
  captions: Clip[];
  busy: boolean;
  error: string;
  generate: (voice: DubVoice, cues: DubCue[], signal: AbortSignal) => void;
}) {
  const [voices, setVoices] = useState<DubVoice[]>([]);
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("Reading installed Windows voices…");
  const render = useRef<AbortController>(undefined);
  useEffect(() => {
    let active = true;
    void installedDubVoices().then((available) => {
      if (!active) return;
      setVoices(available);
      setNotice(available.length ? "" : "No compatible Windows desktop voices are installed.");
    }).catch((error: unknown) => {
      if (active) setNotice(error instanceof Error ? error.message : String(error));
    });
    return () => {
      active = false;
      render.current?.abort();
    };
  }, []);

  let cues: DubCue[] = [];
  let cueError = "";
  try {
    cues = captionDubCues(captions);
  } catch (error) {
    cueError = error instanceof Error ? error.message : String(error);
  }
  const voice = voices.find(({ name }) => name === selected);
  return <form className="editor-form" onSubmit={(event) => {
    event.preventDefault();
    if (!busy && voice && cues.length) {
      const request = new AbortController();
      render.current = request;
      generate(voice, cues, request.signal);
    }
  }}>
    <p className="minor-copy">Use one set of captions in the voice’s language. The dub goes on a separate editable audio track.</p>
    <label className="field"><span>Windows voice</span>
      <Select aria-label="Windows voice" value={selected} onChange={setSelected} disabled={busy || !voices.length}>
        <option value="">Choose a voice</option>
        {voices.map(({ name, language }) => <option key={name} value={name}>{name} ({language})</option>)}
      </Select>
    </label>
    <button className="primary" type="submit" disabled={busy || !voice || !cues.length}>
      Dub {captions.length} {captions.length === 1 ? "caption" : "captions"}
    </button>
    {cueError && <small role="alert">{cueError}</small>}
    {busy && <p role="status">Generating caption dub…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}
