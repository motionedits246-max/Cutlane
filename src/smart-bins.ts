import type { Asset, Project } from "./model";
import { cameraMotion, frameQuality, sampleVisual, visualDistance, visualSignature } from "./visual-insights";

export type SmartTagResult = { asset: Asset; tags: string[] };

export async function suggestSmartTags(asset: Asset, signal: AbortSignal): Promise<SmartTagResult> {
  const { start, end } = asset.initialRange ?? { start: 0, end: asset.duration };
  const times = asset.kind === "image" ? [0] : [.18, .52, .8].flatMap((fraction) => {
    const at = start + (end - start) * fraction;
    return [at, Math.min(end - .001, at + .15)];
  });
  const frames = await sampleVisual(asset, times, signal);
  const tags: string[] = [];
  if (asset.width > 0 && asset.height > 0) {
    tags.push(asset.width > asset.height * 1.08 ? "Landscape" : asset.height > asset.width * 1.08 ? "Portrait" : "Square");
  }
  if (frames.length && frames.every((frame) => frameQuality(frame).dark)) tags.push("Dark footage");
  if (asset.kind === "video") {
    let moving = 0;
    const snapshots = frames.filter((_, index) => index % 2 === 0).map(visualSignature);
    for (let index = 0; index + 1 < frames.length; index += 2) {
      if (cameraMotion(frames[index], frames[index + 1])) moving++;
    }
    if (moving >= 2) tags.push("Camera movement");
    if (snapshots.slice(1).some((frame, index) => visualDistance(frame, snapshots[index]) > .19))
      tags.push("Scene changes");
  }
  return { asset, tags };
}

export function applySmartTags(project: Project, results: readonly SmartTagResult[]) {
  const indexed = new Map(results.map((item) => [item.asset.id, item]));
  const assets = project.assets.map((item) => {
    const match = indexed.get(item.id);
    if (!match || match.asset.path !== item.path || match.asset.initialRange?.start !== item.initialRange?.start ||
        match.asset.initialRange?.end !== item.initialRange?.end) return item;
    const before = item.organization?.smartTags ?? [];
    if (before.length === match.tags.length && before.every((tag, index) => tag === match.tags[index])) return item;
    return { ...item, organization: { ...item.organization, smartTags: match.tags } };
  });
  return assets.some((asset, i) => asset !== project.assets[i]) ? { ...project, assets } : project;
}
