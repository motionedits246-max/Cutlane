# AI panel, title bar and system monitor: UI plan

By **Claude**, for **Gemini**. Requested by the owner on 15 Dec. Work on `gemini/photo-studio-complete` (PR #14). No merge, no version change.

Picture of the target: [ai-panel/mock.png](ai-panel/mock.png) (source: [ai-panel/mock.html](ai-panel/mock.html)). Model names in the picture are placeholders.

The owner already approved: window buttons, pointer on dropdowns, screen animations. Do not change how those behave.

## 1. AI panel becomes a sidebar

The current popup is crowded: four tabs, six provider cards and an 18-tool grid. Replace it.

**Layout**
- Docked on the right of the video editor. **No popup, no backdrop, no blur.** The player and timeline stay usable.
- Width 360px, resizable 320-480px. Remember width and open/closed state.
- Window 1280px or wider: it pushes the workspace. Narrower: it takes the Properties column's place while open.
- Toggle with the **AI** button in the title bar and `Ctrl+Shift+A`. Animation: see section 5.

**Header:** title "AI", then three icons: new chat, settings, close.

**Chat (default view)**
- Your message on the right, the AI's short reply on the left.
- Under a reply, one line per edit made, with a tick or an error. Raw JSON arguments stay hidden until the line is clicked.
- One **Undo** button per reply, which undoes all its edits together.
- Footer: up to 3 suggestion chips, prompt box (`Enter` sends, `Shift+Enter` new line), model picker, **Send** (becomes **Stop** while working).

**No key:** one short message and a **Set up** button. No provider cards.

**Settings view (inside the sidebar, with a back arrow)**
- One **Provider** dropdown. Show only that provider's fields.
- API key: masked, with "Saved" and a remove button.
- **Model**: searchable dropdown filled from the provider.
- **Test connection**, showing "Connected" or the real error.
- Closed sections: **Advanced** (base URL), **Coding agents (CLI / MCP)** (one agent dropdown, then its switches and copy buttons), **What AI can do** (plain list of tools).
- Remove the tool grid's **Run** buttons. They can edit or delete clips with no prompt.

**Lock window while AI works:** keep it as a switch in settings, **off** by default. The sidebar and its Stop button must stay usable while locked.

## 2. Model list comes from the provider

No model names in the source code: remove `models`, `model`, `imageModel` and `videoModel` defaults from `DEFAULT_AI_CONTROL_CONFIG` and anywhere else.

Add a Rust `ai_http_get` next to `ai_http_post`. Check each provider's current docs for these list calls:

| Provider | List call | Notes |
|---|---|---|
| Gemini | `GET {base}/models` | keep models that support `generateContent`; follow page tokens |
| OpenAI | `GET {base}/models` | hide embedding, speech, image and moderation models |
| Anthropic | `GET {base}/models` | same auth headers as messages; follow pages |
| OpenRouter | `GET {base}/models` | long list, so search is required |
| Ollama | `GET {base}/models` | installed local models |
| Custom | `GET {base}/models` | if it fails, let the user type a model ID |

- Load after a key is saved, when the provider changes, and from a refresh button.
- Cache the last list per provider, with its time, so the panel opens fast and works offline.
- States: loading, empty, error (real message and Retry).
- Never pick a model silently: if the saved one is gone from the list, ask the user to choose.
- Image and video generation: offer only models the provider's list says can do it, otherwise use the built-in code generator and say so.
- While you are there: allow plain `http://` only for `localhost` / `127.0.0.1` in both Rust calls.

## 3. CPU / RAM becomes a dot

- Default: a 10px dot (24px click area) in the title bar. Color follows the higher of CPU and RAM: green below 65, amber 65-84, red 85 and up.
- Mouse over or keyboard focus: it grows (150ms) into `CPU 16% · RAM 91%`, and shrinks when the mouse leaves. Click keeps it open. Expanding must not move the other buttons (open it as an overlay).
- **Settings > Appearance > System monitor:** Dot (default), Always show, Off.
- Off hides it and stops polling.
- Same component on Home, video editor and photo editor.

## 4. Shorter title bars

The top row is for the title bar. Keep at least 200px of empty space to drag the window at 1366px wide. Keyboard shortcuts stay the same. Nothing is removed from the app, only moved.

**Video editor:** Home, Menu, project name, Edit / Color / Audio, then monitor dot, AI, Export, window buttons.
- Into **Menu**: Open, Save, Command palette, Settings, Panels.
- Remove the "Local" label.

**Photo editor:** Home, file name (with unsaved dot), Menu, then monitor dot, Export, window buttons.
- Into **Menu**: New, Open, Save, Send to video, Rulers, Grid, Keyboard shortcuts.
- Into the second row, right side: Undo, Redo, Compare.
- Into the bottom status bar, right side: zoom out, zoom level, zoom in.

## 5. Opening effects and loading bars

**Opening the sidebar** (about 320ms in total)
- It slides in from the right while the workspace moves over smoothly (no jump).
- A thin wave of light in the app's water colors runs down its left edge once.
- Header, chat and footer then fade up one after another, 40ms apart.
- The AI button glows while the sidebar is open.
- Closing is the reverse, about 200ms. Moving to and from Settings slides sideways.
- New messages and edit lines fade and rise in; each tick draws itself.

**Loading bars**
- One shared component: a slim rounded bar with a moving water-color gradient.
- Real percent where it is known (export, file import, downloads). Otherwise a moving bar with no number. **Never show a made-up percent.**
- AI working: bar above the prompt box with the current step ("Thinking", "Editing clip 1") and a **Stop** button.
- Model list loading: bar under the Model box, with placeholder rows.
- Also use it for other waits longer than 400ms: opening or saving a project or photo, importing media, export. Shorter waits show nothing, so it does not flash.
- On error the bar turns red, then shows the message and Retry.

**Rules:** Motion **Subtle** = fade only. **Off** = no movement, but loading bars still show progress. Follow the Auto performance setting. Do not animate the video preview or canvas.

## Accept when
- A screen recording of the sidebar opening, closing and loading is in PR #14.
- Screenshots at 1366x768 and 1024x640 are in PR #14: video editor with the sidebar closed, open, no-key and settings; both title bars; dot and expanded monitor.
- With a real key, the model list loads and one edit works (say which provider you tested).
- No model name is written in `src/` or `src-tauri/`.
- `npm run build` and all check scripts pass, and the Windows build is green.
