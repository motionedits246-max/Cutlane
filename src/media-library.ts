import { timecode, uid, type Asset, type MediaBin, type Project } from "./model";

/** Compact thumbnail duration without dropping hours from long media. */
export function mediaDurationBadge(duration: number, fps: number) {
  const [hours, minutes, seconds] = timecode(duration, fps).split(":");
  const short = `${minutes}:${seconds}`;
  return Number(hours) > 0 ? `${Number(hours)}:${short}` : short;
}

export const mediaLabels = [
  { id: "red", name: "Red", color: "#ef7782" },
  { id: "amber", name: "Amber", color: "#e8b26a" },
  { id: "green", name: "Green", color: "#70b896" },
  { id: "blue", name: "Blue", color: "#7b9de0" },
  { id: "violet", name: "Violet", color: "#b691d9" },
];

export type LibraryFilter = {
  bin: string;
  favorites: boolean;
  rating: number;
  resolution: number;
  duration: string;
  addedAfter: string;
  smartTag?: string;
};
export const defaultLibraryFilter: LibraryFilter = { bin: "", favorites: false, rating: 0, resolution: 0, duration: "", addedAfter: "" };

export function binOptions(bins: MediaBin[]) {
  const byId = new Map(bins.map((bin) => [bin.id, bin]));
  function path(bin: MediaBin) {
    const labels = [bin.name];
    const visited = new Set([bin.id]);
    let parent = bin.parentId ? byId.get(bin.parentId) : undefined;
    while (parent && !visited.has(parent.id)) {
      visited.add(parent.id);
      labels.unshift(parent.name);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    return labels.join(" / ");
  }
  return bins.map((bin) => ({ ...bin, label: path(bin) })).sort((a, b) => a.label.localeCompare(b.label));
}

export function addMediaBin(project: Project, name: string, parentId?: string): { project: Project; id?: string } {
  const value = name.trim().slice(0, 64);
  const bins = project.bins ?? [];
  if (!value || bins.some((bin) => (bin.parentId ?? undefined) === parentId && bin.name.toLocaleLowerCase() === value.toLocaleLowerCase()))
    return { project };
  if (parentId && !bins.some((bin) => bin.id === parentId)) return { project };
  const id = uid();
  return { project: { ...project, bins: [...bins, { id, name: value, parentId }] }, id };
}

export function renameMediaBin(project: Project, id: string, name: string): Project {
  const value = name.trim().slice(0, 64);
  const bins = project.bins ?? [];
  const selected = bins.find((bin) => bin.id === id);
  if (!selected || !value || selected.name === value ||
      bins.some((bin) => bin.id !== id && (bin.parentId ?? undefined) === (selected.parentId ?? undefined) &&
        bin.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return project;
  return { ...project, bins: bins.map((bin) => bin === selected ? { ...bin, name: value } : bin) };
}

export function removeMediaBin(project: Project, id: string): Project {
  if (!project.bins?.some((bin) => bin.id === id)) return project;
  const nested = binContents(project.bins, id);
  return {
    ...project,
    bins: project.bins.filter((item) => !nested.has(item.id)),
    assets: project.assets.map((asset) => asset.organization?.binId && nested.has(asset.organization.binId)
      ? { ...asset, organization: { ...asset.organization, binId: undefined } } : asset),
  };
}

function binContents(bins: MediaBin[], id: string) {
  const children = new Map<string, string[]>();
  for (const bin of bins) {
    if (!bin.parentId) continue;
    const group = children.get(bin.parentId) ?? [];
    group.push(bin.id);
    children.set(bin.parentId, group);
  }
  const included = new Set<string>();
  const pending = [id];
  while (pending.length) {
    const next = pending.pop()!;
    if (included.has(next)) continue;
    included.add(next);
    pending.push(...(children.get(next) ?? []));
  }
  return included;
}

export function libraryMatches(assets: Asset[], bins: MediaBin[], filter: LibraryFilter) {
  const inBin = filter.bin && filter.bin !== "unfiled" ? binContents(bins, filter.bin) : undefined;
  const after = filter.addedAfter ? new Date(`${filter.addedAfter}T00:00:00`).getTime() : NaN;
  return assets.filter((asset) => {
    const info = asset.organization;
    if (filter.bin === "unfiled" && info?.binId) return false;
    if (inBin && (!info?.binId || !inBin.has(info.binId))) return false;
    if (filter.favorites && !info?.favorite) return false;
    if (filter.smartTag && !info?.smartTags?.includes(filter.smartTag)) return false;
    if (filter.rating && (info?.rating ?? 0) < filter.rating) return false;
    if (filter.resolution && Math.min(asset.width, asset.height) < filter.resolution) return false;
    if (filter.duration === "under10" && asset.duration >= 10) return false;
    if (filter.duration === "over60" && asset.duration < 60) return false;
    return !Number.isFinite(after) || (info?.addedAt ?? 0) >= after;
  });
}


export function visibleFolders(bins: MediaBin[], currentBinId: string, query: string): MediaBin[] {
  if (currentBinId === "unfiled") return [];
  const needle = query.toLowerCase().trim();
  return bins
    .filter((bin) => (currentBinId ? bin.parentId === currentBinId : !bin.parentId))
    .filter((bin) => !needle || bin.name.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function folderBreadcrumbs(bins: MediaBin[], currentBinId: string): MediaBin[] {
  if (!currentBinId || currentBinId === "unfiled") return [];
  const byId = new Map(bins.map((bin) => [bin.id, bin]));
  const chain: MediaBin[] = [];
  const seen = new Set<string>();
  let cursor = byId.get(currentBinId);
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

export function folderDescendantIds(bins: MediaBin[], folderId: string): Set<string> {
  const ids = new Set<string>([folderId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const bin of bins) {
      if (bin.parentId && ids.has(bin.parentId) && !ids.has(bin.id)) {
        ids.add(bin.id);
        expanded = true;
      }
    }
  }
  return ids;
}

export function countAssetsInFolder(assets: Asset[], bins: MediaBin[], folderId: string): number {
  const scope = folderDescendantIds(bins, folderId);
  return assets.filter((asset) => asset.organization?.binId && scope.has(asset.organization.binId)).length;
}

export function mergeImportedBins(existing: MediaBin[] = [], incoming: MediaBin[] = []): MediaBin[] {
  if (!incoming.length) return existing;
  const byId = new Map(existing.map((bin) => [bin.id, bin]));
  const merged = [...existing];
  for (const bin of incoming) {
    if (!byId.has(bin.id)) {
      byId.set(bin.id, bin);
      merged.push(bin);
    }
  }
  return merged;
}

export function buildBrowserFolderTree(
  files: File[],
  createId: () => string,
  parentBinId?: string,
): { bins: MediaBin[]; binForIndex: (string | undefined)[] } {
  const bins: MediaBin[] = [];
  const binByPath = new Map<string, string>();
  const ensureFolder = (segments: string[]): string | undefined => {
    if (!segments.length) return parentBinId;
    let currentParent = parentBinId;
    let accum = "";
    for (const raw of segments) {
      const name = raw.trim().slice(0, 40);
      if (!name) continue;
      accum = accum ? `${accum}/${name}` : name;
      let binId = binByPath.get(accum);
      if (!binId) {
        binId = createId();
        binByPath.set(accum, binId);
        bins.push({
          id: binId,
          name,
          ...(currentParent ? { parentId: currentParent } : {}),
        });
      }
      currentParent = binId;
    }
    return currentParent;
  };
  const binForIndex = files.map((file) => {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
    const parts = rel.split("/").filter(Boolean);
    if (parts.length <= 1) return parentBinId;
    return ensureFolder(parts.slice(0, -1));
  });
  return { bins, binForIndex };
}
