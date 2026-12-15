# Keyframe graphs

Right-click a clip and choose **Keyframe graph**, or click **Open keyframe graph** beside the clip name in Properties. Pick Position X, Position Y, Scale, Rotation, or Opacity. These curves animate the property; they do not change how fast the media plays.

1. Add a key at the playhead. Scrub to another point in the clip, add another key, and change its value. Drag a diamond to edit time and value, or enter those numbers explicitly.
2. Select the diamond at the **end** of the interval. The blue area shows which part will change. If the first authored key is after the clip starts, the clip's base value acts as the starting point for that first interval.
3. Pick from the 15 curve presets, including **Linear**, **Z Curve**, and **Expo In/Out**, or choose **None** to use the clip's interpolation. A card edits only the selected property and interval. Drag the two handles in **Free curve** to make a custom Bézier. Arrow keys adjust a focused handle; Shift + arrow makes a larger adjustment. Name and save a custom preset to reuse it in other projects on this device.
4. Scrub the graph or the Preview slider to inspect the result. Horizontal handle position controls timing; vertical handle position controls progress between the two values. The endpoints stay fixed until you edit the keyframes themselves.

Custom controls and older two-value curves are saved with the project. The property graph, playback preview, and video export evaluate the same easing. Audio and mask controls remain under **Mask and audio curves** and keep their existing workflow.

## Design references

- [CapCut Desktop's easing workflow](https://www.capcut.com/resource/how-to-use-ease-out-in-capcut-keyframes): edit a selected property interval, choose a preset, and adjust Free curve handles where available. Ease Out moves quickly at first and settles gently; moving the final key changes the duration instead.
- [CapCut's playback speed curves](https://www.capcut.com/resource/how-to-do-velocity-on-capcut): a separate tool for changing playback rate, not property easing.
- [W3C CSS Easing Functions Level 1](https://www.w3.org/TR/css-easing-1/#cubic-bezier-easing-functions): input progress is the horizontal coordinate and output progress is the corresponding vertical coordinate. Cutlane keeps time handles ordered. Crossing the progress handles creates a Z-style fast–slow–fast move. Z Curve is a Cutlane preset, not a claim about CapCut’s exact values.
