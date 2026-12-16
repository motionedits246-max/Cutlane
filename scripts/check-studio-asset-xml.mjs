import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function load(path) {
  const file = new URL(path, import.meta.url);
  const { outputText } = ts.transpileModule(await readFile(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
const { decodeStudioAssetXml: decode, encodeStudioAssetXml: encode, MAX_STUDIO_ASSET_BYTES } =
  await load("../src/preset-studio/studio-asset-xml.ts");
const { studioSources } = await load("../src/preset-studio/editor-session.ts");
const red = new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=", "base64")], "Image & नमस्ते.png");
const video = new File([Uint8Array.of(26,69,223,163,15)], "Clip.webm", { type: "application/octet-stream" });

test("Assets XML restores media bytes, normalized types and Unicode filenames", async () => {
  const xml = await encode([red, video]);
  assert.match(xml, /Image &amp; नमस्ते/);
  const imported = decode(xml);
  assert.deepEqual(imported.map(({name,type}) => ({name,type})), [
    {name:red.name,type:"image/png"}, {name:video.name,type:"video/webm"},
  ]);
  assert.deepEqual(await imported[0].arrayBuffer(), await red.arrayBuffer());
  assert.deepEqual(await imported[1].arrayBuffer(), await video.arrayBuffer());
  assert.equal(await encode(imported), xml);
});

test("Assets XML rejects external data, fake signatures, traversal, and too many or oversized files", async () => {
  const xml = await encode([red, video]);
  const row = xml.split("\n")[2];
  for (const input of [
    '<!DOCTYPE cutlane-assets SYSTEM "file:///outside">' + xml,
    xml.replace('name="Clip.webm"', 'name="../Clip.webm"'),
    xml.replace('name="Clip.webm"', 'name="NUL.webm"'),
    xml.replace('Clip.webm" type="video/webm"', 'Clip.webm" type="image/png"'),
    xml.replace(/video\/webm" bytes="[0-9]+"/, 'video/webm" bytes="99999999"'),
    xml.replace("</cutlane-assets>", row + "\n</cutlane-assets>"),
    xml.replace("GkXfow8=", "aaaaaaA="),
    xml + "<extra/>",
  ]) assert.throws(() => decode(input));
  await assert.rejects(encode([red, video, video]), /one or two/);
  await assert.rejects(encode([new File([new Uint8Array(MAX_STUDIO_ASSET_BYTES + 1)], "large.webm")]), /24 MiB/);
});

test("cutout and reversed derivatives do not count as new source imports", () => {
  const a = { id: "a" }, b = { id: "b" };
  assert.deepEqual(studioSources([a, b, { id: "cutout", originalAssetId: "b" }, { id: "reverse", reversedFrom: { assetId: "a" } }]), [a,b]);
});
