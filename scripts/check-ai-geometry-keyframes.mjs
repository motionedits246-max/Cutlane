import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { executeAiTool, formatToolSchemasForPrompt } = await server.ssrLoadModule("/src/ai-agent-tools.ts");
  const { emptyProject, createTrack, newClip } = await server.ssrLoadModule("/src/model.ts");
  const { createMask, maskAt } = await server.ssrLoadModule("/src/mask.ts");
  const { fullFrame, cornerPinAt } = await server.ssrLoadModule("/src/corner-pin.ts");
  const track = createTrack("video");
  const asset = { id: "image-1", kind: "image", path: "/unused/image.png", name: "Sample still", duration: 5 };
  const ellipse = createMask("ellipse"), circle = createMask("circle");
  const baseClip = { ...newClip(track, 4, asset), masks: [ellipse, circle] };
  const base = { ...emptyProject(), tracks: [track], clips: [baseClip], assets: [asset] };
  let project = base, count = 0, allowEdits = true;
  const runtime = {
    getProject: () => project, getPlayhead: () => 4.5, getSelectedClipId: () => baseClip.id,
    getActivePermissions: () => ({ editTimeline: allowEdits }),
    commitProject(update) { project = update(project); count++; },
  };
  const exec = (tool, args) => executeAiTool(`timeline.${tool}`, args, runtime);
  const mask = () => project.clips[0].masks[0];
  const pins = () => project.clips[0].cornerPin;
  assert.match(formatToolSchemasForPrompt(), /timeline\.edit_corner_pin_keyframe/);

  const names = JSON.parse(await exec("list_geometry_keyframes", { kind: "mask" }));
  assert.deepEqual(names.masks.map(({ id, shape }) => ({ id, shape })), [
    { id: ellipse.id, shape: "ellipse" }, { id: circle.id, shape: "circle" },
  ]);
  await assert.rejects(exec("edit_mask_keyframe", { operation: "set", geometry: { opacity: 90 } }), /maskId/);
  const editMask = (args) => exec("edit_mask_keyframe", { maskId: ellipse.id, ...args });
  await editMask({ operation: "set", geometry: { x: 40, width: 50 } });
  assert.equal(mask().keys[0].at, 0.5, "defaults to playhead relative to the clip");
  assert.equal(mask().keys[0].height, ellipse.height, "unspecified fields retain their actual value");
  await editMask({ operation: "set", timelineAt: 5, geometry: { x: 80, width: 90, opacity: 75, feather: 20 } });
  assert.equal(maskAt(mask(), .75).width, 70);
  assert.equal(maskAt(mask(), .75).opacity, 87.5);
  assert.equal(maskAt(mask(), 1).feather, 20);
  await editMask({ operation: "set", at: .5, geometry: { y: 47 } });
  assert.equal(mask().keys[0].width, 50, "updating one field preserves the others at that frame");
  await assert.rejects(editMask({ operation: "move", at: .5, to: 1 }), /already exists/);
  await editMask({ operation: "move", at: 1, toTimelineAt: 5.5 });
  assert.equal(mask().keys[1].at, 1.5);
  await editMask({ operation: "remove", timelineAt: 4.5 });
  assert.equal(mask().keys.length, 1);
  assert.equal(mask().keys[0].opacity, 75);
  const snapshot = project;
  await assert.rejects(editMask({ operation: "set", at: null, geometry: { opacity: 90 } }), /within the clip/);
  await assert.rejects(editMask({ operation: "set", at: 2, geometry: { x: 1, opacity: 200 } }), /must be between/);
  assert.strictEqual(project, snapshot);
  assert.equal(baseClip.masks[0].keys.length, 0);
  await exec("edit_mask_keyframe", { maskId: circle.id, operation: "set", at: 0, geometry: { height: 20 } });
  assert.equal(project.clips[0].masks[1].keys[0].width, 20);

  const editCorner = (args) => exec("edit_corner_pin_keyframe", args);
  const trapezoid = [[.1,.1],[.9,.1],[0,.9],[1,.9]];
  await editCorner({ operation: "set", at: 0, corners: fullFrame });
  await editCorner({ operation: "set", at: 1, corners: trapezoid });
  assert.equal(cornerPinAt(pins(), .5)[0][0], .05);
  assert.equal(project.clips[0].fit, "stretch");
  await assert.rejects(editCorner({ operation: "set", at: 2, corners: [[0,0],[1,1],[0,1],[1,0]] }), /convex quadrilateral/);
  await assert.rejects(editCorner({ operation: "set", at: 2, corners: [[1,1],[0,1],[1,0],[0,0]] }), /collapse between keyframes/);
  assert.equal(pins().length, 2);
  await editCorner({ operation: "move", at: 1, to: 2 });
  assert.equal(pins()[1].at, 2);
  assert.deepEqual(pins()[1].corners, trapezoid);
  allowEdits = false;
  const inspected = JSON.parse(await exec("list_geometry_keyframes", { kind: "cornerPin" }));
  assert.equal(inspected.count, 2);
  assert.deepEqual(inspected.keys[0].corners, fullFrame);
  await assert.rejects(editCorner({ operation: "remove", at: 0 }), /Permission denied/);
  allowEdits = true;
  await editCorner({ operation: "remove", at: 0 });
  await editCorner({ operation: "remove", at: 2 });
  assert.equal(pins(), undefined);
  const statusBefore = count;
  project = { ...project, assets: [{ ...asset, kind: "audio" }] };
  await assert.rejects(editCorner({ operation: "set", at: 0, corners: fullFrame }), /video or image clip/);
  project = { ...project, tracks: [{ ...track, locked: true }] };
  await assert.rejects(editMask({ operation: "remove", at: 1.5 }), /source track is locked/);
  assert.equal(count, statusBefore, "failures did not commit edits");
  console.log("AI geometry keys: verified mask discovery, partial edits, interpolation, time moves, pin crossing guards, read-only access, and no partial commits.");
} finally {
  await server.close();
}
