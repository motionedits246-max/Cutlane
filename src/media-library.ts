import { uid, type Asset, type MediaBin, type Project } from "./model";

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
    if (filter.rating && (info?.rating ?? 0) < filter.rating) return false;
    if (filter.resolution && Math.min(asset.width, asset.height) < filter.resolution) return false;
    if (filter.duration === "under10" && asset.duration >= 10) return false;
    if (filter.duration === "over60" && asset.duration < 60) return false;
    return !Number.isFinite(after) || (info?.addedAt ?? 0) >= after;
  });
}
