import { color, masks, model, delivery } from "./editor.mjs";

const str = { type: "string" }, num = { type: "number" }, bool = { type: "boolean" }, obj = { type: "object" };
const choice = (...values) => ({ ...str, enum: values });
const bounds = (minimum, maximum) => ({ ...num, minimum, maximum });
const list = (items, minItems = 1, maxItems = 64) => ({ type: "array", items, minItems, maxItems });
const record = properties => ({ ...obj, properties, additionalProperties: false });
const rgb = list(num, 3, 3);
const curve = list(list(bounds(0, 1), 2, 2), 0, 12);
export const grading = {
  label: str, enabled: bool, lift: rgb, gamma: rgb, gain: rgb, exposure: num, contrast: num, pivot: num, offset: num,
  shadows: num, highlights: num, colorBoost: num, temperature: num, tint: num, saturation: num, hue: num,
  curves: record({ all: curve, red: curve, green: curve, blue: curve }),
};
const strip = record({
  gain: bounds(0, 200), pan: bounds(-100, 100), channel: choice("mono", "left", "right"),
  surround: choice("front", "center", "rear", "lfe"),
  fx: record({
    preset: choice("podcast", "radio", "phone", "cinema", "hall", "phonefix"),
    voiceFix: num, eqHz: num, eqDb: num, eqQ: num, compressorDb: num, ratio: num, limiterDb: num,
    gateDb: num, deEss: num, denoise: num, hum: { ...num, enum: [50, 60] }, declick: bool,
    roomReduction: num, reflectionMs: num, reflectionDepth: num,
  }),
});
const roles = Object.keys(model.audioRoles);
const position = { at: num, timelineAt: num };
const destination = { to: num, toTimelineAt: num };
const channel = choice(...model.keyChannels, "gain", "volume", "pan", "size");
const key = { channel, ...position, value: num, curve: {
  type: ["string", "array", "null"],
  description: "Named easing, two handles, four ordered transform handles [x1,y1,x2,y2], or null to reset.",
  anyOf: [choice("linear", "smooth", "ease-in", "ease-out"), list(bounds(0, 1), 2, 2),
    list(bounds(0, 1), 4, 4), { type: "null" }],
} };
const maskGeometry = record({
  x: bounds(-100, 200), y: bounds(-100, 200), width: bounds(1, 200), height: bounds(1, 200),
  rotation: bounds(-360, 360), feather: bounds(0, 100), expansion: bounds(-100, 100),
  rounding: bounds(0, 100), opacity: bounds(0, 100),
});
const operation = choice("set", "move", "remove");
const geometry = { operation, ...position, ...destination };
const search = { query: str, offset: { type: "integer", minimum: 0 }, limit: { type: "integer", minimum: 1, maximum: 200 } };
const mode = "desktop";

export function extendCatalog(tool, clip) {
  tool("timeline.list_keyframes", "Inspect paged transform and audio keys.", { ...clip, channel, offset: num, limit: num }, [], "inspect");
  tool("timeline.list_geometry_keyframes", "Inspect masks or corner pin keys.", { ...clip, kind: choice("mask", "cornerPin"), maskId: str, offset: num }, ["kind"], "inspect");
  tool("timeline.add_keyframe", "Set a transform or audio key. Use clip-relative at or absolute timelineAt.",
    { ...clip, ...key }, ["channel", "value"]);
  tool("timeline.set_keyframes", "Merge up to 64 points, replacing only matching channel and time pairs.", { ...clip, points: list(record(key)) }, ["points"]);
  tool("timeline.move_keyframe", "Move a transform or audio key.", { ...clip, channel, ...position, ...destination }, ["channel"]);
  tool("timeline.remove_keyframe", "Remove a transform or audio key.", { ...clip, channel, ...position }, ["channel"]);
  tool("timeline.edit_mask_keyframe", "Animate mask geometry. Circles and squares require equal width and height.",
    { ...clip, ...geometry, maskId: str, geometry: maskGeometry }, ["operation"]);
  tool("timeline.edit_corner_pin_keyframe", "Use normalized [x,y] pairs in order top-left, top-right, bottom-left, bottom-right.",
    { ...clip, ...geometry, corners: list(list(num, 2, 2), 4, 4) }, ["operation"]);
  tool("timeline.add_mask", "Add a shape mask and return its ID.", { ...clip,
    shape: choice(...masks.shapes.map(s => s.toLowerCase()).filter(s => s !== "custom")), inverted: bool,
    operation: choice("add", "subtract", "intersect"), feather: bounds(0, 100) }, ["shape"]);
  tool("timeline.set_chroma_key", "Remove a solid background by hex color. Disable to restore.",
    { ...clip, enabled: bool, color: str, tolerance: bounds(1, 100), feather: bounds(0, 100) });
  tool("timeline.set_fades", "Set clip fade lengths in seconds.", { ...clip, fadeIn: num, fadeOut: num, visualFadeIn: num, visualFadeOut: num });
  tool("timeline.add_track", "Add a new track above existing tracks.", { kind: choice("video", "audio", "effect", "text"), name: str }, ["kind"]);
  tool("timeline.set_track", "Update track properties.", { trackId: str, name: str, muted: bool, hidden: bool, solo: bool, syncLock: bool, ripple: bool, audioRole: choice(...roles) }, ["trackId"]);
  tool("timeline.advanced_trim", "Trim in signed frames with the editor's source and sync rules.",
    { ...clip, mode: choice("ripple-head", "ripple-tail", "roll", "slip", "slide"), frames: { type: "integer" } }, ["mode", "frames"]);
  tool("timeline.set_transition", "Apply a centered transition on the incoming clip at a cut.",
    { ...clip, kind: choice("dissolve", "wipe"), duration: num }, ["kind", "duration"]);
  tool("timeline.set_effects", "Replace a clip effect stack with built-in effect IDs. Use [] to clear.",
    { ...clip, effects: list(choice(...model.effects.map(e => e.id)), 0, 32) }, ["effects"]);
  tool("timeline.set_framing", "Set fit, flip, crop percentage or blend mode.", { ...clip,
    fit: choice("contain", "cover", "stretch", "blur"), flipX: bool, flipY: bool, crop: bounds(0, 49),
    blendMode: choice(...Object.keys(model.layerBlendModes)) });
  tool("color.apply_cst", "Append a camera conversion or look.", { ...clip, presetId: choice(...color.RESOLVE_CST_PRESETS.map(p => p.id)) }, ["presetId"]);
  tool("color.set_look", "Apply a built-in look.", { ...clip, look: choice(...model.looks.map(l => l.id)) }, ["look"]);
  tool("color.edit_node", "Change an existing grade by zero-based index.", { ...clip, index: { type: "integer", minimum: 0 }, ...grading }, ["index"]);
  tool("color.remove_node", "Remove one grade by zero-based index.", { ...clip, index: { type: "integer", minimum: 0 } }, ["index"]);
  tool("audio.master", "Set master gain, routing, EQ, compressor, limiter, ducking and smoothing.",
    { master: strip, duckDepthDb: num, duckReleaseMs: num, smoothEdges: bool });
  tool("audio.set_bus", "Set one role bus strip.", { role: choice(...roles, "unassigned"), strip }, ["role", "strip"]);
  tool("audio.set_strip", "Set gain, pan, channels and processing on one clip or track.", { ...clip, trackId: str, strip }, ["strip"]);
  tool("desktop.list_actions", "Search all currently available Windows commands, shortcuts, presets and timeline entries.", search, [], mode);
  tool("desktop.run_action", "Run a current action by exact ID. Inspect state for dialogs and background work.", { id: str }, ["id"], mode);
  tool("desktop.list_controls", "List visible controls (default 60). Each call refreshes IDs. Follow nextOffset for more.", search, [], mode);
  tool("desktop.control", "Interact with a current control by its returned ID. Coordinates use fractions of its bounds.",
    { id: str, action: choice("click", "doubleClick", "change", "focus", "key", "drag", "contextMenu", "hover"),
      value: { ...str, minLength: 0, description: "Use an empty string to clear a text field." },
      key: str, x: bounds(0, 1), y: bounds(0, 1), endX: bounds(0, 1), endY: bounds(0, 1) }, ["id", "action"], mode);
  tool("desktop.select", "Select clips and/or seek the live playhead.", { clipIds: list(str, 0, 500), at: num }, [], mode);
  tool("desktop.list_tools", "List the active editor's AI Studio tool definitions.", {}, [], mode);
  tool("desktop.call_tool", "Call one registered AI Studio tool with its own permissions.", { name: str, args: obj }, ["name", "args"], mode);
  tool("desktop.frame", "Inspect a live timeline still at a time in seconds.", { at: num }, [], mode);
  tool("desktop.remove_background", "Start Cutlane's native background removal job on an image or video.", { clipId: str }, ["clipId"], mode);
  tool("desktop.replace_background", "Replace the selected shot's background with media, color or blur.",
    { clipId: str, choice: obj, matchLight: bool }, ["clipId", "choice"], mode);
  tool("desktop.import_media", "Import absolute local paths through the Windows media service.", { paths: list(str) }, ["paths"], mode);
  tool("desktop.measure_loudness", "Run native mix loudness analysis.", { range: obj }, [], mode);
  tool("desktop.cancel_job", "Cancel an active editor job by ID.", { id: str }, ["id"], mode);
  tool("desktop.save", "Save current changes to the open project using its revision.", {}, [], mode);
  tool("desktop.export", "Export the current live timeline including browser-composited frames. Use a new absolute output path.",
    { outPath: str, format: choice(...Object.keys(delivery.exportFormats)), quality: choice("fast", "balanced", "high"),
      range: obj, bitrate: num, extras: obj, width: num, height: num, fps: num }, ["outPath", "format"], mode);
}
