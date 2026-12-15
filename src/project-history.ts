import type { Asset, Clip, Marker, Project, Sequence, Track } from "./model";

export type HistoryState = { past: Project[]; current: Project; future: Project[]; undoneGroup?: string };

// Only the exact live snapshots made by this editor session have an owner.
// Loaded/restored projects and ordinary manual edits never inherit one.
const editOwners = new WeakMap<Project, string>();

export function sameProjectEdit(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || !a || typeof b !== "object" || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameProjectEdit(left[key], right[key]));
}

type Snapshot = Omit<Project, "assets" | "clips" | "tracks" | "markers" | "sequences"> & {
  assets: number[];
  clips: number[];
  tracks: number[];
  markers?: number[];
  sequences?: number[];
};

export type SavedHistory = {
  version: 1;
  past: Snapshot[];
  future: Snapshot[];
  assets: Asset[];
  clips: Clip[];
  tracks: Track[];
  markers: Marker[];
  sequences: Sequence[];
};

export type ProjectDocument = { project: Project; history?: SavedHistory | null };

export function recordEdit(history: HistoryState, update: (project: Project) => Project, owner?: string): HistoryState {
  const current = update(history.current);
  if (current === history.current) return history;
  if (owner) editOwners.set(current, owner);
  return { past: [...history.past, history.current], current, future: [] };
}

export function editGroupCount(history: HistoryState, owner: string): number {
  return Number(editOwners.get(history.current) === owner) +
    history.past.reduce((count, project) => count + Number(editOwners.get(project) === owner), 0);
}

function undoGroupBoundary(history: HistoryState, owner: string): number {
  if (editOwners.get(history.current) !== owner) return -1;
  let boundary = history.past.length - 1;
  while (boundary >= 0 && editOwners.get(history.past[boundary]) === owner) boundary--;
  // Never jump over an unrelated edit, even if a later step of this turn is on top.
  if (boundary < 0 || history.past.slice(0, boundary).some((project) => editOwners.get(project) === owner)) return -1;
  return boundary;
}

export function canUndoEditGroup(history: HistoryState, owner: string): boolean {
  return undoGroupBoundary(history, owner) >= 0;
}

export function undoEditGroup(history: HistoryState, owner: string): HistoryState {
  const index = undoGroupBoundary(history, owner);
  if (index < 0) return history;
  return {
    past: history.past.slice(0, index), current: history.past[index],
    future: [...history.past.slice(index + 1), history.current, ...history.future], undoneGroup: owner,
  };
}

export function undoEdit(history: HistoryState): HistoryState {
  const current = history.past.at(-1);
  return current ? { past: history.past.slice(0, -1), current, future: [history.current, ...history.future] } : history;
}

export function redoEdit(history: HistoryState): HistoryState {
  const current = history.future[0];
  return current ? { past: [...history.past, history.current], current, future: history.future.slice(1) } : history;
}

function pool<T extends object>() {
  const items: T[] = [];
  const indexes = new Map<T, number>();
  const lists = new WeakMap<T[], number[]>();
  function encode(values: T[]) {
    const existing = lists.get(values);
    if (existing) return existing;
    const ids = values.map((value) => {
      const index = indexes.get(value);
      if (index !== undefined) return index;
      const next = items.length;
      items.push(value);
      indexes.set(value, next);
      return next;
    });
    lists.set(values, ids);
    return ids;
  }
  return { items, encode };
}

export function saveHistory(state: HistoryState): SavedHistory | undefined {
  if (!state.past.length && !state.future.length) return;
  const assetPool = pool<Asset>();
  const clipPool = pool<Clip>();
  const trackPool = pool<Track>();
  const markerPool = pool<Marker>();
  const sequencePool = pool<Sequence>();
  function snapshot({ assets, clips, tracks, markers, sequences, activity: _activity, ...settings }: Project): Snapshot {
    return { ...settings, assets: assetPool.encode(assets), clips: clipPool.encode(clips), tracks: trackPool.encode(tracks),
      markers: markers && markerPool.encode(markers), sequences: sequences && sequencePool.encode(sequences) };
  }
  return { version: 1, past: state.past.map(snapshot), future: state.future.map(snapshot),
    assets: assetPool.items, clips: clipPool.items, tracks: trackPool.items, markers: markerPool.items, sequences: sequencePool.items };
}

export function restoreHistory(project: Project, data?: SavedHistory | null): HistoryState {
  const empty = { past: [], current: project, future: [] };
  if (!data || data.version !== 1) return empty;

  function unpack<T extends object>(values: T[], indices: number[]) {
    if (!Array.isArray(values) || !Array.isArray(indices)) throw new Error("Invalid history pool.");
    return indices.map((index) => {
      const value = values[index];
      if (!Number.isInteger(index) || !value || typeof value !== "object" || Array.isArray(value))
        throw new Error("Invalid history reference.");
      return value;
    });
  }
  function snapshot({ assets, clips, tracks, markers, sequences, ...settings }: Snapshot): Project {
    if (settings.version !== 1 || typeof settings.name !== "string" ||
        ![settings.width, settings.height, settings.fps].every((value) => Number.isInteger(value) && value > 0))
      throw new Error("Invalid history snapshot.");
    return { ...settings, assets: unpack(data!.assets, assets), clips: unpack(data!.clips, clips),
      tracks: unpack(data!.tracks, tracks), markers: markers && unpack(data!.markers, markers),
      sequences: sequences && unpack(data!.sequences, sequences) };
  }
  try {
    return { past: data.past.map(snapshot), current: project, future: data.future.map(snapshot) };
  } catch {
    return empty;
  }
}
