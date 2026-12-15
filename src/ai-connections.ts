export type CustomProviderId = `custom-${string}`;
export type CustomAgentId = `cli-${string}`;
export type CompatibleProtocol = "openai" | "anthropic";

export interface ProviderProfileDraft {
  name: string;
  protocol: CompatibleProtocol;
  baseUrl: string;
  model: string;
  noKeyRequired: boolean;
}

export interface CliProfileDraft {
  name: string;
  command: string;
  args: string[];
  description: string;
}

function textField(value: unknown, limit: number, label: string, required = true): string {
  const text = typeof value === "string" ? value.trim() : "";
  if ((required && !text) || text.length > limit || /[\x00-\x1f\x7f]/.test(text)) {
    throw new Error(`${label} must be ${required ? "1" : "0"}–${limit} characters on one line.`);
  }
  return text;
}

export function isCustomProviderId(id: string): id is CustomProviderId {
  return /^custom-[a-z0-9]{8,36}$/.test(id);
}

export function isCustomAgentId(id: string): id is CustomAgentId {
  return /^cli-[a-z0-9]{8,36}$/.test(id);
}

export function customProviderId(): CustomProviderId {
  return `custom-${crypto.randomUUID().replaceAll("-", "")}`;
}

export function customAgentId(): CustomAgentId {
  return `cli-${crypto.randomUUID().replaceAll("-", "")}`;
}

export function normalizeProviderBase(value: string): string {
  const input = textField(value, 500, "Base API URL");
  let url: URL;
  try { url = new URL(input); }
  catch { throw new Error("Enter the full API base URL, including https://."); }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("The base URL must not contain credentials, query parameters, or a fragment.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error("Use HTTPS for remote endpoints. HTTP is allowed only on this computer.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  if (/\/(chat\/completions|messages|models)$/i.test(path)) {
    throw new Error("Enter the base URL (for example https://host.example/v1), without /chat/completions, /messages, or /models.");
  }
  return `${url.origin}${path}`;
}

export function validateProviderProfileDraft(value: ProviderProfileDraft): ProviderProfileDraft {
  if (value.protocol !== "openai" && value.protocol !== "anthropic") {
    throw new Error("Choose OpenAI or Anthropic compatibility.");
  }
  return {
    name: textField(value.name, 60, "Provider name"),
    protocol: value.protocol,
    baseUrl: normalizeProviderBase(value.baseUrl),
    model: textField(value.model, 128, "Model ID", false),
    noKeyRequired: value.noKeyRequired === true,
  };
}

export function validateCliProfileDraft(value: unknown): CliProfileDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Specify the agent name and executable.");
  const draft = value as Record<string, unknown>;
  const name = textField(draft.name, 60, "Agent name");
  const command = textField(draft.command, 260, "Executable");
  // A command name or an absolute executable path is metadata only. Do not
  // accept a command line, shell operators, or an executable URL.
  const executableName = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
  const executablePath = /^(?:[A-Za-z]:[\\/]|\/)(?:[A-Za-z0-9_ .()\-]+[\\/])*[A-Za-z0-9_ .()\-]+$/;
  if (!(executableName.test(command) || executablePath.test(command)) || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(command)) {
    throw new Error("Enter one executable name or absolute path. Put arguments in their own field.");
  }
  if (draft.args !== undefined && (!Array.isArray(draft.args) || draft.args.length > 20 || draft.args.some((arg) => typeof arg !== "string"))) {
    throw new Error("Arguments must be a JSON array of up to 20 strings.");
  }
  const args = ((draft.args ?? []) as string[]).map((arg) => textField(arg, 250, "Argument", false));
  if (args.some((arg) => /^--?(?:api[-_]?key|token|password|secret|auth(?:orization)?)(?:=|$)/i.test(arg) || /(?:sk-[a-z0-9_-]{12,}|bearer\s+\S{8,})/i.test(arg))) {
    throw new Error("Do not put credentials in saved agent arguments. Set them in your agent separately.");
  }
  return { name, command, args, description: textField(draft.description, 180, "Description", false) };
}
