import { ImagePlus, RefreshCw, Square } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { generateAiImage, listImageModels, supportsImageGeneration, type ImageModel } from "./ai-images";
import { hasConfiguredApiKey, persistProviderApiKey, type AiControlConfig, type ByokProviderId } from "./ai-providers";
import { Select } from "./select";
import "./ai-image-panel.css";

export function AiImagePanel({ config, onChangeConfig, importImage, chatBusy }: {
  config: AiControlConfig;
  onChangeConfig: (next: AiControlConfig) => void;
  importImage: (makeFile: () => Promise<File>, signal: AbortSignal) => Promise<string>;
  chatBusy: boolean;
}) {
  const choices = Object.values(config.providers).filter(supportsImageGeneration);
  const provider = choices.find(({ id }) => id === config.activeImageProvider) ?? config.providers.gemini;
  const model = provider.imageModel ?? "";
  const ready = hasConfiguredApiKey(provider);
  const [prompt, setPrompt] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [models, setModels] = useState<{ id: ByokProviderId; items: ImageModel[] }>();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: boolean; text: string }>();
  const [discoveryError, setDiscoveryError] = useState("");
  const loadRef = useRef<AbortController | null>(null);
  const renderRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    loadRef.current?.abort();
    renderRef.current?.abort();
  }, []);

  async function loadModels() {
    loadRef.current?.abort();
    const ctrl = new AbortController();
    loadRef.current = ctrl;
    setLoading(true);
    setDiscoveryError("");
    try {
      const items = await listImageModels(provider, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setModels({ id: provider.id, items });
      if (!items.length) setDiscoveryError("No image models were advertised. Enter the image model ID if your provider supplies one.");
    } catch (error) {
      if (!ctrl.signal.aborted) setDiscoveryError(error instanceof Error ? error.message : "Could not load image models.");
    } finally {
      if (loadRef.current === ctrl) {
        loadRef.current = null;
        setLoading(false);
      }
    }
  }

  async function saveImageProviderKey() {
    const key = keyDraft.trim();
    if (!key || savingKey) return;
    setSavingKey(true);
    try {
      await persistProviderApiKey(provider.id, key);
      onChangeConfig({ ...config, providers: { ...config.providers, [provider.id]: { ...provider, apiKey: key } } });
      setKeyDraft("");
    } catch {
      setResult({ error: true, text: "Could not save the image provider key." });
    } finally {
      setSavingKey(false);
    }
  }

  function setImageModel(next: string) {
    onChangeConfig({ ...config, activeImageProvider: provider.id, providers: {
      ...config.providers, [provider.id]: { ...provider, imageModel: next },
    } });
  }

  async function createImage(event: FormEvent) {
    event.preventDefault();
    if (!ready || !model.trim() || !prompt.trim() || renderRef.current || chatBusy) return;
    const ctrl = new AbortController();
    renderRef.current = ctrl;
    setBusy(true);
    setResult(undefined);
    try {
      const message = await importImage(() => generateAiImage(provider, prompt, ctrl.signal), ctrl.signal);
      if (!ctrl.signal.aborted) setResult({ text: message });
    } catch (error) {
      if (!ctrl.signal.aborted) setResult({ error: true, text: error instanceof Error ? error.message : "Image generation failed." });
    } finally {
      if (renderRef.current === ctrl) {
        renderRef.current = null;
        setBusy(false);
      }
    }
  }

  const found = models?.id === provider.id ? models.items : [];
  return (
    <form className="ai-image-panel ai-view-pane" onSubmit={createImage}>
      <div className="ai-image-intro">
        <span className="ai-connection-symbol"><ImagePlus size={19} /></span>
        <div><h2>Create an image</h2><p>Use a separate image model and add its result to this project’s Media Library.</p></div>
      </div>
      <div className="ai-image-field">
        <label htmlFor="cutlane-image-provider">Image provider</label>
        <Select id="cutlane-image-provider" value={provider.id} disabled={busy || savingKey} onChange={(id) => {
          loadRef.current?.abort();
          loadRef.current = null;
          setLoading(false);
          setDiscoveryError("");
          setResult(undefined);
          setKeyDraft("");
          const chosen = choices.find((item) => item.id === id);
          if (chosen) onChangeConfig({ ...config, activeImageProvider: chosen.id });
        }}>
          {choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select>
      </div>
      {!ready && <div className="ai-image-field">
        <label htmlFor="cutlane-image-api-key">{provider.name} API key</label>
        <div className="ai-image-field-row">
          <input id="cutlane-image-api-key" className="ai-input" type="password" value={keyDraft} autoComplete="off"
            disabled={savingKey} onChange={(e) => setKeyDraft(e.currentTarget.value)} placeholder="API key" />
          <button className="ai-subtle-btn" type="button" disabled={savingKey || !keyDraft.trim()}
            onClick={() => void saveImageProviderKey()}>{savingKey ? "Saving…" : "Save key"}</button>
        </div>
      </div>}
      <div className="ai-image-field">
        <label htmlFor="cutlane-image-model">Image model ID</label>
        <div className="ai-image-field-row">
          <input id="cutlane-image-model" className="ai-input" value={model} onChange={(e) => setImageModel(e.currentTarget.value)}
            placeholder="Image model ID" disabled={busy} maxLength={160} autoComplete="off" spellCheck={false} />
          <button type="button" className="ai-ico-btn" disabled={!ready || loading || busy} onClick={() => void loadModels()}
            aria-label="Load image models" title="Load image models"><RefreshCw size={14} /></button>
        </div>
        {loading && <small role="status">Loading image models…</small>}
        {discoveryError && <small role="status">{discoveryError}</small>}
        {found.length > 0 && <Select aria-label="Available image models" value={found.some(({ id }) => id === model) ? model : ""}
          onChange={setImageModel} disabled={busy}>
          <option value="" disabled>Choose an image model</option>
          {found.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </Select>}
      </div>
      <div className="ai-image-field">
        <label htmlFor="cutlane-image-prompt">Describe your image</label>
        <textarea id="cutlane-image-prompt" className="ai-input" rows={4} maxLength={4000} value={prompt} disabled={busy}
          onChange={(e) => setPrompt(e.currentTarget.value)} placeholder="A film still of a monsoon street, warm window light, wide shot…" />
      </div>
      {busy ? <button type="button" className="ai-subtle-btn" onClick={() => {
        renderRef.current?.abort();
        setResult({ text: "Import cancelled. The provider may still finish the request." });
      }}><Square size={13} /> Cancel import</button> :
        <button type="submit" className="ai-primary-btn" disabled={chatBusy || !ready || !model.trim() || !prompt.trim()}>
          <ImagePlus size={14} /> Generate &amp; import
        </button>}
      {busy && <small role="status">Generating an image with {model.trim()}…</small>}
      {result && <p className={result.error ? "ai-image-result-error" : "ai-image-result"} role={result.error ? "alert" : "status"}>{result.text}</p>}
      <small>Only your prompt is sent. Image generation may use your provider’s credits.</small>
    </form>
  );
}
