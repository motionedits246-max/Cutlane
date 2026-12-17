import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/xml-effect-preset.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { XML_EFFECT_EXAMPLE, XML_EFFECT_AI_PROMPT, parseXmlEffectPreset, applyXmlEffectPreset } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
const wrap = (body) => `<cutlane-effect name="Sample" version="1">${body}</cutlane-effect>`;

test("example applies a look, grade and native relative keys without replacing unrelated keys", () => {
  assert.ok(XML_EFFECT_AI_PROMPT.includes(XML_EFFECT_EXAMPLE));
  const clip = { length: 10, start: 3, source: 2, look: "none", basicLook: "blue", tint: 13,
    effects: ["blur"], keys: [{ at: 0, x: 8, scale: 99, curves: { x: [0, 1], scale: [0, 1] } }, { at: 2, scale: 99 }] };
  const untouched = JSON.stringify(clip);
  const next = applyXmlEffectPreset(parseXmlEffectPreset(XML_EFFECT_EXAMPLE), clip);
  assert.deepEqual(next.keys.map(({ at, scale }) => [at, scale]), [[0,100],[6,116],[10,120]]);
  assert.deepEqual(next.keys[0].curves.x, [0,1]);
  assert.deepEqual(next.keys[1].curves.scale, [0,0,.58,1]);
  assert.equal(next.keys[0].x, 8);
  assert.equal(next.look, "mono"); assert.equal(next.basicLook, undefined);
  assert.equal(next.exposure, 6); assert.equal(next.tint, 13);
  assert.equal(next.start, 3); assert.equal(next.source, 2);
  assert.deepEqual(next.effects, ["blur"]);
  assert.equal(JSON.stringify(clip), untouched);
});

test("fixed transforms clear only their channel; expression conflicts do not change the clip", () => {
  const preset = parseXmlEffectPreset(wrap('<set property="opacity" value="46" />'));
  const clip = { length: 4, keys: [{ at: 0, y: 16, opacity: 100 }, { at: 4, opacity: 0 }] };
  const next = applyXmlEffectPreset(preset, clip);
  assert.equal(next.opacity, 46);
  assert.deepEqual(next.keys.map(({ at, y, opacity }) => [at,y,opacity]), [[0,16,undefined]]);
  assert.throws(() => applyXmlEffectPreset(preset, { ...clip, transformExpressions: { opacity: {} } }), /expression/);
});

test("validates names, size, and allowlisted XML without resolving entities or paths", () => {
  for (const body of [
    "", '<set property="constructor" value="1"/>', '<set property="scale" value="401"/>', '<set property="opacity" value="NaN"/>',
    '<look name="file:///temp"/>', '<script src="https://example.test"/>', '<set property="scale" value="100" url="file:///temp"/>',
    '<keyframe property="opacity" at="0.5" value="100"/>', '<keyframe property="opacity" at="0" value="100" easing="arbitrary"/>',
    '<keyframe property="opacity" at="0" value="10"/><keyframe property="opacity" at="0" value="20"/>',
  ]) assert.throws(() => parseXmlEffectPreset(wrap(body)));
  assert.throws(() => parseXmlEffectPreset('<!DOCTYPE foo [<!ENTITY y SYSTEM "file:///tmp/x">]>' + XML_EFFECT_EXAMPLE));
  assert.throws(() => parseXmlEffectPreset(XML_EFFECT_EXAMPLE.replace("Silver push-in", "&untrusted;")));
  assert.throws(() => parseXmlEffectPreset(" ".repeat(33000) + XML_EFFECT_EXAMPLE), /32 KiB/);
  assert.equal(parseXmlEffectPreset(XML_EFFECT_EXAMPLE.replace("Silver push-in", "Silber &amp; Gold")).name, "Silber & Gold");
});
