# Cutlane website

A dependency-free landing page for Cutlane. The website lives under `website/` so the Windows editor and its build workflow remain unchanged.

## Preview or host

From the Cutlane repository root, run:

```powershell
git switch website
py -m http.server 4180 --directory website
```

Open http://localhost:4180. On macOS or Linux, use `python3` instead of `py`. For a static host, set its publish directory to `website` and leave the build command empty. Do not publish the whole editor repository as the document root.

The download and notes links are pinned to the real `v0.33.1` Windows release. When updating them, verify the installer filename and tag against GitHub Releases. The web timeline is a local, illustrative demo, not a browser port or an uploader.

## Design and assets

- The composition carries forward a cinematic photo-led first screen and a practical interactive sample, without reusing Moments branding, copy, or source.
- The open-source project’s existing coast art and sample Dolomites photo are reused from `public/art/coast.webp` and `public/demo/dolomites.jpg`. The cover is original artwork made for the landing page, not a photograph of a specific location. The editor screenshot is captured from the actual `0.33.1` app frontend with the demo footage.
- Manrope and IBM Plex Mono are self-hosted, with SIL OFL notices in `assets/`. No analytics, remote fonts, or site dependencies.
- The timeline supports playback, keyboard scrubbing, a grade comparison and easing controls. Reduced motion removes hero pointer motion and nonessential site animation. Playback is opt-in.

## Review checklist

- At desktop and phone widths, follow **Try the timeline**, use the play button, and move the timeline slider to each of the three shots.
- Use Tab to reach the mode selector and Left/Right to switch among modes. In Color, compare Original and Apply grade. In Motion, switch from S-curve to Linear and scrub the first shot.
- With reduced motion enabled, the hero is stationary. Verify the mobile menu opens and closes using Escape, and FAQ items expand using a keyboard.
