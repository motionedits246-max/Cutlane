import assert from "node:assert/strict";
import { parseVideoMarkup, drawVideoMarkupFrame, renderVideoMarkup, CUTLANE_VIDEO_MARKUP_PROMPT } from "../src/ai-video.ts";

const intro = `<cutlane-video width="960" height="540" fps="24" duration="4">
  <scene start="0" end="2.4" bg="#080b14" bg2="#273156">
    <grid x="480" y="327" w="1000" h="220" spacing="55" stroke="#414e8d"/>
    <box x="480" y="195" w="108" h="108" depth="42" ry="-16" spin="80" fill="#5de9ff"/>
    <text x="480" y="328" depth="10" size="94" fill="#f6faff" fill2="#97a5bf" keys="0 0 35 .82 0 0 0 -35; .8 0 0 1 0 1 0 8">CUTLANE</text>
  </scene>
  <scene start="2.35" end="4" fade=".1" bg="#160b28">
    <particles count="50" speed="55" fill="#70defa"/>
    <text y="270" size="34">Precision Editing &amp; Motion</text>
  </scene>
</cutlane-video>`;
const alternate = `<cutlane-video width="540" height="960" fps="24" duration="4">
  <scene start="0" end="4" bg="#290904" bg2="#551a05">
    <circle x="270" y="390" radius="150" fill="#ffb32e" keys="0 0 0 .5 0 .2 0 0; 1 0 24 1 0 1 0 0"/>
    <path x="270" y="390" fill="transparent" stroke="#fff" d="M -138 0 L 0 -95 L 138 0 L 0 95 Z"/>
    <text y="610" size="68" weight="900" font="serif">Desert Signal</text>
  </scene>
</cutlane-video>`;

function trace(spec, t) {
  const events = [];
  const gradient = { addColorStop: (...args) => events.push(["stop", ...args]) };
  const ctx = new Proxy({}, {
    get(_, key) {
      if (key === "createLinearGradient") return (...args) => { events.push(["gradient", ...args]); return gradient; };
      if (key === "globalAlpha") return 1;
      return (...args) => events.push([key, ...args]);
    },
    set(_, key, value) { if (typeof value === "string" || typeof value === "number") events.push([key, value]); return true; },
  });
  drawVideoMarkupFrame(ctx, spec, t);
  return events;
}
globalThis.Path2D = class { constructor(path) { this.path = path; } };
const spec = parseVideoMarkup(intro);
const other = parseVideoMarkup(alternate);
assert.deepEqual([spec.width, spec.height, spec.fps, spec.duration], [960, 540, 24, 4]);
assert.deepEqual([other.width, other.height], [540, 960]);
assert.equal(spec.scenes[1].layers[1].text, "Precision Editing & Motion");
const f0 = trace(spec, .2), f1 = trace(spec, .75), f2 = trace(spec, 3);
assert(f0.filter(([op]) => op === "lineTo").length > 20);
assert(f0.some(([op, title]) => op === "fillText" && title === "CUTLANE"));
assert(f2.some(([op, title]) => op === "fillText" && title === "Precision Editing & Motion"));
assert.notDeepEqual(f0, f1, "motion must change the video frames");
assert.notDeepEqual(f1, trace(other, .75), "distinct authored compositions must not collapse to one preset");
assert.match(CUTLANE_VIDEO_MARKUP_PROMPT, /assets\.generate_video_code/);

for (const bad of [
  undefined,
  "<script>alert(1)</script>" + intro,
  intro.replace("<grid ", "<grid onclick='evaluate()' "),
  intro.replace("<grid ", "<grid src='https://example.com' "),
  intro.replace("<grid ", "<grid style='background:url(https://example.com)' "),
  intro.replace("<grid ", "<iframe ").replace("stroke=\"#414e8d\"/>", "stroke=\"#414e8d\"/>"),
  intro.replace("#080b14", "url(https://example.com)"),
  intro.replace("width=\"960\"", "width=\"99999\""),
  intro.replace('duration="4"', 'duration="300"'),
  intro.replace('fps="24"', 'fps="120"'),
  intro.replace('start="2.35"', 'start="2.8"'),
  intro.replace("80\" fill", "100000000\" fill"),
  intro.replace("CUTLANE", "a".repeat(181)),
  intro.replace("CUTLANE", "x &unknown; y"),
  intro.replace("</cutlane-video>", "</scene>"),
  intro + intro,
  "<cutlane-video width='960' height='540' duration='4' fps='24'><scene start='0' end='4'><text>Static</text></scene></cutlane-video>",
]) assert.throws(() => parseVideoMarkup(bad), /Invalid Cutlane video markup/);

const escaped = parseVideoMarkup(intro.replace("CUTLANE", "&lt;script&gt;"));
assert.equal(escaped.scenes[0].layers[2].text, "<script>");
const ac = new AbortController(); ac.abort();
await assert.rejects(renderVideoMarkup(spec, "Canceled", ac.signal), { name: "AbortError" });
await assert.rejects(renderVideoMarkup(spec, "Unsupported"), /unavailable here/, "never fall back to a mislabeled still image");
console.log("Passed: scoped HTML grammar, unsafe content rejection, frame interpolation, 3D drawing, and no unsupported-encoder fallback.");
