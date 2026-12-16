# Preset Studio v2: an editor, not a form

Author: Claude (planner). Date: 16 Dec 2026. Replaces the screen design in `preset-studio-final.md`. The engine rules in that file still stand.

## 1. What the owner wants

Preset Studio is **the video editor, limited**. It has a **timeline** and the **same tools as the video editor**, only fewer of them. The creator builds an effect, text animation, clip motion or transition on the timeline with two test clips (A and B). Everything except the two test clips is saved as a preset. The user then applies the preset to their own clips.

## 2. What was built (PRs #19 to #25) and why it is wrong

Each Studio screen is a form: an Inputs list, a Steps list, a settings panel, and a small scrubber under the preview. There is no timeline, no tracks and no clips to drag or trim. The creator cannot use the tools they already know. The plan was drawn this way (Steps as a list), and I did not catch it early enough. The fix is below.

**Do not release or merge the form-style screens** (`studio.tsx`, `text-studio.tsx`, `motion-studio.tsx`, `transition-studio.tsx`).

**Keep and reuse** (these are engine parts, not screens): the merged frame-exact render fix (#18); the cutout adapter and stale-result guard (1b); image fill inside text (`title-photo-fill.ts`); canonical save, Pack summary and data-only import/export checks (`portable.ts`, 1c); the Windows tests.

## 3. New design

### 3.1 A mode of the real editor
Add `Preset` as a mode of the existing App, next to Edit, Color, Audio and Photo (`mode` state in `src/main.tsx`). It uses the **same components**: `Timeline` (`src/timeline.tsx`), the viewer and transport, the Inspector, the keyframe graph (`keyframe-graph.tsx`), clip motion controls, text tools, the cutout panel, cut transitions, undo/redo and shortcuts. Do not copy or fork them. Give them a small `limited` allowlist so the same code runs with fewer tools.

### 3.2 Scratch project
Entering Preset mode opens a **scratch project**: in memory, not listed in Projects, not exported as a video. It starts from a template for the chosen type:
- Two **test clips** A and B on two video tracks, plus an empty text track. They are marked as slots (`slot: "A"`, `slot: "B"`). A and B can be swapped for other test images or videos with a "Change test clip" button. They cannot be deleted, and the project cannot be exported.
- Creator can trim, move, split, add keyframes, open the graph, add text, add the allowed effects, run Cutout on a slot, and undo/redo, exactly as in the editor.

### 3.3 Four workspaces, one editor
The workspace is chosen when you enter (Home card, or "Create preset" in the matching editor tab). Each shows only its tools:

| Workspace | Shown | Hidden |
| --- | --- | --- |
| Effects | Effects, Filters, Adjustment, Animations tabs, Cutout, keyframes and graph, blend and opacity | Audio, Captions, Stickers, AI sidebar, export, Photo |
| Text | Text tab, text style, gradient, image fill, text animation, keyframes and graph | Media import, Audio, Captions, export |
| Clip Motion | Animations tab, position, scale, rotation, opacity keyframes, graph, speed curve | Text, Audio, Captions, export |
| Transitions | Two clips on one track with an overlap handle, Transitions tab, duration, curve | Everything else |

Always visible: timeline, playhead, zoom, undo/redo, Save preset, a "Test clips" strip.

### 3.4 The owner's example, built with the normal timeline
Image 1 plays normally on V1. Image 2 is on V2 with **Cutout** applied; its y keyframes move the person up from the bottom with an ease curve; later B (uncut) fades in below as the background. The creator does this by dragging, trimming and keyframing, like in the video editor. The Studio must not need a special "Reveal" setting for this.

### 3.5 Save = snapshot of the final project
Same rule as already posted: **final state, not history of clicks**. Walk the scratch project and write:
- tracks, clips, lengths, positions in time, keyframes, curves, text style, effects, cut transitions;
- every clip that points at test media is written as `slot: "A"` or `slot: "B"` (and "cutout of slot B" as an operation, never the cutout image);
- every value explicit, fixed order, unused data dropped, Pack summary shown before saving.

The file is data only: no media, thumbnails, masks, scripts or URLs. Validate on import with an allowlist (`validRecipe` style), not by accepting arbitrary JSON.

Format: `StudioPreset` v1 = slots + tracks + clips + cut transitions + duration. Single-clip presets (Text, Clip Motion) also appear in the existing Presets tab through `ClipPreset`; multi-clip ones (Effects, Transitions) appear under "Studio presets".

### 3.6 Apply = real timeline edits, no baked clip
Because the preset is made of real clips and keyframes, **Apply writes real clips and keyframes onto the user's timeline**, binding slot A and B to the user's selected clips (one clip for Text and Clip Motion, two for Effects and Transitions). It stays editable. This replaces "Render & Apply" from the old plan. If the preset needs Cutout on slot B, apply starts the existing Cutout tool on the user's clip (with progress and cancel) and the effect appears when it finishes. One undo step undoes the whole apply.

## 4. Build order

1. **Phase 1, shell:** Preset mode, scratch project with A and B, limited UI, Effects workspace, the owner's example built on the timeline. Windows artifact.
2. **Phase 2, Save, Apply and files:** snapshot save, Studio presets list, apply to two user clips, export/import, second-project test with A′/B′. **First release point** (see section 6).
3. **Phase 3, Text workspace:** gradient, image in text, text animation, keyframe graph.
4. **Phase 4, Clip Motion workspace.**
5. **Phase 5, Transitions workspace.**
6. **Phase 6, polish:** Esc and shortcuts, custom dropdowns (no native `<select>`), empty and error states, animations consistent with the rest of the app.

Each phase gets its own PR, a Windows installer artifact, and screenshots at **1366x768 and 1024x640 with the timeline visible**. I review before merge.

## 5. Acceptance checks for my review

1. The screenshot shows a real timeline with tracks and clips that look the same as the video editor.
2. I can drag, trim and split clips, add keyframes, open the graph, and use undo/redo in Preset mode.
3. Only the allowed tools show for each workspace (table 3.3). Nothing outside is reachable by shortcut.
4. The owner's example can be built using only normal timeline tools.
5. Save, then apply to two different user clips: the resulting timeline structure matches the preset. The saved file has no media.
6. Same final state gives the same file, however many undo steps were taken (test from the earlier rule).
7. The Windows build runs the new tests; screenshots come from the installed build when possible, otherwise Chromium is labelled as Chromium.

## 6. Release

Pause the release that was asked for earlier. Release once **Phase 2** passes my review, so the owner can test the in-app update and the editor-based Studio early. Later phases go into the next version. The release notes list what is not finished.
