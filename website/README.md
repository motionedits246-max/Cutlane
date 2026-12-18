# Cutlane website: monochrome preview

A static Cutlane landing page that lives under `website/`. No build or package installation is required. Open `index.html` locally, or publish this directory on a static host. The Windows editor source is outside this directory.

## Design and media

- [InstaBox](https://instabox.sh/) is the reference for the centered black-on-black hero, grayscale palette, compact action row, image-led scroll sections, and interactive object. This preview does not use its source, cube, logos, or copy.
- The original Blender clapperboard is displayed as an eleven-frame transparent WebP sequence. It opens once on normal load, toggles on click or tap, tilts with pointer or arrow keys, and resets with Escape. Reduced motion disables automatic playback and tilt. The model generator is tracked separately under `docs/website-preview/`.
- The existing Cutlane sample images and a screenshot from the actual 0.33.1 editor are reused. The interactive browser timeline is clearly marked as a demo, not a browser port or an uploader.
- Sora, Inter and IBM Plex Mono are self-hosted, with SIL OFL notices under `assets/`. No trackers, third-party scripts or remote fonts.

The download and changelog links are pinned to the verified Cutlane v0.33.1 release on GitHub.

## Moments-inspired website preview

The supplied Moments extension 0.6.0 was inspected as a design reference, not installed or executed. Its violet controls, translucent rims, rounded surfaces, and dark panel palette informed this version. The site uses Cutlane's own markup, assets, and interactions; no code or assets from the extension are included.
