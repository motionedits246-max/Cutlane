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
    mergeImportedBins,
    visibleFolders,
  } = await vite.ssrLoadModule("/src/media-library.ts");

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

  console.log("Workspace, folder navigation, offline presets, keyframe drag safety, saved shots, and multi-draft checks passed.");
} finally {
  await vite.close();
}
