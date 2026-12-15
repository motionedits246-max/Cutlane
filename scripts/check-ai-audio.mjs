import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { AI_AUDIO_PROMPT, offlineAiSound, parseAiSound, renderAiSound } from "../src/ai-audio.ts";

const firstRequest = offlineAiSound("make whoosh sfx and add on timeline");
assert.deepEqual(firstRequest, { effect: "whoosh" });
assert.deepEqual(offlineAiSound("Generate a soft 2-second swoosh at 4s"), { effect: "whoosh", duration: 2, at: 4, intensity: .42 });
assert.deepEqual(offlineAiSound("Add a bright chime, Media Library only"), { effect: "chime", tone: .8, addToTimeline: false });
assert.equal(offlineAiSound("What is a whoosh and can I make one?"), undefined);
assert.equal(offlineAiSound("Do not make a whoosh"), undefined);
assert.equal(offlineAiSound("Make a video intro with a whoosh"), undefined);
assert.equal(offlineAiSound("Make a narration with an impact sound effect"), undefined);
assert.equal(offlineAiSound("Make the intro have more impact"), undefined);
assert.equal(offlineAiSound("Please do not make a whoosh"), undefined);
assert.deepEqual(offlineAiSound("Can you make a quick whoosh?"), { effect: "whoosh" });
assert.match(AI_AUDIO_PROMPT, /assets\.generate_audio/);

function format(wav, duration) {
  const v = new DataView(wav);
  let peak = 0, stereo = false;
  const bytes = Buffer.from(wav);
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 16), "WAVEfmt ");
  assert.equal(bytes.toString("ascii", 36, 40), "data");
  assert.equal(v.getUint32(4, true), wav.byteLength - 8);
  assert.equal(v.getUint16(20, true), 1, "uncompressed PCM");
  assert.equal(v.getUint16(22, true), 2, "stereo");
  assert.equal(v.getUint32(24, true), 48_000);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), Math.round(duration * 48_000) * 4);
  assert.equal(v.getInt16(44, true), 0, "click-free start");
  assert.equal(v.getInt16(wav.byteLength - 2, true), 0, "click-free end");
  for (let i = 44; i < wav.byteLength; i += 4) {
    const left = v.getInt16(i, true), right = v.getInt16(i + 2, true);
    peak = Math.max(peak, Math.abs(left), Math.abs(right));
    stereo ||= left !== right;
  }
  assert(peak > 1000 && peak < 32767, "audible and no clipping");
  return { stereo, peak, bytes };
}

const rendered = [];
for (const effect of ["whoosh", "impact", "riser", "chime", "click", "rumble"]) {
  const spec = parseAiSound({ effect });
  const file = await renderAiSound(spec);
  assert.equal(file.type, "audio/wav");
  const wav = await file.arrayBuffer();
  rendered.push(format(wav, spec.duration));
}
assert(rendered[0].stereo, "whoosh moves across a stereo soundfield");
assert.notDeepEqual(rendered[0].bytes, rendered[1].bytes);
const custom = parseAiSound({ title: "Two-note sweep", duration: .8, at: 4, addToTimeline: false, layers: [
  { wave: "triangle", fromHz: 120, toHz: 270, pan: -.6 },
  { wave: "sine", start: .3, duration: .5, fromHz: 440, toHz: 240, envelope: "fall", pan: .65 },
] });
assert.equal(custom.addToTimeline, false);
const customFile = await renderAiSound(custom);
assert.equal(customFile.name, "Two-note sweep.wav");
assert(format(await customFile.arrayBuffer(), custom.duration).stereo);
assert.notDeepEqual(
  format(await (await renderAiSound(parseAiSound({ effect: "whoosh", seed: 5 }))).arrayBuffer(), 1.1).bytes,
  rendered[0].bytes, "noise seed controls the generated waveform",
);
for (const args of [
  {},
  { effect: "fake" },
  { effect: "whoosh", duration: Infinity },
  { effect: "whoosh", duration: 300 },
  { effect: "whoosh", at: -1 },
  { effect: "whoosh", addToTimeline: "true" },
  { layers: Array(7).fill({ wave: "sine" }) },
  { layers: [{ wave: "noise", start: .9, duration: .2 }] },
  { layers: [{ wave: "noise", source: "https://example.com/remote-audio.mp3" }] },
  { layers: [{ wave: "<script>alert(1)</script>" }] },
]) assert.throws(() => parseAiSound(args), /sound|effect|synthesis/i);
await assert.rejects(renderAiSound(parseAiSound({ layers: [{ wave: "sine", gain: 0 }] })), /silent/);
const ctrl = new AbortController();
ctrl.abort();
await assert.rejects(renderAiSound(parseAiSound(firstRequest), ctrl.signal), { name: "AbortError" });
if (process.argv[2]) await writeFile(process.argv[2], rendered[0].bytes);
console.log("Passed: six distinct WAV sounds, editable synthesis layers, safe inputs, cancellation, and offline whoosh request.");
