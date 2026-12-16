# Preset Studio: Transitions

Select two adjacent picture clips on the same unlocked, visible video track, or select the incoming clip at a cut. Open **Menu → Preset Studio → Transitions**. Choose Dissolve, Wipe left to right, or Push left. Pick a duration and scrub the exact indexed preview. **Apply transition** adds a live timeline transition in one undoable edit. Timing, source trims, cut position, volume settings, and program length do not change.

The duration clamps to available footage before the incoming trim and after the outgoing trim. Stills are held as stills. If either video has insufficient spare footage, the UI explains why it cannot apply; it does not silently freeze frames or ripple the cut. Existing complicated frame effects, track masks, expression rigs, retimes, and compound clips are excluded from this workspace.

**My Transition Presets** saves the kind and requested duration, without the source clips, file paths, or edit history. The cut is evaluated in the existing Canvas scene path for Studio and the editor, then indexed frames are staged for final export. This set fills the frame and does not support transparency compositing.

Chromium checked exact endpoints, dissolve midpoint, wipe coverage, data-only preset saving, and one-step Undo on real timeline stills. A separate color-coded WebM fixture verified actual handles on both sides of the cut, not cloned boundary frames. Native Windows CI includes a regression for the centered staging window and unchanged total frame count. Installed Windows playback and low-memory performance were not tested locally.
