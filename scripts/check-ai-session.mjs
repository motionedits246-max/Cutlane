import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const code = ts.transpileModule(fs.readFileSync("src/ai-session.ts", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const { runAiSession, describeTimelineClipCount, isTimelineClipCountQuestion, summarizeOutcomes } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
assert.equal(isTimelineClipCountQuestion("How many clips are on the timeline?"), true);
assert.equal(isTimelineClipCountQuestion("how many clips are there"), true);
assert.equal(isTimelineClipCountQuestion("how many clips are on the timeline? And add a title"), false);
assert.equal(describeTimelineClipCount(0), "There are 0 clips on the timeline.");
assert.equal(describeTimelineClipCount(1), "There is 1 clip on the timeline.");

const title = { tool: "timeline.add_text_title", args: { text: "Opening" } };
const inspect = { tool: "project.get_state", args: {} };
const scope = { signal: new AbortController().signal, assertCurrent: () => {} };
const round = (calls, summary = "Planning") => ({ calls, summary, source: "Mock model" });
let count = 0;
const multiple = await runAiSession({
  ...scope,
  plan: async (results) => {
    if (!results.length) return round([title, inspect]);
    assert.deepEqual(results.map((r) => [r.tool, r.ok, r.output]), [
      [title.tool, true, "Added Opening"],
      [inspect.tool, true, "1 clips"],
    ]);
    return round([], "Added Opening. There is 1 clip on the timeline.");
  },
  execute: async ({ tool }) => {
    if (tool === title.tool) count++;
    return { tool, ok: true, output: tool === title.tool ? "Added Opening" : `${count} clips` };
  },
});
assert.equal(multiple.reply, "Added Opening. There is 1 clip on the timeline.");

let times = 0;
const repeated = await runAiSession({
  ...scope, plan: async () => round([title]),
  execute: async ({ tool }) => { times++; return { tool, ok: true, output: "Added Opening" }; },
});
assert.equal(times, 1);
assert.equal(repeated.limited, true);
assert.match(repeated.reply, /Added Opening/);

const failed = await runAiSession({
  ...scope, plan: async (results) => results.length ? round([], "Success!") : round([title, inspect]),
  execute: async ({ tool }) => ({ tool, ok: false, output: "Track is locked." }),
});
assert.equal(failed.outcomes.length, 1);
assert.equal(failed.reply, "**Couldn’t complete:** Track is locked.");

const abandoned = await runAiSession({
  ...scope,
  plan: async (results) => {
    if (results.length) throw new Error("network error");
    return round([title]);
  },
  execute: async ({ tool }) => ({ tool, ok: true, output: "Added Opening" }),
});
assert.match(abandoned.reply, /Added Opening\n\n\*The model stopped before sending its final reply/);

const mixed = summarizeOutcomes([
  { tool: "assets.generate_video_code", ok: true, output: 'Rendered custom video "intro_v2.webm" (8s) → Imported "intro_v2.webm" to Media Library and placed it on the timeline.' },
  { tool: title.tool, ok: true, output: "Added **opening**" },
  { tool: inspect.tool, ok: false, output: "Could not inspect." },
], "");
assert.match(mixed, /^\*\*Completed\*\*\n\n- Created video/);
assert.ok(mixed.includes(String.raw`intro\_v2.webm`));
assert.ok(mixed.includes(String.raw`Added \*\*opening\*\*`));
assert.match(mixed, /\n\n\*\*Couldn’t complete\*\*\n\n- Could not inspect\.$/);
assert.equal(summarizeOutcomes([{
  tool: "assets.generate_image_ai", ok: true,
  output: 'Imported "intro.png" to Media Library. (asset ID: 123-abcd)',
}], ""), 'Imported "intro.png" to Media Library.');


const abort = new AbortController();
await assert.rejects(runAiSession({
  ...scope, signal: abort.signal, plan: async () => round([title, inspect]),
  execute: async ({ tool }) => {
    assert.equal(tool, title.tool);
    abort.abort();
    return { tool, ok: true, output: "Added Opening" };
  },
}), { name: "AbortError" });
console.log("AI session: verified count queries, ordered multi-tool results, final output, failures, retries, and stop.");

const historyCode = ts.transpileModule(fs.readFileSync("src/ai-chat-history.ts", "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const { readAiChat, writeAiChat } =
  await import("data:text/javascript;base64," + Buffer.from(historyCode).toString("base64"));
const storage = new Map();
const serial = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
const message = { id: "xyz", prompt: "Remember Opening", reply: "Added Opening", source: "Mock", createdAt: 1 };
writeAiChat(serial, "project:one", [{ ...message, steps: [{ secret: "tool data isn't saved" }] }]);
assert.deepEqual(readAiChat(serial, "project:one"), [message]);
assert.deepEqual(readAiChat(serial, "project:two"), []);
writeAiChat(serial, "project:one", []);
assert.deepEqual(readAiChat(serial, "project:one"), []);
console.log("AI chat history: only final messages are saved, isolated per project and clearable.");
