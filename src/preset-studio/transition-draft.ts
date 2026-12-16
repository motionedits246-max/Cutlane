import type { Asset, Clip, CutTransition, Project } from "../model";

export type StudioTransition = { version: 1; kind: "dissolve" | "wipe" | "t041"; seconds: number };
export const initialStudioTransition: StudioTransition = { version: 1, kind: "dissolve", seconds: .5 };

export function transitionSnapshot(recipe: StudioTransition): StudioTransition {
  if (recipe.version !== 1 || !["dissolve", "wipe", "t041"].includes(recipe.kind) ||
      !Number.isFinite(recipe.seconds) || recipe.seconds <= 0 || recipe.seconds > 5) {
    throw new Error("Invalid transition preset settings.");
  }
  return { version: 1, kind: recipe.kind, seconds: recipe.seconds };
}

function sourceHandle(clip: Clip, asset: Asset, edge: "head" | "tail") {
  if (asset.kind === "image") return Infinity;
  if (asset.kind !== "video" || !Number.isFinite(asset.duration) || !Number.isFinite(clip.rate) || clip.rate <= 0 ||
      clip.retimeCurve || clip.compound || !Number.isFinite(clip.source) || clip.source < 0) {
    throw new Error("Choose simple still or video clips with available source frames.");
  }
  return Math.max(0, edge === "head" ? clip.source / clip.rate
    : (asset.duration - clip.source) / clip.rate - clip.length);
}

export function analyzeStudioCut(project: Project, outgoingId: string, incomingId: string, raw: StudioTransition) {
  const recipe = transitionSnapshot(raw);
  const a = project.clips.find((clip) => clip.id === outgoingId);
  const b = project.clips.find((clip) => clip.id === incomingId);
  const lane = a && project.tracks.find((track) => track.id === a.trackId);
  if (!a || !b || a.trackId !== b.trackId || !lane || lane.kind !== "video" || lane.hidden || lane.locked ||
      Math.abs(a.start + a.length - b.start) > .002 || b.start <= a.start || a.length <= 0 || b.length <= 0 ||
      [a, b].some((clip) => clip.compound || clip.layoutCell || clip.motionParent || clip.retimeCurve || clip.transformExpressions ||
        clip.motions?.length || clip.effects?.length || clip.grades?.length || clip.cornerPin?.length || clip.masks?.some((m) => m.enabled)) ||
      b.transition && !b.transition.centered ||
      project.clips.some((clip) => clip.id !== a.id && clip.id !== b.id && clip.trackId === lane.id &&
        clip.start < b.start + .002 && clip.start + clip.length > b.start - .002)) {
    throw new Error("Choose a straight cut between two simple picture clips on one visible, unlocked track.");
  }
  const mediaA = project.assets.find(({ id }) => id === a.assetId);
  const mediaB = project.assets.find(({ id }) => id === b.assetId);
  if (!mediaA || !mediaB || !mediaA.path || !mediaB.path) throw new Error("Relink both clips before adding a transition.");
  const fps = project.fps;
  if (!Number.isFinite(fps) || fps <= 0) throw new Error("This timeline has an invalid frame rate.");
  const aTail = sourceHandle(a, mediaA, "tail");
  const bHead = sourceHandle(b, mediaB, "head");
  const half = Math.floor(Math.min(aTail, bHead, a.length, b.length, 2.5) * fps + 1e-7);
  const requestedHalf = Math.max(1, Math.floor(recipe.seconds * fps / 2 + 1e-7));
  const frames = 2 * Math.min(half, requestedHalf);
  const at = b.start;
  return { a, b, aTail, bHead, at, frames, fps, seconds: frames / fps, shortened: half < requestedHalf };
}

export function applyStudioTransition(project: Project, outgoingId: string, incomingId: string, input: StudioTransition) {
  const recipe = transitionSnapshot(input);
  const plan = analyzeStudioCut(project, outgoingId, incomingId, recipe);
  if (plan.frames < 2) {
    throw new Error("Not enough spare source frames. Trim the outgoing clip’s end and incoming clip’s start, then close the gap.");
  }
  const kinds: Record<StudioTransition["kind"], CutTransition["kind"]> = {
    dissolve: "studio-dissolve", wipe: "studio-wipe", t041: "studio-push",
  };
  const transition: CutTransition = { from: plan.a.id, kind: kinds[recipe.kind], duration: plan.seconds, centered: true };
  return { ...project, clips: project.clips.map((c) => c.id === plan.b.id ? { ...c, transition } : c) };
}
