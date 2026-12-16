import {
  ArrowRight,
  Check,
  Clapperboard,
  ScanLine,
  Film,
  FolderOpen,
  GraduationCap,
  History,
  House,
  Image as ImageIcon,
  Keyboard,
  LayoutGrid,
  Layers3,
  List,
  Plus,
  Pencil,
  Pin,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { desktop } from "./desktop";
import { formatRelativeTime } from "./drafts";
import { deletePhotoDraft, listPhotoDrafts, type PhotoDraftRecord } from "./photo-drafts";
import { WindowTitlebar } from "./window-chrome";
import { AnimatedToolCover, type CoverKind } from "./animated-covers";
import { SystemMonitorPill, type SystemMonitorMode } from "./system-monitor";

export type Recent = {
  name: string;
  path: string;
  at: number;
  cover?: string;
  pinned?: boolean;
};
export type HomeTool = "Photo" | "Cutout" | "Motion" | "Color" | "Presets";
type Destination = "home" | "tools" | "projects";

const homeTools = [
  { id: "Presets", label: "Preset Studio", detail: "Create reusable effects from two images", icon: Layers3, art: "motion" },
  { id: "Photo", label: "Photo editor", detail: "Crop and refine still images", icon: ImageIcon, art: "photo" },
  { id: "Motion", label: "Motion graphics", detail: "Animate titles and clips", icon: Sparkles, art: "motion" },
  { id: "Color", label: "Color grading", detail: "Shape the look of your footage", icon: SlidersHorizontal, art: "color" },
  { id: "Cutout", label: "Background removal", detail: "Isolate a subject or key out a color", icon: ScanLine, art: "cutout" },
] as const;

export function orderedRecent(items: Recent[]) {
  const pinned = items.filter((item) => item.pinned).sort((a, b) => b.at - a.at);
  const other = items.filter((item) => !item.pinned).sort((a, b) => b.at - a.at).slice(0, 12);
  return [...pinned, ...other];
}

export function storeRecent(items: Recent[]) {
  const result = orderedRecent(items);
  try { localStorage.setItem("cutlane.recent", JSON.stringify(result)); } catch { /* Keep the in-memory list. */ }
  return result;
}

export function recentProjects(): Recent[] {
  try {
    const items: unknown = JSON.parse(
      localStorage.getItem("cutlane.recent") ?? "[]",
    );
    return Array.isArray(items)
      ? orderedRecent(items
          .filter(
            (item) =>
              typeof item?.path === "string" &&
              typeof item?.name === "string" &&
              typeof item?.at === "number" &&
              Number.isFinite(item.at),
          ))
      : [];
  } catch {
    return [];
  }
}

export async function projectCover(
  source: string,
): Promise<string | undefined> {
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = source;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 150;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale = Math.max(
      canvas.width / image.naturalWidth,
      canvas.height / image.naturalHeight,
    );
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(
      image,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height,
    );
    return canvas.toDataURL("image/webp", 0.78);
  } catch {
    return undefined;
  }
}

export type DashboardDraft = {
  id: string;
  name: string;
  updatedAt: number;
  clipCount: number;
  assetCount: number;
  duration: number;
  cover?: string;
};

function ProjectTile({
  name,
  detail,
  cover,
  draft,
  kind = "video",
  open,
  title,
  disabled,
  pinned,
  pin,
  rename,
  remove,
}: {
  name: string;
  detail: string;
  cover?: string;
  draft?: boolean;
  kind?: "video" | "image";
  open: () => void;
  title?: string;
  disabled: boolean;
  pinned?: boolean;
  pin?: () => void;
  rename?: (nextName: string) => void | Promise<void>;
  remove?: () => void | Promise<void>;
}) {
  const [failedCover, setFailedCover] = useState<string>();
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <div className="home-project-tile">
    <button
      type="button"
      className={`home-project ${draft ? "home-project-draft" : ""}`}
      aria-label={draft ? `Edit draft ${name}` : `Edit project ${name}`}
      onClick={open}
      disabled={disabled}
      title={title ?? name}
    >
      <span className="home-project-cover" aria-hidden="true">
        {kind === "image" ? <ImageIcon size={26} /> : draft ? <History size={26} /> : <Film size={26} />}
        {cover && failedCover !== cover && (
          <img
            src={cover}
            loading="lazy"
            alt=""
            onError={() => setFailedCover(cover)}
          />
        )}
        <span className="home-draft-badge" style={{ left: 8, right: "auto" }}>
          {kind === "image" ? <><ImageIcon size={11} /> Image</> : <><Film size={11} /> Video</>}
        </span>
        {draft && (
          <span className="home-draft-badge">
            <History size={12} /> Draft
          </span>
        )}
      </span>
      <span className="home-project-info">
        <strong>{name}</strong>
        <small>{detail}</small>
      </span>
    </button>
    {pin && <button type="button" className="home-project-pin" title={pinned ? "Unpin project" : "Pin project"}
      aria-label={`${pinned ? "Unpin" : "Pin"} ${name}`} aria-pressed={!!pinned} disabled={disabled} onClick={pin}><Pin size={14} /></button>}
    <div className="home-tile-footer">
      {renaming && rename ? (
        <form
          className="home-tile-rename"
          onSubmit={(event) => {
            event.preventDefault();
            const clean = draftName.trim();
            if (!clean) return;
            setRenaming(false);
            void rename(clean);
          }}
        >
          <input
            autoFocus
            value={draftName}
            maxLength={80}
            aria-label={`Rename ${name}`}
            onChange={(event) => setDraftName(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setRenaming(false);
                setDraftName(name);
              }
            }}
          />
          <button type="submit" aria-label="Save name" title="Save name" disabled={!draftName.trim() || disabled}>
            <Check size={12} />
          </button>
          <button
            type="button"
            aria-label="Cancel rename"
            title="Cancel"
            onClick={() => {
              setRenaming(false);
              setDraftName(name);
            }}
          >
            <X size={12} />
          </button>
        </form>
      ) : confirmRemove && remove ? (
        <div className="home-tile-confirm">
          <span>Delete {draft ? "draft" : "project"}?</span>
          <button
            type="button"
            className="danger"
            disabled={disabled}
            onClick={() => {
              setConfirmRemove(false);
              void remove();
            }}
          >
            Delete
          </button>
          <button type="button" onClick={() => setConfirmRemove(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="home-tile-actions">
          <button type="button" disabled={disabled} onClick={open} title={`Open ${name} in editor`}>
            Edit
          </button>
          {rename && (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Rename ${name}`}
              title="Rename"
              onClick={() => {
                setDraftName(name);
                setConfirmRemove(false);
                setRenaming(true);
              }}
            >
              <Pencil size={12} /> Rename
            </button>
          )}
          {remove && (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Delete ${name}`}
              title="Delete"
              onClick={() => {
                setRenaming(false);
                setConfirmRemove(true);
              }}
            >
              <Trash2 size={12} /> Delete
            </button>
          )}
        </div>
      )}
    </div>
    </div>
  );
}

export function Dashboard({
  recent,
  drafts = [],
  recover,
  resume,
  notice,
  busy,
  create,
  tutorial,
  open,
  openRecent,
  pinRecent,
  renameRecent,
  deleteRecent,
  openDraft,
  openPhotoDraft,
  renameDraft,
  deleteDraft,
  restore,
  continueEdit,
  settings,
  shortcuts,
  tool,
  systemMonitorMode = "dot",
}: {
  recent: Recent[];
  drafts?: DashboardDraft[];
  recover?: { name: string; cover?: string };
  resume?: string;
  notice?: string;
  busy?: string;
  create: () => void;
  tutorial: () => void;
  open: () => void;
  openRecent: (path: string) => void;
  pinRecent: (path: string) => void;
  renameRecent?: (path: string, name: string) => void | Promise<void>;
  deleteRecent?: (path: string) => void | Promise<void>;
  openDraft?: (id: string) => void;
  openPhotoDraft?: (id: string) => void;
  renameDraft?: (id: string, name: string) => void | Promise<void>;
  deleteDraft?: (id: string) => void | Promise<void>;
  restore: () => void;
  continueEdit: () => void;
  settings: () => void;
  shortcuts: () => void;
  tool: (name: HomeTool) => void;
  systemMonitorMode?: SystemMonitorMode;
}) {
  const [section, setSection] = useState<Destination>("home");
  const [query, setQuery] = useState("");
  const [newProjectPickerOpen, setNewProjectPickerOpen] = useState(false);
  const [photoDrafts, setPhotoDrafts] = useState<PhotoDraftRecord[]>([]);
  useEffect(() => {
    const refresh = () => { void listPhotoDrafts().then(setPhotoDrafts); };
    refresh();
    window.addEventListener("cutlane-photo-drafts-changed", refresh);
    return () => window.removeEventListener("cutlane-photo-drafts-changed", refresh);
  }, []);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const scroll = useRef<HTMLDivElement>(null);
  const destination = useRef<HTMLElement>(null);
  const navigationUsed = useRef(false);
  const filter = query.trim().toLocaleLowerCase();
  const matches = (name: string) => name.toLocaleLowerCase().includes(filter);
  const visibleDrafts = drafts.filter((item) => matches(item.name));
  const visiblePhotoDrafts = photoDrafts.filter((item) => matches(item.name));
  const draft = !visibleDrafts.length && recover && matches(recover.name) ? recover : undefined;
  const filtered = recent.filter((item) => matches(item.name));

  useLayoutEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    if (navigationUsed.current) destination.current?.focus({ preventScroll: true });
  }, [section]);

  function navigate(next: Destination) {
    navigationUsed.current = true;
    setSection(next);
  }

  const links: { id: Destination; label: string; icon: ReactNode }[] = [
    { id: "home", label: "Home", icon: <House size={17} /> },
    { id: "projects", label: "Projects", icon: <FolderOpen size={17} /> },
    { id: "tools", label: "Tools", icon: <LayoutGrid size={17} /> },
  ];

  return (
    <div className={`home-window-backdrop${desktop ? " is-desktop" : ""}`}>
    <div className="home-window-shell">
      <WindowTitlebar
        title="Cutlane"
        subtitle="Home"
        right={(
          <>
            {resume && (
              <button
                type="button"
                className="subtle window-action-pill"
                onClick={continueEdit}
                title={resume}
              >
                Return to editor <ArrowRight size={13} />
              </button>
            )}
            <button
              type="button"
              className="window-caption-btn"
              title="Settings"
              aria-label="Settings"
              onClick={settings}
            >
              <Settings2 size={13} />
            </button>
            <button
              type="button"
              className="window-caption-btn"
              title="Keyboard shortcuts"
              aria-label="Keyboard shortcuts"
              onClick={shortcuts}
            >
              <Keyboard size={13} />
            </button>
          </>
        )}
      />
      <div className="home-screen">
      <aside className="home-rail" aria-label="Cutlane workspace">
        <button
          type="button"
          className="home-logo"
          onClick={() => navigate("home")}
          aria-label="Cutlane Home"
        >
          <span>
            <Clapperboard size={18} />
          </span>{" "}
          <strong>Cutlane</strong>
        </button>
        <nav aria-label="Workspace navigation">
          {links.map(({ id, label, icon }) => (
            <button
              type="button"
              key={id}
              className="home-nav-link"
              aria-current={id === section ? "location" : undefined}
              onClick={() => navigate(id)}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="home-nav-link home-settings-link"
          onClick={settings}
        >
          <Settings2 size={17} />
          <span>Settings</span>
        </button>
      </aside>
      <div className="home-pane">
        <header className="home-topbar">
          <div className="home-location">
            {links.find(({ id }) => id === section)?.label}
          </div>
          <SystemMonitorPill mode={systemMonitorMode} />
        </header>
        <div className="home-scroll" ref={scroll}>
          <div className="home-content">
            {section === "home" && <section className="home-launch" aria-label="Project actions"
              ref={destination} tabIndex={-1}>
              <button
                type="button" className="home-create" onClick={() => setNewProjectPickerOpen(true)} disabled={!!busy}
              >
                <span className="home-create-label"><Plus size={21} /> Create project</span>
                <span className="home-create-art" aria-hidden="true">
                  <i /><i /><i />
                </span>
              </button>
              <div className="home-quick">
                <button type="button" className="home-quick-card home-quick-practice" onClick={tutorial} disabled={!!busy}>
                  <GraduationCap size={19} />
                  <span><strong>Practice editing</strong><small>Open a guided sample project</small></span>
                  <ArrowRight size={15} className="home-open-arrow" />
                </button>
                <button
                  type="button" className="home-quick-card home-quick-open"
                  onClick={open} disabled={!!busy}
                >
                  <FolderOpen size={19} />
                  <span><strong>Open project</strong><small>Continue a project from disk</small></span>
                  <ArrowRight size={15} className="home-open-arrow" />
                </button>
                {homeTools.map(({ id, label, icon: Icon }) => (
                  <button
                    type="button" className="home-quick-card" key={id}
                    onClick={() => tool(id)} disabled={!!busy}
                  >
                    <Icon size={17} /><span>{label}</span>
                  </button>
                ))}
              </div>
            </section>}
            {(busy || notice) && (
              <p className="home-notice" role="status">
                {busy || notice}
              </p>
            )}
            {section !== "projects" && <section
              className="home-tools"
              tabIndex={-1}
              ref={section === "tools" ? destination : undefined}
              aria-labelledby="home-tools-title"
            >
              <h2 id="home-tools-title">{section === "tools" ? "Tools" : "Creative tools"}</h2>
              <div className="home-tool-gallery">
                {homeTools.map(({ id, label, detail, icon: Icon, art }) => (
                  <button type="button" className={`home-work-card home-work-${art}`}
                    key={id} onClick={() => tool(id)} disabled={!!busy}>
                    <span className="home-work-art" aria-hidden="true">
                      <AnimatedToolCover kind={art as CoverKind} />
                      {id === "Color" && <span className="home-grade-swatches"><i /><i /><i /><i /><i /></span>}
                    </span>
                    <span className="home-work-info">
                      <Icon size={16} />
                      <span><strong>{label}</strong><small>{detail}</small></span>
                      <ArrowRight size={15} className="home-work-arrow" />
                    </span>
                  </button>
                ))}
              </div>
            </section>}
            {section !== "tools" && <section
              className="home-recent"
              ref={section === "projects" ? destination : undefined}
              tabIndex={-1}
              aria-labelledby="home-projects-title"
            >
              <div className="home-recent-heading">
                <h2 id="home-projects-title">{section === "projects" ? "Projects" : "Recent projects"}</h2>
                {section === "projects" && (
                  <div className="home-project-actions">
                    <button className="subtle" onClick={open} disabled={!!busy}><FolderOpen size={16} /> Open project</button>
                    <button className="primary" onClick={() => setNewProjectPickerOpen(true)} disabled={!!busy}><Plus size={16} /> New project</button>
                  </div>
                )}
                {(recover || drafts.length > 0 || photoDrafts.length > 0 || recent.length > 0) && (
                  <div className="home-project-controls">
                    <label className="home-project-search">
                      <Search size={15} />
                      <input
                        type="search"
                        aria-label="Search recent projects"
                        placeholder="Search projects"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                      />
                    </label>
                    <div
                      className="home-layout-choice"
                      aria-label="Project view"
                      role="group"
                    >
                      <button
                        type="button"
                        aria-label="Grid view"
                        title="Grid view"
                        aria-pressed={layout === "grid"}
                        onClick={() => setLayout("grid")}
                      >
                        <LayoutGrid size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label="List view"
                        title="List view"
                        aria-pressed={layout === "list"}
                        onClick={() => setLayout("list")}
                      >
                        <List size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {draft || visibleDrafts.length || visiblePhotoDrafts.length || filtered.length ? (
                <div className={`home-projects home-projects-${layout}`}>
                  {visibleDrafts.map((item) => (
                    <ProjectTile
                      key={`draft-${item.id}`}
                      name={item.name}
                      detail={`Draft · ${formatRelativeTime(item.updatedAt)} · ${item.assetCount} media`}
                      cover={item.cover}
                      draft
                      open={() => (openDraft ? openDraft(item.id) : restore())}
                      rename={renameDraft ? (nextName) => renameDraft(item.id, nextName) : undefined}
                      remove={deleteDraft ? () => deleteDraft(item.id) : undefined}
                      disabled={!!busy}
                    />
                  ))}
                  {visiblePhotoDrafts.map((item) => (
                    <ProjectTile
                      key={`photo-draft-${item.id}`}
                      name={item.name}
                      detail={`Image draft · ${formatRelativeTime(item.updatedAt)} · ${item.width}×${item.height}`}
                      cover={item.cover}
                      draft
                      kind="image"
                      open={() => (openPhotoDraft ? openPhotoDraft(item.id) : tool("Photo"))}
                      remove={() => {
                        void deletePhotoDraft(item.id).then(() =>
                          setPhotoDrafts((prev) => prev.filter((x) => x.id !== item.id)),
                        );
                      }}
                      disabled={!!busy}
                    />
                  ))}
                  {draft && (
                    <ProjectTile
                      name={draft.name}
                      detail="Recovery draft"
                      cover={draft.cover}
                      draft
                      open={restore}
                      disabled={!!busy}
                    />
                  )}
                  {filtered.map((item) => (
                    <ProjectTile
                      key={item.path}
                      name={item.name}
                      detail={new Date(item.at).toLocaleString()}
                      title={item.path}
                      cover={item.cover}
                      open={() => openRecent(item.path)}
                      pinned={item.pinned}
                      pin={() => pinRecent(item.path)}
                      rename={renameRecent ? (nextName) => renameRecent(item.path, nextName) : undefined}
                      remove={deleteRecent ? () => deleteRecent(item.path) : undefined}
                      disabled={!!busy}
                    />
                  ))}
                </div>
              ) : (
                <p className="home-project-empty">
                  {filter
                    ? "No matching projects."
                    : "Projects you open or save appear here."}
                </p>
              )}
            </section>}
          </div>
        </div>
      </div>
    </div>
    </div>
    {newProjectPickerOpen && (
      <div
        className="cutlane-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Choose project type"
        onClick={() => setNewProjectPickerOpen(false)}
      >
        <div className="cutlane-modal-card" onClick={(e) => e.stopPropagation()}>
          <div className="cutlane-modal-head">
            <h3>Create new project</h3>
            <button type="button" className="icon-button" aria-label="Close" onClick={() => setNewProjectPickerOpen(false)}>
              <X size={15} />
            </button>
          </div>
          <p className="cutlane-modal-body">Choose whether to start a Video Editor project or a Photo Studio image project.</p>
          <div className="cutlane-modal-actions" style={{ justifyContent: "stretch" }}>
            <button
              type="button"
              className="primary"
              style={{ flex: 1 }}
              onClick={() => {
                setNewProjectPickerOpen(false);
                create();
              }}
            >
              <Film size={15} /> Video project
            </button>
            <button
              type="button"
              className="subtle"
              style={{ flex: 1 }}
              onClick={() => {
                setNewProjectPickerOpen(false);
                tool("Photo");
              }}
            >
              <ImageIcon size={15} /> Image project
            </button>
          </div>
        </div>
      </div>
    )}
    </div>
  );
}
