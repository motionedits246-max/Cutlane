import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { curvePresets, curveProgress, cropCurve } = await server.ssrLoadModule("/src/transform-curves.ts");
  const { createTrack, newClip, poseAt } = await server.ssrLoadModule("/src/model.ts");
  const { editAiKeyframes, listAiKeyframes } = await server.ssrLoadModule("/src/ai-keyframes.ts");
  const close = (a, b, label, epsilon = 1e-6) => assert(Math.abs(a-b) < epsilon, `${label}: ${a} vs ${b}`);
  const free = [0, 1/3, 0, 2/3];
  close(curveProgress(.5, [0, 0]), .125, "legacy cubic-in");
  close(curveProgress(.125, free), .5, "invert input time before evaluating progress");
  assert.equal(curvePresets.filter(({ curve }) => curve).length, 15);
  const z = curvePresets.find(({ id }) => id === "z").curve;
  assert(curveProgress(.25, z) > .35 && curveProgress(.75, z) < .65, "Z moves quickly at both ends and eases through the middle");
  for (const { label, curve } of curvePresets) {
    if (!curve) continue;
    assert.equal(curveProgress(0, curve), 0);
    assert.equal(curveProgress(1, curve), 1);
    const trimStart = .12, trimEnd = .72, cropped = cropCurve(curve, trimStart, trimEnd);
    const from = curveProgress(trimStart, curve), to = curveProgress(trimEnd, curve);
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      close(curveProgress(t, cropped), (curveProgress(trimStart + (trimEnd - trimStart) * t, curve) - from) / (to - from), label);
    }
  }
  const clip = { ...newClip(createTrack("video"), 3), length: 2, label: "Graph", keys: [
    { at: 0, scale: 100, opacity: 100 },
    { at: 1, scale: 200, opacity: 0, curves: { scale: free, opacity: [0, 0] } },
    { at: 2, scale: 120 },
  ] };
  close(poseAt(JSON.parse(JSON.stringify(clip)), .125).scale, 150, "round-trip free scale", 1e-4);
  close(poseAt(clip, .5).opacity, 87.5, "unaffected legacy sibling channel");
  const ai = editAiKeyframes("timeline.move_keyframe", clip, { channel: "scale", at: 1, to: 1.5 }, 30, 3).clip;
  const scale = JSON.parse(listAiKeyframes(ai, { channel: "scale" })).keys;
  assert.deepEqual(scale[1].curve, free, "moving a graph key with AI preserves its horizontal controls");
  assert.throws(() => editAiKeyframes("timeline.add_keyframe", clip, { channel: "gain", at: 1, value: 50, curve: free }, 30, 3), /two handles/);
  console.log("Keyframe graph: verified preset math, legacy easing, custom horizontal handles, trim parity, save round-trip, and AI moves.");
} finally {
  await server.close();
}
