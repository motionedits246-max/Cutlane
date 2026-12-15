import { aiHttpGet, aiHttpPost, desktop, getAiApiKey, setAiApiKey } from "./desktop";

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

export interface ProviderModelInfo {
  id: string;
  label: string;
  supportsImage?: boolean;
  supportsVideo?: boolean;
}

export interface ProviderModelCacheEntry {
  models: ProviderModelInfo[];
  fetchedAt: number;
}

export interface ByokProviderConfig {
  id: ByokProviderId;
  name: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  imageModel?: string;
  videoModel?: string;
  enabled: boolean;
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
const MODELS_CACHE_KEY = "cutlane-ai-models-cache-v1";

export const DEFAULT_AI_CONTROL_CONFIG: AiControlConfig = {
  activeProvider: "gemini",
  activeAgent: "claude-code",
  blockAppWhileWorking: false,
  showToolTrace: true,
  providers: {
    gemini: {
      id: "gemini",
      name: "Google Gemini",
      apiKey: "",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "",
      imageModel: "",
      videoModel: "",
      enabled: true,
    },
    openai: {
      id: "openai",
      name: "OpenAI",
      apiKey: "",
      baseUrl: "https://api.openai.com/v1",
      model: "",
      imageModel: "",
      videoModel: "",
      enabled: true,
    },
    anthropic: {
      id: "anthropic",
      name: "Anthropic",
      apiKey: "",
      baseUrl: "https://api.anthropic.com/v1",
      model: "",
      enabled: true,
    },
    openrouter: {
      id: "openrouter",
      name: "OpenRouter",
      apiKey: "",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "",
      enabled: false,
    },
    ollama: {
      id: "ollama",
      name: "Ollama (Local)",
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "",
      enabled: false,
    },
    custom: {
      id: "custom",
      name: "Custom (OpenAI-Compatible)",
      apiKey: "",
      baseUrl: "https://api.example.com/v1",
      model: "",
      enabled: false,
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
      description: "Terminal coding agent using Cutlane headless CLI / MCP",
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
      description: "Terminal CLI agent executing structured Cutlane timeline edits",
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
      const saved = parsed.providers?.[id];
      const merged: ByokProviderConfig = {
        ...DEFAULT_AI_CONTROL_CONFIG.providers[id],
        ...(saved ?? {}),
        apiKey: "",
      };
      if (saved?.apiKey && saved.apiKey.trim().length > 0) hadLegacyKey = true;
      providers[id] = merged;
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
      blockAppWhileWorking: parsed.blockAppWhileWorking ?? false,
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

export function saveAiControlConfig(config: AiControlConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stripSecretsForStorage(config)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedProviderModels(): Partial<Record<ByokProviderId, ProviderModelCacheEntry>> {
  try {
    const raw = localStorage.getItem(MODELS_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<ByokProviderId, ProviderModelCacheEntry>>;
  } catch {
    return {};
  }
}

export function saveCachedProviderModels(
  providerId: ByokProviderId,
  models: ProviderModelInfo[],
): Partial<Record<ByokProviderId, ProviderModelCacheEntry>> {
  const next = {
    ...loadCachedProviderModels(),
    [providerId]: { models, fetchedAt: Date.now() },
  };
  try {
    localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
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

async function getProviderText(
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<{ status: number; ok: boolean; body: string }> {
  if (signal?.aborted) throw new Error("Request cancelled.");
  if (desktop) {
    const res = await aiHttpGet(url, headers);
    if (signal?.aborted) throw new Error("Request cancelled.");
    return res;
  }
  const res = await fetch(url, { method: "GET", headers, signal });
  return { status: res.status, ok: res.ok, body: await res.text() };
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

function isNonChatModelId(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    lower.includes("embed") ||
    lower.includes("moderat") ||
    lower.includes("speech") ||
    lower.includes("transcrib") ||
    lower.includes("audio") ||
    lower.includes("realtime") ||
    lower.includes("image") ||
    lower.includes("video") ||
    lower.includes("tts")
  );
}

/**
 * Fetches live available models directly from the provider's API.
 * No model names are hardcoded anywhere in Cutlane.
 */
export async function fetchProviderModels(
  provider: ByokProviderConfig,
  signal?: AbortSignal,
): Promise<ProviderModelInfo[]> {
  const base = provider.baseUrl.replace(/\/$/, "");
  const key = provider.apiKey.trim();

  if (provider.id !== "ollama" && provider.id !== "custom" && !key) {
    throw new Error(`Add an API key for ${provider.name} to load its models.`);
  }

  if (provider.id === "gemini") {
    const out: ProviderModelInfo[] = [];
    let pageToken = "";
    for (let page = 0; page < 6; page++) {
      const qs = new URLSearchParams({ key, pageSize: "100" });
      if (pageToken) qs.set("pageToken", pageToken);
      const res = await getProviderText(`${base}/models?${qs.toString()}`, {}, signal);
      if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
      const data = JSON.parse(res.body) as {
        models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[];
        nextPageToken?: string;
      };
      for (const m of data.models ?? []) {
        const methods = m.supportedGenerationMethods ?? [];
        if (!methods.includes("generateContent")) continue;
        const id = (m.name || "").replace(/^models\//, "");
        if (!id) continue;
        out.push({
          id,
          label: m.displayName ? `${m.displayName} (${id})` : id,
          supportsImage: methods.includes("generateImages") || methods.includes("predict"),
          supportsVideo: methods.includes("predictLongRunning"),
        });
      }
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return out;
  }

  if (provider.id === "anthropic") {
    const out: ProviderModelInfo[] = [];
    let afterId = "";
    for (let page = 0; page < 6; page++) {
      const qs = new URLSearchParams({ limit: "100" });
      if (afterId) qs.set("after_id", afterId);
      const res = await getProviderText(
        `${base}/models?${qs.toString()}`,
        {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        signal,
      );
      if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
      const data = JSON.parse(res.body) as {
        data?: { id?: string; display_name?: string }[];
        has_more?: boolean;
        last_id?: string;
      };
      for (const m of data.data ?? []) {
        if (!m.id) continue;
        out.push({
          id: m.id,
          label: m.display_name ? `${m.display_name} (${m.id})` : m.id,
        });
      }
      if (!data.has_more || !data.last_id) break;
      afterId = data.last_id;
    }
    return out;
  }

  if (provider.id === "ollama") {
    try {
      const res = await getProviderText(`${base}/models`, {}, signal);
      if (res.ok) {
        const data = JSON.parse(res.body) as { data?: { id?: string }[] };
        const items = (data.data ?? [])
          .filter((m) => Boolean(m.id))
          .map((m) => ({ id: m.id!, label: m.id! }));
        if (items.length > 0) return items;
      }
    } catch {
      // Fall through to native /api/tags endpoint
    }
    const origin = base.replace(/\/v1$/i, "");
    const tagsRes = await getProviderText(`${origin}/api/tags`, {}, signal);
    if (!tagsRes.ok) throw new Error(summarizeHttpError(provider.name, tagsRes.status, tagsRes.body));
    const tagsData = JSON.parse(tagsRes.body) as { models?: { name?: string }[] };
    return (tagsData.models ?? [])
      .filter((m) => Boolean(m.name))
      .map((m) => ({ id: m.name!, label: m.name! }));
  }

  // OpenAI, OpenRouter, Custom (OpenAI-compatible /models)
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await getProviderText(`${base}/models`, headers, signal);
  if (!res.ok) throw new Error(summarizeHttpError(provider.name, res.status, res.body));
  const data = JSON.parse(res.body) as {
    data?: { id?: string; name?: string; architecture?: { output_modalities?: string[] } }[];
  };
  const out: ProviderModelInfo[] = [];
  for (const m of data.data ?? []) {
    if (!m.id) continue;
    if (provider.id === "openai" && isNonChatModelId(m.id)) continue;
    const outs = m.architecture?.output_modalities ?? [];
    out.push({
      id: m.id,
      label: m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id,
      supportsImage: outs.includes("image"),
      supportsVideo: outs.includes("video"),
    });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out;
}

export async function testProviderConnection(
  provider: ByokProviderConfig,
  signal?: AbortSignal,
): Promise<{ models: ProviderModelInfo[] }> {
  const models = await fetchProviderModels(provider, signal);
  return { models };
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
    const modelId = provider.model.trim();
    if (!modelId) {
      throw new Error(`No model selected for ${provider.name}. Open AI settings and choose a model from the provider list.`);
    }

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
      const url = `${provider.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(provider.apiKey.trim())}`;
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
          model: modelId,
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
          model: modelId,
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
      source: `${provider.name} (${modelId})`,
      summary: parsed.summary || (parsed.calls?.length ? "Done." : "No edits needed."),
    };
  }

  return {
    ...localHeuristicPlan(prompt),
    source: "Offline Planner",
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
      reason: "Generate animated motion video clip via code",
    });
  }

  if (/\b(image|thumbnail|poster|graphic|background|cover|generate image|picture)\b/.test(q)) {
    const style = q.includes("neon") ? "neon" : q.includes("minimal") ? "minimal" : "cinema";
    actionCalls.push({
      tool: "assets.generate_image_code",
      args: { prompt, style, width: 1920, height: 1080 },
      reason: "Generate image asset via code",
    });
  }

  if (/\b(title|text|caption|headline|lower third|subscribe)\b/.test(q)) {
    const match = prompt.match(/["']([^"']+)["']/);
    actionCalls.push({
      tool: "timeline.add_text_title",
      args: { text: match?.[1] || "CUTLANE STUDIO", duration: 3.5 },
      reason: `Add title "${match?.[1] || "CUTLANE STUDIO"}"`,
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
      reason: `Color grade (${stock})`,
    });
  }

  if (/\b(keyframe|zoom|pan|animate|scale|fade in|punch in)\b/.test(q)) {
    actionCalls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 0, value: 100 },
      reason: "Start zoom keyframe (100%)",
    });
    actionCalls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 2, value: 118 },
      reason: "Zoom keyframe (118%) at +2s",
    });
  }

  if (/\b(split|cut)\b/.test(q)) {
    actionCalls.push({ tool: "timeline.split_clip", args: {}, reason: "Split clip at playhead" });
  }

  if (/\b(duplicate|clone|copy clip)\b/.test(q)) {
    actionCalls.push({ tool: "timeline.duplicate_clip", args: {}, reason: "Duplicate clip" });
  }

  if (/\b(speed|fast|slow|2x|0\.5x)\b/.test(q)) {
    const speed = q.includes("slow") || q.includes("0.5") ? 0.5 : 1.5;
    actionCalls.push({ tool: "timeline.set_speed", args: { speed }, reason: `Set speed to ${speed}x` });
  }

  if (/\b(mute|silent)\b/.test(q)) {
    actionCalls.push({ tool: "audio.set_volume", args: { volume: 0 }, reason: "Mute clip audio" });
  }

  const wantsInspect = /\b(inspect|status|state|list clips|show clips|what clips|timeline info)\b/.test(q);
  if (actionCalls.length === 0 && !wantsInspect) {
    return {
      calls: [],
      summary:
        "No edit intent matched offline — nothing was changed. Try a specific edit (like \"cinematic look\", \"add title\", or \"speed up\"), or connect an AI key in settings.",
    };
  }

  const calls: PlannedToolCall[] =
    actionCalls.length > 0
      ? actionCalls
      : [{ tool: "project.get_state", args: {}, reason: "Inspect project state" }];

  return {
    calls,
    summary: `Done. Applied ${calls.length} edit${calls.length === 1 ? "" : "s"}.`,
  };
}
