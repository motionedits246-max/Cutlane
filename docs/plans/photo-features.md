# Photo editor: 60 features

Written by Claude for Gemini.

`[x]` means the control was found in the code at `68d6152` (`gemini/photo-studio-step2-native`). It does **not** mean it was tested on Windows.

## Rules

- **First finish [`photo-ui.md`](photo-ui.md)** (layout fix, clean UI, animations, pointers). Then start this list.
- Build every unchecked item, in number order unless a dependency says otherwise.
- **Don't start until the current code is merged into `main`** (owner's instruction). Then start a new branch from `main`. Do not add to PRs #8 to #12.
- One pull request per group of up to 5 features. Don't merge and don't change the version.
- Tick a box only after the feature works, `npm run build` and `node scripts/check-photo-editor.mjs` pass, and you have tried it. Add the commit after the item, like `(abc1234)`.
- Each new feature needs undo/redo, must survive save and reopen if it changes the document, and needs a test where the engine can check it.
- Keep old `.clphoto` files opening. If the format changes, raise `formatVersion` and keep version 1 loading.
- Everything runs on the user's PC and must stay usable on a small one.
- If an item can't be done well, leave it unchecked and say why on PR #7.

Suggested dependencies: selections (39, 40) before masks (38); resize (26) before export resize (8).

## Files and canvas

- [x] **PF01** Open PNG, JPEG and WebP images
- [x] **PF02** Drag and drop images and photo projects
- [x] **PF03** New blank canvas
- [ ] **PF04** Custom canvas size, size presets and transparent or coloured background
- [x] **PF05** Save and open layered `.clphoto` projects
- [x] **PF06** Export PNG, JPEG and WebP with a quality setting
- [ ] **PF07** Native Windows save dialog for JPEG and WebP export
- [ ] **PF08** Resize at export by pixels or percent
- [ ] **PF09** Paste an image from the clipboard and copy the result to it
- [ ] **PF10** Autosave and crash recovery for photo projects

## View and history

- [x] **PF11** Undo and redo
- [x] **PF12** History panel with jump to any step
- [x] **PF13** Zoom with buttons and Ctrl+wheel, and reset view
- [x] **PF14** Pan with the Hand tool or Space
- [x] **PF15** Before and after split view
- [x] **PF16** Live RGB and luminance histogram
- [ ] **PF17** Rulers and draggable guides
- [ ] **PF18** Grid and snapping
- [ ] **PF19** Navigator mini-map
- [ ] **PF20** Keyboard shortcut list

## Crop and transform

- [x] **PF21** Crop aspect ratio presets
- [ ] **PF22** Free crop with drag handles
- [x] **PF23** Straighten
- [x] **PF24** Rotate by 90 degrees
- [x] **PF25** Flip horizontally and vertically
- [ ] **PF26** Resize the image with a chosen resampling quality
- [ ] **PF27** Change canvas size from an anchor point
- [ ] **PF28** Perspective correction
- [x] **PF29** Move, scale and rotate layers
- [ ] **PF30** On-canvas transform handles

## Layers and selections

- [x] **PF31** Paint, text, shape and image layers
- [x] **PF32** Show, hide, lock and rename layers
- [x] **PF33** Reorder, duplicate and delete layers
- [x] **PF34** Layer opacity and blend modes
- [ ] **PF35** Drag layers to reorder
- [ ] **PF36** Merge down and flatten
- [ ] **PF37** Layer groups
- [ ] **PF38** Layer masks
- [ ] **PF39** Rectangle, ellipse and lasso selections
- [ ] **PF40** Magic wand selection

## Painting, retouching, text and shapes

- [x] **PF41** Brush with size, hardness and opacity
- [x] **PF42** Eraser
- [x] **PF43** Eyedropper and colour picker
- [ ] **PF44** Paint bucket fill
- [ ] **PF45** Gradient tool
- [ ] **PF46** Clone stamp
- [ ] **PF47** Healing and spot removal
- [ ] **PF48** Red-eye removal
- [ ] **PF49** Edit text font, weight, alignment, colour and shadow
- [ ] **PF50** Edit shape fill, stroke colour and corner radius

## Adjustments and smart tools

- [x] **PF51** Exposure, contrast, highlights, shadows, whites and blacks
- [x] **PF52** Temperature, tint, vibrance, saturation and hue
- [x] **PF53** One-click presets
- [x] **PF54** Clarity, vignette, grain and blur
- [x] **PF55** Black and white, and invert
- [ ] **PF56** Curves and levels
- [ ] **PF57** Sharpen and noise reduction
- [ ] **PF58** Auto enhance and auto white balance
- [ ] **PF59** Local background removal
- [ ] **PF60** Batch apply a preset and export many photos
