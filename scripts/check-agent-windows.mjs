// Integration smoke test for a staged Windows package with WebView2.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const packageDir = path.resolve(process.argv[2] ?? "agent-windows");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "cutlane-live-"));
const file = name => path.join(work, name);
const session = file("session");
const project = file("project.cutlane");
const media = file("input.mp4");
const output = file("edited.mp4");
const cli = path.join(packageDir, "cutlane-ai-cli.mjs");
let pid;
function run(...args) {
  return JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: work, encoding: "utf8", timeout: 160000 }));
}
const state = () => run("--session", session, "--inspect");
const call = (tool, args = {}) => run("--session", session, "--exec", tool, "--args", JSON.stringify(args));
async function until(test, description) {
  for (let i = 0; i < 60; i++) {
    const current = state();
    if (test(current)) return current;
    await pause(500);
  }
  throw new Error(`Editor did not finish ${description}.`);
}

try {
  execFileSync(path.join(packageDir, "media-tools", "ffmpeg.exe"), ["-v", "error",
    "-f", "lavfi", "-i", "testsrc2=s=320x240:r=30:d=3", "-f", "lavfi", "-i", "sine=f=440:d=3",
    "-c:v", "mpeg4", "-c:a", "aac", media]);
  run("--project", project, "--exec", "project.create", "--args", JSON.stringify({ mediaPath: media }));
  const nativeOutput = file("native.mp4");
  run("--project", project, "--exec", "export.render", "--args", JSON.stringify({ outPath: nativeOutput }));
  assert.ok(fs.statSync(nativeOutput).size > 0);
  console.log("Native renderer verified.");
  // A centered dissolve pads the incoming clip and changes its dimensions
  // during the fade. Check the rendered pixels as well as process success.
  const ffmpeg = path.join(packageDir, "media-tools", "ffmpeg.exe");
  const colors = file("colors.mp4");
  const transition = file("transition.cutlane");
  const rendered = file("transition.mp4");
  execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i",
    "color=red:s=320x240:r=30:d=3,drawbox=color=blue:t=fill:enable='gte(t,1.4)'", "-c:v", "mpeg4", colors]);
  const edit = (tool, args) => run("--project", transition, "--exec", tool, "--args", JSON.stringify(args));
  edit("project.create", { mediaPath: colors, width: 320, height: 240, fps: 30 });
  edit("timeline.keep_range", { start: 0, end: 2.8 });
  const incoming = edit("timeline.split_clip", { at: 1.4 }).rightClipIds[0];
  edit("timeline.set_transition", { clipId: incoming, kind: "dissolve", duration: 0.5 });
  edit("timeline.set_keyframes", { clipId: incoming, points: [
    { channel: "scale", at: 0, value: 100 }, { channel: "scale", at: 1, value: 108 },
  ] });
  edit("export.render", { engine: "native", outPath: rendered });
  const pixel = time => execFileSync(ffmpeg, ["-v", "error", "-ss", time, "-i", rendered, "-frames:v", "1",
    "-vf", "crop=8:8,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]);
  const mid = pixel("1.4");
  assert.ok(pixel("0.8")[0] > 200 && pixel("2.1")[2] > 200 && mid[0] > 55 && mid[2] > 55,
    `Expected red, blended, then blue frames. Midpoint RGB was ${[...mid]}.`);
  console.log("Animated scale on incoming dissolve rendered and blended correctly.");
  pid = run("--launch-desktop", path.join(packageDir, "cutlane.exe"), "--session", session, "--project", project).pid;
  const opened = await until(s => !s.home && !s.busy && s.projectPath, "opening the project");
  const clipId = opened.clips[0].id;
  call("desktop.select", { clipIds: [clipId], at: 0.5 });
  assert.deepEqual(state().selection, [clipId]);
  assert.ok(call("desktop.list_actions", { query: "audio-mixer" }).items.some(i => i.id === "audio-mixer"));
  assert.ok(call("desktop.list_controls").count > 0);
  assert.throws(() => call("desktop.cancel_job", { id: "does-not-exist" }), /Unknown job/);
  assert.throws(() => call("desktop.import_media", { paths: [colors, file("missing.mp4")] }), /Media path unavailable/);
  assert.equal(state().assets, opened.assets);
  console.log("WebView2 selection and action discovery verified.");
  call("project.apply_edits", { edits: [
    { tool: "timeline.cut_range", args: { start: 1, end: 2, ripple: true } },
    { tool: "color.apply_grade", args: { clipId, exposure: 0.25 } },
    { tool: "audio.master", args: { master: { gain: 90 } } },
    { tool: "timeline.add_text_title", args: { text: "Cutlane", duration: 1 } },
  ] });
  assert.equal(state().duration, 2);
  call("desktop.save");
  const doc = JSON.parse(fs.readFileSync(project, "utf8"));
  assert.equal(doc.clips.length, 3);
  assert.equal(doc.audioMix.master.gain, 90);
  assert.equal(doc.clips.find(c => c.id === clipId).grades[0].exposure, 0.25);
  const { jobId } = call("desktop.export", { format: "h264", quality: "fast", outPath: output });
  await until(s => {
    const job = s.jobs.find(j => j.id === jobId);
    if (job?.state === "failed") throw new Error(job.detail || "Desktop export failed.");
    return job?.state === "done";
  }, "export");
  const seconds = execFileSync(path.join(packageDir, "media-tools", "ffprobe.exe"),
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", output], { encoding: "utf8" });
  assert.ok(Math.abs(Number(seconds) - 2) < 0.1);
  console.log("Windows live edit, grading, mastering, save and rendered duration verified.");
} finally {
  if (pid) {
    try { process.kill(pid); } catch (error) { if (error.code !== "ESRCH") throw error; }
    await pause(1000);
  }
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
