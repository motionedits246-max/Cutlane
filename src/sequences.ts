import {
  createTrack,
  durationOf,
  endOf,
  type Asset,
  type Clip,
  type Compound,
  type Project,
  type Sequence,
  type Track,
} from "./model";

export type TimelineAddress = { sequence?: string; path: string[] };
export const mainTimeline: TimelineAddress = { path: [] };
export const timelineKey = ({ sequence, path }: TimelineAddress) =>
  [sequence ?? "main", ...path].join("/");

export function canLinkSequence(project: Project, source: string, current?: string) {
  const byId = new Map(project.sequences?.map((sequence) => [sequence.id, sequence]));
  const checked = new Set<string>();
  const checking = new Set<string>();
  function inspect(id: string): boolean {
    if (id === current || checking.has(id)) return false;
    if (checked.has(id)) return true;
    const sequence = byId.get(id);
    if (!sequence) return false;
    checking.add(id);
    const safe = clipsSafe(sequence.clips);
    checking.delete(id);
    if (safe) checked.add(id);
    return safe;
  }
  function clipsSafe(clips: Clip[]): boolean {
    return clips.every((clip) => clip.sequenceId ? inspect(clip.sequenceId)
      : !clip.compound || clipsSafe(clip.compound.clips));
  }
  return inspect(source);
}

export function synchronizeSequenceInstances(project: Project): Project {
  if (!project.sequences?.length) return project;
  const byId = new Map(project.sequences.map((sequence) => [sequence.id, sequence]));
  const resolved = new Map<string, Sequence>();
  const visiting = new Set<string>();
  const minimum = 1 / project.fps;

  function sequenceFor(id: string): Sequence | undefined {
    if (visiting.has(id)) return;
    const known = resolved.get(id);
    if (known) return known;
    const source = byId.get(id);
    if (!source) return;
    visiting.add(id);
    const clips = sync(source.clips);
    visiting.delete(id);
    const sequence = clips === source.clips ? source : { ...source, clips };
    resolved.set(id, sequence);
    return sequence;
  }
  function sync(clips: Clip[]): Clip[] {
    const next = clips.map((clip) => {
      if (!clip.compound) return clip;
      if (!clip.sequenceId) {
        const children = sync(clip.compound.clips);
        return children === clip.compound.clips ? clip : { ...clip, compound: { ...clip.compound, clips: children } };
      }
      const source = sequenceFor(clip.sequenceId);
      if (!source) return clip;
      const previous = clip.compound;
      const duration = Math.max(minimum, durationOf(source));
      if (previous.tracks === source.tracks && previous.clips === source.clips && previous.markers === source.markers &&
          previous.rangeIn === source.rangeIn && previous.rangeOut === source.rangeOut && previous.duration === duration) return clip;
      const full = clip.source < 0.00001 && Math.abs(clip.length - previous.duration) < 0.00001;
      const start = Math.min(clip.source, duration - minimum);
      return {
        ...clip, source: start, length: full ? duration : Math.min(clip.length, duration - start),
        compound: { tracks: source.tracks, clips: source.clips, markers: source.markers,
          rangeIn: source.rangeIn, rangeOut: source.rangeOut, duration },
      };
    });
    return next.some((clip, index) => clip !== clips[index]) ? next : clips;
  }
  const sequences = project.sequences.map((sequence) => sequenceFor(sequence.id) ?? sequence);
  const clips = sync(project.clips);
  return clips === project.clips && sequences.every((value, index) => value === project.sequences![index])
    ? project : { ...project, sequences, clips };
}

export function orderedTracks(tracks: Track[]) {
  let audioSeen = false;
  let reorder = false;
  for (const track of tracks) {
    if (track.kind === "audio") audioSeen = true;
    else if (audioSeen) {
      reorder = true;
      break;
    }
  }
  if (!reorder) return tracks;
  return [
    ...tracks.filter((track) => track.kind !== "audio"),
    ...tracks.filter((track) => track.kind === "audio"),
  ];
}

export function compoundAt(root: Project, address: TimelineAddress) {
  const sequence = root.sequences?.find(({ id }) => id === address.sequence);
  let clips = sequence?.clips ?? root.clips;
  let item: Clip | undefined;
  for (const id of address.path) {
    item = clips.find(
      (candidate) => candidate.id === id && candidate.compound,
    );
    if (!item?.compound) return;
    clips = item.compound.clips;
  }
  return item;
}

export function timelineView(
  root: Project,
  address: TimelineAddress,
): Project {
  const sequence = root.sequences?.find(({ id }) => id === address.sequence);
  const section = compoundAt(root, address)?.compound ?? sequence ?? root;
  return {
    ...root,
    ...sequence?.canvas,
    matchFirstClip: sequence?.canvas ? undefined : root.matchFirstClip,
    tracks: orderedTracks(section.tracks),
    clips: section.clips,
    markers: section.markers,
    rangeIn: section.rangeIn,
    rangeOut: section.rangeOut,
  };
}

export function changeTimeline(
  root: Project,
  address: TimelineAddress,
  update: (p: Project) => Project,
): Project {
  const view = timelineView(root, address);
  const next = update(view);
  if (next === view) return root;
  const { clips, markers, rangeIn, rangeOut } = next;
  const content = {
    clips,
    markers,
    rangeIn,
    rangeOut,
    tracks: orderedTracks(next.tracks),
  };
  const sequence = root.sequences?.find(({ id }) => id === address.sequence);
  const canvas = sequence?.canvas;
  const globals = {
    name: next.name,
    width: canvas ? root.width : next.width,
    height: canvas ? root.height : next.height,
    fps: next.fps,
    matchFirstClip: canvas ? root.matchFirstClip : next.matchFirstClip,
    assets: next.assets,
  };

  function replace(
    section: Project | Sequence | Compound,
    depth: number,
  ): Clip[] {
    if (depth === address.path.length) return content.clips;
    const parent = section.clips.find(
      (clip) => clip.id === address.path[depth] && clip.compound,
    );
    if (!parent?.compound) return section.clips;
    const childClips = replace(parent.compound, depth + 1);
    const childDuration = Math.max(
      1 / next.fps,
      durationOf({ clips: childClips }),
    );
    const full =
      parent.source === 0 &&
      Math.abs(parent.length - parent.compound.duration) < 0.001;
    const source = Math.min(parent.source, childDuration - 1 / next.fps);
    const length = full
      ? childDuration
      : Math.min(parent.length, childDuration - source);
    const compound =
      depth + 1 === address.path.length
        ? { ...content, duration: childDuration }
        : { ...parent.compound, clips: childClips, duration: childDuration };
    return section.clips.map((clip) =>
      clip === parent ? { ...clip, length, source, compound } : clip,
    );
  }

  if (sequence) {
    return {
      ...root,
      ...globals,
      sequences: root.sequences?.map((section) =>
        section === sequence
          ? {
              ...section,
              ...(canvas && { canvas: { width: next.width, height: next.height } }),
              ...(address.path.length
                ? { clips: replace(section, 0) }
                : content),
            }
          : section,
      ),
    };
  }
  if (address.path.length)
    return { ...root, ...globals, clips: replace(root, 0) };
  return { ...root, ...globals, ...content };
}

export function listCompounds(root: Project) {
  const results: {
    clip: Clip;
    address: TimelineAddress;
    crumbs: string[];
  }[] = [];
  function visit(clips: Clip[], address: TimelineAddress, crumbs: string[]) {
    for (const clip of clips)
      if (clip.compound) {
        const next = { ...address, path: [...address.path, clip.id] };
        results.push({ clip, address: next, crumbs });
        visit(clip.compound.clips, next, [...crumbs, clip.label]);
      }
  }
  visit(root.clips, mainTimeline, ["Main timeline"]);
  for (const sequence of root.sequences ?? [])
    visit(sequence.clips, { sequence: sequence.id, path: [] }, [
      sequence.name,
    ]);
  return results;
}

export function clearVacatedTracks(before: Project, next: Project) {
  const occupied = new Set(next.clips.map((clip) => clip.trackId));
  const previous = new Set(before.clips.map((clip) => clip.trackId));
  return {
    ...next,
    tracks: next.tracks.filter(
      (track) =>
        track.locked || occupied.has(track.id) || !previous.has(track.id),
    ),
  };
}

function mapClipAssets(clip: Clip, map: (id: string) => string): Clip {
  return {
    ...clip,
    assetId: clip.assetId ? map(clip.assetId) : undefined,
    compound: clip.compound ? { ...clip.compound, clips: clip.compound.clips.map((child) => mapClipAssets(child, map)) } : undefined,
    transition: clip.transition?.matteAsset
      ? { ...clip.transition, matteAsset: map(clip.transition.matteAsset) } : clip.transition,
    motions: clip.motions?.map((motion) => motion.asset ? { ...motion, asset: map(motion.asset) } : motion),
    frameInputs: clip.frameInputs && Object.fromEntries(Object.entries(clip.frameInputs).map(([key, input]) =>
      [key, input.asset ? { ...input, asset: map(input.asset) } : input])),
  };
}

export function clipboardMedia(clips: Clip[], assets: Asset[]) {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const used = new Set<string>();
  function include(id: string): string {
    if (used.has(id)) return id;
    used.add(id);
    const original = byId.get(id)?.originalAssetId;
    if (original) include(original);
    return id;
  }
  for (const clip of clips) mapClipAssets(clip, include);
  return assets.filter((asset) => used.has(asset.id));
}

export function resolveClipboardMedia(project: Project, bundle: ClipBundle, makeId: () => string) {
  const existing = new Map(project.assets.map((asset) => [asset.id, asset]));
  const ids = new Map<string, string>();
  for (const asset of bundle.assets ?? []) {
    const stored = existing.get(asset.id);
    ids.set(asset.id, stored && stored.path !== asset.path ? makeId() : asset.id);
  }
  const resolve = (id: string) => ids.get(id) ?? id;
  const assets = (bundle.assets ?? []).flatMap((asset): Asset[] => {
    const id = resolve(asset.id);
    if (existing.has(id)) return [];
    return [{ ...asset, id, originalAssetId: asset.originalAssetId ? resolve(asset.originalAssetId) : undefined,
      organization: asset.organization && { ...asset.organization, binId: undefined } }];
  });
  const clips = assets.length ? bundle.clips.map((clip) => mapClipAssets(clip, resolve)) : bundle.clips;
  return { clips, assets: assets.length ? [...project.assets, ...assets] : project.assets };
}

export type ClipBundle = { clips: Clip[]; tracks: Track[]; assets?: Asset[] };

export function insertClips(
  project: Project,
  bundle: ClipBundle,
  at: number,
  makeId: () => string,
) {
  const begin = Math.min(...bundle.clips.map((clip) => clip.start));
  const ids = new Map(bundle.clips.map((clip) => [clip.id, makeId()]));
  const links = new Map<string, string>();
  const tracks = [...project.tracks];
  const added: Clip[] = [];
  for (const source of bundle.tracks) {
    const clips = bundle.clips
      .filter((clip) => clip.trackId === source.id)
      .map((clip) => {
        const from = clip.transition && ids.get(clip.transition.from);
        if (clip.linkId && !links.has(clip.linkId)) links.set(clip.linkId, makeId());
        return {
          ...clip,
          id: ids.get(clip.id)!,
          linkId: clip.linkId && links.get(clip.linkId),
          start: at + (clip.start - begin),
          transition: from ? { ...clip.transition!, from } : undefined,
        };
      });
    if (!clips.length) continue;
    const available = (track: Track) =>
      track.kind === source.kind &&
      !track.locked &&
      ![...project.clips, ...added].some(
        (current) =>
          current.trackId === track.id &&
          clips.some(
            (clip) =>
              current.start < endOf(clip) - 0.001 &&
              clip.start < endOf(current) - 0.001,
          ),
      );
    let lane =
      tracks.find((track) => track.id === source.id && available(track)) ??
      tracks.find(available);
    if (!lane) {
      lane = createTrack(
        source.kind,
        tracks.filter((track) => track.kind === source.kind).length + 1,
      );
      tracks.push(lane);
    }
    added.push(...clips.map((clip) => ({ ...clip, trackId: lane.id })));
  }
  return { tracks, added };
}
