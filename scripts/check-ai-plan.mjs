import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const text = fs.readFileSync("src/ai-plan-response.ts", "utf8");
const out = ts.transpileModule(text, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022,
} }).outputText;
const { decodeAiPlan, IncompleteAiPlan, requestsGeneratedVideo } =
  await import("data:text/javascript;base64," + Buffer.from(out).toString("base64"));

const video = { tool: "assets.generate_video_code", args: {
  html: '<cutlane-video width="960" height="540" fps="24" duration="4"></cutlane-video>', title: "Cutlane",
} };
assert.deepEqual(decodeAiPlan(JSON.stringify({ summary: "Making Cutlane intro", calls: [video] }), "STOP", true).calls[0].args, video.args);
assert.equal(decodeAiPlan('```json\n{"summary":"hello","calls":[]}\n```').calls.length, 0);
assert.throws(() => decodeAiPlan('{"summary":"got it","calls":'), IncompleteAiPlan);
assert.throws(() => decodeAiPlan('{"summary":"short","calls":[]}', 'MAX_TOKENS'), IncompleteAiPlan);
assert.throws(() => decodeAiPlan('{"summary":"rendered","calls":[]}', 'STOP', true), IncompleteAiPlan);
assert.throws(() => decodeAiPlan(JSON.stringify({
  summary: "old preset", calls: [{ tool: "assets.generate_video_code", args: { prompt: "fake", style: "cinematic" } }],
})), IncompleteAiPlan);
assert.throws(() => decodeAiPlan(JSON.stringify({
  summary: "unsafe replacement", calls: [{ tool: "timeline.delete_clip", args: { id: "untouched" } }, video],
})), IncompleteAiPlan);
assert.throws(() => decodeAiPlan('{"summary":"edit","calls":[{"tool":"timeline.split_clip","args":null}]}'), IncompleteAiPlan);
for (const prompt of ["make an intro video for cutlane in 3d", "make a better video", "please generate a 3D animation", "Animate the logo"]) {
  assert.equal(requestsGeneratedVideo(prompt), true, prompt);
}
for (const prompt of ["hello", "how do I make video?", "trim this video", "can you export the video?", "add a title", "don't create a video"]) {
  assert.equal(requestsGeneratedVideo(prompt), false, prompt);
}
console.log("AI plan: validates complete JSON, refuses truncated/canned/mixed video plans, and detects generation intent.");

// The Windows workflow invokes this entry point for AI validation.
await import("./check-ai-session.mjs");
await import("./check-ai-audio.mjs");
await import("./check-ai-connections.mjs");
