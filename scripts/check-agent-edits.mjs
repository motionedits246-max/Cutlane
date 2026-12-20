import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { history, model, executeTool } from "./agent/runtime.mjs";

const cli = fileURLToPath(new URL("./cutlane-ai-cli.mjs", import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cutlane agent "));
const input = path.join(dir, "original.cutlane");
const output = path.join(dir, "edited.cutlane");
const read = file => fs.readFileSync(file, "utf8");
const run = (tool, args = {}) => executeTool(tool, { dryRun: true, ...args }, input);
function invoke(args, stdin, env = {}, success = true) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: dir, input: stdin, env: { ...process.env, ...env }, encoding: "utf8",
  });
  assert.equal(result.status, success ? 0 : 1, result.stderr || result.stdout);
  const response = JSON.parse(success ? result.stdout : result.stderr);
  if (!success) assert.equal(response.ok, false);
  return response;
}

try {
  const project = model.emptyProject();
  const video = project.tracks.find(t => t.kind === "video");
  const audio = project.tracks.find(t => t.kind === "audio");
  const asset = { id: "media", kind: "video", duration: 30, audio: true, path: "Media/input.mp4",
    name: "Interview", width: 1920, height: 1080 };
  project.assets.push(asset);
  project.clips.push({
    ...model.newClip(video, 0, asset), id: "shot", linkId: "pair", length: 10, source: 1, rate: 2,
    keys: [{ at: 0, x: 0 }, { at: 10, x: 100 }], interpolation: "linear", fadeIn: 1, fadeOut: 1,
  }, { ...model.newClip(audio, 0, asset), id: "sound", linkId: "pair", length: 10 });
  project.markers = [2, 4, 8].map(at => ({ id: String(at), name: "note", at, color: "#888888" }));
  project.sequences = [{ id: "other", name: "Unrelated", tracks: [], clips: [] }];
  const original = JSON.stringify(project);
  fs.writeFileSync(input, original);
  const { revision } = executeTool("project.get_state", {}, input);
  const cut = { tool: "timeline.cut_range", args: { start: 3, end: 5, ripple: true } };
  const plan = JSON.stringify({ expectedRevision: revision, edits: [
    cut, { tool: "audio.set_volume", args: { clipId: "sound", volume: 0.5 } },
  ] });
  const command = ["--project", input, "--plan", "-", "--output", output];
  const preview = invoke([...command, "--dry-run"], plan);
  assert.equal(preview.state.duration, 8);
  assert.equal(preview.revision, revision);
  assert.equal(fs.existsSync(output), false);
  assert.equal(read(input), original);

  const saved = invoke(command, plan);
  assert.notEqual(saved.revision, revision);
  assert.equal(read(input), original);
  const { history: savedHistory, ...edited } = JSON.parse(read(output));
  assert.deepEqual(edited.sequences, project.sequences);
  assert.equal(savedHistory.past.length, 1);
  assert.deepEqual(history.undoEdit(history.restoreHistory(edited, savedHistory)).current, project);
  assert.deepEqual(edited.markers.map(m => m.at), [2, 6]);
  assert.deepEqual(edited.clips.map(c => [c.start, c.length, c.source]), [[0, 3, 1], [3, 5, 11], [0, 3, 0], [3, 5, 5]]);
  assert.equal(edited.clips[1].linkId, edited.clips[3].linkId);
  assert.notEqual(edited.clips[1].linkId, "pair");
  assert.equal(edited.clips[2].volume, 50);
  assert.equal(edited.clips[1].keys[0].x, 50);
  assert.equal(edited.clips[1].fadeIn, 0);
  assert.equal(edited.clips[0].fadeOut, 0);
  assert.match(invoke(command, plan, {}, false).error, /already exists/);
  assert.throws(() => executeTool("project.apply_edits", JSON.parse(plan), output), /changed on disk/);

  const split = run("timeline.split_clip", { clipId: "shot", at: 3 });
  assert.equal(split.rightClipIds.length, 2);
  assert.equal(split.state.clips[1].source, 7);
  assert.equal(split.state.clips[1].id, split.rightClipIds[0]);
  const trimmed = run("timeline.trim_clip", { clipId: "shot", start: 2, duration: 5 }).state.clips[0];
  assert.deepEqual([trimmed.start, trimmed.source, trimmed.end, trimmed.x], [2, 5, 7, 20]);
  assert.deepEqual(run("timeline.keep_range", { start: 2, end: 6 }).state.clips.map(c => c.source), [5, 2]);
  assert.deepEqual(run(cut.tool, { ...cut.args, ripple: false }).state.gaps, [{ start: 3, end: 5 }]);
  assert.equal(run("timeline.delete_clip", { clipId: "shot" }).state.clips.length, 0);
  assert.equal(run("timeline.add_captions", { subtitles: "1\n00:00:01,000 --> 00:00:02,000\nHello" }).state.clips.at(-1).caption, true);
  assert.equal(run("timeline.place_asset", { assetId: "media", source: 4, duration: 2 }).state.duration, 12);
  assert.throws(() => run("timeline.place_asset", { assetId: "media", source: 29, duration: 2 }), /source media/);
  assert.throws(() => run("timeline.delete_clip"), /clipId/);
  assert.throws(() => run("timeline.split_clip", { clipId: "shot", at: 0 }), /inside/);
  assert.throws(() => run("timeline.trim_clip", { clipId: "shot", start: 9, duration: 2 }), /Trim/);
  assert.throws(() => run(cut.tool, { ...cut.args, ripple: "false" }), /Invalid/);
  assert.throws(() => run(cut.tool, { ...cut.args, start: 6 }), /interval/);
  assert.match(invoke(["--project", input, "--plan", "-"], "{bad json", {}, false).error, /JSON|position/);

  for (const step of [
    { tool: "timeline.delete_clip", args: { clipId: "missing" } },
    { tool: "timeline.split_all", args: { at: 2, projectPath: output } },
    { tool: "export.render", args: { outPath: "bad.mp4" } },
    { tool: "project.apply_edits", args: { edits: [cut] } },
  ]) {
    assert.throws(() => executeTool("project.apply_edits", { edits: [cut, step] }, input), /Edit 2/);
  }
  const denied = { CUTLANE_PROJECT_PATH: input, CUTLANE_ALLOW_COLOR: "false", CUTLANE_ALLOW_EXPORT: "false" };
  const requests = [
    ["project.apply_edits", { edits: [cut, { tool: "color.apply_grade", args: { clipId: "shot", exposure: 1 } }] }],
    ["export.render", { outPath: "denied.mp4" }],
    ["assets.import_media", { mediaPath: "unrelated.mov" }],
    ["project.apply_edits", { edits: [cut], dryRun: true }],
  ].map(([name, args], id) => JSON.stringify({ id, jsonrpc: "2.0", method: "tools/call", params: { name, arguments: args } }));
  const mcp = spawnSync(process.execPath, [cli, "--stdio"], {
    cwd: dir, input: requests.join("\n") + "\n", encoding: "utf8", env: { ...process.env, ...denied },
  });
  assert.equal(mcp.status, 0, mcp.stderr);
  const responses = mcp.stdout.trim().split("\n").map(line => JSON.parse(line).result);
  assert.deepEqual(responses.map(r => r.isError), [true, true, true, false]);
  assert.match(responses[0].content[0].text, /Edit 2.*Permission denied/);
  assert.match(responses[1].content[0].text, /CUTLANE_ALLOW_EXPORT/);
  assert.match(responses[2].content[0].text, /limited/);
  assert.equal(JSON.parse(responses[3].content[0].text).state.duration, 8);
  assert.equal(read(input), original);
  audio.locked = true;
  fs.writeFileSync(input, JSON.stringify(project));
  assert.throws(() => run(cut.tool, cut.args), /Unlock/);
  assert.throws(() => run("timeline.split_clip", { clipId: "shot", at: 2 }), /eligible/);
  assert.throws(() => run("timeline.delete_clip", { clipId: "shot" }), /locked/);
  assert.throws(() => run("timeline.set_transform", { clipId: "sound", x: 4 }), /locked/);
  console.log("Agent edits, project history, dry runs, atomic plans, locks and MCP permissions passed.");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
