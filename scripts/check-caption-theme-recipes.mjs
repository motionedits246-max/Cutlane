import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) {
      for (const ext of [".ts", ".tsx"]) {
        const url = new URL(specifier + ext, context.parentURL);
        if (existsSync(fileURLToPath(url))) return next(url.href, context);
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:") && url.endsWith(".tsx")) {
      const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      }).outputText;
      return { format: "module", shortCircuit: true, source };
    }
    if (url.startsWith("file:") && url.endsWith(".json") && !context.importAttributes?.type) {
      const data = JSON.parse(readFileSync(new URL(url), "utf8"));
      return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(data)};` };
    }
    return next(url, context);
  },
});
const {
  applyCaptionTheme, applyCaptionThemeToProject, applyCompiledCaptionTheme, captionThemeRecipes,
} = await import("../src/caption-theme-recipes.ts");
const { emptyProject, newClip, createTrack } = await import("../src/model.ts");
const { addCaptionClips, captionClips, writeSubtitles } = await import("../src/subtitles.ts");
const { paintAdvancedTitle } = await import("../src/title-canvas.ts");
const { validRichTitle } = await import("../src/rich-title.ts");

// Use the same conversion called after native speech recognition, rather than
// only fabricating a title fixture. These timings leave gaps so the active-word
// look cannot accidentally pass on evenly-paced fallback.
const p = emptyProject();
const track = p.tracks.find((item) => item.kind === "video");
const words = [{ start: .1, end: .32, text: "Cutlane" }, { start: .54, end: .9, text: "looks" },
  { start: 1.13, end: 1.59, text: "sharp" }];
const source = { ...newClip(track, 7), source: 20.25, length: 3, rate: 1 };
const asset = { id: "source-media", name: "Speech", kind: "video", duration: 30, width: 1920, height: 1080,
  audio: true, path: "D:/Media/speech.webm", transcript: [{start: 20.35, end: 21.84, text: "Cutlane looks sharp!"}], transcriptWords: words };
const converted = addCaptionClips({ ...p, assets: [asset], clips: [source] }, [{ start: .1, end: 1.59, text: "Cutlane looks sharp!", words }], 0, source);
const [base] = captionClips(converted);
assert(base.caption && base.wordTiming?.length === 3);
const cue = { ...base, captionSpeaker: "Priya", textVisual: { ...base.textVisual, rich: { path: "straight", direction: "ltr", spans: [] } } };
const lockedTrack = { ...createTrack("text"), locked: true, name: "Captions 2" };
const lockedCaption = { ...cue, trackId: lockedTrack.id, id: "locked-caption" };
const stockTitleTrack = converted.tracks.find(({name}) => name === "Titles");
const regularTitle = { ...newClip(stockTitleTrack, 0), text: "Another unrelated title" };
const project = { ...converted, tracks: [...converted.tracks, lockedTrack], clips: [source, cue, lockedCaption, regularTitle] };
const subtitles = writeSubtitles(captionClips(project), "srt");

const styles = captionThemeRecipes.filter(({style}) => style.palette);
assert(styles.length >= 5, "pick from five distinct native multicolor styles");
assert.equal(new Set(styles.map(({id}) => id)).size, styles.length);
for (const {style,name} of styles) {
  const next = applyCaptionThemeToProject(project, style);
  assert.equal(next.assets, project.assets, name + " leaves native transcription records untouched");
  assert.equal(next.clips[0], source);
  assert.equal(next.clips[2], lockedCaption);
  assert.equal(next.clips[3], regularTitle);
  assert.equal(writeSubtitles(captionClips(next), "srt"), subtitles);
  const styled = next.clips[1];
  assert.equal(styled.wordTiming, cue.wordTiming);
  assert.equal(styled.text, cue.text);
  assert.equal(styled.captionSpeaker, "Priya");
  assert.equal(styled.start, cue.start);
  assert.equal(styled.length, cue.length);
  assert.equal(styled.source, cue.source);
  assert.equal(styled.textVisual.autoFit, cue.textVisual.autoFit);
  assert.equal(styled.textVisual.rich.direction, "ltr");
  assert(validRichTitle(styled.textVisual.rich));
  assert(new Set(styled.textVisual.rich.spans.map(({color}) => color)).size > 1);
  assert.equal(applyCaptionTheme(styled, style), styled, "reapplying identical style is a no-op");
}
assert.equal(applyCaptionThemeToProject(project, styles[0].style, new Set()), project);
assert.equal(applyCaptionThemeToProject(project, styles[0].style, new Set([lockedCaption.id])), project);
assert.notEqual(applyCaptionThemeToProject(project, styles[0].style, new Set([cue.id])), project);
assert.throws(() => applyCaptionThemeToProject(project, (clip) => ({ ...clip, start: 0 })), /may change only presentation/);

const multilingual = { ...cue, text: "नमस्ते café\u0301 مرحبا 🧑‍🎨" };
const colored = applyCaptionTheme(multilingual, styles[2].style);
const unicodeRanges = new Set([multilingual.text.length, ...Array.from(
  new Intl.Segmenter(undefined, {granularity:"grapheme"}).segment(multilingual.text), ({index}) => index)]);
assert(colored.textVisual.rich.spans.every(({from,to}) => unicodeRanges.has(from) && unicodeRanges.has(to)));
const native = { text: multilingual.text, color: "#FFFFFF", fontSize: 5, textBox: true, textVisual: {
  rich: { ...colored.textVisual.rich, direction: "auto" }, boxColor: "#123345", font: "serif",
} };
const custom = applyCompiledCaptionTheme(multilingual, native);
assert.equal(custom.text, multilingual.text);
assert.equal(custom.wordTiming, multilingual.wordTiming);
assert.equal(custom.textVisual.rich.direction, "ltr", "do not replace the author's reading direction");
assert.equal(custom.textVisual.rich.spans, native.textVisual.rich.spans);
assert.throws(() => applyCompiledCaptionTheme(multilingual, { ...native, text: native.text + " " }), /caption text and whitespace/);
const emojiStart = multilingual.text.indexOf("🧑");
assert.throws(() => applyCompiledCaptionTheme(multilingual, { ...native, textVisual: { ...native.textVisual, rich: {
  ...native.textVisual.rich, spans: [{from: emojiStart, to: emojiStart + 1, style:"Fill", color:"#EEEEEE", accent:"#EEEEEE"}],
} } }), /complete caption characters/);

const active = captionThemeRecipes.find(({id}) => id === "active-word-pop");
const animated = applyCaptionTheme(applyCaptionTheme(cue, styles[0].style), active.style);
assert.equal(animated.wordTiming, cue.wordTiming);
assert.equal(animated.textVisual.animation.id, "ta048");
assert.equal(animated.textVisual.rich, undefined, "rich overlays would hide the timed animation");
assert.equal(applyCaptionTheme(animated, active.style), animated);

function previewTrace(clip, time) {
  const drawn = [];
  const context = {
    canvas: {width: 1280, height: 720}, fillStyle: "", globalAlpha: 1,
    measureText(text) { return {width: text.length * 19}; },
    createLinearGradient() { return {addColorStop() {}}; },
    save() {}, restore() {}, translate() {}, rotate() {}, transform() {},
    beginPath() {}, roundRect() {}, rect() {}, clip() {}, fill() {}, fillRect() {}, strokeText() {},
    fillText(text) { drawn.push([text, this.fillStyle]); },
  };
  paintAdvancedTitle(context, clip, time);
  return drawn;
}
const accent = active.style.activeWord.accent;
const atRealWord = animated.wordTiming[1].start + .02;
const inSpeechGap = (animated.wordTiming[0].end + animated.wordTiming[1].start) / 2;
assert(previewTrace(animated, atRealWord).some(([word, color]) => word === "looks" && color === accent));
assert(previewTrace(animated, inSpeechGap).every(([,color]) => color !== accent), "a real speech gap has no active word");
assert(previewTrace(applyCaptionTheme(cue, styles[0].style), .2).some(([,fill]) => typeof fill === "object"),
  "real Canvas code paints the rich caption gradient");
hooks.deregister();
console.log("Passed: editable native captions from speech, six static themes, timed active-word Canvas, custom style, locks, and exact subtitle/word timing preservation.");
