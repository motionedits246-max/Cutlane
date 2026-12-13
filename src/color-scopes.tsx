import { Film, FolderOpen, Layers } from "lucide-react";
import { useState, type ReactNode } from "react";
import { mediaUrl } from "./desktop";
import { filmLookEffects } from "./grade";
import { looks, type Asset, type Clip, type Project } from "./model";
import { listCompounds, type TimelineAddress } from "./sequences";

type ColorBrowserFilter = "clips" | "compound" | "media";

/** Left-hand Color Grading selector for timeline clips, compound clips, and imported media assets. */
export function ColorClipsPanel({
  project,
  selectedClip,
  selectClip,
  openCompound,
  addMediaToGrade,
  canMakeCompound,
  onMakeCompound,
  switchToEdit,
}: {
  project: Project;
  selectedClip?: Clip;
  selectClip: (clip: Clip) => void;
  openCompound?: (address: TimelineAddress) => void;
  addMediaToGrade?: (asset: Asset) => void;
  canMakeCompound?: boolean;
  onMakeCompound?: () => void;
  switchToEdit: () => void;
}) {
  const [filter, setFilter] = useState<ColorBrowserFilter>("clips");
  const assetsById = new Map(project.assets.map((a) => [a.id, a]));
  const visualClips = project.clips.filter((item) =>
    project.tracks.some((track) => track.id === item.trackId && (track.kind === "video" || (track.kind === "effect" && !!item.grades))),
  );
  const compoundTimelineClips = visualClips.filter((item) => Boolean(item.compound));
  const nestedCompounds = listCompounds(project);
  const visualMedia = project.assets.filter((asset) => asset.kind === "video" || asset.kind === "image");

  return (
    <div className="color-sidebar">
      <div className="color-sidebar-head">
        <span className="section-label"><Film size={13} /> Color Targets</span>
        {onMakeCompound && (
          <button
            type="button"
            className="color-mini-action"
            disabled={!canMakeCompound}
            onClick={onMakeCompound}
            title="Create compound clip from timeline selection"
          >
            <Layers size={12} /> Compound
          </button>
        )}
      </div>
      <div className="color-target-tabs" role="tablist" aria-label="Color target source">
        <button type="button" role="tab" aria-selected={filter === "clips"} className={filter === "clips" ? "is-active" : ""} onClick={() => setFilter("clips")}>
          Clips ({visualClips.length})
        </button>
        <button type="button" role="tab" aria-selected={filter === "compound"} className={filter === "compound" ? "is-active" : ""} onClick={() => setFilter("compound")}>
          Compound ({compoundTimelineClips.length})
        </button>
        <button type="button" role="tab" aria-selected={filter === "media"} className={filter === "media" ? "is-active" : ""} onClick={() => setFilter("media")}>
          Media ({visualMedia.length})
        </button>
      </div>

      {filter === "clips" && (
        !visualClips.length ? (
          <div className="color-sidebar-empty">
            <p className="minor-copy">No timeline video clips yet.</p>
            <button type="button" className="subtle wide" onClick={switchToEdit}>
              <Film size={14} /> Add footage in Edit
            </button>
          </div>
        ) : (
          <div className="color-clip-list" aria-label="Color targets">
            {visualClips.map((item) => {
              const asset: Asset | undefined = item.assetId ? assetsById.get(item.assetId) : undefined;
              const poster = asset?.poster ? mediaUrl(asset.poster) : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === selectedClip?.id}
                  onClick={() => selectClip(item)}
                >
                  {item.compound ? <Layers size={14} /> : poster ? <img src={poster} alt="" /> : <Film size={14} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )
      )}

      {filter === "compound" && (
        !compoundTimelineClips.length && !nestedCompounds.length ? (
          <div className="color-sidebar-empty">
            <p className="minor-copy">No compound clips yet. Select clip(s) on the timeline and create a compound clip.</p>
          </div>
        ) : (
          <div className="color-clip-list" aria-label="Compound clips for color grading">
            {compoundTimelineClips.map((item) => (
              <div key={item.id} className="color-compound-row">
                <button
                  type="button"
                  aria-pressed={item.id === selectedClip?.id}
                  onClick={() => selectClip(item)}
                >
                  <Layers size={14} />
                  <span>{item.label}</span>
                </button>
                {openCompound && (
                  <button
                    type="button"
                    className="color-mini-action"
                    onClick={() => openCompound({ path: [item.id] })}
                    title="Open inside compound clip"
                  >
                    Open
                  </button>
                )}
              </div>
            ))}
            {nestedCompounds.filter(({ address }) => address.path.length > 1).map(({ clip, address, crumbs }) => (
              <button
                key={address.path.join("/")}
                type="button"
                title={crumbs.join(" / ")}
                onClick={() => openCompound?.(address)}
              >
                <FolderOpen size={14} />
                <span>{clip.label}</span>
              </button>
            ))}
          </div>
        )
      )}

      {filter === "media" && (
        !visualMedia.length ? (
          <div className="color-sidebar-empty">
            <p className="minor-copy">Import video or images in Edit first.</p>
            <button type="button" className="subtle wide" onClick={switchToEdit}>
              <Film size={14} /> Import media
            </button>
          </div>
        ) : (
          <div className="color-clip-list" aria-label="Project media assets">
            {visualMedia.map((asset) => {
              const existingClip = visualClips.find((item) => item.assetId === asset.id);
              const poster = asset.poster ? mediaUrl(asset.poster) : undefined;
              return (
                <button
                  key={asset.id}
                  type="button"
                  aria-pressed={existingClip ? existingClip.id === selectedClip?.id : false}
                  onClick={() => {
                    if (existingClip) selectClip(existingClip);
                    else addMediaToGrade?.(asset);
                  }}
                  title={existingClip ? "Select timeline clip for grading" : "Place media on timeline to grade"}
                >
                  {poster ? <img src={poster} alt="" /> : <Film size={14} />}
                  <span>{asset.name}</span>
                  {!existingClip && <small className="color-add-tag">+ Add</small>}
                </button>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}

export function ColorLooksPanel({ clip, locked, applyLook, toggleFilmEffect, luts }: {
  clip?: Clip;
  locked: boolean;
  applyLook: (id: string) => void;
  toggleFilmEffect?: (id: keyof typeof filmLookEffects) => void;
  luts?: ReactNode;
}) {
  if (!clip) return <p className="color-empty">Select a visual clip to apply a look.</p>;
  const active = clip.basicLook ?? clip.look;
  return (
    <div className="color-looks">
      <section aria-label="Quick looks">
        <div className="color-section-heading"><h3>Quick looks</h3></div>
        <div className="color-quick-looks">
          {looks.map(({ id, name }) => (
            <button key={id} type="button" disabled={locked} aria-pressed={active === id} onClick={() => applyLook(id)}>
              {name}
            </button>
          ))}
        </div>
      </section>
      {toggleFilmEffect && (
        <section aria-label="Film effects">
          <div className="color-section-heading"><h3>Film effects</h3></div>
          <div className="color-quick-looks">
            {Object.entries(filmLookEffects).map(([id, label]) => (
              <button key={id} type="button" disabled={locked} aria-pressed={clip.effects.includes(id)}
                onClick={() => toggleFilmEffect(id as keyof typeof filmLookEffects)}>{label}</button>
            ))}
          </div>
        </section>
      )}
      {luts}
    </div>
  );
}
