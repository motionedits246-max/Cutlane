import "./check-keyframe-graph.mjs";
import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { executeAiTool, formatToolSchemasForPrompt } = await server.ssrLoadModule("/src/ai-agent-tools.ts");
  const { emptyProject, createTrack, newClip, poseAt } = await server.ssrLoadModule("/src/model.ts");
  const { readEnvelope } = await server.ssrLoadModule("/src/audio-mix.ts");
  const { recordEdit, undoEditGroup } = await server.ssrLoadModule("/src/project-history.ts");
  const track = createTrack("video"), other = createTrack("audio"), fps = 60;
  const clip = { ...newClip(track, 3), length: 4, label: "Intro" };
  const aside = { ...newClip(other, 0), length: 3 };
  const base = { ...emptyProject(), fps, tracks: [track, other], clips: [clip, aside] };
  let history = { current: base, past: [], future: [] }, selected = clip.id;
  let permissions = { editTimeline: true };
  let count = 0;
  const runtime = {
    getProject: () => history.current,
    getPlayhead: () => 4,
    getSelectedClipId: () => selected,
    getActivePermissions: () => permissions,
    commitProject(update) { count++; history = recordEdit(history, update, "ai-edit"); },
  };
  const exec = (suffix, args) => executeAiTool(`timeline.${suffix}`, args, runtime);
  const result = () => history.current.clips[0];
  assert.match(formatToolSchemasForPrompt(), /timeline\.set_keyframes/);
  assert.equal(
    await exec("set_keyframes", { points: [
      { channel: "size", timelineAt: 3, value: 100 },
      { channel: "scale", at: 1 / fps, value: 115 },
      { channel: "scale", at: 2 / fps, value: 120 },
      { channel: "rotation", at: 1 / fps, value: 25 },
      { channel: "x", at: 1, value: -25 },
      { channel: "y", at: 1, value: 10 },
      { channel: "opacity", at: 1, value: 90 },
      { channel: "volume", at: 0, value: 50 },
      { channel: "gain", timelineAt: 5, value: 150, curve: "ease-in" },
      { channel: "pan", value: -65 },
    ] }),
    'Set 10 keyframes on "Intro".',
  );
  assert.equal(count, 1, "a multi-channel edit is undoable as one change");
  assert.equal(base.clips[0].keys.length, 0, "the original snapshot stayed immutable");
  assert.equal(result().keys.length, 4);
  assert.equal(poseAt(result(), 1 / fps).scale, 115);
  assert.equal(poseAt(result(), 2 / fps).scale, 120, "adjacent frames stay distinct at 60 fps");
  assert.equal(poseAt(result(), 1).rotation, 25);
  assert.equal(poseAt(result(), 1).x, -25);
  assert.equal(poseAt(result(), 1).y, 10);
  assert.equal(poseAt(result(), 1).opacity, 90);
  assert.equal(readEnvelope(result().audioAutomation.gain, 1, 100), 75);
  assert.equal(readEnvelope(result().audioAutomation.pan, 1, 0), -65);

  await exec("add_keyframe", { channel: "scale", at: 1 / fps, value: 117, curve: "smooth" });
  await assert.rejects(exec("move_keyframe", { channel: "scale", at: 1 / fps, to: 2 / fps }), /already has a keyframe/);
  await exec("move_keyframe", { channel: "scale", at: 1 / fps, toTimelineAt: 4 });
  assert.equal(result().keys.find((key) => key.at === 1 / fps).rotation, 25);
  assert(!("scale" in result().keys.find((key) => key.at === 1 / fps)));
  assert.deepEqual(result().keys.find((key) => key.at === 1).curves.scale, [0, 1]);
  await exec("remove_keyframe", { channel: "scale", timelineAt: 4 });
  assert.equal(result().keys.find((key) => key.at === 1).x, -25);
  assert.equal(result().keys.find((key) => key.at === 1).curves, undefined);
  await assert.rejects(exec("remove_keyframe", { channel: "scale", timelineAt: 4 }), /No scale keyframe/);

  const before = history.current;
  await assert.rejects(exec("set_keyframes", { points: [
    { channel: "scale", at: 1, value: 200 },
    { channel: "opacity", at: 2, value: 300 },
  ] }), /opacity must be between 0 and 100/);
  assert.strictEqual(history.current, before, "invalid final point must not apply earlier points");
  await assert.rejects(exec("add_keyframe", { channel: "nonsense", at: 1, value: 100 }), /Choose x/);
  await assert.rejects(exec("add_keyframe", { channel: "opacity", at: 4.5, value: 90 }), /within "Intro"/);
  await assert.rejects(exec("add_keyframe", { channel: "opacity", at: 1, timelineAt: 4, value: 90 }), /not both/);
  await assert.rejects(exec("add_keyframe", { channel: "opacity", at: 1, value: Infinity }), /finite number/);
  await assert.rejects(exec("add_keyframe", { channel: "opacity", at: 1, value: 90, curve: [1.1, 1] }), /handles from 0 to 1/);

  permissions = { editTimeline: false };
  const inspected = JSON.parse(await exec("list_keyframes", { clipId: clip.id, channel: "size", limit: 1 }));
  assert.equal(inspected.count, 2);
  assert.equal(inspected.nextOffset, 1);
  assert.equal(inspected.keys[0].value, 100);
  assert.equal(JSON.parse(await exec("list_keyframes", { channel: "scale", offset: 1 })).keys[0].value, 120);
  await assert.rejects(exec("add_keyframe", { channel: "opacity", at: 1, value: 90 }), /Permission denied/);

  permissions.editTimeline = true;
  selected = undefined;
  await assert.rejects(exec("remove_keyframe", { channel: "scale", at: 0 }), /Select a clip/);
  selected = clip.id;
  assert.strictEqual(undoEditGroup(history, "ai-edit").current, base, "normal grouped Undo restores the original");
  history = { ...history, current: { ...history.current, tracks: [{ ...track, locked: true }, other] } };
  await assert.rejects(exec("remove_keyframe", { channel: "scale", at: 0 }), /source track is locked/);
  assert.equal(JSON.parse(await exec("list_keyframes", { channel: "scale" })).count, 2, "locked clips may still be inspected");
  console.log("AI keyframes: verified frame-exact multi-axis scale/transform, audio automation, easing, atomic bounds, inspect, locks, and grouped undo.");
} finally {
  await server.close();
}
