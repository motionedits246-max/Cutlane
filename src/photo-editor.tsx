import "./photo-editor.css";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowLeft, Bandage, Blend, Brush,
  ChevronDown, ChevronRight, ChevronUp, ClipboardCopy, Columns2, Copy, Crop,
  Download, Eraser, Eye, EyeOff, FilePlus2, FlipHorizontal, FlipVertical,
  Film, Folder, FolderOpen, FolderPlus, Grid3x3, Hand, HelpCircle, History,
  ImagePlus, Lasso, Layers, Lock, Magnet, Maximize2, Merge, Minus,
  MousePointer2, PaintBucket, Pipette, Plus, Redo2, RotateCcw, RotateCw,
  Ruler, Save, Scissors, SlidersHorizontal, Sparkles, Square, SquareDashed,
  Stamp, Trash2, Type, Undo2, Unlock, Wand2, X, ZoomIn,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { makeBrushCursor } from "./cursor-themes";
import { desktop, openPhotoProject, savePhoto, savePhotoProject } from "./desktop";
import {
  assignLayerToGroup, base64ToBytes, blendModeLabels, clampNum, computeHistogram,
  createCustomDocument, createDocumentFromImage, createGradientLayer,
  createGroupLayer, createHistory, createImageLayer, createImageSource,
  createPaintLayer, createShapeLayer, createTextLayer, duplicateLayer,
  flattenPhotoDocument, hydratePhotoProject, jumpHistory, mergeLayerDownDoc,
  moveLayerToIndex, neutralAdjustments, neutralTransform, parsePhotoProject,
  PHOTO_PROJECT_EXTENSION, photoDimensions, photoPresets, photoUid, pushHistory,
  redoHistory, removeLayer, renderPhotoDocument, reorderLayer,
  resizeCanvasWithAnchor, resizeDocumentDimensions, samplePixelHex,
  serializePhotoProject, toggleGroupCollapsed, undoHistory, updateLayer,
  type BlendMode, type BrushStroke, type HistogramData, type PhotoAdjustments,
  type PhotoDocument, type PhotoHistory, type PhotoImageSource, type PhotoLayer,
  type ShapeVariant,
} from "./photo-engine";
import {
  clearPhotoAutosave, cloneStampPatch, computeAutoEnhance, computeAutoWhiteBalance,
  computeExportDimensions, floodFillImageData, healSpotPatch, hexToRgba, loadPhotoAutosave,
  magicWandSelect, removeBackgroundLocally, removeRedEyePatch, savePhotoAutosave,
  snapCoordinate, type Anchor9, type PhotoSelection, type ResampleQuality,
} from "./photo-advanced-engine";
import {
  BatchExportDialog, CanvasSizeDialog, CurvesLevelsControl, NavigatorMinimap,
  NewCanvasDialog, ResizeImageDialog, ShortcutsDialog,
} from "./photo-feature-dialogs";
import { Select } from "./select";
import { WindowCaptionControls } from "./window-chrome";
import { CustomAlertBar, CustomConfirmModal, type AlertTone, type ConfirmDialogState } from "./custom-dialog";
import {
  clearLargePhotoAutosave, loadLargePhotoAutosave, loadPhotoDraft,
  saveLargePhotoAutosave, savePhotoDraft,
} from "./photo-drafts";
import { PHOTO_MOTION_GRAPHICS, type PhotoMotionGraphicPreset } from "./motion-graphics-catalog";
import { SystemMonitorPill, type SystemMonitorMode } from "./system-monitor";
import { LoadingBar } from "./loading-bar";
import {
  applyParametricFilter,
  PRO_COLOR_LUTS,
  removeDistractionPatch,
  selectSubjectLocally,
  type ParametricFilterKind,
} from "./photo-pro-engine";

type ToolId =
  | "move"
  | "select"
  | "lasso"
  | "wand"
  | "crop"
  | "brush"
  | "eraser"
  | "fill"
  | "gradient"
  | "clone"
  | "heal"
  | "remove"
  | "redeye"
  | "eyedropper"
  | "text"
  | "shape"
  | "hand"
  | "zoom";
type RightTab = "adjust" | "layers" | "history";
type ExportFormat = "image/png" | "image/jpeg" | "image/webp";

const tools: { id: ToolId; label: string; key: string; icon: typeof MousePointer2 }[] = [
  { id: "move", label: "Move / Transform", key: "V", icon: MousePointer2 },
  { id: "select", label: "Marquee Select", key: "M", icon: SquareDashed },
  { id: "lasso", label: "Lasso Select", key: "L", icon: Lasso },
  { id: "wand", label: "Magic Wand", key: "W", icon: Wand2 },
  { id: "crop", label: "Crop & Straighten", key: "C", icon: Crop },
  { id: "brush", label: "Brush", key: "B", icon: Brush },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
  { id: "fill", label: "Paint Bucket", key: "G", icon: PaintBucket },
  { id: "gradient", label: "Gradient Fill", key: "K", icon: Blend },
  { id: "clone", label: "Clone Stamp", key: "S", icon: Stamp },
  { id: "heal", label: "Spot Healing", key: "J", icon: Bandage },
  { id: "remove", label: "Remove Tool", key: "P", icon: Sparkles },
  { id: "redeye", label: "Red-Eye Removal", key: "R", icon: Eye },
  { id: "eyedropper", label: "Eyedropper", key: "I", icon: Pipette },
  { id: "text", label: "Text", key: "T", icon: Type },
  { id: "shape", label: "Shape", key: "U", icon: Square },
  { id: "hand", label: "Hand (Pan)", key: "H", icon: Hand },
  { id: "zoom", label: "Zoom", key: "Z", icon: ZoomIn },
];

const colorSwatches = [
  "#eef2f6", "#0e1013", "#4f8cff", "#f5b041", "#f45d6d", "#2ec4b6", "#a78bfa", "#34d399",
];

const lightSliders: { id: keyof PhotoAdjustments; label: string; min: number; max: number }[] = [
  { id: "exposure", label: "Exposure", min: -100, max: 100 },
  { id: "contrast", label: "Contrast", min: -100, max: 100 },
  { id: "highlights", label: "Highlights", min: -100, max: 100 },
  { id: "shadows", label: "Shadows", min: -100, max: 100 },
  { id: "whites", label: "Whites", min: -100, max: 100 },
  { id: "blacks", label: "Blacks", min: -100, max: 100 },
];

const colorSliders: { id: keyof PhotoAdjustments; label: string; min: number; max: number }[] = [
  { id: "warmth", label: "Temperature", min: -100, max: 100 },
  { id: "tint", label: "Tint", min: -100, max: 100 },
  { id: "vibrance", label: "Vibrance", min: -100, max: 100 },
  { id: "saturation", label: "Saturation", min: -100, max: 100 },
  { id: "hue", label: "Hue", min: -180, max: 180 },
];

const detailSliders: { id: keyof PhotoAdjustments; label: string; min: number; max: number }[] = [
  { id: "clarity", label: "Clarity", min: -100, max: 100 },
  { id: "sharpen", label: "Sharpen", min: 0, max: 100 },
  { id: "denoise", label: "Denoise", min: 0, max: 100 },
  { id: "vignette", label: "Vignette", min: 0, max: 100 },
  { id: "grain", label: "Film grain", min: 0, max: 100 },
  { id: "blur", label: "Gaussian blur", min: 0, max: 100 },
];

function isTextTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
  );
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
    name?: string;
  }>;
};

async function decodeImageAsset(asset: PhotoImageSource): Promise<HTMLImageElement> {
  const bytes = base64ToBytes(asset.base64);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: asset.mimeType || "image/png" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function HistogramChart({ data }: { data?: HistogramData }) {
  const toPath = (values: number[]) => {
    if (!values.length) return "";
    const pts = values.map((v, i) => `${(i / (values.length - 1)) * 200},${(1 - v) * 56}`);
    return `M0,56 L${pts.join(" L")} L200,56 Z`;
  };
  return (
    <div className="photo-histogram" aria-label="RGB and luminance histogram">
      <div className="photo-histogram-head">
        <span>Histogram</span>
        <span>RGB / Luma</span>
      </div>
      <svg viewBox="0 0 200 56" preserveAspectRatio="none" aria-hidden="true">
        {data ? (
          <>
            <path d={toPath(data.r)} fill="rgba(244, 93, 109, 0.34)" />
            <path d={toPath(data.g)} fill="rgba(52, 211, 153, 0.34)" />
            <path d={toPath(data.b)} fill="rgba(79, 140, 255, 0.38)" />
            <path d={toPath(data.luma)} fill="rgba(238, 242, 246, 0.24)" stroke="rgba(238, 242, 246, 0.62)" strokeWidth="0.9" />
          </>
        ) : (
          <line x1="0" y1="55" x2="200" y2="55" stroke="#2a303c" strokeWidth="1" />
        )}
      </svg>
    </div>
  );
}

export function PhotoEditor({
  close,
  registerClose,
  initialImage,
  initialDraftId,
  recentVideoProjects,
  onSendToVideo,
  systemMonitorMode = "dot",
}: {
  close: () => void;
  registerClose?: (handler: (() => void) | null) => void;
  initialImage?: { url: string; name: string } | null;
  initialDraftId?: string | null;
  recentVideoProjects?: { name: string; path: string }[];
  onSendToVideo?: (dataUrl: string, name: string, target: "current" | "new" | string) => void;
  systemMonitorMode?: SystemMonitorMode;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const layerImagePicker = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [history, setHistory] = useState<PhotoHistory>();
  const [liveDoc, setLiveDoc] = useState<PhotoDocument>();
  const [savedDoc, setSavedDoc] = useState<PhotoDocument>();
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const canvasSessionRef = useRef(0);
  const [tool, setTool] = useState<ToolId>("move");
  const [rightTab, setRightTab] = useState<RightTab>("adjust");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [compare, setCompare] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [histogram, setHistogram] = useState<HistogramData>();
  const [cursorInfo, setCursorInfo] = useState<{ x: number; y: number; hex?: string }>();
  const [exportOpen, setExportOpen] = useState(false);
  const [openMenuOpen, setOpenMenuOpen] = useState(false);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExportOpen(false);
      setOpenMenuOpen(false);
      setSendVideoOpen(false);
      setInlineTextId(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const [inspectorWidth, setInspectorWidth] = useState(296);
  const [resizingInspector, setResizingInspector] = useState(false);
  const [tabDir, setTabDir] = useState<"left" | "right">("right");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("image/png");
  const [exportQuality, setExportQuality] = useState(92);
  const [renamingId, setRenamingId] = useState<string>();

  // Tool options state
  const [fgColor, setFgColor] = useState("#4f8cff");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [brushSize, setBrushSize] = useState(28); // px on 1000px base
  const [brushHardness, setBrushHardness] = useState(75);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [shapeVariant, setShapeVariant] = useState<ShapeVariant>("rounded");
  const [textDraft, setTextDraft] = useState("Headline");

  // Feature dialogs & view overlays (PF04, PF08, PF10, PF17-PF20, PF26-PF27, PF39-PF48, PF60)
  const [newCanvasOpen, setNewCanvasOpen] = useState(false);
  const [resizeImageOpen, setResizeImageOpen] = useState(false);
  const [canvasSizeOpen, setCanvasSizeOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [batchExportOpen, setBatchExportOpen] = useState(false);
  const [autosaveBanner, setAutosaveBanner] = useState<{ name: string; savedAt: number; payload: string } | null>(null);
  const [exportScale, setExportScale] = useState<number>(1);
  const [exportCustomW, setExportCustomW] = useState<string>("");
  const [exportCustomH, setExportCustomH] = useState<string>("");
  const [showRulers, setShowRulers] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [marqueeShape, setMarqueeShape] = useState<"rect" | "ellipse">("rect");
  const [selection, setSelection] = useState<PhotoSelection | null>(null);
  const [wandTolerance, setWandTolerance] = useState(32);
  const [fillTolerance, setFillTolerance] = useState(32);
  const [gradientType, setGradientType] = useState<"linear" | "radial">("linear");
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string>(() => initialDraftId || photoUid("pdraft"));
  const [confirmModal, setConfirmModal] = useState<ConfirmDialogState | null>(null);
  const [alertBar, setAlertBar] = useState<{ message: string; tone: AlertTone } | null>(null);
  const [sendVideoOpen, setSendVideoOpen] = useState(false);
  const [inlineTextId, setInlineTextId] = useState<string | null>(null);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [graphicsCategory, setGraphicsCategory] = useState<string>("All");
  const handleDragRef = useRef<{
    mode: "crop-nw" | "crop-ne" | "crop-sw" | "crop-se" | "crop-move" | "layer-scale" | "layer-rotate";
    startX: number;
    startY: number;
    origCrop?: { x: number; y: number; w: number; h: number };
    origScale?: number;
    origRotation?: number;
    centerX?: number;
    centerY?: number;
  } | null>(null);

  // Active pointer interaction refs
  const activeStrokeRef = useRef<{ layerId: string; stroke: BrushStroke } | null>(null);
  const dragRef = useRef<{
    kind: "pan" | "move" | "stroke" | "select" | "lasso";
    pointerId: number;
    startX: number;
    startY: number;
    startNorm?: { x: number; y: number };
    origPan?: { x: number; y: number };
    origLayer?: { id: string; x: number; y: number };
  } | null>(null);
  const spaceHeldRef = useRef(false);

  const committedDoc = history ? history.entries[history.index]?.doc : undefined;
  const doc = liveDoc ?? committedDoc;
  const isDirty = Boolean(doc && (liveDoc !== undefined || committedDoc !== savedDoc));
  const latestCanvasRef = useRef({ doc, isDirty });
  latestCanvasRef.current = { doc, isDirty };
  const activeLayer: PhotoLayer | undefined = useMemo(
    () => doc?.layers.find((l) => l.id === doc.activeLayerId) ?? doc?.layers[doc.layers.length - 1],
    [doc],
  );
  const dims = doc ? photoDimensions(doc) : undefined;
  const canUndo = Boolean(history && history.index > 0);
  const canRedo = Boolean(history && history.index < history.entries.length - 1);

  const commitDoc = useCallback((next: PhotoDocument, label: string) => {
    setLiveDoc(undefined);
    setHistory((prev) => (prev ? pushHistory(prev, next, label) : createHistory(next, label)));
  }, []);

  const previewDoc = useCallback((next: PhotoDocument) => {
    setLiveDoc(next);
  }, []);

  const commitLiveIfNeeded = useCallback(
    (label: string) => {
      if (!liveDoc) return;
      commitDoc(liveDoc, label);
    },
    [commitDoc, liveDoc],
  );

  // Render canvas & live histogram
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !doc) return;
    renderPhotoDocument(canvas, doc, {
      limit: 1400,
      activeStroke: activeStrokeRef.current ?? undefined,
    });
    if (compare && beforeCanvasRef.current) {
      renderPhotoDocument(beforeCanvasRef.current, doc, {
        limit: 1400,
        showOriginal: true,
      });
    }
    const timer = window.setTimeout(() => {
      if (canvasRef.current) setHistogram(computeHistogram(canvasRef.current));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [doc, compare]);

  const saveCurrentAsSilentDraft = useCallback(async (targetDoc?: PhotoDocument) => {
    const d = targetDoc ?? latestCanvasRef.current.doc;
    if (!d) return;
    try {
      let cover: string | undefined;
      const thumb = document.createElement("canvas");
      if (canvasRef.current && canvasRef.current.width > 0 && canvasRef.current.height > 0 && !targetDoc) {
        const scale = Math.min(1, 320 / Math.max(1, canvasRef.current.width));
        thumb.width = Math.max(1, Math.round(canvasRef.current.width * scale));
        thumb.height = Math.max(1, Math.round(canvasRef.current.height * scale));
        const tctx = thumb.getContext("2d");
        if (tctx) {
          tctx.drawImage(canvasRef.current, 0, 0, thumb.width, thumb.height);
          cover = thumb.toDataURL("image/jpeg", 0.72);
        }
      } else {
        renderPhotoDocument(thumb, d, { limit: 320 });
        if (thumb.width > 0 && thumb.height > 0) {
          cover = thumb.toDataURL("image/jpeg", 0.72);
        }
      }
      await savePhotoDraft({
        id: draftId,
        name: d.name || "Untitled Photo",
        updatedAt: Date.now(),
        width: d.width,
        height: d.height,
        cover,
        payload: serializePhotoProject(d),
      });
    } catch {
      // Best-effort silent draft save
    }
  }, [draftId]);

  // Silent auto-save draft whenever a photo document is open (even right after importing an image)
  const confirmDiscardIfDirty = useCallback((_actionLabel: string) => {
    if (latestCanvasRef.current.doc) {
      void saveCurrentAsSilentDraft(latestCanvasRef.current.doc);
    }
    return true;
  }, [saveCurrentAsSilentDraft]);

  const saveProject = useCallback(async (): Promise<boolean> => {
    if (!doc || busy) return false;
    const sessionAtStart = canvasSessionRef.current;
    setBusy(true);
    try {
      const targetDoc = doc;
      const json = serializePhotoProject(targetDoc);
      const baseName = targetDoc.name.replace(/\.[^.]+$/, "") || "photo-project";
      const suggestedName = `${baseName}${PHOTO_PROJECT_EXTENSION}`;

      if (desktop) {
        const result = await savePhotoProject(baseName, json, projectPath);
        if (result.canceled || canvasSessionRef.current !== sessionAtStart) {
          return false;
        }
        if (liveDoc) {
          commitDoc(liveDoc, "Save project");
        }
        setSavedDoc(targetDoc);
        setProjectPath(result.path);
        clearPhotoAutosave();
        void clearLargePhotoAutosave();
        setAutosaveBanner(null);
        setStatus(`Saved project ${result.path}`);
        return true;
      }

      const pickerWindow = window as SavePickerWindow;

      if (typeof pickerWindow.showSaveFilePicker === "function") {
        let handle;
        try {
          handle = await pickerWindow.showSaveFilePicker({
            suggestedName,
            types: [
              {
                description: "Cutlane Photo Project",
                accept: { "application/json": [PHOTO_PROJECT_EXTENSION] },
              },
            ],
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return false;
          }
          throw err;
        }
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        if (canvasSessionRef.current !== sessionAtStart) {
          return false;
        }
        if (liveDoc) {
          commitDoc(liveDoc, "Save project");
        }
        setSavedDoc(targetDoc);
        setStatus(`Saved project ${handle.name || suggestedName}`);
        return true;
      }

      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = suggestedName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Download started for ${suggestedName}`);
      return false;
    } catch (error) {
      if (canvasSessionRef.current === sessionAtStart) {
        setStatus(error instanceof Error ? error.message : String(error));
      }
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, commitDoc, doc, liveDoc, projectPath]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // PF10: Check for IndexedDB autosaved recovery draft on mount & autosave large projects every 12s
  useEffect(() => {
    let active = true;
    void loadLargePhotoAutosave().then((recovered) => {
      if (active && recovered) setAutosaveBanner(recovered);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!doc || !isDirty) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const payload = serializePhotoProject(doc);
          const res = await saveLargePhotoAutosave(doc.name, payload);
          await saveCurrentAsSilentDraft(doc);
          if (!res.ok) {
            setAlertBar({
              message: `Autosave skipped (${res.reason ?? "storage full"}). Use Save (Ctrl+S) to keep your project.`,
              tone: "warning",
            });
          }
        } catch {
          setAlertBar({
            message: "Autosave could not serialize this project. Use Save (Ctrl+S) to save to disk.",
            tone: "warning",
          });
        }
      })();
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [doc, isDirty, saveCurrentAsSilentDraft]);

  // Open image sent from Video Editor or draft opened from Home Projects
  useEffect(() => {
    if (!initialDraftId) return;
    setDraftId(initialDraftId);
    void loadPhotoDraft(initialDraftId).then((rec) => {
      if (rec) {
        void loadProjectContent(rec.payload, rec.name, null, canvasSessionRef.current);
      }
    });
  }, [initialDraftId]);

  useEffect(() => {
    if (!initialImage?.url) return;
    void (async () => {
      try {
        const resp = await fetch(initialImage.url);
        const blob = await resp.blob();
        const file = new File([blob], initialImage.name || "frame.png", { type: blob.type || "image/png" });
        await loadImageFile(file, false);
        setAlertBar({ message: `Opened "${initialImage.name}" from Video Editor.`, tone: "info" });
      } catch {
        setAlertBar({ message: `Could not load "${initialImage.name}" into Photo Studio.`, tone: "error" });
      }
    })();
  }, [initialImage]);

  // PF09: Clipboard paste image (Ctrl+V) as new layer or new document
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (isTextTarget(event.target)) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void loadImageFile(file, Boolean(latestCanvasRef.current.doc));
            setStatus("Pasted image from clipboard.");
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  // Keyboard shortcuts (strictly isolated from text inputs, except Ctrl+S)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "s") {
        event.preventDefault();
        void saveProject();
        return;
      }
      if (isTextTarget(event.target)) return;
      if (event.key === " " && !event.repeat) {
        spaceHeldRef.current = true;
        return;
      }
      if (mod && key === "z" && !event.shiftKey) {
        event.preventDefault();
        setLiveDoc(undefined);
        setHistory((h) => (h ? undoHistory(h) : h));
        return;
      }
      if ((mod && key === "z" && event.shiftKey) || (mod && key === "y")) {
        event.preventDefault();
        setLiveDoc(undefined);
        setHistory((h) => (h ? redoHistory(h) : h));
        return;
      }
      if (mod && key === "0") {
        event.preventDefault();
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      if (mod && key === "1") {
        event.preventDefault();
        setZoom(1);
        return;
      }
      if (mod && key === "d") {
        event.preventDefault();
        setSelection(null);
        return;
      }
      if (mod && event.shiftKey && key === "i" && selection) {
        event.preventDefault();
        setSelection((sel) => (sel ? { ...sel, inverted: !sel.inverted } : null));
        return;
      }
      if (mod && event.shiftKey && key === "c" && doc) {
        event.preventDefault();
        void copyFlattenedToClipboard();
        return;
      }
      if (mod || event.altKey) return;
      if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (key === "x") {
        event.preventDefault();
        setFgColor(bgColor);
        setBgColor(fgColor);
        return;
      }
      if (key === "d") {
        event.preventDefault();
        setFgColor("#0e1013");
        setBgColor("#ffffff");
        return;
      }
      if (key === "\\") {
        event.preventDefault();
        setCompare((c) => !c);
        return;
      }
      if (key === "[") {
        event.preventDefault();
        setBrushSize((s) => clampNum(s - 6, 2, 220));
        return;
      }
      if (key === "]") {
        event.preventDefault();
        setBrushSize((s) => clampNum(s + 6, 2, 220));
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && doc && activeLayer && activeLayer.kind !== "background" && !activeLayer.locked) {
        event.preventDefault();
        commitDoc(removeLayer(doc, activeLayer.id), `Delete ${activeLayer.name}`);
        return;
      }
      const match = tools.find((t) => t.key.toLowerCase() === key);
      if (match) {
        event.preventDefault();
        setTool(match.id);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " ") spaceHeldRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [activeLayer, bgColor, commitDoc, doc, fgColor, saveProject, selection]);

  const loadProjectContent = useCallback(
    async (
      raw: string,
      displayName: string,
      nativePath: string | null,
      sessionAtStart: number,
    ): Promise<boolean> => {
      try {
        if (canvasSessionRef.current === sessionAtStart) {
          setStatus("");
        }
        const parsed = parsePhotoProject(raw);
        const hydrated = await hydratePhotoProject(parsed, decodeImageAsset);
        if (canvasSessionRef.current !== sessionAtStart) {
          return false;
        }
        if (latestCanvasRef.current.doc && !confirmDiscardIfDirty("open this project")) {
          return false;
        }
        canvasSessionRef.current += 1;
        setLiveDoc(undefined);
        setHistory(createHistory(hydrated, `Open ${displayName}`));
        setSavedDoc(hydrated);
        setProjectPath(nativePath);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setCompare(false);
        setStatus(`Opened project ${nativePath ?? displayName}`);
        return true;
      } catch (error) {
        if (canvasSessionRef.current === sessionAtStart) {
          setStatus(error instanceof Error ? error.message : "This photo project could not be opened.");
        }
        return false;
      }
    },
    [confirmDiscardIfDirty],
  );

  async function loadProjectFile(file: File) {
    const sessionAtStart = canvasSessionRef.current;
    try {
      const raw = await file.text();
      if (canvasSessionRef.current !== sessionAtStart) return;
      await loadProjectContent(raw, file.name, null, sessionAtStart);
    } catch (error) {
      if (canvasSessionRef.current === sessionAtStart) {
        setStatus(error instanceof Error ? error.message : "This photo project could not be opened.");
      }
    }
  }

  async function loadImageFile(file: File, asLayer = false) {
    if (!asLayer && file.name.toLowerCase().endsWith(PHOTO_PROJECT_EXTENSION)) {
      await loadProjectFile(file);
      return;
    }
    const sessionAtStart = canvasSessionRef.current;
    const url = URL.createObjectURL(file);
    try {
      setStatus("");
      const [bytes] = await Promise.all([
        file.arrayBuffer().then((buf) => new Uint8Array(buf)),
      ]);
      const image = new Image();
      image.src = url;
      await image.decode();
      if (canvasSessionRef.current !== sessionAtStart) return;
      const source = createImageSource(bytes, file.type || "image/png");
      const currentDoc = latestCanvasRef.current.doc;
      if (asLayer && currentDoc) {
        const layer = createImageLayer(image, file.name, source);
        commitDoc({ ...currentDoc, layers: [...currentDoc.layers, layer], activeLayerId: layer.id }, `Add image ${layer.name}`);
        setRightTab("layers");
        setTool("move");
      } else {
        if (currentDoc && !confirmDiscardIfDirty("open this image")) return;
        canvasSessionRef.current += 1;
        const fresh = createDocumentFromImage(image, file.name, source);
        setLiveDoc(undefined);
        setHistory(createHistory(fresh, `Open ${file.name}`));
        setSavedDoc(fresh);
        setProjectPath(null);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setCompare(false);
        void saveCurrentAsSilentDraft(fresh);
      }
    } catch {
      if (canvasSessionRef.current === sessionAtStart) {
        setStatus("This image could not be opened. Try a PNG, JPEG, or WebP file.");
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function newBlankCanvas() {
    setNewCanvasOpen(true);
  }

  function handleCreateCustomCanvas(width: number, height: number, name: string, bg: string | null) {
    if (doc && !confirmDiscardIfDirty("start a new canvas")) return;
    canvasSessionRef.current += 1;
    const fresh = createCustomDocument(width, height, name, bg);
    setLiveDoc(undefined);
    setHistory(createHistory(fresh, `New canvas (${width}×${height})`));
    setSavedDoc(fresh);
    setProjectPath(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCompare(false);
    setSelection(null);
    setNewCanvasOpen(false);
    setTool("brush");
    setStatus(`Created ${width} × ${height} canvas.`);
  }

  async function copyFlattenedToClipboard() {
    if (!doc) return;
    try {
      const out = document.createElement("canvas");
      renderPhotoDocument(out, doc, { limit: Infinity });
      const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
      if (blob && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setStatus("Copied flattened image to clipboard.");
      } else {
        setStatus("Clipboard image copy is not supported in this browser.");
      }
    } catch {
      setStatus("Could not copy image to clipboard.");
    }
  }

  async function applyPixelToolOp(
    label: string,
    op: (imgData: ImageData, w: number, h: number) => void,
  ) {
    if (!doc) return;
    const work = document.createElement("canvas");
    renderPhotoDocument(work, doc, { limit: 1400 });
    const ctx = work.getContext("2d");
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, work.width, work.height);
    op(imgData, work.width, work.height);
    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise<Blob | null>((res) => work.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const source = createImageSource(bytes, "image/png");
    const img = await decodeImageAsset(source);
    const layer = createImageLayer(img, label, source);
    commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, label);
    setStatus(`Applied ${label}`);
  }

  function alignActiveLayer(axis: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") {
    if (!doc || !activeLayer || activeLayer.locked) return;
    const patch: Partial<PhotoLayer> =
      axis === "left" ? { x: -0.35 }
      : axis === "centerH" ? { x: 0 }
      : axis === "right" ? { x: 0.35 }
      : axis === "top" ? { y: -0.35 }
      : axis === "centerV" ? { y: 0 }
      : { y: 0.35 };
    patchActiveLayer(patch, `Align ${activeLayer.name} (${axis})`);
  }

  function handleAutoEnhance() {
    if (!doc || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const { data } = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
    const patch = computeAutoEnhance(data);
    commitDoc({ ...doc, adjustments: { ...doc.adjustments, ...patch } }, "Auto Enhance");
    setStatus("Applied Auto Enhance.");
  }

  function handleAutoWhiteBalance() {
    if (!doc || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const { data } = ctx.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
    const patch = computeAutoWhiteBalance(data);
    commitDoc({ ...doc, adjustments: { ...doc.adjustments, ...patch } }, "Auto White Balance");
    setStatus("Applied Auto White Balance.");
  }

  async function handleRemoveBackground() {
    if (!doc) return;
    setBusy(true);
    setStatus("Removing background locally…");
    try {
      await applyPixelToolOp("Background Removed", (imgData, w, h) => {
        removeBackgroundLocally(imgData.data, w, h, 38);
      });
    } finally {
      setBusy(false);
    }
  }

  function handleSelectSubject() {
    if (!doc || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvasRef.current;
    if (!w || !h) return;
    const imgData = ctx.getImageData(0, 0, w, h);
    const sel = selectSubjectLocally(imgData.data, w, h, 42);
    setSelection(sel);
    setStatus("Subject selected locally. Use Copy, Invert, or Remove Background.");
  }

  async function handleParametricFilter(kind: ParametricFilterKind, label: string) {
    if (!doc) return;
    setBusy(true);
    setStatus(`Applying ${label}…`);
    try {
      await applyPixelToolOp(`Filter: ${label}`, (imgData, w, h) => {
        applyParametricFilter(imgData.data, w, h, kind);
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleMergeDown() {
    if (!doc || !activeLayer) return;
    const idx = doc.layers.findIndex((l) => l.id === activeLayer.id);
    if (idx <= 0) return;
    const lower = doc.layers[idx - 1];
    const tmp = document.createElement("canvas");
    renderPhotoDocument(tmp, { ...doc, layers: [lower, activeLayer] }, { limit: 1400 });
    const blob = await new Promise<Blob | null>((res) => tmp.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const source = createImageSource(bytes, "image/png");
    const img = await decodeImageAsset(source);
    commitDoc(mergeLayerDownDoc(doc, activeLayer.id, img, source), `Merge ${activeLayer.name} down`);
  }

  async function handleFlattenImage() {
    if (!doc) return;
    const tmp = document.createElement("canvas");
    renderPhotoDocument(tmp, doc, { limit: Infinity });
    const blob = await new Promise<Blob | null>((res) => tmp.toBlob(res, "image/png"));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const source = createImageSource(bytes, "image/png");
    const img = await decodeImageAsset(source);
    commitDoc(flattenPhotoDocument(doc, img, source), "Flatten image");
  }

  async function resampleImageElement(
    img: HTMLImageElement,
    width: number,
    height: number,
    quality: ResampleQuality,
  ): Promise<{ image: HTMLImageElement; source: PhotoImageSource }> {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(width));
    c.height = Math.max(1, Math.round(height));
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingEnabled = quality !== "low";
      ctx.imageSmoothingQuality = quality;
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
    if (!blob) throw new Error("Failed to resample image");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const source = createImageSource(bytes, "image/png");
    const decoded = await decodeImageAsset(source);
    return { image: decoded, source };
  }

  function handleResizeImage(width: number, height: number, quality: ResampleQuality) {
    if (!doc) return;
    void (async () => {
      setBusy(true);
      try {
        let next = resizeDocumentDimensions(doc, width, height);
        if (doc.baseImage) {
          const resampled = await resampleImageElement(doc.baseImage, width, height, quality);
          next = { ...next, baseImage: resampled.image, baseImageSource: resampled.source };
        }
        commitDoc(next, `Resize image (${width}×${height}, ${quality})`);
        setResizeImageOpen(false);
        setAlertBar({ message: `Resized image to ${width} × ${height} px (${quality} resampling).`, tone: "success" });
      } catch {
        commitDoc(resizeDocumentDimensions(doc, width, height), `Resize image (${width}×${height})`);
        setResizeImageOpen(false);
      } finally {
        setBusy(false);
      }
    })();
  }

  function insertPhotoMotionGraphic(preset: PhotoMotionGraphicPreset) {
    if (!doc) return;
    let layer: PhotoLayer;
    if (preset.layerKind === "text") {
      layer = createTextLayer(
        preset.text || preset.name,
        0,
        0,
        preset.previewColor,
        preset.fontSize ?? 64,
      );
      if (layer.text && preset.fontFamily) {
        layer = { ...layer, name: preset.name, text: { ...layer.text, fontFamily: preset.fontFamily, shadow: true } };
      }
    } else if (preset.layerKind === "shape") {
      layer = createShapeLayer(
        preset.shapeVariant ?? "rounded",
        0,
        0,
        preset.fill ?? "transparent",
        preset.stroke ?? preset.previewColor,
      );
      layer = { ...layer, name: preset.name };
    } else {
      layer = createGradientLayer(
        {
          kind: preset.gradientKind ?? "linear",
          x0: 0,
          y0: 0,
          x1: 1,
          y1: 1,
          startColor: preset.gradientStart ?? preset.previewColor,
          endColor: preset.gradientEnd ?? "#0e1013",
          endTransparent: true,
        },
        preset.name,
      );
      layer = { ...layer, opacity: 65 };
    }
    commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add graphic: ${preset.name}`);
    setRightTab("layers");
    setTool("move");
    setAlertBar({ message: `Added "${preset.name}" graphic layer.`, tone: "success" });
  }

  function handleSendCurrentPhotoToVideo(target: "current" | "new" | string) {
    if (!doc || !onSendToVideo) return;
    const out = document.createElement("canvas");
    renderPhotoDocument(out, doc, { limit: Infinity });
    const dataUrl = out.toDataURL("image/png");
    setSendVideoOpen(false);
    onSendToVideo(dataUrl, `${doc.name.replace(/\.[^.]+$/, "")}.png`, target);
  }

  function startCanvasHandleDrag(
    event: PointerEvent<HTMLDivElement>,
    mode: "crop-nw" | "crop-ne" | "crop-sw" | "crop-se" | "crop-move" | "layer-scale" | "layer-rotate",
  ) {
    if (!doc) return;
    event.stopPropagation();
    event.preventDefault();
    const frameRect = canvasRef.current?.getBoundingClientRect();
    const origCrop = doc.transform.freeCrop ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    const cx = frameRect ? frameRect.left + frameRect.width * (0.5 + (activeLayer?.x ?? 0)) : event.clientX;
    const cy = frameRect ? frameRect.top + frameRect.height * (0.5 + (activeLayer?.y ?? 0)) : event.clientY;
    handleDragRef.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origCrop,
      origScale: activeLayer?.scale ?? 1,
      origRotation: activeLayer?.rotation ?? 0,
      centerX: cx,
      centerY: cy,
    };

    const onMove = (e: globalThis.PointerEvent) => {
      const h = handleDragRef.current;
      const rect = canvasRef.current?.getBoundingClientRect();
      const cur = latestCanvasRef.current.doc;
      if (!h || !rect || !cur) return;
      const dx = (e.clientX - h.startX) / Math.max(1, rect.width);
      const dy = (e.clientY - h.startY) / Math.max(1, rect.height);

      if (h.mode.startsWith("crop-") && h.origCrop) {
        let { x, y, w, h: ch } = h.origCrop;
        if (h.mode === "crop-move") {
          x = clampNum(x + dx, 0, 1 - w);
          y = clampNum(y + dy, 0, 1 - ch);
        } else if (h.mode === "crop-nw") {
          const nx = clampNum(x + dx, 0, x + w - 0.08);
          const ny = clampNum(y + dy, 0, y + ch - 0.08);
          w = w + (x - nx);
          ch = ch + (y - ny);
          x = nx;
          y = ny;
        } else if (h.mode === "crop-ne") {
          const ny = clampNum(y + dy, 0, y + ch - 0.08);
          w = clampNum(w + dx, 0.08, 1 - x);
          ch = ch + (y - ny);
          y = ny;
        } else if (h.mode === "crop-sw") {
          const nx = clampNum(x + dx, 0, x + w - 0.08);
          w = w + (x - nx);
          x = nx;
          ch = clampNum(ch + dy, 0.08, 1 - y);
        } else if (h.mode === "crop-se") {
          w = clampNum(w + dx, 0.08, 1 - x);
          ch = clampNum(ch + dy, 0.08, 1 - y);
        }
        previewDoc({ ...cur, transform: { ...cur.transform, freeCrop: { x, y, w, h: ch } } });
      } else if (h.mode === "layer-scale" && activeLayer && h.origScale !== undefined) {
        const delta = (dx + dy) * 1.4;
        const nextScale = clampNum(h.origScale + delta, 0.1, 4);
        previewDoc(updateLayer(cur, activeLayer.id, (l) => ({ ...l, scale: nextScale })));
      } else if (h.mode === "layer-rotate" && activeLayer && h.centerX !== undefined && h.centerY !== undefined) {
        const angle = (Math.atan2(e.clientY - h.centerY, e.clientX - h.centerX) * 180) / Math.PI + 90;
        const snapped = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
        previewDoc(updateLayer(cur, activeLayer.id, (l) => ({ ...l, rotation: clampNum(snapped, -180, 180) })));
      }
    };

    const onUp = () => {
      const h = handleDragRef.current;
      handleDragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (h?.mode.startsWith("crop-")) commitLiveIfNeeded("Adjust free crop");
      else if (h?.mode === "layer-scale") commitLiveIfNeeded("Scale layer on canvas");
      else if (h?.mode === "layer-rotate") commitLiveIfNeeded("Rotate layer on canvas");
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleResizeCanvas(width: number, height: number, anchor: Anchor9, bg: string | null) {
    if (!doc) return;
    commitDoc(resizeCanvasWithAnchor(doc, width, height, anchor, bg), `Canvas size (${width}×${height})`);
    setCanvasSizeOpen(false);
    setStatus(`Updated canvas size to ${width} × ${height} px.`);
  }

  const handleGoHome = useCallback(() => {
    void (async () => {
      if (latestCanvasRef.current.doc) {
        await saveCurrentAsSilentDraft(latestCanvasRef.current.doc);
      }
      close();
    })();
  }, [close, saveCurrentAsSilentDraft]);

  useEffect(() => {
    if (!registerClose) return;
    registerClose(handleGoHome);
    return () => registerClose(null);
  }, [handleGoHome, registerClose]);

  function handleOpenFile() {
    picker.current?.click();
  }

  const handleOpenProject = useCallback(async () => {
    if (busy) return;
    if (!desktop) {
      picker.current?.click();
      return;
    }
    const sessionAtStart = canvasSessionRef.current;
    setBusy(true);
    try {
      const result = await openPhotoProject();
      if (result.canceled || canvasSessionRef.current !== sessionAtStart) return;
      await loadProjectContent(result.content, result.name || "project.clphoto", result.path, sessionAtStart);
    } catch (error) {
      if (canvasSessionRef.current === sessionAtStart) {
        setStatus(error instanceof Error ? error.message : "This photo project could not be opened.");
      }
    } finally {
      setBusy(false);
    }
  }, [busy, loadProjectContent]);

  function ensurePaintLayer(current: PhotoDocument): { nextDoc: PhotoDocument; layerId: string } {
    const active = current.layers.find((l) => l.id === current.activeLayerId);
    if (active && active.kind === "paint" && !active.locked && active.visible) {
      return { nextDoc: current, layerId: active.id };
    }
    const existingPaint = [...current.layers].reverse().find((l) => l.kind === "paint" && !l.locked && l.visible);
    if (existingPaint) {
      return { nextDoc: { ...current, activeLayerId: existingPaint.id }, layerId: existingPaint.id };
    }
    const paintCount = current.layers.filter((l) => l.kind === "paint").length + 1;
    const created = createPaintLayer(`Paint ${paintCount}`);
    return {
      nextDoc: { ...current, layers: [...current.layers, created], activeLayerId: created.id },
      layerId: created.id,
    };
  }

  function canvasNormCoords(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: clampNum((event.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clampNum((event.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    };
  }

  function onCanvasPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!doc || event.button !== 0) return;
    const norm = canvasNormCoords(event);

    if (tool === "hand" || spaceHeldRef.current) {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = {
        kind: "pan",
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origPan: { ...pan },
      };
      return;
    }

    if (tool === "zoom") {
      setZoom((z) => clampNum(event.altKey ? z / 1.25 : z * 1.25, 0.25, 4));
      return;
    }

    if (tool === "select") {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind: "select", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startNorm: norm };
      setSelection({ kind: marqueeShape, rect: { x: norm.x, y: norm.y, w: 0, h: 0 } });
      return;
    }

    if (tool === "lasso") {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind: "lasso", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startNorm: norm };
      setSelection({ kind: "lasso", rect: { x: norm.x, y: norm.y, w: 0, h: 0 }, points: [norm] });
      return;
    }

    if (tool === "wand" && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        const { width, height } = canvasRef.current;
        const imgData = ctx.getImageData(0, 0, width, height);
        const seedX = Math.round(norm.x * (width - 1));
        const seedY = Math.round(norm.y * (height - 1));
        const wandSel = magicWandSelect(imgData.data, width, height, seedX, seedY, wandTolerance);
        setSelection(wandSel);
        setStatus(`Magic Wand selected region (tolerance ${wandTolerance})`);
      }
      return;
    }

    if (tool === "fill") {
      void applyPixelToolOp("Paint Bucket Fill", (imgData, w, h) => {
        floodFillImageData(imgData.data, w, h, Math.round(norm.x * (w - 1)), Math.round(norm.y * (h - 1)), hexToRgba(fgColor, 255), fillTolerance, selection);
      });
      return;
    }

    if (tool === "gradient") {
      const layer = createGradientLayer(
        { kind: gradientType, x0: norm.x, y0: norm.y, x1: 1 - norm.x, y1: 1 - norm.y, startColor: fgColor, endColor: bgColor, endTransparent: false },
        `${gradientType === "radial" ? "Radial" : "Linear"} Gradient`,
      );
      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add ${layer.name}`);
      setRightTab("layers");
      return;
    }

    if (tool === "clone") {
      if (event.altKey || !cloneSource) {
        setCloneSource(norm);
        setStatus(`Clone source set (${Math.round(norm.x * 100)}%, ${Math.round(norm.y * 100)}%). Click to stamp.`);
        return;
      }
      const src = cloneSource;
      void applyPixelToolOp("Clone Stamp", (imgData, w, h) => {
        const srcCopy = new Uint8ClampedArray(imgData.data);
        cloneStampPatch(
          srcCopy, imgData.data, w, h,
          Math.round(src.x * (w - 1)), Math.round(src.y * (h - 1)),
          Math.round(norm.x * (w - 1)), Math.round(norm.y * (h - 1)),
          Math.max(4, Math.round((brushSize / 1000) * Math.min(w, h) * 0.5)),
          brushOpacity / 100,
        );
      });
      return;
    }

    if (tool === "heal") {
      void applyPixelToolOp("Spot Heal", (imgData, w, h) => {
        healSpotPatch(
          imgData.data, w, h,
          Math.round(norm.x * (w - 1)), Math.round(norm.y * (h - 1)),
          Math.max(4, Math.round((brushSize / 1000) * Math.min(w, h) * 0.5)),
        );
      });
      return;
    }

    if (tool === "remove") {
      void applyPixelToolOp("Remove Distraction", (imgData, w, h) => {
        removeDistractionPatch(
          imgData.data, w, h,
          Math.round(norm.x * (w - 1)), Math.round(norm.y * (h - 1)),
          Math.max(6, Math.round((brushSize / 1000) * Math.min(w, h) * 0.65)),
        );
      });
      return;
    }

    if (tool === "redeye") {
      void applyPixelToolOp("Red-Eye Removal", (imgData, w, h) => {
        removeRedEyePatch(
          imgData.data, w, h,
          Math.round(norm.x * (w - 1)), Math.round(norm.y * (h - 1)),
          Math.max(4, Math.round((brushSize / 1000) * Math.min(w, h) * 0.5)),
        );
      });
      return;
    }

    if (tool === "eyedropper" && canvasRef.current) {
      const hex = samplePixelHex(canvasRef.current, norm.x, norm.y);
      if (hex) {
        setFgColor(hex);
        setStatus(`Sampled ${hex.toUpperCase()}`);
      }
      return;
    }

    if (tool === "text") {
      const layer = createTextLayer(textDraft.trim() || "Headline", norm.x - 0.5, norm.y - 0.5, fgColor, 64);
      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add text "${layer.name}"`);
      setRightTab("layers");
      setTool("move");
      return;
    }

    if (tool === "shape") {
      const layer = createShapeLayer(shapeVariant, norm.x - 0.5, norm.y - 0.5, fgColor, "#eef2f6");
      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add ${shapeVariant} shape`);
      setRightTab("layers");
      setTool("move");
      return;
    }

    if (tool === "brush" || tool === "eraser") {
      const { nextDoc, layerId } = ensurePaintLayer(doc);
      const stroke: BrushStroke = {
        id: photoUid("st"),
        mode: tool,
        color: fgColor,
        size: brushSize / 1000,
        hardness: brushHardness,
        opacity: brushOpacity,
        points: [norm],
      };
      activeStrokeRef.current = { layerId, stroke };
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { kind: "stroke", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
      previewDoc(nextDoc);
      if (canvasRef.current) {
        renderPhotoDocument(canvasRef.current, nextDoc, { limit: 1400, activeStroke: activeStrokeRef.current });
      }
      return;
    }

    if (tool === "move" && activeLayer && !activeLayer.locked) {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = {
        kind: "move",
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origLayer: { id: activeLayer.id, x: activeLayer.x, y: activeLayer.y },
      };
    }
  }

  function onCanvasPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!doc) return;
    const norm = canvasNormCoords(event);
    if (dims) {
      setCursorInfo({
        x: Math.round(norm.x * dims.width),
        y: Math.round(norm.y * dims.height),
        hex: tool === "eyedropper" && canvasRef.current ? samplePixelHex(canvasRef.current, norm.x, norm.y) ?? undefined : undefined,
      });
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.kind === "pan" && drag.origPan) {
      setPan({
        x: drag.origPan.x + (event.clientX - drag.startX),
        y: drag.origPan.y + (event.clientY - drag.startY),
      });
      return;
    }

    if (drag.kind === "select" && drag.startNorm) {
      const x = Math.min(drag.startNorm.x, norm.x);
      const y = Math.min(drag.startNorm.y, norm.y);
      const w = Math.abs(norm.x - drag.startNorm.x);
      const h = Math.abs(norm.y - drag.startNorm.y);
      setSelection({ kind: marqueeShape, rect: { x, y, w, h } });
      return;
    }

    if (drag.kind === "lasso") {
      setSelection((prev) =>
        prev && prev.kind === "lasso"
          ? { ...prev, points: [...(prev.points ?? []), norm] }
          : { kind: "lasso", rect: { x: norm.x, y: norm.y, w: 0, h: 0 }, points: [norm] },
      );
      return;
    }

    if (drag.kind === "move" && drag.origLayer) {
      const rect = event.currentTarget.getBoundingClientRect();
      const dx = (event.clientX - drag.startX) / Math.max(1, rect.width);
      const dy = (event.clientY - drag.startY) / Math.max(1, rect.height);
      let nx = clampNum(drag.origLayer.x + dx, -1, 1);
      let ny = clampNum(drag.origLayer.y + dy, -1, 1);
      if (snapEnabled) {
        const xTargets = [-0.5, 0, 0.5, ...(doc.guides ?? []).filter((g) => g.axis === "v").map((g) => g.position - 0.5)];
        const yTargets = [-0.5, 0, 0.5, ...(doc.guides ?? []).filter((g) => g.axis === "h").map((g) => g.position - 0.5)];
        nx = snapCoordinate(nx, xTargets, 0.015);
        ny = snapCoordinate(ny, yTargets, 0.015);
      }
      const next = updateLayer(doc, drag.origLayer.id, (l) => ({
        ...l,
        x: nx,
        y: ny,
      }));
      previewDoc(next);
      return;
    }

    if (drag.kind === "stroke" && activeStrokeRef.current) {
      activeStrokeRef.current.stroke.points.push(norm);
      if (canvasRef.current) {
        renderPhotoDocument(canvasRef.current, doc, { limit: 1400, activeStroke: activeStrokeRef.current });
      }
    }
  }

  function onCanvasPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (drag.kind === "move" && liveDoc) {
      commitDoc(liveDoc, `Move ${activeLayer?.name ?? "layer"}`);
      return;
    }

    if (drag.kind === "stroke" && activeStrokeRef.current && doc) {
      const { layerId, stroke } = activeStrokeRef.current;
      activeStrokeRef.current = null;
      const committed = updateLayer(doc, layerId, (l) => ({
        ...l,
        strokes: [...(l.strokes ?? []), stroke],
      }));
      commitDoc(committed, stroke.mode === "eraser" ? "Erase stroke" : "Brush stroke");
    }
  }

  function patchAdjustments(patch: Partial<PhotoAdjustments>, commitLabel?: string) {
    if (!doc) return;
    const next: PhotoDocument = { ...doc, adjustments: { ...doc.adjustments, ...patch } };
    if (commitLabel) commitDoc(next, commitLabel);
    else previewDoc(next);
  }

  function patchTransform(patch: Partial<PhotoDocument["transform"]>, label: string) {
    if (!doc) return;
    commitDoc({ ...doc, transform: { ...doc.transform, ...patch } }, label);
  }

  function patchActiveLayer(patch: Partial<PhotoLayer>, commitLabel?: string) {
    if (!doc || !activeLayer) return;
    const next = updateLayer(doc, activeLayer.id, (l) => ({ ...l, ...patch }));
    if (commitLabel) commitDoc(next, commitLabel);
    else previewDoc(next);
  }

  async function exportImage() {
    if (!doc || busy) return;
    setBusy(true);
    setExportOpen(false);
    const ext = exportFormat === "image/jpeg" ? "jpg" : exportFormat === "image/webp" ? "webp" : "png";
    setStatus(`Exporting ${ext.toUpperCase()}…`);
    try {
      const full = document.createElement("canvas");
      renderPhotoDocument(full, doc, { limit: Infinity });
      const hasCustom = Boolean(exportCustomW || exportCustomH);
      const targetDims = computeExportDimensions(
        full.width,
        full.height,
        hasCustom ? "pixels" : "percent",
        exportCustomW ? Math.max(1, Number(exportCustomW)) : full.width,
        exportCustomH ? Math.max(1, Number(exportCustomH)) : full.height,
        Math.round(exportScale * 100),
        Boolean(exportCustomW && !exportCustomH),
      );
      const output = document.createElement("canvas");
      output.width = targetDims.width;
      output.height = targetDims.height;
      const outCtx = output.getContext("2d");
      if (outCtx) {
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = "high";
        outCtx.drawImage(full, 0, 0, targetDims.width, targetDims.height);
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        output.toBlob(
          (value) => (value ? resolve(value) : reject(new Error("This image is too large to encode."))),
          exportFormat,
          exportFormat === "image/png" ? undefined : exportQuality / 100,
        ),
      );
      const baseName = doc.name.replace(/\.[^.]+$/, "") + "-edited";
      if (desktop) {
        const savedPath = await savePhoto(await blob.arrayBuffer(), baseName, ext);
        setStatus(savedPath ? `Saved to ${savedPath} (${targetDims.width}×${targetDims.height})` : "");
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${baseName}.${ext}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(`Exported ${baseName}.${ext}`);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  const tabOrder: RightTab[] = ["adjust", "layers", "history"];
  const activeTabIndex = tabOrder.indexOf(rightTab);
  function switchRightTab(next: RightTab) {
    if (next === rightTab) return;
    setTabDir(tabOrder.indexOf(next) > tabOrder.indexOf(rightTab) ? "right" : "left");
    setRightTab(next);
  }

  function startInspectorResize(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startW = inspectorWidth;
    setResizingInspector(true);
    const onMove = (e: globalThis.PointerEvent) => {
      const delta = startX - e.clientX;
      setInspectorWidth(clampNum(Math.round(startW + delta), 260, 380));
    };
    const onUp = () => {
      setResizingInspector(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function resetAdjustmentKeys(keys: (keyof PhotoAdjustments)[], label: string) {
    if (!doc) return;
    const next = { ...doc.adjustments };
    for (const k of keys) {
      (next as Record<string, unknown>)[k] = neutralAdjustments[k];
    }
    commitDoc({ ...doc, adjustments: next }, `Reset ${label}`);
  }

  const stageBrushCursor = useMemo(() => {
    if (tool === "brush" || tool === "eraser" || tool === "remove" || tool === "heal") {
      const color = tool === "eraser" ? "#ff9b9b" : tool === "remove" ? "#f5b041" : fgColor;
      return makeBrushCursor(brushSize * zoom, color);
    }
    return undefined;
  }, [tool, brushSize, zoom, fgColor]);

  return (
    <section
      className="photo-workspace"
      aria-label="Photo editor"
      style={{ ["--ps-inspector-width" as string]: `${inspectorWidth}px` }}
      data-busy={busy ? "true" : undefined}
    >
      <input
        type="file"
        accept="image/*,.clphoto"
        className="hidden"
        ref={picker}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void loadImageFile(file, false);
        }}
      />
      <input
        type="file"
        accept="image/*"
        className="hidden"
        ref={layerImagePicker}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void loadImageFile(file, true);
        }}
      />

      {/* Top Studio Header Bar — compact title bar with drag space */}
      <div className="cutlane-top-loading-strip">
        <LoadingBar active={busy} label={status || "Working…"} delayMs={400} compact />
      </div>
      <header className="photo-bar" data-tauri-drag-region>
        <div className="photo-bar-group">
          <button
            className="subtle"
            type="button"
            title="Back to Home"
            onClick={handleGoHome}
          >
            <ArrowLeft size={15} /> Home
          </button>
          <span className="photo-doc-title" title={doc?.name ?? "Cutlane Photo Studio"}>
            {doc ? doc.name : "Cutlane Photo Studio"}
          </span>
          {isDirty && <span className="photo-dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />}
          <div className="photo-open-wrap">
            <button
              className="subtle"
              type="button"
              aria-expanded={openMenuOpen}
              title="Photo menu"
              onClick={() => {
                setExportOpen(false);
                setSendVideoOpen(false);
                setOpenMenuOpen((o) => !o);
              }}
            >
              Menu <ChevronDown size={13} />
            </button>
            {openMenuOpen && (
              <div className="photo-popover photo-main-menu" role="menu" aria-label="Photo menu">
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
                  onClick={() => {
                    setOpenMenuOpen(false);
                    newBlankCanvas();
                  }}
                >
                  <FilePlus2 size={14} /> New blank canvas
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
                  disabled={busy}
                  onClick={() => {
                    setOpenMenuOpen(false);
                    handleOpenFile();
                  }}
                >
                  <ImagePlus size={14} /> Open image (PNG / JPEG / WebP)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
                  disabled={busy}
                  onClick={() => {
                    setOpenMenuOpen(false);
                    void handleOpenProject();
                  }}
                >
                  <FolderOpen size={14} /> Open .clphoto project
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
                  disabled={!doc || busy}
                  onClick={() => {
                    setOpenMenuOpen(false);
                    void saveProject();
                  }}
                >
                  <Save size={14} /> Save project (Ctrl+S)
                </button>
                {onSendToVideo && doc && (
                  <>
                    <div className="photo-menu-sep" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className="subtle"
                      onClick={() => {
                        setOpenMenuOpen(false);
                        handleSendCurrentPhotoToVideo("current");
                      }}
                    >
                      <Film size={14} /> Send to current Video project
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="subtle"
                      onClick={() => {
                        setOpenMenuOpen(false);
                        handleSendCurrentPhotoToVideo("new");
                      }}
                    >
                      <FilePlus2 size={14} /> Send to new Video project
                    </button>
                    {(recentVideoProjects ?? []).slice(0, 4).map((proj) => (
                      <button
                        key={proj.path}
                        type="button"
                        role="menuitem"
                        className="subtle"
                        onClick={() => {
                          setOpenMenuOpen(false);
                          handleSendCurrentPhotoToVideo(proj.path);
                        }}
                      >
                        <FolderOpen size={13} /> Send to {proj.name}
                      </button>
                    ))}
                  </>
                )}
                <div className="photo-menu-sep" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  className={`subtle${showRulers ? " on" : ""}`}
                  onClick={() => {
                    setShowRulers((v) => !v);
                    setOpenMenuOpen(false);
                  }}
                >
                  <Ruler size={14} /> Rulers {showRulers ? "✓" : ""}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`subtle${showGrid ? " on" : ""}`}
                  onClick={() => {
                    setShowGrid((v) => !v);
                    setOpenMenuOpen(false);
                  }}
                >
                  <Grid3x3 size={14} /> Grid {showGrid ? "✓" : ""}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
                  onClick={() => {
                    setOpenMenuOpen(false);
                    setShortcutsOpen(true);
                  }}
                >
                  <HelpCircle size={14} /> Keyboard shortcuts (?)
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="photo-drag-spacer" data-tauri-drag-region />

        <div className="photo-bar-group">
          <SystemMonitorPill mode={systemMonitorMode} />
          <div className="photo-export-wrap">
            <button
              className="primary"
              type="button"
              disabled={!doc || busy}
              aria-expanded={exportOpen}
              onClick={() => {
                setOpenMenuOpen(false);
                setExportOpen((o) => !o);
              }}
            >
              <Download size={15} /> Export
            </button>
            {exportOpen && doc && (
              <div className="photo-export-popover" role="dialog" aria-label="Export photo">
                <label className="field">
                  <span>Format</span>
                  <Select
                    aria-label="Export format"
                    value={exportFormat}
                    onChange={(v) => setExportFormat(v as ExportFormat)}
                  >
                    <option value="image/png">PNG (Lossless + Alpha)</option>
                    <option value="image/jpeg">JPEG (Compact)</option>
                    <option value="image/webp">WebP (Modern Web)</option>
                  </Select>
                </label>
                {exportFormat !== "image/png" && (
                  <label className="photo-adjustment">
                    <span>
                      Quality<output>{exportQuality}%</output>
                    </span>
                    <input
                      type="range"
                      aria-label="Export quality"
                      min={40}
                      max={100}
                      value={exportQuality}
                      onChange={(e) => setExportQuality(+e.currentTarget.value)}
                    />
                  </label>
                )}
                <label className="field">
                  <span>Scale</span>
                  <Select
                    aria-label="Export scale"
                    value={String(exportScale)}
                    onChange={(v) => {
                      setExportScale(Number(v));
                      setExportCustomW("");
                      setExportCustomH("");
                    }}
                  >
                    <option value="0.5">0.5× (Half)</option>
                    <option value="1">1× (Original)</option>
                    <option value="2">2× (HiDPI)</option>
                  </Select>
                </label>
                <div className="photo-inline-row">
                  <label className="field">
                    <span>Width (px)</span>
                    <input
                      type="number"
                      min={1}
                      max={16384}
                      placeholder={dims ? String(Math.round(dims.width * exportScale)) : "Auto"}
                      value={exportCustomW}
                      onChange={(e) => setExportCustomW(e.currentTarget.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Height (px)</span>
                    <input
                      type="number"
                      min={1}
                      max={16384}
                      placeholder={dims ? String(Math.round(dims.height * exportScale)) : "Auto"}
                      value={exportCustomH}
                      onChange={(e) => setExportCustomH(e.currentTarget.value)}
                    />
                  </label>
                </div>
                <button type="button" className="primary wide" onClick={() => void exportImage()}>
                  <Download size={14} /> Save {exportFormat.split("/")[1].toUpperCase()}
                </button>
                <div className="photo-inline-row">
                  <button
                    type="button"
                    className="subtle"
                    onClick={() => {
                      setExportOpen(false);
                      void copyFlattenedToClipboard();
                    }}
                  >
                    <ClipboardCopy size={13} /> Copy
                  </button>
                  <button
                    type="button"
                    className="subtle"
                    onClick={() => {
                      setExportOpen(false);
                      setBatchExportOpen(true);
                    }}
                  >
                    <Layers size={13} /> Batch
                  </button>
                </div>
              </div>
            )}
          </div>
          <WindowCaptionControls onClose={handleGoHome} />
        </div>
      </header>

      {/* Dedicated Active Tool Options Bar (Step 2) */}
      <div className="photo-options-bar" role="region" aria-label="Active tool options">
        <div className="photo-options-content" key={tool}>
          <span className="photo-active-tool-pill" aria-live="polite" title="Currently selected tool">
            {(() => {
              const activeToolObj = tools.find((t) => t.id === tool);
              const ActiveIcon = activeToolObj?.icon ?? MousePointer2;
              return (
                <>
                  <ActiveIcon size={13} />
                  <strong>{activeToolObj?.label ?? tool}</strong>
                  <kbd>{activeToolObj?.key ?? ""}</kbd>
                </>
              );
            })()}
          </span>

          {(tool === "brush" || tool === "eraser") && (
            <>
              <label className="photo-opt">
                <span>Size</span>
                <input
                  type="range"
                  aria-label="Brush size"
                  min={2}
                  max={220}
                  value={brushSize}
                  onChange={(e) => setBrushSize(+e.currentTarget.value)}
                />
                <output>{brushSize}px</output>
              </label>
              <label className="photo-opt">
                <span>Hardness</span>
                <input
                  type="range"
                  aria-label="Brush hardness"
                  min={0}
                  max={100}
                  value={brushHardness}
                  onChange={(e) => setBrushHardness(+e.currentTarget.value)}
                />
                <output>{brushHardness}%</output>
              </label>
              <label className="photo-opt">
                <span>Opacity</span>
                <input
                  type="range"
                  aria-label="Brush opacity"
                  min={5}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(+e.currentTarget.value)}
                />
                <output>{brushOpacity}%</output>
              </label>
            </>
          )}
          {tool === "text" && (
            <label className="photo-opt photo-opt-text">
              <span>Text</span>
              <input
                type="text"
                aria-label="New text content"
                value={textDraft}
                onChange={(e) => setTextDraft(e.currentTarget.value)}
                placeholder="Click canvas to place text"
              />
            </label>
          )}
          {tool === "shape" && (
            <label className="photo-opt">
              <span>Shape</span>
              <Select
                aria-label="Shape type"
                value={shapeVariant}
                onChange={(v) => setShapeVariant(v as ShapeVariant)}
              >
                <option value="rounded">Rounded Rect</option>
                <option value="rect">Rectangle</option>
                <option value="ellipse">Ellipse</option>
                <option value="line">Line</option>
              </Select>
            </label>
          )}
          {tool === "crop" && doc && (
            <>
              <label className="photo-opt">
                <span>Ratio</span>
                <Select
                  aria-label="Crop aspect ratio"
                  value={String(doc.transform.ratio)}
                  onChange={(v) => patchTransform({ ratio: +v }, "Change crop ratio")}
                >
                  <option value="0">Original</option>
                  <option value="1">1:1 Square</option>
                  <option value={String(4 / 5)}>4:5 Portrait</option>
                  <option value={String(9 / 16)}>9:16 Vertical</option>
                  <option value={String(16 / 9)}>16:9 Wide</option>
                  <option value={String(4 / 3)}>4:3 Classic</option>
                </Select>
              </label>
              <label className="photo-opt">
                <span>Straighten</span>
                <input
                  type="range"
                  aria-label="Straighten angle"
                  min={-45}
                  max={45}
                  value={doc.transform.straighten}
                  onChange={(e) => previewDoc({ ...doc, transform: { ...doc.transform, straighten: +e.currentTarget.value } })}
                  onPointerUp={() => commitLiveIfNeeded("Straighten")}
                  onKeyUp={() => commitLiveIfNeeded("Straighten")}
                />
                <output>{doc.transform.straighten}°</output>
              </label>
              {doc.transform.freeCrop ? (
                <button
                  type="button"
                  className="subtle"
                  onClick={() => patchTransform({ freeCrop: undefined }, "Reset free crop")}
                >
                  Reset Crop
                </button>
              ) : (
                <button
                  type="button"
                  className="subtle"
                  onClick={() => patchTransform({ freeCrop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } }, "Enable free crop")}
                >
                  Free Crop Box
                </button>
              )}
            </>
          )}
          {tool === "select" && (
            <>
              <label className="photo-opt">
                <span>Marquee</span>
                <Select aria-label="Marquee shape" value={marqueeShape} onChange={(v) => setMarqueeShape(v as "rect" | "ellipse")}>
                  <option value="rect">Rectangle</option>
                  <option value="ellipse">Ellipse</option>
                </Select>
              </label>
              {selection && (
                <button type="button" className="subtle" onClick={() => setSelection(null)}>Deselect</button>
              )}
            </>
          )}
          {tool === "wand" && (
            <label className="photo-opt">
              <span>Tolerance</span>
              <input type="range" min={1} max={128} value={wandTolerance} onChange={(e) => setWandTolerance(+e.currentTarget.value)} />
              <output>{wandTolerance}</output>
            </label>
          )}
          {tool === "fill" && (
            <label className="photo-opt">
              <span>Tolerance</span>
              <input type="range" min={1} max={128} value={fillTolerance} onChange={(e) => setFillTolerance(+e.currentTarget.value)} />
              <output>{fillTolerance}</output>
            </label>
          )}
          {tool === "gradient" && (
            <label className="photo-opt">
              <span>Type</span>
              <Select aria-label="Gradient type" value={gradientType} onChange={(v) => setGradientType(v as "linear" | "radial")}>
                <option value="linear">Linear</option>
                <option value="radial">Radial</option>
              </Select>
            </label>
          )}
          {(tool === "clone" || tool === "heal" || tool === "remove" || tool === "redeye") && (
            <label className="photo-opt">
              <span>Size</span>
              <input type="range" min={4} max={220} value={brushSize} onChange={(e) => setBrushSize(+e.currentTarget.value)} />
              <output>{brushSize}px</output>
            </label>
          )}
          {tool === "move" && doc && activeLayer && (
            <>
              <label className="photo-opt">
                <span>Scale</span>
                <input
                  type="range"
                  aria-label="Layer scale"
                  min={10}
                  max={300}
                  value={Math.round(activeLayer.scale * 100)}
                  disabled={activeLayer.locked}
                  onChange={(e) => patchActiveLayer({ scale: +e.currentTarget.value / 100 })}
                  onPointerUp={() => commitLiveIfNeeded(`Scale ${activeLayer.name}`)}
                />
                <output>{Math.round(activeLayer.scale * 100)}%</output>
              </label>
              <label className="photo-opt">
                <span>Rotate</span>
                <input
                  type="range"
                  aria-label="Layer rotation"
                  min={-180}
                  max={180}
                  value={Math.round(activeLayer.rotation)}
                  disabled={activeLayer.locked}
                  onChange={(e) => patchActiveLayer({ rotation: +e.currentTarget.value })}
                  onPointerUp={() => commitLiveIfNeeded(`Rotate ${activeLayer.name}`)}
                />
                <output>{Math.round(activeLayer.rotation)}°</output>
              </label>
              <button type="button" className={`icon-button${snapEnabled ? " active" : ""}`} title="Snap to guides & center" aria-pressed={snapEnabled} onClick={() => setSnapEnabled((v) => !v)}>
                <Magnet size={13} />
              </button>
              <button type="button" className="icon-button" title="Align left" onClick={() => alignActiveLayer("left")}><AlignLeft size={13} /></button>
              <button type="button" className="icon-button" title="Align center" onClick={() => alignActiveLayer("centerH")}><AlignCenter size={13} /></button>
              <button type="button" className="icon-button" title="Align right" onClick={() => alignActiveLayer("right")}><AlignRight size={13} /></button>
            </>
          )}
        
        </div>
        <div className="photo-options-right">
          <button
            className="icon-button"
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={!canUndo}
            onClick={() => {
              setLiveDoc(undefined);
              setHistory((h) => (h ? undoHistory(h) : h));
            }}
          >
            <Undo2 size={14} />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            disabled={!canRedo}
            onClick={() => {
              setLiveDoc(undefined);
              setHistory((h) => (h ? redoHistory(h) : h));
            }}
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            className={`subtle${compare ? " on" : ""}`}
            aria-pressed={compare}
            disabled={!doc?.baseImage}
            title="Toggle before/after split (\)"
            onClick={() => setCompare((c) => !c)}
          >
            <Columns2 size={14} /> Compare
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="photo-body">
        {/* Left Vertical Photoshop Tool Rail */}
        <nav className="photo-tool-rail" aria-label="Photo tools">
          {tools.map(({ id, label, key, icon: Icon }, idx) => (
            <span key={id} style={{ display: "contents" }}>
              {(idx === 3 || idx === 6) && <span className="photo-rail-sep" aria-hidden="true" />}
              <button
                type="button"
                className={`photo-tool-btn${tool === id ? " active" : ""}`}
                aria-label={`${label} (${key})`}
                aria-pressed={tool === id}
                title={`${label} (${key})`}
                onClick={() => setTool(id)}
              >
                <Icon size={17} />
              </button>
            </span>
          ))}
          <div className="photo-rail-sep" aria-hidden="true" />
          <label className="photo-color-well" title="Foreground color">
            <input
              type="color"
              aria-label="Foreground color"
              value={fgColor}
              onChange={(e) => setFgColor(e.currentTarget.value)}
            />
            <span style={{ background: fgColor }} />
          </label>
          <label className="photo-color-well" title="Background color (X to swap, D to reset)">
            <input
              type="color"
              aria-label="Background color"
              value={bgColor}
              onChange={(e) => setBgColor(e.currentTarget.value)}
            />
            <span style={{ background: bgColor }} />
          </label>
          <div className="photo-swatches" role="group" aria-label="Quick color swatches">
            {colorSwatches.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`photo-swatch${fgColor.toLowerCase() === hex ? " active" : ""}`}
                style={{ background: hex }}
                aria-label={`Color ${hex}`}
                onClick={() => setFgColor(hex)}
              />
            ))}
          </div>
        </nav>

        {/* Center Checkerboard Viewport */}
        <div
          className={`photo-stage tool-${tool}`}
          style={stageBrushCursor ? { cursor: stageBrushCursor } : undefined}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (!file) return;
            const asLayer = Boolean(doc && event.shiftKey);
            void loadImageFile(file, asLayer);
          }}
          onWheel={(event) => {
            if (!doc || !(event.ctrlKey || event.metaKey)) return;
            event.preventDefault();
            setZoom((z) => clampNum(z * (event.deltaY < 0 ? 1.12 : 0.89), 0.25, 4));
          }}
        >
          {autosaveBanner && (
            <div className="photo-autosave-banner" role="status">
              <span>Recovered draft "{autosaveBanner.name}" from {new Date(autosaveBanner.savedAt).toLocaleTimeString()}.</span>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const payload = autosaveBanner.payload;
                  const name = autosaveBanner.name;
                  setAutosaveBanner(null);
                  void loadProjectContent(payload, name, null, canvasSessionRef.current);
                }}
              >
                Restore
              </button>
              <button
                type="button"
                className="subtle"
                onClick={() => {
                  clearPhotoAutosave();
                  setAutosaveBanner(null);
                }}
              >
                Dismiss
              </button>
            </div>
          )}
          {showRulers && doc && (
            <>
              <div className="photo-ruler-top" aria-hidden="true" title="Click to add horizontal guide" onClick={() => commitDoc({ ...doc, guides: [...(doc.guides ?? []), { id: photoUid("g"), axis: "h", position: 0.5 }] }, "Add horizontal guide")}>
                <span>0</span><span>25%</span><span>50%</span><span>75%</span><span>{dims?.width ?? doc.width}px</span>
              </div>
              <div className="photo-ruler-left" aria-hidden="true" title="Click to add vertical guide" onClick={() => commitDoc({ ...doc, guides: [...(doc.guides ?? []), { id: photoUid("g"), axis: "v", position: 0.5 }] }, "Add vertical guide")}>
                <span>0</span><span>50%</span><span>{dims?.height ?? doc.height}px</span>
              </div>
            </>
          )}
          {doc ? (
            <div
              className="photo-canvas-frame"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              <canvas
                ref={canvasRef}
                className="photo-main-canvas"
                aria-label="Edited photo canvas"
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={onCanvasPointerUp}
                onPointerCancel={onCanvasPointerUp}
                onPointerLeave={() => setCursorInfo(undefined)}
                onDoubleClick={() => {
                  if (activeLayer?.kind === "text" && !activeLayer.locked) {
                    setInlineTextId(activeLayer.id);
                  }
                }}
              />
              {compare && doc.baseImage && (
                <div
                  className="photo-before-overlay"
                  style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                  aria-hidden="true"
                >
                  <canvas ref={beforeCanvasRef} />
                </div>
              )}
              {compare && doc.baseImage && (
                <div className="photo-split-line" style={{ left: `${compareSplit}%` }}>
                  <input
                    type="range"
                    className="photo-split-range"
                    aria-label="Before and after split position"
                    min={0}
                    max={100}
                    value={compareSplit}
                    onChange={(e) => setCompareSplit(+e.currentTarget.value)}
                  />
                </div>
              )}
              {tool === "crop" && (
                <div
                  className="photo-free-crop-box"
                  style={{
                    left: `${(doc.transform.freeCrop?.x ?? 0.08) * 100}%`,
                    top: `${(doc.transform.freeCrop?.y ?? 0.08) * 100}%`,
                    width: `${(doc.transform.freeCrop?.w ?? 0.84) * 100}%`,
                    height: `${(doc.transform.freeCrop?.h ?? 0.84) * 100}%`,
                  }}
                  onPointerDown={(e) => startCanvasHandleDrag(e, "crop-move")}
                >
                  <div className="photo-crop-grid" aria-hidden="true">
                    <span /><span /><span /><span />
                  </div>
                  <div className="photo-crop-handle nw" title="Resize crop" onPointerDown={(e) => startCanvasHandleDrag(e, "crop-nw")} />
                  <div className="photo-crop-handle ne" title="Resize crop" onPointerDown={(e) => startCanvasHandleDrag(e, "crop-ne")} />
                  <div className="photo-crop-handle sw" title="Resize crop" onPointerDown={(e) => startCanvasHandleDrag(e, "crop-sw")} />
                  <div className="photo-crop-handle se" title="Resize crop" onPointerDown={(e) => startCanvasHandleDrag(e, "crop-se")} />
                </div>
              )}
              {tool === "move" && activeLayer && activeLayer.kind !== "background" && !activeLayer.locked && (
                <div
                  className="photo-transform-box"
                  style={{
                    left: `${(0.5 + activeLayer.x) * 100}%`,
                    top: `${(0.5 + activeLayer.y) * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${activeLayer.rotation}deg)`,
                  }}
                >
                  <div
                    className="photo-transform-rotate"
                    title="Drag to rotate (Shift snaps 15°)"
                    onPointerDown={(e) => startCanvasHandleDrag(e, "layer-rotate")}
                  />
                  <div className="photo-transform-handle nw" title="Drag to scale" onPointerDown={(e) => startCanvasHandleDrag(e, "layer-scale")} />
                  <div className="photo-transform-handle ne" title="Drag to scale" onPointerDown={(e) => startCanvasHandleDrag(e, "layer-scale")} />
                  <div className="photo-transform-handle sw" title="Drag to scale" onPointerDown={(e) => startCanvasHandleDrag(e, "layer-scale")} />
                  <div className="photo-transform-handle se" title="Drag to scale" onPointerDown={(e) => startCanvasHandleDrag(e, "layer-scale")} />
                  <button
                    type="button"
                    className="photo-transform-del"
                    title="Delete layer"
                    aria-label="Delete selected layer"
                    onClick={(e) => {
                      e.stopPropagation();
                      commitDoc(removeLayer(doc, activeLayer.id), `Delete ${activeLayer.name}`);
                    }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              )}
              {inlineTextId && activeLayer?.id === inlineTextId && activeLayer.kind === "text" && activeLayer.text && (
                <input
                  type="text"
                  className="photo-inline-canvas-text"
                  aria-label="Edit text directly on canvas"
                  autoFocus
                  value={activeLayer.text.content}
                  style={{
                    left: `${(0.5 + activeLayer.x) * 100}%`,
                    top: `${(0.5 + activeLayer.y) * 100}%`,
                    color: activeLayer.text.color,
                    fontFamily: activeLayer.text.fontFamily,
                  }}
                  onChange={(e) =>
                    patchActiveLayer({ text: { ...activeLayer.text!, content: e.currentTarget.value } })
                  }
                  onBlur={() => {
                    commitLiveIfNeeded("Edit text on canvas");
                    setInlineTextId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") {
                      e.currentTarget.blur();
                    }
                  }}
                />
              )}
              {showGrid && <div className="photo-pixel-grid" aria-hidden="true" />}
              {(doc.guides ?? []).map((g) => (
                <div
                  key={g.id}
                  className={`photo-guide ${g.axis === "h" ? "horizontal" : "vertical"}`}
                  style={g.axis === "h" ? { top: `${g.position * 100}%` } : { left: `${g.position * 100}%` }}
                  title="Double-click to remove guide"
                  onDoubleClick={() =>
                    commitDoc({ ...doc, guides: (doc.guides ?? []).filter((x) => x.id !== g.id) }, "Remove guide")
                  }
                />
              ))}
              {selection && (selection.kind === "rect" || selection.kind === "ellipse") && selection.rect.w > 0 && selection.rect.h > 0 ? (
                <div
                  className={`photo-selection-box${selection.kind === "ellipse" ? " ellipse" : ""}`}
                  style={{
                    left: `${selection.rect.x * 100}%`,
                    top: `${selection.rect.y * 100}%`,
                    width: `${selection.rect.w * 100}%`,
                    height: `${selection.rect.h * 100}%`,
                  }}
                />
              ) : null}
            </div>
          
          ) : (
            <div className="photo-empty-card">
              <ImagePlus size={30} color="var(--ps-accent)" />
              <h2>Start editing a photo</h2>
              <p>Drop a PNG, JPEG, WebP, or .clphoto file anywhere on the canvas, or pick an option below.</p>
              <div className="photo-empty-actions">
                <button type="button" className="primary" onClick={handleOpenFile}>
                  <ImagePlus size={15} /> Open image or project
                </button>
                {desktop && (
                  <button
                    type="button"
                    className="subtle"
                    disabled={busy}
                    onClick={() => void handleOpenProject()}
                  >
                    <FolderOpen size={15} /> Open .clphoto
                  </button>
                )}
                <button type="button" className="subtle" onClick={newBlankCanvas}>
                  <FilePlus2 size={15} /> New canvas
                </button>
              </div>
              <svg className="photo-empty-wave" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,28 C120,54 240,4 360,30 C460,50 540,14 600,26 L600,60 L0,60 Z" />
              </svg>
            </div>
          )}
          {doc && zoom > 1.05 && (
            <NavigatorMinimap
              sourceCanvas={canvasRef.current}
              zoom={zoom}
              pan={pan}
              onPan={setPan}
            />
          )}
        </div>

        {/* Right Docked Studio Inspector (Resizable 260-380px) */}
        <aside className="photo-inspector" aria-label="Photo inspector">
          <div
            className={`photo-inspector-resizer${resizingInspector ? " dragging" : ""}`}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize inspector"
            onPointerDown={startInspectorResize}
          />
          <HistogramChart data={doc ? histogram : undefined} />
          <div className="photo-tabs" role="tablist" aria-label="Inspector panels">
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "adjust"}
              className={rightTab === "adjust" ? "active" : ""}
              onClick={() => switchRightTab("adjust")}
            >
              <SlidersHorizontal size={14} /> Adjust
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "layers"}
              className={rightTab === "layers" ? "active" : ""}
              onClick={() => switchRightTab("layers")}
            >
              <Layers size={14} /> Layers {doc ? `(${doc.layers.length})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "history"}
              className={rightTab === "history" ? "active" : ""}
              onClick={() => switchRightTab("history")}
            >
              <History size={14} /> History
            </button>
            <span
              className="photo-tabs-indicator"
              aria-hidden="true"
              style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
            />
          </div>

          <div className="photo-inspector-scroll">
            <div key={rightTab} className={`photo-tab-panel dir-${tabDir}`}>
            {rightTab === "adjust" && (
              <fieldset disabled={!doc || busy}>
                <div className="photo-inline-row" style={{ marginBottom: 8 }}>
                  <button type="button" className="subtle" onClick={handleAutoEnhance} title="Auto contrast & tone">
                    <Sparkles size={13} /> Auto Enhance
                  </button>
                  <button type="button" className="subtle" onClick={handleAutoWhiteBalance} title="Auto white balance">
                    <Wand2 size={13} /> Auto WB
                  </button>
                </div>
                <div className="photo-inline-row" style={{ marginBottom: 10 }}>
                  <button type="button" className="subtle" onClick={handleSelectSubject} title="1-click foreground subject selection">
                    <Sparkles size={13} /> Select Subject
                  </button>
                  <button type="button" className="subtle" onClick={() => void handleRemoveBackground()} title="Remove background locally">
                    <Scissors size={13} /> Remove BG
                  </button>
                </div>
                <div className="photo-section-label">Looks & Presets</div>
                <div className="photo-presets">
                  {photoPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="photo-preset-chip"
                      onClick={() =>
                        doc &&
                        commitDoc(
                          { ...doc, adjustments: { ...neutralAdjustments, ...preset.patch } },
                          `Preset: ${preset.name}`,
                        )
                      }
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>

                <div className="photo-section-label" style={{ marginTop: 8 }}>Film &amp; Cinema LUTs</div>
                <div className="photo-presets">
                  {PRO_COLOR_LUTS.map((lut) => (
                    <button
                      key={lut.id}
                      type="button"
                      className="photo-preset-chip"
                      onClick={() =>
                        doc &&
                        commitDoc(
                          { ...doc, adjustments: { ...neutralAdjustments, ...lut.patch } },
                          `LUT: ${lut.name}`,
                        )
                      }
                    >
                      {lut.name}
                    </button>
                  ))}
                </div>

                <details open className="photo-group">
                  <summary>
                    <span>Light</span>
                    <button
                      type="button"
                      className="subtle photo-group-reset"
                      disabled={!doc}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        resetAdjustmentKeys(["exposure", "contrast", "highlights", "shadows", "whites", "blacks"], "Light");
                      }}
                    >
                      Reset
                    </button>
                  </summary>
                  {lightSliders.map(({ id, label, min, max }) => (
                    <label className="photo-adjustment" key={id}>
                      <span>
                        {label}
                        <output>{doc ? (doc.adjustments[id] as number) : 0}</output>
                      </span>
                      <input
                        type="range"
                        aria-label={label}
                        min={min}
                        max={max}
                        value={doc ? (doc.adjustments[id] as number) : 0}
                        onChange={(e) => patchAdjustments({ [id]: +e.currentTarget.value })}
                        onDoubleClick={() => doc && commitDoc({ ...doc, adjustments: { ...doc.adjustments, [id]: neutralAdjustments[id] } }, `Reset ${label}`)}
                        onPointerUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                        onKeyUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                      />
                    </label>
                  ))}
                </details>

                <details open className="photo-group">
                  <summary>
                    <span>Color</span>
                    <button
                      type="button"
                      className="subtle photo-group-reset"
                      disabled={!doc}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        resetAdjustmentKeys(["warmth", "tint", "vibrance", "saturation", "hue"], "Color");
                      }}
                    >
                      Reset
                    </button>
                  </summary>
                  {colorSliders.map(({ id, label, min, max }) => (
                    <label className="photo-adjustment" key={id}>
                      <span>
                        {label}
                        <output>{doc ? (doc.adjustments[id] as number) : 0}</output>
                      </span>
                      <input
                        type="range"
                        aria-label={label}
                        min={min}
                        max={max}
                        value={doc ? (doc.adjustments[id] as number) : 0}
                        onChange={(e) => patchAdjustments({ [id]: +e.currentTarget.value })}
                        onDoubleClick={() => doc && commitDoc({ ...doc, adjustments: { ...doc.adjustments, [id]: neutralAdjustments[id] } }, `Reset ${label}`)}
                        onPointerUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                        onKeyUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                      />
                    </label>
                  ))}
                </details>

                <details className="photo-group">
                  <summary>Detail & Effects</summary>
                  {detailSliders.map(({ id, label, min, max }) => (
                    <label className="photo-adjustment" key={id}>
                      <span>
                        {label}
                        <output>{doc ? (doc.adjustments[id] as number) : 0}</output>
                      </span>
                      <input
                        type="range"
                        aria-label={label}
                        min={min}
                        max={max}
                        value={doc ? (doc.adjustments[id] as number) : 0}
                        onChange={(e) => patchAdjustments({ [id]: +e.currentTarget.value })}
                        onDoubleClick={() => doc && commitDoc({ ...doc, adjustments: { ...doc.adjustments, [id]: neutralAdjustments[id] } }, `Reset ${label}`)}
                        onPointerUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                        onKeyUp={() => commitLiveIfNeeded(`Adjust ${label}`)}
                      />
                    </label>
                  ))}
                  <div className="photo-toggle-row">
                    <button
                      type="button"
                      className={`subtle${doc?.adjustments.grayscale ? " on" : ""}`}
                      aria-pressed={Boolean(doc?.adjustments.grayscale)}
                      onClick={() => patchAdjustments({ grayscale: !doc?.adjustments.grayscale }, "Toggle B&W")}
                    >
                      B&amp;W
                    </button>
                    <button
                      type="button"
                      className={`subtle${doc?.adjustments.invert ? " on" : ""}`}
                      aria-pressed={Boolean(doc?.adjustments.invert)}
                      onClick={() => patchAdjustments({ invert: !doc?.adjustments.invert }, "Toggle Invert")}
                    >
                      Invert
                    </button>
                  </div>
                  <div className="photo-section-label" style={{ marginTop: 10 }}>Parametric Filters</div>
                  <div className="photo-presets">
                    {(
                      [
                        ["oil-paint", "Oil Paint"],
                        ["halftone", "Halftone"],
                        ["chromatic", "Chromatic"],
                        ["tilt-shift", "Tilt-Shift"],
                      ] as [ParametricFilterKind, string][]
                    ).map(([kind, label]) => (
                      <button
                        key={kind}
                        type="button"
                        className="photo-preset-chip"
                        onClick={() => void handleParametricFilter(kind, label)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </details>

                <details className="photo-group">
                  <summary>Curves &amp; Levels</summary>
                  <CurvesLevelsControl
                    levels={doc?.adjustments.levels}
                    curves={doc?.adjustments.curves}
                    disabled={!doc || busy}
                    onChangeLevels={(levels) => patchAdjustments({ levels })}
                    onChangeCurves={(curves) => patchAdjustments({ curves })}
                    onCommit={(label) => commitLiveIfNeeded(label)}
                  />
                </details>

                <details className="photo-group">
                  <summary>Transform &amp; Size</summary>
                  <div className="photo-inline-row" style={{ marginBottom: 8 }}>
                    <button type="button" className="subtle" onClick={() => setResizeImageOpen(true)}>
                      <Maximize2 size={13} /> Resize Image
                    </button>
                    <button type="button" className="subtle" onClick={() => setCanvasSizeOpen(true)}>
                      <Crop size={13} /> Canvas Size
                    </button>
                  </div>
                  <div className="photo-transform">
                    <button
                      type="button"
                      title="Rotate left 90°"
                      aria-label="Rotate left"
                      onClick={() => doc && patchTransform({ turns: doc.transform.turns - 1 }, "Rotate left")}
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button
                      type="button"
                      title="Rotate right 90°"
                      aria-label="Rotate right"
                      onClick={() => doc && patchTransform({ turns: doc.transform.turns + 1 }, "Rotate right")}
                    >
                      <RotateCw size={16} />
                    </button>
                    <button
                      type="button"
                      title="Flip horizontally"
                      aria-label="Flip horizontally"
                      aria-pressed={Boolean(doc?.transform.flipX)}
                      onClick={() => doc && patchTransform({ flipX: !doc.transform.flipX }, "Flip horizontal")}
                    >
                      <FlipHorizontal size={16} />
                    </button>
                    <button
                      type="button"
                      title="Flip vertically"
                      aria-label="Flip vertically"
                      aria-pressed={Boolean(doc?.transform.flipY)}
                      onClick={() => doc && patchTransform({ flipY: !doc.transform.flipY }, "Flip vertical")}
                    >
                      <FlipVertical size={16} />
                    </button>
                  </div>
                  <label className="photo-adjustment">
                    <span>Perspective H<output>{doc?.transform.perspectiveX ?? 0}</output></span>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      value={doc?.transform.perspectiveX ?? 0}
                      onChange={(e) => doc && previewDoc({ ...doc, transform: { ...doc.transform, perspectiveX: +e.currentTarget.value } })}
                      onPointerUp={() => commitLiveIfNeeded("Perspective H")}
                    />
                  </label>
                  <label className="photo-adjustment">
                    <span>Perspective V<output>{doc?.transform.perspectiveY ?? 0}</output></span>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      value={doc?.transform.perspectiveY ?? 0}
                      onChange={(e) => doc && previewDoc({ ...doc, transform: { ...doc.transform, perspectiveY: +e.currentTarget.value } })}
                      onPointerUp={() => commitLiveIfNeeded("Perspective V")}
                    />
                  </label>
                </details>

                <button
                  type="button"
                  className="subtle wide"
                  onClick={() =>
                    doc &&
                    commitDoc(
                      { ...doc, adjustments: { ...neutralAdjustments }, transform: { ...neutralTransform } },
                      "Reset adjustments",
                    )
                  }
                >
                  <X size={14} /> Reset all adjustments
                </button>
              </fieldset>
            )}

            {rightTab === "layers" && (
              <fieldset disabled={!doc || busy}>
                <div className="photo-layer-actions" role="group" aria-label="Add layer">
                  <button
                    type="button"
                    className="subtle"
                    title="Add paint layer"
                    onClick={() => {
                      if (!doc) return;
                      const layer = createPaintLayer(`Paint ${doc.layers.filter((l) => l.kind === "paint").length + 1}`);
                      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add ${layer.name}`);
                    }}
                  >
                    <Brush size={13} /> Paint
                  </button>
                  <button
                    type="button"
                    className="subtle"
                    title="Add text layer"
                    onClick={() => {
                      if (!doc) return;
                      const layer = createTextLayer(textDraft.trim() || "Headline", 0, 0, fgColor, 64);
                      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add ${layer.name}`);
                    }}
                  >
                    <Type size={13} /> Text
                  </button>
                  <button
                    type="button"
                    className="subtle"
                    title="Add shape layer"
                    onClick={() => {
                      if (!doc) return;
                      const layer = createShapeLayer(shapeVariant, 0, 0, fgColor, "#eef2f6");
                      commitDoc({ ...doc, layers: [...doc.layers, layer], activeLayerId: layer.id }, `Add ${layer.name}`);
                    }}
                  >
                    <Square size={13} /> Shape
                  </button>
                  <button
                    type="button"
                    className="subtle"
                    title="Import image as layer"
                    onClick={() => layerImagePicker.current?.click()}
                  >
                    <ImagePlus size={13} /> Image
                  </button>
                  <button
                    type="button"
                    className="subtle"
                    title="Add layer group"
                    onClick={() => {
                      if (!doc) return;
                      const grp = createGroupLayer(`Group ${doc.layers.filter((l) => l.kind === "group").length + 1}`);
                      commitDoc({ ...doc, layers: [...doc.layers, grp], activeLayerId: grp.id }, `Add ${grp.name}`);
                    }}
                  >
                    <FolderPlus size={13} /> Group
                  </button>
                </div>
                <div className="photo-inline-row" style={{ marginBottom: 8 }}>
                  <button type="button" className="subtle" title="Merge active layer down" onClick={() => void handleMergeDown()}>
                    <Merge size={13} /> Merge Down
                  </button>
                  <button type="button" className="subtle" title="Flatten all layers" onClick={() => void handleFlattenImage()}>
                    <Layers size={13} /> Flatten
                  </button>
                </div>
                <div style={{ marginBottom: 8 }}>
                  <button
                    type="button"
                    className={`subtle wide${graphicsOpen ? " on" : ""}`}
                    onClick={() => setGraphicsOpen((v) => !v)}
                  >
                    <Sparkles size={13} /> Motion Graphics &amp; Overlays ({PHOTO_MOTION_GRAPHICS.length})
                  </button>
                  {graphicsOpen && (
                    <div className="photo-graphics-drawer">
                      <div className="photo-graphics-cats">
                        {["All", "Frames", "Typography", "Badges", "Gradients", "Social", "Cinematic"].map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            className={`photo-preset-chip${graphicsCategory === cat ? " active" : ""}`}
                            onClick={() => setGraphicsCategory(cat)}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                      <div className="photo-graphics-grid">
                        {PHOTO_MOTION_GRAPHICS.filter((g) => graphicsCategory === "All" || g.category === graphicsCategory).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className="photo-graphic-card"
                            onClick={() => insertPhotoMotionGraphic(preset)}
                          >
                            <span className="photo-graphic-swatch" style={{ background: preset.previewColor }} />
                            <span>{preset.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {activeLayer && (
                  <div className="photo-layer-props">
                    <label className="field">
                      <span>Blend mode</span>
                      <Select
                        aria-label="Layer blend mode"
                        value={activeLayer.blendMode}
                        onChange={(v) => patchActiveLayer({ blendMode: v as BlendMode }, `Blend: ${blendModeLabels[v as BlendMode]}`)}
                      >
                        {(Object.keys(blendModeLabels) as BlendMode[]).map((mode) => (
                          <option key={mode} value={mode}>
                            {blendModeLabels[mode]}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="photo-adjustment">
                      <span>
                        Opacity<output>{activeLayer.opacity}%</output>
                      </span>
                      <input
                        type="range"
                        aria-label="Layer opacity"
                        min={0}
                        max={100}
                        value={activeLayer.opacity}
                        onChange={(e) => patchActiveLayer({ opacity: +e.currentTarget.value })}
                        onPointerUp={() => commitLiveIfNeeded(`Opacity ${activeLayer.name}`)}
                      />
                    </label>
                    {activeLayer.kind === "text" && activeLayer.text && (
                      <div className="photo-subprops">
                        <label className="field">
                          <span>Text content</span>
                          <input
                            type="text"
                            aria-label="Layer text content"
                            value={activeLayer.text.content}
                            onChange={(e) =>
                              patchActiveLayer({
                                text: { ...activeLayer.text!, content: e.currentTarget.value },
                              })
                            }
                            onBlur={() => commitLiveIfNeeded("Edit text layer")}
                          />
                        </label>
                        <label className="photo-adjustment">
                          <span>
                            Font size<output>{activeLayer.text.fontSize}</output>
                          </span>
                          <input
                            type="range"
                            aria-label="Text font size"
                            min={18}
                            max={200}
                            value={activeLayer.text.fontSize}
                            onChange={(e) =>
                              patchActiveLayer({
                                text: { ...activeLayer.text!, fontSize: +e.currentTarget.value },
                              })
                            }
                            onPointerUp={() => commitLiveIfNeeded("Resize text")}
                          />
                        </label>
                        <div className="photo-stacked-fields">
                          <label className="field">
                            <span>Font</span>
                            <Select
                              aria-label="Text font family"
                              value={activeLayer.text.fontFamily}
                              onChange={(v) => patchActiveLayer({ text: { ...activeLayer.text!, fontFamily: v } }, "Change font")}
                            >
                              <option value={'"Segoe UI Variable", "Segoe UI", system-ui, sans-serif'}>Segoe</option>
                              <option value="Inter, system-ui, sans-serif">Sans</option>
                              <option value="Georgia, serif">Serif</option>
                              <option value="'JetBrains Mono', monospace">Mono</option>
                            </Select>
                          </label>
                          <label className="field">
                            <span>Align</span>
                            <Select
                              aria-label="Text alignment"
                              value={activeLayer.text.align}
                              onChange={(v) => patchActiveLayer({ text: { ...activeLayer.text!, align: v as "left" | "center" | "right" } }, "Text align")}
                            >
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </Select>
                          </label>
                        </div>
                        <div className="photo-inline-row">
                          <button
                            type="button"
                            className={`subtle${activeLayer.text.fontWeight === "700" ? " on" : ""}`}
                            onClick={() => patchActiveLayer({ text: { ...activeLayer.text!, fontWeight: activeLayer.text!.fontWeight === "700" ? "400" : "700" } }, "Toggle bold")}
                          >
                            Bold
                          </button>
                          <button
                            type="button"
                            className={`subtle${activeLayer.text.fontWeight === "600" ? " on" : ""}`}
                            onClick={() => patchActiveLayer({ text: { ...activeLayer.text!, fontWeight: activeLayer.text!.fontWeight === "600" ? "400" : "600" } }, "Toggle semibold")}
                          >
                            Semi
                          </button>
                          <button
                            type="button"
                            className={`subtle${activeLayer.text.shadow ? " on" : ""}`}
                            onClick={() => patchActiveLayer({ text: { ...activeLayer.text!, shadow: !activeLayer.text!.shadow } }, "Toggle shadow")}
                          >
                            Shadow
                          </button>
                        </div>
                      </div>
                    )}
                    {activeLayer.kind === "shape" && activeLayer.shape && (
                      <div className="photo-subprops">
                        <label className="photo-adjustment">
                          <span>
                            Stroke width<output>{activeLayer.shape.strokeWidth}px</output>
                          </span>
                          <input
                            type="range"
                            aria-label="Shape stroke width"
                            min={0}
                            max={24}
                            value={activeLayer.shape.strokeWidth}
                            onChange={(e) =>
                              patchActiveLayer({
                                shape: { ...activeLayer.shape!, strokeWidth: +e.currentTarget.value },
                              })
                            }
                            onPointerUp={() => commitLiveIfNeeded("Resize shape stroke")}
                          />
                        </label>
                        <div className="photo-inline-row">
                          <label className="field">
                            <span>Fill</span>
                            <input
                              type="color"
                              value={activeLayer.shape.fill}
                              onChange={(e) => patchActiveLayer({ shape: { ...activeLayer.shape!, fill: e.currentTarget.value } }, "Shape fill")}
                            />
                          </label>
                          <label className="field">
                            <span>Stroke</span>
                            <input
                              type="color"
                              value={activeLayer.shape.stroke}
                              onChange={(e) => patchActiveLayer({ shape: { ...activeLayer.shape!, stroke: e.currentTarget.value } }, "Shape stroke")}
                            />
                          </label>
                        </div>
                      </div>
                    )}
                    {activeLayer.kind !== "background" && (
                      <div className="photo-inline-row" style={{ marginTop: 4 }}>
                        <button
                          type="button"
                          className={`subtle${activeLayer.maskEnabled ? " on" : ""}`}
                          onClick={() => patchActiveLayer({ maskEnabled: !activeLayer.maskEnabled }, "Toggle layer mask")}
                        >
                          {activeLayer.maskEnabled ? "Mask On" : "Add Mask"}
                        </button>
                        {doc && doc.layers.some((g) => g.kind === "group" && g.id !== activeLayer.id) && (
                          <Select
                            aria-label="Assign layer group"
                            value={activeLayer.groupId ?? ""}
                            onChange={(v) => commitDoc(assignLayerToGroup(doc, activeLayer.id, v || undefined), "Assign group")}
                          >
                            <option value="">No group</option>
                            {doc.layers.filter((g) => g.kind === "group" && g.id !== activeLayer.id).map((g) => (
                              <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                          </Select>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <ul className="photo-layer-list" aria-label="Layers stack">
                  {doc &&
                    [...doc.layers].reverse().map((layer) => {
                      const isActive = layer.id === activeLayer?.id;
                      const isBg = layer.kind === "background";
                      return (
                        <li
                          key={layer.id}
                          className={`photo-layer-row${isActive ? " active" : ""}${layer.groupId ? " in-group" : ""}`}
                          draggable={!isBg}
                          onDragStart={() => setDraggingLayerId(layer.id)}
                          onDragOver={(e) => {
                            if (!isBg && draggingLayerId && draggingLayerId !== layer.id) e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!draggingLayerId || draggingLayerId === layer.id || !doc) return;
                            const fromIdx = doc.layers.findIndex((x) => x.id === draggingLayerId);
                            const toIdx = doc.layers.findIndex((x) => x.id === layer.id);
                            setDraggingLayerId(null);
                            if (fromIdx > 0 && toIdx > 0) {
                              commitDoc(moveLayerToIndex(doc, fromIdx, toIdx), "Reorder layer");
                            }
                          }}
                          onDragEnd={() => setDraggingLayerId(null)}
                        >
                          {layer.kind === "group" && (
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={layer.collapsed ? "Expand group" : "Collapse group"}
                              onClick={() => commitDoc(toggleGroupCollapsed(doc, layer.id), "Toggle group")}
                            >
                              {layer.collapsed ? <ChevronRight size={12} /> : <Folder size={12} />}
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                            aria-pressed={layer.visible}
                            onClick={() =>
                              commitDoc(
                                updateLayer(doc, layer.id, (l) => ({ ...l, visible: !l.visible })),
                                `${layer.visible ? "Hide" : "Show"} ${layer.name}`,
                              )
                            }
                          >
                            {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                          </button>

                          {renamingId === layer.id ? (
                            <input
                              type="text"
                              className="photo-layer-rename"
                              aria-label="Rename layer"
                              defaultValue={layer.name}
                              autoFocus
                              onBlur={(e) => {
                                const clean = e.currentTarget.value.trim();
                                setRenamingId(undefined);
                                if (clean && clean !== layer.name) {
                                  commitDoc(updateLayer(doc, layer.id, (l) => ({ ...l, name: clean })), `Rename ${clean}`);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") e.currentTarget.blur();
                                if (e.key === "Escape") setRenamingId(undefined);
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className="photo-layer-select"
                              onClick={() => previewDoc({ ...doc, activeLayerId: layer.id })}
                              onDoubleClick={() => setRenamingId(layer.id)}
                            >
                              <span className="photo-layer-name">{layer.name}</span>
                              <small>{layer.kind} · {layer.opacity}%</small>
                            </button>
                          )}

                          <div className="photo-layer-row-btns">
                            <button
                              type="button"
                              className="icon-button"
                              aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                              onClick={() =>
                                commitDoc(
                                  updateLayer(doc, layer.id, (l) => ({ ...l, locked: !l.locked })),
                                  `${layer.locked ? "Unlock" : "Lock"} ${layer.name}`,
                                )
                              }
                            >
                              {layer.locked ? <Lock size={12} /> : <Unlock size={12} />}
                            </button>
                            {!isBg && (
                              <>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Move ${layer.name} up`}
                                  onClick={() => commitDoc(reorderLayer(doc, layer.id, 1), `Move ${layer.name} up`)}
                                >
                                  <ChevronUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Move ${layer.name} down`}
                                  onClick={() => commitDoc(reorderLayer(doc, layer.id, -1), `Move ${layer.name} down`)}
                                >
                                  <ChevronDown size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Duplicate ${layer.name}`}
                                  onClick={() => commitDoc(duplicateLayer(doc, layer.id), `Duplicate ${layer.name}`)}
                                >
                                  <Copy size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-button"
                                  aria-label={`Delete ${layer.name}`}
                                  onClick={() => commitDoc(removeLayer(doc, layer.id), `Delete ${layer.name}`)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </fieldset>
            )}

            {rightTab === "history" && (
              <div className="photo-history-list" role="list" aria-label="Edit history">
                {history?.entries.map((entry, idx) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="listitem"
                    className={`photo-history-item${idx === history.index ? " active" : ""}${idx > history.index ? " future" : ""}`}
                    onClick={() => {
                      setLiveDoc(undefined);
                      setHistory((h) => (h ? jumpHistory(h, idx) : h));
                    }}
                  >
                    <span>{idx + 1}. {entry.label}</span>
                  </button>
                ))}
                {!history && <p className="minor-copy">Open an image or create a canvas to record edit history.</p>}
              </div>
            )}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Status Bar */}
      <footer className="photo-status">
        <span role="status">{status || (doc ? `${activeLayer?.name ?? "Ready"} · Tool: ${tools.find((t) => t.id === tool)?.label}` : "Open an image or create a blank canvas")}</span>
        <div className="photo-status-meta">
          {cursorInfo && (
            <span>
              X:{cursorInfo.x} Y:{cursorInfo.y}
              {cursorInfo.hex ? ` · ${cursorInfo.hex.toUpperCase()}` : ""}
            </span>
          )}
          {dims && <span>{dims.width} × {dims.height} px</span>}
          <div className="photo-zoom-group" role="group" aria-label="Canvas zoom">
            <button
              type="button"
              className="icon-button"
              aria-label="Zoom out"
              disabled={!doc}
              onClick={() => setZoom((z) => clampNum(z / 1.25, 0.25, 4))}
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              className="subtle photo-zoom-readout"
              title="Reset zoom & pan (Ctrl+0)"
              disabled={!doc}
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Zoom in"
              disabled={!doc}
              onClick={() => setZoom((z) => clampNum(z * 1.25, 0.25, 4))}
            >
              <Plus size={13} />
            </button>
          </div>
        </div>
      </footer>

      {newCanvasOpen && (
        <NewCanvasDialog
          onCreate={handleCreateCustomCanvas}
          onClose={() => setNewCanvasOpen(false)}
        />
      )}
      {resizeImageOpen && doc && (
        <ResizeImageDialog
          currentWidth={doc.width}
          currentHeight={doc.height}
          onApply={handleResizeImage}
          onClose={() => setResizeImageOpen(false)}
        />
      )}
      {canvasSizeOpen && doc && (
        <CanvasSizeDialog
          currentWidth={doc.width}
          currentHeight={doc.height}
          currentBackground={doc.backgroundColor}
          onApply={handleResizeCanvas}
          onClose={() => setCanvasSizeOpen(false)}
        />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {batchExportOpen && <BatchExportDialog onClose={() => setBatchExportOpen(false)} />}
      {alertBar && (
        <CustomAlertBar
          message={alertBar.message}
          tone={alertBar.tone}
          onDismiss={() => setAlertBar(null)}
        />
      )}
      <CustomConfirmModal dialog={confirmModal} onClose={() => setConfirmModal(null)} />
    </section>
  );
}
