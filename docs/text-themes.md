# Creative text and caption themes

- **Titles:** Select an unlocked text clip, then open **Media → Presets → Text themes**. Paste HTML/CSS or Cutlane theme XML, preview it, and apply. Or type new title text and add a clip at the playhead. Colors are editable character styles; motion is ordinary transform/opacity keyframes.
- **Captions:** Choose **Media → Captions → Caption themes**. Try one of seven built-in looks, or open the code editor. Apply to all unlocked captions or only selected captions. **Use for new auto captions** styles the next generated set without changing the transcription engine. A caption theme cannot change any caption text, start/end, or word timestamps. Locked captions are not changed.
- **Settings → XML Guide:** Copy runnable examples or a prompt describing the supported format. A theme can be saved locally, shared as HTML or XML code, or imported from file. Normal SRT/VTT exports contain transcript and timing, not video theme styling.

```html
<style>
.caption { font-family: sans-serif; font-size: 6%; background-color: #151e31; }
.words { -cutlane-word-colors: #79ebd2 #fff2bd #ffffff; }
@keyframes appear {
  0% { opacity: 0; transform: translateY(4%); animation-timing-function: ease-out; }
  25% { opacity: 1; transform: translateY(0%); }
  100% { opacity: 1; transform: translateY(0%); }
}
</style>
<div class="caption"><span class="words">{{text}}</span></div>
```

Use one `div`, optional `span`/`br`, and one `{{text}}`. Caption code must preserve the text exactly; titles may include literal accents and labels. Colors use hex. The root supports font family (sans-serif/serif/monospace), font size as 3%–20% of frame height, alignment and background. Span colors may use `-cutlane-decoration` (fill, stroke, shadow, glow, gradient), `-cutlane-accent`, or a `-cutlane-word-colors` palette of two to six hex colors. Use one optional top-level CSS `@keyframes` block, with 2–16 unique percentage points including 0% and 100%. Specify the same animated channels at each point: translate/translateX/translateY in canvas percentages, uniform scale, rotation in degrees and/or opacity (0–1). Easing can be specified per segment. Animation fits the clip duration; no CSS runtime is used.

For XML, wrap the same HTML in `<cutlane-text-theme version="1"><![CDATA[ … ]]></cutlane-text-theme>`. This is not the `cutlane-effect` XML format. Cutlane parses styles as data; it does not run a web page, scripts or embedded fonts, or fetch fonts, images or other URLs. Maximum input is 16 KiB.
