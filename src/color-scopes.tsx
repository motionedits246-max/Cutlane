import { Film, FolderOpen, Layers, Palette, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "./desktop";
import { looks, type Asset, type Clip, type Project } from "./model";
import { listCompounds, type TimelineAddress } from "./sequences";

type ScopeView = "waveform" | "parade" | "vectorscope";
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

/** Right-hand Color Grading sidebar with live RGB waveform/parade/vectorscope and quick looks. */
export function ColorScopesPanel({
  project,
  selectedClip,
  selectClip,
  applyLook,
  switchToEdit,
  showClipList = true,
}: {
  project: Project;
  selectedClip?: Clip;
  selectClip: (clip: Clip) => void;
  applyLook: (lookId: string) => void;
  switchToEdit: () => void;
  showClipList?: boolean;
}) {
  const [scope, setScope] = useState<ScopeView>("parade");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetsById = new Map(project.assets.map((a) => [a.id, a]));
  const visualClips = project.clips.filter((item) =>
    project.tracks.some((track) => track.id === item.trackId && (track.kind === "video" || track.kind === "effect" && !!item.grades)),
  );

  const exposure = selectedClip?.exposure ?? 0;
  const contrast = selectedClip?.contrast ?? 0;
  const saturation = selectedClip?.saturation ?? 0;
  const temperature = selectedClip?.temperature ?? 0;
  const tint = selectedClip?.tint ?? 0;
  const activeLook = selectedClip?.basicLook ?? selectedClip?.look ?? "none";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0b0d11";
    ctx.fillRect(0, 0, w, h);

    // Subtle graticule lines
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h * i) / 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const rBias = 1 + temperature / 180 + tint / 320;
    const gBias = 1 - tint / 200;
    const bBias = 1 - temperature / 180 + tint / 320;
    const cScale = 1 + contrast / 140;
    const expShift = exposure / 140;
    const satScale = 1 + saturation / 140;

    if (scope === "vectorscope") {
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.4;
      ctx.strokeStyle = "rgba(0, 210, 211, 0.22)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
      ctx.stroke();

      const samples = 420;
      for (let i = 0; i < samples; i++) {
        const ang = (i / samples) * Math.PI * 2;
        const mag = radius * (0.28 + 0.25 * Math.sin(i * 0.7)) * Math.max(0.15, satScale);
        const px = cx + Math.cos(ang) * mag + (temperature / 100) * 24;
        const py = cy + Math.sin(ang) * mag - (tint / 100) * 24;
        ctx.fillStyle = `hsla(${(i * 360) / samples}, 80%, 62%, 0.42)`;
        ctx.fillRect(px, py, 2, 2);
      }
      return;
    }

    const bands = scope === "parade"
      ? [
          { color: "rgba(255, 92, 92, 0.78)", bias: rBias, offset: 0, width: w / 3 },
          { color: "rgba(74, 222, 128, 0.78)", bias: gBias, offset: w / 3, width: w / 3 },
          { color: "rgba(96, 165, 250, 0.82)", bias: bBias, offset: (w * 2) / 3, width: w / 3 },
        ]
      : [{ color: "rgba(0, 210, 211, 0.82)", bias: (rBias + gBias + bBias) / 3, offset: 0, width: w }];

    for (const band of bands) {
      ctx.strokeStyle = band.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const cols = Math.max(24, Math.floor(band.width / 2));
      for (let i = 0; i <= cols; i++) {
        const t = i / cols;
        const raw = 0.5 + 0.26 * Math.sin(t * Math.PI * 3.2) + 0.14 * Math.cos(t * Math.PI * 7.5);
        const shaped = Math.max(0.04, Math.min(0.96, ((raw - 0.5) * cScale + 0.5 + expShift) * band.bias));
        const px = band.offset + t * band.width;
        const py = h - shaped * (h - 12) - 6;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }, [scope, exposure, contrast, saturation, temperature, tint, selectedClip?.id]);

  return (
    <div className="color-sidebar">
      <div className="color-sidebar-head">
        <span className="section-label"><Palette size={13} /> Color Scopes</span>
        <div className="scope-mode-tabs" role="tablist" aria-label="Scope mode">
          {(["parade", "waveform", "vectorscope"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={scope === item}
              className={scope === item ? "is-active" : ""}
              onClick={() => setScope(item)}
            >
              {item === "parade" ? "RGB" : item === "waveform" ? "Luma" : "Vector"}
            </button>
          ))}
        </div>
      </div>

      <div className="color-scope-card">
        <canvas ref={canvasRef} width={280} height={132} className="color-scope-canvas" />
        <div className="color-scope-stats">
          <span>Exp {exposure >= 0 ? `+${exposure}` : exposure}</span>
          <span>Con {contrast >= 0 ? `+${contrast}` : contrast}</span>
          <span>Temp {temperature >= 0 ? `+${temperature}` : temperature}</span>
          <span>Tint {tint >= 0 ? `+${tint}` : tint}</span>
        </div>
      </div>

      <div className="color-sidebar-section">
        <span className="section-label"><Sparkles size={13} /> Quick Looks</span>
        <div className="color-quick-looks">
          {looks.slice(0, 8).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!selectedClip}
              className={activeLook === item.id ? "is-active" : ""}
              aria-pressed={activeLook === item.id}
              onClick={() => applyLook(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {showClipList && (
      <div className="color-sidebar-section">
        <span className="section-label">Timeline clips ({visualClips.length})</span>
        {!visualClips.length ? (
          <button type="button" className="subtle wide" onClick={switchToEdit}>
            <Film size={14} /> Add footage in Edit
          </button>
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
                  {poster ? <img src={poster} alt="" /> : <Film size={14} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
