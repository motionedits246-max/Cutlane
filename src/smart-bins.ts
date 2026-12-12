import type { Asset, Project } from "./model";
import { tagPictureFrame } from "./desktop";
import { cameraMotion, frameQuality, jpegForAnalysis, sampleVisual, visualDistance, visualSignature } from "./visual-insights";

export type SmartTagResult = { asset: Asset; tags: string[] };

const objects = ["Person", "Animal", "Vehicle", "Building", "Plant", "Food", "Screen", "Sports equipment", "Furniture", "Instrument", "Book"];
const shots = ["Detail", "Close-up", "Medium", "Wide"];
const isVisionTag = (tag: string) => tag.startsWith("Object · ") || tag.startsWith("Shot · ");

export function frameTags(response: string) {
  const data = JSON.parse(response);
  if (!data || !Array.isArray(data.objects) || typeof data.shot !== "string") {
    throw new Error("The local vision model returned invalid media tags.");
  }
  const terms = new Set(data.objects.filter((value: unknown) => typeof value === "string")
    .map((value: string) => value.trim().toLowerCase()));
  const tags = objects.filter((name) => terms.has(name.toLowerCase())).map((name) => `Object · ${name}`);
  const shot = shots.find((name) => name.toLowerCase() === data.shot.trim().toLowerCase());
  if (shot) tags.push(`Shot · ${shot}`);
  return tags;
}

export async function suggestVisionTags({ asset, tags }: SmartTagResult, signal: AbortSignal): Promise<SmartTagResult> {
  const { start, end } = asset.initialRange ?? { start: 0, end: asset.duration };
  const times = asset.kind === "image" ? [0] : (end - start < 3 ? [.5] : [.2, .5, .8])
    .map((fraction) => start + (end - start) * fraction);
  const frames = await sampleVisual(asset, times, signal, 384);
  if (!frames.length) throw new Error("The source could not be sampled.");
  const visionTags = new Set<string>();
  for (const frame of frames) {
    signal.throwIfAborted();
    const response = await tagPictureFrame(jpegForAnalysis(frame));
    signal.throwIfAborted();
    frameTags(response).forEach((tag) => visionTags.add(tag));
  }
  return { asset, tags: [...tags.filter((tag) => !isVisionTag(tag)), ...[...visionTags].sort()] };
}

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
  const savedVisionTags = asset.organization?.smartTags?.filter(isVisionTag) ?? [];
  return { asset, tags: [...tags, ...savedVisionTags] };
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
