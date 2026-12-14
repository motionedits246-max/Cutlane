#!/usr/bin/env node
/**
 * Cutlane Headless AI CLI Bridge
 * Lets coding agents (Pi, Claude Code, Agy, Cline, Codex, etc.) inspect and edit
 * Cutlane .cutlane project files directly from the CLI without seeing the GUI.
 *
 * Usage:
 *   node scripts/cutlane-ai-cli.mjs --list-tools
 *   node scripts/cutlane-ai-cli.mjs --project my.cutlane --inspect
 *   node scripts/cutlane-ai-cli.mjs --project my.cutlane --exec color.apply_resolve_tree --args '{"stock":"kodak-2383"}'
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const TOOLS = [
  { name: "project.get_state", args: "{}", description: "Inspect timeline, tracks, clips, keyframes, and Resolve grade nodes as JSON." },
  { name: "timeline.split_clip", args: "{ clipId?: string, at: number }", description: "Split a clip at timestamp `at`." },
  { name: "timeline.trim_clip", args: "{ clipId?: string, start?: number, duration?: number }", description: "Trim clip start/duration." },
  { name: "timeline.move_clip", args: "{ clipId?: string, start: number }", description: "Move clip start time." },
  { name: "timeline.duplicate_clip", args: "{ clipId?: string }", description: "Duplicate clip after itself." },
  { name: "timeline.delete_clip", args: "{ clipId: string }", description: "Delete clip by ID." },
  { name: "timeline.set_transform", args: "{ clipId?: string, x?, y?, scale?, rotation?, opacity? }", description: "Update clip transform." },
  { name: "timeline.set_speed", args: "{ clipId?: string, speed: number }", description: "Change clip speed (0.25-4)." },
  { name: "timeline.add_text_title", args: "{ text: string, start?: number, duration?: number, color?: string, size?: number }", description: "Add text title clip." },
  { name: "timeline.add_keyframe", args: "{ clipId?: string, channel: string, at: number, value: number }", description: "Add keyframe to clip." },
  { name: "color.apply_grade", args: "{ clipId?: string, exposure?, contrast?, pivot?, shadows?, highlights?, temperature?, tint?, saturation? }", description: "Append DaVinci primary grade node." },
  { name: "color.apply_resolve_tree", args: "{ clipId?: string, stock?: 'kodak-2383'|'cinema-35mm'|'imax-65mm'|'teal-orange'|'slog3-709'|'logc3-709' }", description: "Apply 4-node Resolve serial node tree." },
  { name: "audio.set_volume", args: "{ clipId?: string, volume: number }", description: "Set clip audio volume." },
  { name: "assets.generate_svg_asset", args: "{ prompt: string, outPath: string, width?: number, height?: number }", description: "Generate a procedural SVG graphic file via code." },
];

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

if (process.argv.includes("--list-tools")) {
  console.log(JSON.stringify({ ok: true, tools: TOOLS }, null, 2));
  process.exit(0);
}

const projectPath = argValue("--project");
const execTool = argValue("--exec");
const rawArgs = argValue("--args") || "{}";
const args = JSON.parse(rawArgs);

if (execTool === "assets.generate_svg_asset") {
  const out = path.resolve(String(args.outPath || "cutlane-ai-asset.svg"));
  const w = Number(args.width || 1920);
  const h = Number(args.height || 1080);
  const title = String(args.prompt || "CUTLANE STUDIO").replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#1c3b6a"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <text x="50%" y="50%" text-anchor="middle" fill="#eef2f6" font-family="system-ui,sans-serif" font-size="${Math.round(h * 0.065)}" font-weight="700">${title}</text>
</svg>`;
  fs.writeFileSync(out, svg, "utf8");
  console.log(JSON.stringify({ ok: true, tool: execTool, output: out }));
  process.exit(0);
}

if (!projectPath) {
  console.error(JSON.stringify({ ok: false, error: "Provide --project <file.cutlane> or --list-tools" }));
  process.exit(1);
}

const resolved = path.resolve(projectPath);
const doc = JSON.parse(fs.readFileSync(resolved, "utf8"));
const project = doc.project ?? doc;

if (process.argv.includes("--inspect") || execTool === "project.get_state") {
  console.log(JSON.stringify({
    ok: true,
    name: project.name,
    fps: project.fps,
    tracks: project.tracks?.length ?? 0,
    assets: project.assets?.length ?? 0,
    clips: (project.clips ?? []).map((c) => ({
      id: c.id,
      label: c.label,
      start: c.start,
      length: c.length ?? c.duration,
      scale: c.scale,
      rate: c.rate ?? c.speed,
      volume: c.volume,
      keyframes: c.keys?.length ?? 0,
      gradeNodes: (c.grades ?? []).map((g) => g.label || g.id),
    })),
  }, null, 2));
  process.exit(0);
}

const targetClip = (args.clipId ? project.clips.find((c) => c.id === args.clipId) : project.clips[0]);

function makeGrade(label, extra = {}) {
  return {
    id: crypto.randomUUID(),
    label,
    enabled: true,
    lift: [0, 0, 0],
    gamma: [1, 1, 1],
    gain: [1, 1, 1],
    exposure: 0,
    contrast: 1,
    pivot: 0.435,
    temperature: 0,
    tint: 0,
    saturation: 1,
    hue: 0,
    curves: { all: [], red: [], green: [], blue: [] },
    ...extra,
  };
}

let message = "";
if (execTool === "color.apply_resolve_tree" && targetClip) {
  const stock = String(args.stock || "kodak-2383");
  targetClip.grades = [
    makeGrade("01 Balance / CST"),
    makeGrade("02 Contrast & Pivot", { contrast: 1.12, pivot: 0.44, shadows: -0.04, highlights: -0.04 }),
    makeGrade("03 ColorSlice", { colorBoost: 0.12 }),
    makeGrade(`04 Film: ${stock}`, { contrast: 1.18, saturation: 1.12, filmLook: { stock, blend: 0.85, splitTone: 0.3, halation: 0.25, glow: 0.12, grain: 0.18, vignette: 0.2 } }),
  ];
  message = `Applied 4-node Resolve tree (${stock}) to ${targetClip.label}`;
} else if (execTool === "color.apply_grade" && targetClip) {
  targetClip.grades = [...(targetClip.grades ?? []), makeGrade("AI CLI Grade", args)];
  message = `Appended primary grade node to ${targetClip.label}`;
} else if (execTool === "timeline.add_keyframe" && targetClip) {
  targetClip.keys = [...(targetClip.keys ?? []), { at: Number(args.at || 0), [String(args.channel || "scale")]: Number(args.value || 1) }];
  message = `Added keyframe on ${targetClip.label}`;
} else if (execTool === "timeline.set_transform" && targetClip) {
  for (const k of ["x", "y", "scale", "rotation", "opacity"]) {
    if (args[k] !== undefined) targetClip[k] = Number(args[k]);
  }
  message = `Updated transform on ${targetClip.label}`;
} else if (execTool === "timeline.set_speed" && targetClip) {
  targetClip.rate = Math.max(0.25, Math.min(4, Number(args.speed || args.rate || 1)));
  message = `Set speed on ${targetClip.label} to ${targetClip.speed}x`;
} else if (execTool === "audio.set_volume" && targetClip) {
  targetClip.volume = Math.max(0, Math.min(2, Number(args.volume ?? 1)));
  message = `Set volume on ${targetClip.label} to ${targetClip.volume}`;
} else if (execTool === "timeline.move_clip" && targetClip) {
  targetClip.start = Math.max(0, Number(args.start || 0));
  message = `Moved ${targetClip.label} to ${targetClip.start}s`;
} else if (execTool === "timeline.trim_clip" && targetClip) {
  if (args.start !== undefined) targetClip.start = Math.max(0, Number(args.start));
  if (args.duration !== undefined) targetClip.length = Math.max(0.2, Number(args.duration || args.length));
  message = `Trimmed ${targetClip.label}`;
} else if (execTool === "timeline.duplicate_clip" && targetClip) {
  const copy = { ...structuredClone(targetClip), id: crypto.randomUUID(), start: targetClip.start + (targetClip.length ?? 3) };
  project.clips.push(copy);
  message = `Duplicated ${targetClip.label}`;
} else if (execTool === "timeline.delete_clip" && targetClip) {
  project.clips = project.clips.filter((c) => c.id !== targetClip.id);
  message = `Deleted ${targetClip.label}`;
} else if (execTool === "timeline.add_text_title") {
  const track = project.tracks.find((t) => t.kind === "text") ?? project.tracks[0];
  project.clips.push({
    id: crypto.randomUUID(),
    trackId: track.id,
    label: String(args.text || "CUTLANE TITLE").slice(0, 28),
    start: Number(args.start || 0),
    offset: 0,
    duration: Number(args.duration || 3.5),
    speed: 1,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    volume: 1,
    text: String(args.text || "CUTLANE TITLE"),
    textColor: String(args.color || "#eef2f6"),
    textSize: Number(args.size || 68),
  });
  message = `Added title "${args.text || "CUTLANE TITLE"}"`;
} else {
  console.error(JSON.stringify({ ok: false, error: `Unsupported tool or missing clip: ${execTool}` }));
  process.exit(1);
}

fs.writeFileSync(resolved, JSON.stringify(doc, null, 2), "utf8");
console.log(JSON.stringify({ ok: true, tool: execTool, message }, null, 2));
