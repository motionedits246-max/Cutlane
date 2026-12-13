import type { Grade } from "./grade";
import { initialMatteRefinement, refineMatteId } from "./matte-refinement";
import { createTrack, newClip, type Asset, type Clip, type Project } from "./model";

export type BackgroundChoice =
  | { kind: "color"; color: string }
  | { kind: "blur" }
  | { kind: "media"; assetId: string };
export type BackgroundPlacement = { choice: BackgroundChoice; balance?: Grade };

const backgroundTrackId = (id: string) => `cutout-background:${id}`;
const backdropPrefix = (id: string) => `${backgroundTrackId(id)}:`;
export const cutoutLinkId = (id: string) => `cutout-link:${id}`;
export const cutoutBalanceId = "cutout-light-balance";

export function removeCutoutBackdrop(project: Project, clip: Clip): Project {
  const id = backgroundTrackId(clip.id);
  if (!project.tracks.some((track) => track.id === id)) return project;
  const clips = project.clips.filter((item) => !item.id.startsWith(backdropPrefix(clip.id)));
  const used = clips.some((item) => item.trackId === id);
  return { ...project, tracks: used ? project.tracks : project.tracks.filter((track) => track.id !== id), clips };
}

export function replaceCutoutBackdrop(project: Project, clip: Clip, original: Asset, { choice, balance }: BackgroundPlacement): Project {
  const prior = removeCutoutBackdrop(project, clip);
  const index = prior.tracks.findIndex((track) => track.id === clip.trackId);
  if (index < 0 || prior.tracks[index].locked) return project;
  const backdrop = choice.kind === "media" ? prior.assets.find((asset) => asset.id === choice.assetId && asset.kind !== "audio") : original;
  if (!backdrop) throw new Error("The replacement media is unavailable.");
  const existing = prior.tracks.find((track) => track.id === backgroundTrackId(clip.id));
  if (existing) throw new Error("Move the other clips off the previous background track before replacing it.");
  const track = { ...createTrack(choice.kind === "color" ? "text" : "video"), id: backgroundTrackId(clip.id), name: "Cutout background" };
  const layers: Clip[] = [];
  if (choice.kind === "color") {
    const color = /^#[\da-f]{6}$/i.test(choice.color) ? choice.color : "#161923";
    const { width, height } = project;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`;
    layers.push({ ...newClip(track, clip.start), label: "Solid background", text: "Background", y: 0,
      length: clip.length, scale: 150, textVisual: { svg } });
  } else if (choice.kind === "blur" || backdrop.kind === "image") {
    layers.push({ ...newClip(track, clip.start, backdrop), label: choice.kind === "blur" ? "Blurred source" : backdrop.name,
      length: clip.length, fit: "cover", volume: 0, source: choice.kind === "blur" ? clip.source : 0,
      rate: choice.kind === "blur" ? clip.rate : 1, effects: choice.kind === "blur" ? ["e069"] : [] });
  } else {
    const source = backdrop.initialRange?.start ?? 0;
    const remaining = Math.min(backdrop.initialRange?.end ?? backdrop.duration, backdrop.duration) - source;
    const frames = Math.floor(remaining * project.fps + 1e-7);
    const count = Math.ceil(clip.length * project.fps / frames - 1e-7);
    if (frames < 1 || count > 250) throw new Error("Choose a longer background video for this clip.");
    for (let i = 0; i < count; i++) {
      const offset = i * frames / project.fps;
      layers.push({ ...newClip(track, clip.start + offset, backdrop), source,
        length: Math.min(frames / project.fps, clip.length - offset), fit: "cover", volume: 0 });
    }
  }
  const edgeEnabled = clip.effects.includes(refineMatteId);
  const linkId = clip.linkId ?? cutoutLinkId(clip.id);
  const foreground = { ...clip, linkId, effects: edgeEnabled ? clip.effects : [...clip.effects, refineMatteId],
    frameInputs: edgeEnabled ? clip.frameInputs : { ...clip.frameInputs, [refineMatteId]: { options: initialMatteRefinement } },
    grades: [...(clip.grades ?? []).filter((grade) => grade.id !== cutoutBalanceId), ...(balance ? [balance] : [])] };
  return {
    ...prior, tracks: [...prior.tracks.slice(0, index + 1), track, ...prior.tracks.slice(index + 1)],
    clips: [...prior.clips.map((item) => item.id === clip.id ? foreground : item),
      ...layers.map((item, position) => ({ ...item, id: `${backdropPrefix(clip.id)}${position}`, linkId }))],
  };
}
