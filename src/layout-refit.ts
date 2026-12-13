import { clamp, type Clip, type Project } from "./model";
import { titleFont } from "./preset-text";

export const refitFormats = [
  { label: "16:9", width: 1920, height: 1080 },
  { label: "9:16", width: 1080, height: 1920 },
  { label: "1:1", width: 1080, height: 1080 },
];

export function refitLayout(project: Project, width: number, height: number): Project {
  if (project.width === width && project.height === height) return project;
  const ratio = width / height, previous = project.width / project.height;
  const pad = ratio < .8 ? { left: 8, right: 20, top: 13, bottom: 25 } : { left: 6, right: 6, top: 9, bottom: 9 };
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const context = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : undefined;
  function visit(clip: Clip): Clip {
    if (clip.compound) return { ...clip, compound: { ...clip.compound, clips: clip.compound.clips.map(visit) } };
    if (clip.text !== undefined) {
      if (context) context.font = `650 100px ${titleFont(clip.textVisual?.font)}`;
      const lines = clip.text.split("\n");
      const widthEm = Math.max(1, ...lines.map((line) => context ? context.measureText(line).width / 100 : Array.from(line).length * .56));
      const scale = Math.max(clip.scale, ...clip.keys.flatMap((key) => key.scale === undefined ? [] : [key.scale])) / 100;
      const [safeWidth, safeHeight] = [100 - pad.left - pad.right, 100 - pad.top - pad.bottom];
      const fontSize = Math.min(clip.fontSize, safeWidth * ratio / Math.max(.1, widthEm * scale), safeHeight / Math.max(.1, lines.length * 1.24 * scale));
      const halfWidth = Math.min(safeWidth / 2, widthEm * fontSize * scale / ratio / 2);
      const halfHeight = Math.min(safeHeight / 2, lines.length * 1.24 * fontSize * scale / 2);
      const x = (value: number) => clamp(value * previous / ratio, pad.left - 50 + halfWidth, 50 - pad.right - halfWidth);
      const y = (value: number) => clamp(value, pad.top - 50 + halfHeight, 50 - pad.bottom - halfHeight);
      return { ...clip, fontSize: Math.max(1, fontSize), x: x(clip.x), y: y(clip.y), keys: clip.keys.map((key) => ({
        ...key, ...(key.x !== undefined && { x: x(key.x) }), ...(key.y !== undefined && { y: y(key.y) }),
      })) };
    }
    const asset = assets.get(clip.assetId ?? "");
    const assetRatio = asset?.width && asset.height ? asset.width / asset.height : previous;
    if (clip.templateSlot && clip.fit === "cover" && Math.min(ratio / assetRatio, assetRatio / ratio) < .65)
      return { ...clip, fit: "blur" };
    return clip;
  }
  return { ...project, width, height, matchFirstClip: undefined, clips: project.clips.map(visit),
    sequences: project.sequences?.map((sequence) => sequence.canvas ? sequence : { ...sequence, clips: sequence.clips.map(visit) }) };
}
