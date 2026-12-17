import { applyCutPreset } from "./cut-application";
import { cutPairs, endOf, newClip, type Asset, type CutTransition, type Project } from "./model";

export type XmlTransitionRecipe = { style: "dissolve" | "wipe" | "push-left"; duration: number };

const transitionKinds = {
  dissolve: "dissolve",
  wipe: "wipe",
  "push-left": "t045",
} as const satisfies Record<XmlTransitionRecipe["style"], CutTransition["kind"]>;

function transitionKind(recipe: XmlTransitionRecipe) {
  if (!Object.hasOwn(transitionKinds, recipe.style)) throw new Error("Unsupported XML transition style.");
  if (!Number.isFinite(recipe.duration) || recipe.duration <= 0 || recipe.duration > 5) {
    throw new Error("XML transition duration must be greater than zero and no more than five seconds.");
  }
  return transitionKinds[recipe.style];
}

/** Apply the real Cutlane cut effect, with the same timing limits as built-in transitions. */
export function applyXmlTransition(project: Project, selectedIds: readonly string[], recipe: XmlTransitionRecipe): Project {
  const kind = transitionKind(recipe);
  const ids = new Set(selectedIds);
  if (ids.size !== 2) throw new Error("Select exactly two adjacent video or image clips to apply this transition.");
  const chosen = project.clips.filter((clip) => ids.has(clip.id)).sort((left, right) => left.start - right.start);
  if (chosen.length !== 2) throw new Error("The selected clips are no longer on this timeline.");
  const [outgoing, incoming] = chosen;
  const track = project.tracks.find((lane) => lane.id === outgoing.trackId);
  if (!track || track.kind !== "video" || track.id !== incoming.trackId) {
    throw new Error("The selected clips must be on the same video track.");
  }
  if (track.locked) throw new Error("Unlock the video track before applying a transition.");
  const visual = new Set(project.assets.filter((asset) => asset.kind === "video" || asset.kind === "image").map((asset) => asset.id));
  if (!outgoing.assetId || !incoming.assetId || !visual.has(outgoing.assetId) || !visual.has(incoming.assetId)) {
    throw new Error("The selected clips must contain available video or image media.");
  }
  // Existing legacy overlaps are not adjoining cuts. Replacing them via the
  // normal cut action can shift downstream clips, which this recipe must not do.
  if (Math.abs(endOf(outgoing) - incoming.start) >= 0.002 || cutPairs(project).get(incoming.id) !== outgoing.id) {
    throw new Error("The selected clips must touch at an edit point with no gap or overlap.");
  }
  // Replace an incompatible prior cut as a fresh centered transition.
  // The general preset helper also migrates legacy overlaps by rippling later
  // clips; XML must never do that when applied to existing adjoining clips.
  const previous = incoming.transition;
  const input = previous && (!previous.centered || previous.from !== outgoing.id)
    ? { ...project, clips: project.clips.map((clip) => clip.id === incoming.id ? { ...clip, transition: undefined } : clip) }
    : project;
  return applyCutPreset(input, incoming.id, kind, recipe.duration).project;
}

/** A two-still sample that leaves sufficient clip duration to preview the full native cut. */
export function createXmlTransitionPreviewProject(
  base: Project,
  outgoingAsset: Asset,
  incomingAsset: Asset,
  transition: XmlTransitionRecipe,
  before = false,
): Project {
  transitionKind(transition);
  const track = base.tracks.find((lane) => lane.kind === "video" && !lane.locked);
  if (!track) throw new Error("The transition preview needs an unlocked video track.");
  if (outgoingAsset.id === incomingAsset.id || outgoingAsset.kind !== "image" || incomingAsset.kind !== "image") {
    throw new Error("The transition preview needs two different sample images.");
  }
  const fps = base.fps;
  // Native applies in two-frame increments and consumes at most half of each
  // clip. One guard frame per side avoids floating-point truncation at the cap.
  const clipLength = Math.max(Math.ceil(2 * fps), 4 * Math.max(1, Math.round(transition.duration * fps / 2)) + 2) / fps;
  const [outgoing, incoming] = [outgoingAsset, incomingAsset].map((asset, index) => ({
    ...newClip(track, index * clipLength, asset),
    id: index === 0 ? "xml-preview-outgoing" : "xml-preview-incoming",
    length: clipLength,
    fit: "cover" as const,
  }));
  const project = { ...base, clips: [outgoing, incoming], assets: [outgoingAsset, incomingAsset] };
  return before ? project : applyXmlTransition(project, [outgoing.id, incoming.id], transition);
}
