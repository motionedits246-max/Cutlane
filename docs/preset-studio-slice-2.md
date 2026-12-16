# Preset Studio: Text Animation

Open **Menu → Preset Studio → Text Animation**. Set your title, font, size, solid color or two-color gradient. Scrub Intro, Hold, and Outro; open **Edit curve** to change the keyframe easing. Use **Add editable title** to place it at the playhead. It uses Cutlane's normal text clip and keyframes, not an image or baked video.

**Save title preset** writes the current text settings to the local My Text Presets list. Rewording the title uses the entire current glyph range for the gradient. The same rich-text Canvas painter handles preview and staged export.

Chromium tested an editable Hindi/Arabic/emoji title, first-frame alpha, an opaque hold, local saving, and one-step Undo. The editable payload is also covered by the existing Preset Studio test suite. Native Windows multilingual glyph shapes, title preview/export parity, and low-memory performance have not been measured. Image-in-text, independent shadow/outline, gradient stop editing, and looping are not delivered in this initial draft.
