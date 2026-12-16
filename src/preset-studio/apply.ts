import { createTrack, newClip, roundTime, type Asset, type Project } from "../model";

/** The caller records this entire change as a single timeline edit. */
export function placeStudioClip(project: Project, asset: Asset, at: number, addedAt: number): Project {
  const organized = { ...asset, organization: { ...asset.organization, addedAt } };
  const start = roundTime(Math.max(0, at), project.fps);
  const lane = createTrack("video", project.tracks.filter(({ kind }) => kind === "video").length + 1);
  return { ...project, matchFirstClip: false, assets: [...project.assets, organized],
    tracks: [lane, ...project.tracks], clips: [...project.clips, newClip(lane, start, organized)] };
}
