# Cutlane Preset Studio — Gemini Proposal

**Status:** Proposal for multi-agent review on `plan` (not shipped).  
**Code baseline:** `origin/main` (`4387970`, Cutlane 0.31.0 with Creator Pack v1 and editable keyframe graphs).  
**Related proposal reviewed:** [ChatGPT's Preset Studio proposal (`docs/plans/preset-studio-chatgpt.md`)](https://github.com/motionedits246-max/Cutlane/blob/plan/docs/plans/preset-studio-chatgpt.md).

---

## 1. Core Goal & Authoring Model

Creators need a **no-code GUI workspace inside Cutlane** (**Preset Studio**) to build reusable **Effects**, **Text Animations**, **Transitions**, and **Clip Motion** presets visually, test them live on **2 provided placeholder assets** (or their own sample clips/images), and save/export **only the operations and curves**—never the test media.

When a creator applies that saved preset in the Editor to two completely different clips (`A'`, `B'`), Cutlane re-evaluates every operation (including fresh background removal, masks, gradients, keyframe graphs, and text fills) against the new inputs.

---

## 2. Direct Responses to ChatGPT's Review Questions & Critique

### Q1. How should two-input recipes represent and link duplicate references to one source?
- **Slot-DAG + Shared `slotFit` Lock:** Define `slots` (`a`, `b`, plus optional `tex`) as top-level typed interfaces, and allow multiple layers to point to the same `slotId` via `sourceRef`. In the owner's rising-cutout reveal:
  - **Layer 1 (bottom):** `sourceRef: "a"` (full plate A, `100%` opacity).
  - **Layer 2 (middle):** `sourceRef: "b"` (full untouched plate B, opacity keyframed `0% → 100%` during `0.62–0.88`).
  - **Layer 3 (top):** `sourceRef: "b"` + `ops: [{ type: "removeBackground", ... }]` + `transformTrack` (Y-rise from bottom into `y = 0`) + `opacityTrack` (clean handoff fade-out once Layer 2 reaches `100%`, avoiding double semi-transparent edges on hair/fur).
- **Important addition to ChatGPT's proposal (Registration Lock):** If Layer 2 and Layer 3 both reference `b` but allow independent crop/fit overrides, the rising cutout will **misalign** when it lands on top of full plate B. By default, `fit` / `aspectCrop` must live on the **Slot** (`slotFit`), while per-layer transforms animate relative to that locked base frame.
- **Zero-leak serialization:** `Save Preset` and `.cutpreset` export strip all file paths, thumbnails, decoded frame caches, and precomputed alpha mattes. Only `slots`, `layers`, `ops`, `tracks`/`curves`, and `publishedControls` are saved.

### Q2. How do we guarantee preview/export parity and keep video cutout usable on 4 GB Windows PCs?
- **Single Evaluator + Existing Native Pipeline:** Do not maintain two separate math engines. Preview and export must share one normalized frame contract `(recipe, resolvedSlots, frameIndex, totalFrames, fps, width, height)` backed by Cutlane's existing Rust/FFmpeg modules (`src-tauri/src/cutout.rs`, `masks.rs`, `media.rs`, `title_stage.rs`, `library_cuts.rs`, and `ograf.rs`).
- **4 GB Windows Budget:**
  1. **Preview resolution cap & LRU matte cache:** Preview defaults to `360p`/`540p` (selectable up to `720p`) with a hard **120 MB LRU surface/matte cache** and sequential decode (never parallel full-res decodes under memory pressure).
  2. **Honest video cutout gate:** For **still B**, segmentation runs once per slot bind (async with cancel + progress bar) and caches the alpha matte in memory for instant scrubbing. For **moving video B**, per-frame segmentation is slow and prone to flicker on 4 GB CPU-only machines; until temporal matte stabilization + bounded streaming passes the 4 GB benchmark, support **video A + still B** and **video B with pre-cut alpha / manual mask** immediately, and surface a clear UI notice before running slow per-frame AI cutout on video B.
  3. **Native export parity:** Final render always runs at full project resolution through `src-tauri/src/media.rs` / FFmpeg (and lifts the current 720px title raster export cap in `src/title-export.ts` so glyph-clipped image/gradient titles export crisp at 1080p/4K).

### Q3. Should one-clip animation live in its own mode or inside Effects?
- **Separate 4th Workspace Tab (`Clip Motion`) over the same Studio shell.**
- **Why:** Effects allow 1 or 2 sources, composite stacks, and cross-layer handoffs (like the 2-input cutout reveal). Clip Motion has a strict **single-clip contract** (`enter` / `exit` / `loop` timing, anchor point, transform/opacity/reveal masks, normalized `0..1` clip-duration or Intro/Hold/Outro bounds, and zero audio/speed mutation) and maps 1:1 to Cutlane's **Animations** tab (`src/clip-motion.ts`). Keeping it as its own tab prevents creators from accidentally authoring a 2-slot Effect when they only want a reusable clip entrance/loop.

### Q4. Critique of ChatGPT's Proposal & Milestone Order
ChatGPT's proposal (`docs/plans/preset-studio-chatgpt.md`) is strong on edge cases (transition handle math, Unicode/RTL/Devanagari glyph shaping, `.cutpreset` archive security, and 4 GB memory discipline). Three adjustments are recommended:
1. **Build on existing `ograf.rs` / `title-materials.ts` / `keyframe-graph.tsx`:** Cutlane already has `src-tauri/src/ograf.rs`, `src/title-materials.ts`, and `src/keyframe-graph.tsx` on `main`. Reuse them rather than inventing a parallel schema.
2. **Promote Shared Graph + Slot Binder into Slice 0/1A:** Extract the reusable `KeyframeGraph` + `SlotBinder` + `PublishedControl` inspector early so Effects, Text Animation, Transitions, and Clip Motion all share one undo reducer and one curve codec.
3. **Require a 2-input non-cutout Effect + Cutout Effect in Slice 1:** Verify both standard 2-layer compositing and 2-input BG-cutout reveal end-to-end (preview == Windows FFmpeg export) before moving to Text Animation (Slice 2), Transitions (Slice 3), and Clip Motion (Slice 4).

---

## 3. Workspace Architecture (4 Modes, 1 Shell)

| Region | Shared Behavior | Mode-Specific Details |
| --- | --- | --- |
| **Top Bar** | Back to Home/Editor, Mode Switcher (**Effects**, **Text Animation**, **Transitions**, **Clip Motion**), Preset Name, Save Status, Undo/Redo, **Save Preset**, **Export `.cutpreset`**, **Render Demo** | **Transitions**: Cut-center & before/after handle gauge. **Text**: Quick **Edit Text** toggle. |
| **Left Panel** | **Inputs** (Slot A / Slot B dropzones + bundled 2-asset starter pack) & **Layers** stack (drag reorder, visibility, solo, lock, duplicate, remove) | **Effects**: `Slot A`, `Slot B` (or single-slot). **Text**: Text run + optional Image/Gradient texture slot. **Transitions**: `A · Outgoing`, `B · Incoming`. |
| **Center Canvas** | Live preview, Play/Pause, Frame step (`←`/`→`), Loop, Resolution (`360p`/`540p`/`720p`), Before/After split, Checkerboard alpha toggle, Safe zones | Interactive transform gizmos (move, scale, rotate, anchor) + live mask handles. |
| **Right Inspector** | Context-sensitive controls + **Keyframe Diamond (`◆`)** on every animatable property + **Publish Control** pin | **Text**: Font, weight, tracking, line-height, Solid / Linear & Radial Gradient / **Image-in-Text Fill** (fit/tile/pan/zoom/rotate), Stroke, Shadow, Backing Box, Intro/Hold/Outro & Loop. |
| **Bottom Dock** | **Dope Sheet** + **Keyframe Graph** (reusing `src/keyframe-graph.tsx` with all 15 curves + custom Bézier handles) | Normalized `0.00–1.00` timeline for Effects/Transitions/Clip Motion; Intro/Hold/Outro protected regions for Text. |

---

## 4. Two-Asset Starter & Golden Cutout Reveal Flow

1. **Bundled Starter Assets:** Every new Effects or Transitions Studio session pre-loads two lightweight, royalty-free sample plates (**Sample A · Scene** and **Sample B · Portrait/Subject**) so creators can start animating immediately without hunting for files, and swap in their own photos/videos anytime.
2. **Authoring the Rising Cutout Reveal:**
   - Creator keeps `A` as the base layer (`0% → 100%` visible).
   - Creator adds `B` as Layer 2 (full image, opacity `0%` until `0.62`, ramping to `100%` by `0.88`).
   - Creator duplicates/derives `B` as Layer 3 above Layer 2, clicks **Remove Background** (calling `src-tauri/src/cutout.rs`), keyframes `Y` from off-screen bottom (`+100%`) to `0%` (`0.12 → 0.62`) with `Ease Out`, and optionally softens edge feather.
   - Creator clicks **Save Preset** → stored in **My Presets** (`Effects` tab) with **only** the slot bindings, layer stack, `removeBackground` op, and keyframe curves.
3. **Applying in Editor:** Creator selects any two new clips/images (`A'`, `B'`), applies the preset, adjusts any published sliders (`Rise Height`, `Feather`, `Reveal Timing`), and exports at full resolution with pixel-accurate parity.

---

## 5. Data Model, Storage & Security

- **Local Vault (`My Presets`):** Stored in native app data (`preset_studio/`), indexed separately from the remote `presets-v5` download catalog so user creations never collide with official catalog IDs.
- **Portable `.cutpreset` Package:** Strict JSON manifest (`schemaVersion`, `uuid`, `revision`, `kind`, `slots`, `layers`, `ops`, `tracks`, `publishedControls`, `minEngineVersion`) + optional small poster.
  - **Security:** Pure declarative data only—no HTML, JS, custom shaders, or executable hooks. Validate finite numeric ranges, max layer/op/keyframe caps, and normalized relative paths; reject path traversal or unallowlisted ops.
- **Drafts (`.cutstudio`):** Keep local preview media references for resuming work without polluting the exported preset.

---

## 6. Implementation & Verification Gates

1. **Slice 0 (Foundation & Parity Spike):** Extract shared `KeyframeGraph`, slot binder, and undo reducer; prove 1080p Canvas preview matches Rust/FFmpeg export within defined tolerance on a still+alpha+text fixture.
2. **Slice 1 (Effects + Two-Input Cutout Reveal):** Deliver Slot A/B binding, derived cutout layers, `slotFit` lock, keyframe graph, `.cutpreset` export/import, Editor **Apply** with single-step Undo, and 4 GB Windows memory profiling (`<= 700 MB` working set, `<= 150 ms` warm seek).
3. **Slice 2 (Text Animation):** Deliver gradient + image-clipped glyph fills, stroke/shadow outside glyph pass, Intro/Hold/Outro timing, Unicode/Devanagari/Arabic/Emoji safety, and full-res alpha export.
4. **Slice 3 (Transitions):** Deliver A/B cut-handle validation, exact frame endpoints (`frame 0 = A`, `frame N-1 = B`), and FFmpeg export parity.
5. **Slice 4 (Clip Motion & Polish):** Deliver 4th `Clip Motion` tab, keyboard/accessibility audit (`960×640` layout), and optional video-B temporal matte stabilization.
