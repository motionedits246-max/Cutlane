import { useRef, useState, type PointerEvent } from "react";
import { FolderPlus, Grid2X2, List, SlidersHorizontal, Star } from "lucide-react";
import { binOptions, defaultLibraryFilter, mediaLabels, type LibraryFilter } from "./media-library";
import type { Asset, AssetOrganization, MediaBin } from "./model";
import { Select } from "./select";

export function LibraryControls({ filters, setFilters, bins, smartTags, list, setList, manage }: {
  filters: LibraryFilter;
  setFilters: (next: LibraryFilter) => void;
  bins: MediaBin[];
  smartTags: string[];
  list: boolean;
  setList: (list: boolean) => void;
  manage: (id?: string) => void;
}) {
  const [more, setMore] = useState(false);
  const update = (delta: Partial<LibraryFilter>) => setFilters({ ...filters, ...delta });
  return <div className="library-controls">
    <div className="library-bar">
      <Select aria-label="Media bin" value={filters.bin} onChange={(bin) => update({ bin })}
        onOptionContext={(id) => manage(bins.some((bin) => bin.id === id) ? id : undefined)}>
        <option value="">All bins</option>
        <option value="unfiled">Unfiled</option>
        {binOptions(bins).map((bin) => <option key={bin.id} value={bin.id}>{bin.label}</option>)}
      </Select>
      <button title="Manage media bins" aria-label="Manage media bins" onClick={() => manage()}><FolderPlus size={14} /></button>
      <button title="Favorites only" aria-label="Favorites only" aria-pressed={filters.favorites}
        onClick={() => update({ favorites: !filters.favorites })}><Star size={14} /></button>
      <button title={list ? "Show thumbnails" : "Show list"} aria-label={list ? "Show thumbnails" : "Show list"}
        onClick={() => setList(!list)}>{list ? <Grid2X2 size={14} /> : <List size={14} />}</button>
      <button title="More media filters" aria-label="More media filters" aria-expanded={more} onClick={() => setMore(!more)}>
        <SlidersHorizontal size={14} />
      </button>
    </div>
    {more && <div className="library-filters">
      {smartTags.length > 0 && <label>Smart bin <Select aria-label="Smart bin" value={filters.smartTag ?? ""}
        onChange={(smartTag) => update({ smartTag })}>
        <option value="">All media tags</option>
        {smartTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
      </Select></label>}
      <label>Rating <Select aria-label="Minimum rating" value={filters.rating} onChange={(rating) => update({ rating: +rating })}>
        <option value={0}>Any rating</option>
        {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}+ stars</option>)}
      </Select></label>
      <label>Resolution <Select aria-label="Minimum resolution" value={filters.resolution}
        onChange={(resolution) => update({ resolution: +resolution })}>
        <option value={0}>Any size</option>
        <option value={720}>720p+</option>
        <option value={1080}>1080p+</option>
        <option value={2160}>2160p+</option>
      </Select></label>
      <label>Duration <Select aria-label="Media duration" value={filters.duration} onChange={(duration) => update({ duration })}>
        <option value="">Any duration</option>
        <option value="under10">Under 10 sec</option>
        <option value="over60">1 minute+</option>
      </Select></label>
      <label>Added from <input type="date" value={filters.addedAfter} onChange={(event) => update({ addedAfter: event.target.value })} /></label>
      <button className="subtle" onClick={() => setFilters(defaultLibraryFilter)}>Clear filters</button>
    </div>}
  </div>;
}

export function AssetOrganizationControls({ asset, bins, update }: {
  asset: Asset;
  bins: MediaBin[];
  update: (delta: Partial<AssetOrganization>) => void;
}) {
  const info = asset.organization;
  return <div className="asset-organize">
    <Select aria-label="Move media to bin" value={info?.binId ?? ""} onChange={(bin) => update({ binId: bin || undefined })}>
      <option value="">Unfiled</option>
      {binOptions(bins).map((bin) => <option key={bin.id} value={bin.id}>{bin.label}</option>)}
    </Select>
    <Select aria-label="Media rating" value={info?.rating ?? 0} onChange={(rating) => update({ rating: +rating || undefined })}>
      <option value={0}>Unrated</option>
      {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating} {rating === 1 ? "star" : "stars"}</option>)}
    </Select>
    <Select aria-label="Media color label" value={info?.label ?? ""} onChange={(label) => update({ label: label || undefined })}>
      <option value="">No label</option>
      {mediaLabels.map((label) => <option key={label.id} value={label.id}>{label.name}</option>)}
    </Select>
    {!!info?.smartTags?.length && <small className="minor-copy">{info.smartTags.join(" · ")}</small>}
    <button aria-label={info?.favorite ? "Remove favorite" : "Add favorite"} aria-pressed={!!info?.favorite}
      onClick={() => update({ favorite: !info?.favorite || undefined })}><Star size={14} /></button>
  </div>;
}

export function ManageBins({ bins, initial, create, rename, remove }: {
  bins: MediaBin[];
  initial?: string;
  create: (name: string, parent?: string) => boolean;
  rename: (id: string, name: string) => boolean;
  remove: (id: string) => void;
}) {
  const chosen = bins.find(({ id }) => id === initial);
  const [selected, setSelected] = useState(chosen?.id ?? "");
  const [parent, setParent] = useState("");
  const [name, setName] = useState(chosen?.name ?? "");
  const [error, setError] = useState("");
  const options = binOptions(bins);
  return <form className="editor-form" onSubmit={(event) => {
    event.preventDefault();
    const done = selected ? rename(selected, name) : create(name, parent || undefined);
    if (done) { setName(""); setSelected(""); setError(""); }
    else setError("Enter a unique bin name.");
  }}>
    <label className="field">Bin
      <Select aria-label="Edit media bin" value={selected} onChange={(id) => {
        setSelected(id); setName(bins.find((bin) => bin.id === id)?.name ?? ""); setError("");
      }}>
        <option value="">New bin</option>
        {options.map((bin) => <option key={bin.id} value={bin.id}>{bin.label}</option>)}
      </Select>
    </label>
    {!selected && <label className="field">Parent
      <Select aria-label="Parent media bin" value={parent} onChange={setParent}>
        <option value="">Top level</option>
        {options.map((bin) => <option key={bin.id} value={bin.id}>{bin.label}</option>)}
      </Select>
    </label>}
    <label className="field">Name<input placeholder="Bin name" aria-label="Bin name" value={name} maxLength={64}
      onChange={(event) => setName(event.target.value)} /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" type="submit" disabled={!name.trim()}>{selected ? "Rename bin" : "Create bin"}</button>
    {selected && <button type="button" className="subtle" onClick={() => { remove(selected); setName(""); setSelected(""); }}>
      Remove bin and unfile its media
    </button>}
  </form>;
}

export function MediaHoverPreview({ url, duration, children }: {
  url?: string;
  duration: number;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string>();
  const video = useRef<HTMLVideoElement>(null);
  const fraction = useRef(0);
  const currentSeek = useRef(0);

  function seek() {
    const player = video.current;
    if (!player || player.readyState < 1 || player.seeking) return;
    const end = Math.min(duration, Number.isFinite(player.duration) ? player.duration : duration);
    const next = Math.max(0, Math.min(end - 0.04, fraction.current * end));
    if (Math.abs(next - player.currentTime) >= 0.05) player.currentTime = next;
  }

  function move(event: PointerEvent<HTMLSpanElement>) {
    if (!url || url === failedUrl || event.pointerType !== "mouse" || event.buttons !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    fraction.current = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    setActive(true);
    const now = performance.now();
    if (now - currentSeek.current > 70) {
      seek();
      currentSeek.current = now;
    }
  }

  function end() {
    setActive(false);
    setReady(false);
  }

  return <span className="asset-hover-preview" onPointerMove={move} onPointerLeave={end} onPointerDown={end}>
    {children}
    {active && url && <video ref={video} src={url} muted playsInline preload="auto" aria-hidden="true"
      className={ready ? "hover-frame ready" : "hover-frame"}
      onLoadedData={() => { setReady(true); seek(); }}
      onSeeked={seek}
      onError={() => { setFailedUrl(url); end(); }} />}
  </span>;
}
