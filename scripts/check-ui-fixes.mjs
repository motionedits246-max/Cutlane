import assert from "node:assert/strict";
import { createServer } from "vite";

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

globalThis.localStorage = memoryStorage();

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});

try {
  const {
    defaultLayout,
    moveWorkspacePanel,
    resizeAdjacentPanels,
    swapWorkspacePanels,
    toggleWorkspacePanelHidden,
    toggleWorkspacePanelMaximized,
  } = await vite.ssrLoadModule("/src/workspace-layout.tsx");

  const swapped = swapWorkspacePanels(defaultLayout, "library", "inspector");
  assert.deepEqual(swapped.order, ["inspector", "viewer", "library"]);

  const moved = moveWorkspacePanel(defaultLayout, "library", 1);
  assert.deepEqual(moved.order, ["viewer", "library", "inspector"]);

  const resized = resizeAdjacentPanels(
    defaultLayout,
    "library",
    "viewer",
    defaultLayout.sizes,
    80,
    1000,
  );
  assert.ok(resized.sizes.library > defaultLayout.sizes.library);
  assert.ok(resized.sizes.viewer < defaultLayout.sizes.viewer);
  assert.equal(
    Number((resized.sizes.library + resized.sizes.viewer).toFixed(2)),
    defaultLayout.sizes.library + defaultLayout.sizes.viewer,
  );

  const hiddenOne = toggleWorkspacePanelHidden(defaultLayout, "inspector");
  assert.deepEqual(hiddenOne.hidden, ["inspector"]);
  const hiddenTwo = toggleWorkspacePanelHidden(hiddenOne, "library");
  assert.deepEqual(hiddenTwo.hidden, ["inspector", "library"]);
  const blockedThree = toggleWorkspacePanelHidden(hiddenTwo, "viewer");
  assert.deepEqual(blockedThree.hidden, ["inspector", "library"]);

  const maxTimeline = toggleWorkspacePanelMaximized(defaultLayout, "timeline");
  assert.equal(maxTimeline.maximized, "timeline");
  assert.equal(toggleWorkspacePanelMaximized(maxTimeline, "timeline").maximized, null);

  const {
    buildBrowserFolderTree,
    countAssetsInFolder,
    folderBreadcrumbs,
    mediaDurationBadge,
    mergeImportedBins,
    visibleFolders,
  } = await vite.ssrLoadModule("/src/media-library.ts");

  assert.equal(mediaDurationBadge(16, 30), "00:16");
  assert.equal(mediaDurationBadge(3599 + 29 / 30, 30), "59:59");
  assert.equal(mediaDurationBadge(3600, 30), "1:00:00");
  assert.equal(mediaDurationBadge(2 * 3600 + 16 * 60 + 21 + 1 / 30, 30), "2:16:21");
  assert.equal(mediaDurationBadge(123 * 3600 + 5, 30), "123:00:05");
  console.log("Media thumbnail durations retain hours and keep short clips compact.");

  let seq = 0;
  const fakeFiles = [
    { name: "clip1.mp4", webkitRelativePath: "Shoot/Video/clip1.mp4" },
    { name: "clip2.mp4", webkitRelativePath: "Shoot/Video/Sub/clip2.mp4" },
    { name: "song.wav", webkitRelativePath: "Shoot/Audio/song.wav" },
    { name: "loose.jpg", webkitRelativePath: "" },
  ];
  const tree = buildBrowserFolderTree(fakeFiles, () => `bin-${++seq}`);
  assert.equal(tree.bins.length, 4);
  assert.equal(tree.bins[0].name, "Shoot");
  assert.equal(tree.bins[1].parentId, "bin-1");
  assert.equal(tree.bins[2].parentId, "bin-2");
  assert.equal(tree.bins[3].parentId, "bin-1");
  assert.equal(tree.binForIndex[0], "bin-2");
  assert.equal(tree.binForIndex[1], "bin-3");
  assert.equal(tree.binForIndex[2], "bin-4");
  assert.equal(tree.binForIndex[3], undefined);

  const rootFolders = visibleFolders(tree.bins, "", "");
  assert.deepEqual(
    rootFolders.map((b) => b.name),
    ["Shoot"],
  );
  const childFolders = visibleFolders(tree.bins, "bin-1", "");
  assert.deepEqual(
    childFolders.map((b) => b.name),
    ["Audio", "Video"],
  );
  const crumbs = folderBreadcrumbs(tree.bins, "bin-3");
  assert.deepEqual(
    crumbs.map((b) => b.name),
    ["Shoot", "Video", "Sub"],
  );
  const merged = mergeImportedBins(tree.bins, [tree.bins[0], { id: "extra", name: "Extra" }]);
  assert.equal(merged.length, 5);

  const mockAssets = [
    { id: "a1", organization: { binId: "bin-2" } },
    { id: "a2", organization: { binId: "bin-3" } },
    { id: "a3", organization: { binId: "bin-4" } },
  ];
  assert.equal(countAssetsInFolder(mockAssets, tree.bins, "bin-1"), 3);
  assert.equal(countAssetsInFolder(mockAssets, tree.bins, "bin-2"), 2);
  assert.equal(countAssetsInFolder(mockAssets, tree.bins, "bin-4"), 1);

  const { emptyProject } = await vite.ssrLoadModule("/src/model.ts");
  const {
    deleteBrowserDraft,
    listBrowserDrafts,
    openBrowserDraft,
    renameBrowserDraft,
    saveBrowserDraft,
  } = await vite.ssrLoadModule("/src/drafts.ts");

  const p1 = {
    ...emptyProject(),
    name: "First Cut",
    assets: [{ id: "m1", name: "song.wav", path: "/tmp/song.wav", kind: "audio", duration: 12, width: 0, height: 0, audio: true }],
  };
  const p2 = {
    ...emptyProject(),
    name: "Second Cut",
    assets: [{ id: "m2", name: "clip.mp4", path: "/tmp/clip.mp4", kind: "video", duration: 5, width: 1920, height: 1080, audio: true }],
  };
  saveBrowserDraft("draft-1", p1);
  saveBrowserDraft("draft-2", p2);
  const savedList = listBrowserDrafts();
  assert.equal(savedList.length, 2);
  assert.ok(savedList.some((d) => d.id === "draft-1" && d.name === "First Cut"));
  assert.ok(savedList.some((d) => d.id === "draft-2" && d.name === "Second Cut"));

  renameBrowserDraft("draft-1", "Renamed First Cut");
  const opened = openBrowserDraft("draft-1");
  assert.equal(opened?.current.name, "Renamed First Cut");

  deleteBrowserDraft("draft-2");
  const afterDelete = listBrowserDrafts();
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, "draft-1");

  // Finding 3: Quota overflow on write must preserve existing drafts and throw cleanly
  const priorRaw = globalThis.localStorage.getItem("cutlane.drafts.v1");
  const baseSetItem = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = () => {
    throw new DOMException("QuotaExceededError");
  };
  try {
    assert.throws(
      () => saveBrowserDraft("oversized-draft", p2),
      /storage|quota/i,
    );
  } finally {
    globalThis.localStorage.setItem = baseSetItem;
  }
  assert.equal(
    globalThis.localStorage.getItem("cutlane.drafts.v1"),
    priorRaw,
    "Existing browser drafts must stay intact when a write runs out of storage",
  );
  assert.equal(listBrowserDrafts().length, 1);
  assert.equal(listBrowserDrafts()[0].id, "draft-1");

  // Offline bundled preset resolution checks
  const { bundledRecipe, validRecipe } = await vite.ssrLoadModule("/src/preset-downloads.ts");
  const { looks, effects } = await vite.ssrLoadModule("/src/model.ts");
  const { default: presetCuts } = await vite.ssrLoadModule("/src/preset-cuts.json");
  const { default: presetEffects } = await vite.ssrLoadModule("/src/preset-effects.json");
  const { default: clipMotionStyles } = await vite.ssrLoadModule("/src/clip-motion-styles.json");
  const { default: baseRecipes } = await vite.ssrLoadModule("/preset-packs/v2/recipes.json");

  const offlineSamples = [
    ["filter", looks.find((l) => l.id !== "none")?.id],
    ["effect", effects.find((e) => e.id !== "none")?.id],
    ["effect", Object.keys(presetEffects).find((id) => /^fx\d+/i.test(id))],
    ["transition", Object.keys(presetCuts)[0]],
    ["animation", Object.keys(clipMotionStyles)[0]],
    ["text", Object.keys(baseRecipes.text ?? {})[0]],
  ].filter(([, id]) => Boolean(id));
  assert.ok(offlineSamples.length >= 5, "Expected bundled preset ids across kinds");
  for (const [kind, id] of offlineSamples) {
    const recipe = bundledRecipe(kind, id);
    assert.ok(recipe && validRecipe(kind, recipe), `Expected valid offline bundledRecipe for ${kind}/${id}`);
  }

  // PR #4 review #1: Keyframe/envelope collision resolution preserves occupied keys during drags
  const { resolveUnoccupiedKeyTime } = await vite.ssrLoadModule("/src/transform-curves.ts");
  const { roundTime } = await vite.ssrLoadModule("/src/model.ts");
  const occupied = [5, 8];
  const onCollision = resolveUnoccupiedKeyTime(occupied, 5, 30, 10, (t) => roundTime(t, 30));
  assert.ok(onCollision !== undefined && Math.abs(onCollision - 5) > 0.01 && !occupied.includes(onCollision),
    `Colliding drag timestamp must snap away from occupied keyframe 5s: ${onCollision}`);
  const pastCollision = resolveUnoccupiedKeyTime(occupied, 6, 30, 10, (t) => roundTime(t, 30));
  assert.equal(pastCollision, 6, "Unoccupied release timestamp 6s stays exact");

  // PR #4 review follow-up: Saved shot initialRange vs active session marks (edited or cleared)
  const { effectiveSourceRange, initialSourceSession } = await vite.ssrLoadModule("/src/source-viewer.tsx");
  const shotAsset = { duration: 66, initialRange: { start: 10, end: 20 } };
  assert.deepEqual(
    initialSourceSession(shotAsset, { time: 10 }, undefined),
    { current: 10, markIn: 10, markOut: 20 },
    "First open uses saved shot initialRange",
  );
  assert.deepEqual(
    initialSourceSession(shotAsset, undefined, { current: 14, markIn: 12, markOut: 14 }),
    { current: 14, markIn: 12, markOut: 14 },
    "Returning to shot restores edited marks over initialRange",
  );
  assert.deepEqual(
    initialSourceSession(shotAsset, undefined, { current: 14, markIn: undefined, markOut: undefined }),
    { current: 14, markIn: undefined, markOut: undefined },
    "Returning to shot preserves explicitly cleared marks",
  );
  assert.deepEqual(
    effectiveSourceRange(shotAsset, undefined),
    { start: 0, end: 66 },
    "Cleared Source range resolves to full source span consistently for Add, Edit, and drag",
  );
  assert.deepEqual(
    effectiveSourceRange(shotAsset, { start: 12, end: 14 }),
    { start: 12, end: 14 },
    "Explicit Source range passes through unchanged",
  );

  // Bug 6: Distinct Color / Audio / Edit workspace mode defaults and panel add/remove metadata
  const {
    defaultModeLayouts,
    modePanelTitles,
    persistWorkspaceModeLayouts,
    readWorkspaceModeLayouts,
  } = await vite.ssrLoadModule("/src/workspace-layout.tsx");
  assert.equal(defaultModeLayouts.Color.timelineCollapsed, true, "Color mode collapses timeline by default");
  assert.equal(defaultModeLayouts.Edit.timelineCollapsed, false, "Edit mode keeps timeline visible");
  assert.ok(defaultModeLayouts.Audio.timeline > defaultModeLayouts.Edit.timeline, "Audio mode gives extra room to audio timeline");
  assert.notEqual(modePanelTitles.Color.library, modePanelTitles.Edit.library);
  assert.notEqual(modePanelTitles.Audio.library, modePanelTitles.Edit.library);
  const customModeLayouts = {
    ...defaultModeLayouts,
    Color: { ...defaultModeLayouts.Color, hidden: ["inspector"] },
  };
  persistWorkspaceModeLayouts(customModeLayouts);
  const reloadedModeLayouts = readWorkspaceModeLayouts();
  assert.deepEqual(reloadedModeLayouts.Color.hidden, ["inspector"]);

  // Bug 4, 7, 11: Bidirectional Volume % <-> Gain dB conversion and L/R dB balance math
  const { channelDbReadout, dbToGainPercent, gainPercentToDb, previewStrip } = await vite.ssrLoadModule("/src/audio-mix.ts");
  assert.equal(gainPercentToDb(100), 0);
  assert.equal(gainPercentToDb(0), -60);
  assert.ok(Math.abs(gainPercentToDb(200) - 6) < 0.2);
  assert.ok(Math.abs(dbToGainPercent(gainPercentToDb(75)) - 75) <= 1);
  assert.equal(dbToGainPercent(-60), 0);
  const imbalanced = channelDbReadout(0.8, 0.2);
  assert.ok(imbalanced.leftDb > imbalanced.rightDb && imbalanced.deltaDb < -10);

  // Pan keyframe isolation in previewStrip
  const mockProject = { assets: [], tracks: [], clips: [] };
  const mockTrack = { id: "a1", kind: "audio", name: "Audio 1", locked: false, muted: false, hidden: false };
  const panClip = {
    id: "c1", trackId: "a1", label: "pan", start: 0, source: 0, length: 6, rate: 1,
    x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, volume: 100, fit: "contain", look: "none",
    effects: [], fadeIn: 0, fadeOut: 0, keys: [],
    audioAutomation: { pan: [{ at: 1.0333, value: 50 }, { at: 4, value: 0 }] },
  };
  const atEdited = previewStrip(mockProject, panClip, mockTrack, undefined, undefined, 1.0333);
  const atUntouched = previewStrip(mockProject, panClip, mockTrack, undefined, undefined, 4);
  assert.ok(Math.abs(atEdited.left / atEdited.right - 0.5) < 0.02, "Edited +50 pan key yields 0.5 L/R ratio");
  assert.ok(Math.abs(atUntouched.left / atUntouched.right - 1.0) < 0.02, "Untouched 0 pan key remains 1.0 L/R ratio");

  // Detachable / Floating panel helpers + CapCut vertical dB meter scale
  const {
    floatWorkspacePanel,
    minimizeFloatingPanel,
    restoreFloatingPanel,
    updateFloatingPanelBounds,
  } = await vite.ssrLoadModule("/src/workspace-layout.tsx");
  const floated = floatWorkspacePanel(defaultLayout, "viewer", { x: 240, y: 120, width: 520, height: 380 });
  assert.ok(floated.floating?.viewer?.width === 520 && floated.floating?.viewer?.height === 380);
  const resizedFloat = updateFloatingPanelBounds(floated, "viewer", { width: 640, fullscreen: true });
  assert.equal(resizedFloat.floating?.viewer?.fullscreen, true);
  const minFloat = minimizeFloatingPanel(resizedFloat, "viewer");
  assert.equal(minFloat.floating, undefined);
  assert.ok(minFloat.hidden?.includes("viewer"));
  const restored = restoreFloatingPanel(floated, "viewer");
  assert.equal(restored.floating, undefined);

  const {
    computeAutoMeterCeiling,
    buildMeterTicks,
    dbToMeterTopPercent: dockDbTopPct,
  } = await vite.ssrLoadModule("/src/audio-studio.tsx");
  assert.equal(computeAutoMeterCeiling(-23.2), 6);
  assert.equal(computeAutoMeterCeiling(7.2), 10);
  assert.equal(computeAutoMeterCeiling(12.2), 15);
  const ticks15 = buildMeterTicks(15);
  assert.equal(ticks15[0].label, "+15");
  assert.ok(ticks15.some((t) => t.db === 0) && ticks15.some((t) => t.db === -60));
  assert.equal(dockDbTopPct(15, 15), 0);
  assert.equal(dockDbTopPct(-60, 15), 100);

  console.log("Workspace, folder navigation, offline presets, keyframe drag safety, saved shots, multi-draft, audio dB, floating panels, and mode layout checks passed.");
} finally {
  await vite.close();
}

// Validate saved XML effects in the existing Windows editor checks.
await import("./check-xml-effect-preset.mjs");
await import("./check-xml-transition-recipe.mjs");
await import("./check-xml-audio-recipe.mjs");
await import("./check-text-theme-motion.mjs");
await import("./check-text-theme-format.mjs");
await import("./check-caption-theme-recipes.mjs");
await import("./check-custom-dropdowns.mjs");
