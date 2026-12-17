import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

// The renderer uses Vite's extensionless internal imports. Resolve only those
// actual typed files when exercising the same implementation in standalone Node.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) {
      const candidates = [".ts", ".tsx"];
      for (const ext of candidates) {
        const url = new URL(specifier + ext, context.parentURL);
        if (existsSync(fileURLToPath(url))) return next(url.href, context);
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:") && url.endsWith(".json") && !context.importAttributes?.type) {
      const data = JSON.parse(readFileSync(new URL(url), "utf8"));
      return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(data)};` };
    }
    return next(url, context);
  },
});
const { applyXmlAudioSettings, placeXmlSound, renderXmlSound, renderXmlAudioPreview } = await import("../src/xml-audio-recipe.ts");
const { previewStrip } = await import("../src/audio-mix.ts");
const { emptyProject, newClip, createTrack } = await import("../src/model.ts");
const { changeTimeline } = await import("../src/sequences.ts");

const project = emptyProject();
const video = project.tracks.find((t) => t.kind === "video");
const clip = { ...newClip(video, 0), length: 2, fadeIn: .1, fadeOut: .2, visualFadeIn: .4 };
const settings = { gain: 70, fadeIn: .2, fadeOut: .5, pan: -20, effect: "radio" };
const applied = applyXmlAudioSettings(clip, settings);
assert.equal(applied.volume, 70);
assert.equal(applied.audioStrip.pan, -20);
assert.equal(applied.audioStrip.fx.preset, "radio");
const existingFx = { ...clip, audioStrip: { gain: 88, pan: 10, fx: { limiterDb: -2, preset: "hall" } } };
assert.deepEqual(applyXmlAudioSettings(existingFx, { effect: "phone" }).audioStrip,
  { gain: 88, pan: 10, fx: { limiterDb: -2, preset: "phone" } });
assert.throws(() => applyXmlAudioSettings(clip, { effect: "network" }), /Unknown audio effect/);
assert.equal(applied.fadeIn, .1, "visual opacity stays unchanged");
assert.equal(applied.fadeOut, .2);
assert.equal(applied.visualFadeIn, .4);
assert.deepEqual(applied.audioAutomation.gain, [
  { at: 0, value: 0 }, { at: .2, value: 100 }, { at: 1.5, value: 100 }, { at: 2, value: 0 },
]);
const duringFade = previewStrip(project, applied, video, undefined, undefined, .1);
assert.deepEqual(duringFade, { left: .5, right: .4 });
assert.deepEqual(previewStrip(project, applied, video, undefined, undefined, 2), { left: 0, right: 0 });
const short = applyXmlAudioSettings(clip, { fadeIn: 2, fadeOut: 3 });
assert.deepEqual(short.audioAutomation.gain, [
  { at: 0, value: 0 }, { at: .8, value: 100 }, { at: 2, value: 0 },
]);
assert.equal(applyXmlAudioSettings(clip, {}), clip);
const automation = { pan: [{ at: 0, value: 10 }], gain: [{ at: 0, value: 73 }] };
assert.equal(applyXmlAudioSettings({ ...clip, audioAutomation: automation }, { gain: 20 }).audioAutomation, automation);
assert.throws(() => applyXmlAudioSettings({ ...clip, audioAutomation: automation }, { fadeIn: 1 }), /already has edited audio gain/);
assert.throws(() => applyXmlAudioSettings(clip, { gain: -1 }), /Audio gain/);
assert.throws(() => applyXmlAudioSettings(clip, { fadeIn: Infinity }), /Audio fade-in/);

const sound = { kind: "whoosh", duration: 1.1, gain: 80 };
const file = await renderXmlSound(sound);
assert.equal(file.name, "Whoosh.wav");
assert.equal(file.type, "audio/wav");
const data = Buffer.from(await file.arrayBuffer());
assert.equal(data.toString("ascii", 0, 4), "RIFF");
assert.equal(data.toString("ascii", 8, 12), "WAVE");
assert.equal(data.readUInt16LE(22), 2);
assert.equal(data.readUInt32LE(40) / (48000 * 4), 1.1);
assert(data.some((v, index) => index >= 44 && v !== 0), "audio is not silent data");
assert(data.equals(Buffer.from(await (await renderXmlSound({ ...sound, gain: 0 })).arrayBuffer())),
  "recipe gain is not baked into WAV or applied twice");
await assert.rejects(renderXmlSound({ ...sound, duration: 12.1 }), /duration/);
const signal = AbortSignal.abort();
await assert.rejects(renderXmlSound(sound, signal), { name: "AbortError" });

const asset = { id: "whoosh", name: file.name, path: "C:\\Cutlane\\sound.wav", kind: "audio",
  duration: sound.duration, width: 0, height: 0, audio: true };
const audioTrack = project.tracks.find((t) => t.kind === "audio");
const placed = placeXmlSound(project, asset, sound, 2.315);
assert.equal(project.clips.length, 0, "staging never mutates project inputs");
assert.equal(placed.clips[0].start, 69 / 30, "fallback playhead is frame rounded");
assert.equal(placed.clips[0].volume, 80);
assert.equal(placed.clips[0].length, 1.1);
assert.equal(placed.clips[0].audioRole, "effects");
assert.equal(placed.clips[0].trackId, audioTrack.id);
assert.equal(placed.assets[0], asset);
const blocked = {
  ...placed,
  tracks: [...placed.tracks, { ...createTrack("audio"), hidden: true }, { ...createTrack("audio"), solo: true, locked: true }],
};
const extra = placeXmlSound(blocked, asset, { ...sound, start: 2.3 }, 9);
assert.equal(extra.clips.at(-1).start, 2.3, "explicit start beats default");
assert.equal(extra.tracks.length, blocked.tracks.length + 1);
assert.equal(extra.tracks.at(-1).id, extra.clips.at(-1).trackId);
assert.equal(extra.tracks.at(-1).solo, true, "stay audible when existing solo track is locked");
assert.equal(extra.assets.length, 1, "same prepared asset is not imported twice");
const siblingAudible = { ...placed, tracks: [...placed.tracks, createTrack("audio", 2)] };
const extraInEmptyLane = placeXmlSound(siblingAudible, asset, { ...sound, start: 2.3 }, 9);
assert.equal(extraInEmptyLane.clips.at(-1).trackId, siblingAudible.tracks.at(-1).id, "skip colliding clip lane");

const seq = { id: "example-sequence", name: "Example", clips: [], tracks: [createTrack("audio")], markers: [] };
const nested = changeTimeline({ ...project, sequences: [seq] }, { sequence: seq.id, path: [] },
  (timeline) => placeXmlSound(timeline, asset, sound));
assert.equal(nested.assets[0], asset);
assert.equal(nested.clips.length, 0);
assert.equal(nested.sequences[0].clips[0].volume, 80);
const dryPreview = Buffer.from(await (await renderXmlAudioPreview({})).arrayBuffer());
assert.equal((dryPreview.length - 44) / (48000 * 4), 4, "audition length remains four seconds");
assert(dryPreview.equals(Buffer.from(await (await renderXmlAudioPreview({ gain: 0, pan: -90, fadeIn: 1 })).arrayBuffer())),
  "project mixer owns gain, pan and fades for preview too");
await assert.rejects(renderXmlAudioPreview({ effect: "not-an-effect" }), /Unknown audio effect/);
await assert.rejects(renderXmlAudioPreview({ effect: "radio" }, signal), { name: "AbortError" });
if (process.argv[2]) await writeFile(process.argv[2], data);
hooks.deregister();
console.log("Passed: native audio-only fades and gain, stereo WAV synthesis, empty timeline & named sequence placement, collision and muted/locked/solo rules.");
