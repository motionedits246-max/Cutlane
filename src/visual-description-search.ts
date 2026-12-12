import type { Asset, Project, VisualDescription } from "./model";
import * as io from "./desktop";
import { sampleVisual } from "./visual-insights";

export type DescriptionIndex = { asset: Asset; descriptions: VisualDescription[] };

export function packDescriptionVector(values: number[]) {
  const norm = Math.hypot(...values);
  if (!(norm > 0) || !Number.isFinite(norm)) throw new Error("The local model returned an empty vector.");
  return btoa(String.fromCharCode(...values.map((value) => Math.round(127 * value / norm) + 128)));
}

function similarity(a: string, b: string) {
  if (!a || a.length !== b.length) return -1;
  try {
    const left = atob(a), right = atob(b);
    let dot = 0, u = 0, v = 0;
    for (let i = 0; i < left.length; i++) {
      const x = left.charCodeAt(i) - 128, y = right.charCodeAt(i) - 128;
      dot += x * y;
      u += x * x;
      v += y * y;
    }
    return u && v ? dot / Math.sqrt(u * v) : -1;
  } catch { return -1; }
}

export async function describeAsset(asset: Asset, signal: AbortSignal): Promise<DescriptionIndex | undefined> {
  const { start, end } = asset.initialRange ?? { start: 0, end: asset.duration };
  const times = asset.kind === "image" ? [0] : (end - start < 3 ? [.5] : [.15, .5, .85])
    .map((part) => start + (end - start) * part);
  const frames = await sampleVisual(asset, times, signal, 384).catch(() => {
    signal.throwIfAborted();
    return [];
  });
  if (!frames.length) return undefined;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cutlane could not start frame analysis.");
  const texts: string[] = [];
  for (const frame of frames) {
    signal.throwIfAborted();
    canvas.width = frame.width;
    canvas.height = frame.height;
    context.putImageData(frame, 0, 0);
    const image = canvas.toDataURL("image/jpeg", .82).split(",", 2)[1];
    texts.push(await io.describePictureFrame(image));
  }
  signal.throwIfAborted();
  const vectors = await io.embedPictureText(texts);
  signal.throwIfAborted();
  return { asset, descriptions: texts.map((text, i) => ({ at: times[i], text, vector: packDescriptionVector(vectors[i]) })) };
}

export function applyDescriptionIndex(project: Project, entries: readonly DescriptionIndex[]) {
  const indexed = new Map(entries.map((entry) => [entry.asset.id, entry]));
  const assets = project.assets.map((item) => {
    const entry = indexed.get(item.id);
    if (!entry || entry.asset.path !== item.path || entry.asset.initialRange?.start !== item.initialRange?.start ||
        entry.asset.initialRange?.end !== item.initialRange?.end) return item;
    return { ...item, organization: { ...item.organization, visualDescriptions: entry.descriptions } };
  });
  return assets.some((asset, i) => asset !== project.assets[i]) ? { ...project, assets } : project;
}

export function findDescriptions(assets: Asset[], vector: string) {
  const found = assets.flatMap((asset) => {
    const options = (asset.organization?.visualDescriptions ?? []).map((item) =>
      ({ ...item, asset, score: similarity(vector, item.vector) })).sort((a, b) => b.score - a.score);
    return options[0]?.score > .13 ? [options[0]] : [];
  });
  return found.sort((a, b) => b.score - a.score).slice(0, 20);
}
