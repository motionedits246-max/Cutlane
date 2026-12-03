# Cutlane master blueprint coverage

Scope is the 407 numbered requirements in *Pro Video Editor — Master Feature Blueprint*, reviewed against Cutlane 0.9.9 source and the checks for this update. Preset catalog entry counts are independent of the blueprint count.

| Implemented | Partial | Open | Unverified | Total |
| ---: | ---: | ---: | ---: | ---: |
| 72 | 121 | 214 | 0 | 407 |

Implemented rows have a working editor path identified. Partial rows have an editor path with a remaining requirement or a material platform verification gap. Open rows have no matching workflow identified. Unverified rows need a closer review of the source or preset coverage.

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
| F011 | Wide format support | Partial | FFmpeg probes and renders common types. Preview coverage depends on the WebView codecs and proxies. |
| F012 | Phone-footage fix | Partial | Export conforms video to the project frame rate. Verify difficult variable-frame-rate recordings end to end. |
| F013 | Media bin | Implemented | List and thumbnail views with nested project bins. |
| F014 | Hover-scrub | Implemented | Hover and move over a video thumbnail to scrub its source or proxy. |
| F015 | Search and filter | Implemented | Name, type, duration, added date and resolution filters. |
| F016 | Metadata panel | Implemented | Desktop probing supplies codec, dimensions, frame rate, duration, audio channels and bytes. |
| F017 | Ratings, labels and favorites | Implemented | Ratings, labels and a favorites filter. |
| F018 | Image and GIF import | Partial | Still and transparent image import. Animated image formats need broader import coverage verification. |
| F019 | Audio import with waveform | Implemented | Audio waveform thumbnails. |
| F020 | Safe card and phone import | Open |  |
| F021 | Built-in recorder | Partial | Microphone recorder can place audio directly on the timeline. Webcam and screen recording remain open. |
| F022 | Transport controls | Implemented | Space toggles playback. J/K/L rewinds, pauses and plays at up to 8×. |
| F023 | Frame stepping | Implemented | Frame, one-second, five-second and cut navigation. |
| F024 | Timecode display | Implemented | Editable timecode in the program viewer. |
| F025 | Loop playback | Implemented | Loop the marked range or the selected clips when there is no marked range. |
| F026 | Source and program viewers | Implemented | Source and program viewers can open side by side. |
| F027 | Viewer zoom | Implemented | Fit, fill, scrollable 100% and 200% zoom, and fullscreen. |
| F028 | Guides | Partial | Grid, title safe and a generic vertical social safe zone. Per-platform guides remain open. |
| F029 | Playback quality selector | Partial | Auto, Full and Proxy playback. Scaled quality tiers and a dropped-frame counter remain open. |
| F030 | Audio meters and scrub | Partial | Program peak preview and audible scrubbing. Peak readings use the available media analysis rather than calibrated stereo output meters. |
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
| F041 | Link and group | Partial | Compound grouping and audio detachment. Independent clip links remain open. |
| F042 | Track controls | Implemented | Lock, mute, hide and solo individual tracks. |
| F043 | Timeline zoom | Implemented | Timeline zoom, fit and individually adjustable track heights. |
| F044 | Markers and ranges | Implemented | Colored markers and In / Out range. |
| F045 | Cross-dissolve by drag | Implemented | Adjacent clips accept drag-and-drop transitions with editable duration. |
| F046 | Constant speed and reverse | Partial | Constant clip speed. General reverse playback remains open. |
| F047 | Freeze frame | Implemented | Read the selected source frame into a still and insert an adjustable hold into the clip's track. |
| F048 | Basic transform | Implemented | Clip x/y, scale, rotation, flip and canvas positioning. |
| F049 | Crop and fit | Implemented | Crop, fit, fill or stretch in program preview and export. |
| F050 | Opacity | Implemented | Opacity and fades. |
| F051 | Basic titles | Partial | Text controls and backgrounds. Verify full font and alignment coverage. |
| F052 | Basic audio | Implemented | Per-clip gain, draggable audio fade handles and mute. |
| F053 | Detach audio | Partial | Audio detachment to an editable track. Dedicated extract-to-file remains open. |
| F054 | Voice-over recording | Implemented | Microphone recording with countdown and automatic insertion at the playhead. |
| F055 | Basic color correction | Partial | Basic clip grades and Color workspace. Brightness control is exposed as exposure. |
| F056 | One-click export presets | Implemented | YouTube HD/4K, vertical and square delivery sizes in the Export resolution menu. |
| F057 | Format and codec choice | Partial | MP4 H.264/H.265, WebM VP9, GIF, MP3 and WAV passed FFmpeg tests. HEVC availability on Windows depends on encoder support. |
| F058 | Resolution, frame rate and quality | Implemented | Preset and custom dimensions, output frame rate, quality levels and optional video bitrate. |
| F059 | Export range | Implemented | Whole timeline, marked range or selected clips. |
| F060 | Hardware encoding with fallback | Partial | Hardware encoders are tried before software. Windows GPU execution still needs verification. |
| F061 | Background export | Implemented | Background export shows progress and estimated time remaining, supports cancellation and keeps the timeline editable. |
| F062 | Still-frame export | Implemented | PNG and JPEG at the playhead through Export. |
| F063 | Size estimate and finish actions | Partial | Size estimates for audio and explicitly set video bitrates. Open the output file or folder from Jobs. Sharing remains open. |
| F064 | Core shortcuts | Partial | Editable keyboard map. Shortcut hints are shown on some controls. |
| F065 | Context menus | Partial | Context menus on timeline clips. Review additional track, marker and bin commands. |
| F066 | Dark theme with scalable UI | Partial | Dark UI and compact desktop layout. Full UI scaling controls remain open. |
| F067 | Dockable panels | Open |  |
| F068 | Preferences | Partial | Some editor preferences persist. Cache location, default clip lengths, autosave interval and language controls remain open. |
| F069 | First-run tutorial | Open |  |
| F070 | Localization | Open |  |
| F071 | Status bar | Partial | Job indicators and save state. Continuous cache-size indicator remains open. |
| F072 | Accessibility basics | Partial | Keyboard navigation and accessibility labels on core controls. High-contrast and text scaling remain open. |

## Speed Layer

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F073 | Command palette | Partial | Search commands, presets, clips and markers. Additional tools remain to be surfaced. |
| F074 | Quick-cut while playing | Partial | Editing hotkeys run during playback. Frame-accurate live split still needs verification. |
| F075 | Smart ripple | Partial | Timeline ripple tool and marked range extraction. Per-track ripple targeting remains open. |
| F076 | Batch apply | Partial | Selected clips accept batch attribute paste. General batch application remains open. |
| F077 | Paste attributes | Implemented | Copy and paste selected attribute categories. |
| F078 | Favorites bar | Open |  |
| F079 | Recent and most-used lists | Open |  |
| F080 | Smart selection | Partial | Selection by source, effect, title and duration. Gap selection remains open. |
| F081 | Source-range drag | Partial | Source range drag and targeted source edits. Three-point hotkeys remain open. |
| F082 | Drag-to-replace | Implemented | Alt-drag to replace a clip’s source while preserving its edits. |
| F083 | Adjustment layers | Implemented | Adjustment layers affect composite image beneath them. |
| F084 | Compound clips | Implemented | Editable compounds. |
| F085 | Timeline search | Partial | Clip, effect, title, caption and marker results. Cross-clip speech transcript search remains open. |
| F086 | Tidy timeline | Partial | Remove unused tracks and close gaps across tracks while preserving audio-picture timing, markers and locked tracks. Automatic alignment remains open. |
| F087 | One-click animation presets | Partial | Downloadable motion recipes. Coverage varies by clip and preset type. |
| F088 | Strength and Speed sliders | Partial | Some preset controls. Shared strength, speed and keyframe editing on every preset remain open. |
| F089 | Text animation presets | Implemented | Text-animation presets with character, word and line variants. |
| F090 | Hover preview | Partial | Preset cards and look previews. Check live hover on the selected clip for each catalog. |
| F091 | Speed-ramp presets | Partial | Preset video motion and a speed-ramp cut. Reusable speed curves and beat alignment remain open. |
| F092 | Punch-in zoom presets | Partial | Zoom presets. Dedicated hotkey and automatic easing settings vary by preset. |
| F093 | Camera-shake and handheld presets | Partial | Shake motion profiles. Matching motion blur options need verification. |
| F094 | Hit effects | Partial | Shake, flash and glitch presets. Automatic hit placement at markers and beats remains open. |
| F095 | Motion-path presets | Partial | Motion profiles and keys. Automatic Ken Burns placement remains open. |
| F096 | Reveal and wipe presets | Partial | Reveal profiles and wipes. Brush and ink coverage needs verification. |
| F097 | Animated backgrounds | Partial | Procedural effects and backgrounds through the preset catalog. |
| F098 | Save as preset | Open |  |
| F099 | Transition packs | Partial | Transition packs and previews. Check live hover behavior across each pack. |
| F100 | One-key transition | Partial | T applies cross dissolve at a cut. Favorite cycling remains open. |
| F101 | Transition to all cuts | Partial | Batch cross dissolve across selected adjacent clips. Other presets and random mix remain open. |
| F102 | Effect preset packs | Implemented | Downloadable effect packs and timeline effect stacks. |
| F103 | Look library | Partial | Look library. Full LUT import and adjustable intensity across look types remain open. |
| F104 | Cinematic bars | Partial | Letterbox presets. Verify animated opening and closing coverage. |
| F105 | Blurred-background fill | Open |  |
| F106 | Frame and device presets | Partial | Frame and matte presets. Device mockup coverage remains open. |
| F107 | Split-screen and layout templates | Open |  |
| F108 | Recipes | Open |  |
| F109 | Macro sliders | Open |  |
| F110 | Preset library | Partial | Search and categories. A common preset-favorites workflow remains open. |
| F111 | Preset import and export | Open |  |
| F112 | Before-and-after toggle | Partial | Color bypass and before/after in the Photo workspace. Preset-wide compare remains open. |
| F113 | Caption style presets | Implemented | Caption style preset recipes. |
| F114 | Lower-third templates | Implemented | Lower-third title presets. |
| F115 | Title templates | Implemented | Editable title preset layouts. |
| F116 | Intro, outro and logo-reveal templates | Partial | Motion titles and reveals. Verify full editable intro, outro and logo templates. |
| F117 | End-screen and call-to-action templates | Open | No end-screen or call-to-action template workflow identified. |
| F118 | Sticker, emoji and GIF libraries | Open |  |
| F119 | Callout and annotation pack | Partial | Editable title presets and procedural callout graphics. Dedicated annotation template workflow remains open. |
| F120 | Brand kit | Open |  |
| F121 | Project templates | Open |  |
| F122 | Template slots | Open |  |
| F123 | Batch variants | Open |  |
| F124 | Auto-fit text | Open |  |
| F125 | Safe-zone-aware placement | Open |  |
| F126 | Smart aspect refit | Partial | Guided single-clip reframe. Smart refit for the entire project remains open. |
| F127 | One-click voice fix | Open |  |
| F128 | Loudness target | Open |  |
| F129 | Auto-duck | Open |  |
| F130 | Sound-effects library | Open |  |
| F131 | Music library with fit-to-length | Open |  |
| F132 | Beat markers | Partial | Media probe detects and stores beat positions. User-editable beat marker workflow remains open. |
| F133 | SFX on transitions | Open |  |
| F134 | Audio presets | Open | No reusable audio-processing preset bank identified. |
| F135 | Click-free edits | Open |  |
| F136 | Multi-ratio export | Implemented | 16:9, 9:16 and 1:1 from one batch. |
| F137 | Platform presets with warnings | Partial | Common aspect and project presets. Platform warning rules remain open. |
| F138 | Export queue | Partial | Background job progress and one active batch. General pending job queue remains open. |
| F139 | Target file size | Open |  |
| F140 | Direct publish | Open |  |
| F141 | Thumbnail maker | Partial | Still-frame output and photo editing. Dedicated thumbnail templates remain open. |
| F142 | Loop exports | Implemented | Looping GIF, WebP and APNG. Render short MP4 loops from In / Out. |
| F143 | Chapter list from markers | Implemented | Copy a chapter list from timeline markers. |
| F144 | Custom export presets | Open |  |
| F145 | Draft export | Partial | Fast quality and half-resolution export. One-click draft profile remains open. |

## Pro Craft

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F146 | Ripple, roll, slip and slide | Partial | Ripple and drag trim. Roll, slip and slide remain open. |
| F147 | Dual-viewer trim mode | Open |  |
| F148 | Multi-point trimming | Open |  |
| F149 | J-cuts and L-cuts | Partial | Editorial transitions can lead or trail audio. Single-key independent edit-point trimming remains open. |
| F150 | Track targeting and source patching | Partial | Source viewer targets a selected unlocked track. Full source patching remains open. |
| F151 | Four-point edit | Open |  |
| F152 | Match frame and reveal source | Implemented | Match the selected timeline frame in the Source viewer. |
| F153 | Multiple sequences | Implemented | Independent sequences share a media library. |
| F154 | Nested sequences with live links | Partial | Compounds have nested content. Live-linked sequence instances remain open. |
| F155 | Sequence index | Partial | Reopen sequence tabs and search the active timeline. Whole-project sequence index remains open. |
| F156 | Timeline snapshots and compare | Implemented | Compare the active timeline with a saved snapshot. |
| F157 | Subclips and range markers | Partial | Source ranges and markers. Standalone reusable subclip assets remain open. |
| F158 | Retime curves | Open |  |
| F159 | Time remap with pitch-preserving audio | Open |  |
| F160 | Sync locks and mixed frame rates | Partial | Mixed source frame rates and track locks. Per-track sync locks remain open. |
| F161 | Keyframe editor with graph view | Partial | Keyframes with timeline indicators. Graph editor remains open. |
| F162 | Easing library and loop modes | Partial | Clip interpolation settings and preset curves. General loop and curve library remain open. |
| F163 | On-canvas motion paths | Partial | On-canvas positioning and tracked point paths. Dedicated curve handles remain open. |
| F164 | Anchor and pivot control | Open |  |
| F165 | Keyframe copy, paste and offset | Open |  |
| F166 | Auto-smooth and simplify | Open |  |
| F167 | 3D transform lite | Partial | Preset perspective and simulated tilt effects. General per-layer 3D transform controls remain open. |
| F168 | Parent and child linking | Open |  |
| F169 | Simple expressions | Open |  |
| F170 | Motion blur | Partial | Motion Blur effect and transition presets. Shutter-angle controls for keyframed motion remain open. |
| F171 | Stabilizer | Open |  |
| F172 | Primary wheels | Implemented | Lift, gamma and gain wheels and values. |
| F173 | Curves | Implemented | Linked and individual channel curves. |
| F174 | Scopes | Implemented | Waveform, parade, histogram and vectorscope on source media. |
| F175 | LUT support | Partial | A LUT effect can load a cube file. General grade-stack LUT management remains open. |
| F176 | Camera log detection | Open |  |
| F177 | Color-managed pipeline | Open |  |
| F178 | HDR support | Open |  |
| F179 | Secondary grading | Open |  |
| F180 | Shot match | Open |  |
| F181 | Layered grading | Partial | Clip and compound grades. Whole-timeline grading stack remains open. |
| F182 | Grade gallery | Open |  |
| F183 | Film-look tools | Partial | Film grain and film-look effects. A unified film-look grading workflow remains open. |
| F184 | Compare view | Partial | Grade bypass and version timeline comparison. Dedicated graded frame comparison remains open. |
| F185 | Shape masks | Implemented | Primitive shapes, custom polygon, feather, inversion and keyframes. |
| F186 | Mask and point tracking | Partial | Guided point tracking for reframes and transitions. Dedicated planar mask tracking remains open. |
| F187 | Chroma key | Implemented | Chroma key, tolerance and edge softness. |
| F188 | Luma and difference keys | Open |  |
| F189 | Blend modes | Partial | Some effects use compositing modes. General blend-mode control on arbitrary clips remains open. |
| F190 | Track mattes | Partial | Transition matte inputs and masks. General inter-track matte routing remains open. |
| F191 | Alpha workflow | Partial | Alpha source compositing and preview backgrounds. Alpha-video delivery remains open. |
| F192 | Corner pin and perspective track | Open |  |
| F193 | Attach to tracker | Partial | Guided tracking can drive reframe and reticle effects. Attaching arbitrary clips to a tracker remains open. |
| F194 | Mask presets | Partial | Built-in shape presets. User-saved mask preset workflow remains open. |
| F195 | Multitrack mixer | Partial | Track mute and solo and per-clip volume. Dedicated multitrack mixer remains open. |
| F196 | Dynamics and EQ | Open |  |
| F197 | Audio restoration | Open |  |
| F198 | Automation lanes | Open |  |
| F199 | Loudness metering | Open |  |
| F200 | Audio roles | Open |  |
| F201 | Sample-accurate edits | Open |  |
| F202 | Waveform sync | Open |  |
| F203 | Spectrogram view | Open |  |
| F204 | Channel mapping | Open |  |
| F205 | Voice-over palette | Open |  |
| F206 | Sidechain compression | Open |  |
| F207 | Multicam sync | Open |  |
| F208 | Live-cut viewer | Open |  |
| F209 | Angle override | Open |  |
| F210 | Flatten multicam | Open |  |
| F211 | Auto-proxy | Partial | Manually build a 540p proxy and toggle preview quality. Automatic scheduling remains open. |
| F212 | Render cache | Open |  |
| F213 | Optimized-media transcode | Open |  |
| F214 | Hardware decode with fallback | Partial | The native preview path includes a Windows hardware path. End-to-end decoder fallback coverage needs verification. |
| F215 | GPU effects pipeline | Open |  |
| F216 | Low-memory mode | Open | No configurable RAM budget or adaptive task throttling identified. |
| F217 | Effect cost meter | Open |  |
| F218 | Background task manager | Partial | Job progress, errors and cancellation. Multi-job scheduling remains open. |
| F219 | Cache manager | Open | No user-facing cache-size, relocation or purge workflow identified. |
| F220 | Performance panel | Open |  |
| F221 | Chunked export with resume | Open |  |
| F222 | Pre-flight checks | Partial | Missing source and range validation. Full delivery preflight remains open. |
| F223 | Timeline interchange | Open |  |
| F224 | Subtitle formats | Implemented | Import and export SRT and WebVTT. |
| F225 | Pro codecs | Open | No selectable ProRes or DNxHR output profiles identified. |
| F226 | Stems and per-track export | Open |  |
| F227 | Batch export | Partial | Aspect-ratio batch export. Multiple independent timelines and version scheduling remain open. |
| F228 | QC checks | Open |  |
| F229 | Alpha-video export | Open |  |
| F230 | Frame-rate conversion | Partial | Export frame-rate override. Optical flow and pulldown remain open. |
| F231 | Review burn-ins | Open |  |
| F232 | Embedded metadata and captions | Open |  |
| F233 | Review links | Open |  |
| F234 | Comments as markers | Open |  |
| F235 | Named versions and history | Implemented | Named local versions and comparison. |
| F236 | Shared library and project sync | Open |  |
| F237 | Roles and permissions | Open |  |
| F238 | Approval states | Open |  |
| F239 | Project locking and merge | Open |  |
| F240 | Activity log | Open |  |
| F241 | Rich text engine | Partial | Styled titles and text presets. Mixed rich formatting in one title remains open. |
| F242 | Complex-script shaping | Partial | Unicode subtitle and title support. Full complex-script and RTL tests remain open. |
| F243 | Font manager | Open |  |
| F244 | Reusable text styles | Partial | Reusable built-in title and caption presets. Saving arbitrary custom text styles remains open. |
| F245 | Shape layers | Partial | Shape masks and procedural graphics. General editable vector shape layers remain open. |
| F246 | SVG and vector import | Open |  |
| F247 | Lottie and OGraf import | Open |  |
| F248 | Data-driven titles | Partial | Some title recipes support data-like fields. General data import remains open. |
| F249 | Subtitle track editor | Partial | Editable caption clips and subtitle files. Dedicated subtitle track editor remains open. |
| F250 | Counters, timers and progress generators | Partial | Counter and progress presets. Verify general timeline generator controls. |

## AI Assist

| ID | Requirement | Status | Evidence or remaining behavior |
| --- | --- | --- | --- |
| F251 | Silence remover (L) | Implemented | Configurable local pause scan, preview and edit. |
| F252 | Filler and repeat remover (L) | Partial | Recognizes filler and repeated words and offers cuts. False-start detection remains open. |
| F253 | Text-based editing (L) | Partial | Word cuts and sentence reordering inside a selected shot. Multi-source transcript editing remains open. |
| F254 | Paper edit (L) | Open |  |
| F255 | Retake finder (L/C) | Open |  |
| F256 | Scene and shot detection (L) | Open |  |
| F257 | Talking-head tightener (L) | Partial | In-shot pause and filler cleanup. Combined automatic talking-head assembly remains open. |
| F258 | Long-to-shorts (C) | Open |  |
| F259 | Auto-assemble to music (L) | Open |  |
| F260 | Script-to-rough-cut (L/C) | Open |  |
| F261 | Chapter generator (L/C) | Partial | Chapters from markers. Automatic topic detection remains open. |
| F262 | Active-speaker multicam (L/G) | Open |  |
| F263 | Batch dead-air trim (L) | Open |  |
| F264 | Auto B-roll (C/L) | Open |  |
| F265 | Recap and trailer builder (C) | Open |  |
| F266 | Podcast-to-video (L) | Open |  |
| F267 | Visual semantic search (G) | Open |  |
| F268 | Speech search (L) | Partial | Caption and title search. Search across transcribed source media remains open. |
| F269 | Face and person tagging (L/G) | Open |  |
| F270 | OCR search (L) | Open |  |
| F271 | Auto-tags and smart bins (G) | Open |  |
| F272 | Quality flags (L) | Open | No source quality flagging workflow identified. |
| F273 | Similar-shot finder (G) | Open |  |
| F274 | Auto clip titles (L) | Open |  |
| F275 | Auto-captions (L) | Partial | Local Windows speech recognition and timed words. Languages depend on installed recognizers. |
| F276 | Animated caption styles (L) | Implemented | Animated caption presets. |
| F277 | Caption auto-format (L) | Open |  |
| F278 | Custom dictionary and mixed-language speech (L) | Open |  |
| F279 | Keyword emphasis (L/C) | Partial | Animated caption recipes highlight words. Automatic keyword emphasis remains open. |
| F280 | Translation and bilingual captions (C) | Open |  |
| F281 | Speaker labels (L/G) | Open |  |
| F282 | Auto-dubbing (C) | Open |  |
| F283 | Bleep and mute (L) | Open |  |
| F284 | Subtitle QA (L) | Open |  |
| F285 | Background remover (G/L) | Partial | Locally rendered image and video cutout. Higher-detail edge refinement needs verification. |
| F286 | Click-to-mask and track (G) | Open |  |
| F287 | Mask edge controls (G) | Partial | Manual mask feather, opacity and expansion. AI-specific matte edge refinement remains open. |
| F288 | Background replace (G) | Partial | Combine a cutout with a separate underlying track. One-step AI replace remains open. |
| F289 | Auto-reframe (G/L) | Partial | Guided point tracking writes portrait or square framing keys for one clip. Automatic speaker detection remains open. |
| F290 | Auto punch-in (L) | Partial | Punch-in motion presets and guided reframing. Automatic emphasis-triggered edits remain open. |
| F291 | Object and people remover (G/C) | Open |  |
| F292 | Auto-blur (L/G) | Open |  |
| F293 | Face retouch (G) | Open |  |
| F294 | Eye-contact correction (C/G) | Open |  |
| F295 | Relight (G/C) | Open |  |
| F296 | Upscale and restore (G) | Open |  |
| F297 | Frame interpolation (G) | Open |  |
| F298 | Video denoise (G) | Open |  |
| F299 | One-click Auto Color (L) | Open |  |
| F300 | Look from reference (L) | Open |  |
| F301 | Depth effects (G) | Open |  |
| F302 | Sky and background enhance (G) | Open |  |
| F303 | Auto-fix flicker and lens issues (L) | Open |  |
| F304 | Screen-recording polish (L) | Open |  |
| F305 | Black-bar trim (L) | Open |  |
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
| F361 | Headless render | Open | No public headless rendering command identified. |
| F362 | Embeddable player | Open |  |
| F363 | Code-clip sandbox | Open |  |
| F364 | Template packaging | Open |  |
| F365 | Scripting API | Open |  |
| F366 | MCP server | Open |  |
| F367 | Agent safety | Open |  |
| F368 | Macro recorder | Open |  |
| F369 | Watch-folder automations | Open |  |
| F370 | Headless CLI batch | Open |  |
| F371 | Open project schema | Partial | .cutlane uses versioned JSON. Public schema and diff guarantees remain open. |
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
| F389 | Local-only mode | Partial | Editing and native export are local. Comprehensive offline-only mode remains open. |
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
