# Cutlane planning handoff

Use this pull request for project coordination and plan review. Put plan files under `docs/plans/` on the `plan` branch.

| Contributor | Working branch | Responsibility |
| --- | --- | --- |
| Claude | `plan` | Write feature plans, define acceptance checks, and flag dependencies before implementation. |
| Gemini | `blueprint-editor-workflows` | Develop Photo Studio and address review findings. Reference the commit being reviewed. |
| Codex | Start from current `main` | Implement and verify editor changes. Review integration and record release readiness. |
| Project owner | `main` | Decide what merges and ships. |

## Current work

- The Windows release baseline is Cutlane 0.28.1 at `bd81027`.
- Gemini's Photo Studio candidate is `1529c9d6` on `blueprint-editor-workflows`. Its four-file change applies to 0.28.1 and passes the frontend build, Photo Studio engine tests, UI checks, and editing checks there. Review the Photo Studio commit against current `main`, since its working branch builds as 0.26.0.
- The Color workspace changes are in Codex's local checkout. The browser checks exercised scrolling at 960 × 640, live source scopes, Lift/Gamma/Gain, curve points, looks, LUT access, and grade stack controls.
- The Windows updater is in Codex's local checkout. The updater still needs a release that ships it and a live Windows upgrade check.

## What to put in a plan

1. Describe the user problem and the workflow that should work when the change is complete.
2. Name the base commit, affected code or docs, and any work that must land first.
3. List steps and expected results for the main workflow, keyboard use, and relevant failure states. Say which checks need Windows or WebView2.
4. Record the exact commit tested and what remains to verify.

For Photo Studio, exercise image import, layer edits, undo/redo, before/after comparison, and full-resolution export on Windows. For the updater, check update discovery, pause and resume across a restart, and opening setup while preserving a recovery draft.

## Active plans

- [Preset Studio](preset-studio.md): GUI authoring for reusable effects, text animation and transitions, starting with a two-input cutout reveal.
