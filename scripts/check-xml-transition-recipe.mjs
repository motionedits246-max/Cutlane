import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { applyXmlTransition, createXmlTransitionPreviewProject } = await server.ssrLoadModule("/src/xml-transition-recipe.ts");
  const { emptyProject, endOf, renderClips } = await server.ssrLoadModule("/src/model.ts");
  const { cutVisual } = await server.ssrLoadModule("/src/preset-cut-preview.ts");
  const still = (id) => ({ id, name: id, path: "/" + id + ".jpg", kind: "image", width: 640, height: 360, duration: 4, audio: false });
  const base = { ...emptyProject(), fps: 30, width: 640, height: 360 };
  const create = (transition, before = false) => createXmlTransitionPreviewProject(base, still("out"), still("in"), transition, before);

  for (const style of ["dissolve", "wipe", "push-left"]) {
    const recipe = { style, duration: 0.4 };
    const original = create(recipe, true);
    const ids = original.clips.map((clip) => clip.id).reverse();
    const [outgoing, incoming] = original.clips;
    const applied = applyXmlTransition(original, ids, recipe);
    assert.strictEqual(applied.clips[0], outgoing);
    const result = applied.clips[1];
    assert.deepEqual(result.transition && {
      kind: result.transition.kind,
      duration: result.transition.duration,
      from: result.transition.from,
      centered: result.transition.centered,
    }, { kind: style === "push-left" ? "t045" : style, duration: 0.4, from: outgoing.id, centered: true });
    assert.equal(result.start, incoming.start);
    assert.equal(result.length, incoming.length);
    assert.equal(result.opacity, incoming.opacity);
    assert.equal(result.fadeIn, incoming.fadeIn);
    assert(!incoming.transition);
    const at = incoming.start;
    assert(renderClips(applied).some(({ clip, from }) => clip.id === incoming.id && Math.abs(from - (at - 0.2)) < 1e-8));
    assert(renderClips(applied).some(({ clip, to }) => clip.id === outgoing.id && Math.abs(to - (at + 0.2)) < 1e-8));
  }
  const push = cutVisual("t045");
  assert.equal(push.mode, "slide");
  assert.equal(push.push, true);
  assert.equal(push.name, "Push Left");

  const recipe = { style: "dissolve", duration: 2.4 };
  const before = create(recipe, true);
  const after = create(recipe);
  assert(Math.abs(after.clips[1].transition.duration - recipe.duration) < 1e-8);
  assert.equal(endOf(before.clips[1]), endOf(after.clips[1]));
  assert.equal(base.clips.length, 0);
  const [a, b] = before.clips;
  const ids = [a.id, b.id];
  const trailing = { ...b, id: "trailing", start: endOf(b) };
  const withLegacy = { ...before, clips: [a, { ...b, transition: { from: a.id, kind: "t004", duration: .4 } }, trailing] };
  const replaced = applyXmlTransition(withLegacy, ids, recipe);
  assert.equal(replaced.clips[1].start, b.start);
  assert.strictEqual(replaced.clips[2], trailing);
  assert.equal(replaced.clips[1].transition?.centered, true);
  assert.throws(() => applyXmlTransition(before, [a.id], recipe), /exactly two/);
  assert.throws(() => applyXmlTransition(before, [a.id, "stale"], recipe), /no longer/);
  assert.throws(() => applyXmlTransition({ ...before, tracks: before.tracks.map((track) => ({ ...track, locked: true })) }, ids, recipe), /Unlock/);
  assert.throws(() => applyXmlTransition({ ...before, clips: [a, { ...b, trackId: "other" }] }, ids, recipe), /same video track/);
  assert.throws(() => applyXmlTransition({ ...before, clips: [a, { ...b, start: b.start + 0.1 }] }, ids, recipe), /no gap or overlap/);
  assert.throws(() => applyXmlTransition({ ...before, assets: [before.assets[0]] }, ids, recipe), /available video or image/);
  assert.throws(() => applyXmlTransition({ ...before, clips: [{ ...a, length: 1/30 }, { ...b, start: 1/30 }] }, ids, recipe), /too short/);
  assert.throws(() => applyXmlTransition(before, ids, { style: "arbitrary", duration: 1 }), /Unsupported/);
  assert.throws(() => applyXmlTransition(before, ids, { style: "wipe", duration: 6 }), /five seconds/);
  console.log("Native XML transitions and matching two-still sample preview passed.");
} finally {
  await server.close();
}
