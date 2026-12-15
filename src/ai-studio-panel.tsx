import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  ListChecks,
  ImagePlus,
  WandSparkles,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Cable,
  Download,
  SlidersHorizontal,
  Terminal,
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
  removeCachedProviderModels,
  saveCachedProviderModels,
  testProviderConnection,
  type AiControlConfig,
  type ByokProviderId,
  type CodingAgentId,
  type ProviderModelCacheEntry,
  type ProviderModelInfo,
} from "./ai-providers";
import { CUTLANE_AI_TOOLS, type AiToolExecutionLog } from "./ai-agent-tools";
import { desktop, saveAiBridgeScript } from "./desktop";
import { AiImagePanel } from "./ai-image-panel";
import { LoadingBar } from "./loading-bar";
import { AiReplyMarkdown } from "./ai-reply-markdown";
import { Select } from "./select";
import {
  customAgentId, customProviderId, isCustomAgentId, isCustomProviderId, validateCliProfileDraft, validateProviderProfileDraft,
  type CliProfileDraft, type ProviderProfileDraft,
} from "./ai-connections";
import "./ai-studio.css";
import "./ai-connections.css";
import cliBridgeSource from "../scripts/cutlane-ai-cli.mjs?raw";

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
  { label: "Whoosh", prompt: "Make a whoosh sound effect and add it to the timeline" },
];
const STARTERS = [
  { title: "Inspect timeline", detail: "Count the clips in this timeline", prompt: "How many clips are on the timeline?", Icon: ListChecks },
  { title: "Make a sound effect", detail: "Create an audible whoosh at the playhead", prompt: "Make a whoosh sound effect and add it to the timeline", Icon: AudioLines },
  { title: "Design an intro", detail: "Render a custom 3D Cutlane title", prompt: "Generate a four-second 3D intro video titled Cutlane", Icon: WandSparkles },
];

const toolLabel = (name: string) => CUTLANE_AI_TOOLS.find((tool) => tool.name === name)?.name
  .split(".")[1].replace(/_/g, " ") ?? name.replace(/[._]/g, " ");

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
  onImportImage,
  onStop,
  onNewChat,
  onUndoTurn,
  onRetryLast,
  cliProfileDraft,
  onDismissCliProfile,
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
  onImportImage: (makeFile: () => Promise<File>, signal: AbortSignal) => Promise<string>;
  onStop: () => void;
  onNewChat: () => void;
  onUndoTurn: (turnId: string) => void;
  onRetryLast: () => void;
  cliProfileDraft?: CliProfileDraft | null;
  onDismissCliProfile?: () => void;
}) {
  const [view, setView] = useState<"chat" | "settings" | "image">("chat");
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
  const [providerEditor, setProviderEditor] = useState<{ id?: ByokProviderId; draft: ProviderProfileDraft } | null>(null);
  const [agentEditor, setAgentEditor] = useState<{ id?: CodingAgentId; name: string; command: string; argsText: string; description: string } | null>(null);
  const [profileError, setProfileError] = useState("");
  const [bridgeScriptPath, setBridgeScriptPath] = useState("");
  const [bridgeSaving, setBridgeSaving] = useState(false);
  const [bridgeFeedback, setBridgeFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [settingsSection, setSettingsSection] = useState<"api" | "cli" | "general">("api");
  const activeConfigRef = useRef(config);
  activeConfigRef.current = config;
  const refreshCounter = useRef(0);
  const [edgeWaveKey, setEdgeWaveKey] = useState(0);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const activeProvider = config.providers[config.activeProvider];
  const providerHasKey = hasConfiguredApiKey(activeProvider);
  const selectedAgent: CodingAgentId = config.activeAgent in config.agents ? config.activeAgent : "claude-code";
  const agent = config.agents[selectedAgent];
  const usingCli = config.route === "cli";
  const agentName = agent.name;
  const imageProvider = config.providers[config.activeImageProvider ?? "gemini"] ?? config.providers.gemini;
  const activeRouteLabel = view === "image"
    ? `Image · ${imageProvider.name}${imageProvider.imageModel ? ` · ${imageProvider.imageModel}` : ""}`
    : usingCli ? `CLI bridge · ${agentName}` : providerHasKey
    ? `API · ${activeProvider.name}${activeProvider.model ? ` · ${activeProvider.model}` : ""}`
    : "API · Offline planner";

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
  }, [activeProvider.id, activeProvider.apiKey]);

  useEffect(() => {
    ++refreshCounter.current;
    setModelsLoading(false);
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
      setModelsError("Save an API key or enable keyless access in the profile.");
      return;
    }
    const requestId = ++refreshCounter.current;
    setModelsLoading(true);
    setModelsError(null);
    try {
      const list = await fetchProviderModels(providerOverride);
      if (requestId !== refreshCounter.current) return;
      setModelCache(saveCachedProviderModels(providerOverride.id, list));
    } catch (err) {
      if (requestId === refreshCounter.current) setModelsError(err instanceof Error ? err.message : String(err));
    } finally {
      if (requestId === refreshCounter.current) setModelsLoading(false);
    }
  }

  useEffect(() => {
    if (!open || view !== "settings" || settingsSection !== "api") return;
    if (!hasConfiguredApiKey(activeProvider)) return;
    if (!cachedEntry || Date.now() - cachedEntry.fetchedAt > 10 * 60 * 1000) {
      void refreshModels(activeProvider);
    }
  }, [open, view, settingsSection, activeProvider.id]);

  function openSettings(section: "api" | "cli" | "general" = usingCli ? "cli" : "api") {
    setSettingsSection(section);
    setSlideDir("to-settings");
    setView("settings");
  }

  function backToChat() {
    setSlideDir("to-chat");
    setView("chat");
  }

  function copyText(id: string, text: string) {
    if (!navigator.clipboard?.writeText) {
      setProfileError("Clipboard is unavailable on this device.");
      return;
    }
    void navigator.clipboard.writeText(text).then(() => {
      setProfileError("");
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    }).catch(() => setProfileError("Could not copy to the clipboard."));
  }

  function updateProvider(id: ByokProviderId, patch: Partial<AiControlConfig["providers"][ByokProviderId]>) {
    const current = activeConfigRef.current;
    const nextProvider = { ...current.providers[id], ...patch };
    const nextConfig: AiControlConfig = {
      ...current,
      providers: {
        ...current.providers,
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
    const id = activeProvider.id;
    const trimmed = keyDraft.trim();
    try {
      await persistProviderApiKey(id, trimmed);
      if (!Object.hasOwn(activeConfigRef.current.providers, id)) return;
      const updated = updateProvider(id, { apiKey: trimmed });
      if (activeConfigRef.current.activeProvider === id) {
        setTestState({ status: "idle" });
        if (trimmed) await refreshModels(updated);
      }
    } catch (err) {
      setTestState({ status: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }

  async function removeApiKey() {
    const id = activeProvider.id;
    try {
      await persistProviderApiKey(id, "");
      if (!Object.hasOwn(activeConfigRef.current.providers, id)) return;
      updateProvider(id, { apiKey: "" });
      if (activeConfigRef.current.activeProvider === id) {
        setKeyDraft("");
        setTestState({ status: "idle" });
        setModelsError(null);
      }
    } catch (err) {
      setTestState({ status: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }

  async function runConnectionTest() {
    const requestId = ++refreshCounter.current;
    setTestState({ status: "testing" });
    setModelsLoading(true);
    setModelsError(null);
    try {
      const target = { ...activeProvider, apiKey: keyDraft.trim() || activeProvider.apiKey };
      const { models } = await testProviderConnection(target);
      if (requestId !== refreshCounter.current) return;
      setModelCache(saveCachedProviderModels(target.id, models));
      setTestState({ status: "ok", message: `Connected (${models.length} models)` });
    } catch (err) {
      if (requestId !== refreshCounter.current) return;
      const msg = err instanceof Error ? err.message : String(err);
      setTestState({ status: "error", message: msg });
      setModelsError(msg);
    } finally {
      if (requestId === refreshCounter.current) setModelsLoading(false);
    }
  }

  function selectRoute(route: "api" | "cli") {
    if (busy) return;
    onChangeConfig({ ...config, route });
    if (view === "image") backToChat();
    setSettingsSection(route);
  }

  function newProvider() {
    setProfileError("");
    setProviderEditor({ draft: { name: "", protocol: "openai", baseUrl: "", model: "", noKeyRequired: false } });
  }

  function editProvider() {
    setProfileError("");
    setProviderEditor({
      id: activeProvider.id,
      draft: {
        name: activeProvider.name,
        protocol: activeProvider.protocol ?? "openai",
        baseUrl: activeProvider.baseUrl,
        model: activeProvider.model,
        noKeyRequired: activeProvider.noKeyRequired === true,
      },
    });
  }

  function patchProviderDraft(patch: Partial<ProviderProfileDraft>) {
    setProviderEditor((current) => current ? { ...current, draft: { ...current.draft, ...patch } } : current);
  }

  async function saveProviderProfile() {
    if (!providerEditor || profileSaving || busy) return;
    setProfileError("");
    setProfileSaving(true);
    try {
      const draft = validateProviderProfileDraft(providerEditor.draft);
      const id = providerEditor.id ?? customProviderId();
      const existing = activeConfigRef.current.providers[id];
      const changesConnection = !!existing && (existing.baseUrl !== draft.baseUrl || existing.protocol !== draft.protocol);
      if (changesConnection) {
        await persistProviderApiKey(id, "");
        ++refreshCounter.current;
        setModelsLoading(false);
        setModelsError(null);
        setTestState({ status: "idle" });
        setModelCache(removeCachedProviderModels(id));
      }
      const current = activeConfigRef.current;
      onChangeConfig({
        ...current, activeProvider: id, route: "api",
        providers: {
          ...current.providers,
          [id]: { ...draft, id, enabled: true, apiKey: changesConnection ? "" : existing?.apiKey ?? "",
            imageModel: changesConnection ? "" : existing?.imageModel },
        },
      });
      setProviderEditor(null);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    } finally {
      setProfileSaving(false);
    }
  }

  async function removeProviderProfile() {
    if (!isCustomProviderId(activeProvider.id) || profileSaving || busy) return;
    const id = activeProvider.id;
    setProfileSaving(true);
    setProfileError("");
    try {
      await persistProviderApiKey(id, "");
      setModelCache(removeCachedProviderModels(id));
      const current = activeConfigRef.current;
      const providers = { ...current.providers };
      delete providers[id];
      onChangeConfig({ ...current, providers, activeProvider: "gemini",
        activeImageProvider: current.activeImageProvider === id ? "gemini" : current.activeImageProvider });
      setProviderEditor(null);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    } finally {
      setProfileSaving(false);
    }
  }

  function editAgentProfile(draft?: CliProfileDraft, id?: CodingAgentId) {
    setProfileError("");
    setAgentEditor({
      id, name: draft?.name ?? "", command: draft?.command ?? "",
      argsText: JSON.stringify(draft?.args ?? []), description: draft?.description ?? "",
    });
  }

  function saveAgentProfile() {
    if (!agentEditor || busy) return;
    setProfileError("");
    try {
      let args: unknown;
      try { args = JSON.parse(agentEditor.argsText || "[]"); }
      catch { throw new Error('Arguments must be a JSON array, such as ["--profile", "local"].'); }
      const draft = validateCliProfileDraft({ ...agentEditor, args });
      const id = agentEditor.id ?? customAgentId();
      const current = activeConfigRef.current;
      const existing = current.agents[id];
      onChangeConfig({
        ...current, activeAgent: id,
        agents: {
          ...current.agents,
          [id]: {
            ...draft, id, enabled: existing?.enabled ?? true, autoApproveEdits: false,
            permissions: existing?.permissions ?? { editTimeline: false, colorGrade: false, generateAssets: false, exportProject: false },
          },
        },
      });
      setAgentEditor(null);
      onDismissCliProfile?.();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    }
  }

  async function downloadBridge() {
    if (bridgeSaving) return;
    setBridgeSaving(true);
    setBridgeFeedback(null);
    try {
      if (desktop) {
        const path = await saveAiBridgeScript();
        if (path) {
          setBridgeScriptPath(path);
          setBridgeFeedback({ text: "Bridge script saved. Its path is filled in below." });
        } else {
          setBridgeFeedback({ text: "Save canceled. No file was written." });
        }
        return;
      }
      const url = URL.createObjectURL(new Blob([cliBridgeSource], { type: "text/javascript" }));
      const a = document.createElement("a");
      try {
        a.href = url;
        a.download = "cutlane-ai-cli.mjs";
        document.body.append(a);
        a.click();
        setBridgeFeedback({ text: "Check your browser downloads, then enter the saved file’s path below." });
      } finally {
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setBridgeFeedback({
        error: true,
        text: `Could not save the bridge script. ${error instanceof Error ? error.message : String(error)}`,
      });
    } finally {
      setBridgeSaving(false);
    }
  }

  function removeAgentProfile() {
    if (!isCustomAgentId(agent.id) || busy) return;
    const agents = { ...config.agents };
    delete agents[agent.id];
    onChangeConfig({ ...config, activeAgent: "claude-code", agents });
    setAgentEditor(null);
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
    if (!trimmed || busy || usingCli) return;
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
          {view !== "chat" ? (
            <>
              <button type="button" className="ai-ico-btn" aria-label="Back to chat" onClick={backToChat}>
                <ArrowLeft size={14} />
              </button>
              <strong className="ai-sidebar-title">{view === "image" ? "Image generation" : "AI settings"}</strong>
              <span className="ai-spacer" />
              <button type="button" className="ai-ico-btn" aria-label="Close AI sidebar" onClick={onClose}>
                <X size={14} />
              </button>
            </>
          ) : (
            <>
              <strong className="ai-sidebar-title">
                <Sparkles size={15} className="ai-spark-ico" /> AI Studio
              </strong>
              <span className="ai-spacer" />
              <button type="button" className="ai-ico-btn" title="New chat" aria-label="New chat" disabled={busy} onClick={onNewChat}>
                <Plus size={14} />
              </button>
              <button type="button" className="ai-ico-btn" title="AI settings" aria-label="AI settings" onClick={() => openSettings()}>
                <Settings size={14} />
              </button>
              <button type="button" className="ai-ico-btn" title="Close AI sidebar (Ctrl+Shift+A)" aria-label="Close AI sidebar" onClick={onClose}>
                <X size={14} />
              </button>
            </>
          )}
        </header>

        <div className="ai-connection-toolbar">
          <div className="ai-connection-toggle" role="group" aria-label="Assistant connection">
            <button type="button" aria-pressed={view !== "image" && !usingCli} disabled={busy} onClick={() => selectRoute("api")}><Cable size={13} /> API</button>
            <button type="button" aria-pressed={view !== "image" && usingCli} disabled={busy} onClick={() => selectRoute("cli")}><Terminal size={13} /> CLI bridge</button>
            <button type="button" aria-pressed={view === "image"} onClick={() => setView("image")}><ImagePlus size={13} /> Image</button>
          </div>
          <span className="ai-connection-active" title={activeRouteLabel}>{activeRouteLabel}</span>
        </div>
        {cliProfileDraft && !usingCli && view === "chat" && (
          <div className="ai-connection-review" role="status">
            <span><strong>Agent profile ready to review</strong><small>{cliProfileDraft.name} · Nothing installed or run.</small></span>
            <button type="button" className="ai-subtle-btn" disabled={busy} onClick={() => { editAgentProfile(cliProfileDraft); openSettings("cli"); }}>Review</button>
            <button type="button" className="ai-ico-btn" aria-label="Dismiss proposed agent profile" onClick={onDismissCliProfile}><X size={13} /></button>
          </div>
        )}

        {view === "image" ? (
          open && <AiImagePanel config={config} onChangeConfig={onChangeConfig} importImage={onImportImage} chatBusy={busy} />
        ) : view === "chat" ? (
          <div className={`ai-view-pane${slideDir === "to-chat" ? " slide-in-left" : ""}`}>
            {usingCli ? (
              <div className="ai-cli-landing">
                <div className="ai-connection-symbol"><Terminal size={20} /></div>
                <strong>{agent.name}</strong>
                <p>This profile connects an external coding agent to a saved Cutlane project over MCP. Cutlane does not launch the agent or send chat messages to it.</p>
                <button type="button" className="ai-primary-btn" onClick={() => openSettings("cli")}>Configure bridge</button>
              </div>
            ) : <>
            <div ref={chatScrollRef} className="ai-chat-body ai-stagger-2">
              {turns.length === 0 ? (
                <div className="ai-studio-welcome">
                  <span className="ai-studio-emblem"><Sparkles size={21} /></span>
                  <span className="ai-studio-kicker">CUTLANE STUDIO</span>
                  <h2>What are we editing?</h2>
                  <p>Ask about the timeline, make an edit, or create media. Recent messages stay with this project.</p>
                  {!activeProvider.model && (
                    <button type="button" className="ai-studio-connect" onClick={() => openSettings("api")}>
                      {showNoKeyHero ? "Connect a model" : "Choose a model"} <ChevronRight size={13} />
                    </button>
                  )}
                  <div className="ai-studio-starters">
                    {STARTERS.map(({ title, detail, prompt: command, Icon }) => (
                      <button type="button" key={title} className="ai-starter" disabled={busy}
                        onClick={() => setPrompt(command)}>
                        <span className="ai-starter-icon"><Icon size={15} /></span>
                        <span><strong>{title}</strong><small>{detail}</small></span>
                        <ChevronRight size={14} className="ai-starter-arrow" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                turns.map((turn, index) => {
                  const thinking = busy && index === turns.length - 1 && !turn.reply && !turn.error;
                  const stepCount = turn.steps.length;
                  return (
                  <div key={turn.id} className="ai-turn">
                    <div className="ai-bubble-user">{turn.prompt}</div>
                    {(thinking || (config.showToolTrace && stepCount > 0)) && (
                      <details className="ai-tool-disclosure">
                        <summary>
                          {thinking ? <span className="ai-step-spinner" aria-hidden="true" /> : <ListChecks size={14} />}
                          <span>{thinking ? "Thinking" : "Tool activity"}</span>
                          {stepCount > 0 && <small>{stepCount} {stepCount === 1 ? "step" : "steps"}</small>}
                          <ChevronDown className="ai-tool-chevron" size={13} />
                        </summary>
                        {thinking && !stepCount && <div className="ai-step-placeholder">Planning the next step…</div>}
                        {stepCount > 0 && (
                          <div className="ai-step-list">
                            {turn.steps.map((step) => {
                              const isExpanded = Boolean(expandedStepIds[step.id]);
                              return (
                                <div key={step.id} className="ai-step-item">
                                  <button type="button" className="ai-step-row" aria-expanded={isExpanded}
                                    onClick={() => setExpandedStepIds((prev) => ({ ...prev, [step.id]: !prev[step.id] }))}>
                                    <span className="ai-step-label" title={step.output}>{step.output || toolLabel(step.tool)}</span>
                                    <StepTick status={step.status} />
                                  </button>
                                  {isExpanded && <pre className="ai-step-json">{step.output || toolLabel(step.tool)}</pre>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </details>
                    )}
                    {(turn.error || turn.reply) && (
                    <div className={`ai-bubble-reply${turn.error ? " is-error" : ""}`}>
                      <div className="ai-final-meta">
                        <span>{turn.error ? "Couldn’t finish" : "Final answer"}</span>
                        <small title={turn.source}>{turn.source}</small>
                      </div>
                      {turn.error
                        ? <div className="ai-reply-text" role="alert">{turn.error}</div>
                        : <div className="ai-reply-text ai-markdown" role="status">
                            <AiReplyMarkdown text={turn.reply} allowExternalLinks={!desktop} />
                          </div>}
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
                    )}
                  </div>
                  );
                })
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
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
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
                    onClick={() => openSettings()}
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
            </>}
          </div>
        ) : (
          <div className={`ai-settings-body ai-view-pane${slideDir === "to-settings" ? " slide-in-right" : ""}`}>
            <div className="ai-connection-settings-tabs" role="group" aria-label="AI settings sections">
              {([["api", "API providers"], ["cli", "Coding agents"], ["general", "General"]] as const).map(([id, label]) => (
                <button type="button" key={id} aria-pressed={settingsSection === id} onClick={() => { setSettingsSection(id); setProfileError(""); }}>{label}</button>
              ))}
            </div>
            {profileError && <p className="ai-profile-error" role="alert">{profileError}</p>}

            {settingsSection === "api" && <>
            <div className="ai-setting-group">
              <div className="ai-field-label-row">
                <label htmlFor="ai-provider-select">API provider</label>
                <button type="button" className="ai-link-btn" disabled={busy || profileSaving} onClick={newProvider}><Plus size={13} /> Custom provider</button>
              </div>
              <Select
                id="ai-provider-select"
                className="ai-select"
                aria-label="Provider"
                value={config.activeProvider}
                disabled={busy || profileSaving}
                onChange={(value) => {
                  setProviderEditor(null);
                  const nextId = value as ByokProviderId;
                  onChangeConfig({ ...config, activeProvider: nextId });
                }}
              >
                {(Object.keys(config.providers) as ByokProviderId[]).filter((id) => id !== "custom" || id === config.activeProvider || !!config.providers[id].model || !!config.providers[id].apiKey).map((id) => (
                  <option key={id} value={id}>
                    {config.providers[id].name}
                  </option>
                ))}
              </Select>
            </div>

            {(isCustomProviderId(activeProvider.id) || activeProvider.id === "custom") && !providerEditor && (
              <div className="ai-connection-record">
                <div><strong>{activeProvider.protocol === "anthropic" ? "Anthropic-compatible" : "OpenAI-compatible"}</strong><small title={activeProvider.baseUrl}>{activeProvider.baseUrl}</small></div>
                <button type="button" className="ai-subtle-btn" disabled={busy || profileSaving} onClick={editProvider}>Edit</button>
                {isCustomProviderId(activeProvider.id) && <button type="button" className="ai-ico-btn" title="Remove provider and its saved key" aria-label="Remove custom provider" disabled={busy || profileSaving} onClick={() => void removeProviderProfile()}><Trash2 size={13} /></button>}
              </div>
            )}

            {providerEditor && (
              <div className="ai-profile-editor" aria-label="Custom API provider form">
                <strong>{providerEditor.id ? "Edit API profile" : "New API profile"}</strong>
                <label>Provider name<input className="ai-input" value={providerEditor.draft.name} maxLength={60} placeholder="My gateway" onChange={(e) => patchProviderDraft({ name: e.currentTarget.value })} /></label>
                <label>Compatibility
                  <Select className="ai-select" aria-label="API compatibility" value={providerEditor.draft.protocol} onChange={(protocol) => patchProviderDraft({ protocol: protocol as ProviderProfileDraft["protocol"] })}>
                    <option value="openai">OpenAI Chat Completions</option>
                    <option value="anthropic">Anthropic Messages</option>
                  </Select>
                </label>
                <label>Base API URL<input className="ai-input" type="url" value={providerEditor.draft.baseUrl} maxLength={500} placeholder="https://api.example.com/v1" onChange={(e) => patchProviderDraft({ baseUrl: e.currentTarget.value })} /></label>
                <label>Model ID (optional)<input className="ai-input" value={providerEditor.draft.model} maxLength={128} placeholder="Enter a model ID or load the list later" onChange={(e) => patchProviderDraft({ model: e.currentTarget.value })} /></label>
                <label className="ai-switch-row compact"><span>Endpoint does not require a key</span><input type="checkbox" checked={providerEditor.draft.noKeyRequired} onChange={(e) => patchProviderDraft({ noKeyRequired: e.currentTarget.checked })} /></label>
                <small>Only choose an endpoint you trust. Cutlane sends your editing prompt and project summary there. Changing the URL or protocol clears the previous key.</small>
                <div className="ai-copy-row">
                  <button type="button" className="ai-primary-btn" disabled={busy || profileSaving} onClick={() => void saveProviderProfile()}>Save provider</button>
                  <button type="button" className="ai-subtle-btn" disabled={profileSaving} onClick={() => { setProviderEditor(null); setProfileError(""); }}>Cancel</button>
                </div>
              </div>
            )}

            {!providerEditor && <>
            {activeProvider.id !== "ollama" && (
              <div className="ai-setting-group">
                <div className="ai-field-label-row">
                  <label htmlFor="ai-key-input">API key</label>
                  {activeProvider.apiKey.trim() && <span className="ai-saved-badge">{desktop ? "Saved" : "Session only"}</span>}
                </div>
                <div className="ai-key-row">
                  <input
                    id="ai-key-input"
                    type="password"
                    className="ai-input"
                    value={keyDraft}
                    placeholder={desktop ? "Paste key (Windows Credential Manager)" : "Paste key (session only)"}
                    onChange={(e) => setKeyDraft(e.currentTarget.value)}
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

              {(activeProvider.id === "custom" || isCustomProviderId(activeProvider.id)) && (
                <div className="ai-custom-model-row">
                  <input
                    type="text"
                    className="ai-input"
                    value={activeProvider.model}
                    placeholder="Or type custom model ID…"
                    aria-label="Manual model ID"
                    maxLength={128}
                    disabled={busy}
                    onChange={(e) => updateProvider(activeProvider.id, { model: e.currentTarget.value })}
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

            </>}
            </>}

            {settingsSection === "general" && <>
            <label className="ai-switch-row">
              <span>Lock window while AI works</span>
              <input
                type="checkbox"
                checked={config.blockAppWhileWorking}
                onChange={(e) => onChangeConfig({ ...config, blockAppWhileWorking: e.currentTarget.checked })}
              />
            </label>

            </>}

            {settingsSection === "cli" && (
              <div className="ai-cli-settings">
                <div className="ai-field-label-row">
                  <label>Coding agent</label>
                  <button type="button" className="ai-link-btn" disabled={busy} onClick={() => editAgentProfile()}><Plus size={13} /> Custom agent</button>
                </div>
                <p className="ai-connection-note">Runs in your own terminal and reads saved .cutlane projects. Cutlane does not run these commands.</p>
                {cliProfileDraft && !agentEditor && <button type="button" className="ai-subtle-btn" onClick={() => editAgentProfile(cliProfileDraft)}>Review {cliProfileDraft.name}</button>}
                <Select
                  className="ai-select"
                  aria-label="Coding agent"
                  value={selectedAgent}
                  disabled={busy}
                  onChange={(value) => { setAgentEditor(null); onChangeConfig({ ...config, activeAgent: value as CodingAgentId }); }}
                >
                  {(Object.keys(config.agents) as CodingAgentId[]).filter((id) => id !== "custom-agent" || id === selectedAgent).map((id) => (
                    <option key={id} value={id}>
                      {config.agents[id].name}
                    </option>
                  ))}
                </Select>

                {isCustomAgentId(agent.id) && !agentEditor && (
                  <div className="ai-connection-record">
                    <div><strong>{agent.command}</strong><small>{agent.description || "Custom local executable"}</small></div>
                    <button type="button" className="ai-subtle-btn" disabled={busy} onClick={() => editAgentProfile(validateCliProfileDraft(agent), agent.id)}>Edit</button>
                    <button type="button" className="ai-ico-btn" aria-label="Remove custom coding agent" disabled={busy} onClick={removeAgentProfile}><Trash2 size={13} /></button>
                  </div>
                )}
                {agentEditor && (
                  <div className="ai-profile-editor" aria-label="Custom coding agent form">
                    <strong>{agentEditor.id ? "Edit agent profile" : "Review new agent profile"}</strong>
                    <label>Agent name<input className="ai-input" value={agentEditor.name} maxLength={60} onChange={(e) => setAgentEditor({ ...agentEditor, name: e.currentTarget.value })} /></label>
                    <label>Executable<input className="ai-input" value={agentEditor.command} maxLength={260} placeholder="opencode or C:/tools/agent.exe" onChange={(e) => setAgentEditor({ ...agentEditor, command: e.currentTarget.value })} /></label>
                    <label>Arguments (JSON array)<input className="ai-input" value={agentEditor.argsText} maxLength={6000} placeholder='["--profile", "local"]' onChange={(e) => setAgentEditor({ ...agentEditor, argsText: e.currentTarget.value })} /></label>
                    <label>Description (optional)<input className="ai-input" value={agentEditor.description} maxLength={180} onChange={(e) => setAgentEditor({ ...agentEditor, description: e.currentTarget.value })} /></label>
                    <small>Do not store API keys or passwords here. Saving only adds the profile to this list; it does not execute anything.</small>
                    <div className="ai-copy-row">
                      <button type="button" className="ai-primary-btn" disabled={busy} onClick={saveAgentProfile}>Save coding agent</button>
                      <button type="button" className="ai-subtle-btn" onClick={() => { setAgentEditor(null); setProfileError(""); }}>Cancel</button>
                    </div>
                  </div>
                )}

                <div className="ai-connection-command" aria-label="Selected agent executable"><code>{JSON.stringify({ command: agent.command, args: agent.args ?? [] })}</code></div>
                <label className="ai-switch-row compact">
                  <span>Enable bridge config export</span>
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

                <div className="ai-connection-record ai-connection-help">
                  <div><strong>Cutlane MCP bridge</strong><small>Requires Node.js. Save the bridge script, then use the project-scoped JSON to configure your agent. Reopen the project after external edits.{!projectPath && " Save the current project first."}</small></div>
                </div>
                {bridgeFeedback && <p className="ai-connection-note" role={bridgeFeedback.error ? "alert" : "status"}>{bridgeFeedback.text}</p>}
                <label className="ai-bridge-path">Bridge script path
                  <input className="ai-input" value={bridgeScriptPath} placeholder="C:/path/to/cutlane-ai-cli.mjs" onChange={(e) => setBridgeScriptPath(e.currentTarget.value)} />
                </label>
                <div className="ai-copy-row">
                  <button type="button" className="ai-subtle-btn" disabled={bridgeSaving} onClick={() => void downloadBridge()}>
                    <Download size={12} /> {bridgeSaving ? "Saving…" : "Save bridge script"}
                  </button>
                  <button type="button" className="ai-subtle-btn" disabled={!agent.enabled} onClick={() => copyText("cli", buildAgentCliSnippet(agent, projectPath))}>
                    {copiedId === "cli" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy example
                  </button>
                  <button type="button" className="ai-subtle-btn" disabled={!agent.enabled || !projectPath} title={!projectPath ? "Save the current project first" : undefined} onClick={() => copyText("mcp", buildAgentMcpJson(agent, bridgeScriptPath.trim() || "C:/path/to/cutlane-ai-cli.mjs", projectPath))}>
                    {copiedId === "mcp" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy MCP JSON
                  </button>
                </div>
              </div>
            )}

            {settingsSection === "general" &&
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
            </details>}
          </div>
        )}
      </div>
    </aside>
  );
}
