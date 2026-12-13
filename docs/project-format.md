# Cutlane project format

A `.cutlane` project is a UTF-8 JSON document. The current format is version 1. Cutlane writes an indented document with one property per line for code review and diffs. It reads compact files written by earlier versions.

| Property | Value |
| --- | --- |
| `version` | Format version. Current value is `1`. |
| `name` | Project display name. |
| `reviewStatus` | Optional project status, `draft`, `inReview`, or `approved`. An omitted value opens as Draft. |
| `width`, `height` | Even canvas dimensions in pixels from 240 to 3840. |
| `fps` | Integer composition frame rate from 15 to 60. |
| `assets` | Source media catalog referenced by clip IDs. |
| `tracks`, `clips` | Ordered tracks and clip placements for the main timeline. |
| `textStyles` | Optional named appearance definitions shared by title and caption clips. |
| `audioMix` | Optional role-bus and master settings, dialogue ducking and audio cut smoothing. |
| `sequences` | Optional list of additional timelines, each with its own ID, name, tracks, clips and markers. A timeline may specify `canvas: { width, height }` to override the project dimensions in the editor and when exported directly. |
| `markers`, `rangeIn`, `rangeOut` | Optional markers and work range for the main timeline. |
| `bins`, `automationEdits` | Optional media bins and recorded automation edits. |
| `history` | Optional saved undo and redo data. Preserve the field when editing an existing file externally. |

An asset has an `id`, `name`, `kind` (`video`, `audio`, or `image`), `path`, `duration`, `width`, `height`, and an `audio` flag. Optional fields store proxies, thumbnails, metadata, media-bin assignments and named `sourceRanges`. A shot saved from scene detection has an `initialRange` with source `start` and `end` in seconds. Placing the shot uses that range and the original media file. Source paths can be absolute or relative to the project under `Media/`. Use Collect project to create a portable copy with its media.

An asset’s optional `transcript` stores recognized text with source-relative `start` and `end` times. The timeline index maps these times through each clip’s in-point and playback rate. The optional `optimized` path points to an all-intra preview transcode. Collected projects carry the original source and can regenerate the preview copy.

Full source speech indexes can also store `transcriptWords` with source-relative word timings and a `speechIndexed` flag. Source speech search jumps to the word timing when available.

A plain title’s optional `textVisual.autoFit` stores `width` and `height` percentages of the canvas. The preview and desktop title renderer wrap the text and fit it to those bounds. A grade on an effect clip applies to the picture underneath that clip for its timeline span.

A title’s optional `textStyleId` links to a named style. The editor also writes the resolved appearance onto the clip for rendering. An effect clip’s optional `letterbox` specifies a 2.39 or 1.85 target aspect and a fade duration in seconds.

Captured media assets can store `recordingKind` (`microphone`, `webcam`, or `screen`) for the take picker. Built-in sound and music assets can store `stockSound` for reuse. Both use ordinary source file paths, so Collect project copies them with the rest of the media. A transition with `whoosh: true` plays the built-in audio effect at its boundary and routes it to the effects bus.

A marker’s optional `kind` is `beat` or `bar` for markers created from an audio tempo grid.

A track has an `id`, `name`, and `kind` (`video`, `audio`, `text`, or `effect`). It stores `muted`, `hidden`, `locked`, and optional `solo`, `height`, `audioRole` and `ripple` settings. Visual tracks earlier in the array composite above later tracks.

A clip has an `id`, `trackId`, a `label`, and an `assetId` when linked to media. `start` is its timeline position, `source` is its media in-point, and `length` is its timeline duration. Times use seconds. `rate` scales source time, so a two-second clip at `2` uses four seconds of source. Scalar transform and audio fields define defaults. `keys` contains timestamped transform keys relative to clip start. `transition` refers to another clip on the same track, and `compound` stores a nested timeline. Marker comments and their resolved status travel with the project.

A transform key can store `curves` for any of its keyed channels. For example, `"curves": {"x": [0.1, 0.7]}` sets the easing leading into that key. The pair gives the normalized vertical positions of the two Bézier handles. Their time positions sit one third and two thirds into the interval.

`templateSlot` marks a clip as a replaceable footage slot and stores its `name`. An empty slot has no `assetId`. `fit: "blur"` keeps the image fitted in front of a blurred, zoomed copy. `sourceCrop` stores normalized `horizontal` and `vertical` fractions removed from each edge of the source before framing.

An optional `audioStrip` on a clip or track stores `gain` as a percent, `pan` from `-100` to `100`, channel routing and processing settings. The role buses and master reuse the same strip settings. A clip’s `audioAutomation` stores `gain` and `pan` arrays of `{ "at": seconds, "value": number }` points. Point times are relative to the start of the clip and values interpolate linearly.

The full frontend model is in [model.ts](../src/model.ts). The native reader and its validation rules are in [media.rs](../src-tauri/src/media.rs) and [project_file.rs](../src-tauri/src/project_file.rs). Preset-specific records use their matching catalog schemas.

## Headless rendering

From a checkout on Windows with Rust and FFmpeg installed, build the console executable and render a project.

```powershell
cargo build --locked --release --manifest-path .\cli\Cargo.toml
.\cli\target\release\cutlane-render.exe render .\Edit.cutlane .\Review.mp4
.\cli\target\release\cutlane-render.exe batch .\jobs.json
```

A batch runs in order. Relative paths resolve from the manifest’s folder. Use `timeline` to select a named timeline by name or ID. Existing files are protected unless a job sets `overwrite` to `true`.

```json
{
  "jobs": [
    {
      "project": "Edit.cutlane",
      "output": "Review.mov",
      "timeline": "Rough cut",
      "format": "prores",
      "quality": "high",
      "range": { "start": 2, "end": 8 },
      "extras": {
        "chapters": true,
        "review": { "timecode": true, "watermark": "Client review" }
      }
    },
    {
      "project": "Edit v2.cutlane",
      "output": "Final audio.wav",
      "format": "wav"
    }
  ]
}
```

The CLI uses Cutlane’s FFmpeg renderer. Timelines with browser-rendered effects or title frames need the desktop export workflow.

Set a batch job’s `format` to `prores4444` or `webmalpha` to deliver a video with transparency. The optional `extras.loudnessLufs` sets an integrated audio loudness target for the exported range.

To render different versions of one template, repeat its project path in the manifest. Set `slots` to a map of footage slot names to paths and `texts` to a map of title or caption labels to replacement text. Use a clip ID when labels repeat. `maxSizeBytes` sets a per-file cap for bitrate-based video formats. For example, this job fills the three slots in the Podcast clip template.

```json
{
  "jobs": [
    {
      "project": "Podcast.cutlane",
      "output": "Episode 03.mp4",
      "slots": {
        "Host camera": "episode-03-host.mp4",
        "Guest camera": "episode-03-guest.mp4",
        "Closing shot": "closing.png"
      },
      "texts": { "Opening title": "Episode 03" },
      "extras": { "maxSizeBytes": 25000000 }
    }
  ]
}
```
