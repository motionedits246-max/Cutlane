import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { executeTool } from "./agent/runtime.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cutlane media "));
const file = name => path.join(tmp, name);
const media = file("three colors.mp4");
const project = file("edit.cutlane");
const output = file("cut.mp4");
function exec(tool, args) {
  return executeTool(tool, args, project);
}
function ff(name, ...args) {
  const bin = process.platform === "win32" ? name + ".exe" : name;
  const local = path.resolve(process.env.CUTLANE_FFMPEG_DIR ?? "media-tools", bin);
  return execFileSync(fs.existsSync(local) ? local : bin, ["-v", "error", ...args]);
}

try {
  ff("ffmpeg", ...["red", "green", "blue"].flatMap(c => ["-f", "lavfi", "-i", `color=c=${c}:s=320x240:r=30:d=1`]),
    "-f", "lavfi", "-i", "sine=f=440:d=3", "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
    "-map", "[v]", "-map", "3:a", "-c:v", "mpeg4", "-c:a", "aac", media);
  const original = fs.readFileSync(media);
  exec("project.create", { mediaPath: media });
  assert.throws(() => exec("project.create", {}), /exists/);
  const cut = exec("timeline.cut_range", { start: 1, end: 2, ripple: true });
  assert.equal(cut.state.duration, 2);
  assert.deepEqual(cut.state.clips.map(c => c.source), [0, 2]);
  exec("export.render", { outPath: output, engine: "cuts" });
  assert.throws(() => exec("export.render", { outPath: output, engine: "cuts" }), /exists/);
  const info = JSON.parse(ff("ffprobe", "-of", "json", "-show_streams", output));
  assert.deepEqual(info.streams.map(s => s.codec_type), ["video", "audio"]);
  assert.equal(+info.streams[0].nb_frames, 60);
  for (const s of info.streams) assert.ok(Math.abs(+s.duration - 2) < 0.04);
  for (const [time, expected] of [["0.5", 0], ["1.5", 2]]) {
    const pixel = ff("ffmpeg", "-ss", time, "-i", output, "-frames:v", "1", "-vf", "scale=1:1",
      "-pix_fmt", "rgb24", "-f", "rawvideo", "-");
    assert.ok(pixel[expected] > 230 && pixel[1] < 20);
  }
  const { assetId } = exec("assets.import_media", { mediaPath: media });
  const appended = exec("timeline.place_asset", { assetId, source: 1, duration: 1 });
  assert.equal(appended.state.duration, 3);
  exec("timeline.add_text_title", { text: "Hello" });
  assert.throws(() => exec("export.render", { engine: "cuts", outPath: file("invalid.mp4") }), /plain video/);
  assert.ok(!fs.existsSync(file("invalid.mp4")));
  assert.deepEqual(fs.readFileSync(media), original);
  console.log("Real MP4 source, ripple edit, frame colors, two-second audio/video and overwrite protection passed.");
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
