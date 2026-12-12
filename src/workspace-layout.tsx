import { ArrowLeft, ArrowRight, Eye, EyeOff, Maximize2, Minimize2, MoreHorizontal, PanelBottomClose, PictureInPicture2, RotateCcw, Save, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

export type Panel = "library" | "viewer" | "inspector";
export type ExpandablePanel = Panel | "timeline";
export type WorkspaceMode = "Edit" | "Color" | "Audio";
export type FloatingPanelState = {
  x: number;
  y: number;
  width: number;
  height: number;
  fullscreen?: boolean;
};
export type WorkspaceLayout = {
  order: Panel[];
  sizes: Record<Panel, number>;
  timeline: number;
  hidden?: Panel[];
  maximized?: ExpandablePanel | null;
  sourceSplit?: number;
  timelineCollapsed?: boolean;
  floating?: Partial<Record<ExpandablePanel, FloatingPanelState>>;
};

type SavedLayout = { name: string; layout: WorkspaceLayout };

export const defaultLayout: WorkspaceLayout = {
  order: ["library", "viewer", "inspector"],
  sizes: { library: 32, viewer: 44, inspector: 24 },
  timeline: 35,
  hidden: [],
  maximized: null,
  sourceSplit: 42,
  timelineCollapsed: false,
};

export const defaultModeLayouts: Record<WorkspaceMode, WorkspaceLayout> = {
  Edit: defaultLayout,
  Color: {
    order: ["library", "viewer", "inspector"],
    sizes: { library: 24, viewer: 48, inspector: 28 },
    timeline: 24,
    hidden: [],
    maximized: null,
    sourceSplit: 42,
    timelineCollapsed: true,
  },
  Audio: {
    order: ["library", "viewer", "inspector"],
    sizes: { library: 28, viewer: 40, inspector: 32 },
    timeline: 42,
    hidden: [],
    maximized: null,
    sourceSplit: 42,
    timelineCollapsed: false,
  },
};

export const modePanelTitles: Record<WorkspaceMode, Record<Panel, string>> = {
  Edit: { library: "Media", viewer: "Player", inspector: "Properties" },
  Color: { library: "Clips & Media", viewer: "Color Monitor", inspector: "Scopes & Looks" },
  Audio: { library: "Audio Studio", viewer: "Stereo Monitor", inspector: "Audio Inspector" },
};

export const panelWidths: Record<Panel, number> = {
  library: 150,
  viewer: 190,
  inspector: 150,
};

export const panelTitles: Record<Panel, string> = {
  library: "Media",
  viewer: "Preview",
  inspector: "Properties",
};

export const workspacePresets: { id: string; name: string; layout: WorkspaceLayout }[] = [
  {
    id: "editing",
    name: "Editing (Default)",
    layout: defaultLayout,
  },
  {
    id: "assembly",
    name: "Assembly (Wide Media)",
    layout: { ...defaultLayout, sizes: { library: 46, viewer: 34, inspector: 20 }, timeline: 30 },
  },
  {
    id: "review",
    name: "Preview Focus",
    layout: { ...defaultLayout, sizes: { library: 22, viewer: 58, inspector: 20 }, timeline: 26 },
  },
  {
    id: "properties",
    name: "Properties & Effects",
    layout: { ...defaultLayout, sizes: { library: 24, viewer: 38, inspector: 38 }, timeline: 32 },
  },
  {
    id: "timeline",
    name: "Timeline Focus",
    layout: { ...defaultLayout, sizes: { library: 25, viewer: 50, inspector: 25 }, timeline: 56 },
  },
  {
    id: "premiere-right",
    name: "Preview Left · Properties Right",
    layout: { ...defaultLayout, order: ["viewer", "library", "inspector"], sizes: { viewer: 46, library: 28, inspector: 26 }, timeline: 34 },
  },
];

const currentKey = "cutlane.workspace-layout";
const savedKey = "cutlane.workspace-layouts";
const panels: Panel[] = ["library", "viewer", "inspector"];
const clampNumber = (value: number, minimum: number, maximum: number) =>
  Math.max(minimum, Math.min(maximum, value));

function layoutFrom(value: unknown): WorkspaceLayout {
  const item = value as Partial<WorkspaceLayout> | null;
  const order = Array.isArray(item?.order)
    ? item.order.filter((panel): panel is Panel => panels.includes(panel))
    : [];
  const nextOrder = order.length === 3 && new Set(order).size === 3 ? order : defaultLayout.order;
  const size = (panel: Panel) => {
    const number = Number(item?.sizes?.[panel]);
    return Number.isFinite(number) ? clampNumber(number, 8, 84) : defaultLayout.sizes[panel];
  };
  const timeline = Number(item?.timeline);
  const hidden = Array.isArray(item?.hidden)
    ? Array.from(new Set(item.hidden.filter((panel): panel is Panel => panels.includes(panel)))).slice(0, 2)
    : [];
  const maximized =
    item?.maximized && ([...panels, "timeline"] as ExpandablePanel[]).includes(item.maximized)
      ? item.maximized
      : null;
  const sourceSplit = Number(item?.sourceSplit);
  const allExpandable: ExpandablePanel[] = [...panels, "timeline"];
  const rawFloating = item?.floating;
  const floating: Partial<Record<ExpandablePanel, FloatingPanelState>> = {};
  if (rawFloating && typeof rawFloating === "object") {
    for (const key of allExpandable) {
      const entry = rawFloating[key];
      if (!entry || typeof entry !== "object") continue;
      const w = clampNumber(Number(entry.width) || 520, 280, 1800);
      const h = clampNumber(Number(entry.height) || 380, 200, 1200);
      floating[key] = {
        x: clampNumber(Number(entry.x) || 120, 0, 2400),
        y: clampNumber(Number(entry.y) || 72, 44, 1600),
        width: w,
        height: h,
        fullscreen: Boolean(entry.fullscreen),
      };
    }
  }
  return {
    order: nextOrder,
    sizes: { library: size("library"), viewer: size("viewer"), inspector: size("inspector") },
    timeline: Number.isFinite(timeline) ? clampNumber(timeline, 14, 78) : defaultLayout.timeline,
    hidden,
    maximized,
    sourceSplit: Number.isFinite(sourceSplit) ? clampNumber(sourceSplit, 22, 74) : 42,
    timelineCollapsed: Boolean(item?.timelineCollapsed),
    floating: Object.keys(floating).length ? floating : undefined,
  };
}

export function readWorkspaceLayout(): WorkspaceLayout {
  try {
    return layoutFrom(JSON.parse(localStorage.getItem(currentKey) ?? "null"));
  } catch {
    return defaultLayout;
  }
}

export function persistWorkspaceLayout(layout: WorkspaceLayout) {
  try {
    localStorage.setItem(currentKey, JSON.stringify(layout));
  } catch {
    /* Keep the active session layout. */
  }
}

export function resizeAdjacentPanels(
  layout: WorkspaceLayout,
  left: Panel,
  right: Panel,
  startSizes: Record<Panel, number>,
  deltaPx: number,
  containerPx: number,
): WorkspaceLayout {
  const hidden = new Set(layout.hidden ?? []);
  const visible = layout.order.filter((panel) => !hidden.has(panel));
  if (!visible.includes(left) || !visible.includes(right)) return layout;
  const visibleSum = visible.reduce((sum, panel) => sum + startSizes[panel], 0) || 100;
  const splittersPx = Math.max(0, visible.length - 1) * 6;
  const hiddenPx = hidden.size * 28;
  const availablePx = Math.max(240, containerPx - splittersPx - hiddenPx);
  const deltaFr = (deltaPx / availablePx) * visibleSum;
  const pairSum = startSizes[left] + startSizes[right];
  const minLeft = clampNumber((panelWidths[left] / availablePx) * visibleSum, 8, pairSum * 0.45);
  const minRight = clampNumber((panelWidths[right] / availablePx) * visibleSum, 8, pairSum * 0.45);
  const nextLeft = clampNumber(startSizes[left] + deltaFr, minLeft, pairSum - minRight);
  const nextRight = pairSum - nextLeft;
  return {
    ...layout,
    maximized: null,
    sizes: {
      ...layout.sizes,
      [left]: Number(nextLeft.toFixed(2)),
      [right]: Number(nextRight.toFixed(2)),
    },
  };
}

export function swapWorkspacePanels(layout: WorkspaceLayout, source: Panel, target: Panel): WorkspaceLayout {
  if (source === target) return layout;
  const nextOrder = [...layout.order];
  const a = nextOrder.indexOf(source);
  const b = nextOrder.indexOf(target);
  if (a < 0 || b < 0) return layout;
  [nextOrder[a], nextOrder[b]] = [nextOrder[b], nextOrder[a]];
  return { ...layout, order: nextOrder };
}

export function moveWorkspacePanel(layout: WorkspaceLayout, panel: Panel, direction: -1 | 1): WorkspaceLayout {
  const index = layout.order.indexOf(panel);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= layout.order.length) return layout;
  return swapWorkspacePanels(layout, panel, layout.order[target]);
}

export function toggleWorkspacePanelHidden(layout: WorkspaceLayout, panel: Panel): WorkspaceLayout {
  const current = new Set(layout.hidden ?? []);
  const floatingKeys = new Set(Object.keys(layout.floating ?? {}));
  if (current.has(panel)) {
    current.delete(panel);
  } else {
    const visibleCount = panels.filter((item) => !current.has(item) && !floatingKeys.has(item)).length;
    if (visibleCount <= 1 && !floatingKeys.has(panel)) return layout;
    current.add(panel);
  }
  const maximized = layout.maximized === panel && current.has(panel) ? null : layout.maximized;
  const nextFloating = layout.floating ? { ...layout.floating } : undefined;
  if (nextFloating && current.has(panel)) delete nextFloating[panel];
  return {
    ...layout,
    hidden: Array.from(current),
    maximized,
    floating: nextFloating && Object.keys(nextFloating).length ? nextFloating : undefined,
  };
}

export function floatWorkspacePanel(
  layout: WorkspaceLayout,
  target: ExpandablePanel,
  bounds?: Partial<FloatingPanelState>,
): WorkspaceLayout {
  const hiddenSet = new Set(layout.hidden ?? []);
  const floatingSet = new Set(Object.keys(layout.floating ?? {}));
  if (target !== "timeline") {
    const dockedVisible = panels.filter((p) => p !== target && !hiddenSet.has(p) && !floatingSet.has(p)).length;
    if (dockedVisible < 1) return layout;
  }
  const defaults = target === "timeline"
    ? { x: 80, y: 260, width: 780, height: 280 }
    : target === "viewer"
      ? { x: 220, y: 110, width: 560, height: 390 }
      : { x: 140, y: 96, width: 380, height: 460 };
  const width = clampNumber(bounds?.width ?? defaults.width, 280, 1600);
  const height = clampNumber(bounds?.height ?? defaults.height, 200, 1100);
  const x = clampNumber(bounds?.x ?? defaults.x, 8, 2200);
  const y = clampNumber(bounds?.y ?? defaults.y, 46, 1400);
  const nextHidden = (layout.hidden ?? []).filter((p) => p !== target);
  const nextFloating = {
    ...(layout.floating ?? {}),
    [target]: { x, y, width, height, fullscreen: Boolean(bounds?.fullscreen) },
  };
  return {
    ...layout,
    hidden: nextHidden,
    maximized: layout.maximized === target ? null : layout.maximized,
    timelineCollapsed: target === "timeline" ? false : layout.timelineCollapsed,
    floating: nextFloating,
  };
}

export function restoreFloatingPanel(layout: WorkspaceLayout, target: ExpandablePanel): WorkspaceLayout {
  const nextFloating = { ...(layout.floating ?? {}) };
  delete nextFloating[target];
  return {
    ...layout,
    hidden: (layout.hidden ?? []).filter((p) => p !== target),
    timelineCollapsed: target === "timeline" ? false : layout.timelineCollapsed,
    floating: Object.keys(nextFloating).length ? nextFloating : undefined,
  };
}

export function updateFloatingPanelBounds(
  layout: WorkspaceLayout,
  target: ExpandablePanel,
  patch: Partial<FloatingPanelState>,
): WorkspaceLayout {
  const current = layout.floating?.[target];
  if (!current) return layout;
  const next: FloatingPanelState = {
    x: patch.x !== undefined ? clampNumber(patch.x, 4, 2400) : current.x,
    y: patch.y !== undefined ? clampNumber(patch.y, 44, 1600) : current.y,
    width: patch.width !== undefined ? clampNumber(patch.width, 280, 1800) : current.width,
    height: patch.height !== undefined ? clampNumber(patch.height, 200, 1200) : current.height,
    fullscreen: patch.fullscreen !== undefined ? patch.fullscreen : current.fullscreen,
  };
  return {
    ...layout,
    floating: {
      ...layout.floating,
      [target]: next,
    },
  };
}

export function minimizeFloatingPanel(layout: WorkspaceLayout, target: ExpandablePanel): WorkspaceLayout {
  const nextFloating = { ...(layout.floating ?? {}) };
  delete nextFloating[target];
  const hiddenSet = new Set(layout.hidden ?? []);
  if (target !== "timeline") hiddenSet.add(target);
  return {
    ...layout,
    hidden: Array.from(hiddenSet),
    timelineCollapsed: target === "timeline" ? true : layout.timelineCollapsed,
    floating: Object.keys(nextFloating).length ? nextFloating : undefined,
  };
}

export function toggleWorkspacePanelMaximized(layout: WorkspaceLayout, target: ExpandablePanel): WorkspaceLayout {
  const next = layout.maximized === target ? null : target;
  const hidden = (layout.hidden ?? []).filter((panel) => panel !== target);
  return {
    ...layout,
    maximized: next,
    hidden,
    timelineCollapsed: target === "timeline" && next === "timeline" ? false : layout.timelineCollapsed,
  };
}

function readSaved(): SavedLayout[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(savedKey) ?? "[]");
    return Array.isArray(list)
      ? list
          .filter(
            (entry): entry is SavedLayout =>
              Boolean(entry && typeof (entry as SavedLayout).name === "string" && (entry as SavedLayout).name.trim()),
          )
          .map((entry) => ({ name: entry.name.trim(), layout: layoutFrom(entry.layout) }))
      : [];
  } catch {
    return [];
  }
}

export function readWorkspaceModeLayouts(): Record<WorkspaceMode, WorkspaceLayout> {
  try {
    const raw = JSON.parse(localStorage.getItem(`${currentKey}.modes.v2`) ?? "null") as Partial<Record<WorkspaceMode, unknown>> | null;
    return {
      Edit: raw?.Edit ? layoutFrom(raw.Edit) : readWorkspaceLayout(),
      Color: raw?.Color ? layoutFrom(raw.Color) : defaultModeLayouts.Color,
      Audio: raw?.Audio ? layoutFrom(raw.Audio) : defaultModeLayouts.Audio,
    };
  } catch {
    return { ...defaultModeLayouts };
  }
}

export function persistWorkspaceModeLayouts(layouts: Record<WorkspaceMode, WorkspaceLayout>) {
  try {
    localStorage.setItem(`${currentKey}.modes.v2`, JSON.stringify(layouts));
    localStorage.setItem(currentKey, JSON.stringify(layouts.Edit));
  } catch {
    /* Keep the active session layouts. */
  }
}

export function WorkspaceLayouts({
  layout,
  change,
  mode = "Edit",
}: {
  layout: WorkspaceLayout;
  change: (value: WorkspaceLayout) => void;
  mode?: WorkspaceMode;
}) {
  const [saved, setSaved] = useState(readSaved);
  const [name, setName] = useState("");
  const hiddenSet = new Set(layout.hidden ?? []);
  const titles = modePanelTitles[mode];
  const persistSaved = (next: SavedLayout[]) => {
    setSaved(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
    } catch {
      /* Keep saved layouts for this session. */
    }
  };
  const move = (panel: Panel, delta: -1 | 1) => change(moveWorkspacePanel(layout, panel, delta));
  const resize = (panel: Panel, value: number) =>
    change({ ...layout, maximized: null, sizes: { ...layout.sizes, [panel]: clampNumber(value, 8, 84) } });

  return (
    <div className="workspace-layouts">
      <p className="minor-copy">
        Customize {mode} panels: add or remove any section including the timeline, drag dividers to resize, or pick a preset.
      </p>
      <div className="section-label">Workspace presets</div>
      <div className="property-tools">
        {workspacePresets.map((preset) => (
          <button key={preset.id} type="button" onClick={() => change(preset.layout)}>
            {preset.name}
          </button>
        ))}
        <button type="button" onClick={() => change(defaultModeLayouts[mode])}>
          <RotateCcw size={13} /> Reset {mode} default
        </button>
      </div>
      <div className="section-label">Add or remove panels</div>
      {layout.order.map((panel, index) => {
        const isHidden = hiddenSet.has(panel);
        const isMax = layout.maximized === panel;
        return (
          <div className="workspace-panel-row" key={panel}>
            <div className="workspace-panel-controls">
              <strong>{titles[panel]}</strong>
              <button type="button" aria-label={`Move ${titles[panel]} left`} disabled={index === 0} onClick={() => move(panel, -1)}>
                <ArrowLeft size={13} />
              </button>
              <button
                type="button"
                aria-label={`Move ${titles[panel]} right`}
                disabled={index === layout.order.length - 1}
                onClick={() => move(panel, 1)}
              >
                <ArrowRight size={13} />
              </button>
              <button
                type="button"
                aria-pressed={!isHidden}
                aria-label={isHidden ? `Add ${titles[panel]}` : `Remove ${titles[panel]}`}
                onClick={() => change(toggleWorkspacePanelHidden(layout, panel))}
              >
                {isHidden ? <><Eye size={13} /> Add</> : <><EyeOff size={13} /> Remove</>}
              </button>
              <button
                type="button"
                aria-pressed={isMax}
                aria-label={isMax ? `Restore ${titles[panel]}` : `Maximize ${titles[panel]}`}
                onClick={() => change(toggleWorkspacePanelMaximized(layout, panel))}
              >
                {isMax ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            </div>
            <label className="field">
              <span>Width weight ({Math.round(layout.sizes[panel])}%)</span>
              <input
                type="range"
                min={8}
                max={84}
                value={Math.round(layout.sizes[panel])}
                aria-label={`${titles[panel]} width`}
                onChange={(event) => resize(panel, event.currentTarget.valueAsNumber || layout.sizes[panel])}
              />
            </label>
          </div>
        );
      })}
      <div className="workspace-panel-row">
        <div className="workspace-panel-controls">
          <strong>Timeline</strong>
          <button
            type="button"
            aria-pressed={!layout.timelineCollapsed}
            onClick={() => change({ ...layout, maximized: null, timelineCollapsed: !layout.timelineCollapsed })}
          >
            {layout.timelineCollapsed ? <><Eye size={13} /> Add timeline</> : <><EyeOff size={13} /> Remove timeline</>}
          </button>
          <button
            type="button"
            aria-pressed={layout.maximized === "timeline"}
            onClick={() => change(toggleWorkspacePanelMaximized(layout, "timeline"))}
          >
            {layout.maximized === "timeline" ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {layout.maximized === "timeline" ? "Restore" : "Maximize"}
          </button>
        </div>
        <label className="field">
          <span>Timeline height ({Math.round(layout.timeline)}%)</span>
          <input
            type="range"
            min={14}
            max={78}
            value={Math.round(layout.timeline)}
            aria-label="Timeline height"
            onChange={(event) =>
              change({
                ...layout,
                timelineCollapsed: false,
                maximized: layout.maximized === "timeline" ? null : layout.maximized,
                timeline: clampNumber(event.currentTarget.valueAsNumber || layout.timeline, 14, 78),
              })
            }
          />
        </label>
      </div>
      <div className="editor-form-row">
        <input
          value={name}
          maxLength={60}
          placeholder="Workspace name"
          aria-label="Workspace name"
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <button
          type="button"
          className="primary"
          disabled={!name.trim()}
          onClick={() => {
            const label = name.trim();
            if (!label) return;
            persistSaved([...saved.filter((item) => item.name !== label), { name: label, layout }]);
            setName("");
          }}
        >
          <Save size={14} /> Save layout
        </button>
      </div>
      {!!saved.length && (
        <div className="settings-group">
          {saved.map((item) => (
            <div className="shortcut-row" key={item.name}>
              <button type="button" onClick={() => change(item.layout)}>
                {item.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                onClick={() => persistSaved(saved.filter((entry) => entry.name !== item.name))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** CapCut-style floating detached panel window with top-center `...` hover toolbar (Restore | Full screen | Minimize). */
export function FloatingPanelWindow({
  panelId,
  title,
  bounds,
  zIndex,
  onFocus,
  onMoveOrResize,
  onRestore,
  onMinimize,
  children,
}: {
  panelId: ExpandablePanel;
  title: string;
  bounds: FloatingPanelState;
  zIndex: number;
  onFocus: () => void;
  onMoveOrResize: (patch: Partial<FloatingPanelState>) => void;
  onRestore: () => void;
  onMinimize: () => void;
  children: ReactNode;
}) {
  const [hoveredPill, setHoveredPill] = useState(false);

  function startMove(event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0 || bounds.fullscreen) return;
    event.preventDefault();
    onFocus();
    const startX = event.clientX;
    const startY = event.clientY;
    const origX = bounds.x;
    const origY = bounds.y;
    const onMove = (e: PointerEvent) => {
      const maxX = Math.max(20, window.innerWidth - Math.min(bounds.width, window.innerWidth - 20));
      const maxY = Math.max(46, window.innerHeight - 64);
      onMoveOrResize({
        x: clampNumber(origX + (e.clientX - startX), 4, maxX),
        y: clampNumber(origY + (e.clientY - startY), 46, maxY),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startResize(event: React.PointerEvent<HTMLElement>, axis: "e" | "s" | "se") {
    if (event.button !== 0 || bounds.fullscreen) return;
    event.preventDefault();
    event.stopPropagation();
    onFocus();
    const startX = event.clientX;
    const startY = event.clientY;
    const origW = bounds.width;
    const origH = bounds.height;
    const onMove = (e: PointerEvent) => {
      const patch: Partial<FloatingPanelState> = {};
      if (axis === "e" || axis === "se") {
        patch.width = clampNumber(origW + (e.clientX - startX), 280, window.innerWidth - 16);
      }
      if (axis === "s" || axis === "se") {
        patch.height = clampNumber(origH + (e.clientY - startY), 200, window.innerHeight - 68);
      }
      onMoveOrResize(patch);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  const style: React.CSSProperties = bounds.fullscreen
    ? { left: 6, top: 48, width: "calc(100vw - 12px)", height: "calc(100vh - 76px)", zIndex }
    : {
        left: clampNumber(bounds.x, 4, Math.max(12, typeof window !== "undefined" ? window.innerWidth - 280 : 1200)),
        top: clampNumber(bounds.y, 46, Math.max(46, typeof window !== "undefined" ? window.innerHeight - 120 : 800)),
        width: bounds.width,
        height: bounds.height,
        zIndex,
      };

  return (
    <section
      className={`floating-panel-window${bounds.fullscreen ? " is-fullscreen" : ""}`}
      data-floating-panel={panelId}
      aria-label={`${title} floating panel`}
      style={style}
      onPointerDown={onFocus}
    >
      <div
        className="floating-panel-chrome"
        title={bounds.fullscreen ? title : `Drag to move ${title} · Double-click to restore`}
        onPointerDown={startMove}
        onDoubleClick={onRestore}
      >
        <div
          className={`floating-chrome-pill${hoveredPill ? " is-expanded" : ""}`}
          role="toolbar"
          aria-label={`${title} window actions`}
          onMouseEnter={() => setHoveredPill(true)}
          onMouseLeave={() => setHoveredPill(false)}
          onFocus={() => setHoveredPill(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHoveredPill(false);
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {!hoveredPill ? (
            <button
              type="button"
              className="floating-dots-trigger"
              aria-label={`${title} panel menu`}
              onClick={() => setHoveredPill(true)}
            >
              <MoreHorizontal size={15} />
            </button>
          ) : (
            <div className="floating-pill-actions">
              <button type="button" onClick={onRestore}>
                <PictureInPicture2 size={12} /> <span>Restore</span>
              </button>
              <i className="floating-pill-sep" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={Boolean(bounds.fullscreen)}
                onClick={() => onMoveOrResize({ fullscreen: !bounds.fullscreen })}
              >
                {bounds.fullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                <span>{bounds.fullscreen ? "Exit full screen" : "Full screen"}</span>
              </button>
              <i className="floating-pill-sep" aria-hidden="true" />
              <button type="button" onClick={onMinimize}>
                <PanelBottomClose size={12} /> <span>Minimize</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="floating-panel-body">{children}</div>

      {!bounds.fullscreen && (
        <>
          <div className="floating-resize-e" aria-hidden="true" onPointerDown={(e) => startResize(e, "e")} />
          <div className="floating-resize-s" aria-hidden="true" onPointerDown={(e) => startResize(e, "s")} />
          <div
            className="floating-resize-se"
            aria-label={`Resize ${title}`}
            onPointerDown={(e) => startResize(e, "se")}
          />
        </>
      )}
    </section>
  );
}
