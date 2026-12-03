# Cutlane feature matrix

This matrix tracks 204 features and acceptance criteria from Cutlane's editor audit. Available means that the functionality ships in the current editor. Partial means that a named part of the workflow is available. Open entries still require implementation. The matrix incorporates workflows documented by CapCut, Premiere, DaVinci Resolve and Kdenlive. See the [research and audit](editor-feature-audit.md) for the source material.

| Area | Available | Partial | Open |
| --- | ---: | ---: | ---: |
| 1. Media import and organization | 19 | 2 | 3 |
| 2. Tracks, layers and timeline editing | 35 | 4 | 7 |
| 3. Clip properties, canvas and viewer | 26 | 4 | 10 |
| 4. Keyframes, transitions and effects | 26 | 8 | 6 |
| 5. Editor completeness, export and performance | 10 | 10 | 10 |
| 6. Masking and editing workflow details | 21 | 1 | 2 |
| **Total** | **137** | **29** | **38** |

## 1. Media import and organization

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 001 | Drag video from the bin to the timeline. | Available |  |
| 002 | Drag a still image from the bin to the timeline. | Available |  |
| 003 | Drag audio from its bin to an audio lane. | Available |  |
| 004 | Preserve Explorer file drops into the desktop app. | Available |  |
| 005 | Show a drag preview that follows the pointer. | Available |  |
| 006 | Display compatible and invalid drop zones. | Partial | Targets indicate drop placement. Invalid-drop feedback is limited. |
| 007 | Cancel a drag with Escape or pointer cancellation. | Available |  |
| 008 | Let the plus button add an asset without dragging. | Available |  |
| 009 | Double-click an asset to preview or insert a source range. | Available | Use Add in the Source viewer. |
| 010 | Place the imported clip at the drop time. | Available |  |
| 011 | Accept a multi-file picker selection without silently truncating it. | Available |  |
| 012 | Keep successfully imported files when others fail. | Available |  |
| 013 | Show the filename in each import error. | Partial | Errors surface in a status row without an import report. |
| 014 | Read media duration and dimensions from the file. | Available |  |
| 015 | Distinguish images, audio and video. | Available |  |
| 016 | Preserve files with Unicode names. | Available |  |
| 017 | Relink a missing source without replacing its timeline edits. | Available |  |
| 018 | Search assets by name. | Available |  |
| 019 | Sort assets by name, duration and time added. | Available |  |
| 020 | Support folders, bins and labels. | Open |  |
| 021 | Add favorites for reusable media. | Open |  |
| 022 | Import image sequences as a single asset. | Open |  |
| 023 | Add source preview and source in/out points. | Available |  |
| 024 | Import separate audio, image and video selections in one pass. | Available |  |

## 2. Tracks, layers and timeline editing

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 025 | Remove the fixed clip-count limit. | Available |  |
| 026 | Remove the fixed track-count limit. | Available |  |
| 027 | Remove the fixed media-count limit. | Available |  |
| 028 | Keep ruler labels available as the user scrolls to late time ranges. | Available |  |
| 029 | Render upper visual tracks in front in the viewer. | Available |  |
| 030 | Render upper visual tracks in front in the exported file. | Available |  |
| 031 | Create a video layer by dropping above or between compatible tracks. | Available |  |
| 032 | Create an audio lane by dropping into a new-track zone. | Available |  |
| 033 | Support still images and video on the same visual tracks. | Available |  |
| 034 | Move existing clips to another compatible track. | Available |  |
| 035 | Create a layer by dragging an existing clip into a new-track zone. | Available |  |
| 036 | Keep an occupied video lane from silently replacing a clip. | Available |  |
| 037 | Keep locked tracks protected during drops and trims. | Available |  |
| 038 | Provide track mute. | Available |  |
| 039 | Provide track visibility. | Available |  |
| 040 | Provide track lock. | Available |  |
| 041 | Reorder visual tracks. | Available |  |
| 042 | Reorder audio tracks. | Available |  |
| 043 | Rename tracks. | Available |  |
| 044 | Remove empty tracks and protect tracks with content. | Available |  |
| 045 | Add tracks using the toolbar. | Available |  |
| 046 | Move a clip with undoable transactions. | Available |  |
| 047 | Trim a clip from the head. | Available |  |
| 048 | Trim a clip from the tail. | Available |  |
| 049 | Split at the playhead. | Available |  |
| 050 | Duplicate and delete a clip. | Available |  |
| 051 | Snap to clip boundaries and the playhead. | Available |  |
| 052 | Temporarily bypass snapping with a modifier. | Available |  |
| 053 | Ripple downstream edits on the same track. | Available |  |
| 054 | Toggle thumbnails or waveforms on dense timelines. | Open |  |
| 055 | Add box and multi-selection. | Partial | Ctrl/Shift-click selects multiple clips. Box selection is open. |
| 056 | Add linked audio/video selections. | Open |  |
| 057 | Group and ungroup clips. | Available | Create, open, rename, grade or break apart audio/visual compounds. |
| 058 | Lift a range without closing the gap. | Partial | Delete and trim work on clips. Marked-range lift is open. |
| 059 | Extract a range and close the gap. | Open |  |
| 060 | Add slip and slide tools. | Open |  |
| 061 | Add rolling trim between neighboring clips. | Open |  |
| 062 | Add insert and overwrite edit modes. | Available |  |
| 063 | Add track targeting and sync locks. | Open |  |
| 064 | Pan, zoom and fit the whole timeline. | Available |  |
| 065 | Add zoom around the playhead and pointer. | Partial | Zoom and Fit work. Cursor-centered zoom is open. |
| 066 | Add named markers and marker navigation. | Available |  |
| 067 | Add in/out range markers. | Available |  |
| 068 | Add loop playback of a marked range. | Available |  |
| 069 | Add clip, track and marker context menus. | Partial | Timeline clips have a context menu. Track and marker context menus are open. |
| 070 | Add timeline edge auto-scroll during drags. | Open |  |

## 3. Clip properties, canvas and viewer

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 071 | Open clip properties whenever a timeline clip is explicitly selected. | Available |  |
| 072 | Show project details when the timeline selection is cleared. | Available |  |
| 073 | Keep drawing and seeking responsive while the Inspector stays open. | Partial | Seeking remains available. Low-end latency needs device profiling. |
| 074 | Use type-specific tabs for visual, audio, text and transition selections. | Available |  |
| 075 | Edit X position. | Available |  |
| 076 | Edit Y position. | Available |  |
| 077 | Edit uniform scale. | Available |  |
| 078 | Edit rotation. | Available |  |
| 079 | Edit opacity. | Available |  |
| 080 | Provide fit and fill framing. | Available |  |
| 081 | Reset the selected clip's transform. | Available |  |
| 082 | Edit constant playback speed. | Available |  |
| 083 | Edit an audio clip's gain. | Available |  |
| 084 | Use dB display for audio gain. | Available |  |
| 085 | Add adjustable audio fade in and out. | Available |  |
| 086 | Align a clip to canvas edges and center. | Partial | Position presets exist. Exact edge alignment is open. |
| 087 | Add flip horizontal and vertical. | Available |  |
| 088 | Add crop with in-viewer handles. | Partial | Numeric crop exists. Viewer crop handles are open. |
| 089 | Add independently linked or unlinked X/Y scale. | Open |  |
| 090 | Add anchor/pivot controls. | Open |  |
| 091 | Add blend modes. | Open |  |
| 092 | Add shape masks and feather controls. | Available | Shape presets, custom polygons, feathering and positioning. |
| 093 | Add chroma key with threshold and spill controls. | Open |  |
| 094 | Add automatic background removal. | Open |  |
| 095 | Add retouch only after original processing supports it. | Open |  |
| 096 | Add stabilization analysis and preview. | Open |  |
| 097 | Add project and source aspect-ratio readouts. | Available |  |
| 098 | Open the ratio chooser from the preview transport bar. | Available |  |
| 099 | Match the source aspect with Original. | Available |  |
| 100 | Directly select landscape, portrait and square ratios. | Available |  |
| 101 | Include 4:3, 3:4, 2:1, 2.35:1 and 1.85:1. | Available |  |
| 102 | Set canvas resolution from the ratio menu. | Available |  |
| 103 | Set custom even pixel dimensions. | Available |  |
| 104 | Apply canvas changes to export dimensions. | Available |  |
| 105 | Keep preview playback quality controls independent of output resolution. | Available |  |
| 106 | Add safe-area guides. | Open |  |
| 107 | Add zoom, pan and viewer fullscreen. | Partial | Viewer fit/fill and fullscreen work. Free navigation is open. |
| 108 | Add frame stepping. | Available |  |
| 109 | Add freeze frame and snapshot. | Open |  |
| 110 | Add comparison view for graded and original shots. | Open |  |

## 4. Keyframes, transitions and effects

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 111 | Add a keyboard shortcut for transform keyframes. | Available |  |
| 112 | Show a diamond next to keyframeable position controls. | Available |  |
| 113 | Show diamonds next to scale, rotation and opacity. | Available |  |
| 114 | Highlight a diamond when an exact key exists at the playhead. | Available |  |
| 115 | Navigate to the previous and next animation keys. | Available |  |
| 116 | Edit a property at a keyframe without changing unrelated properties. | Available |  |
| 117 | Let exact-key removal leave other property channels intact. | Available |  |
| 118 | Keep interpolation after splitting or trimming a clip. | Partial | Trims and splits preserve boundary values. A smooth segment cut in the middle can change tangents. |
| 119 | Preserve animation values across save and reopen. | Available |  |
| 120 | Apply animation in both the viewer and the renderer. | Partial | Video and mask interpolation have preview and export paths. Some text transforms still differ. |
| 121 | Add hold, linear and smooth interpolation. | Available |  |
| 122 | Add an editable Bezier curve and easing presets. | Partial | Smooth/Hold/Linear presets exist. Curve editing is open. |
| 123 | Add keyframe copy, paste and multi-selection. | Open |  |
| 124 | Add an in/out animation preset library. | Open |  |
| 125 | Support speed curves and ramp handles. | Partial | Master and RGB curves are available. HSL curves are open. |
| 126 | Drag a transition preset onto a shared cut. | Available |  |
| 127 | Support video to video transitions. | Available |  |
| 128 | Support video to image and image to video transitions. | Available |  |
| 129 | Support image to image transitions. | Available |  |
| 130 | Reject a drop on a locked lane or an unrelated gap. | Available |  |
| 131 | Show a distinct selectable transition bracket. | Available |  |
| 132 | Edit transition duration. | Available |  |
| 133 | Remove or replace a transition. | Available |  |
| 134 | Provide cross dissolve. | Available |  |
| 135 | Provide a directional wipe. | Available |  |
| 136 | Add dip through black and other transition families. | Partial | Cross Dissolve and Wipe Right ship. Additional families are open. |
| 137 | Add center, start and end alignment with handle diagnostics. | Open |  |
| 138 | Preserve transition metadata on reopen and undo. | Available |  |
| 139 | Drag an effect onto the timeline. | Available | A timed effects layer affects tracks below it. Clicking an effect attaches it to selected visual clips. |
| 140 | Apply a filter to the selected visual clip. | Available |  |
| 141 | Preserve reusable source asset metadata when applying an effect. | Available |  |
| 142 | Keep effect settings local to the edited clip. | Available |  |
| 143 | Reorder and remove stacked effects. | Available |  |
| 144 | Bypass an individual effect. | Open |  |
| 145 | Add effect amount where the effect supports it. | Open |  |
| 146 | Add clip-level color correction. | Available |  |
| 147 | Add temperature, tint and exposure controls. | Partial | Temperature and exposure exist. Tint is open. |
| 148 | Add HSL channels and curves. | Partial | Master and RGB curves are available. HSL curves are open. |
| 149 | Add LUT import and scopes. | Partial | Waveform, parade, histogram and vectorscope sample the selected source. LUT import is open. |
| 150 | Save reusable effect presets. | Open |  |

## 5. Editor completeness, export and performance

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 151 | Add automatic caption generation and manual caption editing. | Partial | Manual caption-like text overlays exist. Automated transcription and dedicated caption tracks are open. |
| 152 | Import and export SRT and VTT captions. | Available |  |
| 153 | Add editable text style, outlines and backgrounds. | Partial | Text size, color, positioning and presets ship. Outlines and backgrounds are open. |
| 154 | Add audio peak meters and clipping feedback. | Open |  |
| 155 | Add pan and stereo routing. | Open |  |
| 156 | Add normalization, noise reduction and EQ. | Open |  |
| 157 | Add audio crossfades. | Open |  |
| 158 | Add audio extraction or detach. | Available |  |
| 159 | Add a standalone track mixer. | Open |  |
| 160 | Add reliable draft recovery. | Available |  |
| 161 | Save portable projects with media collection. | Available |  |
| 162 | Report offline sources before export. | Partial | The renderer identifies missing clips. Preflight summary is open. |
| 163 | Support frame-accurate range export. | Available |  |
| 164 | Add export presets, bitrate and codec controls. | Partial | Resolution and quality presets exist. Manual bitrate and codecs are open. |
| 165 | Expose hardware encoding capability and fallback. | Partial | Available encoder fallback exists. User-facing hardware capability and controls are open. |
| 166 | Keep completed output safe during failed or canceled export. | Available |  |
| 167 | Add an export queue and retry. | Partial | One background export has progress and cancel. Queue and retry are open. |
| 168 | Render long timelines in bounded passes to avoid the Windows process argument limit. | Open |  |
| 169 | Use a shared native preview/export compositor with verified color parity. | Open |  |
| 170 | Keep hardware-decoded frames on the GPU when compatible. | Open |  |
| 171 | Use media proxies and originals in their respective workflows. | Available |  |
| 172 | Virtualize timeline clips and tracks. | Partial | Clip virtualization works horizontally. Track virtualization is open. |
| 173 | Quantify scrubbing latency and dropped frames on 8 GB Windows hardware. | Open |  |
| 174 | Add keyboard navigation, focus indicators and accessible names. | Partial | Core controls have names and focus. A complete keyboard and accessibility review is open. |
| 175 | Document shortcuts in an in-app reference. | Available |  |
| 176 | Allow shortcut remapping. | Open |  |
| 177 | Keep an installer and portable Windows build in CI. | Available |  |
| 178 | Exercise a real edited project during Windows CI. | Available |  |
| 179 | Add subject tracking review, re-seed and confidence gaps. | Partial | The Windows build includes the local runtime. Confidence review and guided reseeding are open. |
| 180 | Add professional interchange and optional multi-sequence projects. | Partial | Independent timelines and nested compounds save in one project. Interchange is open. |

## 6. Masking and editing workflow details

| ID | Feature | Status | Details |
| --- | --- | --- | --- |
| 181 | Circle and ellipse mask presets | Available |  |
| 182 | Square and rectangle mask presets | Available |  |
| 183 | Diamond and triangle mask presets | Available |  |
| 184 | Split and strip mask presets | Available |  |
| 185 | Mask X/Y controls and drag from inside the shape | Available |  |
| 186 | Mask width, height and on-canvas resize handle | Available |  |
| 187 | Rotate masks independently of the clip | Available |  |
| 188 | Linear edge feathering | Available |  |
| 189 | Expand or contract the matte | Available |  |
| 190 | Round rectangle corners | Available |  |
| 191 | Mask opacity | Available |  |
| 192 | Invert the shape | Available |  |
| 193 | Add, intersect and subtract mask coverage | Available |  |
| 194 | Reorder, duplicate, bypass and remove masks | Available |  |
| 195 | Animate mask geometry with keyframes | Available |  |
| 196 | Mask keyframe shortcut and clickable key times | Available |  |
| 197 | Preserve source alpha during mask compositing and MP4 export | Available |  |
| 198 | Filter- or effect-only masking | Open |  |
| 199 | Custom path and Bezier mask editor | Partial | Custom polygons and draggable corners are available. Bezier handles are open. |
| 200 | Attach a mask to a tracked subject | Open |  |
| 201 | Hold, Linear and Smooth mask interpolation | Available |  |
| 202 | Timeline markers with colors, names and navigation | Available |  |
| 203 | Saved In/Out points and loop playback | Available |  |
| 204 | Frame-aligned in/out MP4 export | Available |  |
