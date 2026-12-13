import { useEffect, useState } from "react";
import { readSpeechPreferences, saveSpeechPreferences } from "./caption-dictionary";
import { chooseWhisper, installedSpeechLanguages, whisperAvailable } from "./desktop";
import { Select } from "./select";

export function CaptionDictionaryPanel({ saved }: { saved: () => void }) {
  const [preferences] = useState(() => readSpeechPreferences("whisper-auto"));
  const [dictionary, setDictionary] = useState(preferences.dictionary);
  const [language, setLanguage] = useState(preferences.language);
  const [languages, setLanguages] = useState<Awaited<ReturnType<typeof installedSpeechLanguages>>>();
  const [whisper, setWhisper] = useState(false);
  const [pickingWhisper, setPickingWhisper] = useState(false);
  const [languageNotice, setLanguageNotice] = useState("Reading installed speech languages…");
  useEffect(() => {
    let mounted = true;
    void whisperAvailable().then((ready) => { if (mounted) setWhisper(ready); }, () => {});
    void installedSpeechLanguages().then((list) => {
      if (!mounted) return;
      setLanguages(list);
      setLanguageNotice(list.length ? "" : "Install a Windows desktop speech language to transcribe audio.");
    }, () => { if (mounted) setLanguageNotice("Could not read the installed Windows speech languages."); });
    return () => { mounted = false; };
  }, []);
  const [error, setError] = useState("");
  return <form className="editor-form" onSubmit={(event) => {
    event.preventDefault();
    try { saveSpeechPreferences(dictionary, language); saved(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }}>
    <label className="field"><span>Recognition language</span>
      <Select value={language} onChange={setLanguage}>
        <option value="">Windows default</option>
        {language && !language.startsWith("whisper-") && !languages?.some(({ code }) => code === language) && <option value={language}>{language}</option>}
        {languages?.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        <option value="whisper-auto">Automatic detection (local Whisper)</option>
        <option value="whisper-mixed" disabled={!whisper && language !== "whisper-mixed"}>Detect again after pauses (local Whisper)</option>
      </Select>
    </label>
    {!language.startsWith("whisper-") && languageNotice && <p className="minor-copy" role="status">{languageNotice}</p>}
    {!whisper && <p className="minor-copy">Select a local Whisper executable and multilingual model for language detection. Audio stays on this PC.</p>}
    <button type="button" disabled={pickingWhisper} onClick={() => {
      setPickingWhisper(true);
      setError("");
      void chooseWhisper().then((ready) => {
        if (ready) { setWhisper(true); setLanguage("whisper-auto"); }
      }).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)))
        .finally(() => setPickingWhisper(false));
    }}>{whisper ? "Change Whisper executable and model" : "Select Whisper executable and model"}</button>
    {language === "whisper-mixed" && <p className="minor-copy">Detects the language again after pauses. Review word timing and speech that switches languages within one phrase.</p>}
    <label className="field"><span>Speech corrections</span>
      <textarea rows={8} maxLength={8000} value={dictionary} placeholder="cut lane => Cut Lane"
        onChange={(event) => { setDictionary(event.currentTarget.value); setError(""); }} />
    </label>
    <p className="minor-copy">Enter one correction per line as recognized words =&gt; preferred words. Keep the word count on both sides equal. Corrections apply to new captions and speech indexing.</p>
    {error && <p role="alert" className="error">{error}</p>}
    <button type="submit" className="primary" disabled={pickingWhisper || (language.startsWith("whisper-") && !whisper)}>Save speech settings</button>
  </form>;
}
