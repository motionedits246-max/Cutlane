import { extendCatalog, grading } from "./catalog.mjs";
// One schema per tool drives CLI discovery, MCP and runtime argument checks.
const string = { type: "string", minLength: 1 };
const bool = { type: "boolean" };
const number = { type: "number" };
const time = { ...number, minimum: 0 };
const dimension = { type: "integer", minimum: 240, maximum: 3840, multipleOf: 2 };
const clip = { clipId: { ...string, description: "Required when the timeline has more than one clip." } };
const transform = { x: number, y: number, scale: { ...number, minimum: 5, maximum: 400 },
  rotation: number, opacity: { ...number, minimum: 0, maximum: 100 } };
const range = { start: time, end: time };
const edits = { type: "array", minItems: 1, maxItems: 500, items: {
  type: "object", properties: { tool: string, args: { type: "object" } }, required: ["tool", "args"], additionalProperties: false,
} };

const registry = new Map();
function tool(name, description, properties, required = [], mode = "edit") {
  const schema = { projectPath: string, ...properties };
  if (["edit", "batch", "create", "import"].includes(mode)) schema.dryRun = bool;
  if (mode === "edit" || mode === "batch" || mode === "import") schema.expectedRevision = string;
  if (mode === "asset" || mode === "desktop") delete schema.projectPath;
  const args = Object.entries(schema).map(([key, spec]) =>
    key + (required.includes(key) ? ": " : "?: ") + (spec.enum?.join(" | ") ?? (Array.isArray(spec.type) ? spec.type.join(" | ") : spec.type)));
  registry.set(name, { name, mode, description, args: "{ " + args.join(", ") + " }",
    inputSchema: { type: "object", properties: schema, required, additionalProperties: false } });
}

tool("project.get_state", "Inspect the saved main timeline, tracks, assets, clip IDs, markers and revision.", {}, [], "read");
tool("project.create", "Create a new .cutlane file. Optionally probe local media and place it at zero. Never overwrites.",
  { name: string, mediaPath: string, width: dimension, height: dimension, fps: { type: "integer", minimum: 15, maximum: 60 } }, [], "create");
tool("project.apply_edits", "Apply an ordered list of {tool, args} edits as one undoable project save. No nested file operations.",
  { edits }, ["edits"], "batch");
tool("assets.import_media", "Probe a local file with FFprobe and add it to the media bin. Return its assetId.",
  { mediaPath: string }, ["mediaPath"], "import");
tool("timeline.place_asset", "Insert or overwrite a media selection. Default to appending on the first compatible unlocked track.",
  { assetId: string, trackId: string, start: time, source: time, duration: time, overwrite: bool }, ["assetId"]);
tool("timeline.split_clip", "Split the target and linked clips at timeline seconds. Return rightClipIds.",
  { ...clip, at: time }, ["at"]);
tool("timeline.split_all", "Split all eligible unlocked tracks at timeline seconds.", { at: time }, ["at"]);
tool("timeline.trim_clip", "Keep a subrange of a clip. Start is absolute timeline time. Duration defaults to the remaining length.",
  { ...clip, start: time, duration: time });
tool("timeline.cut_range", "Remove [start, end) in timeline seconds. Ripple closes time across tracks. False leaves a gap on unlocked tracks.",
  { ...range, ripple: bool }, ["start", "end", "ripple"]);
tool("timeline.keep_range", "Keep only [start, end) across tracks and move it to zero.", range, ["start", "end"]);
tool("timeline.close_gaps", "Close empty timeline gaps using the editor's lock and marker rules.", {});
tool("timeline.move_clip", "Move a clip and linked clips to a timeline start in seconds.", { ...clip, start: time }, ["start"]);
tool("timeline.duplicate_clip", "Duplicate a clip immediately after itself into free space.", clip);
tool("timeline.delete_clip", "Delete the clip and linked clips. Optional ripple respects track settings.", { ...clip, ripple: bool });
tool("timeline.set_transform", "Set position, scale, rotation or opacity. Scale and opacity use percentages.", { ...clip, ...transform });
tool("timeline.set_speed", "Change playback rate, retaining the source range.", { ...clip, speed: { ...number, minimum: 0.25, maximum: 4 } }, ["speed"]);
tool("timeline.add_text_title", "Add a title to an unlocked text track. Font size is percent of canvas height.",
  { text: string, start: time, duration: time, color: string, fontSize: number, x: number, y: number }, ["text"]);
tool("timeline.add_captions", "Add SRT or WebVTT content as editable caption clips, offset by start seconds.",
  { subtitles: string, start: time }, ["subtitles"]);
tool("timeline.add_marker", "Add a named marker at timeline seconds.", { name: string, at: time, color: string }, ["name", "at"]);
tool("color.apply_grade", "Append a primary grade.", { ...clip, ...grading });
tool("color.apply_resolve_tree", "Replace the clip grade stack with a four-node look.",
  { ...clip, stock: { ...string, enum: ["kodak-2383", "cinema-35mm", "imax-65mm", "teal-orange", "slog3-709", "logc3-709"] } });
tool("audio.set_volume", "Set volume in percent. Values above zero through 2 are multipliers.",
  { ...clip, volume: { ...number, minimum: 0, maximum: 200 } }, ["volume"]);
tool("assets.generate_svg_asset", "Generate a procedural SVG graphic.", { prompt: string, outPath: string, width: number, height: number }, ["outPath"], "asset");
tool("export.render", "Render the main timeline with cutlane-render, or select cuts for a plain sequential MP4 via FFmpeg.",
  { outPath: string, engine: { ...string, enum: ["native", "cuts"] } }, ["outPath"], "export");

extendCatalog(tool, clip);
export const desktopNames = new Set([...registry.values()].filter(t => t.mode === "desktop").map(t => t.name));
export const tools = [...registry.values()].map(({ mode, ...item }) => item);

function validate(field, value, spec) {
  if (spec.anyOf) {
    for (const option of spec.anyOf) {
      try { validate(field, value, option); return; } catch { /* Try the next allowed shape. */ }
    }
    throw new Error(`Invalid ${field}. ${spec.description}`);
  }
  if (spec.type === "null" && value === null) return;
  if (!spec.type) return;
  if (spec.type === "array") {
    if (!Array.isArray(value) || value.length < spec.minItems || value.length > spec.maxItems)
      throw new Error(`${field} must contain ${spec.minItems} to ${spec.maxItems} entries.`);
    value.forEach((item, index) => validate(`${field}[${index}]`, item, spec.items));
  } else if (spec.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`Expected an object for ${field}.`);
    for (const key of spec.required ?? []) {
      if (!Object.hasOwn(value, key)) throw new Error(`Missing ${field}.${key}.`);
    }
    for (const [key, entry] of Object.entries(value)) {
      if (!spec.properties) continue;
      if (!Object.hasOwn(spec.properties, key)) throw new Error(`Unknown argument ${field}.${key}.`);
      validate(`${field}.${key}`, entry, spec.properties[key]);
    }
  } else if ((spec.type === "integer" ? !Number.isInteger(value) : typeof value !== spec.type)
      || (spec.type === "string" && spec.minLength !== 0 && !value.trim()) || (spec.enum && !spec.enum.includes(value))
      || (typeof value === "number" && (!Number.isFinite(value) || value < spec.minimum
        || value > spec.maximum || (spec.multipleOf && value % spec.multipleOf !== 0)))) {
    throw new Error(`Invalid ${field}. See --list-tools for allowed values.`);
  }
}

export function checkTool(name, args, nested = false) {
  const spec = registry.get(name);
  if (!spec) throw new Error(`Unsupported tool: ${name}`);
  if (nested && (spec.mode !== "edit" || ["projectPath", "expectedRevision", "dryRun"].some(key => Object.hasOwn(args, key))))
    throw new Error("Only timeline, audio and color edits on the same project are allowed in a plan.");
  const requirePermission = (category) => {
    const variable = "CUTLANE_ALLOW_" + category;
    if (typeof process !== "undefined" && /^(false|0)$/i.test(process.env[variable] ?? "")) throw new Error(`Permission denied: ${variable} is disabled for this agent.`);
  };
  if (name.startsWith("color.")) requirePermission("COLOR");
  if (name.startsWith("assets.") || (spec.mode === "create" && args?.mediaPath)) requirePermission("ASSETS");
  if (spec.mode === "export") requirePermission("EXPORT");
  if (["create", "import"].includes(spec.mode) || spec.mode === "edit" && !name.startsWith("color."))
    requirePermission("TIMELINE");
  validate(name, args, spec.inputSchema);
  return spec.mode;
}
