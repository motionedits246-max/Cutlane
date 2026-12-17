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

## Format v2

Use `<cutlane-effect version="2" kind="…" name="…">` to choose a target. Existing v1 picture presets still work. In **New XML**, choose an example type to load sample XML. The **Copy AI prompt** button includes every supported tag and range.

| Kind | Where it applies | Controls |
| --- | --- | --- |
| `clip` | One unlocked video or image clip | The same settings, keyframes and looks as v1 |
| `text` | One unlocked title clip | Editable position, scale, rotation and opacity keys; optional text replacement and native Typewriter, Letter Pop, Word Slide, Fade In or Pop |
| `audio` | One unlocked audio clip or video clip with sound | Gain, stereo pan, audio-only fades, and built-in Podcast, Radio, Telephone, Cinema, Hall or Fix Phone Mic processing |
| `transition` | Two touching visual clips on the same unlocked video track | Dissolve, Wipe or Push Left using the native cut transition and its duration limits |
| `sound` | The playhead; no clip needs to be selected | Local synthesis of whoosh, impact, riser, chime, click or rumble; an editable WAV appears in Media and on the timeline |

Text, audio and transition changes stay editable and undoable. Text keeps its wording unless a `<text>` value is present. Audio fades fit within the clip and do not change picture opacity; existing non-flat gain automation is protected. Transition durations are rounded and clamped by the native cut engine without changing clip timing. A generated sound's gain stays on the placed clip, not baked into the WAV. Preview does not modify the project. Sample audition and timeline playback approximate the export filters; native export uses the full built-in processing.

```xml
<cutlane-effect version="2" kind="text" name="Title rise">
  <title-animation style="typewriter" speed="1"/>
  <keyframe property="y" at="0" value="12"/>
  <keyframe property="y" at="0.25" value="0" easing="ease-out"/>
</cutlane-effect>
```

```xml
<cutlane-effect version="2" kind="audio" name="Radio dialogue">
  <audio effect="radio" gain="70" pan="0" fade-in="0.2" fade-out="0.5"/>
</cutlane-effect>
```

```xml
<cutlane-effect version="2" kind="transition" name="Quick dissolve">
  <transition style="dissolve" duration="0.4"/>
</cutlane-effect>
```

```xml
<cutlane-effect version="2" kind="sound" name="Soft whoosh">
  <sound kind="whoosh" duration="1.1" gain="80"/>
</cutlane-effect>
```

Sound presets are declarative and do not run Python, access local paths, or make network calls. Music, speech synthesis and arbitrary audio code are outside this XML format.
