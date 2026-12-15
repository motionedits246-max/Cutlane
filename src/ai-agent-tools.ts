import { parseAiSound, renderAiSound } from "./ai-audio";
import { AI_FRAME_TOOL, AI_FRAME_TOOL_SCHEMA } from "./ai-vision";
import { parseVideoMarkup, renderVideoMarkup } from "./ai-video";
import { generateAiImage } from "./ai-images";
import { freshGrade, type Grade } from "./grade";
import { createTrack, newClip, roundTime, type Clip, type Project } from "./model";
import { aiChannelSchema, aiKeyPointSchema, editAiKeyframes, listAiKeyframes, resolveAiKeyframeClip } from "./ai-keyframes";
import { editAiGeometryKeyframe, listAiGeometryKeyframes } from "./ai-geometry-keyframes";
import { createResolveNodeTree, RESOLVE_CST_PRESETS, type FilmStockId } from "./resolve-color";
import type { AgentPermissions, AiControlConfig } from "./ai-providers";

export interface AiToolSchema {
  name: string;
  category: "Inspect" | "Timeline" | "Keyframes" | "Color (Resolve)" | "Audio" | "Generate Assets";
  description: string;
  parameters: string;
  exampleArgs: Record<string, unknown>;
}

export interface AiToolExecutionLog {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  reason?: string;
  status: "running" | "done" | "error";
  output?: string;
  startedAt: number;
  finishedAt?: number;
}

export type ToolPermissionScope = "inspect" | keyof AgentPermissions;

export function getToolPermissionScope(tool: string): ToolPermissionScope {
  if (tool === "project.get_state" || tool === "timeline.list_keyframes" || tool === "settings.offer_cli_profile") return "inspect";
  if (tool === "timeline.list_geometry_keyframes") return "inspect";
  if (tool.startsWith("color.")) return "colorGrade";
  if (tool.startsWith("assets.")) return "generateAssets";
  if (tool.startsWith("export.")) return "exportProject";
  return "editTimeline";
}

export function assertToolPermission(tool: string, permissions?: AgentPermissions): void {
  if (!permissions) return;
  const scope = getToolPermissionScope(tool);
  if (scope === "inspect") return;
  if (!permissions[scope]) {
    const labels: Record<keyof AgentPermissions, string> = {
      editTimeline: "Edit Timeline & Keyframes",
      colorGrade: "DaVinci Resolve Color Grading",
      generateAssets: "Generate Image, Video & Audio Assets",
      exportProject: "Allow Headless Export",
    };
    throw new Error(`Permission denied: "${labels[scope]}" is disabled in AI Studio agent permissions.`);
  }
}

export const CUTLANE_AI_TOOLS: AiToolSchema[] = [
  {
    name: "settings.offer_cli_profile",
    category: "Inspect",
    description: "Open a review draft for a user-requested coding agent profile. Never saves or runs anything; explicit Continue/Save is required in settings.",
    parameters: "{ name: string, command: string, args?: string[], description?: string }",
    exampleArgs: { name: "OpenCode", command: "opencode", args: [] },
  },
  {
    name: "project.get_state",
    category: "Inspect",
    description: "Returns structured JSON of tracks, clips, assets, keyframes, Resolve grade nodes, and playhead.",
    parameters: "{}",
    exampleArgs: {},
  },
  {
    name: "timeline.list_geometry_keyframes",
    category: "Inspect",
    description: "Inspect existing mask or perspective corner-pin keyframes. For multiple masks omit maskId first to discover IDs, then query one mask. Follow nextOffset for more snapshots.",
    parameters: "{ clipId?: string, kind: 'mask'|'cornerPin', maskId?: string, offset?: number }",
    exampleArgs: { kind: "mask" },
  },
  {
    name: "timeline.edit_mask_keyframe",
    category: "Keyframes",
    description: "Set, move, or remove a geometry keyframe on an existing mask. Set updates the supplied fields and preserves the others. For move/remove provide source time; move also needs destination time.",
    parameters: "{ clipId?: string, maskId?: string, operation: 'set'|'move'|'remove', at?: number (clip seconds), timelineAt?: number, to?: number (clip seconds), toTimelineAt?: number, geometry?: { x?: number, y?: number, width?: number, height?: number, rotation?: number, feather?: number, expansion?: number, rounding?: number, opacity?: number } }",
    exampleArgs: { operation: "set", at: 1, geometry: { width: 80, opacity: 95 } },
  },
  {
    name: "timeline.edit_corner_pin_keyframe",
    category: "Keyframes",
    description: "Set, move, or remove an animated perspective corner pin on a visual media clip. For set provide four normalized x/y pairs in order top-left, top-right, bottom-left, bottom-right. Move takes a destination time and preserves coordinates.",
    parameters: "{ clipId?: string, operation: 'set'|'move'|'remove', at?: number (clip seconds), timelineAt?: number, to?: number (clip seconds), toTimelineAt?: number, corners?: [[number,number],[number,number],[number,number],[number,number]] }",
    exampleArgs: { operation: "set", at: 0, corners: [[.05,.05],[.95,.05],[.10,.95],[.90,.95]] },
  },
  {
    name: AI_FRAME_TOOL,
    category: "Inspect",
    description: AI_FRAME_TOOL_SCHEMA,
    parameters: "{ at?: number (timeline seconds; defaults to playhead) }",
    exampleArgs: { at: 2.5 },
  },
  {
    name: "timeline.split_clip",
    category: "Timeline",
    description: "Splits the selected or target clip at the specified timestamp (or current playhead).",
    parameters: "{ clipId?: string, at?: number }",
    exampleArgs: {},
  },
  {
    name: "timeline.trim_clip",
    category: "Timeline",
    description: "Trims clip duration or start offset.",
    parameters: "{ clipId?: string, duration?: number, start?: number }",
    exampleArgs: { duration: 4 },
  },
  {
    name: "timeline.move_clip",
    category: "Timeline",
    description: "Moves a clip to a new start time on the timeline.",
    parameters: "{ clipId?: string, start: number }",
    exampleArgs: { start: 2 },
  },
  {
    name: "timeline.duplicate_clip",
    category: "Timeline",
    description: "Duplicates the active or target clip right after itself.",
    parameters: "{ clipId?: string }",
    exampleArgs: {},
  },
  {
    name: "timeline.delete_clip",
    category: "Timeline",
    description: "Deletes a clip by ID (or active selected clip).",
    parameters: "{ clipId?: string }",
    exampleArgs: {},
  },
  {
    name: "timeline.set_transform",
    category: "Timeline",
    description: "Updates clip position (x, y), scale (100 = 100%), rotation, and opacity (0-100).",
    parameters: "{ clipId?: string, x?: number, y?: number, scale?: number, rotation?: number, opacity?: number }",
    exampleArgs: { scale: 115, opacity: 100 },
  },
  {
    name: "timeline.set_speed",
    category: "Timeline",
    description: "Changes clip playback speed (0.25x to 4x).",
    parameters: "{ clipId?: string, speed: number }",
    exampleArgs: { speed: 1.5 },
  },
  {
    name: "timeline.add_image_clip",
    category: "Timeline",
    description: "Places an existing image from Media on an editable video track. Use the image asset ID from project state or image generation; returns the new clip ID for keyframe animation. Only add when the user requests a timeline edit or a video using the image.",
    parameters: "{ assetId: string, start?: number (timeline seconds), duration?: number (default 4 seconds), trackId?: string (unlocked, visible video track; defaults to a new overlay track) }",
    exampleArgs: { assetId: "IMAGE_ASSET_ID", start: 0, duration: 5 },
  },
  {
    name: "timeline.add_text_title",
    category: "Timeline",
    description: "Creates a styled text title overlay clip at playhead or start time.",
    parameters: "{ text: string, start?: number, duration?: number, color?: string, fontSize?: number }",
    exampleArgs: { text: "CUTLANE STUDIO", duration: 3.5, color: "#FFFFFF", fontSize: 7 },
  },
  {
    name: "timeline.list_keyframes",
    category: "Inspect",
    description: "Read exact transform and audio keyframes, including easing. Times are relative to the clip start; page using nextOffset.",
    parameters: `{ clipId?: string, channel?: ${aiChannelSchema}, offset?: number, limit?: number (1–6) }`,
    exampleArgs: { channel: "scale" },
  },
  {
    name: "timeline.add_keyframe",
    category: "Keyframes",
    description: "Set one clip keyframe. Scale/size is 5–400%, x/y are canvas percent (−150–150), rotation is degrees (−360–360), opacity is 0–100%, gain/volume is an audio envelope multiplier (0–200%, 100 = unchanged), and pan is −100 (left) to 100 (right). at is clip-local; timelineAt is global timeline seconds. With neither, uses playhead. Transform curves can use [x1,y1,x2,y2] in 0–1 with x1 ≤ x2; audio retains the two-value form.",
    parameters: `{ clipId?: string } & ${aiKeyPointSchema}`,
    exampleArgs: { channel: "scale", at: 1.5, value: 118 },
  },
  {
    name: "timeline.set_keyframes",
    category: "Keyframes",
    description: "Set 1–64 scale/size, x/y, rotation, opacity, gain, or pan points on one clip as one undoable edit. All values and times are validated before applying any. See timeline.add_keyframe for units.",
    parameters: `{ clipId?: string, points: ${aiKeyPointSchema}[] }`,
    exampleArgs: { points: [{ channel: "scale", at: 0, value: 100 }, { channel: "scale", at: 2, value: 130, curve: "smooth" }] },
  },
  {
    name: "timeline.move_keyframe",
    category: "Keyframes",
    description: "Move one channel's existing point, retaining its value and easing and leaving other channels alone. Refuses to overwrite another point.",
    parameters: `{ clipId?: string, channel: ${aiChannelSchema}, at?: number (clip seconds), timelineAt?: number, to?: number (clip seconds), toTimelineAt?: number }`,
    exampleArgs: { channel: "scale", at: 1, to: 1.5 },
  },
  {
    name: "timeline.remove_keyframe",
    category: "Keyframes",
    description: "Remove only the named channel's existing point and leave other channels at that time untouched.",
    parameters: `{ clipId?: string, channel: ${aiChannelSchema}, at?: number (clip seconds), timelineAt?: number }`,
    exampleArgs: { channel: "scale", at: 1.5 },
  },
  {
    name: "color.apply_grade",
    category: "Color (Resolve)",
    description: "Applies primary/log grading adjustments (exposure, contrast, pivot, shadows, highlights, temp, tint, sat).",
    parameters: "{ clipId?: string, exposure?: number, contrast?: number, pivot?: number, shadows?: number, highlights?: number, temperature?: number, tint?: number, saturation?: number }",
    exampleArgs: { exposure: 0.25, contrast: 1.18, pivot: 0.44, saturation: 1.14 },
  },
  {
    name: "color.apply_resolve_tree",
    category: "Color (Resolve)",
    description: "Builds a 4-node DaVinci Resolve serial node tree (CST/Balance -> Contrast/Pivot -> ColorSlice -> Film Look).",
    parameters: "{ clipId?: string, stock?: 'kodak-2383'|'cinema-35mm'|'imax-65mm'|'teal-orange'|'slog3-709'|'logc3-709' }",
    exampleArgs: { stock: "kodak-2383" },
  },
  {
    name: "color.apply_cst",
    category: "Color (Resolve)",
    description: "Adds a DaVinci Resolve Color Space Transform or Film Stock preset node to the clip.",
    parameters: "{ clipId?: string, presetId: string }",
    exampleArgs: { presetId: "slog3-709" },
  },
  {
    name: "audio.set_volume",
    category: "Audio",
    description: "Sets clip audio volume (0 = mute, 100 = 100%, up to 200).",
    parameters: "{ clipId?: string, volume: number }",
    exampleArgs: { volume: 80 },
  },
  {
    name: "assets.generate_image_code",
    category: "Generate Assets",
    description: "Generates a procedural high-res PNG image via Canvas code (cinematic plate, neon grid, minimal title card) and imports it to the timeline.",
    parameters: "{ prompt: string, style?: 'cinema'|'neon'|'minimal', width?: number, height?: number }",
    exampleArgs: { prompt: "Cinematic Studio Backdrop", style: "cinema", width: 1920, height: 1080 },
  },
  {
    name: "assets.generate_image_ai",
    category: "Generate Assets",
    description: "Generates one new image with the separately selected image model and imports it into Media. Returns the asset ID. It never edits the timeline by itself. Call only for an explicitly requested image or an explicitly requested new image for a video.",
    parameters: "{ prompt: string }",
    exampleArgs: { prompt: "Moody neon cyberpunk street at night" },
  },
  {
    name: "assets.generate_audio",
    category: "Generate Assets",
    description: "Synthesizes an original stereo WAV sound effect and imports it to Media and the timeline, even if the timeline is empty.",
    parameters: "{ effect?: 'whoosh'|'impact'|'riser'|'chime'|'click'|'rumble', title?: string, duration?: number (0.1–12 s), intensity?: number (0.05–1), tone?: number (0–1), seed?: number, at?: number (timeline seconds; defaults to playhead), addToTimeline?: boolean, layers?: [{ wave: 'sine'|'triangle'|'noise', start?: number, duration?: number, gain?: number (0–1), fromHz?: number, toHz?: number, pan?: number (-1–1), envelope?: 'rise'|'fall'|'swell'|'flat' }] (1–6 layers, overrides built-in effect layers) }",
    exampleArgs: { effect: "whoosh", title: "Soft transition whoosh", duration: 1.2, intensity: .6 },
  },
  {
    name: "assets.generate_video_code",
    category: "Generate Assets",
    description: "Render a custom animated video from an authored <cutlane-video> HTML scene and import the WebM to the project.",
    parameters: "{ html: string, title?: string }",
    exampleArgs: { title: "Cutlane Intro", html: "<cutlane-video width='960' height='540' fps='24' duration='4'><scene start='0' end='4'><box spin='45' fill='#43d9ff'/></scene></cutlane-video>" },
  },
];

export function formatToolSchemasForPrompt(includeVisual = false): string {
  return CUTLANE_AI_TOOLS.filter(({ name }) => name !== AI_FRAME_TOOL || includeVisual).map((t) => `- ${t.name}: ${t.description} Args: ${t.parameters}`).join("\n");
}

export function summarizeProjectForAi(project: Project, selectedClipId: string | undefined, playhead: number): string {
  return JSON.stringify(
    {
      name: project.name,
      fps: project.fps,
      width: project.width,
      height: project.height,
      playhead: Number(playhead.toFixed(2)),
      selectedClipId: selectedClipId ?? null,
      tracks: project.tracks.map((t) => ({ id: t.id, name: t.name, kind: t.kind, locked: t.locked })),
      assets: project.assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind, duration: a.duration })),
      clips: project.clips.map((c) => ({
        id: c.id,
        label: c.label,
        trackId: c.trackId,
        assetId: c.assetId,
        start: Number(c.start.toFixed(2)),
        length: Number(c.length.toFixed(2)),
        scale: c.scale,
        opacity: c.opacity,
        rate: c.rate,
        volume: c.volume,
        keyframeCount: c.keys?.length ?? 0,
        gradeNodes: (c.grades ?? []).map((g, i) => ({ index: i + 1, label: g.label ?? `Grade ${i + 1}`, enabled: g.enabled })),
      })),
    },
    null,
    2,
  );
}

/**
 * Generates a crisp procedural PNG File via Canvas code (zero external network needed).
 */
export async function generateProceduralImageFile(
  prompt: string,
  style: string = "cinema",
  width = 1280,
  height = 720,
): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(320, Math.min(1920, width));
  canvas.height = Math.max(240, Math.min(1080, height));
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  if (style === "neon") {
    grad.addColorStop(0, "#090b1a");
    grad.addColorStop(0.5, "#1f1247");
    grad.addColorStop(1, "#0b2a3e");
  } else if (style === "minimal") {
    grad.addColorStop(0, "#10141c");
    grad.addColorStop(1, "#1e2736");
  } else {
    grad.addColorStop(0, "#0b1220");
    grad.addColorStop(0.55, "#172b4d");
    grad.addColorStop(1, "#0e1b2a");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Ambient glow orbs
  const orb1 = ctx.createRadialGradient(canvas.width * 0.25, canvas.height * 0.3, 10, canvas.width * 0.25, canvas.height * 0.3, canvas.width * 0.38);
  orb1.addColorStop(0, style === "neon" ? "rgba(168,85,247,0.45)" : "rgba(79,140,255,0.42)");
  orb1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const orb2 = ctx.createRadialGradient(canvas.width * 0.78, canvas.height * 0.72, 10, canvas.width * 0.78, canvas.height * 0.72, canvas.width * 0.36);
  orb2.addColorStop(0, style === "neon" ? "rgba(46,196,182,0.42)" : "rgba(56,189,248,0.34)");
  orb2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle geometric grid
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  const step = Math.round(canvas.width / 16);
  for (let x = 0; x < canvas.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Clean headline badge
  const title = prompt.trim().slice(0, 46) || "Cutlane AI Asset";
  ctx.fillStyle = "rgba(238, 242, 246, 0.94)";
  ctx.font = `700 ${Math.round(canvas.height * 0.065)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, canvas.width / 2, canvas.height * 0.48);

  ctx.fillStyle = "rgba(147, 197, 253, 0.85)";
  ctx.font = `500 ${Math.round(canvas.height * 0.025)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillText(`GENERATED VIA CUTLANE CODE ENGINE • ${style.toUpperCase()}`, canvas.width / 2, canvas.height * 0.57);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))), "image/png");
  });
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28) || "ai-image";
  return new File([blob], `${slug}.png`, { type: "image/png" });
}

export type GeneratedImportOptions = { durationSeconds?: number; atSeconds?: number; addToTimeline?: boolean; reportAssetId?: boolean };

export interface AiToolRuntime {
  signal?: AbortSignal;
  getProject: () => Project;
  getSelectedClipId: () => string | undefined;
  getPlayhead: () => number;
  commitProject: (updater: (p: Project) => Project) => void;
  splitAtPlayhead: (clipId?: string) => void;
  duplicateSelected: (clipId?: string) => void;
  importGeneratedFile: (file: File, options?: GeneratedImportOptions) => Promise<string>;
  getAiConfig: () => AiControlConfig;
  getActivePermissions?: () => AgentPermissions | undefined;
}

function findTargetClip(project: Project, clipId?: string, selectedClipId?: string): Clip | undefined {
  const target = clipId || selectedClipId
    ? project.clips.find((clip) => clip.id === (clipId || selectedClipId))
    : project.clips[0];
  if (target && !project.tracks.some((track) => track.id === target.trackId && !track.locked)) {
    throw new Error("The source track is locked. Unlock it before editing this clip.");
  }
  return target;
}

function normalizeFontSize(args: Record<string, unknown>): number {
  if (args.fontSize !== undefined) {
    return Math.max(2, Math.min(24, Number(args.fontSize) || 7));
  }
  if (args.size !== undefined) {
    const raw = Number(args.size);
    if (!Number.isFinite(raw)) return 7;
    if (raw > 24) return Math.max(2, Math.min(24, Math.round((raw / 1080) * 100)));
    return Math.max(2, Math.min(24, raw));
  }
  return 7;
}

function normalizeVolumePercent(raw: unknown): number {
  const num = Number(raw ?? 100);
  if (!Number.isFinite(num)) return 100;
  if (num > 0 && num <= 2) return Math.round(num * 100);
  return Math.max(0, Math.min(200, Math.round(num)));
}

export async function executeAiTool(
  tool: string,
  args: Record<string, unknown>,
  runtime: AiToolRuntime,
): Promise<string> {
  assertToolPermission(tool, runtime.getActivePermissions?.());

  const project = runtime.getProject();
  const selectedId = runtime.getSelectedClipId();
  const playhead = runtime.getPlayhead();

  if (tool === "project.get_state") {
    return `Inspected project "${project.name}" (${project.clips.length} clips, ${project.assets.length} assets, playhead ${playhead.toFixed(2)}s).`;
  }

  if (tool === "timeline.list_geometry_keyframes") {
    return listAiGeometryKeyframes(resolveAiKeyframeClip(project, selectedId, args.clipId, false), args);
  }

  if (tool === "timeline.edit_mask_keyframe" || tool === "timeline.edit_corner_pin_keyframe") {
    const target = resolveAiKeyframeClip(project, selectedId, args.clipId, true);
    const result = editAiGeometryKeyframe(tool, project, target, args, playhead);
    runtime.commitProject((p) => ({ ...p, clips: p.clips.map((clip) => clip.id === target.id ? result.clip : clip) }));
    return result.output;
  }

  if (tool === "timeline.add_image_clip") {
    const asset = project.assets.find((item) => item.id === args.assetId && item.kind === "image");
    if (!asset) throw new Error("Choose an image asset from the current Media Library.");
    const start = args.start ?? playhead;
    const duration = args.duration ?? 4;
    if (typeof start !== "number" || !Number.isFinite(start) || start < 0 || start > 86400 ||
      typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0 || duration > 3600) {
      throw new Error("Image placement needs a valid nonnegative start and a duration between one frame and one hour.");
    }
    const at = roundTime(start, project.fps);
    const length = Math.max(1 / project.fps, roundTime(duration, project.fps));
    const track = project.tracks.find((item) => item.id === args.trackId && item.kind === "video" && !item.locked && !item.hidden);
    if (args.trackId !== undefined && !track) throw new Error("Choose an unlocked, visible video track.");
    if (track && project.clips.some((c) => c.trackId === track.id && c.start < at + length - 1e-6 && c.start + c.length > at + 1e-6)) {
      throw new Error("The requested video track already has a clip here. Use a free gap or omit the track for a new overlay.");
    }
    const videoTrack = track ?? createTrack("video", project.tracks.filter((item) => item.kind === "video").length + 1);
    const clip = { ...newClip(videoTrack, at, asset), length };
    runtime.commitProject((p) => ({ ...p, tracks: track ? p.tracks : [videoTrack, ...p.tracks], clips: [...p.clips, clip] }));
    return `Placed "${asset.name}" on the timeline at ${at.toFixed(2)}s for ${length.toFixed(2)}s (clip ID: ${clip.id}).`;
  }

  if (tool === "timeline.split_clip") {
    runtime.splitAtPlayhead(typeof args.clipId === "string" ? args.clipId : selectedId);
    return `Split clip at playhead (${playhead.toFixed(2)}s).`;
  }

  if (tool === "timeline.duplicate_clip") {
    runtime.duplicateSelected(typeof args.clipId === "string" ? args.clipId : selectedId);
    return "Duplicated target clip on timeline.";
  }

  if (tool === "timeline.delete_clip") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found to delete.");
    runtime.commitProject((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== target.id) }));
    return `Deleted clip "${target.label}".`;
  }

  if (tool === "timeline.move_clip") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found to move.");
    const nextStart = Math.max(0, Number(args.start ?? target.start));
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, start: nextStart } : c)),
    }));
    return `Moved "${target.label}" to ${nextStart.toFixed(2)}s.`;
  }

  if (tool === "timeline.trim_clip") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found to trim.");
    const nextDur = Math.max(0.2, Number(args.duration ?? args.length ?? target.length));
    const nextStart = args.start !== undefined ? Math.max(0, Number(args.start)) : target.start;
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, start: nextStart, length: nextDur } : c)),
    }));
    return `Trimmed "${target.label}" to ${nextDur.toFixed(2)}s.`;
  }

  if (tool === "timeline.set_transform") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found for transform.");
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) =>
        c.id === target.id
          ? {
              ...c,
              x: args.x !== undefined ? Number(args.x) : c.x,
              y: args.y !== undefined ? Number(args.y) : c.y,
              scale: args.scale !== undefined ? Number(args.scale) : c.scale,
              rotation: args.rotation !== undefined ? Number(args.rotation) : c.rotation,
              opacity: args.opacity !== undefined ? Number(args.opacity) : c.opacity,
            }
          : c,
      ),
    }));
    return `Updated transform on "${target.label}".`;
  }

  if (tool === "timeline.set_speed") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found for speed change.");
    const rate = Math.max(0.25, Math.min(4, Number(args.speed ?? args.rate ?? 1)));
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, rate } : c)),
    }));
    return `Set speed of "${target.label}" to ${rate}x.`;
  }

  if (tool === "timeline.list_keyframes") {
    return listAiKeyframes(resolveAiKeyframeClip(project, selectedId, args.clipId, false), args);
  }

  if (tool === "timeline.add_keyframe" || tool === "timeline.set_keyframes"
    || tool === "timeline.move_keyframe" || tool === "timeline.remove_keyframe") {
    const target = resolveAiKeyframeClip(project, selectedId, args.clipId, true);
    const result = editAiKeyframes(tool, target, args, project.fps, playhead);
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((clip) => clip.id === target.id ? result.clip : clip),
    }));
    return result.output;
  }

  if (tool === "timeline.add_text_title") {
    const text = String(args.text ?? "CUTLANE STUDIO");
    const duration = Math.max(0.5, Number(args.duration ?? args.length ?? 3.5));
    const start = args.start !== undefined ? Math.max(0, Number(args.start)) : playhead;
    const color = String(args.color ?? "#FFFFFF");
    const fontSize = normalizeFontSize(args);
    const textTrack = project.tracks.find((t) => t.kind === "text" && !t.locked) ?? project.tracks.find((t) => t.kind === "video" && !t.locked);
    if (!textTrack) throw new Error("No unlocked track is available for the title.");
    const newClip: Clip = {
      id: crypto.randomUUID(),
      trackId: textTrack.id,
      label: text.slice(0, 28),
      start,
      source: 0,
      length: duration,
      rate: 1,
      x: Number(args.x ?? 0),
      y: Number(args.y ?? (textTrack.kind === "text" ? 29 : 0)),
      scale: 100,
      rotation: 0,
      opacity: 100,
      volume: 100,
      fit: "contain",
      look: "none",
      effects: [],
      fadeIn: 0,
      fadeOut: 0,
      keys: [],
      text,
      color,
      fontSize,
    };
    runtime.commitProject((p) => ({ ...p, clips: [...p.clips, newClip] }));
    return `Added text title "${text}" (${duration}s at ${start.toFixed(2)}s).`;
  }

  if (tool === "color.apply_grade") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip selected for color grade.");
    const nextNode: Grade = {
      ...freshGrade(),
      label: "AI Primary Grade",
      exposure: Number(args.exposure ?? 0),
      contrast: Number(args.contrast ?? 1.12),
      pivot: Number(args.pivot ?? 0.44),
      shadows: Number(args.shadows ?? 0),
      highlights: Number(args.highlights ?? 0),
      temperature: Number(args.temperature ?? 0),
      tint: Number(args.tint ?? 0),
      saturation: Number(args.saturation ?? 1.1),
    };
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, grades: [...(c.grades ?? []), nextNode] } : c)),
    }));
    return `Applied AI primary grade node to "${target.label}".`;
  }

  if (tool === "color.apply_resolve_tree") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found for Resolve node tree.");
    const stock = (String(args.stock ?? "kodak-2383") as FilmStockId);
    const tree = createResolveNodeTree(freshGrade, stock);
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, grades: tree } : c)),
    }));
    return `Built 4-node DaVinci Resolve serial tree (${stock}) on "${target.label}".`;
  }

  if (tool === "color.apply_cst") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found for CST preset.");
    const presetId = String(args.presetId ?? "slog3-709");
    const preset = RESOLVE_CST_PRESETS.find((p) => p.id === presetId) ?? RESOLVE_CST_PRESETS[0];
    const node: Grade = { ...freshGrade(), ...preset.patch };
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, grades: [...(c.grades ?? []), node] } : c)),
    }));
    return `Applied Resolve CST/Look "${preset.name}" to "${target.label}".`;
  }

  if (tool === "audio.set_volume") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) throw new Error("No clip found for audio volume.");
    const volume = normalizeVolumePercent(args.volume);
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, volume } : c)),
    }));
    return `Set audio volume on "${target.label}" to ${volume}%.`;
  }

  if (tool === "assets.generate_image_code") {
    const file = await generateProceduralImageFile(
      String(args.prompt ?? "Cutlane Studio Plate"),
      String(args.style ?? "cinema"),
      Number(args.width ?? 1280),
      Number(args.height ?? 720),
    );
    const msg = await runtime.importGeneratedFile(file);
    return `Generated code image "${file.name}" -> ${msg}`;
  }

  if (tool === "assets.generate_image_ai") {
    const cfg = runtime.getAiConfig();
    const provider = cfg.providers[cfg.activeImageProvider ?? "gemini"] ?? cfg.providers.gemini;
    if (!provider.imageModel?.trim()) {
      throw new Error("Open AI Studio → Image, choose an image provider and image model, then retry.");
    }
    if (typeof args.prompt !== "string" || !args.prompt.trim()) throw new Error("Provide a prompt for the image generator.");
    const file = await generateAiImage(provider, args.prompt, runtime.signal);
    return runtime.importGeneratedFile(file, { addToTimeline: false, reportAssetId: true });
  }

  if (tool === "assets.generate_audio") {
    const spec = parseAiSound(args);
    const file = await renderAiSound(spec, runtime.signal);
    const message = await runtime.importGeneratedFile(file, {
      durationSeconds: spec.duration, atSeconds: spec.at, addToTimeline: spec.addToTimeline,
    });
    return `Generated ${spec.duration}s of stereo WAV sound → ${message}`;
  }

  if (tool === "assets.generate_video_code" || tool === "assets.generate_video_ai") {
    const spec = parseVideoMarkup(args.html);
    const file = await renderVideoMarkup(spec, typeof args.title === "string" ? args.title.slice(0, 100) : undefined, runtime.signal);
    if (runtime.signal?.aborted) throw new DOMException("Video generation canceled.", "AbortError");
    const msg = await runtime.importGeneratedFile(file, { durationSeconds: spec.duration });
    return `Rendered custom video "${file.name}" (${spec.duration}s) → ${msg}`;
  }

  throw new Error(`Unknown AI tool: ${tool}`);
}
