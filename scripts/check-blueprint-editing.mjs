import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom" });
try {
  const { emptyProject, newClip, endOf } = await vite.ssrLoadModule("/src/model.ts");
  const { chaptersFromMarkers, cutTime, dissolveCuts, editMarkedRange, matchCanvas, nudgeClips, parseTimecode,
    pasteClipAttributes, placeSourceOnTrack, selectedExport, sourceReplace, splitAt, tidyTimeline } =
    await vite.ssrLoadModule("/src/editor-tools.ts");
  const { parseSubtitles, writeSubtitles, captionClips } = await vite.ssrLoadModule("/src/subtitles.ts");

  const project = emptyProject();
  const [titles, , video, audio] = project.tracks;
  const asset = { id: "source", name: "Source", path: "source.webm", kind: "video",
    duration: 30, width: 3840, height: 2160, fps: 23.976, audio: true };
  const first = { ...newClip(video, 0, asset), length: 4, source: 2,
    keys: [{ at: 0, x: 0 }, { at: 4, x: 100 }] };
  const second = { ...newClip(video, 4, asset), length: 4,
    transition: { from: first.id, kind: "dissolve", duration: 0.5, centered: true } };
  const bed = { ...newClip(audio, 0, asset), length: 8 };
  project.assets = [asset];
  project.clips = [first, second, bed];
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
  const { renderClips } = await vite.ssrLoadModule("/src/model.ts");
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

  const { clipboardMedia, resolveClipboardMedia, insertClips } = await vite.ssrLoadModule("/src/sequences.ts");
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
