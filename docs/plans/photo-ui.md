# Photo Studio UI, motion and cursor plan

Written by Claude for Gemini. **Do this before the 60-feature list.**

The owner rejected the 0.29.0 Photo Studio screen. It must be clean, easy for a first-time user, and feel better to use than a pro editor. Use our own design and icons; don't copy another product's.

## Step 1: fix the broken layout (urgent, its own PR)

**Cause (reproduced):** `src/styles.css` still has the old editor's rules, from `.photo-workspace {` to `.photo-transform button[aria-pressed="true"]`. Its two-column `.photo-body` overrides the new three columns, so the tool rail takes the canvas space and the inspector wraps underneath.

**Fix (tried in a browser):**
1. Delete that block from `src/styles.css`. Only `photo-editor.tsx` uses these classes.
2. In `photo-editor.css` add:
   `.photo-workspace { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }`
3. The removed block also reset the inspector's `fieldset`. Add `.photo-inspector fieldset { padding: 0; border: 0; margin: 0; }`.
4. Check the other removed rules (compare bar, transform buttons, import box) still look right.

**Accept when:** rail on the left (48px), canvas in the middle, inspector on the right, no page scroll, with and without an image, at 1366x768 and 1024x640.

## Step 2: clean layout

- **Canvas first.** It gets all free space; an opened image fits the view with an even margin.
- **Top bar**, three groups: left (Home, file name, unsaved dot), middle (undo, redo, zoom, compare), right (New, Open, Save, Export). One primary button: Export. One "Open" menu instead of two Open buttons.
- **Options bar** under the top bar showing only the active tool's settings (size, hardness, font and so on). No sliders squeezed into the file bar.
- **Tool rail:** grouped with separators; tooltip with name and shortcut on every tool; clear active state.
- **Right panel:** resizable 260-380px; tabs Adjust, Layers, History; collapsible sections; double-click a slider to reset it; a reset button per section.
- **Empty state:** one centred card: open, drop, or new canvas.
- **Style:** one set of tokens for colour, a 4px spacing grid, two radii, 12-13px text with readable contrast. Keyboard focus always visible.

## Step 3: animations

| What | Motion | Time |
| --- | --- | --- |
| Tab switch (Adjust/Layers/History, and main app tabs) | indicator slides; content fades and moves 8px in the direction of travel | 180ms |
| Section open/close | height and fade | 160ms |
| Menus, tooltips, dialogs | fade and scale from 0.97 | 120-180ms |
| Buttons and tools | hover colour, press scale 0.96 | 90ms |
| Tool options bar change | cross-fade | 120ms |
| Layer add, remove, reorder | slide into place | 180ms |

- Easing `cubic-bezier(.2,.8,.2,1)`. Animate only `transform` and `opacity` where possible, for small PCs.
- Never animate the canvas while painting, dragging or moving a slider. Never make the user wait for an animation.
- Turn motion off under `prefers-reduced-motion`, and add **Settings > Appearance > Animations: on/off**.

## Step 4: custom mouse pointer with themes (whole app)

- **Settings > Appearance > Mouse pointer:** System, Cutlane, High contrast, Neon. Plus size: normal or large. Apply at once and remember after restart.
- Draw our own SVG or PNG pointers (32px, large 48px) with a correct hot spot. Use CSS `cursor: url(...) x y, fallback`, not a fake element that follows the mouse (it lags).
- Cover: arrow, hand, grab, grabbing, text, crosshair, resize, not-allowed, busy.
- Brush and eraser: show a circle the real size of the brush, at any zoom.
- "System" must look exactly like today. Video timeline drag and trim cursors must keep working.

## Rules

- One PR per step to `main`, in this order. Don't merge and don't change the version.
- Each PR includes screenshots at 1366x768 and 1024x640, empty and with an image (a short screen recording for steps 3 and 4).
- `npm run build`, all photo and UI check scripts and the Windows run pass.
- Add a check that fails if the Photo Studio columns are wrong, so this can't ship again.
- The owner approves the look from the screenshots before a merge.
- Then continue with the unchecked items in `photo-features.md`.
