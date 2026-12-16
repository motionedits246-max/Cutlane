# Preset Studio: rising-subject reveal

Open **Preset Studio → Effects** and select **Rising subject**. Pick image A and image B, then choose **Remove background from B**. The cutout worker runs locally. The first use can download the existing model and Windows runtime; input images are not uploaded. Offline mode requires those files to be installed already.

The subject rises out of the opening scene. At rest, the render crossfades the opaque composite into intact B. Both use the same source rectangle and fit. The subject is not drawn twice, so its edges do not jump when the intact image takes over. Use the sample pair for a built-in procedural cutout, or choose **Edit reveal timing** to change the three timing points.

My Presets stores only the recipe, not the cutout, photos, undo stack, or temporary file paths. Replacing image B invalidates the subject. Render & Apply produces an opaque MP4 as in Slice 1a.

Chromium screenshots and pixel checks use synthetic samples. Windows CI compiles the integration and exercises the existing optional cutout worker independently; the installed Studio cutout click-through and real 4 GB performance are pending. Only still-image B is supported. Portable preset exchange and re-editing an applied clip are later work.
