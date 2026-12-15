#!/usr/bin/env node
/**
 * Automated round-trip verification for Cutlane AI CLI, MCP --stdio,
 * Clip schema integrity, and permission enforcement.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CLI = path.resolve("scripts/cutlane-ai-cli.mjs");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cutlane-ai-test-"));
const projFile = path.join(tmpDir, "test.cutlane");

try {
  // 1. Seed a valid Cutlane project file
  const initialDoc = {
    version: 1,
    project: {
      id: "proj-test-1",
      name: "CLI Roundtrip Test",
      width: 1920,
      height: 1080,
      fps: 30,
      background: "#0B1117",
      tracks: [
        { id: "t-text", name: "Text", kind: "text", muted: false, hidden: false, locked: false },
        { id: "t-video", name: "Video 1", kind: "video", muted: false, hidden: false, locked: false },
        { id: "t-audio", name: "Audio 1", kind: "audio", muted: false, hidden: false, locked: false },
      ],
      assets: [],
      clips: [
        {
          id: "clip-1",
          trackId: "t-video",
          label: "Main Clip",
          start: 0,
          source: 0,
          length: 6,
          rate: 1,
          x: 0,
          y: 0,
          scale: 100,
          rotation: 0,
          opacity: 100,
          volume: 100,
          fit: "contain",
          look: "none",
          effects: [],
          fadeIn: 0,
          fadeOut: 0,
          keys: [],
          color: "#FFFFFF",
          fontSize: 7,
        },
      ],
    },
  };
  fs.writeFileSync(projFile, JSON.stringify(initialDoc, null, 2), "utf8");

  // 2. Test timeline.add_text_title and verify exact Cutlane Clip schema
  const addOut = JSON.parse(
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "timeline.add_text_title",
      "--args",
      JSON.stringify({ text: "HELLO CUTLANE", duration: 3.5, start: 1 }),
    ], { encoding: "utf8" }),
  );
  assert.equal(addOut.ok, true);

  const afterAdd = JSON.parse(fs.readFileSync(projFile, "utf8")).project;
  assert.equal(afterAdd.clips.length, 2);
  const titleClip = afterAdd.clips[1];
  assert.equal(titleClip.trackId, "t-text");
  assert.equal(titleClip.source, 0);
  assert.equal(titleClip.length, 3.5);
  assert.equal(titleClip.rate, 1);
  assert.equal(titleClip.y, 29);
  assert.equal(titleClip.scale, 100);
  assert.equal(titleClip.opacity, 100);
  assert.equal(titleClip.volume, 100);
  assert.equal(titleClip.fit, "contain");
  assert.equal(titleClip.look, "none");
  assert.deepEqual(titleClip.effects, []);
  assert.deepEqual(titleClip.keys, []);
  assert.equal(titleClip.fontSize, 7);
  assert.equal(titleClip.color, "#FFFFFF");
  assert.equal("duration" in titleClip, false, "Must not write legacy duration field");
  assert.equal("speed" in titleClip, false, "Must not write legacy speed field");
  assert.equal("offset" in titleClip, false, "Must not write legacy offset field");
  assert.equal("textColor" in titleClip, false, "Must not write legacy textColor field");
  assert.equal("textSize" in titleClip, false, "Must not write legacy textSize field");

  // 3. Test timeline.set_speed prints real rate (never undefinedx)
  const speedOut = JSON.parse(
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "timeline.set_speed",
      "--args",
      JSON.stringify({ clipId: "clip-1", speed: 1.5 }),
    ], { encoding: "utf8" }),
  );
  assert.equal(speedOut.ok, true);
  assert.match(speedOut.message, /1\.5x/);
  assert.equal(speedOut.message.includes("undefined"), false);

  // 4. Test timeline.add_keyframe and color.apply_resolve_tree
  const kfOut = JSON.parse(
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "timeline.add_keyframe",
      "--args",
      JSON.stringify({ clipId: "clip-1", channel: "scale", at: 1, value: 118 }),
    ], { encoding: "utf8" }),
  );
  assert.equal(kfOut.ok, true);

  const colorOut = JSON.parse(
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "color.apply_resolve_tree",
      "--args",
      JSON.stringify({ clipId: "clip-1", stock: "kodak-2383" }),
    ], { encoding: "utf8" }),
  );
  assert.equal(colorOut.ok, true);

  const afterEdits = JSON.parse(fs.readFileSync(projFile, "utf8")).project;
  assert.equal(afterEdits.clips[0].rate, 1.5);
  assert.equal(afterEdits.clips[0].keys[0].scale, 118);
  assert.equal(afterEdits.clips[0].grades.length, 4);

  // 5. Test permission enforcement via env vars
  let colorDenied = false;
  try {
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "color.apply_resolve_tree",
      "--args",
      JSON.stringify({ stock: "cinema-35mm" }),
    ], { encoding: "utf8", env: { ...process.env, CUTLANE_ALLOW_COLOR: "false" }, stdio: "pipe" });
  } catch (err) {
    colorDenied = String(err.stderr || "").includes("Permission denied");
  }
  assert.equal(colorDenied, true, "CUTLANE_ALLOW_COLOR=false must block color tools");

  let timelineDenied = false;
  try {
    execFileSync(process.execPath, [
      CLI,
      "--project",
      projFile,
      "--exec",
      "timeline.set_speed",
      "--args",
      JSON.stringify({ speed: 2 }),
    ], { encoding: "utf8", env: { ...process.env, CUTLANE_ALLOW_TIMELINE: "false" }, stdio: "pipe" });
  } catch (err) {
    timelineDenied = String(err.stderr || "").includes("Permission denied");
  }
  assert.equal(timelineDenied, true, "CUTLANE_ALLOW_TIMELINE=false must block timeline tools");

  // 6. A desktop-generated profile can use only its chosen project.
  const unrelatedFile = path.join(tmpDir, "unrelated.cutlane");
  fs.writeFileSync(unrelatedFile, JSON.stringify(initialDoc), "utf8");
  const scopedEnv = { ...process.env, CUTLANE_PROJECT_PATH: projFile };
  const scopedInspect = JSON.parse(execFileSync(process.execPath, [
    CLI, "--inspect",
  ], { encoding: "utf8", env: scopedEnv }));
  assert.equal(scopedInspect.name, "CLI Roundtrip Test");
  assert.throws(() => execFileSync(process.execPath, [
    CLI, "--project", unrelatedFile, "--inspect",
  ], { encoding: "utf8", env: scopedEnv, stdio: "pipe" }), (error) => /limited to its selected Cutlane project/.test(error.stderr));
  const requestedAssetPath = path.join(tmpDir, "..", "cutlane-not-written.svg");
  const scopedAsset = JSON.parse(execFileSync(process.execPath, [
    CLI, "--exec", "assets.generate_svg_asset", "--args", JSON.stringify({ outPath: requestedAssetPath }),
  ], { encoding: "utf8", env: scopedEnv }));
  assert.equal(path.dirname(scopedAsset.output), fs.realpathSync(tmpDir));
  assert.notEqual(scopedAsset.output, requestedAssetPath);
  assert.match(fs.readFileSync(scopedAsset.output, "utf8"), /<svg /);

  // 7. Test MCP JSON-RPC 2.0 --stdio server
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, "--stdio"], {
      env: { ...process.env, CUTLANE_ALLOW_COLOR: "false" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const responses = [];
    let buf = "";
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let idx;
      while ((idx = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (line) responses.push(JSON.parse(line));
      }
      if (responses.length >= 4) {
        child.kill();
      }
    });
    child.on("close", () => {
      try {
        assert.equal(responses.length, 4, `Expected 4 MCP responses, got ${responses.length}`);
        assert.equal(responses[0].id, 1);
        assert.equal(responses[0].result.serverInfo.name, "cutlane-ai-cli");
        assert.equal(responses[1].id, 2);
        assert.ok(responses[1].result.tools.length >= 14);
        assert.equal(responses[2].id, 3);
        assert.equal(responses[2].result.isError, false);
        assert.equal(responses[3].id, 4);
        assert.equal(responses[3].result.isError, true);
        assert.ok(responses[3].result.content[0].text.includes("Permission denied"));
        resolve();
      } catch (e) {
        reject(e);
      }
    });
    child.on("error", reject);

    const reqs = [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "project.get_state", arguments: { projectPath: projFile } } },
      { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "color.apply_resolve_tree", arguments: { projectPath: projFile, stock: "kodak-2383" } } },
    ];
    for (const r of reqs) {
      child.stdin.write(`${JSON.stringify(r)}\n`);
    }
    child.stdin.end();
  });

  console.log("AI CLI, Clip schema, permissions, and MCP --stdio checks passed.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
