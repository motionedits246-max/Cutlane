import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Copy, History, Save } from "lucide-react";
import type { Clip, Project } from "./model";
import type { ProjectDocument } from "./project-history";
import { compoundAt, timelineView, type TimelineAddress } from "./sequences";

export type ProjectVersion = { id: string; label: string; savedAt: number };

function dimensions(project: Project) {
  return `${project.width}×${project.height} · ${project.fps} fps`;
}

function comparable(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (item == null) return undefined;
    if (typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)));
  });
}

function clipSettings({ id, start, source, length, trackId, ...settings }: Clip) {
  return comparable(settings);
}

export function compareProjectVersions(current: Project, previous: Project, address: TimelineAddress) {
  const currentTimeline = timelineView(current, address);
  const previousHasTimeline = (!address.sequence || previous.sequences?.some(({ id }) => id === address.sequence)) &&
    (!address.path.length || compoundAt(previous, address));
  const previousTimeline = previousHasTimeline ? timelineView(previous, address) : { tracks: [], clips: [] };
  const currentAssets = new Map(current.assets.map((asset) => [asset.id, asset.name]));
  const previousAssets = new Map(previous.assets.map((asset) => [asset.id, asset.name]));
  const active = new Map(currentTimeline.clips.map((clip) => [clip.id, clip]));
  const saved = new Map(previousTimeline.clips.map((clip) => [clip.id, clip]));
  const activeTracks = new Map(currentTimeline.tracks.map((track) => [track.id, track.name]));
  const savedTracks = new Map(previousTimeline.tracks.map((track) => [track.id, track.name]));
  const changes: { kind: string; id: string; label: string; detail?: string }[] = [];
  const name = (clip: Clip, assets: ReadonlyMap<string, string>) => clip.label || assets.get(clip.assetId ?? "") || "Clip";

  if (dimensions(current) !== dimensions(previous))
    changes.push({ kind: "Canvas", id: "canvas", label: dimensions(current), detail: `Saved as ${dimensions(previous)}` });
  for (const [id, clip] of saved) {
    if (!active.has(id)) changes.push({ kind: "Removed", id, label: name(clip, previousAssets) });
  }
  for (const [id, clip] of active) {
    const before = saved.get(id);
    const label = name(clip, currentAssets);
    if (!before) { changes.push({ kind: "Added", id, label }); continue; }
    const tolerance = 0.00001;
    const moved = before.trackId !== clip.trackId || Math.abs(before.start - clip.start) > tolerance;
    const trimmed = Math.abs(before.source - clip.source) > tolerance || Math.abs(before.length - clip.length) > tolerance;
    if (moved) changes.push({ kind: "Moved", id, label, detail: before.trackId !== clip.trackId
      ? `${savedTracks.get(before.trackId) ?? "Track"} → ${activeTracks.get(clip.trackId) ?? "Track"}`
      : `${before.start.toFixed(2)} s → ${clip.start.toFixed(2)} s` });
    if (trimmed) changes.push({ kind: "Trimmed", id, label, detail: `${before.length.toFixed(2)} s → ${clip.length.toFixed(2)} s` });
    if (clipSettings(before) !== clipSettings(clip))
      changes.push({ kind: "Edited", id, label });
  }
  if (previousHasTimeline) {
    const comparedTracks = (tracks: Project["tracks"]) => tracks.map((track) => ({ ...track, solo: !!track.solo }));
    if (comparable(comparedTracks(currentTimeline.tracks)) !== comparable(comparedTracks(previousTimeline.tracks)))
      changes.push({ kind: "Tracks", id: "track-layout", label: "Track order or settings changed" });
    if ("markers" in previousTimeline && comparable(currentTimeline.markers ?? []) !== comparable(previousTimeline.markers ?? []))
      changes.push({ kind: "Markers", id: "markers", label: "Timeline markers changed" });
  }
  return changes;
}

export function VersionsPanel({ project, address, path, list, create, read, open, restore }: {
  project: Project;
  address: TimelineAddress;
  path: string;
  list: (path: string) => Promise<ProjectVersion[]>;
  create: (name: string) => Promise<ProjectVersion>;
  read: (path: string, id: string) => Promise<ProjectDocument>;
  open: (document: ProjectDocument) => void;
  restore: (document: ProjectDocument) => void;
}) {
  const [versions, setVersions] = useState<ProjectVersion[]>([]);
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState<{ version: ProjectVersion; document: ProjectDocument }>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const active = useRef(true);
  const changes = useMemo(() => loaded ? compareProjectVersions(project, loaded.document.project, address) : [], [loaded, project, address]);

  useEffect(() => {
    active.current = true;
    let stale = false;
    setBusy(true);
    void list(path).then((items) => { if (!stale) setVersions(items); })
      .catch((error) => { if (!stale) setError(String(error)); })
      .finally(() => { if (!stale) setBusy(false); });
    return () => { stale = true; active.current = false; };
  }, [path, list]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (error) { if (active.current) setError(String(error)); }
    finally { if (active.current) setBusy(false); }
  }

  return <div className="editor-form">
    <form className="project-version-form" onSubmit={(event) => {
      event.preventDefault();
      if (busy) return;
      void run(async () => {
        const version = await create(name);
        if (!active.current) return;
        setName("");
        setVersions((items) => [version, ...items]);
      });
    }}>
      <input aria-label="Version name" placeholder="Version name (optional)" value={name} maxLength={48}
        onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="primary" disabled={busy}><Save size={14} /> Save version</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    {!versions.length && <p className="quiet">{busy ? "Loading versions…" : "No saved versions yet."}</p>}
    {versions.length > 0 && <div className="project-version-list">
      {versions.map((version) => (
        <button key={version.id} disabled={busy} aria-pressed={loaded?.version.id === version.id}
          onClick={() => void run(async () => {
            const document = await read(path, version.id);
            if (active.current) setLoaded({ version, document });
          })}>
          <Clock3 size={14} /> <span>{version.label}</span>
          <small>{new Date(version.savedAt).toLocaleString()}</small>
        </button>
      ))}
    </div>}
    {loaded && <section className="project-version-compare">
      <strong>Changes since {loaded.version.label}</strong>
      {!changes.length && <p className="quiet">The active timeline matches this version for the items checked.</p>}
      {!!changes.length && <ul>{changes.map((change) =>
        <li key={`${change.kind}:${change.id}`}><b>{change.kind}</b> {change.label} {change.detail && <small>{change.detail}</small>}</li>)}
      </ul>}
      <div className="project-version-actions">
        <button onClick={() => open(loaded.document)} disabled={busy}><Copy size={14} /> Open as copy</button>
        <button onClick={() => restore(loaded.document)} className="primary" disabled={busy}><History size={14} /> Restore version</button>
      </div>
    </section>}
  </div>;
}
