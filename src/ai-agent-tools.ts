import { aiHttpPost, desktop } from "./desktop";
import { freshGrade, type Grade } from "./grade";
import type { Clip, KeyChannel, Project } from "./model";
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
  if (tool === "project.get_state") return "inspect";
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
      generateAssets: "Generate Image & Video Assets",
      exportProject: "Allow Headless Export",
    };
    throw new Error(`Permission denied: "${labels[scope]}" is disabled in AI Studio agent permissions.`);
  }
}

export const CUTLANE_AI_TOOLS: AiToolSchema[] = [
  {
    name: "project.get_state",
    category: "Inspect",
    description: "Returns structured JSON of tracks, clips, assets, keyframes, Resolve grade nodes, and playhead.",
    parameters: "{}",
    exampleArgs: {},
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
    name: "timeline.add_text_title",
    category: "Timeline",
    description: "Creates a styled text title overlay clip at playhead or start time.",
    parameters: "{ text: string, start?: number, duration?: number, color?: string, fontSize?: number }",
    exampleArgs: { text: "CUTLANE STUDIO", duration: 3.5, color: "#FFFFFF", fontSize: 7 },
  },
  {
    name: "timeline.add_keyframe",
    category: "Keyframes",
    description: "Adds or updates a keyframe on scale (100 = 100%), x, y, rotation, or opacity (0-100).",
    parameters: "{ clipId?: string, channel: 'x'|'y'|'scale'|'rotation'|'opacity', at: number, value: number }",
    exampleArgs: { channel: "scale", at: 1.5, value: 118 },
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
    description: "Generates an image using a provider image model if available, otherwise uses the built-in code generator.",
    parameters: "{ prompt: string, width?: number, height?: number }",
    exampleArgs: { prompt: "Moody neon cyberpunk street at night", width: 1280, height: 720 },
  },
  {
    name: "assets.generate_video_code",
    category: "Generate Assets",
    description: "Generates a real animated motion-graphics video clip (.webm) via Canvas code and places it onto the timeline.",
    parameters: "{ prompt: string, style?: 'neon-grid'|'aurora-wave'|'cinematic-bars', duration?: number }",
    exampleArgs: { prompt: "Cutlane Intro Motion", style: "aurora-wave", duration: 3.5 },
  },
  {
    name: "assets.generate_video_ai",
    category: "Generate Assets",
    description: "Generates a video clip using procedural animated WebM engine.",
    parameters: "{ prompt: string, duration?: number }",
    exampleArgs: { prompt: "Cinematic light rays over dark studio", duration: 4 },
  },
];

export function formatToolSchemasForPrompt(): string {
  return CUTLANE_AI_TOOLS.map((t) => `- ${t.name}: ${t.description} Args: ${t.parameters}`).join("\n");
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

/**
 * Generates a real animated WebM video clip via offscreen Canvas + MediaRecorder.
 * Falls back to a procedural PNG file if MediaRecorder is unavailable in headless environments.
 */
export async function generateProceduralVideoFile(
  prompt: string,
  style: string = "aurora-wave",
  durationSec = 3,
): Promise<File> {
  const sec = Math.max(1.5, Math.min(6, durationSec));
  if (typeof MediaRecorder === "undefined") {
    return generateProceduralImageFile(prompt, style === "neon-grid" ? "neon" : "cinema");
  }

  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : MediaRecorder.isTypeSupported("video/webm")
      ? "video/webm"
      : "";

  if (!mime) {
    return generateProceduralImageFile(prompt, "cinema");
  }

  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_800_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const label = prompt.trim().slice(0, 42) || "Cutlane Motion";
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });

  recorder.start();
  const startMs = performance.now();
  const totalMs = Math.round(sec * 1000);

  await new Promise<void>((resolve) => {
    const drawFrame = (now: number) => {
      const elapsed = now - startMs;
      const p = Math.min(1, elapsed / totalMs);
      const t = p * Math.PI * 2;

      const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      bg.addColorStop(0, style === "neon-grid" ? "#0b091b" : "#0a1324");
      bg.addColorStop(1, style === "neon-grid" ? "#1e1145" : "#112842");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Animated waves / bars
      for (let layer = 0; layer < 3; layer++) {
        ctx.beginPath();
        const baseY = canvas.height * (0.58 + layer * 0.1);
        ctx.moveTo(0, canvas.height);
        for (let x = 0; x <= canvas.width; x += 24) {
          const y = baseY + Math.sin(x * 0.008 + t * (1 + layer * 0.5) + layer) * (24 + layer * 10);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(canvas.width, canvas.height);
        ctx.closePath();
        ctx.fillStyle =
          layer === 0
            ? "rgba(79, 140, 255, 0.28)"
            : layer === 1
              ? "rgba(46, 196, 182, 0.30)"
              : "rgba(168, 85, 247, 0.26)";
        ctx.fill();
      }

      // Smooth fade-in kinetic title
      const alpha = Math.min(1, p * 4) * Math.min(1, (1 - p) * 5 + 0.25);
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(1, alpha));
      ctx.fillStyle = "#eef2f6";
      ctx.font = "700 44px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, canvas.width / 2, canvas.height * 0.44 - Math.sin(p * Math.PI) * 10);
      ctx.restore();

      if (elapsed < totalMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
        resolve();
      }
    };
    requestAnimationFrame(drawFrame);
  });

  const blob = await done;
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24) || "ai-motion";
  return new File([blob], `${slug}.webm`, { type: "video/webm" });
}

export interface AiToolRuntime {
  getProject: () => Project;
  getSelectedClipId: () => string | undefined;
  getPlayhead: () => number;
  commitProject: (updater: (p: Project) => Project) => void;
  splitAtPlayhead: (clipId?: string) => void;
  duplicateSelected: (clipId?: string) => void;
  importGeneratedFile: (file: File) => Promise<string>;
  getAiConfig: () => AiControlConfig;
  getActivePermissions?: () => AgentPermissions | undefined;
}

function findTargetClip(project: Project, clipId?: string, selectedClipId?: string): Clip | undefined {
  if (clipId) {
    const exact = project.clips.find((c) => c.id === clipId);
    if (exact) return exact;
  }
  if (selectedClipId) {
    const sel = project.clips.find((c) => c.id === selectedClipId);
    if (sel) return sel;
  }
  return project.clips[0];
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
    if (!target) return "No clip found to delete.";
    runtime.commitProject((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== target.id) }));
    return `Deleted clip "${target.label}".`;
  }

  if (tool === "timeline.move_clip") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) return "No clip found to move.";
    const nextStart = Math.max(0, Number(args.start ?? target.start));
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, start: nextStart } : c)),
    }));
    return `Moved "${target.label}" to ${nextStart.toFixed(2)}s.`;
  }

  if (tool === "timeline.trim_clip") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) return "No clip found to trim.";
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
    if (!target) return "No clip found for transform.";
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
    if (!target) return "No clip found for speed change.";
    const rate = Math.max(0.25, Math.min(4, Number(args.speed ?? args.rate ?? 1)));
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === target.id ? { ...c, rate } : c)),
    }));
    return `Set speed of "${target.label}" to ${rate}x.`;
  }

  if (tool === "timeline.add_keyframe") {
    const target = findTargetClip(project, typeof args.clipId === "string" ? args.clipId : undefined, selectedId);
    if (!target) return "No clip found to keyframe.";
    const rawCh = String(args.channel ?? "scale");
    const channel: KeyChannel =
      rawCh === "x" || rawCh === "y" || rawCh === "scale" || rawCh === "rotation" || rawCh === "opacity"
        ? rawCh
        : "scale";
    const at = Math.max(0, Number(args.at ?? Math.max(0, playhead - target.start)));
    const defaultVal = channel === "scale" || channel === "opacity" ? 100 : 0;
    const value = Number(args.value ?? defaultVal);
    runtime.commitProject((p) => ({
      ...p,
      clips: p.clips.map((c) => {
        if (c.id !== target.id) return c;
        const existing = [...(c.keys ?? [])];
        const idx = existing.findIndex((k) => Math.abs(k.at - at) < 0.05);
        if (idx >= 0) {
          existing[idx] = { ...existing[idx], [channel]: value };
        } else {
          existing.push({ at, [channel]: value });
        }
        existing.sort((a, b) => a.at - b.at);
        return { ...c, keys: existing };
      }),
    }));
    return `Added ${channel}=${value} keyframe at ${at.toFixed(2)}s on "${target.label}".`;
  }

  if (tool === "timeline.add_text_title") {
    const text = String(args.text ?? "CUTLANE STUDIO");
    const duration = Math.max(0.5, Number(args.duration ?? args.length ?? 3.5));
    const start = args.start !== undefined ? Math.max(0, Number(args.start)) : playhead;
    const color = String(args.color ?? "#FFFFFF");
    const fontSize = normalizeFontSize(args);
    const textTrack = project.tracks.find((t) => t.kind === "text") ?? project.tracks.find((t) => t.kind === "video");
    if (!textTrack) return "No track available for text title.";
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
    if (!target) return "No clip selected for color grade.";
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
    if (!target) return "No clip found for Resolve node tree.";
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
    if (!target) return "No clip found for CST preset.";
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
    if (!target) return "No clip found for audio volume.";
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
    const prompt = String(args.prompt ?? "Cinematic studio scene");
    const cfg = runtime.getAiConfig();
    const active = cfg.providers[cfg.activeProvider];
    if (active?.id === "openai" && active.apiKey?.trim() && active.imageModel?.trim()) {
      const url = `${active.baseUrl.replace(/\/$/, "")}/images/generations`;
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${active.apiKey.trim()}`,
      };
      const bodyStr = JSON.stringify({ model: active.imageModel.trim(), prompt, size: "1024x1024" });
      const res = desktop
        ? await aiHttpPost(url, headers, bodyStr)
        : await fetch(url, { method: "POST", headers, body: bodyStr }).then(async (r) => ({
            status: r.status,
            ok: r.ok,
            body: await r.text(),
          }));
      if (!res.ok) {
        throw new Error(`OpenAI Image HTTP ${res.status}: ${res.body.slice(0, 160)}`);
      }
      const json = JSON.parse(res.body) as { data?: { b64_json?: string; url?: string }[] };
      const b64 = json.data?.[0]?.b64_json;
      if (!b64) {
        throw new Error("OpenAI Image API did not return base64 image data.");
      }
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const file = new File([bytes], "ai-generated-image.png", { type: "image/png" });
      const msg = await runtime.importGeneratedFile(file);
      return `Generated AI image via OpenAI -> ${msg}`;
    }
    const fallback = await generateProceduralImageFile(prompt, "neon", Number(args.width ?? 1280), Number(args.height ?? 720));
    const msg = await runtime.importGeneratedFile(fallback);
    return `Generated image "${fallback.name}" using the built-in code generator (no provider image model selected) -> ${msg}`;
  }

  if (tool === "assets.generate_video_code" || tool === "assets.generate_video_ai") {
    const prompt = String(args.prompt ?? "Cutlane AI Motion");
    const style = String(args.style ?? "aurora-wave");
    const duration = Number(args.duration ?? 3.5);
    const file = await generateProceduralVideoFile(prompt, style, duration);
    const msg = await runtime.importGeneratedFile(file);
    return `Generated animated motion video "${file.name}" (${duration}s) -> ${msg}`;
  }

  throw new Error(`Unknown AI tool: ${tool}`);
}
