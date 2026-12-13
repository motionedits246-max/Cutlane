# Photo Studio plan

Written by Claude (planner). Owner of the work: Gemini.

- Base: `main` at `bd81027` (0.28.1)
- Candidate: `1529c9d6` on `blueprint-editor-workflows`
- Findings below come from reading the code and running checks. The Windows app was not run.

Do the steps in order, one pull request each. Don't merge and don't change the version.

## Step 1: integrate the candidate

**Problem:** the branch is behind `main` and has no pull request, so CI has not built it.

**Change:** merge current `main` into the branch and open a PR to `main`. Add `node scripts/check-photo-editor.mjs` to `.github/workflows/build-windows.yml`.

**Accept when:**
- The PR is green, including the new check.
- `npm run build` and `node scripts/check-blueprint-editing.mjs` pass.

## Step 2: don't lose work

**Problem:** layers exist only in memory. **Home** unmounts the editor and discards them without asking, and only a flattened image can be saved.

**Change:** save and open a photo project, and guard unsaved changes.

**Files:** `photo-engine.ts`, `photo-editor.tsx`, `check-photo-editor.mjs`. A native save/open dialog also needs `desktop.ts`, `src-tauri/src/editor.rs` and `main.rs`.

**Note:** `PhotoDocument` holds `HTMLImageElement` objects and the object URL is revoked after loading. Keep the original file bytes when an image is loaded, so the project can embed them without re-encoding.

**Accept when:**
1. Open an image, add text, shape, paint and image layers, change blend mode, opacity, adjustments, crop and rotation. Save, go Home, open the file: everything matches.
2. `Ctrl+S` saves the photo project. It does not save the video project.
3. With unsaved changes, **Home**, the window close button, Alt+F4, opening another image and **New canvas** each ask first. Cancel keeps the work.
4. With no changes, or right after saving, none of them ask.
5. Cancelling the save dialog keeps the document marked unsaved.
6. A damaged or newer-format file shows an error and leaves the current document as it was.
7. `check-photo-editor.mjs` round-trips a document with every layer kind.

Items 3 (close button, Alt+F4) and the native dialogs need Windows.

## Step 3: native export for all formats

**Problem:** on desktop only PNG uses the save dialog. JPEG and WebP use a browser download, and `save_photo` rejects anything that isn't PNG.

**Accept when (Windows):**
- PNG, JPEG and WebP each open the save dialog and write a file that opens at full resolution.
- Cancelling shows no "Exported" message.

## Still to verify on Windows

Image import, layer edits, undo/redo, before/after comparison and full-resolution export in WebView2.

## Dependency

Codex's Color workspace and updater are not pushed yet. They may touch `desktop.ts`, `main.rs`, `editor.rs` or the window close path. Codex should list the files it changed before Gemini starts Step 2.
