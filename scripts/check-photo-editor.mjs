import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});

try {
  const {
    blendModeLabels,
    createBlankDocument,
    createHistory,
    createPaintLayer,
    createShapeLayer,
    createTextLayer,
    duplicateLayer,
    jumpHistory,
    neutralAdjustments,
    photoDimensions,
    photoPresets,
    pushHistory,
    redoHistory,
    removeLayer,
    reorderLayer,
    undoHistory,
    updateLayer,
  } = await vite.ssrLoadModule("/src/photo-engine.ts");

  // 1. Blank canvas & dimensions / rotation / aspect ratio crop
  let doc = createBlankDocument(1600, 1000, "Studio Test");
  assert.equal(doc.layers.length, 1);
  assert.deepEqual(photoDimensions(doc), { width: 1600, height: 1000 });
  assert.deepEqual(photoDimensions({ ...doc, transform: { ...doc.transform, turns: 1 } }), { width: 1000, height: 1600 });
  assert.deepEqual(photoDimensions({ ...doc, transform: { ...doc.transform, ratio: 1 } }), { width: 1000, height: 1000 });

  // 2. Multi-layer operations: paint, text, shape, reorder, duplicate, delete
  const textLayer = createTextLayer("Cutlane Pro", 0, -0.1, "#eef2f6", 72);
  const shapeLayer = createShapeLayer("ellipse", 0.1, 0.1, "#4f8cff", "#eef2f6");
  const paintLayer = createPaintLayer("Retouch");
  doc = { ...doc, layers: [...doc.layers, textLayer, shapeLayer, paintLayer], activeLayerId: paintLayer.id };
  assert.equal(doc.layers.length, 4);

  // Reorder paintLayer down by 1
  const reordered = reorderLayer(doc, paintLayer.id, -1);
  assert.equal(reordered.layers[2].id, paintLayer.id);
  assert.equal(reordered.layers[3].id, shapeLayer.id);

  // Duplicate text layer
  const duped = duplicateLayer(reordered, textLayer.id);
  assert.equal(duped.layers.length, 5);
  assert.ok(duped.layers.some((l) => l.name === "Cutlane Pro copy"));

  // Update blend mode & opacity
  const blended = updateLayer(duped, shapeLayer.id, (l) => ({ ...l, blendMode: "multiply", opacity: 65 }));
  const updatedShape = blended.layers.find((l) => l.id === shapeLayer.id);
  assert.equal(updatedShape?.blendMode, "multiply");
  assert.equal(updatedShape?.opacity, 65);
  assert.equal(blendModeLabels.multiply, "Multiply");

  // Remove layer
  const trimmed = removeLayer(blended, paintLayer.id);
  assert.equal(trimmed.layers.length, 4);

  // 3. Presets & History stack (push, undo, redo, jump)
  let hist = createHistory(doc, "Initial");
  const vividPreset = photoPresets.find((p) => p.id === "vivid");
  assert.ok(vividPreset);
  const docVivid = { ...doc, adjustments: { ...neutralAdjustments, ...vividPreset.patch } };
  hist = pushHistory(hist, docVivid, "Preset: Vivid");
  hist = pushHistory(hist, trimmed, "Delete Retouch");
  assert.equal(hist.index, 2);

  hist = undoHistory(hist);
  assert.equal(hist.index, 1);
  assert.equal(hist.entries[hist.index].doc.adjustments.vibrance, 32);

  hist = redoHistory(hist);
  assert.equal(hist.index, 2);
  assert.equal(hist.entries[hist.index].doc.layers.length, 4);

  hist = jumpHistory(hist, 0);
  assert.equal(hist.index, 0);
  assert.equal(hist.entries[hist.index].doc.adjustments.vibrance, 0);

  console.log("Photo editor engine, layers, presets, crop/transform, and history checks passed.");
} finally {
  await vite.close();
}
