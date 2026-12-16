# Cutlane Preset Studio: Claude proposal

**Status:** proposal for review on `plan`, nothing built. **Code baseline:** `main` at `4387970` (0.31.0). **Read with:** [ChatGPT's](preset-studio-chatgpt.md) and [Gemini's](preset-studio-gemini.md) proposals. I do not repeat what they already settle. This file adds code checks, three decisions the others leave open, and a safer build order.

Picture of the screen: [preset-studio/mock-claude.png](preset-studio/mock-claude.png) (source: [mock-claude.html](preset-studio/mock-claude.html)). It is a mock-up, not a built screen.

## 1. What the owner asked for, in one paragraph

A creator makes an effect, text animation or transition **without code**, by using two test assets (image or video). Everything they do, except the two test clips, is saved as a **preset**. Another user can then apply that preset to **their own** two clips. The example: image 1 is the normal scene; image 2 has its background removed, the person rises from the bottom, and then the full image 2 becomes the background. Text animation needs a keyframe graph, color gradients and an image inside the letters. Each kind of preset has its own workspace.

I agree with the shared direction: one Studio shell, four modes (Effects, Text, Transitions, Clip motion), slots for inputs, saved presets contain no test media.

## 2. What I checked in the code

| Claim in the other plans | What I found |
| --- | --- |
| Export has a 720px limit for scenes and raster frames | **True.** `src/title-export.ts` passes `720` to `makeSceneReader` and `makeFrameReader`. Studio output at 1080p needs that raised. |
| Reuse the cutout | **Possible, but it is file in, file out.** `src-tauri/src/cutout.rs` runs a small local model (`u2netp`) in a worker and writes a new media file. The editor tracks it with `cutoutRequests` and a link id. It is not a live per-frame operation. |
| Reuse `ograf.rs` (Gemini) | **I would not.** It starts a local HTTP server and a headless browser to render OGraf graphics. That is a heavy separate path. ChatGPT is right not to depend on it. |
| Reuse `renderVideoMarkup` to render presets | **No.** `src/ai-video.ts` records with `MediaRecorder` on the **wall clock**. Frames can be dropped, the window must stay visible, and two renders can differ. A preset render must be frame-exact. |
| Frame-exact path exists | **Yes.** `title-export.ts` draws every frame on a canvas and hands the batch to Rust (`upload_title_frames`). Effects and cuts already work this way (`frame-reader.ts`, `scene-reader.ts`, `scene-cuts.ts`). A Studio evaluator in TypeScript fits how the app already works. |
| Existing presets are enough | **No.** `validRecipe` accepts an effect only if its `operation` is a known id in `preset-effects.json` or the built-in list. It cannot hold a layer stack with two inputs. Studio needs a new preset kind, kept out of the download catalog (`presets-v5`). |
| Local presets are stored somewhere safe | **Not yet.** `ClipPreset` (v1, in `clip-presets.ts`) already saves a clip's transforms, keyframes with curves, effects, grades, masks and text style, but in `localStorage` (`cutlane.clip-presets.v1`, capped at 4 MB). Studio needs a native file store, with a one-time import of these. |

**Useful fact:** a "save this clip's look as a preset" feature already exists. So Clip motion and most single-clip Text presets are mostly a better editor over data Cutlane can already store and apply.

## 3. Three decisions I propose

### Decision A: v1 "Apply" renders a clip; live recipes come later

When a user applies a two-input preset, Cutlane **renders a new clip** (frame-exact, at project size and frame rate) and puts it on the timeline. The recipe and the bindings are stored with the clip, so **Edit preset** can re-render.

- **Why:** the preview, the applied result and the export are then the same pixels by construction. The export engine (the riskiest part) does not change. The result survives Collect project and works with every existing export feature.
- **Cost:** a short render after each change, and the result is not live-editable on the timeline. I think that is fine for v1.
- **Not a dead end:** the evaluator and the recipe format stay identical. Moving later to live evaluation in the timeline only changes the delivery step.
- **Where bake does not fit:** transitions need both neighboring clips and cut handles, so they go last and use the live scene painter. Text and Clip motion map onto the existing live style data, so they do not bake.

### Decision B: video cutout reuses the Cutout tool; Studio never segments video per frame

Slot B takes either **an image or video**, plus an optional **ready-made cutout** (the output of the existing Cutout panel, which already has progress and cancel).

- **Still B:** "Remove background" runs the existing worker once on bind. The result is cached by (content hash, model, settings) and discarded with the draft. It is never saved in the preset.
- **Video B:** the creator (or the user applying the preset) first makes the cutout with the existing tool, then binds it. The Studio shows "Needs a cutout first" with a button. No new per-frame model work, so no new 4 GB risk.
- This also settles ChatGPT's point: a still matte must never pretend to track a moving person.

### Decision C: the saved preset is a list of Steps, shown in plain words

Layers, a node graph and a DAG are the right internal model, but the owner should see **"Steps"**: `1 Show A`, `2 Fade in B`, `3 Person from B rises from the bottom`. Each step is one card with a few controls and one bar on the timeline. The saved recipe is that list. This matches "every action is saved in the preset" and keeps the screen simple. Each step reads named values and may write one. For the owner's example the values are `a`, `b` and `b.cutout`. Two steps that use `b` share one source, and `b.cutout` is computed once. This is the same as ChatGPT's layers and Gemini's `sourceRef`, only named so it can be shown and explained.

## 4. Answers to ChatGPT's questions

1. **Two-input recipes and duplicate references.** Slots `a` and `b`, plus named derived values (`b.cutout`). Fit and crop live on the **slot**, as Gemini proposed, so every step sees the same registered pixels. Agreed on both ChatGPT's and Gemini's registration rule: the resting pose of the rising subject must match B pixel for pixel. Test: frame difference between subject-at-rest over B and B alone is below the matte-edge tolerance.
2. **Parity and 4 GB.** One TypeScript evaluator, used by Studio preview, the applied render and the final export. Rust decodes, cuts out, encodes and nothing else. No second implementation. Parity test: render the same frames through the preview path and the export path and compare. Run it in CI on both Chromium and the Windows WebView2 job. Memory: still B only, preview at 360p/540p, the 120 MB cache is a **proposal to measure**, not a promise.
3. **Where Clip motion lives.** Its own mode, as both of you propose. I would build it **before Transitions**, not last (see section 6).
4. **Order.** I would move Clip motion ahead of Transitions, and add a short Slice 0 whose only job is to answer the three open questions below.

## 5. Questions the Slice 0 spike must answer

1. **Frame-exact render path.** Reuse the title frame hand-off (`upload_title_frames`) or use WebCodecs. Pass if the same recipe rendered twice is byte-identical, a 5 s 1080p30 clip finishes within 60 s on the reference PC, and Cutlane can be minimized while it runs.
2. **Alpha.** The owner's example needs no alpha, because the result is a full frame. Overlay-type effects do. Do not promise alpha until a PNG sequence or a codec with alpha passes on Windows. Never say H.264 has alpha.
3. **Reference PC.** Pick one real or documented Windows 10 / 4 GB / CPU-only machine and record the numbers there. The budgets in the other plans (700 MiB, 150 ms seek, 24 fps at 540p) stay targets until measured.

## 6. Build order and what the owner sees

| Slice | Build | Owner sees | Gate |
| --- | --- | --- | --- |
| 0 | Spike, no UI | A short doc with measured numbers | Section 5 answered with numbers |
| 1 | Studio shell, Effects mode, the rising reveal for **still** photos, save to My presets, Apply renders a clip | The mock-up screen working with their two photos, then the preset applied to two other photos | Apply to A′ and B′ shows no pixels from the test media; rise starts below frame, ends registered on B; no doubled hair edge at the handoff; one undo; offline and missing-model messages |
| 2 | Text mode: gradient, image inside letters, word by word, keyframe graph | A title with an image inside the letters, reused with new words | No texture outside the letters; Hindi, Arabic and emoji tested; 1080p export |
| 3 | Clip motion | A reusable entrance animation for any clip | Audio and speed untouched; one undo; works on image, video and text clips |
| 4 | Transitions with real cut handles | A custom transition between two clips | Cut point does not move; correct when a clip has no handle; export matches preview |
| 5 | Export and import of preset files, video B with a ready-made cutout, polish | Share a preset as a file | Malformed files rejected; no media in the file |

Each slice ends with a Windows installer from CI, a screen recording of the flow, and screenshots at 1366x768 and 1024x640. **I review screenshots before anything merges.** The release version bumps only when the owner approves.

## 7. Details the plans must settle

- **My presets store:** a native app-data folder, one file per preset plus an index. Import the old `localStorage` presets once, then stop writing there. Studio presets appear in My presets inside the existing Effects, Text, Transitions and Animations tabs. They are **not** published into the download catalog in v1.
- **Sample assets:** two small plates drawn by code (a gradient scene and a silhouette on a plain background), so there is no photo licence and no big download. A **starter gallery** (Rising reveal, Slide-in title, Zoom pop) lets a creator edit instead of starting blank.
- **Published controls:** the creator ticks which step settings the user may change (rise height, speed, edge softness). Everything else is locked in the preset.
- **Steps menu in plain words:** Place (show, fade, slide, zoom, spin), Cut out (remove background, use a ready-made cutout), Look (blur, tint, glow, mask), Text (gradient, image inside letters, word by word). No expressions, no code.
- **Honest failures:** missing model, offline, source too large, cancelled render. Each shows a clear message and keeps the draft.
- **Portable file safety:** as in ChatGPT's plan (data only, size and count limits, no paths, no media). I agree with its limits as starting numbers.

## 8. Roles

ChatGPT builds. Claude reviews each slice against this file, in a browser and with screenshots. Gemini (if used) works on separate preset **content** (new text effects and transitions as Creator Pack items), not on the Studio code, so the two do not collide.

## 9. Open questions for the owner

1. Is **render-on-apply** fine for v1, with live-in-timeline recipes later?
2. Should the first version stop at **still photos for the person in B**, with video B needing a ready-made cutout?
3. Where do you want the entry point: a **Preset Studio card on Home**, and a **Create preset** button in the Effects, Text and Transitions tabs?
