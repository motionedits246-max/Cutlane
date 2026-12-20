import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { model, tools, checkTool } from "./agent/runtime.mjs";
const { dispatchLive } = await import("./agent/live.mjs");

const project = model.emptyProject();
const asset = { id: "media", kind: "video", duration: 10, audio: true, path: "Media/input.mp4",
  name: "Example", width: 1920, height: 1080 };
project.assets.push(asset);
project.clips.push({ ...model.newClip(project.tracks[2], 0, asset), id: "shot" });

let commands = 0, commits = 0;
const app = {
  project, status: { home: false, mode: "Edit", selection: ["shot"], busy: "" },
  actions: () => [{ id: "canvas", label: "Change canvas aspect ratio", run: () => commands++ }],
  commit(next) { this.project = next; commits++; },
  cutout: (clip, item) => clip.id + "-" + item.id,
  export: args => ({ jobId: args.format }),
};
const call = (tool, args = {}) => dispatchLive(app, tool, args);
const schema = name => tools.find(tool => tool.name === name).inputSchema.properties;
assert.deepEqual(schema("timeline.add_keyframe").curve.type, ["string", "array", "null"]);
assert.equal(schema("timeline.edit_mask_keyframe").geometry.properties.rotation.maximum, 360);
for (const curve of [null, "ease-in", [0, 1], [0, 0, 1, 1]]) {
  checkTool("timeline.add_keyframe", { at: 1, channel: "scale", value: 105, curve });
}
assert.throws(() => checkTool("timeline.add_keyframe", { channel: "scale", value: 100, curve: [0, 1, 2] }), /curve/);
assert.throws(() => checkTool("timeline.edit_mask_keyframe", { operation: "set", geometry: { enabled: true } }), /enabled/);
checkTool("desktop.control", { id: "field", action: "change", value: "" });
assert.throws(() => checkTool("desktop.control", { id: "", action: "change", value: "" }), /control.id/);
app.status.jobs = [{ id: "a", state: "running" }, { id: "b", state: "done" }];
app.cancel = async id => assert.equal(id, "a");
await assert.rejects(call("desktop.cancel_job", { id: "unknown" }), /Unknown job/);
await assert.rejects(call("desktop.cancel_job", { id: "b" }), /not running/);
assert.equal((await call("desktop.cancel_job", { id: "a" })).cancellationRequested, true);
app.importMedia = async () => [];
await assert.rejects(call("desktop.import_media", { paths: ["C:/empty"] }), /No media/);
const settings = { edits: [
  { tool: "timeline.set_keyframes", args: { points: [
    { channel: "scale", at: 1, value: 120, curve: "smooth" },
    { channel: "gain", at: 2, value: 80 }, { channel: "pan", timelineAt: 3, value: -50 },
  ] } },
  { tool: "timeline.move_keyframe", args: { channel: "scale", at: 1, to: 1.5 } },
  { tool: "timeline.add_mask", args: { shape: "rectangle" } },
  { tool: "timeline.edit_mask_keyframe", args: { operation: "set", at: 1, geometry: { width: 38 } } },
  { tool: "timeline.edit_corner_pin_keyframe", args: { operation: "set", at: 2, corners: [[0, 0], [1, 0], [0, 1], [1, 1]] } },
  { tool: "timeline.set_chroma_key", args: { color: "#00ff00" } },
  { tool: "color.apply_cst", args: { presetId: "slog3-709" } },
  { tool: "color.apply_grade", args: { lift: [0.1, 0, 0], curves: { all: [[0.4, 0.5]] } } },
  { tool: "color.edit_node", args: { index: 1, exposure: 0.3 } },
  { tool: "audio.set_strip", args: { strip: { gain: 85, pan: 5 } } },
  { tool: "audio.set_bus", args: { role: "music", strip: { gain: 40 } } },
  { tool: "audio.master", args: { master: { fx: { compressorDb: -18, ratio: 3, limiterDb: -1 } }, smoothEdges: true } },
] };
await call("project.apply_edits", { ...settings, dryRun: true });
assert.equal(commits, 0);
await call("project.apply_edits", settings);
assert.equal(commits, 1);
const shot = app.project.clips[0];
assert.equal(shot.grades[1].exposure, 0.3);
assert.deepEqual(shot.grades[1].curves.red, []);
assert.equal(shot.audioStrip.gain, 85);
assert.equal(app.project.audioMix.buses.music.gain, 40);
assert.equal(app.project.audioMix.master.fx.limiterDb, -1);
assert.equal(shot.chromaKey.color, "#00ff00");
assert.equal(shot.masks[0].keys[0].width, 38);
assert.equal((await call("timeline.list_geometry_keyframes", { kind: "cornerPin" })).count, 1);
const points = await call("timeline.list_keyframes");
assert.deepEqual(points.keys.map(k => k.at), [1.5, 2, 3]);
assert.deepEqual(points.keys[0].curve, [0, 1]);
await call("timeline.remove_keyframe", { channel: "pan", at: 3 });
assert.equal((await call("timeline.list_keyframes")).count, 2);
await assert.rejects(call("timeline.set_keyframes", { points: [{ channel: "scale", value: -2, at: 1 }] }), /scale/);
assert.equal((await call("desktop.list_actions", { query: "aspect" })).items[0].id, "canvas");
await call("desktop.run_action", { id: "canvas" });
assert.equal(commands, 1);
await assert.rejects(call("desktop.run_action", { id: "missing" }), /unavailable/);
assert.equal((await call("desktop.remove_background", { clipId: "shot" })).jobId, "shot-media");
assert.equal((await call("desktop.export", { format: "hevc", outPath: "video.mp4" })).jobId, "hevc");
const { rightClipIds } = await call("timeline.split_clip", { clipId: "shot", at: 5 });
await call("timeline.set_transition", { clipId: rightClipIds[0], kind: "dissolve", duration: 0.4 });
assert.equal(app.project.clips[1].transition.from, "shot");

// Invoke the same standalone bridge that AI Studio saves, outside the checkout.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cutlane-studio-"));
try {
  const cli = path.join(tmp, "bridge.mjs");
  execFileSync(process.execPath, ["scripts/build-agent-bridge.mjs", cli]);
  const invoke = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: tmp, encoding: "utf8" }));
  assert.equal(invoke("--list-tools").tools.length, tools.length);
  assert.throws(() => invoke("--session", tmp, "--exec", "desktop.import_media", "--args",
    JSON.stringify({ paths: [cli, path.join(tmp, "missing.mp4")] })), /Media path unavailable/);
  assert.ok(!fs.readdirSync(tmp).some(file => file.endsWith(".request")));
  fs.writeFileSync(path.join(tmp, "project.cutlane"), JSON.stringify(project));
  invoke("--project", "project.cutlane", "--exec", "project.apply_edits", "--args", JSON.stringify(settings));
  assert.equal(invoke("--project", "project.cutlane", "--inspect").audioMix.master.fx.limiterDb, -1);

  const pending = promisify(execFile)(process.execPath, [cli, "--session", tmp, "--inspect"], { cwd: tmp, timeout: 10000 });
  for (let tries = 0; tries < 100; tries++) {
    const name = fs.readdirSync(tmp).find(f => f.endsWith(".request"));
    if (name) {
      const request = JSON.parse(fs.readFileSync(path.join(tmp, name), "utf8"));
      assert.equal(request.tool, "project.get_state");
      const result = await call(request.tool, request.args);
      fs.writeFileSync(path.join(tmp, "answer.tmp"), JSON.stringify({ ok: true, result }));
      fs.renameSync(path.join(tmp, "answer.tmp"), path.join(tmp, request.id + ".response"));
      break;
    }
    await delay(50);
  }
  const response = JSON.parse((await pending).stdout);
  assert.equal(response.clips.length, 2);
  assert.equal(response.mode, "Edit");
  console.log("Shared editor tools, live dispatch, local transport and standalone bridge passed.");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
