import { decodeTitleImage, paintTitleImage, titleImageUrl } from "./title-photo-fill";
import { AI_FRAME_MAX_BASE64, type AiVisionFrame } from "./ai-vision";
import { effectStyleUsesAudio } from "./effect-styles";
import { makeFrameReader, resolveTrackMatte } from "./frame-reader";
import { activeGrades, gradeTables } from "./grade";
import { maskAlphaAt } from "./mask";
import { animationScale, clamp, durationOf, looks, opacityAt, poseAt, renderClips, type Clip, type Project, type RenderClip } from "./model";
import { titleFont, revealText } from "./preset-text";
import { titleAnimation } from "./title-motion";
import { paintAdvancedTitle } from "./title-canvas";
import { titleTiming } from "./title-timing";
import { audioAt } from "./timeline-signal";

const previewSize = 640;
const maximumLayers = 24;

function context(width: number, height: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("The timeline preview renderer is unavailable.");
  return ctx;
}

export function timelineSampleTime(project: Pick<Project, "clips" | "fps">, requested: unknown): number {
  const duration = durationOf(project);
  if (!duration) throw new Error("The timeline is empty. Add picture media before inspecting a frame.");
  if (typeof requested !== "number" || !Number.isFinite(requested) || requested < 0 || requested > duration + 1e-6) {
    throw new Error(`Choose a timeline timestamp from 0 to ${duration.toFixed(3)} seconds.`);
  }
  // Preview the frame visible at this timestamp, including the last frame at the end.
  return Math.min(Math.floor(requested * project.fps + 1e-6), Math.ceil(duration * project.fps - 1e-6) - 1) / project.fps;
}

function paintPose(ctx: CanvasRenderingContext2D, clip: Clip, age: number, alpha: number) {
  const { width, height } = ctx.canvas;
  const pose = poseAt(clip, age);
  const scale = pose.scale * animationScale(clip, age) / 100;
  ctx.translate(width * (.5 + pose.x / 100), height * (.5 + pose.y / 100));
  ctx.rotate(pose.rotation * Math.PI / 180);
  ctx.scale(scale * (clip.flipX ? -1 : 1), scale * (clip.flipY ? -1 : 1));
  ctx.globalAlpha *= alpha;
}

function applyGrade(input: CanvasRenderingContext2D, buffer: CanvasRenderingContext2D, clip: Clip) {
  const { width, height } = input.canvas;
  for (const grade of activeGrades(clip)) {
    const tables = gradeTables(grade);
    const frame = input.getImageData(0, 0, width, height);
    for (let at = 0; at < frame.data.length; at += 4) {
      for (let channel = 0; channel < 3; channel++) frame.data[at + channel] = tables[channel][frame.data[at + channel]] * 255;
    }
    input.putImageData(frame, 0, 0);
    if (grade.saturation !== 1 || grade.hue !== 0) {
      buffer.clearRect(0, 0, width, height);
      buffer.save();
      buffer.filter = `saturate(${clamp(grade.saturation, 0, 2)}) hue-rotate(${grade.hue}deg)`;
      buffer.drawImage(input.canvas, 0, 0);
      buffer.restore();
      input.clearRect(0, 0, width, height);
      input.drawImage(buffer.canvas, 0, 0);
    }
  }
}

async function drawTitle(ctx: CanvasRenderingContext2D, entry: RenderClip, at: number, project: Project, layers: RenderClip[]) {
  const { clip } = entry;
  const age = clamp(at - clip.start, 0, clip.length);
  const style = clip.textVisual;
  if (style?.titleImage) {
    paintTitleImage(ctx, clip, age, await decodeTitleImage(titleImageUrl(clip, project.assets)));
    return true;
  }
  if (style?.svg || style?.lottie) return false;
  if (style?.rich || style?.autoFit || style?.font?.startsWith("system:") || titleAnimation(style?.animation?.id)?.renderer === "canvas") {
    paintAdvancedTitle(ctx, clip, age, titleTiming(project, layers, entry));
    return true;
  }
  const { width, height } = ctx.canvas;
  const title = style ? revealText(clip.text ?? clip.label, style, age) : clip.text ?? clip.label;
  ctx.save();
  paintPose(ctx, clip, age, opacityAt(clip, age));
  const size = height * clip.fontSize / 100;
  ctx.font = `650 ${size}px ${titleFont(style?.font)}`;
  ctx.fillStyle = clip.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = title.split("\n").slice(0, 20);
  for (const [i, line] of lines.entries()) ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.18, width * .96);
  ctx.restore();
  return true;
}

/** Renders a bounded, read-only preview still without touching the editor playhead. */
export async function captureAiTimelineFrame(project: Project, requested: unknown, signal?: AbortSignal): Promise<AiVisionFrame> {
  const at = timelineSampleTime(project, requested);
  const layers = renderClips(project);
  const visible = layers.filter((entry) => !entry.track.hidden && (entry.track.kind === "video" || entry.track.kind === "text")
    && at >= entry.from - 1e-6 && at < entry.to - 1e-6);
  if (visible.length > maximumLayers) throw new Error("Too many layers are visible to inspect this preview. Choose another timestamp.");
  if (!visible.length) throw new Error(`There is no visible picture at ${at.toFixed(3)}s. Choose another timestamp.`);
  const factor = Math.min(1, previewSize / Math.max(project.width, project.height));
  const width = Math.max(1, Math.round(project.width * factor)), height = Math.max(1, Math.round(project.height * factor));
  const output = context(width, height);
  const gradeSource = context(width, height);
  const buffer = context(width, height);
  const layer = context(width, height);
  output.fillStyle = "#000";
  output.fillRect(0, 0, width, height);
  let painted = false;

  for (const entry of visible) {
    signal?.throwIfAborted();
    if (entry.track.kind === "text") {
      painted = (await drawTitle(output, entry, at, project, layers)) || painted;
      continue;
    }
    const { clip } = entry;
    const asset = project.assets.find(({ id }) => id === clip.assetId);
    if (!asset || asset.kind === "audio") throw new Error("A visible source is missing. Relink the media before inspecting this frame.");
    const input = { ...asset, path: asset.optimized || asset.proxy || asset.path };
    const age = clamp(at - clip.start, 0, clip.length);
    const cell = clip.layoutCell;
    const w = Math.max(1, width * (cell?.width ?? 100) / 100);
    const h = Math.max(1, height * (cell?.height ?? 100) / 100);
    const reader = makeFrameReader(input, project.assets, w, h, project.fps, previewSize, true);
    let disposed = false;
    const abort = () => {
      if (!disposed) { disposed = true; reader.dispose(); }
    };
    signal?.addEventListener("abort", abort, { once: true });
    try {
      await reader.paint(clip, age, true, clip.effects.some(effectStyleUsesAudio) ? audioAt(project, layers, at) : undefined,
        project.reduceClipMotion, resolveTrackMatte(clip, entry, layers));
      signal?.throwIfAborted();
      gradeSource.clearRect(0, 0, width, height);
      gradeSource.drawImage(reader.picture, 0, 0, width, height);
      applyGrade(gradeSource, buffer, clip);

      layer.clearRect(0, 0, width, height);
      layer.save();
      try {
        const offset = at - clip.start;
        const dissolve = entry.cut?.kind === "dissolve";
        const progress = dissolve && entry.cut
          ? clamp(offset / entry.cut.duration + (entry.cut.centered ? .5 : 0), 0, 1) : 1;
        paintPose(layer, clip, age, progress * opacityAt(clip, age, dissolve && !entry.cut?.centered));
        const crop = (clip.crop ?? 0) / 100;
        if (crop) {
          layer.beginPath();
          layer.rect(w * (crop - .5), h * (crop - .5), w * (1 - 2 * crop), h * (1 - 2 * crop));
          layer.clip();
        }
        const filters = [looks.find((look) => look.id === clip.look)?.css,
          clip.exposure ? `brightness(${1 + clip.exposure * .005})` : "",
          clip.contrast ? `contrast(${1 + clip.contrast * .008})` : "",
          clip.saturation ? `saturate(${1 + clip.saturation * .01})` : "",
        ].filter(Boolean).join(" ");
        if (filters) layer.filter = filters;
        const x = cell ? width * (cell.x + cell.width / 2) / 100 - width / 2 : 0;
        const y = cell ? height * (cell.y + cell.height / 2) / 100 - height / 2 : 0;
        layer.drawImage(gradeSource.canvas, x - w / 2, y - h / 2, w, h);
      } finally { layer.restore(); }
      const masks = clip.masks;
      if (!clip.cornerPin?.length && masks?.some(({ enabled }) => enabled)) {
        const frame = layer.getImageData(0, 0, width, height);
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          frame.data[(y * width + x) * 4 + 3] *= maskAlphaAt(masks, age, x / width, y / height, width, height);
        }
        layer.putImageData(frame, 0, 0);
      }
      output.save();
      if (clip.blendMode && clip.blendMode !== "normal") output.globalCompositeOperation = clip.blendMode === "plus-lighter" ? "lighter" : clip.blendMode;
      output.drawImage(layer.canvas, 0, 0);
      output.restore();
      painted = true;
    } finally {
      signal?.removeEventListener("abort", abort);
      abort();
    }
  }
  if (!painted) throw new Error("This timestamp has graphics that are not supported by AI’s timeline still preview.");
  signal?.throwIfAborted();
  const prefix = "data:image/jpeg;base64,";
  for (const quality of [.8, .6, .4]) {
    const url = output.canvas.toDataURL("image/jpeg", quality);
    if (url.startsWith(prefix) && url.length - prefix.length <= AI_FRAME_MAX_BASE64) {
      return { at, width, height, base64: url.slice(prefix.length) };
    }
  }
  throw new Error("Could not encode the timeline frame within the image size limit.");
}
