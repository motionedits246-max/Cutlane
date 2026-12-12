import { loadPresetTags, presetKey, type PresetReference, type PresetUsage } from "./preset-favorites";
import { ChevronDown, ChevronUp, Sparkles, Star, Check, CloudOff, Download, LoaderCircle, Plus, RefreshCw, Tag } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { Preset, PresetKind, PresetLibrary, Recipe } from "./preset-downloads";
import { effects as builtinEffects, looks as builtinLooks } from "./model";
import presetCuts from "./preset-cuts.json";
import presetEffects from "./preset-effects.json";
import { Select } from "./select";

export const transitionNames: Record<string, string> = {
  dissolve: "Cross Dissolve", wipe: "Wipe Right", "wipe-left": "Wipe Left",
  "wipe-down": "Wipe Down", "wipe-up": "Wipe Up", diagonal: "Diagonal Wipe",
  iris: "Iris Open", box: "Box Wipe", barn: "Center Wipe",
  ...Object.fromEntries(Object.entries(presetCuts).map(([id, cut]) => [id, cut.name])),
};

function fallbackFilterCss(entry: Preset, recipe?: Recipe) {
  const op = recipe?.operation ?? entry.id;
  if (entry.kind === "filter") {
    return builtinLooks.find((item) => item.id === op)?.css || "contrast(1.12) saturate(1.18)";
  }
  const spec = (presetEffects as Record<string, { css?: string; overlay?: string; glow?: unknown[]; particles?: unknown }>)[op];
  if (spec?.css) return spec.css;
  const builtin = builtinEffects.find((item) => item.id === op)?.css;
  if (builtin) return builtin;
  if (spec?.glow) return "brightness(1.18) contrast(1.08) saturate(1.22)";
  const name = entry.name.toLowerCase();
  if (name.includes("blur") || name.includes("focus") || name.includes("glow")) return "blur(1.4px) brightness(1.08)";
  if (name.includes("mono") || name.includes("noir") || name.includes("b&w")) return "grayscale(1) contrast(1.22)";
  if (name.includes("warm") || name.includes("gold") || name.includes("amber")) return "sepia(.32) saturate(1.24)";
  if (name.includes("cool") || name.includes("blue") || name.includes("ice")) return "hue-rotate(15deg) saturate(1.2)";
  return "contrast(1.14) saturate(1.22)";
}

function formatCategoryLabel(label: string) {
  return label.replace(/^Library\s*·\s*/i, "");
}

function transitionVariantClass(entry: Preset) {
  const n = entry.name.toLowerCase();
  if (n.includes("left") || n.includes("push") || n.includes("slide")) return "wipe-left";
  if (n.includes("down") || n.includes("up")) return "wipe-down";
  if (n.includes("zoom") || n.includes("punch") || n.includes("scale")) return "zoom-in";
  if (n.includes("wipe") || n.includes("cut")) return "wipe";
  return "dissolve";
}

function animationVariantClass(entry: Preset) {
  const n = entry.name.toLowerCase();
  if (n.includes("fade") || n.includes("out")) return "anim-fade";
  if (n.includes("slide") || n.includes("wipe") || n.includes("swing")) return "anim-slide";
  if (n.includes("spin") || n.includes("rotate")) return "anim-spin";
  return "anim-zoom";
}

export function PresetPreview({ preview, load, entry, recipe }: {
  preview: ReturnType<PresetLibrary["preview"]>;
  load?: PresetLibrary["loadPreview"];
  entry?: Preset;
  recipe?: Recipe;
}) {
  const placeholder = useRef<HTMLSpanElement>(null);
  const { kind, shard, revision } = preview ?? {};
  const file = preview?.atlas.file;
  const loaded = !!preview?.url;
  useEffect(() => {
    const element = placeholder.current;
    if (!element || loaded || !kind || !shard || !file || !load) return;
    const observer = new IntersectionObserver((items) => {
      if (!items.some((item) => item.isIntersecting)) return;
      observer.disconnect();
      void load(kind, shard, file);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [kind, shard, file, loaded, revision, load]);
  if (!preview?.url) {
    if (!entry) return <span className="catalog-preview" ref={placeholder} />;
    if (entry.kind === "text") {
      const sample = (recipe?.sample ?? entry.name).split("\n")[0];
      return (
        <span className="catalog-preview fallback-text-preview" ref={placeholder}>
          <span style={{ color: recipe?.color || "#edf2f7" }}>{sample}</span>
        </span>
      );
    }
    if (entry.kind === "transition") {
      return (
        <span className={`catalog-preview transition-preview ${transitionVariantClass(entry)}`} ref={placeholder}>
          <i /><i />
        </span>
      );
    }
    if (entry.kind === "animation") {
      return (
        <span className={`catalog-preview animation-fallback ${animationVariantClass(entry)}`} ref={placeholder}>
          <span className="animation-fallback-art" style={{ backgroundImage: "url(/art/motion.webp)" }} />
          <Sparkles size={11} className="animation-fallback-badge" aria-hidden="true" />
        </span>
      );
    }
    const filterCss = fallbackFilterCss(entry, recipe);
    const fallbackStyle = { backgroundImage: "url(/art/color.webp)", backgroundSize: "cover", backgroundPosition: "center" } as CSSProperties;
    return (
      <span className="catalog-preview effect-preview" ref={placeholder}>
        <span className="effect-preview-base" style={fallbackStyle} />
        <span className="effect-preview-styled" style={{ ...fallbackStyle, filter: filterCss }} />
        <span className="effect-preview-beam" aria-hidden="true" />
      </span>
    );
  }
  const { atlas, url, tile } = preview;
  const columns = atlas.columns * atlas.frames;
  const percent = (index: number, count: number) => count === 1 ? "0%" : `${index / (count - 1) * 100}%`;
  const from = tile % atlas.columns * atlas.frames;
  const tileStyle = {
    backgroundImage: `url("${url}")`,
    backgroundSize: `${columns * 100}% ${atlas.rows * 100}%`,
    "--atlas-start": percent(from, columns),
    "--atlas-still": percent(from + Math.floor(atlas.frames / 2), columns),
    "--atlas-end": percent(from + atlas.frames - 1, columns),
    "--atlas-row": percent(Math.floor(tile / atlas.columns), atlas.rows),
    "--atlas-steps": Math.max(1, atlas.frames - 1),
  } as CSSProperties;
  if (atlas.frames <= 1) {
    return (
      <span className="catalog-preview effect-preview">
        <span className="effect-preview-base" style={tileStyle} />
        <span className="effect-preview-styled" style={tileStyle} />
        <span className="effect-preview-beam" aria-hidden="true" />
      </span>
    );
  }
  return <span className="catalog-preview motion-preview" style={tileStyle} />;
}

export function Presets({
  kind, query, library, pointer, choose, selected, targeted, resetFilter, sample, favorites, usage, toggleFavorite, sidebarTop,
}: {
  kind: PresetKind;
  query: string;
  library: PresetLibrary;
  pointer: (event: PointerEvent<HTMLButtonElement>, entry: Preset) => void;
  choose: (entry: Preset) => void;
  selected?: string;
  targeted: boolean;
  resetFilter: () => void;
  sample: (entry?: Preset) => void;
  favorites: PresetReference[];
  usage: PresetUsage;
  toggleFavorite: (entry: PresetReference) => void;
  sidebarTop?: ReactNode;
}) {
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("catalog");
  const [groupOpen, setGroupOpen] = useState(true);
  const [tags, setTags] = useState(loadPresetTags);
  const [tagFilter, setTagFilter] = useState("");
  const [tagEdit, setTagEdit] = useState<{ entry: Preset; input: string }>();
  const [tagError, setTagError] = useState("");
  const results = useRef<HTMLDivElement>(null);
  const groupTitle =
    kind === "effect" ? "Video effects"
    : kind === "filter" ? "Filters"
    : kind === "transition" ? "Transitions"
    : kind === "animation" ? "Animations"
    : "Text effects";
  const entries = useMemo(() => library.catalog?.entries.filter((entry) =>
    entry.kind === kind && (!!entry.package || !!library.recipe(kind, entry.id))) ?? [],
    [library.catalog, kind, library]);
  const categories = useMemo(() => [...new Set(entries.map((entry) => entry.category))], [entries]);
  const tagsByEntry = useMemo(() => new Map(entries.map((entry) => [entry.id,
    [...(entry.tags ?? []), ...(tags[presetKey(entry)] ?? [])]])), [entries, tags]);
  const tagOptions = Array.from(new Set([...tagsByEntry.values()].flat())).sort((a, b) => a.localeCompare(b));
  const categoryFilter = categories.includes(category) ? category : "";
  const search = query.trim().toLowerCase();
  const available = useMemo(() => {
    const filtered = entries.filter((entry) =>
    (!categoryFilter || entry.category === categoryFilter) &&
    (!tagFilter || tagsByEntry.get(entry.id)?.includes(tagFilter)) &&
    `${entry.id} ${entry.name} ${entry.category} ${tagsByEntry.get(entry.id)?.join(" ") ?? ""} ${entry.id.startsWith("ta") ? `t${entry.id.slice(2)}` : ""}`.toLowerCase().includes(search),
    );
    if (sort === "catalog") return filtered;
    if (sort === "favorites") return filtered.filter((entry) => favorites.some((item) => presetKey(item) === presetKey(entry)));
    const weight = (entry: Preset) => usage[presetKey(entry)]?.[sort === "recent" ? "usedAt" : "count"] ?? 0;
    return filtered.filter((entry) => weight(entry) > 0).sort((a, b) => weight(b) - weight(a));
  }, [entries, categoryFilter, tagFilter, tagsByEntry, search, sort, favorites, usage]);
  const showOriginal = kind === "filter" && !search && !categoryFilter && !tagFilter && sort === "catalog";

  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [categoryFilter, tagFilter, search]);

  return (
    <div className="catalog-library capcut-split-catalog">
      <aside className="panel-section-nav" aria-label={`${groupTitle} categories`}>
        {sidebarTop && <div className="panel-section-top">{sidebarTop}</div>}
        <button
          type="button"
          className={`panel-nav-pill${sort === "favorites" ? " is-active" : ""}`}
          onClick={() => {
            setSort(sort === "favorites" ? "catalog" : "favorites");
            setCategory("");
            setTagFilter("");
          }}
        >
          Favorites
        </button>
        <button
          type="button"
          className={`panel-nav-pill is-group${groupOpen ? " is-open" : ""}`}
          aria-expanded={groupOpen}
          onClick={() => setGroupOpen((open) => !open)}
        >
          <span>{groupTitle}</span>
          {groupOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        {groupOpen && (
          <div className="panel-nav-list">
            <button
              type="button"
              className={`panel-nav-item${!categoryFilter && sort === "catalog" && !tagFilter ? " is-active" : ""}`}
              onClick={() => { setCategory(""); setSort("catalog"); setTagFilter(""); }}
            >
              All {groupTitle.toLowerCase()}
            </button>
            <button
              type="button"
              className={`panel-nav-item${sort === "frequent" ? " is-active" : ""}`}
              onClick={() => { setSort("frequent"); setCategory(""); }}
            >
              Most used
            </button>
            <button
              type="button"
              className={`panel-nav-item${sort === "recent" ? " is-active" : ""}`}
              onClick={() => { setSort("recent"); setCategory(""); }}
            >
              Recently used
            </button>
            {categories.map((label) => {
              const display = formatCategoryLabel(label);
              return (
              <button
                key={label}
                type="button"
                className={`panel-nav-item${categoryFilter === label && sort === "catalog" ? " is-active" : ""}`}
                onClick={() => { setCategory(label); setSort("catalog"); }}
                title={display}
              >
                {display}
              </button>
              );
            })}
          </div>
        )}
        {!!tagOptions.length && (
          <div className="panel-nav-tags">
            <Select aria-label="Preset tag" value={tagFilter} onChange={setTagFilter}>
              <option value="">All tags</option>
              {tagOptions.map((tag) => <option key={tag}>{tag}</option>)}
            </Select>
          </div>
        )}
      </aside>
      <div className="panel-section-main">
        <div className="catalog-main-head">
          <span className="catalog-active-heading">
            {sort === "favorites" ? "Favorites" : sort === "frequent" ? "Most used" : sort === "recent" ? "Recently used" : categoryFilter ? formatCategoryLabel(categoryFilter) : "All"}
          </span>
          {library.catalog && (
            <span className="catalog-count" role="status">
              {available.length} {available.length === 1 ? "preset" : "presets"}
            </span>
          )}
          <button className="catalog-refresh" title="Refresh library" aria-label="Refresh library"
            disabled={library.status === "loading"} onClick={() => void library.refresh()}>
            <RefreshCw size={13} className={library.status === "loading" ? "spin" : ""} />
          </button>
        </div>
        {tagEdit && <form className="editor-form catalog-tags" onSubmit={(event) => {
          event.preventDefault();
          const values = [...new Set(tagEdit.input.split(",").map((tag) => tag.trim()).filter(Boolean))];
          if (values.length > 12 || values.some((tag) => tag.length > 30)) {
            setTagError("Use up to 12 tags, 30 characters each.");
            return;
          }
          const next = { ...tags, [presetKey(tagEdit.entry)]: values };
          try {
            localStorage.setItem("cutlane.preset-tags", JSON.stringify(next));
            if (!values.includes(tagFilter)) setTagFilter("");
            setTags(next);
            setTagEdit(undefined);
          } catch { setTagError("Could not save preset tags."); }
        }}>
          <label className="field"><span>Tags for {tagEdit.entry.name}</span>
            <input autoFocus value={tagEdit.input} maxLength={370} placeholder="Separate tags with commas"
              onChange={(event) => setTagEdit({ ...tagEdit, input: event.target.value })} />
          </label>
          <div className="job-actions"><button type="submit">Save tags</button><button type="button" onClick={() => setTagEdit(undefined)}>Cancel</button></div>
          {tagError && <p className="error" role="alert">{tagError}</p>}
        </form>}
        <div className="catalog-results" ref={results} role="region" aria-label="Preset results">
          {library.status === "offline" && !library.catalog && (
            <p className="catalog-message"><CloudOff size={14} />
              {library.localOnly ? "Local-only mode · built-in presets ready" : "Offline · using built-in preset library"}
            </p>
          )}
          {!library.catalog && library.status === "loading" && <p className="catalog-message">Loading preset library…</p>}
          {kind === "transition" && available.length > 0 && (
            <p className="preset-hint">{targeted ? "Choose a transition for this cut." : "Drag a transition onto the + at a cut."}</p>
          )}
          {(available.length > 0 || showOriginal) && (
            <div className="catalog-grid">
              {showOriginal && (
                <button className="catalog-card" onClick={resetFilter}><span className="catalog-name">Original</span></button>
              )}
              {available.map((entry) => {
                const status = library.state(kind, entry.id);
                const isSelected = selected === entry.id;
                const label = status === "download" ? `Download ${entry.name}` : entry.name;
                const favorite = favorites.some((item) => presetKey(item) === presetKey(entry));
                const hasCustomTags = (tags[presetKey(entry)] ?? []).length > 0;
                return (
                  <div className={`preset-tile${favorite ? " is-favorited" : ""}${hasCustomTags ? " is-tagged" : ""}`} key={entry.id}>
                  <button type="button" className={`catalog-card${isSelected ? " selected" : ""}`}
                    aria-label={label} aria-pressed={kind === "effect" ? isSelected : undefined}
                    aria-disabled={status === "loading" || status === "unavailable"}
                    title={entry.description ?? label}
                    onPointerDown={(event) => { if (status === "ready") pointer(event, entry); }}
                    onMouseEnter={() => { if (status === "ready") sample(entry); }}
                    onMouseLeave={() => sample()}
                    onFocus={() => { if (status === "ready") sample(entry); }}
                    onBlur={() => sample()}
                    onClick={() => { if (status === "ready" || status === "download") choose(entry); }}>
                    <PresetPreview preview={library.preview(entry)} load={library.loadPreview} entry={entry} recipe={library.recipe(kind, entry.id)} />
                    {isSelected && <span className="catalog-check"><Check size={12} /></span>}
                    <span className="catalog-name">
                      <span>{entry.name}</span>
                      {status === "loading" ? <LoaderCircle className="spin" size={12} /> :
                        status === "download" ? <Download size={12} /> : !isSelected && <Plus size={12} />}
                    </span>
                  </button>
                  <button className="preset-pin" type="button" aria-pressed={favorite}
                    title={favorite ? "Remove from favorites" : "Pin preset"}
                    aria-label={`Favorite ${entry.name}`} onClick={() => toggleFavorite(entry)}><Star size={11} /></button>
                  <button className="preset-pin preset-tag" aria-label={`Edit tags for ${entry.name}`} title="Edit preset tags"
                    type="button" onClick={() => { setTagError(""); setTagEdit({ entry, input: (tags[presetKey(entry)] ?? []).join(", ") }); }}><Tag size={11} /></button>
                  </div>
                );
              })}
            </div>
          )}
          {library.catalog && !available.length && !showOriginal && (
            <p className="catalog-message">No matching presets.</p>
          )}
        </div>
      </div>
    </div>
  );
}
