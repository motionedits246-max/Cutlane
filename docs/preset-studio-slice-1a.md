# Preset Studio: Slice 1a

From Home, open **Preset Studio** under Creative tools. In the editor, choose **Menu → Preset Studio**. Pick two still images (PNG, JPEG or WebP) or load the built-in sample pair. Scrub, play, change duration, set each image's fit independently, or open **Edit curve** for linear and eased blends.

**Save preset** stores the current settings in **My Presets**, with a fixed field order and no source images, file paths, or operation history. Load one after choosing any pair of stills. The workspace keeps the simple Steps panel visible and hides curve settings by default.

On Windows, **Render & Apply** uses indexed Canvas frames, the native PNG staging used by timeline exports, and bundled FFmpeg. The result is an opaque MP4 (H.264 when available), added to both Media and a new video track in one history entry. Existing clips are not replaced. Undo removes the generated item from the project without removing the backing file (needed for redo).

**Current limits:** a still-image dissolve only, 1–5 seconds, 30 fps, even project dimensions up to 1920 px per side and 2.07 megapixels. Cancel during PNG staging; the short MP4 encoding phase finishes before navigation. My Presets is local. Re-edit of applied clips, portable exchange, automatic cutout, text, motion and live transitions are not in this slice. Actual 4 GB Windows performance and minimized WebView2 behavior are not yet verified.
