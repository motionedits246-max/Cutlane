import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { emptyProject, newClip, endOf, sliceClip, renderClips, applyClipLook, neutralColorAdjustments } = await vite.ssrLoadModule("/src/model.ts");
  const { advancedTrim, batchClipSpeed, splitAudioDuration, deleteClips, fourPointEdit, styleSelectedCuts, transferKeyframes, chaptersFromMarkers, cutTime, dissolveCuts, editMarkedRange, matchCanvas, nudgeClips, parseTimecode,
    pasteClipAttributes, placeSourceOnTrack, setClipLinks, sourcePatchClips, selectedExport, sourceReplace, splitAt, tidyTimeline, timelineGaps } =
    await vite.ssrLoadModule("/src/editor-tools.ts");
  const { parseSubtitles, writeSubtitles, captionClips, checkCaptions, formatCaptions, addCaptionClips } = await vite.ssrLoadModule("/src/subtitles.ts");

  {
    const project = emptyProject();
    const video = project.tracks.find(({ kind }) => kind === "video");
    const source = { ...newClip(video, 3), source: 4, length: 2, rate: 2 };
    const recognized = [{
      start: .08, end: 3, text: "नमस्ते दुनिया, फिर मिलेंगे।", words: [
        { start: .113, end: .357, text: "नमस्ते" },
        { start: .393, end: .629, text: "दुनिया" },
        { start: 1.743, end: 2.079, text: "फिर" },
        { start: 2.247, end: 2.789, text: "मिलेंगे" },
      ],
    }, { start: 3.117, end: 3.567, text: "Measured cue without word timestamps." }];
    const captions = captionClips(addCaptionClips(project, recognized, 0, source));
    assert.deepEqual(captions.map((clip) => [clip.start.toFixed(4), endOf(clip).toFixed(4)]),
      [["3.0565", "3.3145"], ["3.8715", "4.3945"], ["4.5585", "4.7835"]]);
    assert.deepEqual(captions.slice(0, 2).map(({ text }) => text), ["नमस्ते दुनिया,", "फिर मिलेंगे।"]);
    assert.equal(captions[0].wordTiming[1].end.toFixed(4), "0.2580");
    assert.equal(captions[2].wordTiming, undefined);
    assert.equal(captions[0].textBox, true);
    assert.equal(captions[0].textVisual.autoFit.width, 86);
    const amber = { ...source, ...applyClipLook(source, "amber") };
    assert.equal(amber.look, "none");
    assert.equal(amber.basicLook, "amber");
    assert.equal(amber.temperature, 54);
    assert.equal(amber.contrast, 16);
    assert.equal(pasteClipAttributes(source, amber, new Set(["effects"])).basicLook, "amber");
    assert.deepEqual(applyClipLook(amber, "none"), { ...neutralColorAdjustments, look: "none", basicLook: undefined });
  }

  {
    const { applyCaptionTranslations, translateCaptions, translationCaptions } = await vite.ssrLoadModule("/src/caption-translation.ts");
    const project = emptyProject();
    const text = project.tracks.find(({ kind }) => kind === "text");
    const locked = { ...text, id: "locked-captions", locked: true };
    const clips = Array.from({ length: 25 }, (_, index) => ({
      ...newClip(text, index * 2), length: 1.25, caption: true, text: "Good morning.",
    }));
    const protectedCaption = { ...newClip(locked, 0), caption: true, text: "Keep this caption." };
    project.tracks.push(locked);
    project.clips = [...clips, protectedCaption];
    const wanted = translationCaptions(project, new Set());
    const batches = [], progress = [];
    const translations = await translateCaptions(wanted, true, async (lines) => {
      batches.push(lines.length);
      return lines.map(() => "শুভ সকাল।.");
    }, (count) => progress.push(count), new AbortController().signal);
    assert.deepEqual(batches, [24, 1]);
    assert.deepEqual(progress, [24, 25]);
    const next = applyCaptionTranslations(project, translations);
    assert.equal(next.clips[0].text, "Good morning.\nশুভ সকাল।");
    assert.strictEqual(next.clips.at(-1), protectedCaption);
    assert.deepEqual(next.clips.map(({ start, length }) => [start, length]), project.clips.map(({ start, length }) => [start, length]));
    const stale = { ...project, clips: [{ ...clips[0], text: "A change arrived." }, ...project.clips.slice(1)] };
    assert.strictEqual(applyCaptionTranslations(stale, translations), stale);
    const canceled = new AbortController();
    await assert.rejects(() => translateCaptions(wanted, false, async (lines) => {
      canceled.abort();
      return lines.map(() => "صباح الخير.");
    }, () => assert.fail("Canceled translations must not report progress"), canceled.signal), { name: "AbortError" });
  }

  {
    const { applyDescriptionIndex, findDescriptions, packDescriptionVector } = await vite.ssrLoadModule("/src/visual-description-search.ts");
    const portrait = { id: "portrait", path: "/demo/portrait.png", initialRange: { start: 1, end: 3 } };
    const mountain = { id: "mountain", path: "/demo/mountain.png" };
    const vector = packDescriptionVector([0.98, 0.1, 0.08]);
    const project = { ...emptyProject(), assets: [portrait, mountain] };
    const indexed = applyDescriptionIndex(project, [
      { asset: portrait, descriptions: [{ at: 2, text: "A person in a suit", vector }] },
      { asset: mountain, descriptions: [{ at: 0, text: "Mountain peaks", vector: packDescriptionVector([0, 1, 0]) }] },
    ]);
    const reopened = JSON.parse(JSON.stringify(indexed));
    const [match] = findDescriptions(reopened.assets, packDescriptionVector([0.98, 0.14, 0.08]));
    assert.deepEqual([match.asset.id, match.at], ["portrait", 2]);
    const relinked = { ...project, assets: [{ ...portrait, path: "/demo/relink.png" }, mountain] };
    assert.strictEqual(applyDescriptionIndex(relinked, [{ asset: portrait, descriptions: indexed.assets[0].organization.visualDescriptions }]), relinked);
  }

  {
    const { faceRows, linkFaceSamples, rowAt, speakerKeys } = await vite.ssrLoadModule("/src/face-motion.ts");
    const { paintFaceEffect, paintPointMask, sourceWindow } = await vite.ssrLoadModule("/src/assisted-vision-render.ts");
    const sample = (at, x, mouth) => ({ at,x,y:.5,width:.25,height:.30,mouth,eyes:[] });
    const faces = [];
    for (let i = 0; i < 9; i++) linkFaceSamples(faces,
      [sample(i / 10,.28,i % 2 ? .5 : .1), sample(i / 10,.72,.05)], 1, .22);
    assert.equal(faces.length, 2);
    assert.ok(speakerKeys(faces).every(({ x }) => x < 0));
    assert.equal(rowAt(faceRows(faces[0]), .45, .22)[1], .28);
    assert.equal(rowAt(faceRows(faces[0]), 1.25, .22), undefined);
    assert.deepEqual(sourceWindow(100,100,{options:{aspect:2,fit:"contain"}}), { left:0, top:25, w:100, h:50 });
    const blank = () => ({width:16,height:16,data:new Uint8ClampedArray(16*16*4)});
    const image = blank(), result = blank();
    for (let i=0;i<256;i++) image.data.set([i,255-i,i%63,255], i*4);
    paintFaceEffect(image,result,{options:{still:true},regions:[[[0,.5,.5,.35,.20,.05,0]]]},0,true);
    assert.deepEqual(result.data.slice(0,16), image.data.slice(0,16));
    assert.notDeepEqual(result.data, image.data);
    paintPointMask(image,{brush:[[1,1,3],[2,1,3]],options:{columns:4,rows:4}},0);
    assert.equal(image.data[3],0);
    assert.equal(image.data[(8*16+8)*4+3],255);
  }

  {
    const { personNames, personMatches, setPersonTags } = await vite.ssrLoadModule("/src/person-tags.ts");
    const project = emptyProject();
    project.assets = [{ id: "footage", kind: "video", path: "/demo/shot.webm", name: "Interview", duration: 10,
      organization: { smartTags: ["Object · Person"] }, sourceRanges: [{ id: "intro", name: "Intro", start: 2, end: 4 }] }];
    const names = personNames(" Sam  Rivera\nSAM RIVERA\nLeena Singh ");
    assert.deepEqual(names, ["Sam Rivera", "Leena Singh"]);
    assert.throws(() => personNames("a".repeat(65)), /64 characters/);
    const tagged = setPersonTags(setPersonTags(project, "footage", "", ["Leena Singh"]), "footage", "intro", names);
    assert.deepEqual(tagged.assets[0].organization.smartTags, ["Object · Person"]);
    const reopened = JSON.parse(JSON.stringify(tagged));
    const [sam] = personMatches(reopened.assets, "rivera");
    assert.deepEqual([sam.asset.id, sam.shot.start, sam.shot.end], ["footage", 2, 4]);
    assert.equal(personMatches(reopened.assets, "leena").length, 2);
    const cleared = setPersonTags(tagged, "footage", "intro", []);
    assert.equal(personMatches(cleared.assets, "leena").length, 1);
    assert.equal(setPersonTags(project, "footage", "removed", ["Sam Rivera"]), project);
  }

  {
    const { frameTags, applySmartTags } = await vite.ssrLoadModule("/src/smart-bins.ts");
    const { libraryMatches, defaultLibraryFilter } = await vite.ssrLoadModule("/src/media-library.ts");
    const tags = frameTags('{"objects":[" plant ","screen","plant","Unlisted object",5],"shot":" CLOSE-UP "}');
    assert.deepEqual(tags, ["Object · Plant", "Object · Screen", "Shot · Close-up"]);
    assert.deepEqual(frameTags('{"objects":[],"shot":"unknown"}'), []);
    assert.throws(() => frameTags('{"shot":"wide"}'), /invalid media tags/);
    const project = emptyProject();
    const sample = { id: "sample", kind: "image", path: "/demo/sample.png", name: "Sample", duration: 4,
      organization: { favorite: true } };
    project.assets = [sample, { ...sample, id: "outside", path: "/demo/outside.png" }];
    const tagged = applySmartTags(project, [{ asset: sample, tags }]);
    assert.equal(tagged.assets[0].organization.favorite, true);
    assert.deepEqual(libraryMatches(tagged.assets, [], { ...defaultLibraryFilter, smartTag: "Shot · Close-up" })
      .map(({ id }) => id), ["sample"]);
    assert.equal(applySmartTags(project, [{ asset: { ...sample, path: "/old.png" }, tags }]), project);
  }

  {
    const { captionDubCues, addCaptionDub } = await vite.ssrLoadModule("/src/caption-dub.ts");
    const { translationCaptions } = await vite.ssrLoadModule("/src/caption-translation.ts");
    const { recordEdit, restoreHistory, undoEdit } = await vite.ssrLoadModule("/src/project-history.ts");
    const project = emptyProject();
    const text = project.tracks.find(({ kind }) => kind === "text");
    const audio = project.tracks.find(({ kind }) => kind === "audio");
    const pictureDialogue = { ...newClip(audio, 0), volume: 70, length: 12 };
    const first = { ...newClip(text, 2), caption: true, text: "Bonjour\nà tous.", length: 1.25 };
    const second = { ...newClip(text, 7), caption: true, text: "Deuxième ligne.", length: 2 };
    project.clips = [pictureDialogue, first, second];
    const captions = translationCaptions(project, new Set([first.id, second.id]));
    assert.deepEqual(captionDubCues(captions), [{ text: "Bonjour à tous.", seconds: 1.25 }, { text: "Deuxième ligne.", seconds: 2 }]);
    assert.throws(() => captionDubCues([first, { ...second, start: 2.5 }]), /overlaps/);
    assert.throws(() => captionDubCues([{ ...first, length: 0.1 }]), /duration/);
    const files = captions.map(({ length }, i) => ({
      id: `dub-${i}`, kind: "audio", audio: true, duration: length, name: `Cue ${i + 1}.wav`,
      path: `C:/Cutlane/generated-media/dub-${i}.wav`, width: 0, height: 0,
    }));
    const voice = { name: "Test voice", language: "fr-FR" };
    const next = addCaptionDub(project, captions, files, voice);
    const track = next.tracks.at(-1);
    assert.equal(track.audioRole, "dialogue");
    assert.deepEqual(next.clips.filter(({ trackId }) => trackId === track.id).map(({ start, length, source, assetId }) =>
      [start, length, source, assetId]), [[2, 1.25, 0, "dub-0"], [7, 2, 0, "dub-1"]]);
    assert.equal(next.clips[0], pictureDialogue);
    assert.strictEqual(next.clips[1], first);
    assert.deepEqual(JSON.parse(JSON.stringify(next)).assets, files);
    assert.throws(() => addCaptionDub(project, captions, files.slice(0, 1), voice), /does not match/);
    assert.throws(() => addCaptionDub({ ...project, clips: [second] }, captions, files, voice), /changed/);
    const history = recordEdit(restoreHistory(project), () => next);
    assert.strictEqual(undoEdit(history).current, project);
  }

  {
    const { transcriptTitle } = await vite.ssrLoadModule("/src/transcript-titles.ts");
    const { emphasisPoints, punchAtEmphasis, suggestBRoll, insertBRoll } = await vite.ssrLoadModule("/src/transcript-visual-edits.ts");
    const { wordMatches, redactionRanges, muteWordRanges, applyWordRedaction } = await vite.ssrLoadModule("/src/speech-redaction.ts");
    const { readEnvelope: envelopeValue } = await vite.ssrLoadModule("/src/audio-mix.ts");
    const { autoColorGrade, matchColorLevels } = await vite.ssrLoadModule("/src/color-reference.ts");
    const { gradeTables } = await vite.ssrLoadModule("/src/grade.tsx");
    const { filterFrameDetail } = await vite.ssrLoadModule("/src/frame-effects.ts");
    const visualProject = emptyProject();
    const speechAsset = {
      id: "indexed-interview", name: "Interview.mp4", path: "/demo/interview.mp4", audio: true, kind: "video", duration: 24,
      transcript: [
        { start: 1, end: 4, text: "Previously recorded." },
        { start: 5, end: 10, text: "The lighthouse matters! Another sentence." },
      ],
      transcriptWords: [
        { start: 6, end: 6.4, text: "Lighthouse" },
        { start: 7.1, end: 7.5, text: "secret" },
        { start: 7.52, end: 7.8, text: "code!" },
      ],
    };
    const bRollAsset = { id: "lighthouse-footage", name: "Lighthouse shot.mov", path: "/demo/lighthouse.mov", duration: 10, kind: "video" };
    const shotRange = { start: 5, end: 10 };
    assert.equal(transcriptTitle({ ...speechAsset, initialRange: shotRange }), "The lighthouse matters!");
    assert.equal(transcriptTitle({ ...speechAsset, transcript: undefined }), "Lighthouse secret code!");
    const primaryVideo = visualProject.tracks.find(({ kind }) => kind === "video");
    const spoken = { ...newClip(primaryVideo, 10, speechAsset), source: 5, length: 6, rate: 1,
      audioAutomation: { gain: [{ at: 0, value: 50 }, { at: 6, value: 110 }] } };
    const emphasis = emphasisPoints(spoken, speechAsset, 30, "Lighthouse");
    assert.deepEqual(emphasis, [{ at: 1, label: "Lighthouse" }]);
    const punched = punchAtEmphasis(spoken, emphasis, 30, 8);
    assert.equal(punched.motions[0].options.size, 108);
    assert.deepEqual(punchAtEmphasis(punched, emphasis, 30, 8).motions, punched.motions);
    const bRoll = suggestBRoll(visualProject, spoken, speechAsset, [speechAsset, bRollAsset]);
    assert.deepEqual(bRoll.map(({ at, length, match }) => [at, length, match]), [[11, 3, "lighthouse"]]);
    const addedRoll = insertBRoll({ ...visualProject, clips: [spoken] }, bRoll);
    assert.equal(addedRoll.clips[1].assetId, bRollAsset.id);
    assert.equal(addedRoll.clips[1].volume, 0);
    assert.ok(addedRoll.tracks.findIndex(({ id }) => id === addedRoll.clips[1].trackId) < visualProject.tracks.indexOf(primaryVideo) + 1);
    const matches = wordMatches(spoken, speechAsset, "Secret code");
    assert.equal(matches.length, 1);
    const ranges = redactionRanges(matches);
    const muted = muteWordRanges(spoken, ranges);
    assert.equal(envelopeValue(muted.audioAutomation.gain, 2.5, 100), 0);
    assert.ok(Math.abs(envelopeValue(muted.audioAutomation.gain, 1, 100) - 60) < .001);
    assert.ok(Math.abs(envelopeValue(muted.audioAutomation.gain, 4, 100) - 90) < .001);
    const tone = { id: "bleep", kind: "audio", name: "Speech bleep", duration: 1 };
    const bleeped = applyWordRedaction({ ...visualProject, clips: [spoken] }, spoken.id, ranges, tone);
    assert.equal(bleeped.clips.length, 2);
    assert.equal(bleeped.clips[1].start, spoken.start + ranges[0].start);
    assert.equal(bleeped.clips[1].length, ranges[0].end - ranges[0].start);

    const dim = [[.08, .22, .57], [.1, .28, .61], [.14, .36, .7]];
    const corrected = autoColorGrade(dim);
    assert.ok(corrected.exposure > 0);
    assert.ok(corrected.gain[0] > corrected.gain[2]);
    assert.ok(gradeTables(corrected)[1][Math.round(.28 * 255)] > .28);
    const matched = matchColorLevels(dim, [[.1, .3, .66], [.1, .3, .66], [.1, .3, .66]]);
    assert.ok(gradeTables(matched)[0][Math.round(.22 * 255)] > .22);
    const values = [40, 51, 38, 210, 210];
    const sample = { width: values.length, height: 1, data: new Uint8ClampedArray(values.flatMap((value) => [value, value, value, 255])) };
    const filtered = { ...sample, data: new Uint8ClampedArray(sample.data.length) };
    filterFrameDetail(sample, filtered, .8);
    assert.ok(filtered.data[4] < 51 && filtered.data[4] > 40);
    assert.equal(filtered.data[12], 210);
    assert.equal(filtered.data[7], 255);
    filterFrameDetail(sample, filtered, 0);
    assert.deepEqual(filtered.data, sample.data);
    filterFrameDetail(sample, filtered, .8, true);
    assert.ok(filtered.data[4] > 51);
    const { refineMatte } = await vite.ssrLoadModule("/src/matte-refinement.ts");
    const matte = { width: 3, height: 1, data: new Uint8ClampedArray([0, 0, 0, 0, 200, 10, 20, 255, 0, 0, 0, 0]) };
    const maskOutput = { ...matte, data: new Uint8ClampedArray(matte.data.length) };
    refineMatte(matte, maskOutput, { feather: 0, smoothness: 0, expansion: .5 });
    assert.ok(maskOutput.data[3] > 100);
    assert.equal(maskOutput.data[0], 200);
    refineMatte(matte, maskOutput, { feather: 0, smoothness: 0, expansion: -.5 });
    assert.equal(maskOutput.data[3], 0);
    assert.ok(maskOutput.data[7] < 255);
    const { replaceCutoutBackdrop, removeCutoutBackdrop } = await vite.ssrLoadModule("/src/background-replacement.ts");
    const backdropProject = { ...visualProject, clips: [spoken], assets: [speechAsset, bRollAsset] };
    const background = replaceCutoutBackdrop(backdropProject, spoken, speechAsset, { choice: { kind: "color", color: "#334455" } });
    const replacement = background.clips.find((clip) => clip.label === "Solid background");
    assert.ok(replacement.textVisual.svg.includes("#334455"));
    assert.equal(background.clips[0].linkId, replacement.linkId);
    assert.ok(background.tracks.findIndex((track) => track.id === replacement.trackId) > background.tracks.findIndex((track) => track.id === spoken.trackId));
    const media = replaceCutoutBackdrop(background, background.clips[0], speechAsset, { choice: { kind: "media", assetId: bRollAsset.id } });
    assert.equal(media.clips[1].assetId, bRollAsset.id);
    assert.equal(media.clips[1].volume, 0);
    const extra = newClip(media.tracks.find((track) => track.id === media.clips[1].trackId), 20, bRollAsset);
    assert.ok(removeCutoutBackdrop({ ...media, clips: [...media.clips, extra] }, media.clips[0]).clips.includes(extra));
    const { qualityFlags, visualDistance, visualSignature } = await vite.ssrLoadModule("/src/visual-insights.ts");
    const dark = { width: 16, height: 16, data: new Uint8ClampedArray(Array.from({length: 256}, () => [18, 19, 20, 255]).flat()) };
    const light = { ...dark, data: new Uint8ClampedArray(Array.from({length: 256}, () => [235, 237, 239, 255]).flat()) };
    assert.ok(qualityFlags({ ...speechAsset, peaks: [1, .4, 1] }, [dark], { start: 0, end: 24 }).includes("Possible clipped audio"));
    assert.ok(qualityFlags(speechAsset, [dark], { start: 0, end: 24 }).includes("Dark footage"));
    assert.equal(visualDistance(visualSignature(dark), visualSignature(dark)), 0);
    assert.ok(visualDistance(visualSignature(dark), visualSignature(light)) > .6);
    const { buildPodcastVideo } = await vite.ssrLoadModule("/src/podcast-video.ts");
    const podcast = { ...speechAsset, kind: "audio", peaks: [.2, .7, .4, .3] };
    const sequence = buildPodcastVideo(visualProject, podcast, {start: 5, end: 12}, "Anita", true);
    assert.deepEqual(sequence.canvas, { width: 1080, height: 1920 });
    assert.equal(sequence.clips.find((clip) => clip.assetId === podcast.id).source, 5);
    assert.ok(sequence.clips.some((clip) => clip.textVisual?.svg?.includes("<path")));
    assert.ok(sequence.clips.some((clip) => clip.caption && clip.text.includes("lighthouse")));
    assert.ok(sequence.clips.some((clip) => clip.text === "Anita"));
    assert.ok(sequence.markers.length);
    const { activeSpeakerCuts, buildMulticam } = await vite.ssrLoadModule("/src/multicam.tsx");
    const cameras = [
      { ...speechAsset, path: "/demo/a.mov", duration: 6, peaks: [1, 1, .8, .05, .05, .05] },
      { ...bRollAsset, path: "/demo/b.mov", duration: 6, audio: true, peaks: [.05, .05, .05, .9, 1, .9] },
    ];
    const multicam = buildMulticam(cameras.map((camera) => newClip(primaryVideo, 0, camera)), [0, 0], primaryVideo, 30);
    assert.deepEqual(activeSpeakerCuts({ ...visualProject, assets: cameras }, multicam), [{ at: 0, angle: 0 }, { at: 3, angle: 1 }]);
  }

  const { parseLanguagePack } = await vite.ssrLoadModule("/src/interface-language.ts");
  const pack = { version:1, name:"Fixture", locale:"ar-EG", direction:"rtl", messages:{"Timeline height":"ارتفاع الخط الزمني", "Placeholder":""} };
  assert.deepEqual(parseLanguagePack(pack).messages, {"Timeline height":"ارتفاع الخط الزمني"});
  assert.throws(() => parseLanguagePack({ ...pack, direction:"sideways" }), /direction/);
  const { retuneTransformPreset } = await vite.ssrLoadModule("/src/transform-preset-controls.tsx");
  const presetDemoTitle = newClip(emptyProject().tracks.find(track=>track.kind==="text"), 0);
  const tuned = retuneTransformPreset({ ...presetDemoTitle, length:2, x:-50, keys:[{ at:1, x:0 }] }, 50, 2, "last");
  assert.equal(tuned.x, -25);
  assert.deepEqual(tuned.keys, [{at:0.5,x:0}]);


  const { callToAction, emphasizeCaptions, readTitleCsv, tutorialProject } = await vite.ssrLoadModule("/src/title-workflows.ts");
  const { validTitleAnimation } = await vite.ssrLoadModule("/src/title-motion.ts");
  assert.deepEqual(readTitleCsv('\uFEFFtext,end,start\r\n"Name, ""Role""\r\nSecond line",4,2'),
    [{ start: 2, end: 4, text: 'Name, "Role"\nSecond line' }]);
  assert.throws(() => readTitleCsv('start,end,text\n,2,title'), /valid start/);
  assert.throws(() => readTitleCsv('start,end,text\n0,2,"unterminated'), /quoting/);
  for (const name of ["subscribe", "follow", "like", "bio"]) {
    const title = callToAction(name);
    assert.equal(title.opacity, 0);
    assert.equal(title.keys[0].opacity, 100);
    assert.equal(title.keys.at(-1).opacity, 0);
  }
  for (const mode of ["Counter", "Countdown", "Progress ring"]) {
    assert.ok(validTitleAnimation({ id: "timeline-generator", parameters: { mode } }));
  }
  const practice = tutorialProject();
  assert.equal(practice.clips.length, 2);
  const captain = { ...practice.clips[0], caption: true, wordTiming: [{ start: 0, end: .5, text: "Your" }] };
  const captionProject = { ...practice, clips: [captain, practice.clips[1]] };
  const emphasized = emphasizeCaptions(captionProject, new Set(), "Contrast");
  assert.ok(validTitleAnimation(emphasized.clips[0].textVisual.animation));
  assert.equal(emphasized.clips[0].wordTiming, captain.wordTiming);
  assert.equal(emphasized.clips[1], practice.clips[1]);
  assert.throws(() => emphasizeCaptions(captionProject, new Set([practice.clips[1].id]), "Classic"), /unlocked caption/);

  const { cameraLogCube, cameraProfiles, detectedCameraProfile } = await vite.ssrLoadModule("/src/camera-log.ts");
  assert.equal(cameraProfiles.length, 11);
  assert.equal(detectedCameraProfile({ cameraLog: "Sony S-Log3", cameraGamut: "S-Gamut3" }), "sony-slog3");
  assert.equal(detectedCameraProfile({ cameraLog: "Apple Log 2" }), undefined);
  for (const { id } of cameraProfiles) {
    const cube = cameraLogCube(id, "full");
    assert.equal(cube.data.length, cube.size ** 3 * 3);
    assert.ok(cube.data.every((n) => Number.isFinite(n) && n >= 0 && n <= 1));
    assert.ok(cube.data[0] < .02 && cube.data.at(-1) > .95);
    const midpoint = 3 * (8 + 8 * cube.size + 8 * cube.size ** 2);
    const grey = cube.data.slice(midpoint, midpoint + 3);
    assert.ok(Math.max(...grey) - Math.min(...grey) < .001);
    assert.notDeepEqual(grey, cameraLogCube(id, "limited").data.slice(midpoint, midpoint + 3));
  }

  const { colorLevels, matchColorLevels } = await vite.ssrLoadModule("/src/color-reference.ts");
  const flat = (red, green, blue) => new Uint8ClampedArray([red, green, blue, 255, 255, 255, 255, 0]);
  const originalLevels = colorLevels(flat(35, 75, 105));
  const targetLevels = colorLevels(flat(61, 75, 85));
  const match = matchColorLevels(originalLevels, targetLevels);
  assert.deepEqual(match.gain, [1, 1, 1]);
  assert.ok(Math.abs(match.lift[0] * 255 - 26) < 1e-8);
  assert.equal(match.lift[1], 0);
  assert.ok(Math.abs(match.lift[2] * 255 + 20) < 1e-8);

  const { wrapTitleLines } = await vite.ssrLoadModule("/src/fitted-title.ts");
  const { validTextVisual } = await vite.ssrLoadModule("/src/preset-text.ts");
  assert.deepEqual(wrapTitleLines("two words\nlongword", 4, (line) => Array.from(line).length),
    ["two", "word", "s", "long", "word"]);
  assert.ok(validTextVisual({ font: "serif", align: "right", autoFit: { width: 60, height: 20 } }));
  assert.ok(!validTextVisual({ autoFit: { width: 60, height: 0 } }));

  const { resolveKeys } = await vite.ssrLoadModule("/src/shortcuts.tsx");
  assert.equal(resolveKeys({ undo: "R" }).undo, "R");
  assert.equal(resolveKeys({ undo: "R" }).toggleRipple, "");
  assert.equal(resolveKeys({}).exportProject, "Ctrl+E");
  assert.equal(resolveKeys({ exportProject: "" }).exportProject, "");

  const project = emptyProject();
  const [titles, , video, audio] = project.tracks;
  const asset = { id: "source", name: "Source", path: "source.webm", kind: "video",
    duration: 30, width: 3840, height: 2160, fps: 23.976, audio: true };
  {
    const { buildTranscriptSequence, findTranscriptRetakes, matchScriptLines, transcriptPassages, transcriptPieces } =
      await vite.ssrLoadModule("/src/transcript-assembly.ts");
    const first = { ...asset, transcript: [{ start: 1, end: 4, text: "Um, trim the opening scene." }],
      transcriptWords: [{ start: 1, end: 1.4, text: "Um," }, { start: 1.9, end: 2.2, text: "trim" }] };
    const other = { ...asset, id: "voice", kind: "audio", transcript: [
      { start: 3, end: 5, text: "Trim the opening scene." },
      { start: 8, end: 9.5, text: "Deliver the final mix" },
      { start: 9.6, end: 11, text: "in stereo." },
    ] };
    const passages = transcriptPassages([first, other]);
    assert.equal(passages.length, 4);
    assert.equal(findTranscriptRetakes(passages)[0].takes[0].assetId, other.id);
    const matched = matchScriptLines("Deliver the final mix in stereo.\nTrim the opening scene.\nMissing text", passages);
    assert.equal(matched[0].match.start, 8);
    assert.equal(matched[0].match.end, 11);
    assert.equal(matched[1].match.assetId, other.id);
    assert.equal(matched[2].match, undefined);
    const edits = [
      { id: "a", passage: matched[0].match, removed: [] },
      { id: "b", passage: passages[0], removed: [1] },
    ];
    assert.deepEqual(transcriptPieces({ ...edits[1], removed: [0, 1] }, first, project.fps), [
      { start: 1.4, end: 1.9 }, { start: 2.2, end: 4 },
    ]);
    assert.deepEqual(transcriptPieces({ ...edits[1], passage: { ...passages[0], text: "Um, trim." }, removed: [0, 1] }, first, project.fps), []);
    const timeline = buildTranscriptSequence({ ...project, assets: [first, other] }, edits, "First assembly");
    assert.equal(timeline.clips[0].trackId, timeline.tracks.find(({ kind }) => kind === "audio").id);
    assert.deepEqual(timeline.clips.map(({ assetId, start, source, length }) => [assetId, start, source, length]), [
      [other.id, 0, 8, 3], [first.id, 3, 1, .9], [first.id, 3.9, 2.2, 1.8],
    ]);
    assert.throws(() => buildTranscriptSequence(project, edits, ""), /unavailable/);
  }
  {
    const { buildHighlightTimelines, planHighlights } = await vite.ssrLoadModule("/src/transcript-highlights.ts");
    const { timelineView, changeTimeline, mainTimeline } = await vite.ssrLoadModule("/src/sequences.ts");
    const transcript = Array.from({ length: 24 }, (_, index) => ({
      start: 2 + index * 5, end: 6 + index * 5,
      text: index % 3 ? "Repeat the demonstration." : `Explain the specific result number ${index}.`,
    }));
    const footage = { ...asset, duration: 122, transcript, transcriptWords: transcript.flatMap((cue) => {
      const words = cue.text.split(" ");
      return words.map((text, index) => ({ start: cue.start + index * .3, end: cue.start + index * .3 + .2, text }));
    }) };
    const root = { ...project, assets: [footage], matchFirstClip: true };
    const ranked = planHighlights(footage, root.fps, 15, "shorts");
    assert.equal(ranked.length, 5);
    assert.ok(ranked.every((item, index) =>
      item.endFrame - item.startFrame <= 15 * root.fps &&
      (index === 0 || item.score <= ranked[index - 1].score) &&
      ranked.every((other) => other === item || other.endFrame <= item.startFrame || item.endFrame <= other.startFrame)));
    const shorts = buildHighlightTimelines(root, footage, ranked, "shorts");
    const withShorts = { ...root, sequences: shorts };
    const address = { sequence: shorts[0].id, path: [] };
    const portrait = timelineView(withShorts, address);
    assert.deepEqual([portrait.width, portrait.height, portrait.matchFirstClip], [1080, 1920, undefined]);
    const short = portrait.clips.find(({ assetId }) => assetId === footage.id);
    assert.equal(short.fit, "cover");
    assert.equal(short.source * root.fps, ranked[0].startFrame);
    const captions = captionClips(portrait);
    assert.equal(captions[0].start, 0);
    assert.equal(captions[0].wordTiming[0].start, 0);
    assert.ok(captions.every((clip) => endOf(clip) <= short.length + .00001));
    const resized = changeTimeline(withShorts, address, (current) => ({ ...current, width: 720, height: 1280 }));
    assert.deepEqual([timelineView(resized, mainTimeline).width, timelineView(resized, mainTimeline).height], [root.width, root.height]);
    assert.deepEqual(resized.sequences[0].canvas, { width: 720, height: 1280 });
    assert.deepEqual(resized.sequences[1].canvas, { width: 1080, height: 1920 });
    assert.equal(resized.matchFirstClip, true);

    for (const seconds of [30, 60, 90]) {
      const plan = planHighlights(footage, root.fps, seconds, "recap");
      assert.ok(plan.every((item, index) => index === 0 || item.startFrame >= plan[index - 1].endFrame));
      const [recap] = buildHighlightTimelines(root, footage, plan, "recap");
      const duration = endOf(recap.clips.at(-1));
      assert.ok(duration > seconds - 5 && duration <= seconds + .00001);
      assert.equal(recap.canvas, undefined);
      assert.ok(recap.clips.every((clip, index) => index === 0 || Math.abs(clip.start - endOf(recap.clips[index - 1])) < 1e-6));
    }
    assert.deepEqual(planHighlights(asset, root.fps, 30, "shorts"), []);
  }
  {
    const { buildBeatSequence, planBeatAssembly } = await vite.ssrLoadModule("/src/beat-assembly.tsx");
    const soundtrack = { ...asset, id: "song", kind: "audio", beats: [.5, 1, 1.5, 2, 2.5, 3] };
    const plan = planBeatAssembly(soundtrack, [asset, { ...asset, id: "cutaway" }], 30, 2, 6);
    assert.deepEqual(plan.shots.map(({ asset, start, source, length }) => [asset.id, start, source, length]), [
      [asset.id, 0, 0, 1], ["cutaway", 1, 0, 1], [asset.id, 2, 1, 1],
    ]);
    const sequence = buildBeatSequence(soundtrack, plan);
    assert.ok(sequence.clips.slice(0, -1).every(({ volume }) => volume === 0));
    assert.equal(sequence.clips.at(-1).length, 3);
    assert.equal(sequence.clips.at(-1).audioRole, "music");
    assert.equal(planBeatAssembly(soundtrack, [{ ...asset, duration: .6 }], 30, 2, 6).shots.length, 0);
  }
  {
    const { tightenTalkingHead } = await vite.ssrLoadModule("/src/speech-edit.ts");
    const speaker = { ...newClip(video, 0, asset), length: 8 };
    const next = { ...newClip(video, 9, asset), length: 2 };
    const base = { ...project, assets: [asset], clips: [speaker, next] };
    const pauses = [{ start: 2, end: 3 }, { start: 5, end: 6 }];
    const tightened = tightenTalkingHead(base, speaker, pauses);
    assert.deepEqual(tightened.clips.map(({ scale }) => scale), [100, 108, 100, 100]);
    assert.ok(tightened.clips.at(-1).start < 9);
    assert.ok(tightened.clips[1].source > 2.8);
    assert.equal(tightenTalkingHead(base, speaker, []), base);
    assert.throws(() => tightenTalkingHead({ ...base, tracks: base.tracks.map((track) =>
      track.id === video.id ? { ...track, locked: true } : track) }, speaker, pauses), /Unlock/);
  }
  {
    const { poseAt } = await vite.ssrLoadModule("/src/model.ts");
    const { parseTransformExpression } = await vite.ssrLoadModule("/src/transform-expressions.ts");
    const { mergeProjectRevisions } = await vite.ssrLoadModule("/src/project-collaboration.ts");
    const { applyRetimeCurve } = await vite.ssrLoadModule("/src/speed-ramps.ts");
    const driver = { ...newClip(video, 0, asset), length: 3, keys: [{ at: 3, x: 30 }] };
    const follower = { ...newClip(titles, 0), length: 3, motionParent: driver.id,
      transformExpressions: { y: parseTransformExpression("loop(1, 10)") } };
    const base = { ...project, assets: [asset], clips: [driver, follower] };
    const visible = renderClips(base).find(({ clip }) => clip.id === follower.id).clip;
    assert.equal(poseAt(visible, 2).x, 20);
    assert.equal(poseAt(visible, .25).y, 39);
    const trimmed = sliceClip(follower, .25, 2);
    assert.equal(poseAt(trimmed, 0).y, 39);
    assert.throws(() => parseTransformExpression("eval(x)"), /Use wiggle/);
    const local = { ...base, clips: [{ ...driver, scale: 80 }, follower] };
    const remote = { ...base, clips: [driver, { ...follower, text: "Remote title" }] };
    const merged = mergeProjectRevisions(base, local, remote);
    assert.deepEqual(merged.conflicts, []);
    assert.equal(merged.project.clips[0].scale, 80);
    assert.equal(merged.project.clips[1].text, "Remote title");
    assert.ok(mergeProjectRevisions(base, local, { ...base, clips: [{ ...driver, scale: 60 }, follower] }).conflicts.some(path => path.endsWith("scale")));
    const source = { ...base, clips: [driver] };
    const [ramp] = applyRetimeCurve(source, driver, [2, .25, .25, 2], "frameBlend").clips;
    assert.equal(ramp.length, driver.length);
    const parts = ramp.compound.clips;
    assert.equal(parts[0].retimeInterpolation, "frameBlend");
    assert.ok(parts[0].rate > parts[Math.floor(parts.length / 2)].rate);
    assert.ok(Math.abs(parts.at(-1).source + parts.at(-1).rate * parts.at(-1).length - 3) < 1e-6);
    const [updated] = applyRetimeCurve({ ...source, clips: [ramp] }, ramp, [1, 2, 2, 1], "opticalFlow").clips;
    assert.equal(updated.retimeCurve.base.id, driver.id);
  }
  {
    const { buildMulticam, switchMulticam, timecodeSeconds } = await vite.ssrLoadModule("/src/multicam.tsx");
    const { arrangeSplitLayout } = await vite.ssrLoadModule("/src/layout-templates.ts");
    const { readInterchange, writeInterchange, linkInterchange } = await vite.ssrLoadModule("/src/interchange.ts");
    const { audioSampleEdit, fadeCurve } = await vite.ssrLoadModule("/src/audio-samples.tsx");
    const { spectrum } = await vite.ssrLoadModule("/src/spectrogram.tsx");
    const shot = { ...newClip(video, 1, asset), length: 4, source: 3 };
    const alternate = { ...newClip(video, 9, asset), length: 5, source: 6 };
    assert.equal(timecodeSeconds("01:00:00:00", 30), 3600);
    assert.equal(timecodeSeconds("00:01:00;00", 30000 / 1001), undefined);
    assert.ok(Math.abs(timecodeSeconds("00:10:00;00", 30000 / 1001) - 600) < .002);
    const multicam = buildMulticam([shot, alternate], [0, -1], video, 30);
    assert.equal(multicam.length, 4);
    assert.equal(multicam.multicam.angles[1].clip.source, 7);
    const live = switchMulticam(multicam, 2.5, 1, 30, false);
    assert.deepEqual(live.compound.clips.map(({ source, length }) => [source, length]), [[3, 1.5], [8.5, 2.5]]);
    const replaced = switchMulticam(live, 3, 0, 30, true);
    assert.deepEqual(replaced.multicam.cuts, [{ at: 0, angle: 0 }, { at: 1.5, angle: 0 }]);
    const source = { ...project, assets: [asset], clips: [shot, alternate] };
    const layout = arrangeSplitLayout(source, new Set([shot.id, alternate.id]), "Two-up");
    assert.deepEqual(layout.clips.map(({ start, layoutCell }) => [start, layoutCell.x, layoutCell.width]), [[1, 0, 50], [1, 50, 50]]);
    for (const format of ["edl", "otio"]) {
      const edit = readInterchange(writeInterchange(source, format), format, project.fps);
      const linked = linkInterchange(edit, source);
      assert.deepEqual(linked.sequence.clips.map(({ start, source, length, assetId }) => [start, source, length, assetId]),
        [[1, 3, 4, asset.id], [9, 6, 5, asset.id]]);
    }
    const sample = { ...shot, audioStrip: { fx: { spectralNotches: [{ start: .5, end: 2, low: 410, high: 470 }] } } };
    const [left, right] = audioSampleEdit(sample, 24001, 192000, true);
    assert.equal(Math.round(left.length * 48000), 24001);
    assert.equal(right.start, left.start + left.length);
    assert.equal(right.audioStrip.fx.spectralNotches[0].start, 0);
    assert.ok(fadeCurve(.5, "equalPower") > .7);
    const tone = Float32Array.from({ length: 512 }, (_, i) => Math.sin(2 * Math.PI * i / 16));
    const fft = spectrum(tone, 0);
    assert.equal(fft.indexOf(Math.max(...fft)), 32);
  }
  {
    const { speedRamps, rampSelectedClips } = await vite.ssrLoadModule("/src/speed-ramps.ts");
    const { applyFinishingRecipe } = await vite.ssrLoadModule("/src/finishing-recipes.ts");
    const { applyCutPresets } = await vite.ssrLoadModule("/src/cut-application.ts");
    const { styleTitleRange, defaultRichTitle, validRichTitle } = await vite.ssrLoadModule("/src/rich-title.ts");
    const { createMask, maskAt, sliceMask } = await vite.ssrLoadModule("/src/mask.ts");
    const { clipWaveform, editGainKey, gainKeyDecibels, previewStrip, readEnvelope, sliceAudioAutomation } = await vite.ssrLoadModule("/src/audio-mix.ts");
    const picture = { ...newClip(video, 0, asset), source: 2, length: 4 };
    const next = { ...newClip(video, 4, asset), source: 4, length: 4 };
    const selected = new Set([picture.id, next.id]);
    const edited = { ...project, assets: [asset], clips: [picture, next] };
    for (const name of speedRamps) {
      const ramp = rampSelectedClips(edited, selected, name, true, 2);
      assert.deepEqual(ramp.clips.map(({ start, length }) => [start, length]), [[0, 4], [4, 4]]);
      assert.ok(ramp.clips.every(({ compound }) => new Set(compound.clips.map(({ rate }) => rate)).size > 2));
      for (const { compound } of ramp.clips) for (let i = 1; i < compound.clips.length; i++) {
        const [a, b] = [compound.clips[i - 1], compound.clips[i]];
        assert.ok(Math.abs(a.source + a.length * a.rate - b.source) < 1e-6);
      }
    }
    const sound = { ...asset, id: "whoosh", name: "Whoosh", kind: "audio", duration: .5 };
    const dressed = applyFinishingRecipe(edited, selected, "Warm film", sound);
    assert.equal(dressed.clips.filter(({ letterbox }) => !!letterbox).length, 1);
    assert.equal(dressed.clips.filter(({ assetId }) => assetId === sound.id).length, 2);
    assert.equal(dressed.clips[0].look, "amber");
    assert.equal(applyCutPresets(edited, selected, [{kind:"dissolve",duration:.6}]).count, 1);
    const mask = createMask("rectangle");
    mask.keys = [{ ...maskAt(mask, 0), at: 0, x: 20 }, { ...maskAt(mask, 0), at: 4, x: 100, curves: { x: [0, 0] } }];
    assert.equal(maskAt(mask, 2).x, 30);
    assert.ok(Math.abs(maskAt(sliceMask(mask, 1, 2), 1).x - 30) < 1e-8);
    const gain = [{at:0,value:20},{at:4,value:100,curve:[0,0]}];
    assert.equal(readEnvelope(gain, 2, 100), 30);
    assert.ok(Math.abs(readEnvelope(sliceAudioAutomation({gain},1,2).gain, 1, 100) - 30) < 1e-8);
    const keys = [{ at: 0, value: 100 }, { at: 1, value: 25, curve: [.2, .8] }, { at: 2, value: 100 }];
    const shifted = editGainKey(keys, 3, 28.2, 4, 30, keys[1]);
    assert.deepEqual(shifted[1], { at: 59 / 30, value: 28.2, curve: [.2, .8] });
    assert.equal(gainKeyDecibels(shifted[1].value), "-11.0 dB");
    const automated = previewStrip(project, { ...picture, audioAutomation: { gain: shifted } }, video, undefined, undefined, shifted[1].at);
    assert.ok(Math.abs(automated.left - .282) < 1e-8 && automated.left === automated.right);
    const inserted = editGainKey(shifted, 0.714, 40, 4, 30);
    assert.equal(inserted[1].at, 21 / 30);
    const full = Array.from({ length: 64 }, (_, index) => ({ at: index / 30, value: 100 }));
    assert.equal(editGainKey(full, 3, 20, 4, 30), full);
    assert.equal(editGainKey(full, 0, 20, 4, 30)[0].value, 20);
    assert.deepEqual(clipWaveform({ source: 2, length: 2, rate: 2 }, { ...sound, duration: 8, peaks: [0, .1, .2, .3, .4, .5, .8, 1] }, 12),
      [.2, .3, .4, .5]);
    const rich = styleTitleRange(defaultRichTitle, "A👩‍💻B", {style:"Glow",color:"#889900",accent:"#778877"},2,4);
    assert.deepEqual(rich.spans.map(({from,to}) => [from,to]), [[1,6]]);
    assert.ok(validRichTitle(rich));
  }
  const { mayNeedPreviewCopy, compatibilityPreview } = await vite.ssrLoadModule("/src/preview-compatibility.ts");
  const avi = { ...asset, path: "C:\\Media\\Archive.AVI", videoCodec: "mpeg4", proxy: "Preview.mp4" };
  assert.equal(mayNeedPreviewCopy(avi), true);
  assert.equal(compatibilityPreview(avi, false), "Preview.mp4");
  const hevc = { ...asset, path: "Video.mp4", videoCodec: "hevc", proxy: "Video.preview.mp4" };
  assert.equal(compatibilityPreview(hevc, false), undefined);
  assert.equal(compatibilityPreview(hevc, true), "Video.preview.mp4");
  assert.equal(mayNeedPreviewCopy({ ...asset, kind: "audio", path: "raw.aac" }), true);

  const first = { ...newClip(video, 0, asset), length: 4, source: 2,
    keys: [{ at: 0, x: 0 }, { at: 4, x: 100 }] };
  const second = { ...newClip(video, 4, asset), length: 4,
    transition: { from: first.id, kind: "dissolve", duration: 0.5, centered: true } };
  const bed = { ...newClip(audio, 0, asset), length: 8 };
  const jLength = splitAudioDuration("lead", .31, 1, 30, first, second);
  assert.equal(jLength, 9 / 30);
  assert.equal(splitAudioDuration("tail", .31, .01, 30, first, second), 0);
  const jCut = { ...second, source: 2, transition: { from: first.id, kind: "t004", duration: jLength, centered: true } };
  const lCut = { ...second, transition: { ...jCut.transition, kind: "t005" } };
  const jLayers = renderClips({ ...project, assets: [asset], clips: [first, jCut] });
  const lLayers = renderClips({ ...project, assets: [asset], clips: [first, lCut] });
  assert.equal(jLayers.find(({ clip }) => clip.id === second.id).audioWindow.from, 3.7);
  assert.equal(lLayers.find(({ clip }) => clip.id === first.id).audioWindow.to, 4.3);
  assert.equal(jLayers.find(({ clip }) => clip.id === second.id).from, 4);
  assert.equal(lLayers.find(({ clip }) => clip.id === first.id).to, 4);

  const { mergeTranscript, transcriptEntries } = await vite.ssrLoadModule("/src/timeline-index.ts");
  const transcript = mergeTranscript([{ start: 0, end: 1, text: "Before" }], [
    { start: 1.5, end: 2.5, text: "Interview answer" }, { start: 3, end: 4, text: "Last" },
  ], 2, 4);
  assert.deepEqual(transcriptEntries({ ...first, rate: 2, length: 1.75 }, { ...asset, transcript }, 30), [
    { at: 0.7666666666666667, text: "Interview answer" }, { at: 1.5, text: "Last" },
  ]);

  const { cleanKeyframes } = await vite.ssrLoadModule("/src/keyframe-cleanup.tsx");
  const curve = { ...first, keys: [{ at: 0, x: 0 }, { at: 1, x: 10, opacity: 75 }, { at: 2, x: 20 },
    { at: 3, x: 30, opacity: 100 }] };
  const simplified = cleanKeyframes(curve, 0, 0.1);
  assert.deepEqual(simplified, [{ at: 0, x: 0 }, { at: 1, opacity: 75 }, { at: 3, x: 30, opacity: 100 }]);
  assert.equal(cleanKeyframes({ ...curve, keys: [{ at: 0, x: 0 }, { at: 1, x: 15 }, { at: 2, x: 20 }] }, 1, 0)[1].x, 10);

  const { estimateTempo, buildBeatMarkers } = await vite.ssrLoadModule("/src/beat-markers.tsx");
  const onsets = Array.from({ length: 20 }, (_, n) => 2.15 + n / 2);
  assert.equal(estimateTempo(onsets), 120);
  const grid = buildBeatMarkers(first, { ...asset, beats: onsets }, 30, 120, 3, -0.15);
  assert.equal(grid[0].at, 0);
  assert.equal(grid[0].kind, "bar");
  assert.equal(grid[3].at, 1.5);
  assert.equal(grid[3].name, "Bar 2");

  project.assets = [asset];
  project.clips = [first, second, bed];
  const speedBatch = batchClipSpeed(project, new Set([first.id, second.id]), 2);
  assert.deepEqual(speedBatch.clips.map(({ rate, length, start, source }) => [rate, length, start, source]),
    [[2, 2, first.start, first.source], [2, 2, second.start, second.source], [bed.rate, bed.length, bed.start, bed.source]]);
  const linkedBatch = { ...project, clips: [{ ...first, linkId: "example" }, second, { ...bed, linkId: "example" }],
    tracks: project.tracks.map((track) => track.id === audio.id ? { ...track, locked: true } : track) };
  const lockedBatch = batchClipSpeed(linkedBatch, new Set([first.id, second.id]), 2);
  assert.deepEqual(lockedBatch.clips.map(({ rate }) => rate), [1, 2, 1]);
  assert.equal(batchClipSpeed(project, new Set([first.id]), 0), project);
  const { audioEdgeTargets, trimQuietEdges } = await vite.ssrLoadModule("/src/batch-silence.tsx");
  assert.deepEqual(audioEdgeTargets(project, new Set(), new Set()).map(({ clipId }) => clipId), [bed.id]);
  const music = { ...bed, audioAutomation: { gain: [{ at: 0, value: 0 }, { at: 8, value: 100 }] } };
  const trimmed = trimQuietEdges({ ...project, clips: [first, second, music] }, [{ clipId: bed.id, head: 2, tail: 1 }], 0);
  assert.equal(trimmed.changed, 1);
  assert.equal(trimmed.project.clips[2].length, 5);
  assert.equal(trimmed.project.clips[2].source, 2);
  assert.deepEqual(sliceClip(music, 2, 4).audioAutomation.gain, [{ at: 0, value: 25 }, { at: 4, value: 75 }]);
  const { stockSounds, stockWav, stockRate } = await vite.ssrLoadModule("/src/stock-sounds.ts");
  const bedSound = stockSounds.find(({ kind }) => kind === "music");
  const audioBytes = stockWav(bedSound, 3.5);
  const header = new DataView(audioBytes);
  assert.equal(header.getUint32(24, true), stockRate);
  assert.equal(header.getUint32(40, true), Math.ceil(stockRate * 3.5) * 2);
  assert.equal(header.getInt16(audioBytes.byteLength - 2, true), 0);
  assert.ok(new Int16Array(audioBytes, 44).some((value) => Math.abs(value) > 1000));

  const audioGaps = { ...project, clips: [{ ...first, start: 2 }, { ...second, start: 7 }] };
  assert.deepEqual(timelineGaps(audioGaps), [{ start: 0, end: 2 }, { start: 6, end: 7 }]);
  const closedGaps = tidyTimeline(audioGaps, false);
  assert.equal(closedGaps.tracks, audioGaps.tracks);
  assert.deepEqual(closedGaps.clips.map(({ start }) => start), [0, 4]);
  const whooshCut = styleSelectedCuts(project, new Set([first.id, second.id]), [{ kind:"t041", duration:.4 }]);
  assert.equal(whooshCut.project.clips[1].transition.whoosh, true);
  const overlap = { ...second, start: first.length - .5, transition: { from: first.id, kind: "dissolve", duration: .5, centered: false } };
  const legacyBatch = styleSelectedCuts({ ...project, clips: [first, overlap] }, new Set([first.id, second.id]),
    [{ kind: "wipe-left", duration: .8 }]);
  assert.equal(legacyBatch.count, 1);
  assert.equal(legacyBatch.project.clips[1].start, overlap.start);
  assert.deepEqual(legacyBatch.project.clips[1].transition, { from: first.id, kind: "wipe-left", duration: .5, centered: false, whoosh: undefined });

  {
    const { searchSpeech } = await vite.ssrLoadModule("/src/speech-search.tsx");
    const recognized = { ...asset, transcript: [{ start: 4, end: 6, text: "Interview about Jaipur" }],
      transcriptWords: [{ start: 5.1, end: 5.6, text: "Jaipur" }] };
    assert.equal(searchSpeech([recognized], "JAIPUR")[0].at, 5.1);

    const { draftChapters, insertChapters } = await vite.ssrLoadModule("/src/chapter-draft.tsx");
    const sections = draftChapters([
      { start: 0, end: 4, text: "So, the opening shot tells the story." },
      { start: 23, end: 27, text: "Lighting and color correction." },
    ], 20, 30);
    assert.deepEqual(sections, [{ at: 0, name: "The opening shot tells the story" }, { at: 23, name: "Lighting and color correction" }]);
    assert.equal(insertChapters(project, sections.slice(0, 1), true).clips.filter((clip) => clip.text).length, 1);

    const { updateSharedTextStyle, linkTitleStyle } = await vite.ssrLoadModule("/src/shared-text-styles.tsx");
    const style = { id: "id", name: "Captions", color: "#ffffff", fontSize: 7 };
    const title = linkTitleStyle({ ...newClip(titles, 0), text: "caption word", caption: true, length: 1 }, style);
    const styledProject = updateSharedTextStyle({
      ...project, clips: [title], sequences: [{ id: "seq", name: "Alt", tracks: [titles], clips: [{ ...title, id: "alt" }] }],
    }, { ...style, color: "#68ffaa", visual: { align: "right" } });
    assert.equal(styledProject.clips[0].color, "#68ffaa");
    assert.equal(styledProject.sequences[0].clips[0].textVisual.align, "right");
    const { nudgeCaptions, editCaptionText } = await vite.ssrLoadModule("/src/subtitles.ts");
    assert.equal(nudgeCaptions(styledProject, new Set([title.id]), 5).clips[0].start, 5 / project.fps);
    assert.equal(editCaptionText({ ...title, wordTiming: [{ start: 0, end: .4, text: "caption" }] }, "changed").wordTiming, undefined);

    const { speechSentences } = await vite.ssrLoadModule("/src/speech-edit.ts");
    const cues = speechSentences([{ start: 0, end: 1, text: "th— the idea", words: [
      { start: 0, end: .12, text: "th—" }, { start: .22, end: .42, text: "the" }, { start: .5, end: .9, text: "idea" },
    ] }], 1);
    assert.equal(cues[0].words[0].suggestion, "False start");
  }
  {
    const { refitLayout } = await vite.ssrLoadModule("/src/layout-refit.ts");
    const title = { ...newClip(titles, 0), y: 42, x: 35, fontSize: 12, text: "This long line must fit the portrait preview" };
    const slot = { ...first, templateSlot: { name: "Camera" }, fit: "cover" };
    const portrait = refitLayout({ ...project, width: 1920, height: 1080, clips: [title, slot] }, 1080, 1920);
    assert.equal(portrait.width, 1080);
    assert.equal(portrait.clips[1].fit, "blur");
    assert.ok(portrait.clips[0].fontSize < 12 && portrait.clips[0].y < 31);
  }
  {
    const { applyQuickMotion, hitDelay } = await vite.ssrLoadModule("/src/quick-motion.ts");
    const visual = new Set([first.id]);
    const snapZoom = applyQuickMotion(project, visual, "snap", 0).clips[0].motions[0];
    assert.deepEqual(snapZoom.options, { size: 130 });
    assert.equal(snapZoom.ease, "Out");
    const shake = applyQuickMotion({ ...project, markers: [{ id: "hit", at: 1.5, name: "Hit", color: "#FFFFFF" }] },
      visual, "shakeHeavy", 1.43).clips[0].motions[0];
    assert.equal(shake.delay, 1.5);
    assert.equal(shake.options.blur, 12);
    assert.equal(hitDelay({ ...first, start: 2 }, .5, 2.35, 30, [2.4]), .4);
    const stills = { ...project, assets: [{ ...asset, kind: "image", audio: false }] };
    assert.equal(applyQuickMotion(stills, visual, "kenBurns", 0).clips[0].motions[0].options.dir, "Right");
  }
  project.markers = [{ id: "one", at: 0, name: "Intro", color: "#FFFFFF" },
    { id: "two", at: 65.4, name: "Part\nTwo", color: "#FFFFFF" }];

  assert.deepEqual(matchCanvas(asset, 30), { width: 3840, height: 2160, fps: 24, matchFirstClip: undefined });
  assert.equal(parseTimecode("01:02:03:24", 30), 3723.8);
  assert.equal(parseTimecode("00:00:01:30", 30), undefined);
  assert.equal(chaptersFromMarkers(project.markers), "00:00 Intro\n01:05 Part Two");

  assert.equal(cutTime(project, 2, 1), 4);
  assert.equal(cutTime(project, 6, -1), 4);
  assert.equal(nudgeClips(project, new Set([first.id]), "move", 1), project);
  assert.equal(nudgeClips(project, new Set([first.id, second.id]), "move", 10).clips[0].start, 10 / project.fps);
  assert.equal(nudgeClips(project, new Set([first.id, second.id]), "move", 1).clips[1].transition.from, first.id);
  const nudgedHead = nudgeClips(project, new Set([first.id]), "head", 10).clips[0];
  assert.equal(nudgedHead.start, 10 / project.fps);
  assert.equal(nudgedHead.source, 2 + 10 / project.fps);
  assert.ok(Math.abs(endOf(nudgeClips(project, new Set([second.id]), "tail", -10).clips[1]) - (8 - 10 / project.fps)) < 0.00001);
  assert.equal(nudgeClips(project, new Set([bed.id]), "move", 1).clips[2].start, 1 / project.fps);
  const locked = { ...project, tracks: [titles, { ...video, locked: true }, audio] };
  assert.equal(nudgeClips(locked, new Set([first.id]), "head", 1), locked);
  const byId = (timeline, id) => timeline.clips.find((clip) => clip.id === id);
  assert.equal(byId(deleteClips(project, new Set([first.id]), true), second.id).start, 0);
  const independent = { ...project, tracks: [{ ...video, ripple: false }, audio] };
  assert.equal(byId(deleteClips(independent, new Set([first.id]), true), second.id).start, 4);
  assert.equal(byId(deleteClips(project, new Set([first.id]), true), bed.id), bed);
  const pair = sourcePatchClips({ ...first, id: "patch", start: 4 }, asset, audio, "right");
  assert.equal(pair[0].volume, 0);
  assert.equal(pair[1].audioStrip.channel, "right");
  assert.equal(pair[0].linkId, pair[1].linkId);
  assert.equal(pair[1].trackId, audio.id);
  const patched = placeSourceOnTrack(project, pair, false);
  assert.equal(byId(patched, second.id).start, 8);
  assert.equal(byId(patched, pair[1].id).source, first.source);
  const linkSelection = new Set([pair[0].id]);
  const splitPair = splitAt(patched, 6, linkSelection);
  assert.equal(splitPair.right.length, 2);
  const [pictureTail, audioTail] = splitPair.right.map((id) => byId(splitPair.project, id));
  assert.equal(pictureTail.linkId, audioTail.linkId);
  assert.notEqual(pictureTail.linkId, pair[0].linkId);
  const lockedPatch = { ...patched, tracks: patched.tracks.map((track) => track.id === audio.id ? { ...track, locked: true } : track) };
  assert.equal(splitAt(lockedPatch, 6, linkSelection).project, lockedPatch);
  assert.equal(deleteClips(lockedPatch, linkSelection, false), lockedPatch);
  assert.ok(pair.every(({ id }) => !byId(deleteClips(patched, linkSelection, false), id)));
  assert.ok(pair.every(({ id }) => !byId(setClipLinks(patched, linkSelection, false), id).linkId));
  const syncProject = { ...project, tracks: project.tracks.map((track) => track.id === audio.id ? { ...track, syncLock: true } : track) };
  const syncInserted = placeSourceOnTrack(syncProject, { ...first, id: "insert", start: 4 }, false);
  assert.ok(syncInserted.clips.some((clip) => clip.trackId === audio.id && clip.start === 8 && clip.source === 4));
  const rippleSync = deleteClips(syncProject, new Set([first.id]), true);
  assert.equal(byId(rippleSync, bed.id).start, 0);
  assert.equal(byId(rippleSync, bed.id).source, 4);
  assert.equal(byId(rippleSync, bed.id).length, 4);
  const { trimViewerPair } = await vite.ssrLoadModule("/src/trim-viewers.tsx");
  const trimPair = trimViewerPair(project, new Set([second.id]), "roll");
  assert.equal(trimPair.outgoing.id, first.id);
  assert.equal(trimPair.incoming.id, second.id);
  const rolled = advancedTrim(project, new Set([second.id]), "roll", 15);
  assert.equal(endOf(byId(rolled, first.id)), 4.5);
  assert.equal(byId(rolled, second.id).start, 4.5);
  assert.equal(byId(rolled, second.id).source, 0.5);
  assert.equal(endOf(byId(rolled, second.id)), 8);
  assert.ok(byId(rolled, second.id).transition);
  const third = { ...newClip(video, 8, asset), length: 3 };
  const slide = advancedTrim({ ...project, clips: [...project.clips, third] }, new Set([second.id]), "slide", 15);
  assert.equal(byId(slide, second.id).start, 4.5);
  assert.equal(byId(slide, second.id).source, 0);
  assert.equal(byId(slide, third.id).start, 8.5);
  const slipped = advancedTrim(project, new Set([first.id]), "slip", -30);
  assert.equal(byId(slipped, first.id).source, 1);
  assert.equal(byId(slipped, first.id).start, first.start);
  assert.throws(() => advancedTrim(project, new Set([second.id]), "roll", -15), /source handles/);
  const rippled = advancedTrim(project, new Set([first.id]), "ripple-tail", -30);
  assert.equal(byId(rippled, second.id).start, 3);
  assert.equal(byId(rippled, bed.id).start, 0);
  const joined = styleSelectedCuts(project, new Set([first.id, second.id]),
    [{ kind: "dissolve", duration: 0.6 }, { kind: "wipe", duration: 1 }], () => 0.9);
  assert.equal(byId(joined.project, second.id).transition.kind, "wipe");
  const copied = transferKeyframes(second, first.keys, 0.5, 0.5, project.fps);
  assert.deepEqual(copied.keys.map(({ at }) => at), [0.5, 2.5]);
  const ranges = { start: 1, end: 3 };
  const fitted = fourPointEdit(project, { ...newClip(video, 0, asset), id: "fit", length: 6, source: 2 }, ranges, "fit");
  assert.equal(byId(fitted, "fit").rate, 3);
  assert.equal(byId(fitted, "fit").length, 2);
  const replaced = fourPointEdit(project, { ...newClip(video, 0, asset), id: "cut", length: 1 }, ranges, "ripple");
  assert.equal(byId(replaced, second.id).start, 3);

  const { estimatedExportBytes, parseExportProfile, resolveExportSize } = await vite.ssrLoadModule("/src/export-variants.ts");
  const profile = { id: "preset", name: "Review", format: "prores", size: "custom", fps: "24",
    quality: "high", width: "1920", height: "1080", bitrate: "" };
  assert.equal(parseExportProfile(profile).format, "prores");
  assert.throws(() => parseExportProfile({ ...profile, width: "1919" }), /unsupported/);
  const { checkSocialExport } = await vite.ssrLoadModule("/src/social-export.ts");
  const deliveryPortrait = resolveExportSize("vertical", project, "", "");
  const social = { ...deliveryPortrait, seconds: 30, fps: 30, format: "h264", loudness: -14 };
  for (const platform of ["shorts", "reels", "tiktok"]) assert.deepEqual(checkSocialExport(platform, social), []);
  const warnings = checkSocialExport("reels", {
    ...social, width: 3840, height: 2160, seconds: 901, fps: 15,
    estimatedBytes: estimatedExportBytes(901, "h264", "balanced", 10000), loudness: -23,
  });
  assert.equal(warnings.length, 6);
  assert.ok(warnings.some((warning) => warning.includes("1 GB")));
  assert.ok(warnings.some((warning) => warning.includes("LUFS")));
  assert.deepEqual(checkSocialExport("shorts", { ...social, width: 1080, height: 1080, seconds: 180 }), []);
  assert.equal(checkSocialExport("tiktok", { ...social, seconds: 181 }).length, 1);
  assert.equal(checkSocialExport("tiktok", { ...social, seconds: 601 }).length, 1);
  assert.deepEqual(resolveExportSize("half", { width: 1922, height: 1080 }, "", ""), { width: 962, height: 540 });
  const { captureClipPreset, applyClipPreset, parseClipPreset } = await vite.ssrLoadModule("/src/clip-presets.ts");
  const style = captureClipPreset({ ...first, look: "blue", effects: ["glow"],
    motions: [{ id: "a001", asset: "external", speed: 2 }] }, "video", "Night", "Grade", ["cool"], ["contrast", "strength"]);
  assert.equal(style.style.motions[0].asset, undefined);
  const loaded = parseClipPreset(JSON.parse(JSON.stringify(style)));
  const styled = applyClipPreset({ ...second, length: 2 }, loaded, { contrast: 32, strength: 48 });
  assert.equal(styled.assetId, second.assetId);
  assert.equal(styled.source, second.source);
  assert.equal(styled.keys[1].at, 2);
  assert.equal(styled.contrast, 32);
  assert.equal(styled.motions[0].strength, 48);
  assert.throws(() => parseClipPreset({ ...loaded, style: { ...loaded.style, effects: ["url(file://a)"] } }), /unsupported/);
  const { splitDetectedShots } = await vite.ssrLoadModule("/src/visual-analysis.tsx");
  const cutProject = { ...project, clips: [{ ...first, rate: 2 }] };
  const shots = splitDetectedShots(cutProject, cutProject.clips[0], asset, [2, 4], true);
  assert.equal(shots.count, 2);
  assert.deepEqual(shots.project.assets.filter((item) => item.initialRange).map((item) => item.initialRange),
    [{ start: 2, end: 4 }, { start: 4, end: 6 }, { start: 6, end: 10 }]);
  assert.equal(newClip(video, 0, shots.project.assets.at(-1)).length, 4);
  const { fillTemplateSlot, makeProjectTemplate } = await vite.ssrLoadModule("/src/project-templates.ts");
  const { socialSafeZones } = await vite.ssrLoadModule("/src/safe-zones.ts");
  for (const platform of ["shorts", "reels", "tiktok"]) {
    const branded = makeProjectTemplate("ad", 30, "", platform);
    assert.deepEqual([branded.width, branded.height], [1080, 1920]);
    for (const item of branded.clips.filter(({ text }) => text)) {
      const zone = socialSafeZones[platform];
      assert.ok(item.y + item.fontSize / 2 < 50 - zone.bottom);
      assert.ok(item.y - item.fontSize / 2 > zone.top - 50);
      assert.ok(item.x < 50 - zone.right);
    }
  }
  const { poseAt } = await vite.ssrLoadModule("/src/model.ts");
  const eased = { ...first, x: 0, keys: [{ at: 4, x: 100, y: 20, curves: { x: [0, 0] } }] };
  assert.equal(poseAt(eased, 2).x, 12.5);
  assert.equal(poseAt(eased, 2).y, 10);
  const section = sliceClip(eased, .5, 2.5);
  for (const point of [0, .25, 1, 1.8, 2.5]) {
    assert.ok(Math.abs(poseAt(section, point).x - poseAt(eased, point + .5).x) < 1e-7);
  }

  const ad = makeProjectTemplate("ad", 30, "Launch video");
  const slots = ad.clips.filter((item) => item.templateSlot);
  assert.equal(slots.length, 4);
  assert.equal(endOf(slots.at(-1)), 15);
  const animation = [{ at: 0, x: 8 }];
  const filled = fillTemplateSlot({ ...slots[1], keys: animation }, asset, { start: 2, end: 5 });
  assert.equal(filled.length, 6);
  assert.equal(filled.source, 2);
  assert.equal(filled.rate, 0.5);
  assert.deepEqual(filled.keys, animation);
  const qa = checkCaptions({ ...project, clips: [
    { ...newClip(titles, 0), caption: true, text: "A long line that is difficult to read in one second", length: 1 },
    { ...newClip(titles, 0.5), caption: true, text: "Overlap", length: 1 },
    { ...newClip(titles, 2), caption: true, text: "", length: 1 },
  ] }, [{ text: "Missing dialogue", start: 3, end: 4 }]);
  assert.deepEqual(qa.map((issue) => issue.kind), ["Fast reading", "Long line", "Overlap", "Missing caption", "Missing caption"]);
  const cue = { ...newClip(titles, 0), caption: true, text: "Four short words here", length: 0.5 };
  const captionFormat = formatCaptions({ ...project, clips: [first, cue, { ...newClip(titles, 1.5), caption: true, text: "Next cue", length: 1 }] }, 12, 10, new Set([cue.id]));
  assert.equal(captionFormat.count, 1);
  assert.equal(captionFormat.tooFast, 1);
  assert.equal(captionFormat.project.clips[1].text, "Four short\nwords here");
  assert.equal(captionFormat.project.clips[1].length, 1.5);

  const paired = dissolveCuts(project, new Set([first.id, second.id]));
  assert.equal(paired.count, 1);
  assert.equal(paired.project.clips[1].transition.duration, 0.6);
  assert.equal(paired.project.clips[1].start, second.start);
  assert.equal(dissolveCuts(project, new Set([first.id])).count, 0);
  assert.equal(dissolveCuts(locked, new Set([first.id, second.id])).count, 0);

  const { addMediaBin, defaultLibraryFilter, libraryMatches, removeMediaBin, renameMediaBin } =
    await vite.ssrLoadModule("/src/media-library.ts");
  const parent = addMediaBin(project, " Camera  ");
  const child = addMediaBin(parent.project, "Selects", parent.id);
  const favorite = { ...asset, organization: { binId: child.id, rating: 5, favorite: true, addedAt: 1760000000000 } };
  const organized = { ...child.project, assets: [favorite, { ...asset, id: "other", height: 480 }] };
  assert.deepEqual(libraryMatches(organized.assets, organized.bins,
    { ...defaultLibraryFilter, bin: parent.id, favorites: true, rating: 4, resolution: 1080 }), [favorite]);
  assert.deepEqual(libraryMatches(organized.assets, organized.bins,
    { ...defaultLibraryFilter, bin: "unfiled", resolution: 1080 }), []);
  assert.equal(addMediaBin({ ...parent.project, bins: [{ ...parent.project.bins[0], parentId: null }] }, "camera").id, undefined);
  assert.equal(renameMediaBin(organized, child.id, "Best shots").bins[1].name, "Best shots");
  const cleaned = removeMediaBin(organized, parent.id);
  assert.equal(cleaned.bins.length, 0);
  assert.equal(cleaned.assets[0].organization.binId, undefined);
  assert.equal(cleaned.assets[0].organization.rating, 5);

  const { compareProjectVersions } = await vite.ssrLoadModule("/src/project-versions.tsx");
  const revised = { ...project, clips: [{ ...first, start: 0.3, length: 3.7, volume: 90 }, bed] };
  assert.deepEqual(compareProjectVersions(revised, project, { path: [] }).map(({ kind }) => kind),
    ["Removed", "Moved", "Trimmed", "Edited"]);
  const sequence = { id: "new", name: "New sequence", tracks: [video], clips: [first] };
  assert.deepEqual(compareProjectVersions({ ...project, sequences: [sequence] }, project, { path: [], sequence: sequence.id })
    .map(({ kind }) => kind), ["Added"]);
  const soloed = renderClips({ ...project, tracks: [titles, video, { ...audio, solo: true }] });
  assert.equal(soloed.find(({ clip }) => clip.id === first.id).track.hidden, false);
  assert.equal(soloed.find(({ clip }) => clip.id === first.id).track.muted, true);
  assert.equal(soloed.find(({ clip }) => clip.id === bed.id).track.muted, false);

  const split = splitAt(project, 2, new Set([first.id]));
  assert.equal(split.right.length, 1);
  assert.equal(split.project.clips[1].source, 4);
  assert.equal(split.project.clips[1].keys[0].x, 50);
  assert.equal(split.project.clips.find(({ id }) => id === second.id).transition.from, split.right[0]);
  assert.equal(splitAt(project, 0).project, project);

  const incoming = { ...newClip(video, 2, asset), length: 1 };
  const inserted = placeSourceOnTrack(project, incoming, false);
  assert.equal(inserted.clips.find(({ id }) => id === second.id).start, 5);
  assert.equal(inserted.clips.find(({ id }) => id === bed.id), bed);
  assert.equal(inserted.clips[1].source, 4);
  const overwrite = placeSourceOnTrack(project, incoming, true);
  assert.equal(overwrite.clips.find(({ id }) => id === second.id).start, 4);
  assert.equal(overwrite.clips[1].source, 5);
  assert.equal(overwrite.clips[1].start, 3);
  assert.equal(overwrite.clips.find(({ id }) => id === second.id).transition.from, overwrite.clips[1].id);

  const lifted = editMarkedRange(project, { start: 1, end: 2 }, false);
  const extracted = editMarkedRange(project, { start: 1, end: 2 }, true);
  assert.equal(lifted.clips.find(({ id }) => id === second.id).start, 4);
  assert.equal(extracted.clips.find(({ id }) => id === second.id).start, 3);
  assert.throws(() => editMarkedRange({ ...project, tracks: [{ ...audio, locked: true }, video] },
    { start: 1, end: 2 }, true), /Unlock tracks/);

  const laidOut = { ...project, clips: [{ ...first, start: 3 }, { ...second, start: 9, transition: undefined },
    { ...bed, start: 4, length: 1 }] };
  const tidy = tidyTimeline(laidOut);
  assert.deepEqual(tidy.clips.map(({ start }) => start), [0, 4, 1]);
  assert.deepEqual(tidy.tracks.map(({ id }) => id), [video.id, audio.id]);
  const tidyLocked = tidyTimeline({ ...laidOut, tracks: [titles, { ...video, locked: true }, audio] });
  assert.deepEqual(tidyLocked.clips.map(({ start }) => start), [3, 9, 4]);

  const { clipboardMedia, resolveClipboardMedia, insertClips, canLinkSequence, synchronizeSequenceInstances } =
    await vite.ssrLoadModule("/src/sequences.ts");
  const liveSource = { id: "liveSource", name: "Source timeline", tracks: [video], clips: [first] };
  const live = { ...newClip(video, 0), sequenceId: liveSource.id,
    length: 2, source: 0, compound: { tracks: liveSource.tracks, clips: liveSource.clips, duration: 2 } };
  const trimmedLive = { ...live, id: "trimmed-live", source: 1, length: 1 };
  const withLink = { ...project, clips: [live, trimmedLive], sequences: [liveSource] };
  const synchronized = synchronizeSequenceInstances(withLink);
  assert.deepEqual(synchronized.clips.map(({ length }) => length), [first.length, 1]);
  assert.equal(synchronized.clips[0].compound.clips, liveSource.clips);
  assert.equal(synchronizeSequenceInstances(synchronized), synchronized);
  assert.equal(canLinkSequence(withLink, liveSource.id, liveSource.id), false);
  const cycle = { ...withLink, sequences: [{ ...liveSource, clips: [live] }] };
  assert.equal(canLinkSequence(cycle, liveSource.id), false);
  const { vectorOverlay, vectorPresets } = await vite.ssrLoadModule("/src/vector-shapes.ts");
  for (const name of Object.keys(vectorPresets)) assert.ok(validTitleAnimation(vectorOverlay(name).textVisual.animation));
  const { addBrandTitle } = await vite.ssrLoadModule("/src/brand-titles.ts");
  const logo = { ...asset, id: "logo", kind: "image", name: "Logo", path: "logo.png" };
  const branded = addBrandTitle({ ...project, assets: [logo], brandKit: {
    name: "Studio", logo: "logo", font: "serif", primary: "#262626", accent: "#ffe29b",
  } }, 5, "outro");
  assert.equal(branded.title.text, "Thanks for watching\nStudio");
  assert.equal(branded.title.textVisual.font, "serif");
  assert.ok(branded.project.clips.some((clip) => clip.label === "Brand logo" && clip.assetId === logo.id));
  const { thumbnailProjects } = await vite.ssrLoadModule("/src/thumbnail-maker.tsx");
  const thumbnails = thumbnailProjects(project, logo, { title: "Topic", sticker: "Arrow", layouts: ["headline", "left", "feature"] });
  assert.equal(thumbnails.length, 3);
  assert.ok(thumbnails.every((snapshot) => snapshot.width === 1280 && snapshot.fps === 30 &&
    snapshot.clips.some((clip) => clip.label === "Arrow")));
  const { presetCurveValue, validPresetCurve } = await vite.ssrLoadModule("/src/preset-curve.ts");
  const strengthKeys = [{ at: 0, value: 0, ease: "smooth" }, { at: .5, value: 1, ease: "hold" },
    { at: 1, value: .3, ease: "linear" }];
  assert.equal(presetCurveValue(strengthKeys, .5, 4), .15625);
  assert.equal(presetCurveValue(strengthKeys, 3, 4), 1);
  assert.equal(presetCurveValue(strengthKeys, 4, 4), .3);
  assert.equal(presetCurveValue(undefined, 1, 4), 1);
  assert.equal(validPresetCurve([...strengthKeys, strengthKeys[2]]), false);
  const { formatCube, looks3d, updateLut } = await vite.ssrLoadModule("/src/color-luts.tsx");
  const { readCube } = await vite.ssrLoadModule("/src/frame-effects.ts");
  const colorSource = { ...first, effects: ["glow"] };
  const gradedSource = { ...colorSource, ...updateLut(colorSource, "output-lut", { lut: looks3d[0].cube, amount: .7 }) };
  assert.deepEqual(updateLut(gradedSource, "input-lut", { lut: looks3d[1].cube }).effects, ["input-lut", "glow", "output-lut"]);
  assert.deepEqual(readCube(formatCube(looks3d[0].cube)), looks3d[0].cube);
  const { applyMotionRecipe } = await vite.ssrLoadModule("/src/motion-recipes.tsx");
  const movement = applyMotionRecipe(first, { recipe: "Slide", mode: "Ping-pong", easing: "Spring", strength: 100, speed: 2 });
  assert.ok(movement.keys.length > 24 && movement.keys.some((key) => (key.x ?? 0) > 20));
  assert.ok(movement.keys.every((key) => key.at <= first.length));
  const alternate = { ...asset, id: "alternate", path: "a different camera.webm", organization: { binId: "original bin", rating: 4 } };
  const dragCopy = { ...first, assetId: alternate.id, transition: { matteAsset: asset.id } };
  assert.deepEqual(clipboardMedia([dragCopy], [asset, alternate]), [asset, alternate]);
  const destination = { ...emptyProject(), assets: [{ ...alternate, path: "a name collision.webm" }] };
  const bundle = { clips: [dragCopy], tracks: [video], assets: [asset, alternate] };
  const resolved = resolveClipboardMedia(destination, bundle, () => "new-asset");
  assert.equal(resolved.clips[0].assetId, "new-asset");
  assert.equal(resolved.assets.find(({ id }) => id === "new-asset").organization.binId, undefined);
  const otherTimeline = insertClips(destination, { ...bundle, clips: resolved.clips }, 1, () => "new-clip");
  assert.equal(otherTimeline.added[0].start, 1);
  assert.equal(otherTimeline.added[0].assetId, "new-asset");

  const selection = selectedExport(project, new Set([second.id]));
  assert.equal(selection.clips.length, 1);
  assert.equal(selection.clips[0].start, 0);
  assert.equal(selection.clips[0].transition, undefined);
  assert.equal(endOf(selection.clips[0]), 4);
  assert.equal(sourceReplace(first, { ...asset, id: "replacement" }).source, 2);
  assert.throws(() => sourceReplace(first, { ...asset, duration: 3 }), /shorter/);
  const attributes = pasteClipAttributes(incoming, { ...first, look: "blue" }, new Set(["motion"]));
  assert.equal(attributes.assetId, incoming.assetId);
  assert.equal(attributes.keys.at(-1).at, 1);
  assert.equal(attributes.look, incoming.look);

  const text = "नमस्ते & hello";
  const cues = parseSubtitles("WEBVTT\n\n00:00.500 --> 00:01.200 align:start\nनमस्ते &amp; hello\n");
  assert.deepEqual(cues, [{ start: 0.5, end: 1.2, text }]);
  const caption = { ...newClip(titles, 0.5), length: 0.7, text, caption: true };
  assert.deepEqual(captionClips({ ...project, clips: [...project.clips, caption] }), [caption]);
  assert.deepEqual(parseSubtitles(writeSubtitles([caption], "srt")), cues);
  assert.throws(() => parseSubtitles("1\n00:00:02,000 --> 00:00:01,000\nInvalid"), /invalid timing/);
  const { recordEdit, redoEdit, restoreHistory, saveHistory, undoEdit } = await vite.ssrLoadModule("/src/project-history.ts");
  let history = { past: [], current: project, future: [] };
  for (let i = 0; i < 160; i++) history = recordEdit(history, (p) => ({ ...p, name: `Take ${i + 1}` }));
  assert.equal(history.past.length, 160);
  history = undoEdit(undoEdit(history));
  const packed = JSON.parse(JSON.stringify(saveHistory(history)));
  assert.equal(packed.assets.length, 1);
  assert.equal(packed.clips.length, project.clips.length);
  const reopened = restoreHistory(JSON.parse(JSON.stringify(history.current)), packed);
  assert.equal(undoEdit(reopened).current.name, "Take 157");
  assert.equal(redoEdit(reopened).current.name, "Take 159");
  assert.equal(recordEdit(reopened, (p) => ({ ...p, name: "Alternate edit" })).future.length, 0);
  const corrupt = { ...packed, past: [{ ...packed.past[0], assets: [999] }] };
  assert.equal(restoreHistory(project, corrupt).past.length, 0);

  const { speechSentences, pauseCuts, sentenceBlocks, trimSpeech, reorderSpeech, changeSentenceOrder } =
    await vite.ssrLoadModule("/src/speech-edit.ts");
  const sentences = speechSentences([
    { start: 0, end: 1.4, text: "um first first", words: [
      { start: 0.1, end: 0.25, text: "Um," }, { start: 0.4, end: 0.65, text: "first" }, { start: 0.72, end: 1.1, text: "first" },
    ] },
    { start: 2, end: 3.5, text: "Second" },
  ], 1);
  assert.deepEqual(sentences[0].words.map(({ suggestion }) => suggestion), ["Filler", undefined, "Repeat"]);
  assert.deepEqual(pauseCuts([{ start: 1, end: 3 }], 2, 0.2), [{ start: 0.6, end: 1.4 }]);
  const blocks = sentenceBlocks(sentences, first.length, project.fps);
  assert.equal(blocks.length, 2);
  const ordered = changeSentenceOrder(["0", "1"], "1", "0");
  const remixed = reorderSpeech(project, first, blocks, ordered);
  assert.equal(remixed.clips[0].source, first.source + blocks[1].start);
  assert.equal(endOf(remixed.clips[1]), endOf(first));
  assert.equal(remixed.clips[2].transition.from, remixed.clips[1].id);

  const voiced = { ...newClip(titles, 0), caption: true, length: 4, text: "Keep um words", wordTiming: [
    { start: 0.1, end: 0.8, text: "Keep" }, { start: 1.25, end: 1.6, text: "um" },
    { start: 2.3, end: 3.1, text: "words" },
  ] };
  const timeline = { ...project, clips: [...project.clips, voiced], rangeIn: 3, rangeOut: 7 };
  const tightened = trimSpeech(timeline, first, [{ start: 1, end: 2 }, { start: 6, end: 8 }]);
  assert.equal(tightened.clips.find(({ id }) => id === second.id).start, 3);
  assert.equal(tightened.clips.find(({ id }) => id === second.id).transition.from, tightened.clips[1].id);
  assert.deepEqual(captionClips(tightened).map(({ text }) => text), ["Keep", "words"]);
  assert.equal(tightened.rangeIn, 2);
  assert.equal(tightened.rangeOut, 6);
  assert.throws(() => trimSpeech({ ...timeline, tracks: [video, { ...audio, locked: true }, titles] },
    first, [{ start: 1, end: 2 }]), /Unlock tracks/);
  assert.throws(() => trimSpeech(timeline, first, [{ start: 0, end: 4 }]), /Leave at least one frame/);
  assert.equal(timeline.clips[0], first);
  const { reframeClip, reframeSourcePoint } = await vite.ssrLoadModule("/src/reframe.ts");
  const centered = { ...first, keys: [], fit: "contain" };
  assert.deepEqual(reframeSourcePoint(centered, asset, 1920, 1080, 20, 10), { x: 20, y: 10 });
  assert.throws(() => reframeSourcePoint(centered, asset, 1080, 1920, 0, 45), /inside the footage/);
  const portrait = reframeClip(centered, asset, [{ at: 0, x: 0, y: 0 }, { at: 1, x: 49, y: 10 }], 1080, 1920);
  assert.equal(portrait.fit, "contain");
  assert.ok(Math.abs(portrait.scale - 316.04938271604937) < 0.00001);
  assert.equal(portrait.keys[1].y, 0);
  assert.ok(portrait.keys[1].x < 0);
  assert.ok(Math.abs(portrait.keys[1].x) <= (1920 / 1080 * 16 / 9 - 1) * 50);
  console.log("Blueprint project, history, source edits, subtitles, speech, and reframe checks passed.");
} finally {
  await vite.close();
}
