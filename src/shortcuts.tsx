import { useState } from "react";

export const defaultKeys = {
  play: "Space",
  shuttleBack: "J",
  shuttleStop: "K",
  shuttleForward: "L",
  sourceInsert: ",",
  sourceOverwrite: ".",
  cut: "Ctrl+X",
  selectForward: "Shift+A",
  copy: "Ctrl+C",
  paste: "Ctrl+V",
  duplicate: "Ctrl+D",
  selectAll: "Ctrl+A",
  compound: "Ctrl+G",
  split: "Ctrl+B",
  splitAll: "Ctrl+Shift+B",
  commands: "Ctrl+K",
  timelineIndex: "Ctrl+F",
  matchFrame: "Shift+F",
  quickDissolve: "T",
  goToTimecode: "Ctrl+J",
  remove: "Delete",
  undo: "Ctrl+Z",
  redo: "Ctrl+Shift+Z",
  save: "Ctrl+S",
  saveAs: "Ctrl+Shift+S",
  open: "Ctrl+O",
  previousFrame: "Left",
  nextFrame: "Right",
  previousSecond: "Shift+Left",
  nextSecond: "Shift+Right",
  previousFiveSeconds: "Alt+Up",
  nextFiveSeconds: "Alt+Down",
  previousCut: "Up",
  nextCut: "Down",
  nudgePrevious: "Ctrl+Left",
  nudgeNext: "Ctrl+Right",
  nudgePreviousTen: "Ctrl+Shift+Left",
  nudgeNextTen: "Ctrl+Shift+Right",
  nudgeMode: "Shift+T",
  previousKey: "Alt+Left",
  nextKey: "Alt+Right",
  transformKey: "Alt+K",
  maskKey: "Alt+Shift+K",
  trimStart: "Q",
  trimEnd: "W",
  beginning: "Home",
  end: "End",
  fit: "F",
  marker: "M",
  previousMarker: "[",
  nextMarker: "]",
  in: "I",
  out: "O",
  snap: "S",
} as const;
export type Shortcut = keyof typeof defaultKeys;
export type KeyMap = Record<Shortcut, string>;
const names: Record<Shortcut, string> = {
  play: "Play or pause",
  shuttleBack: "Play backward or speed up rewind",
  shuttleStop: "Pause shuttle playback",
  shuttleForward: "Play forward or speed up playback",
  sourceInsert: "Insert source range at playhead",
  sourceOverwrite: "Overwrite with source range at playhead",
  cut: "Cut selected clips",
  selectForward: "Select clips forward from playhead",
  copy: "Copy",
  paste: "Paste",
  duplicate: "Duplicate",
  selectAll: "Select all clips",
  compound: "Create compound clip",
  split: "Split selection at playhead",
  splitAll: "Split all unlocked tracks",
  commands: "Command palette",
  timelineIndex: "Timeline index",
  matchFrame: "Match source frame",
  quickDissolve: "Apply cross dissolve at cut",
  goToTimecode: "Go to timecode",
  remove: "Delete selection",
  undo: "Undo",
  redo: "Redo",
  save: "Save",
  saveAs: "Save as",
  open: "Open project",
  previousFrame: "Previous frame",
  nextFrame: "Next frame",
  previousSecond: "Back 1 second",
  nextSecond: "Forward 1 second",
  previousFiveSeconds: "Back 5 seconds",
  nextFiveSeconds: "Forward 5 seconds",
  previousCut: "Previous cut",
  nextCut: "Next cut",
  nudgePrevious: "Nudge selection left by 1 frame",
  nudgeNext: "Nudge selection right by 1 frame",
  nudgePreviousTen: "Nudge selection left by 10 frames",
  nudgeNextTen: "Nudge selection right by 10 frames",
  nudgeMode: "Cycle nudge between clip, start and end",
  previousKey: "Previous keyframe",
  nextKey: "Next keyframe",
  transformKey: "Toggle transform keyframe",
  maskKey: "Toggle mask keyframe",
  trimStart: "Trim start to playhead",
  trimEnd: "Trim end to playhead",
  beginning: "Go to timeline start",
  end: "Go to timeline end",
  fit: "Fit timeline",
  marker: "Add marker",
  previousMarker: "Previous marker",
  nextMarker: "Next marker",
  in: "Set range in",
  out: "Set range out",
  snap: "Toggle snapping",
};
export const shortcutIds = Object.keys(defaultKeys) as Shortcut[];

export function shortcutFor(
  event: Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey"
  >,
) {
  const key =
    event.key === " "
      ? "Space"
      : event.key.startsWith("Arrow")
        ? event.key.slice(5)
        : event.key.length === 1
          ? event.key.toUpperCase()
          : event.key;
  if (
    [
      "Alt",
      "Control",
      "Meta",
      "Shift",
      "Unidentified",
      "Escape",
      "Tab",
      "Enter",
    ].includes(key)
  )
    return "";
  return [
    event.ctrlKey || event.metaKey ? "Ctrl" : "",
    event.altKey ? "Alt" : "",
    event.shiftKey ? "Shift" : "",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

export function readKeys(): KeyMap {
  try {
    const entries = JSON.parse(
      localStorage.getItem("cutlane.shortcuts") ?? "{}",
    );
    return Object.fromEntries(
      shortcutIds.map((id) => [
        id,
        typeof entries?.[id] === "string" && entries[id]
          ? entries[id]
          : defaultKeys[id],
      ]),
    ) as KeyMap;
  } catch {
    return { ...defaultKeys };
  }
}

export function ShortcutEditor({
  keys,
  change,
}: {
  keys: KeyMap;
  change: (value: KeyMap) => void;
}) {
  const [recording, setRecording] = useState<Shortcut>();
  const [notice, setNotice] = useState("");
  return (
    <>
      <p className="minor-copy">
        Choose a shortcut, then press a new key combination. Space always
        plays or pauses in the editor.
      </p>
      <dl className="shortcut-list">
        {shortcutIds.map((id) => (
          <div key={id}>
            <dt>{names[id]}</dt>
            <dd>
              <button
                type="button"
                className="shortcut-key"
                aria-label={`Change ${names[id]} shortcut`}
                onClick={() => {
                  setRecording(id);
                  setNotice("");
                }}
                onBlur={() => setRecording(undefined)}
                onKeyDown={(event) => {
                  if (recording !== id) return;
                  if (event.key === "Tab") {
                    setRecording(undefined);
                    return;
                  }
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.key === "Escape") {
                    setRecording(undefined);
                    return;
                  }
                  const key = shortcutFor(event);
                  if (!key) return;
                  const conflict = shortcutIds.find(
                    (other) => other !== id && keys[other] === key,
                  );
                  if (conflict || (key === "Space" && id !== "play")) {
                    setNotice(
                      conflict
                        ? `${key} is already assigned to ${names[conflict]}.`
                        : "Space is reserved for playback.",
                    );
                    return;
                  }
                  change({ ...keys, [id]: key });
                  setRecording(undefined);
                }}
              >
                <kbd>{recording === id ? "Press keys…" : keys[id]}</kbd>
              </button>
            </dd>
          </div>
        ))}
      </dl>
      {notice && <p role="status">{notice}</p>}
      <button
        className="wide"
        onClick={() => {
          change({ ...defaultKeys });
          setNotice("");
        }}
      >
        Restore defaults
      </button>
    </>
  );
}
