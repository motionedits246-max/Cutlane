import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Check,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildAgentCliSnippet,
  buildAgentMcpJson,
  fetchProviderModels,
  hasConfiguredApiKey,
  loadCachedProviderModels,
  persistProviderApiKey,
  saveCachedProviderModels,
  testProviderConnection,
  type AiControlConfig,
  type ByokProviderId,
  type CodingAgentId,
  type ProviderModelCacheEntry,
  type ProviderModelInfo,
} from "./ai-providers";
import { CUTLANE_AI_TOOLS, type AiToolExecutionLog } from "./ai-agent-tools";
import { desktop } from "./desktop";
import { LoadingBar } from "./loading-bar";
import { Select } from "./select";
import "./ai-studio.css";

export interface AiChatTurn {
  id: string;
  prompt: string;
  reply: string;
  source: string;
  steps: AiToolExecutionLog[];
  undoCount: number;
  undoAvailable?: boolean;
  undone?: boolean;
  error?: string;
  createdAt: number;
}

const SUGGESTION_CHIPS = [
  { label: "Cinematic look", prompt: "Apply a cinematic Kodak 2383 color grade to the clip" },
  { label: "Add title", prompt: 'Add a title "CUTLANE STUDIO" at the playhead' },
  { label: "Speed up", prompt: "Set clip speed to 1.5x" },
];

export function AiWorkingBlocker({
  active,
  providerLabel,
  summary,
  sidebarWidth = 360,
  onStop,
}: {
  active: boolean;
  providerLabel: string;
  summary: string;
  sidebarWidth?: number;
  onStop: () => void;
}) {
  if (!active) return null;
  return (
    <div
      className="ai-workspace-lock"
      style={{ right: `${sidebarWidth}px` }}
      role="alertdialog"
      aria-modal="false"
      aria-label="Cutlane workspace locked while AI edits"
    >
      <div className="ai-workspace-lock-card">
        <strong>AI is editing…</strong>
        <span>{summary || providerLabel}</span>
        <button type="button" className="ai-lock-stop" onClick={onStop}>
          <Square size={12} /> Stop
        </button>
      </div>
    </div>
  );
}

function StepTick({ status }: { status: AiToolExecutionLog["status"] }) {
  if (status === "error") {
    return <AlertCircle size={13} className="ai-step-icon is-err" />;
  }
  if (status === "running") {
    return <span className="ai-step-spinner" aria-hidden="true" />;
  }
  return (
    <svg className="ai-step-tick" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.2 8.4L6.5 11.6L12.8 4.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AiSidebar({
  open,
  width,
  onResizeWidth,
  onClose,
  config,
  onChangeConfig,
  turns,
  busy,
  currentStep,
  lastError,
  projectPath,
  onRunPrompt,
  onStop,
  onNewChat,
  onUndoTurn,
  onRetryLast,
}: {
  open: boolean;
  width: number;
  onResizeWidth: (nextWidth: number) => void;
  onClose: () => void;
  config: AiControlConfig;
  onChangeConfig: (next: AiControlConfig) => void;
  turns: AiChatTurn[];
  busy: boolean;
  currentStep: string;
  lastError: string | null;
  projectPath?: string | null;
  onRunPrompt: (prompt: string) => void;
  onStop: () => void;
  onNewChat: () => void;
  onUndoTurn: (turnId: string) => void;
  onRetryLast: () => void;
}) {
  const [view, setView] = useState<"chat" | "settings">("chat");
  const [slideDir, setSlideDir] = useState<"none" | "to-settings" | "to-chat">("none");
  const [prompt, setPrompt] = useState("");
  const [expandedStepIds, setExpandedStepIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modelCache, setModelCache] = useState<Partial<Record<ByokProviderId, ProviderModelCacheEntry>>>(() =>
    loadCachedProviderModels(),
  );
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [testState, setTestState] = useState<{ status: "idle" | "testing" | "ok" | "error"; message?: string }>({
    status: "idle",
  });
  const [keyDraft, setKeyDraft] = useState("");
  const [edgeWaveKey, setEdgeWaveKey] = useState(0);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const activeProvider = config.providers[config.activeProvider];
  const providerHasKey = hasConfiguredApiKey(activeProvider);
  const selectedAgent: CodingAgentId = config.activeAgent in config.agents ? config.activeAgent : "claude-code";
  const agent = config.agents[selectedAgent];

  const cachedEntry = modelCache[activeProvider.id];
  const availableModels: ProviderModelInfo[] = cachedEntry?.models ?? [];

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter(
      (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q),
    );
  }, [availableModels, modelSearch]);

  const savedModelMissing =
    Boolean(activeProvider.model.trim()) &&
    availableModels.length > 0 &&
    !availableModels.some((m) => m.id === activeProvider.model.trim());

  useEffect(() => {
    if (open) setEdgeWaveKey((k) => k + 1);
  }, [open]);

  useEffect(() => {
    setKeyDraft(activeProvider.apiKey);
    setTestState({ status: "idle" });
    setModelsError(null);
    setModelSearch("");
  }, [activeProvider.id]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [turns, busy]);

  async function refreshModels(providerOverride = activeProvider) {
    if (!hasConfiguredApiKey(providerOverride) && providerOverride.id !== "custom") {
      setModelsError(null);
      return;
    }
    setModelsLoading(true);
    setModelsError(null);
    try {
      const list = await fetchProviderModels(providerOverride);
      const updated = saveCachedProviderModels(providerOverride.id, list);
      setModelCache(updated);
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : String(err));
    } finally {
      setModelsLoading(false);
    }
  }

  useEffect(() => {
    if (!open || view !== "settings") return;
    if (!hasConfiguredApiKey(activeProvider)) return;
    if (!cachedEntry || Date.now() - cachedEntry.fetchedAt > 10 * 60 * 1000) {
      void refreshModels(activeProvider);
    }
  }, [open, view, activeProvider.id]);

  function openSettings() {
    setSlideDir("to-settings");
    setView("settings");
  }

  function backToChat() {
    setSlideDir("to-chat");
    setView("chat");
  }

  function copyText(id: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  }

  function updateProvider(id: ByokProviderId, patch: Partial<AiControlConfig["providers"][ByokProviderId]>) {
    const nextProvider = { ...config.providers[id], ...patch };
    const nextConfig: AiControlConfig = {
      ...config,
      providers: {
        ...config.providers,
        [id]: nextProvider,
      },
    };
    onChangeConfig(nextConfig);
    return nextProvider;
  }

  function updateAgent(id: CodingAgentId, patch: Partial<AiControlConfig["agents"][CodingAgentId]>) {
    onChangeConfig({
      ...config,
      agents: {
        ...config.agents,
        [id]: { ...config.agents[id], ...patch },
      },
    });
  }

  async function saveApiKey() {
    const trimmed = keyDraft.trim();
    await persistProviderApiKey(activeProvider.id, trimmed);
    const updated = updateProvider(activeProvider.id, { apiKey: trimmed });
    setTestState({ status: "idle" });
    if (trimmed) {
      await refreshModels(updated);
    }
  }

  async function removeApiKey() {
    setKeyDraft("");
    await persistProviderApiKey(activeProvider.id, "");
    updateProvider(activeProvider.id, { apiKey: "" });
    setTestState({ status: "idle" });
    setModelsError(null);
  }

  async function runConnectionTest() {
    setTestState({ status: "testing" });
    setModelsLoading(true);
    setModelsError(null);
    try {
      const target = { ...activeProvider, apiKey: keyDraft.trim() || activeProvider.apiKey };
      const { models } = await testProviderConnection(target);
      const updated = saveCachedProviderModels(target.id, models);
      setModelCache(updated);
      setTestState({ status: "ok", message: `Connected (${models.length} models)` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestState({ status: "error", message: msg });
      setModelsError(msg);
    } finally {
      setModelsLoading(false);
    }
  }

  function handleResizeStart(e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      const delta = startX - ev.clientX;
      const next = Math.max(320, Math.min(480, startW + delta));
      onResizeWidth(next);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function submitPrompt() {
    const trimmed = prompt.trim();
    if (!trimmed || busy) return;
    setPrompt("");
    onRunPrompt(trimmed);
  }

  const showNoKeyHero = !providerHasKey && turns.length === 0;

  return (
    <aside
      className={`ai-sidebar${open ? " is-open" : ""}`}
      style={{ ["--ai-sidebar-width" as string]: `${width}px` }}
      aria-label="Cutlane AI Sidebar"
      aria-hidden={!open}
    >
      {open && (
        <>
          <div
            className="ai-sidebar-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize AI sidebar"
            onMouseDown={handleResizeStart}
          />
          <div key={edgeWaveKey} className="ai-sidebar-edge-wave" aria-hidden="true" />
        </>
      )}

      <div className="ai-sidebar-inner">
        <header className="ai-sidebar-head ai-stagger-1">
          {view === "settings" ? (
            <>
              <button type="button" className="ai-ico-btn" aria-label="Back to chat" onClick={backToChat}>
                <ArrowLeft size={14} />
              </button>
              <strong className="ai-sidebar-title">AI settings</strong>
              <span className="ai-spacer" />
              <button type="button" className="ai-ico-btn" aria-label="Close AI sidebar" onClick={onClose}>
                <X size={14} />
              </button>
            </>
          ) : (
            <>
              <strong className="ai-sidebar-title">
                <Sparkles size={14} className="ai-spark-ico" /> AI
              </strong>
              <span className="ai-spacer" />
              <button type="button" className="ai-ico-btn" title="New chat" aria-label="New chat" onClick={onNewChat}>
                <Plus size={14} />
              </button>
              <button type="button" className="ai-ico-btn" title="AI settings" aria-label="AI settings" onClick={openSettings}>
                <Settings size={14} />
              </button>
              <button type="button" className="ai-ico-btn" title="Close AI sidebar (Ctrl+Shift+A)" aria-label="Close AI sidebar" onClick={onClose}>
                <X size={14} />
              </button>
            </>
          )}
        </header>

        {view === "chat" ? (
          <div className={`ai-view-pane${slideDir === "to-chat" ? " slide-in-left" : ""}`}>
            <div ref={chatScrollRef} className={`ai-chat-body ai-stagger-2${showNoKeyHero ? " is-centered" : ""}`}>
              {showNoKeyHero ? (
                <div className="ai-no-key-card">
                  <strong>Connect an AI</strong>
                  <p>Add your own key, or use Ollama on this PC.</p>
                  <button type="button" className="ai-primary-btn" onClick={openSettings}>
                    Set up
                  </button>
                  <small>Simple edits work offline.</small>
                </div>
              ) : turns.length === 0 ? (
                <div className="ai-no-key-card">
                  <strong>Ready to edit</strong>
                  <p>
                    {activeProvider.model
                      ? `${activeProvider.name} · ${activeProvider.model}`
                      : `Choose a model for ${activeProvider.name} in settings.`}
                  </p>
                  {!activeProvider.model && (
                    <button type="button" className="ai-primary-btn" onClick={openSettings}>
                      Choose model
                    </button>
                  )}
                </div>
              ) : (
                turns.map((turn) => (
                  <div key={turn.id} className="ai-turn">
                    <div className="ai-bubble-user">{turn.prompt}</div>
                    <div className={`ai-bubble-reply${turn.error ? " is-error" : ""}`}>
                      <div className="ai-reply-text">{turn.error ? turn.error : turn.reply}</div>
                      {turn.steps.length > 0 && (
                        <div className="ai-step-list">
                          {turn.steps.map((step) => {
                            const isExpanded = Boolean(expandedStepIds[step.id]);
                            return (
                              <div key={step.id} className="ai-step-item">
                                <button
                                  type="button"
                                  className="ai-step-row"
                                  onClick={() =>
                                    setExpandedStepIds((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                                  }
                                >
                                  <span className="ai-step-label">
                                    {step.output || step.reason || step.tool}
                                  </span>
                                  <StepTick status={step.status} />
                                </button>
                                {isExpanded && (
                                  <pre className="ai-step-json">
                                    {step.tool} {JSON.stringify(step.args, null, 2)}
                                  </pre>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {turn.undoCount > 0 && (
                        <div className="ai-reply-actions">
                          <button
                            type="button"
                            className="ai-undo-btn"
                            disabled={busy || turn.undone || !turn.undoAvailable}
                            title={!turn.undone && !turn.undoAvailable ? "A newer or interleaved change prevents safely undoing this reply." : undefined}
                            onClick={() => onUndoTurn(turn.id)}
                          >
                            <Undo2 size={12} /> {turn.undone ? "Undone" : "Undo"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <footer className="ai-chat-footer ai-stagger-3">
              {(busy || lastError) && (
                <div className="ai-footer-loading">
                  <LoadingBar
                    active={busy}
                    label={currentStep || "Thinking…"}
                    error={busy ? null : lastError}
                    onStop={busy ? onStop : undefined}
                    onRetry={!busy && lastError ? onRetryLast : undefined}
                    compact
                  />
                </div>
              )}

              <div className="ai-chips-row">
                {SUGGESTION_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="ai-chip-btn"
                    disabled={busy}
                    onClick={() => onRunPrompt(chip.prompt)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <textarea
                className="ai-prompt-input"
                rows={3}
                value={prompt}
                placeholder="Ask for an edit…"
                onChange={(e) => setPrompt(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submitPrompt();
                  }
                }}
              />

              <div className="ai-footer-bar">
                {availableModels.length > 0 && providerHasKey ? (
                  <Select
                    className="ai-model-mini-select"
                    aria-label="Active AI model"
                    value={activeProvider.model}
                    onChange={(model) => updateProvider(activeProvider.id, { model })}
                  >
                    {(!activeProvider.model || savedModelMissing) && <option value={activeProvider.model}>Choose model…</option>}
                    {availableModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {activeProvider.name} · {m.id}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <button
                    type="button"
                    className="ai-model-mini-btn"
                    onClick={openSettings}
                    title="Open AI settings"
                  >
                    <span>
                      {providerHasKey
                        ? activeProvider.model
                          ? `${activeProvider.name} · ${activeProvider.model}`
                          : `${activeProvider.name} · Choose model`
                        : "Offline · Set up AI"}
                    </span>
                    <ChevronDown size={12} />
                  </button>
                )}

                {busy ? (
                  <button type="button" className="ai-stop-send-btn" onClick={onStop}>
                    <Square size={12} /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ai-primary-btn"
                    disabled={!prompt.trim()}
                    onClick={submitPrompt}
                  >
                    <Send size={12} /> Send
                  </button>
                )}
              </div>
            </footer>
          </div>
        ) : (
          <div className={`ai-settings-body ai-view-pane${slideDir === "to-settings" ? " slide-in-right" : ""}`}>
            <div className="ai-setting-group">
              <label htmlFor="ai-provider-select">Provider</label>
              <Select
                id="ai-provider-select"
                className="ai-select"
                aria-label="Provider"
                value={config.activeProvider}
                onChange={(value) => {
                  const nextId = value as ByokProviderId;
                  onChangeConfig({ ...config, activeProvider: nextId });
                }}
              >
                {(Object.keys(config.providers) as ByokProviderId[]).map((id) => (
                  <option key={id} value={id}>
                    {config.providers[id].name}
                  </option>
                ))}
              </Select>
            </div>

            {activeProvider.id !== "ollama" && (
              <div className="ai-setting-group">
                <div className="ai-field-label-row">
                  <label htmlFor="ai-key-input">API key</label>
                  {activeProvider.apiKey.trim() && <span className="ai-saved-badge">Saved</span>}
                </div>
                <div className="ai-key-row">
                  <input
                    id="ai-key-input"
                    type="password"
                    className="ai-input"
                    value={keyDraft}
                    placeholder={desktop ? "Paste key (Windows Credential Manager)" : "Paste key (session only)"}
                    onChange={(e) => setKeyDraft(e.currentTarget.value)}
                    onBlur={() => {
                      if (keyDraft.trim() !== activeProvider.apiKey.trim()) {
                        void saveApiKey();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveApiKey();
                    }}
                  />
                  {keyDraft.trim() !== activeProvider.apiKey.trim() && keyDraft.trim() && (
                    <button type="button" className="ai-subtle-btn" onClick={() => void saveApiKey()}>
                      Save
                    </button>
                  )}
                  {activeProvider.apiKey.trim() && (
                    <button
                      type="button"
                      className="ai-ico-btn"
                      title="Remove API key"
                      aria-label="Remove API key"
                      onClick={() => void removeApiKey()}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="ai-setting-group">
              <div className="ai-field-label-row">
                <label htmlFor="ai-model-search">
                  Model {cachedEntry ? `· ${availableModels.length} loaded` : ""}
                </label>
                <button
                  type="button"
                  className="ai-link-btn"
                  disabled={modelsLoading}
                  onClick={() => void refreshModels(activeProvider)}
                >
                  <RefreshCw size={11} className={modelsLoading ? "spin" : ""} /> Refresh
                </button>
              </div>

              <div className="ai-search-wrap">
                <Search size={12} className="ai-search-ico" />
                <input
                  id="ai-model-search"
                  type="text"
                  className="ai-input has-icon"
                  value={modelSearch}
                  placeholder="Search models…"
                  onChange={(e) => setModelSearch(e.currentTarget.value)}
                />
              </div>

              {modelsLoading && (
                <div className="ai-models-loading">
                  <LoadingBar active label="Loading models from provider…" compact />
                  <div className="ai-skeleton-row" />
                  <div className="ai-skeleton-row short" />
                  <div className="ai-skeleton-row" />
                </div>
              )}

              {!modelsLoading && modelsError && (
                <div className="ai-models-error">
                  <LoadingBar
                    active={false}
                    error={modelsError}
                    onRetry={() => void refreshModels(activeProvider)}
                    compact
                  />
                </div>
              )}

              {savedModelMissing && (
                <div className="ai-warn-note">
                  Saved model <code>{activeProvider.model}</code> is not in the provider list. Choose a model below.
                </div>
              )}

              {!modelsLoading && availableModels.length > 0 && (
                <div className="ai-model-list" role="listbox" aria-label="Available models">
                  {filteredModels.length === 0 ? (
                    <div className="ai-model-empty">No models match “{modelSearch}”.</div>
                  ) : (
                    filteredModels.slice(0, 80).map((m) => {
                      const selected = activeProvider.model === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className={`ai-model-option${selected ? " is-selected" : ""}`}
                          onClick={() => updateProvider(activeProvider.id, { model: m.id })}
                        >
                          <span>{m.label}</span>
                          {selected && <Check size={13} className="ai-ok-ico" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {!modelsLoading && !modelsError && availableModels.length === 0 && (
                <div className="ai-model-empty">
                  {providerHasKey
                    ? "No models loaded yet. Click Refresh or Test connection."
                    : "Save an API key to load models from this provider."}
                </div>
              )}

              {activeProvider.id === "custom" && (
                <div className="ai-custom-model-row">
                  <input
                    type="text"
                    className="ai-input"
                    value={activeProvider.model}
                    placeholder="Or type custom model ID…"
                    onChange={(e) => updateProvider("custom", { model: e.currentTarget.value })}
                  />
                </div>
              )}
            </div>

            <div className="ai-test-row">
              <button
                type="button"
                className="ai-subtle-btn"
                disabled={testState.status === "testing"}
                onClick={() => void runConnectionTest()}
              >
                {testState.status === "testing" ? "Testing…" : "Test connection"}
              </button>
              {testState.status === "ok" && <span className="ai-test-ok">{testState.message}</span>}
              {testState.status === "error" && <span className="ai-test-err">{testState.message}</span>}
            </div>

            <label className="ai-switch-row">
              <span>Lock window while AI works</span>
              <input
                type="checkbox"
                checked={config.blockAppWhileWorking}
                onChange={(e) => onChangeConfig({ ...config, blockAppWhileWorking: e.currentTarget.checked })}
              />
            </label>

            <details className="ai-details">
              <summary>
                <ChevronRight size={13} className="ai-chev" /> Advanced (base URL)
              </summary>
              <div className="ai-details-body">
                <input
                  type="text"
                  className="ai-input"
                  value={activeProvider.baseUrl}
                  onChange={(e) => updateProvider(activeProvider.id, { baseUrl: e.currentTarget.value })}
                />
              </div>
            </details>

            <details className="ai-details">
              <summary>
                <ChevronRight size={13} className="ai-chev" /> Coding agents (CLI / MCP)
              </summary>
              <div className="ai-details-body">
                <Select
                  className="ai-select"
                  aria-label="Coding agent"
                  value={selectedAgent}
                  onChange={(value) => onChangeConfig({ ...config, activeAgent: value as CodingAgentId })}
                >
                  {(Object.keys(config.agents) as CodingAgentId[]).map((id) => (
                    <option key={id} value={id}>
                      {config.agents[id].name}
                    </option>
                  ))}
                </Select>

                <label className="ai-switch-row compact">
                  <span>Enabled</span>
                  <input
                    type="checkbox"
                    checked={agent.enabled}
                    onChange={(e) => updateAgent(agent.id, { enabled: e.currentTarget.checked })}
                  />
                </label>

                {(
                  [
                    ["editTimeline", "Edit timeline & keyframes"],
                    ["colorGrade", "Color grading"],
                    ["generateAssets", "Generate assets"],
                    ["exportProject", "Allow headless export"],
                  ] as const
                ).map(([permKey, label]) => (
                  <label key={permKey} className="ai-switch-row compact">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={agent.permissions[permKey]}
                      onChange={(e) =>
                        updateAgent(agent.id, {
                          permissions: { ...agent.permissions, [permKey]: e.currentTarget.checked },
                        })
                      }
                    />
                  </label>
                ))}

                <div className="ai-copy-row">
                  <button
                    type="button"
                    className="ai-subtle-btn"
                    onClick={() => copyText("cli", buildAgentCliSnippet(agent, projectPath))}
                  >
                    {copiedId === "cli" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy CLI
                  </button>
                  <button
                    type="button"
                    className="ai-subtle-btn"
                    onClick={() => copyText("mcp", buildAgentMcpJson(agent))}
                  >
                    {copiedId === "mcp" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy MCP JSON
                  </button>
                </div>
              </div>
            </details>

            <details className="ai-details">
              <summary>
                <ChevronRight size={13} className="ai-chev" /> What AI can do ({CUTLANE_AI_TOOLS.length})
              </summary>
              <div className="ai-details-body">
                <ul className="ai-plain-tools">
                  {CUTLANE_AI_TOOLS.map((t) => (
                    <li key={t.name}>
                      <code>{t.name}</code>
                      <span>{t.description}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          </div>
        )}
      </div>
    </aside>
  );
}
