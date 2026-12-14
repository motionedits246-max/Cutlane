import fs from "node:fs";
import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});

try {
  const {
    base64ToBytes,
    blendModeLabels,
    createBlankDocument,
    createDocumentFromImage,
    createHistory,
    createImageLayer,
    createImageSource,
    createPaintLayer,
    createShapeLayer,
    createTextLayer,
    duplicateLayer,
    hydratePhotoProject,
    jumpHistory,
    neutralAdjustments,
    parsePhotoProject,
    PHOTO_PROJECT_FORMAT,
    PHOTO_PROJECT_VERSION,
    photoDimensions,
    photoPresets,
    pushHistory,
    redoHistory,
    removeLayer,
    reorderLayer,
    serializePhotoProject,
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

  // 4. .clphoto project round-trip with every layer kind (background, text, shape, paint, image)
  const bgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const overlayBytes = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70]);
  const bgSource = createImageSource(bgBytes, "image/png", "asset-bg");
  const overlaySource = createImageSource(overlayBytes, "image/jpeg", "asset-overlay");
  const fakeBgImg = { naturalWidth: 1920, naturalHeight: 1080 };
  const fakeOverlayImg = { naturalWidth: 640, naturalHeight: 480 };

  let projectDoc = createDocumentFromImage(fakeBgImg, "hero.png", bgSource);
  const rtText = {
    ...createTextLayer("Launch Day", 0.05, -0.2, "#f5b041", 84),
    blendMode: "screen",
    opacity: 88,
    rotation: -12,
    scale: 1.25,
  };
  const rtShape = {
    ...createShapeLayer("rounded", -0.15, 0.2, "#2ec4b6", "#eef2f6"),
    blendMode: "multiply",
    opacity: 72,
    rotation: 15,
  };
  const rtPaint = {
    ...createPaintLayer("Brushwork"),
    blendMode: "overlay",
    opacity: 80,
    strokes: [
      {
        id: "st-1",
        mode: "brush",
        color: "#4f8cff",
        size: 0.03,
        hardness: 70,
        opacity: 90,
        points: [
          { x: 0.1, y: 0.2 },
          { x: 0.4, y: 0.5 },
        ],
      },
      {
        id: "st-2",
        mode: "eraser",
        color: "#000000",
        size: 0.02,
        hardness: 50,
        opacity: 100,
        points: [{ x: 0.25, y: 0.35 }],
      },
    ],
  };
  const rtImage = {
    ...createImageLayer(fakeOverlayImg, "badge.jpg", overlaySource),
    blendMode: "soft-light",
    opacity: 95,
    x: 0.2,
    y: -0.1,
    scale: 0.5,
    rotation: 8,
  };
  projectDoc = {
    ...projectDoc,
    adjustments: {
      ...neutralAdjustments,
      exposure: 14,
      contrast: 22,
      warmth: -12,
      vibrance: 28,
      grain: 15,
      grayscale: false,
      invert: true,
    },
    transform: {
      turns: 1,
      straighten: 6,
      flipX: true,
      flipY: false,
      ratio: 16 / 9,
    },
    layers: [...projectDoc.layers, rtText, rtShape, rtPaint, rtImage],
    activeLayerId: rtImage.id,
  };
  // Duplicate image layer to verify shared image bytes are embedded only once
  projectDoc = duplicateLayer(projectDoc, rtImage.id);

  const serialized = serializePhotoProject(projectDoc);
  const rawObj = JSON.parse(serialized);
  assert.equal(rawObj.format, PHOTO_PROJECT_FORMAT);
  assert.equal(rawObj.formatVersion, PHOTO_PROJECT_VERSION);
  assert.equal("history" in rawObj, false);
  assert.equal(Object.keys(rawObj.assets).length, 2, "Duplicate image layers should embed original bytes once");

  const parsed = parsePhotoProject(serialized);
  let decodeCalls = 0;
  const hydrated = await hydratePhotoProject(parsed, async (asset) => {
    decodeCalls += 1;
    return {
      naturalWidth: asset.id === "asset-bg" ? 1920 : 640,
      naturalHeight: asset.id === "asset-bg" ? 1080 : 480,
      assetId: asset.id,
    };
  });

  assert.equal(decodeCalls, 2, "Each embedded image asset should be decoded once");
  assert.equal(hydrated.name, "hero.png");
  assert.equal(hydrated.width, 1920);
  assert.equal(hydrated.height, 1080);
  assert.deepEqual(hydrated.adjustments, projectDoc.adjustments);
  assert.deepEqual(hydrated.transform, projectDoc.transform);
  assert.equal(hydrated.activeLayerId, projectDoc.activeLayerId);
  assert.equal(hydrated.layers.length, 6);
  assert.deepEqual(Array.from(base64ToBytes(hydrated.baseImageSource.base64)), Array.from(bgBytes));

  const hydratedKinds = hydrated.layers.map((l) => l.kind);
  assert.deepEqual(hydratedKinds, ["background", "text", "shape", "paint", "image", "image"]);
  assert.deepEqual(hydrated.layers[1].text, rtText.text);
  assert.equal(hydrated.layers[1].blendMode, "screen");
  assert.equal(hydrated.layers[1].opacity, 88);
  assert.deepEqual(hydrated.layers[2].shape, rtShape.shape);
  assert.equal(hydrated.layers[2].blendMode, "multiply");
  assert.deepEqual(hydrated.layers[3].strokes, rtPaint.strokes);
  assert.equal(hydrated.layers[4].image.name, "badge.jpg");
  assert.equal(hydrated.layers[4].image.source.id, "asset-overlay");
  assert.equal(hydrated.layers[5].image.source.id, "asset-overlay");
  assert.deepEqual(Array.from(base64ToBytes(hydrated.layers[4].image.source.base64)), Array.from(overlayBytes));

  // 5. Error handling: damaged JSON, wrong format, newer formatVersion, missing asset
  assert.throws(() => parsePhotoProject("{not-valid-json"), /damaged|JSON/i);
  assert.throws(() => parsePhotoProject(JSON.stringify({ format: "other", formatVersion: 1 })), /Cutlane photo project/i);
  assert.throws(
    () => parsePhotoProject(JSON.stringify({ ...rawObj, formatVersion: PHOTO_PROJECT_VERSION + 1 })),
    /newer than this version of Cutlane supports/i,
  );
  const brokenAssets = { ...rawObj, assets: { "asset-bg": rawObj.assets["asset-bg"] } };
  assert.throws(() => parsePhotoProject(JSON.stringify(brokenAssets)), /missing image asset/i);

  // 6. Layout regression check: ensure global styles.css never overrides Photo Studio's 3-column layout
  const globalCss = fs.readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const photoCss = fs.readFileSync(new URL("../src/photo-editor.css", import.meta.url), "utf8");

  for (const forbidden of [".photo-workspace", ".photo-body", ".photo-stage", ".photo-inspector", ".photo-transform"]) {
    assert.equal(
      globalCss.includes(forbidden),
      false,
      `src/styles.css must not define ${forbidden}; Photo Studio layout rules belong in src/photo-editor.css`,
    );
  }

  const workspaceRule = photoCss.match(/\.photo-workspace\s*\{([^}]*)\}/);
  assert.ok(workspaceRule, "src/photo-editor.css must define .photo-workspace");
  assert.match(workspaceRule[1], /display\s*:\s*flex/);
  assert.match(workspaceRule[1], /flex-direction\s*:\s*column/);
  assert.match(workspaceRule[1], /height\s*:\s*100%/);
  assert.match(workspaceRule[1], /min-height\s*:\s*0/);
  assert.match(workspaceRule[1], /overflow\s*:\s*hidden/);

  const bodyRule = photoCss.match(/\.photo-body\s*\{([^}]*)\}/);
  assert.ok(bodyRule, "src/photo-editor.css must define .photo-body");
  assert.match(bodyRule[1], /display\s*:\s*grid/);
  const colsMatch = bodyRule[1].match(/grid-template-columns\s*:\s*([^;]+)/);
  assert.ok(colsMatch, ".photo-body must declare grid-template-columns");
  assert.match(
    colsMatch[1].trim(),
    /^48px\s+minmax\(0,\s*1fr\)\s+(?:var\([^)]+\)|\S+)$/,
    `Expected 3-column Photo Studio layout (48px rail, flexible canvas, right inspector); got: ${colsMatch[1].trim()}`,
  );

  const fieldsetRule = photoCss.match(/\.photo-inspector\s+fieldset\s*\{([^}]*)\}/);
  assert.ok(fieldsetRule, "src/photo-editor.css must reset .photo-inspector fieldset");
  assert.match(fieldsetRule[1], /border\s*:\s*0/);

  const transformRule = photoCss.match(/\.photo-transform\s*\{([^}]*)\}/);
  assert.ok(transformRule, "src/photo-editor.css must define .photo-transform");
  assert.match(transformRule[1], /grid-template-columns\s*:\s*repeat\(4,\s*1fr\)/);


  // 7. Advanced Photo Studio features (PF04-PF60) & v1/v2 .clphoto compatibility
  const photo = await vite.ssrLoadModule("/src/photo-engine.ts");
  const adv = await vite.ssrLoadModule("/src/photo-advanced-engine.ts");
  assert.ok(Array.isArray(adv.CANVAS_PRESETS) && adv.CANVAS_PRESETS.length >= 4, "PF04 presets present");
  const customDoc = photo.createCustomDocument(1080, 1080, "Insta Post", "#112233");
  assert.equal(customDoc.width, 1080);
  assert.equal(customDoc.height, 1080);
  assert.equal(customDoc.backgroundColor, "#112233");

  // PF08 export dimensions
  const scaled = adv.computeExportDimensions(1600, 1000, "percent", 1600, 1000, 50, true);
  assert.deepEqual(scaled, { width: 800, height: 500 });
  const locked = adv.computeExportDimensions(1600, 1000, "pixels", 800, 999, 100, true);
  assert.deepEqual(locked, { width: 800, height: 500 });

  // PF18 snapping
  assert.equal(adv.snapCoordinate(0.01, [-0.5, 0, 0.5], 0.02), 0);
  assert.equal(adv.snapCoordinate(0.25, [-0.5, 0, 0.5], 0.02), 0.25);

  // PF22 / PF30 / PF37 / PF26 / PF27 doc operations
  const grp = photo.createGroupLayer("Text Group");
  const grad = photo.createGradientLayer({
    kind: "linear", x0: 0, y0: 0, x1: 1, y1: 1,
    startColor: "#ff0000", endColor: "#0000ff", endTransparent: false,
  }, "Sunset");
  let advDoc = { ...customDoc, layers: [...customDoc.layers, grp, grad], activeLayerId: grad.id };
  advDoc = photo.assignLayerToGroup(advDoc, grad.id, grp.id);
  assert.equal(advDoc.layers.find((l) => l.id === grad.id).groupId, grp.id);
  advDoc = photo.toggleGroupCollapsed(advDoc, grp.id);
  assert.equal(advDoc.layers.find((l) => l.id === grp.id).collapsed, true);
  advDoc = photo.moveLayerToIndex(advDoc, 2, 1);
  assert.equal(advDoc.layers[1].id, grad.id);
  const resized = photo.resizeDocumentDimensions(advDoc, 2000, 1500);
  assert.equal(resized.width, 2000);
  assert.equal(resized.height, 1500);
  const canvasResized = photo.resizeCanvasWithAnchor(resized, 2400, 1800, "c", "#000000");
  assert.equal(canvasResized.width, 2400);
  assert.equal(canvasResized.backgroundColor, "#000000");

  // PF56 curves & levels LUTs
  const curveLut = adv.buildCurveLut([{ x: 0, y: 0 }, { x: 128, y: 160 }, { x: 255, y: 255 }]);
  assert.equal(curveLut.length, 256);
  assert.equal(curveLut[0], 0);
  assert.equal(curveLut[255], 255);
  assert.ok(curveLut[128] > 128);
  const levelsLut = adv.buildLevelsLut({ black: 20, gamma: 1, white: 235 });
  assert.equal(levelsLut[0], 0);
  assert.equal(levelsLut[255], 255);

  // PF39/PF40/PF44/PF46/PF47/PF48/PF58/PF59 pixel ops on synthetic 8x8 RGBA buffer
  const w = 8, h = 8;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = 200; buf[i * 4 + 1] = 200; buf[i * 4 + 2] = 200; buf[i * 4 + 3] = 255;
  }
  const wand = adv.magicWandSelect(buf, w, h, 4, 4, 20);
  assert.equal(wand.kind, "mask");
  assert.equal(wand.mask[4 * w + 4], 255);
  const filled = adv.floodFillImageData(buf, w, h, 4, 4, [10, 20, 30, 255], 20);
  assert.equal(filled, w * h);
  assert.equal(buf[0], 10);
  const wb = adv.computeAutoWhiteBalance(buf);
  assert.equal(typeof wb.warmth, "number");
  const enh = adv.computeAutoEnhance(buf);
  assert.equal(typeof enh.contrast, "number");
  adv.removeBackgroundLocally(buf, w, h, 20);
  assert.equal(buf[3], 0, "Uniform border background should become transparent");

  // Suggested Pro Photo Studio engine checks (Select Subject, Remove Tool, Film LUTs, Parametric Filters)
  const pro = await vite.ssrLoadModule("/src/photo-pro-engine.ts");
  assert.ok(Array.isArray(pro.PRO_COLOR_LUTS) && pro.PRO_COLOR_LUTS.length === 6, "Expected 6 Film/Cinema LUTs");

  const sw = 16, sh = 16;
  const subjBuf = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const inCenter = x >= 5 && x <= 10 && y >= 5 && y <= 10;
      subjBuf[idx] = inCenter ? 20 : 230;
      subjBuf[idx + 1] = inCenter ? 40 : 230;
      subjBuf[idx + 2] = inCenter ? 200 : 230;
      subjBuf[idx + 3] = 255;
    }
  }
  const subjSel = pro.selectSubjectLocally(subjBuf, sw, sh, 40);
  assert.equal(subjSel.kind, "mask");
  assert.equal(subjSel.mask[8 * sw + 8], 255, "Center subject pixel should be selected");
  assert.equal(subjSel.mask[0], 0, "Border background pixel should not be selected");

  // Remove Tool distraction patch should blend center pixel toward surrounding background
  const remBuf = new Uint8ClampedArray(subjBuf);
  pro.removeDistractionPatch(remBuf, sw, sh, 8, 8, 4);
  assert.ok(remBuf[(8 * sw + 8) * 4] > 100, "Remove tool should inpaint center distraction from surroundings");

  // Parametric filters should execute cleanly without NaN/crash
  for (const kind of ["oil-paint", "halftone", "chromatic", "tilt-shift"]) {
    const fBuf = new Uint8ClampedArray(subjBuf);
    pro.applyParametricFilter(fBuf, sw, sh, kind);
    assert.equal(fBuf.length, sw * sh * 4);
  }

  // v1 + v2 .clphoto round-trip
  const v2Json = photo.serializePhotoProject(canvasResized);
  const v2Parsed = photo.parsePhotoProject(v2Json);
  assert.equal(v2Parsed.formatVersion, photo.PHOTO_PROJECT_VERSION);
  const v1Compat = JSON.parse(v2Json);
  v1Compat.formatVersion = 1;
  const v1Parsed = photo.parsePhotoProject(JSON.stringify(v1Compat));
  assert.equal(v1Parsed.formatVersion, photo.PHOTO_PROJECT_VERSION);

  console.log("Photo editor engine, layers, presets, crop/transform, history, .clphoto round-trip, and 3-column layout checks passed.");
} finally {
  await vite.close();
}
