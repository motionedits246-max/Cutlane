import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFile } from "node:fs/promises";

const url = (name) => new URL(`../src/preset-studio/${name}.ts`, import.meta.url);
async function moduleUrl(name, rewrite = (source) => source) {
  const { outputText } = ts.transpileModule(rewrite(await readFile(url(name), "utf8")), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
}
const stage = await moduleUrl("frame-spike");
const resolveStage = (s) => s.replace('"./frame-spike"', JSON.stringify(stage));
const revealModule = await moduleUrl("reveal", resolveStage);
const { revealPose, revealPixel, defaultReveal } = await import(revealModule);
const effectModule = await moduleUrl("effect", (s) => resolveStage(s).replace('"./reveal"', JSON.stringify(revealModule)));
const fx = await import(effectModule);
const portable = await import(await moduleUrl("portable", (s) => s.replace('"./effect"', JSON.stringify(effectModule))));

test("saving a preset packs final settings only, in canonical order", () => {
  const a = fx.snapshot({ ...fx.initialEffect, name: " My dissolve ", undo: [{ operation: "cutout" }],
    previews: ["data:image/png;base64,AAAA"], inputA: "C:/secret/photo.png" });
  const b = fx.snapshot({ fitB: "cover", curve: "linear", frames: 60, fitA: "cover", name: "My dissolve", version: 1 });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(Object.keys(a), ["version", "name", "frames", "fitA", "fitB", "curve"]);
});
test("invalid version, frame count, curve and fit are rejected", () => {
  for (const change of [{ version: 0 }, { frames: NaN }, { frames: 29 }, { frames: 151 }, { frames: 30.5 },
    { curve: "other" }, { fitA: "stretch" }, { name: " " }]) {
    assert.throws(() => fx.snapshot({ ...fx.initialEffect, ...change }));
  }
});
test("indexed dissolve has exact endpoints and repeatable out-of-order seeks", () => {
  const effect = fx.snapshot({ ...fx.initialEffect, frames: 31, curve: "smooth" });
  assert.deepEqual([30, 0, 15, 9, 15, 0].map(i => fx.opacityB(effect, i)), [1, 0, 0.5, 0.216, 0.5, 0]);
  assert.throws(() => fx.opacityB(effect, 31));
});
test("fit is centered and output dimensions are bounded for opaque MP4", () => {
  assert.deepEqual(fx.placement(100, 100, 200, 100, "cover"), [-50, 0, 200, 100]);
  assert.deepEqual(fx.placement(100, 100, 200, 100, "contain"), [0, 25, 100, 50]);
  assert.deepEqual(fx.outputSize(1080, 1920), { width: 1080, height: 1920 });
  assert.throws(() => fx.outputSize(1920, 1081));
  assert.throws(() => fx.outputSize(1920, 1920));
});


test("reveal uses the same registered B, without double alpha at the handoff", () => {
  const { reveal } = fx.snapshot({ ...fx.initialEffect, reveal: { ...defaultReveal, png: "not saved" } });
  assert.deepEqual(reveal, defaultReveal);
  assert.deepEqual(revealPose(reveal, 0, 101), { subject: false, offsetY: 1, fullB: 0 });
  assert.deepEqual(revealPose(reveal, 62, 101), { subject: true, offsetY: 0, fullB: 0 });
  assert.deepEqual(revealPose(reveal, 88, 101), { subject: false, offsetY: 0, fullB: 1 });
  assert.ok(revealPose(reveal, 42, 101).offsetY > 0);
  assert.equal(revealPixel(20, 220, .6, 0.5), 180);
  for (const x of [0, .25, .5, .75, 1]) assert.equal(revealPixel(20, 220, 1, x), 220);
  assert.throws(() => fx.snapshot({ ...fx.initialEffect, reveal: { ...reveal, riseEnd: .95 } }));
});


test("portable bytes round-trip and never carry any media, matte or edit history", () => {
  const dirty = { ...fx.initialEffect, inputA: "C:/private-a.png", undo: ["remove-mask"],
    reveal: { ...defaultReveal, matte: "data:image/png;base64,AA" } };
  const clean = { ...fx.initialEffect, reveal: defaultReveal };
  const data = portable.exportPortableEffect(clean);
  assert.equal(portable.exportPortableEffect(dirty), data);
  assert.equal(portable.exportPortableEffect(portable.importPortableEffect(data)), data);
  assert.throws(() => portable.importPortableEffect(data.replace('"fitA":"cover"', '"fitA":"cover","file":"C:/private.png"')));
  assert.throws(() => portable.importPortableEffect(data.replace('"riseEnd":0.62', '"riseEnd":0.62,"matte":"unsafe"')));
  assert.throws(() => portable.importPortableEffect(data.repeat(500)));
});

test("a rendered Studio clip survives project history reload and one Undo removes the clip and media", async () => {
  const { build } = await import("esbuild"); // Vite's bundled-code dependency.
  const { fileURLToPath } = await import("node:url");
  const { outputFiles } = await build({ bundle: true, write: false, platform: "node", format: "esm",
    stdin: { resolveDir: fileURLToPath(new URL("..", import.meta.url)), loader: "ts", contents: `
      import { emptyProject } from "./src/model";
      import { placeStudioClip } from "./src/preset-studio/apply";
      import { recordEdit, saveHistory, restoreHistory, undoEdit, redoEdit } from "./src/project-history";
      export { emptyProject, placeStudioClip, recordEdit, saveHistory, restoreHistory, undoEdit, redoEdit };
    ` } });
  const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
  const project = m.emptyProject();
  const asset = { id: "fixture-baked-video", name: "A-B remake.mp4", path: "fixture-output.mp4", kind: "video",
    width: 1920, height: 1080, duration: 2, audio: false };
  const edit = m.recordEdit({ past: [], current: project, future: [] }, (p) => m.placeStudioClip(p, asset, 1, 0));
  const document = JSON.parse(JSON.stringify({ project: edit.current, history: m.saveHistory(edit) }));
  const loaded = m.restoreHistory(document.project, document.history);
  assert.equal(loaded.current.assets[0].path, "fixture-output.mp4");
  assert.equal(loaded.current.clips[0].assetId, asset.id);
  assert.equal(loaded.current.clips[0].start, 1);
  assert.equal(loaded.past.length, 1);
  const undone = m.undoEdit(loaded);
  assert.deepEqual(undone.current.clips, []);
  assert.deepEqual(undone.current.assets, []);
  assert.equal(m.redoEdit(undone).current.assets[0].id, asset.id);
});

test("Studio title stays editable, preserves Unicode and maps to bounded keyframes", async () => {
  const finish = await moduleUrl("title-finish");
  const { editableStudioTitle, initialStudioText } = await import(await moduleUrl("text-animation",
    (source) => source.replace('"./title-finish"', JSON.stringify(finish))));
  const text = "नमस्ते\nالعربية 👩‍💻";
  const result = editableStudioTitle({ ...initialStudioText, text, fill: { kind: "gradient", first: "#EEFF00", second: "#114477" } });
  assert.equal(result.assetId, undefined);
  assert.equal(result.text, text);
  assert.equal(result.textVisual.rich.spans[0].to, 6000);
  assert.equal(result.textVisual.rich.spans[0].style, "Gradient");
  assert.deepEqual(result.keys.map((k) => [k.at, k.opacity]), [[0, 0], [.5, 100], [2.55, 100], [3, 0]]);
  assert.deepEqual(editableStudioTitle({ ...initialStudioText, seconds: 1, intro: .5, outro: .5 }).keys.map(k => k.at), [0, .5, 1]);
  assert.throws(() => editableStudioTitle({ ...initialStudioText, font: "unsupported" }));
  assert.throws(() => editableStudioTitle({ ...initialStudioText, curve: [NaN, 0, 1, 1] }));
});

test("Studio Clip Motion adds editable keys without changing timing or other channels", async () => {
  const { initialStudioMotion: recipe, makeStudioMotionKeys, motionSnapshot } = await import(await moduleUrl("clip-motion-draft"));
  const clip = { length: 2, source: 3, rate: 1.5, volume: 67, y: 11, scale: 100, opacity: 100,
    keys: [{ at: 0, x: 9, curves: { x: [.1, .2, .3, .4] } }, { at: 1, scale: 110 }] };
  const old = JSON.stringify(clip);
  const enter = makeStudioMotionKeys(clip, recipe);
  assert.equal(JSON.stringify(clip), old);
  assert.deepEqual(enter.map(k => [k.at,k.y,k.x]), [[0,25,9],[.65,11,undefined],[1,undefined,undefined]]);
  assert.deepEqual(enter[0].curves.x, [.1,.2,.3,.4]);
  const exit = makeStudioMotionKeys(clip, { ...recipe, phase: "exit", seconds: 9 });
  assert.deepEqual([exit[0].at, exit[0].y, exit.at(-1).at, exit.at(-1).y], [0,11,2,-3]);
  const loop = makeStudioMotionKeys(clip,{ ...recipe, effect: "fade", phase: "loop", cycles: 2 });
  assert.deepEqual(loop.map(k => k.opacity), [100,86,100,86,100]);
  assert.throws(() => makeStudioMotionKeys(clip, { ...recipe, effect: "zoom" }), /already has scale/);
  assert(!JSON.stringify(motionSnapshot({ ...recipe, source: "private.mp4" })).includes("private.mp4"));
});

test("Studio Transition uses real spare source frames and changes only the live cut", async () => {
  const { initialStudioTransition: recipe, analyzeStudioCut, applyStudioTransition, transitionSnapshot } =
    await import(await moduleUrl("transition-draft"));
  const a = { id: "a", start: 0, length: 2, trackId: "v", assetId: "A", source: 0, rate: 2 };
  const b = { id: "b", start: 2, length: 2, trackId: "v", assetId: "B", source: .2, rate: 1, volume: 73 };
  const project = { fps: 30, tracks: [{ id: "v", kind: "video" }], clips: [a, b], assets: [
    { id: "A", kind: "video", duration: 4.5, path: "out.webm" }, { id: "B", kind: "video", duration: 3, path: "in.webm" }] };
  const info = analyzeStudioCut(project, "a", "b", recipe);
  assert.equal(info.frames,12); assert.equal(info.shortened,true); assert.equal(info.at,2);
  const next = applyStudioTransition(project, "a", "b", recipe);
  assert.equal(next.clips[0], a);
  const { transition, ...rest } = next.clips[1];
  assert.deepEqual(rest,b);
  assert.deepEqual(transition,{ from: "a", kind: "studio-dissolve", duration: .4, centered: true });
  assert.throws(() => applyStudioTransition({ ...project, clips: [a, { ...b, source: 0 }] }, "a", "b", recipe), /spare source/);
  assert.throws(() => applyStudioTransition({ ...project, clips: [a, { ...b, start: 2.5 }] }, "a", "b", recipe), /straight cut/);
  assert(!JSON.stringify(transitionSnapshot({ ...recipe, out: "not-in-file" })).includes("not-in-file"));
});

test("Studio finishing controls stay bounded and paint complete multilingual rows", async () => {
  const { build } = await import("esbuild");
  const { fileURLToPath } = await import("node:url");
  const { outputFiles } = await build({ bundle: true, write: false, platform: "node", format: "esm",
    stdin: { resolveDir: fileURLToPath(new URL("..", import.meta.url)), loader: "ts", contents: `
      export { newClip, createTrack } from "./src/model";
      export { editableStudioTitle, initialStudioText } from "./src/preset-studio/text-animation";
      export { paintRichTitle, validRichTitle } from "./src/rich-title";
    ` } });
  const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);
  const text = "नमस्ते\nالعربية 👩‍💻";
  const finish = { outline: { color: "#ff0000", weight: 8, path: "C:/not-part-of-preset.png" },
    shadow: { color: "#111111", blur: 12, distance: 8 },
    gradientStop: { color: "#00ff00", position: .4 } };
  const recipe = { ...m.initialStudioText, text, fill: { kind: "gradient", first: "#abcdef", second: "#012345" },
    finish, holdPulses: 2 };
  const clip = { ...m.newClip(m.createTrack("text"), 0), ...m.editableStudioTitle(recipe) };
  assert.equal(clip.textVisual.rich.appearance.outline.path, undefined);
  assert.deepEqual(clip.keys.filter(k => k.opacity !== undefined).map(k => [k.at, k.opacity]),
    [[0, 0], [.5, 100], [2.55, 100], [3, 0]]);
  assert.deepEqual(clip.keys.filter(k => k.scale !== undefined).map(k => k.scale), [100, 106, 100, 106, 100]);
  assert.ok(m.validRichTitle(JSON.parse(JSON.stringify(clip.textVisual.rich))));
  assert.throws(() => m.editableStudioTitle({ ...recipe, holdPulses: 7 }));
  assert.throws(() => m.editableStudioTitle({ ...recipe, finish: { shadow: { color: "#ffffff", blur: Infinity, distance: 1 } } }));
  const strokes = [], fills = [], stops = [];
  const ctx = {
    canvas: { width: 720, height: 406 }, save() {}, restore() {}, translate() {}, rotate() {},
    measureText: (text) => ({ width: text.length * 25 }),
    createLinearGradient: () => ({ addColorStop: (...args) => stops.push(args) }),
    strokeText: (row) => strokes.push([row, ctx.strokeStyle, ctx.shadowColor, ctx.direction, ctx.shadowOffsetY]),
    fillText: (row) => fills.push([row, ctx.direction]),
  };
  m.paintRichTitle(ctx, clip, 1);
  assert.deepEqual(fills, [["नमस्ते", "ltr"], ["العربية 👩‍💻", "rtl"]]);
  assert.deepEqual(strokes.map(([row, outline, shadow, direction]) => [row, outline, shadow, direction]),
    [["नमस्ते", "#ff0000", "#111111", "ltr"], ["العربية 👩‍💻", "#ff0000", "#111111", "rtl"]]);
  assert.ok(strokes.every(row => row[4] > 0));
  assert.deepEqual(stops.filter(([at]) => at === .4), [[.4, "#00ff00"], [.4, "#00ff00"]]);
});

// Also run the asset XML checks on the existing Preset Studio CI step.
await import("./check-studio-asset-xml.mjs");
