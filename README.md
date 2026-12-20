# Cutlane

Cutlane is a local video editor for Windows. Edit on a multitrack timeline, automate cuts from the command line, or let an agent control the editor. The desktop workspace includes a media library, layered preview and Inspector.

| To get started | Choose |
| --- | --- |
| Edit by hand | [Download the latest stable Windows installer](https://github.com/motionedits246-max/Cutlane/releases/latest) and open a project in [Home](#home-and-workspaces). |
| Edit with an AI agent | [Run the PowerShell installer](#install-on-windows-x64) to get the agent-enabled editor, CLI, renderer, media tools and skill. |
| Automate an edit from source | [Try a cut without the GUI](#try-a-cut-without-the-gui) or [connect to a live editor session](#run-the-windows-editor-under-agent-control). |

[AI Studio](#ai-studio) · [Timeline tools](#project-source-and-timeline-tools) · [Background removal](#background-removal-and-presets) · [Build from source](#build-from-source)

## Control Cutlane from an agent

The [Cutlane skill](.agents/skills/cutlane/SKILL.md) teaches an agent to inspect a project, preview edits, save a working copy and verify the export. The CLI and MCP server expose 63 tools. File mode handles unattended edits. A live Windows session adds the editor's command palette, Inspector, installed presets and composited exports.

### Install on Windows x64

Open **PowerShell** and run the following command. It downloads and runs [setup.ps1](setup.ps1) from `main`. The installer stays in the terminal and asks for approval before downloading the editor or missing dependencies.

```powershell
curl.exe -fsSL https://raw.githubusercontent.com/motionedits246-max/Cutlane/main/setup.ps1 | Out-String | Invoke-Expression
```

1. Use **Up/Down** to move and **Space** to toggle agents. Setup preselects the CLIs it detects on PATH and in common per-user locations.
2. Press **Enter** to review the folders and downloads. Press **Y** to install the [agent prerelease](https://github.com/motionedits246-max/Cutlane/releases/tag/agent-windows-241a957b). It includes FFmpeg and FFprobe. Setup reuses Node.js 24+ or offers a private Node.js 24 runtime. It also checks for Microsoft WebView2, which the live editor needs.
3. Restart your agent. Try the request below with the path to a local video longer than four seconds.

> Use Cutlane to cut seconds 2–4 from `C:\Videos\input.mp4` and close the gap. Keep the source intact. Save a new project, export an MP4 and verify that the result is two seconds shorter.

### Terminal controls

| Key | Terminal controls |
| --- | --- |
| **A** / **C** | Select all detected agents or clear the selection |
| **T** | Cycle through Ocean, Orchid, Amber and Paper |
| **M** | Toggle the moving playhead and download spinner |
| **Up/Down** or **Page Up/Down** | Scroll a long review |
| **Esc** | Return from review or quit from the agent list |
| **N** / **Q** | Decline changes on review or quit setup |

The terminal panel needs at least 62 columns and 20 rows. Smaller or redirected sessions use numbered prompts. Set a starting theme and disable motion with `.\setup.ps1 -Theme Paper -NoAnimation`. Use `-Console` for the numbered prompts in any terminal.

### Supported agents

| Client | CLI command | Default skill directory |
| --- | --- | --- |
| Claude Code | `claude` | `~/.claude/skills/cutlane` |
| Codex | `codex` | `~/.agents/skills/cutlane` |
| OpenCode | `opencode` | `~/.config/opencode/skills/cutlane` |
| GitHub Copilot CLI | `copilot` | `~/.copilot/skills/cutlane` |
| Gemini CLI | `gemini` | `~/.gemini/skills/cutlane` |

Some clients also discover shared skill folders, especially `~/.agents/skills`. Setup respects `CLAUDE_CONFIG_DIR` and `XDG_CONFIG_HOME`. If you select an undetected client, setup separately asks whether to install it with WinGet, use an existing npm installation for Gemini, or open its official instructions if neither option applies. Declining keeps the skill. Accounts and MCP configuration remain untouched. Optional AI models can download when first used.

### Verify or repair an installation

To update, rerun the [PowerShell command](#install-on-windows-x64), select your agents again and restart them after setup finishes. If you have build `423e5a27`, update before using a dissolve on a clip with animated scale. The new renderer keeps the dissolve and scale keyframes together.

The app lives in `%LOCALAPPDATA%\Programs\Cutlane-Agent`. Setup verifies SHA-256 for Cutlane and private Node downloads and checks the Microsoft signature before executing a WebView2 installer. Rerun setup to repair damaged package files. It backs up changed skills and copies the same instructions to each selected agent.

To verify which build and Node executable the skill uses, run this in PowerShell after installation.

```powershell
$install = Get-Content -Raw -Encoding UTF8 "$env:LOCALAPPDATA\Programs\Cutlane-Agent\active.json" | ConvertFrom-Json
$install
& $install.node (Join-Path $install.directory 'cutlane-ai-cli.mjs') --list-tools
```

For a checkout or a saved copy of the script, run these separately. The first command only reports local status.

```powershell
.\setup.ps1 -CheckOnly
.\setup.ps1 -Console
.\setup.ps1 -Agents claude,codex,opencode
```

For unattended installation, `.\setup.ps1 -Agents detected -Yes` accepts the listed dependencies automatically. It skips optional client installs and stops if no supported clients are detected.

### Choose an editing tool

| Task | CLI or MCP tools |
| --- | --- |
| Inspect and trim | `project.get_state`, `timeline.trim_clip`, `timeline.cut_range` |
| Animate a clip or mask | `timeline.set_keyframes`, `timeline.edit_mask_keyframe` |
| Grade footage | `color.apply_grade`, `color.edit_node` |
| Mix and master audio | `audio.set_bus`, `audio.master`, `desktop.measure_loudness` |
| Remove or replace a background | `desktop.select`, `desktop.remove_background`, `desktop.replace_background` |
| Render and export | `export.render` for a saved project or `desktop.export` for the live timeline |

Use `--list-tools` for the complete argument schemas. Tools starting with `desktop.` require a [live session](#run-the-windows-editor-under-agent-control). Within a session, `desktop.list_actions` shows commands available for the current selection.

### Try a cut without the GUI

Use Node 24, FFmpeg and FFprobe. In a checkout, run the commands below from the repository root. No npm install is needed for file edits.

```powershell
$cli = ".\scripts\cutlane-ai-cli.mjs"
node $cli --list-tools
@{mediaPath="input.mp4"} | ConvertTo-Json | node $cli --project source.cutlane --exec project.create --args-file -
node $cli --project source.cutlane --inspect
@{start=2;end=4;ripple=$true} | ConvertTo-Json | node $cli --project source.cutlane --exec timeline.cut_range --args-file - --dry-run
@{start=2;end=4;ripple=$true} | ConvertTo-Json | node $cli --project source.cutlane --exec timeline.cut_range --args-file - --output edit.cutlane
@{engine="cuts";outPath="edit.mp4"} | ConvertTo-Json | node $cli --project edit.cutlane --exec export.render --args-file -
```

Use a source longer than four seconds. The example removes seconds 2–4 and saves a sibling project so the original and relative media paths stay intact. Use `--plan edits.json` for ordered edits with one undo step. Commands return JSON. On failure read stderr and the nonzero exit status. The default file edit saves in place. Existing exports and copies are protected.

The `cuts` engine supports one contiguous track of plain video with embedded audio, volume and speed adjustments. The default `native` engine uses [cutlane-render](docs/project-format.md#headless-rendering). Use the Windows editor for titles and effects that need the browser renderer.

### Run the Windows editor under agent control

Download [Cutlane-Agent-Windows-x64.zip](https://github.com/motionedits246-max/Cutlane/releases/download/agent-windows-241a957b/Cutlane-Agent-Windows-x64.zip). Extract the entire package and keep `media-tools` alongside the executables. The portable bridge is `cutlane-ai-cli.mjs` at the package root. Place a working copy of your project next to it or use an absolute project path.

```powershell
$cli = ".\cutlane-ai-cli.mjs"
$session = Join-Path $env:TEMP ("cutlane-" + [guid]::NewGuid())
node $cli --launch-desktop .\cutlane.exe --session $session --project .\edit.cutlane
node $cli --session $session --inspect
@{query="color"} | ConvertTo-Json | node $cli --session $session --exec desktop.list_actions --args-file -
```

Wait for the correct project to open. Use `--session $session` for edits, `desktop.save` for a revision-checked save, and `desktop.export` to submit an export job. Match the returned `jobId` to `jobs[].id` in `--inspect` and check `state` until it reaches `done`, `failed` or `canceled`. Inspect `detail` if the job fails. See the [skill](.agents/skills/cutlane/SKILL.md) for background removal, grading, automation curves, mastering, controls and export settings.

For MCP, configure the command `node` with arguments `["C:/Cutlane/cutlane-ai-cli.mjs", "--stdio", "--session", "C:/path/to/session"]` using the exact directory returned at launch. Give this directory only to trusted local clients. Any process with write access can submit editor actions. Closing that editor stops the session. Normal launches leave the session bridge off. The restricted per-project MCP profiles from AI Studio remain separate.

### Check the agent tools

- `npm run test:agent` exercises CLI and MCP calls, shared editor operations, undo, permissions, local session transport and the standalone package.
- `npm run test:agent-media` uses generated footage and verifies frames, sound, duration and source preservation.
- `node scripts/check-agent-windows.mjs agent-windows` exercises a staged Windows build with WebView2. See the [packaging workflow](.github/workflows/agent-windows.yml) for build steps.

## Windows builds

Open the latest successful [Build Windows editor run](https://github.com/motionedits246-max/Cutlane/actions/workflows/build-windows.yml). Download **Cutlane-Windows-x64-Setup** to install, or **Cutlane-Windows-x64-EXE** for the portable package. Extract all files and keep the `media-tools` folder beside the portable executable.

## Home and workspaces

Cutlane opens Home with shortcuts for creating and opening projects, tools, and a searchable Recent Projects grid. Select the recovery draft card in Recent Projects to restore it. The Photo workspace opens a still image for crop, rotation and color adjustments. To save a frame from the timeline, choose PNG or JPEG in Export. Motion title templates include scale and lower-third reveals.

Use **+** on the timeline tab strip to add an independent timeline. Double-click a compound clip to edit its contents. The **Compound clips** manager lists placements across the project and can rename or open them. Export uses the active timeline. Project files keep all timelines and share imported media and canvas settings.

Use **Ctrl+C**, **Ctrl+V**, **Ctrl+D** and **Ctrl+A** for timeline copy, paste, duplicate and select all. **Ctrl+G** creates a compound. The keyboard icon opens editable bindings. Use trackpad pinch or **Ctrl+wheel** over the timeline to zoom, and two-finger scrolling to pan. The **+** at the seam between adjacent clips opens the transition picker.

The **Color** workspace supports serial grades on individual visual clips and compounds. It includes lift, gamma and gain wheels and RGB values, exposure, contrast, temperature, tint, saturation, hue, linked and per-channel curves, a preview bypass and four source scopes. Scopes sample source media available to the viewer.

## AI Studio

Open **AI Studio** with **Ctrl+Shift+A**. **API** is the in-app chat: it can inspect the current timeline, run several editor tools in order, and answer using their results. Expand **Tool activity** to see what ran. Recent completed messages stay on this device for the current project; API requests include recent context and current timeline details. **New chat** clears that project's conversation.

In **AI settings → API**, choose **Add provider** for an OpenAI-compatible Chat Completions endpoint or an Anthropic-compatible Messages endpoint. Enter its API base URL, choose a listed model or enter a model ID, and add a key if required. Remote endpoints must use HTTPS. Desktop keys are kept in Windows Credential Manager.

**CLI bridge** is separate from in-app chat. Save the project, then add a coding-agent profile and export its Cutlane MCP configuration for the external agent. You can also ask in API chat to “Add a CLI coding agent named Review Agent using the executable review-agent.” Review and save the suggested profile explicitly. Creating a profile leaves external agent installation and startup to you. New custom profiles start with edit permissions off.

Try “How many clips are on the timeline?” or “Make a whoosh sound effect and add it at the playhead.” Sound effects are rendered locally as editable stereo WAV clips. A supported effect can also be requested for **Media Library only**. This synthesizer is for sound effects, not speech or full songs.

## Project, source and timeline tools

- Use **Ctrl+K** to find a command or preset. **Ctrl+F** searches the active timeline for clips, captions, effects and markers. **Ctrl+J** jumps to a timecode.
- Double-click media to open the Source viewer. Mark **In** and **Out**, then drag the range to the timeline or use **Edit at playhead** for a targeted insert or overwrite. **Shift+F** matches a selected timeline clip to its source frame. **Alt-drag** compatible media onto a clip to replace its source while keeping timeline timing and attributes.
- **Ctrl+B** splits selected clips and **Ctrl+Shift+B** splits all unlocked tracks. Use the clip context menu to detach audio or copy and paste attributes. Export can render selected clips. The command palette can copy a chapter list from markers.
- Open **Caption files** from the project menu to import or export SRT or WebVTT. Imports start at the active playhead and become editable caption clips.
- For automatic language detection, open **Captions → Speech settings** and select a local [whisper.cpp executable](https://github.com/ggml-org/whisper.cpp/releases) and a [multilingual model](https://huggingface.co/ggerganov/whisper.cpp/tree/main) such as GGML's ggml-base.bin. You can also select an installed Windows speech language.
- Windows checks GitHub at startup and hourly for stable Cutlane releases. In **Settings → Updates**, check manually, download or resume a paused update, and open the verified installer. Cutlane saves unsaved edits as a recovery draft before opening setup. Local-only mode turns off checks and downloads.
- On Windows, use **Import media folder** for a folder and its subfolders. When sources go missing, select **Relink missing media from folder**. **Collect project with media** creates a movable folder with the project and media copies.

- Use **J**, **K** and **L** to rewind, pause and play forward. Repeating **J** or **L** increases speed. Open the Source viewer and use **,** to insert or **.** to overwrite at the playhead.
- **Ctrl+X** cuts unlocked selected clips. Cut and copy preserve media references when moving clips between projects. Use **Alt+drag** on empty timeline space for box selection or **Shift+A** to select clips from the playhead onward.
- Choose **Insert freeze frame** from a video clip's context menu and drag the new still's end to adjust the hold. Use the timeline microphone button to record a voice-over at the playhead. Right-click a track to adjust its height.
- The command palette can remove unused tracks and close timeline gaps while keeping overlapping audio and video aligned. Drag the small audio handles on a clip to adjust its fades.

- Open **Advanced trim** from the command palette for frame-based ripple, roll, slip and slide edits. Mark source and timeline In/Out points to fit a shot or ripple-replace a range. Save named subclips in the Source viewer.
- Use **Check subtitles** to inspect overlap, reading speed, long lines and coverage against a reference caption file. Timeline markers can carry review comments that can be resolved and reopened.
- Export 10-bit ProRes, DNxHR, AV1 or HEVC, PNG sequences, and WAV stems by audio role or track. Save or import export profiles, add review overlays and chapters, or line up exports in **Background jobs**.
- [Project format and headless rendering](docs/project-format.md) documents the local file schema and the batch renderer.

## History, delivery and speech editing

- Save a project to keep undo and redo when you reopen it. Recovery drafts and collected project copies also retain history. Open **Project versions** from the project menu or command palette to save a named snapshot, compare it with the active timeline, open a copy or restore it.
- In Media, use the list view, nested bins, ratings, labels and favorites to organize assets. Move the pointer across a video thumbnail to scrub it. On Home, pin projects to keep them at the top of Recent Projects.
- Use **Ctrl+Left / Ctrl+Right** for a one-frame nudge, or add **Shift** for ten frames. **Shift+T** cycles between moving a clip, trimming its start and trimming its end. **Shift+Left / Right** steps by a second. **Alt+Up / Down** steps by five seconds. **Up / Down** goes to the previous or next edit.
- Use the Preview menus for a grid, title-safe or vertical social guide, and select a checkerboard or custom preview background. The headphone button solos a track.
- In **Export**, select **Multiple aspect ratios** and choose from 16:9, 9:16 and 1:1. Cutlane renders each requested output from the same timeline or selected range into one folder. Jobs shows progress and lets you cancel the remaining outputs.
- Select a clip with audio, then open **Speech editing** from **Ctrl+K** or the clip menu. Scan for pauses, set how much breathing room to keep, and preview before removing them. Windows speech recognition supplies a timed transcript for word cuts, filler and repeat suggestions, and sentence reordering within the selected shot.
- To reframe a shot, select it and open **Track subject and reframe to 9:16** or **1:1** from **Ctrl+K**. Click a detailed point on the subject in the first frame. Cutlane follows the point and writes editable framing keyframes. This changes the project canvas dimensions and replaces the selected shot's framing.
- The project **Edit log** records applied speech edits and guided reframes. The latest logged edit can be reverted there while it remains the latest project change.

## Editing

Cutlane supports pointer-based asset drops on Windows. Drag between rows or onto the new-track area to make a layer. The highest visual track renders in front. Drop a Cross Dissolve or Wipe Right on the cut between two adjacent video or image clips. Drag an effect to create a timed layer that affects the tracks below it, or select a visual clip and click the effect to attach it to that clip. Drag a text preset onto a title track, type in the inspector and move the text directly in the viewer. The Ratio button beneath the viewer opens aspect presets, a resolution row and custom dimensions.

Select a clip for its properties. Press **Alt+K** or click a diamond to toggle keyframes. Use **Alt+Left / Alt+Right** to jump between them, **Q / W** to trim to the playhead, and **F** to fit the timeline. Double-click a track name to edit it. Use **Ctrl+click** to select multiple audio and visual clips, then right-click and choose **Create compound clip**. You can move, trim, split or break apart the compound on the timeline.

Select an image or video clip, then choose **Clip properties → Mask**. Pick a shape, drag anywhere inside it to move it, drag the diagonal handle to resize it, and use feather, expansion, opacity, inversion and mask combinations to refine the reveal. Press **Alt+Shift+K** to toggle a mask keyframe. Choose **Custom** to click out a polygon in the viewer. Close the shape and drag its corners to refine it. Masks and keyframes carry through to MP4 export.

Use **M** for a named timeline marker, **[ / ]** to jump between markers, or **I / O** to mark a range. Use the loop button to repeat it in preview. Select **Marked In / Out** in Export to render that section.

Use **Render preview** for a marked range of up to one minute. Cutlane caches the first 15 seconds from the playhead when no range is marked. The timeline shows when the preview is queued, ready or stale. Any edit invalidates the cached playback.

For a resumable H.264 MP4 export of a native-renderable project, run the following command. The final number is the chunk length in seconds.

```powershell
cutlane-render resume .\Project.cutlane .\Project.mp4 20
```

Run the same command after an interruption. Keep the adjacent `.cutlane-resume` folder so Cutlane can verify and reuse complete chunks.

See the [407-feature master blueprint coverage](docs/master-blueprint-coverage.md) and the [earlier editing feature matrix](docs/editor-feature-matrix.md).

- **Import** a local video, image or audio file. Add it to the timeline with the plus button or drag it from the media bin to a matching track.
- Drag to move a clip, use its edges to trim, or press **Ctrl+B** to split at the playhead. **Snap**, **Ripple**, track lock, mute, visibility, and undo/redo are available.
- Add an editable title or caption, adjust framing, speed, color, opacity and volume, and add motion keys. Apply looks, stack effects and apply fades from the library.
- Create a 540p proxy for difficult footage. The viewer's Auto and Proxy modes use a proxy when one is available. Export uses original media.
- Save a **.cutlane** project to reopen it later. Source media stays in its current location. Recover the latest background draft from the project menu.
- **Export** supports H.264 and HEVC MP4, VP9 WebM, animated GIF/WebP/APNG, MP3/WAV audio, and PNG/JPEG still frames. Set an output frame rate or video bitrate in the export dialog. Jobs shows progress and cancellation. Available encoders depend on the installed FFmpeg build and Windows hardware.
- **Social delivery preset** in Export configures Shorts, Reels or TikTok and checks duration, resolution, file size and loudness. In the editing viewer, **Show before preset** compares the latest preset edit with the applied result.
- Use **Reverse playback** in Speed or search for it in the command palette. The reversed source is generated in bounded chunks and can be switched back to forward playback.
- The command palette can insert linked timelines, vector shapes, device frames, and branded titles. Use Motion to apply a keyframed animation or edit position points and curve handles in the viewer.
- Export can queue a list of timelines or saved versions to one folder. Delivery options include optical flow, inverse telecine, 5.1 channels and selectable subtitles.

## Background removal and presets

Select an image or video clip and open **Cutout**. **Remove background** downloads ONNX Runtime and the U²-Net compact model on first use, then creates a local transparent copy. Video progress appears in **Jobs**. The original source stays in the project and can be restored from the same panel. Cutout copies use at most 1920 pixels on the long edge and 30 FPS for video. Chroma key runs without the cutout download and supports a chosen color, tolerance, and edge softness.

The Text, Transitions, Animations, Effects, and Filters panels show preset previews. Click **Download** on a preset once to cache its recipe, then click or drag the preset to use it. Projects save the applied settings. The catalog is versioned under `preset-packs/`.

The compact cutout model is [U²-Net](https://github.com/xuebinqin/U-2-Net) by Qin et al. (Apache-2.0), using the [ONNX weights published by rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0). The optional inference DLL is [Microsoft ONNX Runtime](https://github.com/microsoft/onnxruntime), version 1.22.0 (MIT).

## Build from source

Install the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) and Node.js 22.12 or later. From the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Prepare-MediaTools.ps1
$env:CUTLANE_FFMPEG_DIR = (Resolve-Path .\media-tools).Path
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-Preview.ps1
```

Use GitHub Actions to create both the portable package and the NSIS installer. The workflow pins and verifies the separate Windows FFmpeg binaries and packages their notices.

## Implementation status

The editing viewer currently uses WebView2 video surfaces, with CSS preview approximations for the FFmpeg effects. The Rust host manages Windows file dialogs, project files and native media jobs. FFmpeg processes provide probing, waveform generation, proxies, compositing and export. The C++ D3D11 presenter from the viewport spike remains in `native/` for native playback integration. Automatic cutout runs in a separate CPU worker process.

The Windows build tests the D3D11 shader through Microsoft's WARP software renderer. For simulated capture, build the frontend and run `node scripts/check-virtual-capture.mjs <chromium-path>` with FFprobe on PATH. On a machine with an NVIDIA codec-capable GPU, run `python scripts/check-nvidia-codecs.py` with FFmpeg and FFprobe on PATH to test NVENC and NVDEC with generated footage.

An interactive Windows test is the qualification step for GPU performance, audio sync, WebView2 compatibility and the low-end PC targets. FFmpeg credits and corresponding source links are in each packaged `media-tools` directory. The filter-gallery photo is by [Felix Rottmann on Unsplash](https://unsplash.com/photos/a-small-village-nestled-in-a-mountain-valley-at-dusk-BaFoAsawNcI).

## Presets and plugins

- [Preset catalog and release workflow](docs/preset-releases.md)
- [Plugin authoring and permissions](docs/plugins.md)
