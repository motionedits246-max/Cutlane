import { aiHttpPost, desktop, getAiApiKey, setAiApiKey } from "./desktop";

export type ByokProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "openrouter"
  | "ollama"
  | "custom";

export type CodingAgentId =
  | "pi"
  | "claude-code"
  | "agy"
  | "cline"
  | "codex"
  | "custom-agent";

export interface ByokProviderConfig {
  id: ByokProviderId;
  name: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  imageModel?: string;
  videoModel?: string;
  enabled: boolean;
  models: string[];
}

export interface AgentPermissions {
  editTimeline: boolean;
  colorGrade: boolean;
  generateAssets: boolean;
  exportProject: boolean;
}

export interface CodingAgentConfig {
  id: CodingAgentId;
  name: string;
  command: string;
  description: string;
  enabled: boolean;
  autoApproveEdits: boolean;
  permissions: AgentPermissions;
}

export interface AiControlConfig {
  activeProvider: ByokProviderId;
  activeAgent: CodingAgentId;
  providers: Record<ByokProviderId, ByokProviderConfig>;
  agents: Record<CodingAgentId, CodingAgentConfig>;
  blockAppWhileWorking: boolean;
  showToolTrace: boolean;
}

const STORAGE_KEY = "cutlane-ai-control-v1";

export const DEFAULT_AI_CONTROL_CONFIG: AiControlConfig = {
  activeProvider: "gemini",
  activeAgent: "claude-code",
  blockAppWhileWorking: true,
  showToolTrace: true,
  providers: {
    gemini: {
      id: "gemini",
      name: "Google Gemini",
      apiKey: "",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-2.5-flash",
      imageModel: "imagen-3.0-generate-002",
      videoModel: "veo-2.0-generate-001",
      enabled: true,
      models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    },
    openai: {
      id: "openai",
      name: "OpenAI / ChatGPT",
      apiKey: "",
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4.1",
      imageModel: "gpt-image-1",
      videoModel: "sora",
      enabled: true,
      models: ["gpt-4.1", "gpt-4o", "gpt-4o-mini", "o3-mini"],
    },
    anthropic: {
      id: "anthropic",
      name: "Anthropic Claude",
      apiKey: "",
      baseUrl: "https://api.anthropic.com/v1",
      model: "claude-sonnet-4-20250514",
      enabled: true,
      models: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-haiku-latest"],
    },
    openrouter: {
      id: "openrouter",
      name: "OpenRouter",
      apiKey: "",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "google/gemini-2.5-pro",
      enabled: false,
      models: ["google/gemini-2.5-pro", "anthropic/claude-sonnet-4", "openai/gpt-4.1"],
    },
    ollama: {
      id: "ollama",
      name: "Ollama (Local)",
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen2.5-coder:14b",
      enabled: false,
      models: ["qwen2.5-coder:14b", "llama3.3", "deepseek-r1:14b"],
    },
    custom: {
      id: "custom",
      name: "Custom BYOK (OpenAI-Compatible)",
      apiKey: "",
      baseUrl: "https://api.example.com/v1",
      model: "custom-model",
      enabled: false,
      models: ["custom-model"],
    },
  },
  agents: {
    pi: {
      id: "pi",
      name: "Pi Agent",
      command: "pi",
      description: "Lightweight coding agent connected via Cutlane CLI tools",
      enabled: true,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
    "claude-code": {
      id: "claude-code",
      name: "Claude Code",
      command: "claude",
      description: "Anthropic terminal coding agent using Cutlane headless CLI / MCP",
      enabled: true,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
    agy: {
      id: "agy",
      name: "Agy",
      command: "agy",
      description: "Autonomous coding agent wired to Cutlane CLI tool runner",
      enabled: true,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
    cline: {
      id: "cline",
      name: "Cline",
      command: "cline",
      description: "VS Code / CLI autonomous agent with Cutlane tool bridge",
      enabled: true,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
    codex: {
      id: "codex",
      name: "Codex CLI",
      command: "codex",
      description: "OpenAI Codex CLI executing structured Cutlane timeline edits",
      enabled: false,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
    "custom-agent": {
      id: "custom-agent",
      name: "Custom Coding Agent",
      command: "my-agent",
      description: "Any custom CLI agent calling scripts/cutlane-ai-cli.mjs",
      enabled: false,
      autoApproveEdits: false,
      permissions: { editTimeline: true, colorGrade: true, generateAssets: true, exportProject: false },
    },
  },
};

export function hasConfiguredApiKey(provider?: ByokProviderConfig | null): boolean {
  if (!provider) return false;
  if (provider.id === "ollama") return true;
  return provider.apiKey.trim().length > 0;
}

function stripSecretsForStorage(config: AiControlConfig): AiControlConfig {
  const providers = {} as Record<ByokProviderId, ByokProviderConfig>;
  for (const id of Object.keys(config.providers) as ByokProviderId[]) {
    providers[id] = { ...config.providers[id], apiKey: "" };
  }
  return { ...config, providers };
}

export function loadAiControlConfig(): AiControlConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_AI_CONTROL_CONFIG);
    const parsed = JSON.parse(raw) as Partial<AiControlConfig>;
    let hadLegacyKey = false;
    const providers = {} as Record<ByokProviderId, ByokProviderConfig>;
    for (const id of Object.keys(DEFAULT_AI_CONTROL_CONFIG.providers) as ByokProviderId[]) {
      const merged = {
        ...DEFAULT_AI_CONTROL_CONFIG.providers[id],
        ...(parsed.providers?.[id] ?? {}),
      };
      if (merged.apiKey && merged.apiKey.trim().length > 0) hadLegacyKey = true;
      providers[id] = { ...merged, apiKey: "" };
    }
    const agents = {} as Record<CodingAgentId, CodingAgentConfig>;
    for (const id of Object.keys(DEFAULT_AI_CONTROL_CONFIG.agents) as CodingAgentId[]) {
      const savedAgent = parsed.agents?.[id];
      agents[id] = {
        ...DEFAULT_AI_CONTROL_CONFIG.agents[id],
        ...(savedAgent ?? {}),
        permissions: {
          ...DEFAULT_AI_CONTROL_CONFIG.agents[id].permissions,
          ...(savedAgent?.permissions ?? {}),
        },
      };
    }
    const config: AiControlConfig = {
      activeProvider: parsed.activeProvider ?? DEFAULT_AI_CONTROL_CONFIG.activeProvider,
      activeAgent: parsed.activeAgent ?? DEFAULT_AI_CONTROL_CONFIG.activeAgent,
      blockAppWhileWorking: parsed.blockAppWhileWorking ?? true,
      showToolTrace: parsed.showToolTrace ?? true,
      providers,
      agents,
    };
    if (hadLegacyKey) {
      saveAiControlConfig(config);
    }
    return config;
  } catch {
    return structuredClone(DEFAULT_AI_CONTROL_CONFIG);
  }
}

/**
 * Persists non-secret AI settings to localStorage. API keys are stripped and
 * never stored in plain-text localStorage; on desktop they are stored in
 * Windows Credential Manager via persistProviderApiKey().
 */
export function saveAiControlConfig(config: AiControlConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stripSecretsForStorage(config)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function hydrateProviderApiKeys(config: AiControlConfig): Promise<AiControlConfig> {
  if (!desktop) return config;
  const ids = Object.keys(config.providers) as ByokProviderId[];
  const entries = await Promise.all(
    ids.map(async (id) => {
      if (id === "ollama") return [id, ""] as const;
      try {
        const key = await getAiApiKey(id);
        return [id, key] as const;
      } catch {
        return [id, config.providers[id].apiKey] as const;
      }
    }),
  );
  const nextProviders = { ...config.providers };
  for (const [id, key] of entries) {
    if (key) {
      nextProviders[id] = { ...nextProviders[id], apiKey: key };
    }
  }
  return { ...config, providers: nextProviders };
}

export async function persistProviderApiKey(id: ByokProviderId, apiKey: string): Promise<void> {
  if (!desktop || id === "ollama") return;
  await setAiApiKey(id, apiKey.trim());
}

export function buildAgentCliSnippet(agent: CodingAgentConfig, projectPath?: string | null): string {
  const proj = projectPath || "path/to/project.cutlane";
  return [
    `# ${agent.name} — Cutlane Headless CLI Bridge`,
    `# 1) List all callable Cutlane editing tools (JSON schema):`,
    `node scripts/cutlane-ai-cli.mjs --list-tools`,
    ``,
    `# 2) Inspect timeline, clips, keyframes & Resolve grades without GUI:`,
    `node scripts/cutlane-ai-cli.mjs --project "${proj}" --inspect`,
    ``,
    `# 3) Run an edit directly from ${agent.command}:`,
    `node scripts/cutlane-ai-cli.mjs --project "${proj}" --exec color.apply_resolve_tree --args '{"stock":"kodak-2383"}'`,
  ].join("\n");
}

export function buildAgentMcpJson(agent: CodingAgentConfig): string {
  return JSON.stringify(
    {
      mcpServers: {
        cutlane: {
          command: "node",
          args: ["scripts/cutlane-ai-cli.mjs", "--stdio"],
          env: {
            CUTLANE_AGENT: agent.id,
            CUTLANE_ALLOW_TIMELINE: String(agent.permissions.editTimeline),
            CUTLANE_ALLOW_COLOR: String(agent.permissions.colorGrade),
            CUTLANE_ALLOW_ASSETS: String(agent.permissions.generateAssets),
            CUTLANE_ALLOW_EXPORT: String(agent.permissions.exportProject),
          },
        },
      },
    },
    null,
    2,
  );
}

export interface PlannedToolCall {
  tool: string;
  args: Record<string, unknown>;
  reason?: string;
}

async function postProviderJson(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
  signal?: AbortSignal,
): Promise<{ status: number; ok: boolean; body: string }> {
  if (signal?.aborted) throw new Error("Request cancelled.");
  const bodyStr = JSON.stringify(payload);
  if (desktop) {
    const res = await aiHttpPost(url, headers, bodyStr);
    if (signal?.aborted) throw new Error("Request cancelled.");
    return res;
  }
  const res = await fetch(url, {
    method: "POST",
    headers,
    signal,
    body: bodyStr,
  });
  return { status: res.status, ok: res.ok, body: await res.text() };
}

function summarizeHttpError(providerName: string, status: number, body: string): string {
  let detail = "";
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed.error === "string") detail = parsed.error;
    else if (parsed.error?.message) detail = parsed.error.message;
    else if (parsed.message) detail = parsed.message;
  } catch {
    detail = body.slice(0, 180).trim();
  }
  return detail ? `${providerName} HTTP ${status}: ${detail}` : `${providerName} HTTP ${status}`;
}

/**
 * Calls the configured BYOK provider to plan structured tool calls.
 * When a provider key is configured, real HTTP/network/parse errors are surfaced
 * rather than silently falling back to the offline planner.
 */
export async function planAiEdits(
  prompt: string,
  projectSummaryJson: string,
  toolSchemaSummary: string,
  config: AiControlConfig,
  signal?: AbortSignal,
): Promise<{ calls: PlannedToolCall[]; source: string; summary: string }> {
  const provider = config.providers[config.activeProvider];
  const hasKey = hasConfiguredApiKey(provider);

  if (hasKey && provider) {
    const sysPrompt = [
      "You are Cutlane AI Editor. You edit video projects strictly by returning a JSON object:",
      '{"summary":"short description","calls":[{"tool":"tool.name","args":{},"reason":"why"}]}',
      "If the user is just asking a question or greeting you without requesting an edit, return {\"summary\":\"helpful answer\",\"calls\":[]}.",
      "Return ONLY valid JSON with no markdown fences.",
      "Available tools:",
      toolSchemaSummary,
    ].join("\n");

    const userMsg = `Project state JSON:\n${projectSummaryJson}\n\nUser request: ${prompt}`;

    let text = "";
    if (provider.id === "gemini") {
      const url = `${provider.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey.trim())}`;
      const res = await postProviderJson(
        url,
        { "Content-Type": "application/json" },
        {
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents: [{ role: "user", parts: [{ text: userMsg }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        },
        signal,
      );
      if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
      const json = JSON.parse(res.body) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else if (provider.id === "anthropic") {
      const url = `${provider.baseUrl.replace(/\/$/, "")}/messages`;
      const res = await postProviderJson(
        url,
        {
          "Content-Type": "application/json",
          "x-api-key": provider.apiKey.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        {
          model: provider.model,
          max_tokens: 1600,
          system: sysPrompt,
          messages: [{ role: "user", content: userMsg }],
        },
        signal,
      );
      if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
      const json = JSON.parse(res.body) as { content?: { text?: string }[] };
      text = json.content?.[0]?.text ?? "";
    } else {
      const url = `${provider.baseUrl.replace(/\/$/, "")}/chat/completions`;
      const res = await postProviderJson(
        url,
        {
          "Content-Type": "application/json",
          ...(provider.apiKey.trim() ? { Authorization: `Bearer ${provider.apiKey.trim()}` } : {}),
        },
        {
          model: provider.model,
          temperature: 0.2,
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userMsg },
          ],
        },
        signal,
      );
      if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
      const json = JSON.parse(res.body) as { choices?: { message?: { content?: string } }[] };
      text = json.choices?.[0]?.message?.content ?? "";
    }

    const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    if (!cleaned) {
      throw new Error(`${provider.name} returned an empty response.`);
    }
    let parsed: { summary?: string; calls?: PlannedToolCall[] };
    try {
      parsed = JSON.parse(cleaned) as { summary?: string; calls?: PlannedToolCall[] };
    } catch {
      throw new Error(`${provider.name} returned non-JSON output: ${cleaned.slice(0, 140)}`);
    }
    return {
      calls: Array.isArray(parsed.calls) ? parsed.calls : [],
      source: `${provider.name} (${provider.model})`,
      summary: parsed.summary || (parsed.calls?.length ? "Planned edits via BYOK model" : "No edits needed."),
    };
  }

  return {
    ...localHeuristicPlan(prompt),
    source: "No key — Local Offline Planner",
  };
}

export function localHeuristicPlan(prompt: string): { calls: PlannedToolCall[]; summary: string } {
  const q = prompt.toLowerCase();
  const actionCalls: PlannedToolCall[] = [];

  if (/\b(video|intro|b-?roll|animation|motion clip|generate video|animated)\b/.test(q)) {
    const style = q.includes("neon") || q.includes("cyber") ? "neon-grid" : q.includes("wave") ? "aurora-wave" : "cinematic-bars";
    actionCalls.push({
      tool: "assets.generate_video_code",
      args: { prompt, style, duration: 4 },
      reason: "Generate animated motion video clip via code and add to timeline",
    });
  }

  if (/\b(image|thumbnail|poster|graphic|background|cover|generate image|picture)\b/.test(q)) {
    const style = q.includes("neon") ? "neon" : q.includes("minimal") ? "minimal" : "cinema";
    actionCalls.push({
      tool: "assets.generate_image_code",
      args: { prompt, style, width: 1920, height: 1080 },
      reason: "Generate procedural image asset via code and place on timeline",
    });
  }

  if (/\b(title|text|caption|headline|lower third|subscribe)\b/.test(q)) {
    const match = prompt.match(/["']([^"']+)["']/);
    actionCalls.push({
      tool: "timeline.add_text_title",
      args: { text: match?.[1] || "CUTLANE STUDIO", duration: 3.5 },
      reason: "Add styled title overlay to timeline",
    });
  }

  if (/\b(davinci|resolve|node tree|film look|kodak|2383|35mm|imax|cinematic|grade|color|teal|orange|slog|logc)\b/.test(q)) {
    const stock = q.includes("35mm")
      ? "cinema-35mm"
      : q.includes("65mm") || q.includes("imax")
        ? "imax-65mm"
        : q.includes("teal") || q.includes("orange")
          ? "teal-orange"
          : q.includes("slog")
            ? "slog3-709"
            : q.includes("logc")
              ? "logc3-709"
              : "kodak-2383";
    actionCalls.push({
      tool: "color.apply_resolve_tree",
      args: { stock },
      reason: `Build 4-node DaVinci Resolve grade (${stock}) on active clip`,
    });
  }

  if (/\b(keyframe|zoom|pan|animate|scale|fade in|punch in)\b/.test(q)) {
    actionCalls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 0, value: 100 },
      reason: "Set starting scale keyframe (100%)",
    });
    actionCalls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 2, value: 118 },
      reason: "Set smooth punch-in scale keyframe (118%) at +2s",
    });
  }

  if (/\b(split|cut)\b/.test(q)) {
    actionCalls.push({ tool: "timeline.split_clip", args: {}, reason: "Split clip at current playhead" });
  }

  if (/\b(duplicate|clone|copy clip)\b/.test(q)) {
    actionCalls.push({ tool: "timeline.duplicate_clip", args: {}, reason: "Duplicate selected clip" });
  }

  if (/\b(speed|fast|slow|2x|0\.5x)\b/.test(q)) {
    const speed = q.includes("slow") || q.includes("0.5") ? 0.5 : 1.5;
    actionCalls.push({ tool: "timeline.set_speed", args: { speed }, reason: `Adjust clip speed to ${speed}x` });
  }

  if (/\b(mute|silent)\b/.test(q)) {
    actionCalls.push({ tool: "audio.set_volume", args: { volume: 0 }, reason: "Mute active clip audio" });
  }

  const wantsInspect = /\b(inspect|status|state|list clips|show clips|what clips|timeline info)\b/.test(q);
  if (actionCalls.length === 0 && !wantsInspect) {
    return {
      calls: [],
      summary:
        "No edit intent matched in offline mode — nothing was changed. Try a specific edit (e.g. \"apply Kodak 2383 grade\", \"add title \\\"Intro\\\"\", \"set speed to 1.5x\") or add a BYOK API key for conversational AI.",
    };
  }

  const calls: PlannedToolCall[] = [
    { tool: "project.get_state", args: {}, reason: "Inspect timeline, clips, and grades" },
    ...actionCalls,
  ];

  return {
    calls,
    summary: `Planned ${calls.length} structured tool call(s) for "${prompt.slice(0, 64)}"`,
  };
}
