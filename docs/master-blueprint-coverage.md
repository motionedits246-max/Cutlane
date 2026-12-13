# Cutlane master blueprint coverage

Scope is the 407 numbered requirements in *Pro Video Editor — Master Feature Blueprint*, audited against the current source. See the [Cutlane 0.28.0 release notes](releases/0.28.0.md) for the Windows installer. The downloadable preset catalog has its own count.

| Implemented | Partial | Open | Unverified | Total |
| ---: | ---: | ---: | ---: | ---: |
| 305 | 17 | 85 | 0 | 407 |

Implemented rows have a working editor path identified. Partial rows have a remaining software requirement. Device checks still due for implemented workflows are recorded in their evidence. Open rows have no matching workflow identified. Unverified rows need a closer review of the source or preset coverage.

| Blueprint range | Implemented | Partial | Open | Total |
| --- | ---: | ---: | ---: | ---: |
| F001–F250 | 250 | 0 | 0 | 250 |
| F251–F300 | 50 | 0 | 0 | 50 |
| F301–F407 | 5 | 17 | 85 | 107 |

The [AI Assist](#ai-assist) tools use local speech indexing to build transcript rough cuts, recaps and captioned portrait shorts.

## Progress through F300

| Implemented | Partial | Open | Total |
| ---: | ---: | ---: | ---: |
| 300 | 0 | 0 | 300 |

The tables below record every numbered feature, including device checks that remain.

To find footage by description, start [Ollama](https://ollama.com/) and install the `moondream` and `all-minilm` models. Open **Find footage by description**, index your sources, then search in natural language. The index saves with the project. CPU indexing can take tens of seconds per sampled frame.

To translate captions, start [LibreTranslate](https://docs.libretranslate.com/guides/installation/) on this PC with the language packs you want. Open **Translate captions**, load the language list, and choose whether to stack the translated text below the original. The translation preserves cue timing.

To dub dialogue on Windows, translate or import a single-language caption set, select the cues, and open **Dub captions** from the command palette. Choose an installed desktop voice in the captions’ language. Cutlane generates an editable audio clip per cue on a new dialogue track. It preserves the original dialogue and captions. Select the original dialogue track separately if you want to mute it. Windows voice output still needs a live check.

To add object and framing tags, open **Scan media for smart bins** and enable the local Ollama option with the moondream model installed. Review the suggested tags before saving. Find them under **More media filters → Smart bin**. Basic scanning remains available without Ollama.

Use **Tag and find people** to attach names to an imported picture source or one of its saved shots. Search by name and open a match in the Source viewer. A saved-shot match jumps to the shot’s start.

The **Speech language and caption dictionary** command can use a local copy of [whisper.cpp](https://github.com/ggml-org/whisper.cpp/releases). Unzip the Windows CPU build, select `whisper-cli.exe` and a multilingual GGML model such as `ggml-base.bin`, then choose **Whisper · detect language** or **Whisper · mixed languages**. Keep the model and executable in their selected locations. Windows speech remains available with no extra installation.

To run the vision workflows on Windows, select a short picture clip and use **Correct eye contact**, **Automatically blur faces**, **Automatically blur screens**, **Automatically blur license plates**, **Follow the speaker in 9:16**, **Click to mask and track a subject** or **Inpaint an object or person** in the command palette. Preview results before exporting. Face matches are suggestions and need editorial confirmation. The first inpaint downloads about 199 MB. Other model downloads are smaller and are cached for offline use.

The optional models come from [MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision), [OpenCV Zoo](https://github.com/opencv/opencv_zoo), and [LaMa](https://huggingface.co/edgetools/lama). Cutlane verifies the model downloads by checksum. Source frames, face signatures and generated repair pixels stay on the computer. The tests exercise actual model inference in Chromium. Windows installer and Windows speech checks are separate.

## Foundation

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F001 | Unlimited undo and redo | Implemented | Saved project and recovery files keep edit history. |
| F002 | New-project presets | Implemented | Aspect ratio presets and match first clip. |
| F003 | Auto-save and crash recovery | Implemented | Background draft with restore on startup. |
| F004 | Version backups | Implemented | Named, timestamped snapshots. Open as copy or restore. |
| F005 | Save, Save As and Duplicate | Implemented | Save, Save As and Save a project copy. |
| F006 | Recent-projects launcher | Implemented | Thumbnails, last opened and pinned projects. |
| F007 | Missing-media detection and relink | Implemented | Detect offline files and relink individually or by a unique filename and byte-size match in a folder. |
| F008 | Collect project | Implemented | Collect project with media rewrites paths into a portable folder. |
| F009 | Non-destructive editing | Implemented | Timeline edits reference the original files. |
| F010 | Drag-and-drop import | Implemented | Desktop file and folder drops support multiple paths. |
| F011 | Wide format support | Implemented | Automatic preview copies support legacy containers and codecs. FFmpeg checks cover all twelve named formats. The full WebView2 playback matrix remains a Windows device check. |
| F012 | Phone-footage fix | Implemented | Synthetic variable-frame-rate footage stays in sync through a source trim and constant-frame-rate export. The test compares the visible flash and decoded audio onset. |
| F013 | Media bin | Implemented | List and thumbnail views with nested project bins. |
| F014 | Hover-scrub | Implemented | Hover and move over a video thumbnail to scrub its source or proxy. |
| F015 | Search and filter | Implemented | Name, type, duration, added date and resolution filters. |
| F016 | Metadata panel | Implemented | Desktop probing supplies codec, dimensions, frame rate, duration, audio channels and bytes. |
| F017 | Ratings, labels and favorites | Implemented | Ratings, labels and a favorites filter. |
| F018 | Image and GIF import | Implemented | Still images use the configurable default duration. Transparent PNG and WebP import as stills. Animated GIFs get a timed preview proxy and export from the original. |
| F019 | Audio import with waveform | Implemented | Audio waveform thumbnails. |
| F020 | Safe card and phone import | Implemented | Mounted card and drive import verifies SHA-256 and skips duplicate media. Direct MTP import uses Windows Portable Devices and verifies two reads against the saved file. Physical phone testing is pending. |
| F021 | Built-in recorder | Implemented | Microphone, webcam and screen capture save to the bin or timeline. Virtual microphone, webcam and screen recording passed with readable media. Real input devices and the Windows screen-sharing picker remain device checks. |
| F022 | Transport controls | Implemented | Space toggles playback. J/K/L rewinds, pauses and plays at up to 8×. |
| F023 | Frame stepping | Implemented | Frame, one-second, five-second and cut navigation. |
| F024 | Timecode display | Implemented | Editable timecode in the program viewer. |
| F025 | Loop playback | Implemented | Loop the marked range or the selected clips when there is no marked range. |
| F026 | Source and program viewers | Implemented | Open media in the Source tab, then use Side-by-side viewers to show Source and Timeline together. Resize them by dragging the divider or using its arrow keys. |
| F027 | Viewer zoom | Implemented | Fit, fill, scrollable 100% and 200% zoom, and fullscreen. |
| F028 | Guides | Implemented | Grid and title-safe overlays, plus distinct composition guides for Shorts, Reels and TikTok. |
| F029 | Playback quality selector | Implemented | Full, Half and Quarter resolution with a live dropped-video-frame counter, docked beside the program timecode. |
| F030 | Audio meters and scrub | Implemented | Left and right dBFS peak meters read the Web Audio program bus. Scrubbing still plays audio. An estimate is labeled when the meter falls back to source analysis. |
| F031 | Transparency view | Implemented | Checkerboard and custom preview backgrounds. |
| F032 | Multi-track timeline | Implemented | No fixed track count. |
| F033 | Insert and overwrite | Implemented | Use comma or period in the Source viewer to insert or overwrite its range on the target track. |
| F034 | Split at playhead | Implemented | Split selection or all unlocked tracks at the playhead. |
| F035 | Trim by dragging | Implemented | Drag either clip edge with timing feedback. |
| F036 | Delete and ripple delete | Implemented | Delete or ripple delete. |
| F037 | Magnetic snapping | Implemented | Timeline snap and a temporary drag bypass. |
| F038 | Keyboard nudge | Implemented | Move or trim either edge by one or ten frames. |
| F039 | Multi-select | Implemented | Shift/Ctrl-click, Alt-drag marquee on empty timeline space and select forward from the playhead. |
| F040 | Copy, cut, paste, duplicate | Implemented | Cut, copy, paste and duplicate clips. Clipboard transfers referenced assets between open projects. |
| F041 | Link and group | Implemented | Link and unlink selected clips. Detached and patched audio starts linked to picture. Linked clips move, nudge, split and delete together. |
| F042 | Track controls | Implemented | Lock, mute, hide and solo individual tracks. |
| F043 | Timeline zoom | Implemented | Timeline zoom, fit and individually adjustable track heights. |
| F044 | Markers and ranges | Implemented | Colored markers and In / Out range. |
| F045 | Cross-dissolve by drag | Implemented | Adjacent clips accept drag-and-drop transitions with editable duration. |
| F046 | Constant speed and reverse | Implemented | Set constant playback speed, reverse audio and video in bounded chunks, and restore forward playback for matching source ranges. |
| F047 | Freeze frame | Implemented | Read the selected source frame into a still and insert an adjustable hold into the clip's track. |
| F048 | Basic transform | Implemented | Clip x/y, scale, rotation, flip and canvas positioning. |
| F049 | Crop and fit | Implemented | Crop, fit, fill or stretch in program preview and export. |
| F050 | Opacity | Implemented | Opacity and fades. |
| F051 | Basic titles | Implemented | Title inspector exposes font family, size, color, left/center/right alignment and a colored background box. Native title export covers these settings. |
| F052 | Basic audio | Implemented | Per-clip gain, draggable audio fade handles and mute. |
| F053 | Detach audio | Implemented | Detach picture audio to an editable track or extract the isolated source range to WAV. |
| F054 | Voice-over recording | Implemented | Microphone recording with countdown and automatic insertion at the playhead. |
| F055 | Basic color correction | Implemented | Clip brightness, contrast, saturation, temperature and tint controls render in preview and export. The native test verifies tinted pixels. |
| F056 | One-click export presets | Implemented | YouTube HD/4K, vertical and square delivery sizes in the Export resolution menu. |
| F057 | Format and codec choice | Implemented | Export MP4 H.264 and H.265, WebM VP9, GIF, MP3 and WAV. The bundled Windows media tools include software H.265 via Kvazaar. The delivery test probes each output to check its codecs. |
| F058 | Resolution, frame rate and quality | Implemented | Preset and custom dimensions, output frame rate, quality levels and optional video bitrate. |
| F059 | Export range | Implemented | Whole timeline, marked range or selected clips. |
| F060 | Hardware encoding with fallback | Implemented | Hardware encoders are tried before compatible software encoders. A native test forces NVENC to fail and verifies the software output. Successful GPU export remains a device check. |
| F061 | Background export | Implemented | Background export shows progress and estimated time remaining, supports cancellation and keeps the timeline editable. |
| F062 | Still-frame export | Implemented | PNG and JPEG at the playhead through Export. |
| F063 | Size estimate and finish actions | Implemented | Jobs estimates output size, opens the file or its folder, and plays a completed export inside the editor. A compatibility copy handles unsupported playback codecs. The sharing tools copy the file or open a review link. |
| F064 | Core shortcuts | Implemented | Editable shortcuts and current tooltip hints cover project creation, opening, saving, importing, exporting, playback and core timeline editing. |
| F065 | Context menus | Implemented | Right-click actions for clips, track headers, timeline markers and media-bin entries. |
| F066 | Dark theme with scalable UI | Implemented | Persistent interface scale control and high-contrast colors. |
| F067 | Dockable panels | Implemented | Reorder and resize media, preview and properties panels, resize the timeline, and save or restore named workspace layouts. |
| F068 | Preferences | Implemented | Saves default still and title durations, cache location, autosave delay and English or Hindi. Core workspace navigation and preference labels use the chosen language. |
| F069 | First-run tutorial | Implemented | Editable sample project with guided seek, split and undo actions and shortcut hints. |
| F070 | Localization | Implemented | Editor and tool labels are extracted into an editable language template. Local language packs can be imported and set to either reading direction. Built-in English, Hindi and Arabic remain available. Timeline coordinates keep their orientation in RTL. |
| F071 | Status bar | Implemented | Status bar shows save state, measured local cache size and progress for the active background task. |
| F072 | Accessibility basics | Implemented | Full keyboard paths across the workspace, timeline, source viewer, library, inspector and dialogs. Includes keyboard seeking and resizing, clip context actions with focus restoration, graphical edit controls, high contrast and interface scaling. Physical screen-reader and display checks are still due. |

## Speed Layer

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F073 | Command palette | Implemented | Ctrl+K searches tools, shortcuts, catalog and custom presets, clips, markers, timelines, and settings. Search can focus individual settings, including in the Arabic interface. |
| F074 | Quick-cut while playing | Implemented | Split uses the live playback clock and snaps to the timeline frame. The keyboard workflow was tested during playback. |
| F075 | Smart ripple | Implemented | Ripple deletion and drag trims respect track-level opt-outs and leave other tracks untouched. |
| F076 | Batch apply | Implemented | Batch looks, effects, speed, motion, text presets and visual or editorial cuts across eligible unlocked selections. Editorial cuts use the same checks for source handles and beats as individual cuts. |
| F077 | Paste attributes | Implemented | Copy and paste selected attribute categories. |
| F078 | Favorites bar | Implemented | Pin ten presets across the catalog and apply them with the 1–0 keys. |
| F079 | Recent and most-used lists | Implemented | Recently used and most-used sorting covers fonts as well as effect, transition and preset libraries. |
| F080 | Smart selection | Implemented | Select clips by source, effect, title or duration. Highlight all empty timeline ranges and close eligible gaps together while preserving locked clips. |
| F081 | Source-range drag | Implemented | Mark In and Out in the Source viewer, then drag the range to a track. Comma and period insert or overwrite that range at the timeline playhead. |
| F082 | Drag-to-replace | Implemented | Alt-drag to replace a clip’s source while preserving its edits. |
| F083 | Adjustment layers | Implemented | Adjustment layers affect composite image beneath them. |
| F084 | Compound clips | Implemented | Editable compounds. |
| F085 | Timeline search | Implemented | Search clips, effects, marker names and comments, captions and saved source transcripts. Jump to the matching timeline position. |
| F086 | Tidy timeline | Implemented | Tidy timelines or align selected audio takes against picture and tidy in one edit. Respects locked tracks and occupied ranges. |
| F087 | One-click animation presets | Implemented | Apply Pop, Slide, Bounce, Spin, Zoom, Fade and Wiggle to selected picture, title and shape clips. In, out and looping modes produce editable keyframes. |
| F088 | Strength and Speed sliders | Implemented | Clip and title animation presets expose strength and speed sliders and editable strength curves. Saved legacy fades and zooms use those controls directly. Legacy title animations generated as transform keys also expose strength, speed, pose anchoring and individual keyframe editing. |
| F089 | Text animation presets | Implemented | Text-animation presets with character, word and line variants. |
| F090 | Hover preview | Implemented | Hover or focus ready titles, effects, filters, animations and visual transitions to see them in the project viewer without changing the timeline. |
| F091 | Speed-ramp presets | Implemented | Hero moment, bullet time, montage pulse and flash in/out can align to beat markers. Each preset preserves the source range and cut duration in an editable compound. |
| F092 | Punch-in zoom presets | Implemented | Subtle push-in, 1.3× snap zoom and slow zoom with automatic easing. The snap zoom has an editable shortcut. |
| F093 | Camera-shake and handheld presets | Implemented | Light, medium and heavy shake hits and handheld motion, with motion blur that follows the movement. |
| F094 | Hit effects | Implemented | Shake, flash and glitch hit presets snap to nearby markers or detected beats when timeline snapping is enabled. |
| F095 | Motion-path presets | Implemented | Swoop, orbit, drift and parallax commands apply to visual clips. Automatic Ken Burns uses alternating directions for selected stills. |
| F096 | Reveal and wipe presets | Implemented | Circle, diagonal, brush and ink transitions render with both shots visible during the reveal. |
| F097 | Animated backgrounds | Implemented | Insert looping gradients, film grain, bokeh and particle backgrounds with editable loop duration and color. |
| F098 | Save as preset | Implemented | Capture a clip’s animations, keyframes, look and effect stack in My clip presets. Reattach media maps in the target project. |
| F099 | Transition packs | Implemented | Visual transition packs preview in the catalog and on a selected shared cut in the project viewer. Hover a ready transition to see a sample frame. |
| F100 | One-key transition | Implemented | T applies the current favorite transition or cross dissolve. Ctrl+T cycles through downloaded favorites. |
| F101 | Transition to all cuts | Implemented | Apply a visual transition or a random set across selected cuts. Legacy overlaps keep their original cut length and timing. |
| F102 | Effect preset packs | Implemented | Downloadable effect packs and timeline effect stacks. |
| F103 | Look library | Implemented | Live look thumbnails sample the selected clip at the playhead. Hover, apply, set intensity and import a custom .cube. |
| F104 | Cinematic bars | Implemented | Timeline overlay clips for animated 2.39:1 and 1.85:1 bars. Opening and closing are adjustable and tested in exported frames. |
| F105 | Blurred-background fill | Implemented | Fit with blurred background fills unused canvas space in editor preview and native export. |
| F106 | Frame and device presets | Implemented | Phone, tablet and monitor overlays have transparent screens, editable bezels, shadows and corner radii. |
| F107 | Split-screen and layout templates | Implemented | Two-up, three-up, four-way grid, reaction and talking-head layouts arrange clips into editable timeline cells. Native export checks cell boundaries. |
| F108 | Recipes | Implemented | One-click finishing recipes apply a look and animated film grain to selected clips, merge letterbox spans, and place editable whooshes on an independent audio track. |
| F109 | Macro sliders | Implemented | Expose selected opacity, contrast, saturation and motion-strength sliders when saving a visual preset. |
| F110 | Preset library | Implemented | Catalog categories, shared favorites, optional catalog tags, editable personal tags and search. My clip presets supports the same organization. |
| F111 | Preset import and export | Implemented | Download and import versioned clip preset files without exporting the original footage. |
| F112 | Before-and-after toggle | Implemented | The project viewer toggles before and after the latest preset edit while keeping the applied edit on the timeline. Photo also has its own comparison. |
| F113 | Caption style presets | Implemented | Caption style preset recipes. |
| F114 | Lower-third templates | Implemented | Lower-third title presets. |
| F115 | Title templates | Implemented | Editable title preset layouts. |
| F116 | Intro, outro and logo-reveal templates | Implemented | Branded intro, outro and logo-reveal templates use the project's saved logo, palette and typeface. Each layer remains editable. |
| F117 | End-screen and call-to-action templates | Implemented | Editable subscribe, follow, like and link-in-bio end screens with animated entrances and exits. |
| F118 | Sticker, emoji and GIF libraries | Implemented | Searchable sticker library offers animated vector stickers, emoji, bundled GIFs and imported GIFs. Items can be clicked or dragged directly to the timeline. |
| F119 | Callout and annotation pack | Implemented | Insert arrows, circles, highlight boxes, underline draws, progress bars and pointers. Pin a pointer to a tracked point using the Motion inspector. |
| F120 | Brand kit | Implemented | Save and reuse a desktop brand kit with a logo, palette, typeface, caption style and watermark. Branded intro, outro and logo reveal use the kit. |
| F121 | Project templates | Implemented | New Project opens editable Podcast clip, 15-second ad, Vlog and Tutorial timelines with named tracks and footage slots. |
| F122 | Template slots | Implemented | Drop footage into a template slot and keep its placement, length, keyframes and surrounding captions. |
| F123 | Batch variants | Implemented | The CLI batch manifest fills named footage slots and replaces named titles and captions per output using the same saved template. |
| F124 | Auto-fit text | Implemented | Plain titles and captions can use a measured, resizable text box. Long tokens wrap and the font scales to the available height in preview and desktop export. |
| F125 | Safe-zone-aware placement | Implemented | Project templates can place titles and captions inside the same TikTok, Reels or Shorts safe areas shown in the viewer. |
| F126 | Smart aspect refit | Implemented | Refit the whole project to 16:9, 9:16 or 1:1. Nested titles resize and stay in the new safe area. Cropped template slots can switch to blurred fill. |
| F127 | One-click voice fix | Implemented | Fix Voice combines spectral denoise, EQ, compression and de-essing with adjustable strength in the Audio inspector. |
| F128 | Loudness target | Implemented | Choose −14, −16 or −23 LUFS in Export. The native renderer normalizes the selected delivery range. |
| F129 | Auto-duck | Implemented | Dialogue drives music ducking with adjustable depth and recovery time. Export uses the processed dialogue bus as the sidechain. |
| F130 | Sound-effects library | Implemented | Preview and search original offline whooshes, hits, risers and UI sounds by mood or type. Drag them onto the timeline or a cut or add at the playhead. |
| F131 | Music library with fit-to-length | Implemented | Filter original background music by mood and genre. Fit a backing track to a timeline up to 30 minutes with a resolved ending. |
| F132 | Beat markers | Implemented | Estimate tempo from source onsets, adjust tempo, meter and phase, and place editable beat and bar markers. Clip edges and transform keys snap to these markers. |
| F133 | SFX on transitions | Implemented | New slide and whip cuts add a synchronized whoosh by default in preview and export. Toggle it in Transition settings. Effects stems include the sound. |
| F134 | Audio presets | Implemented | Podcast, Radio, Telephone, Cinema, Hall and Fix Phone Mic presets for clips and mixer strips. |
| F135 | Click-free edits | Implemented | Smooth Audio Cuts applies 5 ms crossfades when adjacent clips have source handles and short anti-click fades otherwise. |
| F136 | Multi-ratio export | Implemented | 16:9, 9:16 and 1:1 from one batch. |
| F137 | Platform presets with warnings | Implemented | Shorts, Reels and TikTok presets set delivery format, size, frame rate and audio target. Export checks duration, frame geometry, estimated size or size limit, and audio loudness. |
| F138 | Export queue | Implemented | Reserve destinations and queue, reorder or remove single exports during the current editor session. |
| F139 | Target file size | Implemented | Calculate the bitrate from the file-size limit and duration, retry oversized output and verify the final file size before saving. |
| F140 | Direct publish | Implemented | Exported MP4 can be sent to YouTube, TikTok, Instagram, X and LinkedIn with title and description. YouTube accepts a platform schedule. The other providers use the local publishing queue while Cutlane is open. Provider uploads and metadata passed local protocol fixtures. Live account verification requires authorized provider credentials. |
| F141 | Thumbnail maker | Implemented | Build a thumbnail from the picture at the playhead, add a headline and sticker, and queue three distinct PNG layouts. |
| F142 | Loop exports | Implemented | Looping GIF, WebP and APNG. Render short MP4 loops from In / Out. |
| F143 | Chapter list from markers | Implemented | Copy a chapter list from timeline markers. |
| F144 | Custom export presets | Implemented | Save, import and download named JSON profiles for codec, dimensions, frame rate, quality and bitrate. |
| F145 | Draft export | Implemented | The quick draft command exports a quarter-resolution H.264 review copy at fast quality. |

## Pro Craft

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F146 | Ripple, roll, slip and slide | Implemented | Numeric ripple start/end, roll, slip and slide with source-handle and lock validation. |
| F147 | Dual-viewer trim mode | Implemented | Advanced trim shows the outgoing and incoming frames at the proposed edit point and supports one-frame offset buttons. |
| F148 | Multi-point trimming | Implemented | Apply numeric edits to multiple independent trim points, including audio-track cuts. |
| F149 | J-cuts and L-cuts | Implemented | Configurable J-cut and L-cut shortcuts extend audio before or after a straight picture cut. Duration is editable and limited by available source audio. |
| F150 | Track targeting and source patching | Implemented | Source viewer targets unlocked picture and audio tracks for insert and overwrite, with original, left or right source audio. |
| F151 | Four-point edit | Implemented | Source and timeline In/Out points support fit-to-fill and ripple replacement on the target track. |
| F152 | Match frame and reveal source | Implemented | Match the selected timeline frame in the Source viewer. |
| F153 | Multiple sequences | Implemented | Independent sequences share a media library. |
| F154 | Nested sequences with live links | Implemented | Insert a linked timeline instance and open its source with a double click. Changes propagate to existing instances, while local trims remain bounded. |
| F155 | Sequence index | Implemented | Search clips, effects, transitions, markers and captions in the main timeline, named sequences and compounds. Jump to the matching sequence and frame. |
| F156 | Timeline snapshots and compare | Implemented | Compare the active timeline with a saved snapshot. |
| F157 | Subclips and range markers | Implemented | Save, reopen and remove named source ranges in the Source viewer. |
| F158 | Retime curves | Implemented | Editable cubic Bézier speed curves preserve the timeline length and source range. Cutlane generates editable source segments and supports per-clip optical flow or frame blending in export. |
| F159 | Time remap with pitch-preserving audio | Implemented | Native export preserves pitch across constant rates from 0.10× to 10×. Variable retiming is tracked under F158. |
| F160 | Sync locks and mixed frame rates | Implemented | Per-track sync locks follow ripple edits. Mixed-rate sources conform to the timeline frame rate. |
| F161 | Keyframe editor with graph view | Implemented | Transform, mask geometry, audio gain and pan have editable Bézier curves. Trims preserve curve shape and the FFmpeg renderer applies the curves. |
| F162 | Easing library and loop modes | Implemented | Choose named easings including back, elastic, bounce and spring. Loop, ping-pong and reverse motion recipes generate editable curves. |
| F163 | On-canvas motion paths | Implemented | Drag position keyframes and their Bézier handles in the project viewer. Arrow keys also move the active control. |
| F164 | Anchor and pivot control | Implemented | Set a picture clip’s anchor and animate scale and rotation around it. A native export test checks the resulting position. |
| F165 | Keyframe copy, paste and offset | Implemented | Copy transform keys, paste across selected clips, offset by frame count and scale timing. |
| F166 | Auto-smooth and simplify | Implemented | Smooth interior transform points and simplify redundant keys per channel, with adjustable strength, tolerance and a before-and-after count. |
| F167 | 3D transform lite | Implemented | Picture layers support X, Y and Z rotation, perspective, depth and a pivot in preview and export. |
| F168 | Parent and child linking | Implemented | Picture and title layers follow position, rotation and scale changes in a same-timeline parent. Parenting preserves the child’s starting transform, prevents cycles in the editor and supports chains. |
| F169 | Simple expressions | Implemented | Validated wiggle, periodic loop and channel-link formulas work in preview and export. Trims retain the expression phase. |
| F170 | Motion blur | Implemented | Picture clips offer a 0–360° shutter angle for keyed and tracked transform motion. Export stages the same subframe motion samples used by the viewer. |
| F171 | Stabilizer | Implemented | Rigid and spatial warp stabilization with a temporally smoothed motion grid, edge crop and optional zoom to source dimensions. Automatic or manual rolling-shutter skew correction. Native tests verify regional motion, inverse sampling, timing, framing and audio preservation. |
| F172 | Primary wheels | Implemented | Lift, gamma and gain wheels and values. |
| F173 | Curves | Implemented | Linked and individual channel curves. |
| F174 | Scopes | Implemented | Waveform, parade, histogram and vectorscope on source media. |
| F175 | LUT support | Implemented | Import, apply and export .cube files using input and output slots around the frame-effect chain. Each slot has an intensity control. |
| F176 | Camera log detection | Implemented | Detects tagged Sony S-Log2/3, Panasonic V-Log, Canon C-Log1/2/3, ARRI LogC3/C4, DJI D-Log and Apple Log. Built-in Rec.709 conversions cover the listed profiles and common gamuts. Select a profile manually for untagged clips and import a LUT for other profiles. |
| F177 | Color-managed pipeline | Implemented | Rec.709 working and delivery color. Tagged Rec.2020 SDR, sRGB, HLG and PQ video is normalized in native preview copies and export. Unknown profiles retain their original interpretation. |
| F178 | HDR support | Implemented | PQ and HLG source playback, tone-mapped Rec.709 previews and exports, and 10-bit BT.2020 PQ master exports with normal timeline compositing. Tests check mixed PQ, HLG, SDR and title layers, preserved highlight values and stream tags. Original HDR playback is available for completed masters. Physical HDR monitor checks are still due. |
| F179 | Secondary grading | Implemented | HSL qualification limits saturation and exposure changes by hue, saturation and lightness. Optional shape windows can follow tracked position. |
| F180 | Shot match | Implemented | Sample a graded timeline shot or import a reference still, then match channel exposure and contrast as an editable grade stage. |
| F181 | Layered grading | Implemented | Clip and compound grades stack with a full-timeline adjustment grade. Adjustment layers render only within their timeline span. |
| F182 | Grade gallery | Implemented | Save, copy and paste grade stacks and stills in the local gallery. Import PNG, JPEG or WebP references and download captured stills. |
| F183 | Film-look tools | Implemented | The Color workspace groups grain, halation, bloom, vignette, gate weave and lens flare as independently toggled effects. |
| F184 | Compare view | Implemented | Compare a captured shot to a gallery still using side-by-side frames or a movable wipe. |
| F185 | Shape masks | Implemented | Primitive shapes, custom polygon, feather, inversion and keyframes. |
| F186 | Mask and point tracking | Implemented | Track point positions or follow a mask plane with multiple detail probes for position, rotation and scale. The result is editable mask geometry keyframes. |
| F187 | Chroma key | Implemented | Chroma key, tolerance and edge softness. |
| F188 | Luma and difference keys | Implemented | Light and dark luma keys and a reference-plate difference key have adjustable threshold and edge softness. |
| F189 | Blend modes | Implemented | Picture and title layers support the standard separable modes plus hue, saturation, color and luminosity. Native export checks blend behavior for pictures and text. |
| F190 | Track mattes | Implemented | Another picture track clip can supply animated source alpha or luminance as a matte, with inversion and compositor timing. |
| F191 | Alpha workflow | Implemented | Import alpha PNG, ProRes 4444 and VP8/VP9 WebM, create a transparent preview proxy and export the original alpha. Pixel tests verify round trips. |
| F192 | Corner pin and perspective track | Implemented | Editable four-corner positions, perspective tracking against footage on another layer, and frame-evaluated perspective transforms in export. |
| F193 | Attach to tracker | Implemented | Track an underlying video to pin a title or graphic. Track a blur mask on the source and preserve the tracked points as editable geometry. |
| F194 | Mask presets | Implemented | Spotlight, vignette, rounded rectangle, letterbox and animated reveal-bar masks from the Mask panel. |
| F195 | Multitrack mixer | Implemented | Track faders, pan, mute and solo feed role buses with independent processing, a master strip and a safety limiter. |
| F196 | Dynamics and EQ | Implemented | Parametric EQ, compressor, limiter, gate and de-esser are available per clip and track and run in the native mix. |
| F197 | Audio restoration | Implemented | Spectral denoise, de-hum, de-click, adjustable delayed-reflection removal and spectral room-reverb reduction on audio clips. Room reduction creates an undoable restored copy. A native test checks multiple reflections, original stereo balance and trim duration. |
| F198 | Automation lanes | Implemented | Add and drag volume keyframes over the waveform or at the playhead. Keyframes show dB values. The timeline also supports a pan envelope. Trimming and splitting preserve both curves. |
| F199 | Loudness metering | Implemented | EBU meter shows integrated loudness, true peak and timeline samples for momentary and short-term LUFS. |
| F200 | Audio roles | Implemented | Clip and track roles route to the existing mixer buses. Recognizable source names and recorded or library assets get tag suggestions, with processing matched to the selected role. |
| F201 | Sample-accurate edits | Implemented | Standalone audio can be scrubbed, trimmed and split at 48 kHz sample positions. Linear, equal-power and smooth fades shape overlaps. |
| F202 | Waveform sync | Implemented | Align an unlocked clip with an external audio recording by correlating overlapping source audio. Preview offset and match strength, then apply one undoable edit. |
| F203 | Spectrogram view | Implemented | Inspect a time-frequency plot and drag out bands to remove. Rendered audio tests check attenuation at the chosen time and frequency. |
| F204 | Channel mapping | Implemented | Choose stereo or 5.1 export, preserve six-channel sources, route individual tracks, and downmix or duplicate mono to both ears. Sample output checked per channel. |
| F205 | Voice-over palette | Implemented | Monitor the input, punch in on a marked audio range, and preview, rename or reuse saved takes. |
| F206 | Sidechain compression | Implemented | Sidechain dialogue against the music bus and draw a volume envelope for manual ducking on a clip. |
| F207 | Multicam sync | Implemented | Synchronize up to 25 camera angles with waveform matching, embedded timecode, per-angle markers or current timeline positions. |
| F208 | Live-cut viewer | Implemented | Play the multicam program and switch among angle monitors with a click or number key. |
| F209 | Angle override | Implemented | Override a shot, remove a cut or lock audio to a camera. A new picture cut can be inserted at the playhead. |
| F210 | Flatten multicam | Implemented | Flatten the multicam edit into ordinary picture and audio clips on editable tracks. |
| F211 | Auto-proxy | Implemented | Optional background proxies for large or high-frame-rate source media. Preview uses proxies and export uses originals. |
| F212 | Render cache | Implemented | Render marked sections in the background and play the cached program in the viewer. Timeline status indicates queued, ready or stale. Editing invalidates cached playback. |
| F213 | Optimized-media transcode | Implemented | Transcode a full-resolution all-intra H.264 preview copy. Optimized mode uses that copy for faster seeking. Export reads the source file. |
| F214 | Hardware decode with fallback | Implemented | Preview and optimized copies try Windows D3D11VA, CUDA, Quick Sync and DXVA2 before CPU decoding. A forced-failure test passed. Successful decode on NVIDIA, Intel and AMD devices remains a hardware check. |
| F215 | GPU effects pipeline | Implemented | Corner pin, LUT, luma key and chroma key have WebGL paths and CPU fallbacks. Chromium verified color, alpha and fallback on context loss. The native FFmpeg render path runs on CPU. |
| F216 | Low-memory mode | Implemented | A shared configurable cache budget evicts retained frame histories across layers. Low-memory mode lowers preview resolution and defers queued proxy and analysis starts during playback. |
| F217 | Effect cost meter | Implemented | Measures frame-effect cost in the preview renderer and recommends a review render when an effect exceeds half a frame interval. |
| F218 | Background task manager | Implemented | Jobs schedules exports, proxies, visual analysis, pause scans and transcription in one queue. Pause new starts, reprioritize, delay or remove queued tasks and cancel supported running jobs. |
| F219 | Cache manager | Implemented | Reports preview-cache size and location, supports a custom cache folder and clears generated preview files by project. |
| F220 | Performance panel | Implemented | Windows samples CPU, RAM, free disk, GPU engine counters and dropped frames, with an NVIDIA fallback for GPU statistics. Real Windows and GPU counters remain device checks. |
| F221 | Chunked export with resume | Implemented | The CLI exports H.264 MP4 from separately rendered ProRes and PCM chunks. Completed chunks are verified by SHA-256 before reuse and rendered on up to two workers. |
| F222 | Pre-flight checks | Implemented | Check destination and cache disk space, check that FFmpeg lists an encoder for the chosen format, and surface decoder warnings during import. |
| F223 | Timeline interchange | Implemented | Import and export cut lists in CMX EDL, FCPXML and OpenTimelineIO. Missing sources can be relinked. Complex effects and AAF are outside the current exchange formats. |
| F224 | Subtitle formats | Implemented | Import and export SRT and WebVTT. |
| F225 | Pro codecs | Implemented | ProRes and DNxHR 10-bit MOV, AV1 and 10-bit HEVC, H.264 and VP9, plus numbered PNG sequences. Encoder availability depends on the FFmpeg build. |
| F226 | Stems and per-track export | Implemented | Export timeline-aligned WAV files by audible track or role, including dialogue, music and effects. |
| F227 | Batch export | Implemented | Select timelines and saved versions, choose one folder, and queue their immutable export snapshots. Desktop batches can render browser-prepared preset frames. |
| F228 | QC checks | Implemented | Check duration, resolution and missing assets. Render a proof for black intervals, sampled video levels, integrated loudness and true peak. |
| F229 | Alpha-video export | Implemented | Deliver tested alpha-channel ProRes 4444 MOV and VP9 WebM, with transparent PNG export also available. |
| F230 | Frame-rate conversion | Implemented | Choose standard conversion, optical flow on slower footage, or inverse telecine on 29.97 fps footage. Native tests check picture continuity through the export range. |
| F231 | Review burn-ins | Implemented | Render timeline timecode, a text watermark and safe-area guides with a review copy. |
| F232 | Embedded metadata and captions | Implemented | Exports chapters, tags, selectable subtitles and embedded CEA-608 MOV and CEA-708 H.264 MP4. FFmpeg and an independent caption decoder recovered the corresponding captions. |
| F233 | Review links | Implemented | Create account-free private network links from a finished export. Reviewers leave timecoded comments on an H.264 preview. The editor imports comments as markers and can revoke the links. |
| F234 | Comments as markers | Implemented | Saved timeline markers carry review comments. Resolve or reopen them from the review list. |
| F235 | Named versions and history | Implemented | Named local versions and comparison. |
| F236 | Shared library and project sync | Implemented | Publish and synchronize a SHA-256 media library in a shared folder. Portable project revision checks and three-way merging combine project edits. Media sync can restore offline sources by digest. |
| F237 | Roles and permissions | Implemented | Review links enforce editor, reviewer and viewer permissions for notes and playback. Reviewers leave notes, editors can also resolve or reopen them, and viewers have read-only access. |
| F238 | Approval states | Implemented | Set Draft, In review or Approved in Review comments. The status travels with the saved project and version snapshots. |
| F239 | Project locking and merge | Implemented | Saves use an advisory file lock and verify the loaded revision before writing. The editor merges independent changes from disk and reports overlapping edits. |
| F240 | Activity log | Implemented | Projects retain a dated activity log with editor display names, edit summaries, undo and redo, and merges. |
| F241 | Rich text engine | Implemented | Style selections within one title with different fills, strokes, shadows, glows and gradients. Straight, arch and wave paths have a shared preview and export renderer. |
| F242 | Complex-script shaping | Implemented | Ordinary complex-script titles use grapheme-safe rendering, bidi layout and OS font fallback. Browser pixel tests cover Devanagari, Arabic, Thai, CJK and emoji. |
| F243 | Font manager | Implemented | Choose Windows font families or import portable TTF and OTF files. Download six checksum-verified Google Fonts inside the editor. Titles flag missing system fonts and the project font manager reports unreadable embedded files. |
| F244 | Reusable text styles | Implemented | Persist project-level shared text styles and link title or caption clips. Editing a style updates linked titles across sequences and compounds. |
| F245 | Shape layers | Implemented | Editable rectangles, ellipses, lines, arrows and polygons support strokes, solid or gradient fills, and entrance animations. They render in the same canvas pipeline used for export. |
| F246 | SVG and vector import | Implemented | Import static SVG artwork as a project-contained vector overlay. Geometry can draw on over an editable duration in preview and export. |
| F247 | Lottie and OGraf import | Implemented | Places self-contained Lottie animations and local non-real-time OGraf packages on the timeline with transparency. Chromium and FFmpeg verified that both preserve alpha across different animation frames. |
| F248 | Data-driven titles | Implemented | Timed CSV import places editable lower thirds or subtitles on the active timeline. Accepts CSV exported from spreadsheets. |
| F249 | Subtitle track editor | Implemented | Dedicated subtitle track editor with cue search and replace, frame nudging, position and style controls. |
| F250 | Counters, timers and progress generators | Implemented | Timeline clips generate animated counters, countdowns and progress rings. Edit duration and generator parameters in the inspector. |

## AI Assist

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F251 | Silence remover (L) | Implemented | Configurable local pause scan, preview and edit. |
| F252 | Filler and repeat remover (L) | Implemented | Suggest fillers, repeats, broken words and matching phrase restarts. Review, preview and cut marked words. |
| F253 | Text-based editing (L) | Implemented | Cut timed words and reorder passages across indexed media. A new timeline contains editable source cuts. The selected-clip speech editor still supports in-place cuts. |
| F254 | Paper edit (L) | Implemented | Pick and audition transcript passages from multiple audio and video sources, order them, and assemble a new timeline. |
| F255 | Retake finder (L/C) | Implemented | Group repeated or near-matching transcript lines across indexed sources. Suggestions favor fewer fillers and repeats. Review and choose individual takes. |
| F256 | Scene and shot detection (L) | Implemented | Detect and preview local source cuts, split at selected boundaries and optionally save reusable shots to a media bin. |
| F257 | Talking-head tightener (L) | Implemented | Run Tighten talking head on a selected video clip. The local pause scan retains breathing room and applies ripple cuts with subtle alternating punch-ins in one undoable edit. |
| F258 | Long-to-shorts (C) | Implemented | Find up to five non-overlapping highlights in indexed speech, rank and preview them, and create editable 9:16 timelines with timed captions. Uses local transcript scoring and center crop. |
| F259 | Auto-assemble to music (L) | Implemented | Select a soundtrack with detected beats and B-roll. Review the beat-aligned cut list, then create an editable timeline that rotates footage and uses successive source ranges. |
| F260 | Script-to-rough-cut (L/C) | Implemented | Match typed script lines to indexed source passages, including consecutive cues. Review the matches and add them in script order. Lines without a match are shown explicitly. |
| F261 | Chapter generator (L/C) | Implemented | Generate chapter titles and markers from indexed speech or subtitle cues using gaps and changes in vocabulary. Review names and spacing before applying. |
| F262 | Active-speaker multicam (L/G) | Implemented | The multicam monitor suggests and previews angle switches from separate recorded microphone feeds. Apply as editable cuts. |
| F263 | Batch dead-air trim (L) | Implemented | Scan selected clips or the active timeline for silent heads and tails, preview the trim count and apply one undoable edit. |
| F264 | Auto B-roll (C/L) | Implemented | Match indexed dialogue keywords to imported picture media names, review suggestions, then place muted B-roll at matching word times on an editable track. |
| F265 | Recap and trailer builder (C) | Implemented | Choose a 30-, 60- or 90-second target. Rank indexed passages by transcript detail and continuity, then preview and assemble selected shots in source order. Shorter sources yield shorter recaps. |
| F266 | Podcast-to-video (L) | Implemented | Turn indexed audio into a landscape or portrait timeline with a waveform, timed captions, speaker nameplates and chapter cards. Build separate timelines for ranked audio highlights. |
| F267 | Visual semantic search (G) | Implemented | Index sampled frames with local Moondream and all-minilm and jump to matching sources from a saved index. The Rust client ranked a portrait and a mountain scene correctly against real Ollama on Linux, including the legacy embedding endpoint. Live Windows model performance remains a device check. |
| F268 | Speech search (L) | Implemented | Index speech across placed or unplaced local media. Search saved excerpts and jump to a matched word’s source time when word timings are available. |
| F269 | Face and person tagging (L/G) | Implemented | Compare a clear reference face against sampled local media using MediaPipe landmarks and SFace. Review suggestions before naming a whole source or saved shot. Face signatures are kept in memory during the search. |
| F270 | OCR search (L) | Implemented | Search local text sampled from image and video frames. Select an installed Tesseract language and jump from a result to its source frame. FFmpeg sampling and OCR were verified together on a synthetic sequence. |
| F271 | Auto-tags and smart bins (G) | Implemented | Scan orientation, darkness, possible camera movement and scene changes. Optionally sample up to three frames per source with local Ollama to suggest object classes and shot sizes. Review and filter by the saved tags. Editor checks used a simulated model response. Real-model accuracy and performance still need verification. |
| F272 | Quality flags (L) | Implemented | Check source darkness, possible low sharpness, motion reversals and peaks near clipping. Save the findings as an editable timeline marker. |
| F273 | Similar-shot finder (G) | Implemented | Compare the selected picture frame with indexed-on-demand color and composition samples from the library. Open the closest source frame in the Player. |
| F274 | Auto clip titles (L) | Implemented | Review and apply suggested bin titles using the first indexed transcript line in each asset or saved shot. The rename is undoable. |
| F275 | Auto-captions (L) | Implemented | Use installed Windows desktop speech or an optional multilingual whisper.cpp model for auto-captions and source indexing. Inferred word timing is estimated where the model supplies only cue timing. Live Windows Whisper testing is pending. |
| F276 | Animated caption styles (L) | Implemented | Animated caption presets. |
| F277 | Caption auto-format (L) | Implemented | Wrap captions at a character limit and extend cue duration within available gaps to meet the configured reading speed. |
| F278 | Custom dictionary and mixed-language speech (L) | Implemented | Apply the local correction dictionary to Windows or Whisper transcripts. Whisper mixed-language mode detects the language again per speech block. Switching languages within one phrase can still require editing. |
| F279 | Keyword emphasis (L/C) | Implemented | Apply automatic keyword colors to selected captions or all unlocked captions. Uses the existing word cues and estimates timing for imported captions. |
| F280 | Translation and bilingual captions (C) | Implemented | Translate selected or unlocked captions through local LibreTranslate. Stack or replace text without changing cue timing. Verified English to Arabic, Bengali, French, Hindi, and Spanish with real LibreTranslate 1.10.0 models in an outbound-network-disabled test. |
| F281 | Speaker labels (L/G) | Implemented | Assign searchable speaker names to individual caption cues or to selected captions in bulk. Podcast assembly also adds editable on-screen speaker nameplates. |
| F282 | Auto-dubbing (C) | Implemented | Dub a selected set of timed captions with an installed Windows desktop voice. Short lines are padded and longer lines are time-stretched within a limit. The result is an editable dialogue track. Live Windows speech synthesis verification is pending. |
| F283 | Bleep and mute (L) | Implemented | Find listed profanity or custom timed phrases and apply an editable gain envelope. The Windows app can add a generated bleep on a separate audio track. |
| F284 | Subtitle QA (L) | Implemented | Find overlaps, fast reading and long lines. Detect missing coverage from a reference subtitle file. |
| F285 | Background remover (G/L) | Implemented | Remove backgrounds from imported images and clips with local U²-Netp. Hair and edge detail uses the original colors to refine the matte transition. Feather and shrink/grow remain adjustable. |
| F286 | Click-to-mask and track (G) | Implemented | Click a subject in ordinary footage to segment it with MediaPipe, then track the selected region. The mask stays editable as an effect and holds after tracking ends. Articulated subjects can need corrections. |
| F287 | Mask edge controls (G) | Implemented | Refine an existing cutout or chroma-key matte with adjustable feather, edge-aware smoothing and shrink/grow in the shared preview and export renderer. |
| F288 | Background replace (G) | Implemented | Replace a background with solid color, the blurred original, or imported image/video. Automatic cutout, matte refinement and restrained lighting matching integrate with the editable backdrop. |
| F289 | Auto-reframe (G/L) | Implemented | Follow cutout subjects, manually tracked points, or detected speakers in regular footage. The speaker mode estimates activity from mouth movement and creates editable 9:16 or 1:1 framing keys. |
| F290 | Auto punch-in (L) | Implemented | Find timed keywords and transcript emphasis, review the hits and apply adjustable, editable punch-ins. Reapplying replaces the generated hits. |
| F291 | Object and people remover (G/C) | Implemented | Remove selected objects or people with a locally generated LaMa clean plate, an imported plate, or a small surrounding-pixel repair. The mask can follow a point in the clip. Generated plates work best in stable shots. |
| F292 | Auto-blur (L/G) | Implemented | Automatically locate faces, screens and license plates in sampled frames and apply a tracked blur effect. Check for misses in fast motion, small regions and unfamiliar plate formats before sharing. |
| F293 | Face retouch (G) | Implemented | Apply subtle skin smoothing, remove blemishes or brighten teeth in an editable region. Adjust strength, feather and placement, or follow a point on video. |
| F294 | Eye-contact correction (C/G) | Implemented | Apply adjustable eye-contact correction to a clear face. The local face model tracks iris and eyelid landmarks, and the renderer gently shifts pixels inside the eyes without altering the rest of the frame. |
| F295 | Relight (G/C) | Implemented | Lift shadows in a selected portrait region with editable strength, falloff and warmth. The region can follow a point on video. |
| F296 | Upscale and restore (G) | Implemented | Restore Detail adds restrained edge sharpening with GPU acceleration and a CPU fallback. The Windows command prepares selected footage for 3840 × 2160 export. |
| F297 | Frame interpolation (G) | Implemented | Select frame blend or motion-compensated optical flow for a speed curve or a higher export frame rate. The renderer supports 30-to-60 fps SDR video conversion. |
| F298 | Video denoise (G) | Implemented | Adjust low-light noise reduction in preview and export with an edge-aware spatial filter and a CPU fallback. |
| F299 | One-click Auto Color (L) | Implemented | Sample a frame and add an editable exposure, white balance and contrast grade on one selected clip or every unlocked picture clip in the current timeline. |
| F300 | Look from reference (L) | Implemented | Grade Gallery matches the current shot to an imported image or a still captured from another timeline clip. The resulting grade remains editable. |
| F301 | Depth effects (G) | Open |  |
| F302 | Sky and background enhance (G) | Open |  |
| F303 | Auto-fix flicker and lens issues (L) | Open |  |
| F304 | Screen-recording polish (L) | Open |  |
| F305 | Black-bar trim (L) | Implemented | Detect consistent letterbox and pillarbox borders and apply reversible source crop in preview and export. |
| F306 | Voice isolation and denoise (L/G) | Open |  |
| F307 | Crosstalk separation (G) | Open |  |
| F308 | Stem separation (G) | Open |  |
| F309 | Auto-mix leveling (L) | Open |  |
| F310 | Text-to-speech voice-over (L/C) | Open |  |
| F311 | Voice cloning with consent check (C) | Open |  |
| F312 | Music generation (C) | Open |  |
| F313 | SFX generation synced to picture (C) | Open |  |
| F314 | Soundscape from picture (C) | Open |  |
| F315 | Room-tone fill (L) | Open |  |
| F316 | Beat and section detection (L) | Partial | Beat data is detected from media audio. Music sections remain open. |
| F317 | Word-level audio repair (C) | Open |  |
| F318 | Prompt assistant (C/L) | Open |  |
| F319 | Edit log with per-step revert (L) | Partial | Speech edits and guided reframes log changes. Independent revert for arbitrary steps remains open. |
| F320 | Interactive edit in the viewer (C) | Open |  |
| F321 | Text-to-video and image-to-video clips (C) | Open |  |
| F322 | Generative extend (C) | Open |  |
| F323 | Script-to-video (C) | Open |  |
| F324 | AI presenter clips (C) | Open |  |
| F325 | Prompt-to-preset (C/L) | Open |  |
| F326 | Title, hook and hashtag writer (C) | Open |  |
| F327 | Thumbnail generation (C) | Open |  |
| F328 | Storyboard and shot-list generator (C) | Open |  |
| F329 | Video style transfer (C/G) | Open |  |
| F330 | AI feedback (C/L) | Open |  |
| F331 | Hook and virality score (C) | Open |  |
| F332 | Smart template fill (C/L) | Open |  |
| F333 | Natural-language find and change (L) | Open |  |

## Platform and Frontier

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F334 | Plugin SDK | Partial | An extension registry supports optional analysis actions. Broad stable plugin SDK remains open. |
| F335 | Sandboxed runtime | Partial | Some analysis can run in workers. General installable-plugin sandbox remains open. |
| F336 | Permission manifest | Partial | Some extension metadata and permission declarations. Full permission enforcement remains open. |
| F337 | OpenFX host | Open |  |
| F338 | Audio plugin hosting | Open |  |
| F339 | Shader effects | Partial | Built-in programmable effects and filter graph recipes. A user-facing shader plugin host remains open. |
| F340 | Auto-generated parameter UI | Partial | Built-in preset and extension controls. Automatic plugin parameter UI remains open. |
| F341 | Plugin manager | Partial | Extension catalog and enable controls. General installer and updater remain open. |
| F342 | Crash isolation and health | Partial | Dedicated worker process for cutout. Plugin crash recovery and health reporting remain open. |
| F343 | Plugin dev kit | Open |  |
| F344 | Signing and verification | Open | No general plugin package signing and verification feature identified. |
| F345 | Bring-your-own-model | Partial | Optional local cutout model download. Arbitrary model registration remains open. |
| F346 | Open preset and pack format | Partial | Versioned preset-pack JSON and assets. Full portable packaging and dependency workflow remains open. |
| F347 | Paid-plugin licensing | Open |  |
| F348 | Panel and theme plugins | Open |  |
| F349 | Code clips | Open |  |
| F350 | Props to Inspector | Open |  |
| F351 | Live code panel | Open |  |
| F352 | Prompt-to-code clip | Open |  |
| F353 | Component library | Open |  |
| F354 | Data-to-video | Open |  |
| F355 | Chart and data-viz kit | Open |  |
| F356 | Deterministic rendering | Open | The programmable code-clip rendering contract remains open. |
| F357 | Audio-reactive visuals | Partial | Audio-reactive presets. General code access to spectrum data remains open. |
| F358 | 3D scenes | Open |  |
| F359 | Web graphics as sources | Open |  |
| F360 | Timeline-to-code round trip | Open |  |
| F361 | Headless render | Partial | The console renderer runs local projects without the editor UI. Browser-rendered media and server mode remain open. |
| F362 | Embeddable player | Open |  |
| F363 | Code-clip sandbox | Open |  |
| F364 | Template packaging | Open |  |
| F365 | Scripting API | Open |  |
| F366 | MCP server | Open |  |
| F367 | Agent safety | Open |  |
| F368 | Macro recorder | Open |  |
| F369 | Watch-folder automations | Open |  |
| F370 | Headless CLI batch | Implemented | Render an ordered JSON list of saved projects, timelines or versions from the CLI. |
| F371 | Open project schema | Implemented | Project-format documentation, version validation, native schema sources and an indented JSON writer. |
| F372 | Event hooks | Open |  |
| F373 | Extensible command palette | Partial | Command palette reaches presets and editor actions. Third-party command registration remains open. |
| F374 | Local control API | Open |  |
| F375 | Batch operations | Partial | Local batch operations for selected edits and aspect variants. General programmable batch API remains open. |
| F376 | Shareable workflow recipes | Open |  |
| F377 | Scheduled jobs | Open |  |
| F378 | Webhooks | Open |  |
| F379 | Marketplace | Open |  |
| F380 | Shareable skills | Open |  |
| F381 | Creator profiles | Open |  |
| F382 | Cloud library sync | Open |  |
| F383 | Team libraries and brand lock | Open |  |
| F384 | Stock integrations | Open |  |
| F385 | Font integration | Open |  |
| F386 | In-app learning | Open |  |
| F387 | Feedback board | Open |  |
| F388 | Offline-first licensing and asset cache | Partial | Downloaded presets are cached locally. License sync remains open. |
| F389 | Local-only mode | Implemented | Local-only mode blocks preset and cutout downloads, including active download processes. Cached presets and installed on-device models stay available. |
| F390 | AI labels and content credentials | Open |  |
| F391 | Cloning safeguards | Open |  |
| F392 | License tracker | Open |  |
| F393 | Copyright risk check | Open |  |
| F394 | Sensitive-content scan | Open |  |
| F395 | Photosensitivity check | Open |  |
| F396 | Accessibility outputs | Open |  |
| F397 | Privacy controls | Open | No configurable telemetry consent or project encryption controls identified. |
| F398 | Enterprise controls | Open |  |
| F399 | Remote and cloud render | Open |  |
| F400 | Browser lite editor | Partial | Editor frontend can open in a browser. Portable native project open and render workflows remain open. |
| F401 | Mobile companion | Open |  |
| F402 | Real-time co-editing | Open |  |
| F403 | Live capture bridge | Open |  |
| F404 | Voice and gesture control | Open |  |
| F405 | Spatial, 360 and VR180 | Open |  |
| F406 | Still-image page | Implemented | Dedicated workspace for still-image adjustments, cropping and PNG export. |
| F407 | Generative 3D previz | Open |  |
