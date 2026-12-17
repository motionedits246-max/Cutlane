# XML effect presets

The previous Preset Studio is not part of this build. Open **Media → Presets** in a video editor project.

- **New XML** accepts an XML preset. **Copy AI prompt** copies the complete syntax, ranges, easing behavior and a working example. Fill in the effect description, then paste the XML from your AI. **Save preset** validates and stores the original XML locally.
- **Preview** uses the same viewer as the editor, with a bundled photo or color chart. Play, scrub, or compare against the original. Preview works before saving and never changes the timeline.
- Select one unlocked video or image clip, then **Apply**. This modifies ordinary editable clip properties and keyframes in a single Undo step. Only incoming properties are changed; applying a transform preset replaces keyframes for its named channels. Unrelated properties and source timing stay intact.
- **Download XML** saves a `.cutlane-effect.xml` file. **Import XML** adds a shared file to the local library without applying it. Sharing does not upload the file or include any source media. Separately, the Media Import/Export menus can exchange actual asset bytes in Cutlane Assets XML, or timeline edit lists in FCPXML.

## Format v1

The root is `<cutlane-effect version="1" name="Name">`. It accepts only self-closing `<set>`, `<keyframe>` and `<look>` operations. Example:

```xml
<cutlane-effect version="1" name="Silver push-in">
  <look name="mono"/>
  <set property="exposure" value="6"/>
  <keyframe property="scale" at="0" value="100"/>
  <keyframe property="scale" at="0.6" value="116" easing="ease-out"/>
  <keyframe property="scale" at="1" value="120"/>
</cutlane-effect>
```

Version 1 can animate position, scale, rotation and opacity, set basic color adjustments, and apply a built-in look. Time is relative to the target clip; easing belongs to the segment ending at the key. It does not load custom scripts, URLs, shaders, external entities, or arbitrary visual operations. The editor’s copied AI prompt lists the authoritative supported values.
