import "./photo-editor.css";
import {
  ArrowLeft, Brush, ChevronDown, ChevronUp, Columns2, Copy, Crop, Download,
  Eraser, Eye, EyeOff, FilePlus2, FlipHorizontal, FlipVertical, FolderOpen, Hand, History,
  ImagePlus, Layers, Lock, Minus, MousePointer2, Pipette, Plus, Redo2,
  RotateCcw, RotateCw, Save, SlidersHorizontal, Square, Trash2, Type, Undo2, Unlock,
  X, ZoomIn,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { makeBrushCursor } from "./cursor-themes";
import { desktop, openPhotoProject, savePhoto, savePhotoProject } from "./desktop";
import {
  base64ToBytes, blendModeLabels, clampNum, computeHistogram, createBlankDocument,
  createDocumentFromImage, createHistory, createImageLayer, createImageSource,
  createPaintLayer, createShapeLayer, createTextLayer, duplicateLayer,
  hydratePhotoProject, jumpHistory, neutralAdjustments, neutralTransform,
  parsePhotoProject, PHOTO_PROJECT_EXTENSION, photoDimensions, photoPresets,
  photoUid, pushHistory, redoHistory, removeLayer, renderPhotoDocument,
  reorderLayer, samplePixelHex, serializePhotoProject, undoHistory, updateLayer,
  type BlendMode, type BrushStroke, type HistogramData, type PhotoAdjustments,
  type PhotoDocument, type PhotoHistory, type PhotoImageSource, type PhotoLayer,
  type ShapeVariant,
} from "./photo-engine";
import { Select } from "./select";

type ToolId = "move" | "crop" | "brush" | "eraser" | "eyedropper" | "text" | "shape" | "hand" | "zoom";
type RightTab = "adjust" | "layers" | "history";
type ExportFormat = "image/png" | "image/jpeg" | "image/webp";

const tools: { id: ToolId; label: string; key: string; icon: typeof MousePointer2 }[] = [
  { id: "move", label: "Move / Transform", key: "V", icon: MousePointer2 },
  { id: "crop", label: "Crop & Straighten", key: "C", icon: Crop },
  { id: "brush", label: "Brush", key: "B", icon: Brush },
  { id: "eraser", label: "Eraser", key: "E", icon: Eraser },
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
}: {
  close: () => void;
  registerClose?: (handler: (() => void) | null) => void;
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
  const [inspectorWidth, setInspectorWidth] = useState(296);
  const [resizingInspector, setResizingInspector] = useState(false);
  const [tabDir, setTabDir] = useState<"left" | "right">("right");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("image/png");
  const [exportQuality, setExportQuality] = useState(92);
  const [renamingId, setRenamingId] = useState<string>();

  // Tool options state
  const [fgColor, setFgColor] = useState("#4f8cff");
  const [brushSize, setBrushSize] = useState(28); // px on 1000px base
  const [brushHardness, setBrushHardness] = useState(75);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [shapeVariant, setShapeVariant] = useState<ShapeVariant>("rounded");
  const [textDraft, setTextDraft] = useState("Headline");

  // Active pointer interaction refs
  const activeStrokeRef = useRef<{ layerId: string; stroke: BrushStroke } | null>(null);
  const dragRef = useRef<{
    kind: "pan" | "move" | "stroke";
    pointerId: number;
    startX: number;
    startY: number;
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

  const confirmDiscardIfDirty = useCallback((actionLabel: string) => {
    if (!latestCanvasRef.current.isDirty) return true;
    return window.confirm(`You have unsaved Photo Studio changes. Discard them and ${actionLabel}?`);
  }, []);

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
      if (mod || event.altKey) return;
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
  }, [activeLayer, commitDoc, doc, saveProject]);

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
    if (doc && !confirmDiscardIfDirty("start a new canvas")) return;
    canvasSessionRef.current += 1;
    const fresh = createBlankDocument(1600, 1000, "Untitled canvas");
    setLiveDoc(undefined);
    setHistory(createHistory(fresh, "New blank canvas"));
    setSavedDoc(fresh);
    setProjectPath(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCompare(false);
    setTool("brush");
    setStatus("Created 1600 × 1000 transparent canvas.");
  }

  const handleGoHome = useCallback(() => {
    if (!confirmDiscardIfDirty("return Home")) return;
    close();
  }, [close, confirmDiscardIfDirty]);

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

    if (drag.kind === "move" && drag.origLayer) {
      const rect = event.currentTarget.getBoundingClientRect();
      const dx = (event.clientX - drag.startX) / Math.max(1, rect.width);
      const dy = (event.clientY - drag.startY) / Math.max(1, rect.height);
      const next = updateLayer(doc, drag.origLayer.id, (l) => ({
        ...l,
        x: clampNum(drag.origLayer!.x + dx, -1, 1),
        y: clampNum(drag.origLayer!.y + dy, -1, 1),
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
      const output = document.createElement("canvas");
      renderPhotoDocument(output, doc, { limit: Infinity });
      const blob = await new Promise<Blob>((resolve, reject) =>
        output.toBlob(
          (value) => (value ? resolve(value) : reject(new Error("This image is too large to encode."))),
          exportFormat,
          exportFormat === "image/png" ? undefined : exportQuality / 100,
        ),
      );
      const baseName = doc.name.replace(/\.[^.]+$/, "") + "-edited";
      if (desktop && exportFormat === "image/png") {
        const savedPath = await savePhoto(await blob.arrayBuffer(), baseName);
        setStatus(savedPath ? `Saved to ${savedPath}` : "");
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
    if (tool === "brush" || tool === "eraser") {
      return makeBrushCursor(brushSize * zoom, tool === "eraser" ? "#ff9b9b" : fgColor);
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

      {/* Top Studio Header Bar — 3 clean groups (Step 2) */}
      <header className="photo-bar">
        {/* Left: Home, File Name, Unsaved Dot */}
        <div className="photo-bar-group">
          <button
            className="subtle"
            type="button"
            title="Back to Home"
            onClick={handleGoHome}
          >
            <ArrowLeft size={15} /> Home
          </button>
          <span className="photo-bar-sep" aria-hidden="true" />
          <span className="photo-doc-title" title={doc?.name ?? "Cutlane Photo Studio"}>
            {doc ? doc.name : "Cutlane Photo Studio"}
          </span>
          {isDirty && <span className="photo-dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />}
        </div>

        {/* Middle: Undo, Redo, Zoom, Compare */}
        <div className="photo-bar-center">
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
            <Undo2 size={15} />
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
            <Redo2 size={15} />
          </button>
          <div className="photo-zoom-group" role="group" aria-label="Canvas zoom">
            <button
              type="button"
              className="icon-button"
              aria-label="Zoom out"
              disabled={!doc}
              onClick={() => setZoom((z) => clampNum(z / 1.25, 0.25, 4))}
            >
              <Minus size={14} />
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
              <Plus size={14} />
            </button>
          </div>
          <button
            type="button"
            className={`subtle${compare ? " on" : ""}`}
            aria-pressed={compare}
            disabled={!doc?.baseImage}
            title="Toggle before/after split (\)"
            onClick={() => setCompare((c) => !c)}
          >
            <Columns2 size={15} /> Compare
          </button>
        </div>

        {/* Right: New, single Open menu, Save, primary Export */}
        <div className="photo-bar-group">
          <button
            className="subtle"
            type="button"
            title="New blank canvas"
            onClick={newBlankCanvas}
          >
            <FilePlus2 size={15} /> New
          </button>
          <div className="photo-open-wrap">
            <button
              className="subtle"
              type="button"
              disabled={busy}
              aria-expanded={openMenuOpen}
              title="Open image or .clphoto project"
              onClick={() => {
                setExportOpen(false);
                setOpenMenuOpen((o) => !o);
              }}
            >
              <FolderOpen size={15} /> Open <ChevronDown size={13} />
            </button>
            {openMenuOpen && (
              <div className="photo-popover" role="menu" aria-label="Open menu">
                <button
                  type="button"
                  role="menuitem"
                  className="subtle"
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
                  onClick={() => {
                    setOpenMenuOpen(false);
                    void handleOpenProject();
                  }}
                >
                  <FolderOpen size={14} /> Open .clphoto project
                </button>
              </div>
            )}
          </div>
          <button
            className="subtle"
            type="button"
            disabled={!doc || busy}
            title="Save photo project (.clphoto) (Ctrl+S)"
            onClick={() => void saveProject()}
          >
            <Save size={15} /> Save
          </button>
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
                <button type="button" className="primary wide" onClick={() => void exportImage()}>
                  <Download size={14} /> Save {exportFormat.split("/")[1].toUpperCase()}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Dedicated Active Tool Options Bar (Step 2) */}
      <div className="photo-options-bar" role="region" aria-label="Active tool options">
        <div className="photo-options-content" key={tool}>
          <span className="photo-options-label">{tools.find((t) => t.id === tool)?.label ?? tool}</span>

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
            </>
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
            </>
          )}
        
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
                <div className="photo-crop-grid" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              )}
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
                </details>

                <details className="photo-group">
                  <summary>Transform</summary>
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
                        <li key={layer.id} className={`photo-layer-row${isActive ? " active" : ""}`}>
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
        </div>
      </footer>
    </section>
  );
}
