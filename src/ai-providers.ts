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

export interface CodingAgentConfig {
  id: CodingAgentId;
  name: string;
  command: string;
  description: string;
  enabled: boolean;
  autoApproveEdits: boolean;
  permissions: {
    editTimeline: boolean;
    colorGrade: boolean;
    generateAssets: boolean;
    exportProject: boolean;
  };
}

export interface AiControlConfig {
  activeProvider: ByokProviderId;
  providers: Record<ByokProviderId, ByokProviderConfig>;
  agents: Record<CodingAgentId, CodingAgentConfig>;
  blockAppWhileWorking: boolean;
  showToolTrace: boolean;
}

const STORAGE_KEY = "cutlane-ai-control-v1";

export const DEFAULT_AI_CONTROL_CONFIG: AiControlConfig = {
  activeProvider: "gemini",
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
      apiKey: "ollama",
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

export function loadAiControlConfig(): AiControlConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_AI_CONTROL_CONFIG);
    const parsed = JSON.parse(raw) as Partial<AiControlConfig>;
    return {
      activeProvider: parsed.activeProvider ?? DEFAULT_AI_CONTROL_CONFIG.activeProvider,
      blockAppWhileWorking: parsed.blockAppWhileWorking ?? true,
      showToolTrace: parsed.showToolTrace ?? true,
      providers: {
        ...DEFAULT_AI_CONTROL_CONFIG.providers,
        ...(parsed.providers ?? {}),
      },
      agents: {
        ...DEFAULT_AI_CONTROL_CONFIG.agents,
        ...(parsed.agents ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_AI_CONTROL_CONFIG);
  }
}

export function saveAiControlConfig(config: AiControlConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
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

/**
 * Calls the configured BYOK provider to plan structured tool calls.
 * Falls back cleanly to a deterministic local planner if no API key is configured.
 */
export async function planAiEdits(
  prompt: string,
  projectSummaryJson: string,
  toolSchemaSummary: string,
  config: AiControlConfig,
  signal?: AbortSignal,
): Promise<{ calls: PlannedToolCall[]; source: string; summary: string }> {
  const provider = config.providers[config.activeProvider];
  const hasKey = Boolean(provider && (provider.apiKey.trim() || provider.id === "ollama"));

  if (hasKey && provider) {
    const sysPrompt = [
      "You are Cutlane AI Editor. You edit video projects strictly by returning a JSON object:",
      '{"summary":"short description","calls":[{"tool":"tool.name","args":{},"reason":"why"}]}',
      "Return ONLY valid JSON with no markdown fences.",
      "Available tools:",
      toolSchemaSummary,
    ].join("\n");

    const userMsg = `Project state JSON:\n${projectSummaryJson}\n\nUser request: ${prompt}`;

    try {
      let text = "";
      if (provider.id === "gemini") {
        const url = `${provider.baseUrl.replace(/\/$/, "")}/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey.trim())}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: [{ role: "user", parts: [{ text: userMsg }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
        });
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      } else if (provider.id === "anthropic") {
        const url = `${provider.baseUrl.replace(/\/$/, "")}/messages`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": provider.apiKey.trim(),
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
          },
          signal,
          body: JSON.stringify({
            model: provider.model,
            max_tokens: 1600,
            system: sysPrompt,
            messages: [{ role: "user", content: userMsg }],
          }),
        });
        if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
        const json = (await res.json()) as { content?: { text?: string }[] };
        text = json.content?.[0]?.text ?? "";
      } else {
        const url = `${provider.baseUrl.replace(/\/$/, "")}/chat/completions`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(provider.apiKey.trim() ? { Authorization: `Bearer ${provider.apiKey.trim()}` } : {}),
          },
          signal,
          body: JSON.stringify({
            model: provider.model,
            temperature: 0.2,
            messages: [
              { role: "system", content: sysPrompt },
              { role: "user", content: userMsg },
            ],
          }),
        });
        if (!res.ok) throw new Error(`${provider.name} HTTP ${res.status}`);
        const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        text = json.choices?.[0]?.message?.content ?? "";
      }

      const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned) as { summary?: string; calls?: PlannedToolCall[] };
      if (Array.isArray(parsed.calls) && parsed.calls.length > 0) {
        return {
          calls: parsed.calls,
          source: `${provider.name} (${provider.model})`,
          summary: parsed.summary || "Planned edits via BYOK model",
        };
      }
    } catch {
      // Fall through to local deterministic planner so the user never hits a dead end
    }
  }

  return {
    ...localHeuristicPlan(prompt),
    source: hasKey ? `${provider.name} (fallback to Local Planner)` : "Local Offline Planner (add BYOK key for LLM)",
  };
}

export function localHeuristicPlan(prompt: string): { calls: PlannedToolCall[]; summary: string } {
  const q = prompt.toLowerCase();
  const calls: PlannedToolCall[] = [];

  // Always inspect state first so the trace shows full headless awareness
  calls.push({ tool: "project.get_state", args: {}, reason: "Inspect timeline, clips, and grades" });

  if (/\b(video|intro|b-?roll|animation|motion clip|generate video|animated)\b/.test(q)) {
    const style = q.includes("neon") || q.includes("cyber") ? "neon-grid" : q.includes("wave") ? "aurora-wave" : "cinematic-bars";
    calls.push({
      tool: "assets.generate_video_code",
      args: { prompt, style, duration: 4 },
      reason: "Generate animated motion video clip via code and add to timeline",
    });
  }

  if (/\b(image|thumbnail|poster|graphic|background|cover|generate image|picture)\b/.test(q)) {
    const style = q.includes("neon") ? "neon" : q.includes("minimal") ? "minimal" : "cinema";
    calls.push({
      tool: "assets.generate_image_code",
      args: { prompt, style, width: 1920, height: 1080 },
      reason: "Generate procedural image asset via code and place on timeline",
    });
  }

  if (/\b(title|text|caption|headline|lower third|subscribe)\b/.test(q)) {
    const match = prompt.match(/["']([^"']+)["']/);
    calls.push({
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
    calls.push({
      tool: "color.apply_resolve_tree",
      args: { stock },
      reason: `Build 4-node DaVinci Resolve grade (${stock}) on active clip`,
    });
  }

  if (/\b(keyframe|zoom|pan|animate|scale|fade in|punch in)\b/.test(q)) {
    calls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 0, value: 1 },
      reason: "Set starting scale keyframe",
    });
    calls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 2, value: 1.18 },
      reason: "Set smooth punch-in scale keyframe at +2s",
    });
  }

  if (/\b(split|cut)\b/.test(q)) {
    calls.push({ tool: "timeline.split_clip", args: {}, reason: "Split clip at current playhead" });
  }

  if (/\b(duplicate|clone|copy clip)\b/.test(q)) {
    calls.push({ tool: "timeline.duplicate_clip", args: {}, reason: "Duplicate selected clip" });
  }

  if (/\b(speed|fast|slow|2x|0\.5x)\b/.test(q)) {
    const speed = q.includes("slow") || q.includes("0.5") ? 0.5 : 1.5;
    calls.push({ tool: "timeline.set_speed", args: { speed }, reason: `Adjust clip speed to ${speed}x` });
  }

  if (/\b(mute|silent)\b/.test(q)) {
    calls.push({ tool: "audio.set_volume", args: { volume: 0 }, reason: "Mute active clip audio" });
  }

  if (calls.length === 1) {
    // Default helpful edit: Resolve cinematic grade + subtle zoom keyframe
    calls.push({
      tool: "color.apply_resolve_tree",
      args: { stock: "kodak-2383" },
      reason: "Apply 4-node DaVinci Resolve Kodak 2383 film look",
    });
    calls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 0, value: 1 },
      reason: "Add start keyframe",
    });
    calls.push({
      tool: "timeline.add_keyframe",
      args: { channel: "scale", at: 2, value: 1.12 },
      reason: "Add subtle cinematic zoom keyframe",
    });
  }

  return {
    calls,
    summary: `Planned ${calls.length} structured tool call(s) for "${prompt.slice(0, 64)}"`,
  };
}
