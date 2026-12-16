# Preset Studio: Slice 0 rendering experiment

This is an internal test, not the Studio UI or portable preset format. It exercises the existing Windows timeline/render job on a separate branch. The fixture is synthetic: two opaque swatches, an animated half-alpha swatch, transparency and a registration marker, at 1920 × 1080. No source media or dependencies are bundled.

- Deterministic frame indexing: endpoint and invalid-index tests, then five frames regenerated in scrambled order and compared.
- Production hand-off: the existing Rust title stage accepts the two batches in order and rejects a late offset and incomplete retrieval. Decode staged PNGs and compare full straight RGBA bytes, including zero alpha and half alpha.
- Final timeline output: render the staged layer at the exact Cutlane timeline frame. Decode the 1080p MP4, assert total frame count and distinguish the previous frame, start, midpoint, end and following frame. Compare representative RGB pixels to tolerances for the installed encoder; MP4 itself is opaque.

Local fixture: run `node scripts/check-preset-studio-spike.mjs <existing-scratch-directory>` with Node 24. Native integration: from `src-tauri`, with the same FFmpeg pack as the existing timeline tests, run `cargo test --locked --release --features custom-protocol --test timeline_render preset_studio_spike::preset_studio_indexed_frames_survive_native_stage_and_export -- --exact`.

Still unverified by this fixture: hardware performance on a 4 GB machine, minimized WebView2 rendering, still/video cutout performance, real video decoding and glyph shaping in Studio, and a user-facing alpha output format. Do not use a CI runner as a substitute for the target PC. The browser and Windows export paths need more coverage before shipping a feature.

The staged animated-text export gate is a production timing fix: it now includes the exact first frame instead of rounding its start time up. Staged PNG alpha is verified before encoding; the v1 Render & Apply result is an opaque MP4.
