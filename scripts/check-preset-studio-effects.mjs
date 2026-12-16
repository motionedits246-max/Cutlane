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
const fx = await import(await moduleUrl("effect", (s) => s.replace('"./frame-spike"', JSON.stringify(stage))));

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
