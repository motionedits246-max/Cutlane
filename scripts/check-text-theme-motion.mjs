import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { extractTextThemeMotion, applyTextThemeMotion } = await server.ssrLoadModule("/src/text-theme-motion.ts");
  const { poseAt } = await server.ssrLoadModule("/src/model.ts");
  const open = ".title { color: #ffffff; }";
  const close = ".caption { color: #eee; }";
  const motionCss = `@keyframes Rise {
    100% { opacity: 1; transform: translate(0%, 0) scale(1) rotate(0deg); }
    0% { opacity: 0; transform: translate(-10%, 15%) scale(.85) rotate(-12deg); animation-timing-function: ease-out; }
    45% { opacity: .7; transform: translateX(1%) translateY(-2%) scale(1.1) rotate(3deg); }
  }`;
  const source = extractTextThemeMotion(open + "\n" + motionCss + "\n" + close);
  assert.equal(source.motion.name, "Rise");
  assert.equal(source.css, open + "\n\n\n" + close);
  assert.deepEqual(source.motion.points.map((p) => p.fraction), [0, .45, 1]);

  const clip = { length: 4, x: 8, y: 24, scale: 110, rotation: 7, opacity: 80, keys: [] };
  const styled = applyTextThemeMotion(clip, source.motion);
  assert.deepEqual(poseAt(styled, 0), { at: 0, x: -2, y: 39, scale: 93.5, rotation: -5, opacity: 0 });
  assert.deepEqual(poseAt(styled, 4), { at: 4, x: 8, y: 24, scale: 110, rotation: 7, opacity: 80 });
  assert.deepEqual(styled.keys[1].curves.opacity, [0, 0, .58, 1]);
  assert(poseAt(styled, .9).opacity > 28, "ease-out should advance further than linear at halfway");
  assert.strictEqual(applyTextThemeMotion(clip), clip);
  assert.equal(clip.keys.length, 0);

  const original = { ...clip, keys: [
    { at: 0, x: -2, opacity: 10, curves: { x: [1 / 3, 2 / 3], opacity: [0, 1] } },
    { at: 1, x: 90, curves: { x: [0, 1] } },
    { at: 3, opacity: 20 },
  ], transformExpressions: { x: { kind: "example" }, opacity: { kind: "example" } } };
  const justOpacity = extractTextThemeMotion("@keyframes fade { 0% { opacity: 0 } 100% { opacity: 1 } }").motion;
  const withExisting = applyTextThemeMotion(original, justOpacity);
  assert.deepEqual(withExisting.keys.map((key) => key.at), [0, 1, 4]);
  assert.deepEqual(withExisting.keys[0], { at: 0, x: -2, opacity: 0, curves: { x: [1 / 3, 2 / 3] } });
  assert.deepEqual(withExisting.keys[1], original.keys[1]);
  assert.equal(withExisting.transformExpressions.opacity, undefined);
  assert.strictEqual(withExisting.transformExpressions.x, original.transformExpressions.x);
  assert.equal(original.keys[0].opacity, 10);
  assert.equal(extractTextThemeMotion(open).css, open);

  for (const css of [
    "@import url(https://example.test/x.css);" + motionCss,
    motionCss + "@media (width: 10px) { .title { color: red } }",
    motionCss + motionCss,
    "/* block */" + motionCss,
    ".title {" + motionCss + "}",
    motionCss.replace("100%", "99%"),
    motionCss.replace("45%", "0%"),
    motionCss.replace("translate(-10%, 15%)", "translate(0px, 0px)"),
    motionCss.replace("scale(.85)", "scale(100)"),
    motionCss.replace("opacity: .7", "opacity: 1.2"),
    motionCss.replace("rotate(3deg)", "skew(3deg)"),
    motionCss.replace("rotate(3deg)", "rotate(3deg) translateX(0)"),
    motionCss.replace("rotate(3deg)", ""),
    motionCss.replace("ease-out", "cubic-bezier(0,0,1,1)"),
    motionCss.replace("opacity: .7", "opacity: .7; opacity: .8"),
    motionCss.replace("opacity: .7", "color: red"),
    "@keyframes huge {" + Array.from({ length: 17 }, (_, i) => (i === 16 ? 100 : i) + "% { opacity: 1; }").join("") + "}",
  ]) assert.throws(() => extractTextThemeMotion(css), /Title\/caption motion:/);
  console.log("Title/caption CSS motion: native keys, relative pose, easing, safety and unrelated channels passed.");
} finally {
  await server.close();
}
