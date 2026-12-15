import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { emptyProject, createTrack, newClip, poseAt } = await server.ssrLoadModule("/src/model.ts");
  const { recordEdit, undoEdit, redoEdit, editGroupCount, canUndoEditGroup, undoEditGroup, sameProjectEdit } =
    await server.ssrLoadModule("/src/project-history.ts");
  const { VIDEO_MOTION_GRAPHICS, videoMotionGraphicClip } = await server.ssrLoadModule("/src/motion-graphics-catalog.ts");
  const { titleMaskStyle, revealText, validTextVisual } = await server.ssrLoadModule("/src/preset-text.ts");
  const { bundledRecipe, validRecipe, withBundledCreatorPack } = await server.ssrLoadModule("/src/preset-downloads.ts");
  for (const [kind, count] of Object.entries({ transition: 19, animation: 5, effect: 4, text: 3 })) {
    const offline = withBundledCreatorPack().entries.filter((e) => e.kind === kind && e.category.startsWith("Creator Pack"));
    assert.equal(offline.length, count, kind);
    for (const { id } of offline) assert(validRecipe(kind, bundledRecipe(kind, id)), id);
    const live = withBundledCreatorPack({ version: 4, atlases: {}, entries: [offline[0]] }).entries;
    assert.equal(new Set(live.map(({ kind, id }) => `${kind}/${id}`)).size, 31, "Keep bundled Creator entries online without duplicating any.");
  }
  const base = emptyProject();
  let history = { past: [], current: base, future: [] };
  history = recordEdit(history, (p) => ({ ...p, name: "AI phase 1" }), "turn-A");
  history = recordEdit(history, (p) => ({ ...p, width: 1280 }), "turn-A");
  assert.equal(editGroupCount(history, "turn-A"), 2);
  assert.equal(canUndoEditGroup(history, "turn-A"), true);
  const reversed = undoEditGroup(history, "turn-A");
  assert.strictEqual(reversed.current, base);
  assert.equal(reversed.undoneGroup, "turn-A");
  assert.equal(redoEdit(redoEdit(reversed)).current.width, 1280);
  const manualAfter = recordEdit(history, (p) => ({ ...p, name: "manual" }));
  assert.equal(canUndoEditGroup(manualAfter, "turn-A"), false);
  assert.strictEqual(undoEditGroup(manualAfter, "turn-A"), manualAfter);
  const interleaved = recordEdit(manualAfter, (p) => ({ ...p, height: 720 }), "turn-A");
  assert.equal(canUndoEditGroup(interleaved, "turn-A"), false);
  assert.strictEqual(undoEditGroup(interleaved, "turn-A"), interleaved);
  const fresh = recordEdit(interleaved, (p) => ({ ...p, fps: 25 }), "turn-B");
  assert.equal(undoEditGroup(fresh, "turn-B").current.name, "manual");
  assert.equal(canUndoEditGroup(fresh, "turn-A"), false);
  assert.equal(canUndoEditGroup({ past: [], current: structuredClone(history.current), future: [] }, "turn-A"), false);
  assert.equal(canUndoEditGroup(undoEdit(history), "turn-B"), false);
  assert(sameProjectEdit({ clips: [{ x: 1 }] }, { clips: [{ x: 1 }] }));
  assert(!sameProjectEdit({ clips: [{ x: 1 }] }, { clips: [{ x: 2 }] }));
  const noOp = recordEdit(history, (p) => sameProjectEdit(p, { ...p }) ? p : { ...p }, "turn-C");
  assert.strictEqual(noOp, history);
  assert.equal(editGroupCount(noOp, "turn-C"), 0);

  assert.equal(VIDEO_MOTION_GRAPHICS.length, 30);
  const kinds = new Set();
  for (const preset of VIDEO_MOTION_GRAPHICS) {
    const clip = { ...newClip(createTrack("text"), 1), ...videoMotionGraphicClip(preset) };
    assert.equal(clip.label, preset.name);
    assert.equal(clip.length, preset.durationSec);
    assert.equal(clip.color, preset.accent);
    assert.equal(clip.text, preset.text);
    assert(validTextVisual(clip.textVisual));
    kinds.add(preset.animation);
    if (preset.animation === "wipe") {
      assert.notDeepEqual(titleMaskStyle(clip.textVisual, 0, clip.length), titleMaskStyle(clip.textVisual, clip.length, clip.length));
    } else if (preset.animation === "typewriter") {
      assert.equal(revealText(clip.text, clip.textVisual, 0), "");
      assert.equal(revealText(clip.text, clip.textVisual, clip.length), clip.text);
    } else {
      assert(clip.keys.length > 0);
      const start = poseAt(clip, 0), end = poseAt(clip, clip.length);
      assert(["x", "y", "scale", "opacity"].some((key) => start[key] !== end[key]));
    }
  }
  assert.equal(kinds.size, 6);
  console.log("Exact AI Undo history and all 30 motion graphic mappings passed.");
} finally {
  await server.close();
}
