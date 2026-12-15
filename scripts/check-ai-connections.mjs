import assert from "node:assert/strict";
import { build } from "esbuild";

// Test browser transport with explicit fake endpoints. This never makes a network request.
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/ai-connections"; export * from "./src/ai-providers";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  plugins: [{
    name: "disable-native-transport",
    setup(builder) {
      builder.onResolve({ filter: /^\.\/desktop$/ }, () => ({ path: "desktop", namespace: "test" }));
      builder.onLoad({ filter: /desktop/, namespace: "test" }, () => ({
        contents: "export const desktop = false; export function aiHttpGet() {throw Error('unexpected desktop access');} export function aiHttpPost() {throw Error('unexpected desktop access');} export function setAiApiKey() {throw Error('unexpected desktop access');} export function getAiApiKey() {throw Error('unexpected desktop access');}",
      }));
    },
  }],
});
const helpers = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const storage = new Map();
globalThis.localStorage = {
  getItem: (name) => storage.get(name) ?? null,
  setItem: (name, value) => storage.set(name, value),
};

assert.equal(helpers.normalizeProviderBase("https://api.example.com/v1/"), "https://api.example.com/v1");
assert.equal(helpers.normalizeProviderBase("http://127.0.0.1:11434/v1"), "http://127.0.0.1:11434/v1");
for (const url of ["http://cloud.example/v1", "https://user:pass@cloud.example/v1", "https://cloud.example/v1?key=secret", "https://cloud.example/v1/messages"]) {
  assert.throws(() => helpers.normalizeProviderBase(url), Error, url);
}
assert.equal(helpers.validateCliProfileDraft({ name: "Local agent", command: "C:/Program Files/Some Agent/agent.exe" }).command, "C:/Program Files/Some Agent/agent.exe");
assert.throws(() => helpers.validateCliProfileDraft({ name: "Local agent", command: "opencode && exit" }), /one executable/);
assert.throws(() => helpers.validateCliProfileDraft({ name: "Local agent", command: "opencode", args: ["--api-key", "fake-secret"] }), /credentials/);
const agentId = helpers.customAgentId();
const agent = {
  id: agentId,
  ...helpers.validateCliProfileDraft({ name: "OpenCode Local", command: "opencode", args: ["--profile", "local"] }),
  enabled: true, autoApproveEdits: false,
  permissions: { editTimeline: false, colorGrade: false, generateAssets: false, exportProject: false },
};
const config = structuredClone(helpers.DEFAULT_AI_CONTROL_CONFIG);
config.route = "cli";
config.activeAgent = agentId;
config.agents[agentId] = agent;
const mcp = JSON.parse(helpers.buildAgentMcpJson(agent, "C:/test/cutlane-ai-cli.mjs", "C:/test/project.cutlane")).mcpServers.cutlane;
assert.equal(mcp.command, "node");
assert.deepEqual(mcp.args, ["C:/test/cutlane-ai-cli.mjs", "--stdio"]);
assert.equal(mcp.env.CUTLANE_PROJECT_PATH, "C:/test/project.cutlane");
assert.equal(mcp.env.CUTLANE_ALLOW_TIMELINE, "false");

const calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  const isAnthropic = new URL(url).hostname.startsWith("anthropic.");
  assert.equal(options.redirect, "error");
  const response = options.method === "GET"
    ? { data: [{ id: "fake-model" }] }
    : isAnthropic
      ? { stop_reason: "end_turn", content: [{ type: "text", text: '{"summary":"Anthropic ready","calls":[]}' }] }
      : { choices: [{ finish_reason: "stop", message: { content: '{"summary":"OpenAI ready","calls":[]}' } }] };
  return new Response(JSON.stringify(response));
};
for (const protocol of ["anthropic", "openai"]) {
  const id = helpers.customProviderId();
  const profile = helpers.validateProviderProfileDraft({
    protocol, name: `Lab ${protocol}`, baseUrl: `https://${protocol}.example/v1`, model: "fake-model", noKeyRequired: false,
  });
  const provider = { ...profile, id, enabled: true, apiKey: "test-only-secret" };
  config.providers[id] = provider;
  config.activeProvider = id;
  assert.deepEqual(await helpers.fetchProviderModels(provider), [{ id: "fake-model", label: "fake-model", ...protocol === "openai" ? { supportsImage:false, supportsVideo:false } : {} }]);
  assert.equal((await helpers.planAiEdits("hello", "{}", "", config)).summary, `${protocol === "anthropic" ? "Anthropic" : "OpenAI"} ready`);
  const { url, options } = calls.at(-1);
  assert.equal(new URL(url).pathname, protocol === "anthropic" ? "/v1/messages" : "/v1/chat/completions");
  assert.equal(JSON.parse(options.body).model, "fake-model");
  assert.equal(options.headers[protocol === "anthropic" ? "x-api-key" : "Authorization"], protocol === "anthropic" ? "test-only-secret" : "Bearer test-only-secret");
  helpers.saveAiControlConfig(config);
  assert.ok(!Array.from(storage.values()).some((value) => value.includes("test-only-secret")));
  const restored = helpers.loadAiControlConfig();
  assert.equal(restored.providers[id].protocol, protocol);
  assert.equal(restored.providers[id].apiKey, "");
  assert.equal(restored.activeProvider, id);
  assert.equal(restored.agents[agentId].command, "opencode");
  assert.equal(restored.route, "cli");
}
console.log("Custom provider protocols, credentials, profile persistence and project-scoped CLI bridge passed.");
