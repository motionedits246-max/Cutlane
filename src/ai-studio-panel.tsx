import {
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  LoaderCircle,
  Play,
  ShieldAlert,
  Sparkles,
  Square,
  Terminal,
  Undo2,
  Wrench,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  buildAgentCliSnippet,
  buildAgentMcpJson,
  hasConfiguredApiKey,
  persistProviderApiKey,
  type AiControlConfig,
  type ByokProviderId,
  type CodingAgentId,
} from "./ai-providers";
import { CUTLANE_AI_TOOLS, type AiToolExecutionLog } from "./ai-agent-tools";
import { desktop } from "./desktop";
import "./ai-studio.css";

type AiTab = "edit" | "byok" | "agents" | "tools";

const QUICK_RECIPES = [
  {
    label: "Kodak 2383 Resolve Tree + Zoom",
    prompt: "Build a 4-node DaVinci Resolve Kodak 2383 film grade and add a smooth zoom keyframe",
  },
  {
    label: "Generate Animated Intro Video (Code)",
    prompt: "Generate an animated neon aurora intro video via code and add a title \"CUTLANE STUDIO\"",
  },
  {
    label: "Generate Cinema Plate Image (Code)",
    prompt: "Generate a cinematic studio backdrop image via code and apply a 35mm Resolve look",
  },
  {
    label: "Teal & Orange + 1.5x Speed",
    prompt: "Apply Teal & Orange Resolve film look and set clip speed to 1.5x",
  },
];

export function AiWorkingBlocker({
  active,
  providerLabel,
  summary,
  logs,
  onStop,
}: {
  active: boolean;
  providerLabel: string;
  summary: string;
  logs: AiToolExecutionLog[];
  onStop: () => void;
}) {
  if (!active) return null;
  const recent = logs.slice(-6);
  return (
    <div
      className="ai-blocker-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-label="Cutlane AI is editing your project"
    >
      <div className="ai-blocker-card">
        <div className="ai-blocker-head">
          <span className="ai-blocker-spinner" aria-hidden="true">
            <LoaderCircle size={20} className="spin" />
          </span>
          <div>
            <h3>Cutlane AI is working…</h3>
            <small>{providerLabel} — App controls locked while edits run (you can still use other apps)</small>
          </div>
          <button type="button" className="ai-stop-btn" onClick={onStop}>
            <Square size={13} /> Stop AI
          </button>
        </div>
        {summary && <p className="ai-blocker-summary">{summary}</p>}
        <div className="ai-trace-list">
          {recent.map((entry) => (
            <div key={entry.id} className={`ai-trace-row status-${entry.status}`}>
              <span className="ai-trace-icon">
                {entry.status === "running" ? (
                  <LoaderCircle size={13} className="spin" />
                ) : entry.status === "done" ? (
                  <CheckCircle2 size={13} />
                ) : (
                  <ShieldAlert size={13} />
                )}
              </span>
              <div className="ai-trace-body">
                <code>{entry.tool}</code>
                <span>{entry.output || entry.reason || JSON.stringify(entry.args)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AiStudioModal({
  open,
  onClose,
  config,
  onChangeConfig,
  logs,
  busy,
  projectPath,
  onRunPrompt,
  onRunSingleTool,
  onUndoLast,
  onClearLogs,
}: {
  open: boolean;
  onClose: () => void;
  config: AiControlConfig;
  onChangeConfig: (next: AiControlConfig) => void;
  logs: AiToolExecutionLog[];
  busy: boolean;
  projectPath?: string | null;
  onRunPrompt: (prompt: string) => void;
  onRunSingleTool: (tool: string, args: Record<string, unknown>) => void;
  onUndoLast: () => void;
  onClearLogs: () => void;
}) {
  const [tab, setTab] = useState<AiTab>("edit");
  const [prompt, setPrompt] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const activeProvider = config.providers[config.activeProvider];
  const providerHasKey = hasConfiguredApiKey(activeProvider);
  const selectedAgent: CodingAgentId = config.activeAgent in config.agents ? config.activeAgent : "claude-code";
  const agent = config.agents[selectedAgent];

  function copyText(id: string, text: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  }

  function updateProvider(id: ByokProviderId, patch: Partial<AiControlConfig["providers"][ByokProviderId]>) {
    if (patch.apiKey !== undefined) {
      void persistProviderApiKey(id, patch.apiKey);
    }
    onChangeConfig({
      ...config,
      providers: {
        ...config.providers,
        [id]: { ...config.providers[id], ...patch },
      },
    });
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

  return (
    <div className="cutlane-modal-backdrop ai-studio-backdrop" role="dialog" aria-modal="true" aria-label="Cutlane AI Studio & Control Center" onClick={onClose}>
      <div className="ai-studio-modal" onClick={(e) => e.stopPropagation()}>
        <header className="ai-studio-header">
          <div className="ai-studio-title">
            <Bot size={18} />
            <div>
              <h2>Cutlane AI Studio &amp; Control</h2>
              <small>
                {providerHasKey
                  ? `Active BYOK: ${activeProvider.name} (${activeProvider.model})`
                  : `No key — ${activeProvider.name} (Offline Local Planner)`}
              </small>
            </div>
          </div>
          <div className="ai-studio-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "edit"} className={tab === "edit" ? "active" : ""} onClick={() => setTab("edit")}>
              <Sparkles size={13} /> AI Edit &amp; Log
            </button>
            <button type="button" role="tab" aria-selected={tab === "byok"} className={tab === "byok" ? "active" : ""} onClick={() => setTab("byok")}>
              <KeyRound size={13} /> BYOK Providers
            </button>
            <button type="button" role="tab" aria-selected={tab === "agents"} className={tab === "agents" ? "active" : ""} onClick={() => setTab("agents")}>
              <Terminal size={13} /> Coding Agents (CLI)
            </button>
            <button type="button" role="tab" aria-selected={tab === "tools"} className={tab === "tools" ? "active" : ""} onClick={() => setTab("tools")}>
              <Wrench size={13} /> Tools ({CUTLANE_AI_TOOLS.length})
            </button>
          </div>
          <button type="button" className="icon-button" aria-label="Close AI Studio" onClick={onClose}>
            <X size={15} />
          </button>
        </header>

        <div className="ai-studio-body">
          {tab === "edit" && (
            <div className="ai-edit-pane">
              <div className="ai-prompt-box">
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.currentTarget.value)}
                  placeholder="Describe any edit, DaVinci Resolve grade, keyframe animation, or code-generated image/video asset…"
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && prompt.trim() && !busy) {
                      onRunPrompt(prompt.trim());
                    }
                  }}
                />
                <div className="ai-prompt-actions">
                  <label className="ai-toggle-inline">
                    <input
                      type="checkbox"
                      checked={config.blockAppWhileWorking}
                      onChange={(e) => onChangeConfig({ ...config, blockAppWhileWorking: e.currentTarget.checked })}
                    />
                    Lock Cutlane window while AI works
                  </label>
                  <div className="ai-prompt-buttons">
                    <button type="button" className="subtle" onClick={onUndoLast} disabled={busy}>
                      <Undo2 size={13} /> Undo AI Edit
                    </button>
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || !prompt.trim()}
                      onClick={() => onRunPrompt(prompt.trim())}
                    >
                      <Play size={13} /> Run AI Edit
                    </button>
                  </div>
                </div>
              </div>

              <div className="ai-recipes">
                {QUICK_RECIPES.map((recipe) => (
                  <button
                    key={recipe.label}
                    type="button"
                    className="ai-recipe-chip"
                    disabled={busy}
                    onClick={() => {
                      setPrompt(recipe.prompt);
                      onRunPrompt(recipe.prompt);
                    }}
                  >
                    <Sparkles size={12} /> {recipe.label}
                  </button>
                ))}
              </div>

              <div className="ai-log-section">
                <div className="ai-log-head">
                  <strong>Live AI Activity Log ({logs.length})</strong>
                  {logs.length > 0 && (
                    <button type="button" className="subtle" onClick={onClearLogs}>Clear log</button>
                  )}
                </div>
                {logs.length === 0 ? (
                  <p className="ai-empty-note">
                    Every tool call executed by your BYOK model or coding agent appears here with exact arguments and results.
                  </p>
                ) : (
                  <div className="ai-trace-list full">
                    {[...logs].reverse().map((entry) => (
                      <div key={entry.id} className={`ai-trace-row status-${entry.status}`}>
                        <span className="ai-trace-icon">
                          {entry.status === "running" ? (
                            <LoaderCircle size={13} className="spin" />
                          ) : entry.status === "done" ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <ShieldAlert size={13} />
                          )}
                        </span>
                        <div className="ai-trace-body">
                          <div className="ai-trace-top">
                            <code>{entry.tool}</code>
                            <small>{new Date(entry.startedAt).toLocaleTimeString()}</small>
                          </div>
                          <span>{entry.output || entry.reason}</span>
                          <code className="ai-trace-args">{JSON.stringify(entry.args)}</code>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "byok" && (
            <div className="ai-byok-grid">
              {(Object.keys(config.providers) as ByokProviderId[]).map((id) => {
                const p = config.providers[id];
                const isActive = config.activeProvider === id;
                const configured = hasConfiguredApiKey(p);
                return (
                  <div key={id} className={`ai-provider-card${isActive ? " is-active" : ""}`}>
                    <div className="ai-provider-head">
                      <div>
                        <strong>{p.name}</strong>
                        <small style={{ display: "block", opacity: 0.72 }}>
                          {id === "ollama" ? "Local server" : configured ? "Key configured" : "No key"}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={isActive ? "primary" : "subtle"}
                        onClick={() => onChangeConfig({ ...config, activeProvider: id })}
                      >
                        {isActive ? (configured ? "Active" : "Active (No key)") : "Use Provider"}
                      </button>
                    </div>
                    <label className="ai-field">
                      <span>
                        API Key{" "}
                        {id === "ollama"
                          ? "(not required for local)"
                          : desktop
                            ? "(stored in Windows Credential Manager)"
                            : "(session-only, never in localStorage)"}
                      </span>
                      <input
                        type="password"
                        value={p.apiKey}
                        placeholder={id === "ollama" ? "Not required" : "Paste API key…"}
                        onChange={(e) => updateProvider(id, { apiKey: e.currentTarget.value })}
                      />
                    </label>
                    <label className="ai-field">
                      <span>Model</span>
                      <input
                        type="text"
                        list={`models-${id}`}
                        value={p.model}
                        onChange={(e) => updateProvider(id, { model: e.currentTarget.value })}
                      />
                      <datalist id={`models-${id}`}>
                        {p.models.map((m) => <option key={m} value={m} />)}
                      </datalist>
                    </label>
                    <label className="ai-field">
                      <span>Base URL</span>
                      <input
                        type="text"
                        value={p.baseUrl}
                        onChange={(e) => updateProvider(id, { baseUrl: e.currentTarget.value })}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "agents" && (
            <div className="ai-agents-layout">
              <div className="ai-agents-list">
                {(Object.keys(config.agents) as CodingAgentId[]).map((id) => {
                  const item = config.agents[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`ai-agent-item${selectedAgent === id ? " is-active" : ""}`}
                      onClick={() => onChangeConfig({ ...config, activeAgent: id })}
                    >
                      <strong>{item.name}</strong>
                      <small><code>{item.command}</code> • {item.enabled ? "Enabled" : "Disabled"}</small>
                    </button>
                  );
                })}
              </div>
              <div className="ai-agent-detail">
                <div className="ai-provider-head">
                  <div>
                    <h3>{agent.name}</h3>
                    <small>{agent.description}</small>
                  </div>
                  <label className="ai-toggle-inline">
                    <input
                      type="checkbox"
                      checked={agent.enabled}
                      onChange={(e) => updateAgent(agent.id, { enabled: e.currentTarget.checked })}
                    />
                    Enabled
                  </label>
                </div>

                <label className="ai-field">
                  <span>CLI Command</span>
                  <input
                    type="text"
                    value={agent.command}
                    onChange={(e) => updateAgent(agent.id, { command: e.currentTarget.value })}
                  />
                </label>

                <div className="ai-perm-grid">
                  {(
                    [
                      ["editTimeline", "Edit Timeline & Keyframes"],
                      ["colorGrade", "DaVinci Resolve Color Grading"],
                      ["generateAssets", "Generate Image & Video Assets"],
                      ["exportProject", "Allow Headless Export"],
                    ] as const
                  ).map(([permKey, label]) => (
                    <label key={permKey} className="ai-toggle-inline">
                      <input
                        type="checkbox"
                        checked={agent.permissions[permKey]}
                        onChange={(e) =>
                          updateAgent(agent.id, {
                            permissions: { ...agent.permissions, [permKey]: e.currentTarget.checked },
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>

                <div className="ai-code-block">
                  <div className="ai-code-head">
                    <span>Headless CLI Bridge (No GUI Needed)</span>
                    <button
                      type="button"
                      className="subtle"
                      onClick={() => copyText("cli", buildAgentCliSnippet(agent, projectPath))}
                    >
                      {copiedId === "cli" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy CLI
                    </button>
                  </div>
                  <pre>{buildAgentCliSnippet(agent, projectPath)}</pre>
                </div>

                <div className="ai-code-block">
                  <div className="ai-code-head">
                    <span>MCP / Agent Config JSON ({agent.name})</span>
                    <button
                      type="button"
                      className="subtle"
                      onClick={() => copyText("mcp", buildAgentMcpJson(agent))}
                    >
                      {copiedId === "mcp" ? <Check size={12} /> : <ClipboardCopy size={12} />} Copy JSON
                    </button>
                  </div>
                  <pre>{buildAgentMcpJson(agent)}</pre>
                </div>
              </div>
            </div>
          )}

          {tab === "tools" && (
            <div className="ai-tools-catalog">
              {CUTLANE_AI_TOOLS.map((t) => (
                <div key={t.name} className="ai-tool-card">
                  <div className="ai-tool-head">
                    <div>
                      <code>{t.name}</code>
                      <span className="ai-tool-cat">{t.category}</span>
                    </div>
                    <button
                      type="button"
                      className="subtle"
                      disabled={busy}
                      onClick={() => onRunSingleTool(t.name, t.exampleArgs)}
                    >
                      <Play size={12} /> Run
                    </button>
                  </div>
                  <p>{t.description}</p>
                  <code className="ai-tool-params">Args: {t.parameters}</code>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
