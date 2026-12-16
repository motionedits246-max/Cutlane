# Preset Studio: portable effect presets

1. Open **Menu → Preset Studio** in a video project. Set up an A/B Dissolve or Rising Subject effect.
2. Under **My Presets**, choose **Export preset** to save a `.cutlane-effect.json` file. It contains explicit settings only, with no embedded images, paths, subject matte, render, or undo history.
3. In a separate project, choose **Import preset**, then give it new A and B images. Import clears prior image bindings intentionally. For Rising Subject, extract the subject again from the new B.
4. Use **Render & Apply** to place the new MP4 in Media and on the timeline. One Undo removes both project entries. It does not delete the MP4 on disk, which is needed for redo.

Windows uses a native Save As dialog. The browser preview downloads a JSON file. Oversized, malformed, or unsupported preset files are rejected before changing settings.

Chromium end-to-end covered real file download in one project, import into a second, replacement A/B preview pixels, and no leaked sample names. Automated tests cover canonical bytes, rejecting out-of-schema data, and the baked asset and clip surviving the project's serialized history and a single Undo/Redo. The Windows Save As and actual exported clip reopening still need an installed-app click-through. This slice does not reopen a baked clip as an editable recipe.
