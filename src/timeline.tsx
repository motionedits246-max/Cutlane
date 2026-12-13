import {
  Eye,
  EyeOff,
  Headphones,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Type,
  Sparkles,
  Film,
  Volume1,
  Music2,
  ChevronUp,
  ChevronDown,
  Workflow,
  Play,
  Layers,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { mediaUrl } from "./desktop";
import { AudioEnvelopeCurve, VolumeKeyframes } from "./audio-envelope";
import { clipWaveform, type AudioEnvelope, type AudioPoint } from "./audio-mix";
import { trimClipEdge } from "./editor-tools";
import {
  clamp,
  editRange,
  type Marker,
  type EditRange,
  cutPairs,
  transitionAt,
  durationOf,
  endOf,
  roundTime,
  timecode,
  type Asset,
  type Clip,
  type Project,
  type Track,
} from "./model";

export function Wave({ peaks }: { peaks?: number[] }) {
  if (!peaks?.length) return null;
  return (
    <div className="wave" aria-hidden="true">
      {peaks.map((peak, i) => (
        <i key={i} style={{ height: `${Math.max(3, peak * 100)}%` }} />
      ))}
    </div>
  );
}

type Gesture = {
  clip: Clip;
  x: number;
  y: number;
  mode: "move" | "head" | "tail" | "fadeIn" | "fadeOut";
  next: Clip;
  before?: string;
  scroll: number;
  pointer: number;
  moved: boolean;
  grab: number;
  height: number;
  keepSelection: boolean;
};
export type TimelineAudioMode = AudioEnvelope | "draw-gain";

type Props = {
  project: Project;
  current: number;
  selected: ReadonlySet<string>;
  selectedGaps: EditRange[];
  pps: number;
  setPps: (next: number) => void;
  openCompound: (id: string) => void;
  snap: boolean;
  seek: (time: number) => void;
  scrub: (time: number) => void;
  select: (id: string | null, extend?: boolean) => void;
  selectMany: (ids: string[]) => void;
  context: (id: string, x: number, y: number, keyboardOrigin?: HTMLElement) => void;
  change: (old: Clip, next: Clip, before?: string, moving?: boolean) => void;
  toggleTrack: (id: string, key: "muted" | "locked" | "hidden" | "solo") => void;
  reorderTrack: (id: string, direction: number) => void;
  editTrack: (id: string) => void;
  editMarker: (marker: Marker) => void;
  selectTransition: (id: string) => void;
  libraryDragging: boolean;
  selectedTransition: string | null;
  transitionDragging: boolean;
  selectKey: (clip: Clip, time: number) => void;
  audioEnvelope?: TimelineAudioMode;
};
const icons = { text: Type, effect: Sparkles, video: Film, audio: Music2 };

export function Timeline({
  project,
  current,
  selected,
  selectedGaps,
  pps,
  setPps,
  openCompound,
  snap,
  seek,
  scrub,
  select,
  selectMany,
  context,
  change,
  toggleTrack,
  reorderTrack,
  editTrack,
  editMarker,
  selectTransition,
  libraryDragging,
  selectedTransition,
  transitionDragging,
  selectKey,
  audioEnvelope,
}: Props) {
  const range = useMemo(() => editRange(project), [project]);
  const scroller = useRef<HTMLDivElement>(null);
  const rulerHead = useRef<HTMLDivElement>(null);
  const marqueeDrag = useRef<{
    pointer: number;
    x: number;
    y: number;
    extend: boolean;
    moved: boolean;
    baseSelection: string[];
  }>(null);
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number }>();

  function marqueeHits(
    box: { left: number; top: number; width: number; height: number },
    extend: boolean,
    baseSelection: string[],
  ) {
    const ids = new Set(extend ? baseSelection : []);
    const nodes = scroller.current?.querySelectorAll<HTMLElement>("[data-box-clip]");
    for (const node of nodes ?? []) {
      const rect = node.getBoundingClientRect();
      if (rect.left < box.left + box.width && rect.right > box.left && rect.top < box.top + box.height && rect.bottom > box.top)
        ids.add(node.dataset.boxClip!);
    }
    return [...ids];
  }

  function drawMarquee(event: ReactPointerEvent<HTMLElement>, finish = false) {
    const initial = marqueeDrag.current;
    const viewport = scroller.current;
    if (!initial || initial.pointer !== event.pointerId || !viewport) return;
    const dist = Math.hypot(event.clientX - initial.x, event.clientY - initial.y);
    if (!initial.moved && dist >= 4) initial.moved = true;
    const bounds = viewport.getBoundingClientRect();
    const head = rulerHead.current?.getBoundingClientRect();
    const left = bounds.left + viewport.clientLeft;
    const top = bounds.top + viewport.clientTop;
    const right = left + viewport.clientWidth;
    const bottom = top + viewport.clientHeight;
    const minX = Math.min(right, Math.max(left, head?.right ?? left));
    const minY = Math.min(bottom, Math.max(top, head?.bottom ?? top));
    const x0 = clamp(initial.x, minX, right), x1 = clamp(event.clientX, minX, right);
    const y0 = clamp(initial.y, minY, bottom), y1 = clamp(event.clientY, minY, bottom);
    const box = {
      left: Math.min(x0, x1),
      top: Math.min(y0, y1),
      width: Math.abs(x0 - x1),
      height: Math.abs(y0 - y1),
    };
    const hits = () => box.width > 0 && box.height > 0
      ? marqueeHits(box, initial.extend, initial.baseSelection)
      : initial.baseSelection;
    if (!finish) {
      if (initial.moved) {
        setMarquee({ ...box, left: box.left - left + viewport.scrollLeft, top: box.top - top + viewport.scrollTop });
        const nextIds = hits();
        const sameSelection = nextIds.length === selected.size && nextIds.every((id) => selected.has(id));
        if (!sameSelection) selectMany(nextIds);
      }
      return;
    }
    if (initial.moved) {
      selectMany(hits());
    } else {
      if (!initial.extend) select(null);
      seekOn(event);
    }
    marqueeDrag.current = null;
    setMarquee(undefined);
  }
  const ppsRef = useRef(pps);
  ppsRef.current = pps;
  const setPpsRef = useRef(setPps);
  setPpsRef.current = setPps;
  const nextScroll = useRef<number | null>(null);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (nextScroll.current !== null) {
      element.scrollLeft = nextScroll.current;
      nextScroll.current = null;
    }
  }, [pps]);
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    function zoomAt(clientX: number, scaleFactor: number) {
      if (!element) return;
      const curPps = ppsRef.current;
      const next = clamp(curPps * scaleFactor, 0.15, 260);
      if (Math.abs(next - curPps) < 0.0001) return;
      const anchor = Math.max(0, clientX - element.getBoundingClientRect().left - 168);
      const baseScroll = nextScroll.current ?? element.scrollLeft;
      nextScroll.current = ((anchor + baseScroll) / curPps) * next - anchor;
      ppsRef.current = next;
      setPpsRef.current(next);
    }
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      const sensitivity = Math.abs(delta) < 12 ? 0.018 : 0.012;
      zoomAt(event.clientX, Math.exp(-delta * sensitivity));
    }
    let lastGestureScale = 1;
    function gestureStart(event: Event) {
      event.preventDefault();
      lastGestureScale = 1;
    }
    function gestureChange(event: Event) {
      const ge = event as Event & { scale?: number; clientX?: number };
      if (!ge.scale) return;
      event.preventDefault();
      const ratio = ge.scale / lastGestureScale;
      lastGestureScale = ge.scale;
      zoomAt(ge.clientX ?? element!.getBoundingClientRect().left + element!.clientWidth / 2, ratio);
    }
    element.addEventListener("wheel", wheel, { passive: false, capture: true });
    element.addEventListener("gesturestart", gestureStart, { passive: false });
    element.addEventListener("gesturechange", gestureChange, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel, true);
      element.removeEventListener("gesturestart", gestureStart);
      element.removeEventListener("gesturechange", gestureChange);
    };
  }, []);
  const gesture = useRef<Gesture | null>(null);
  const [scroll, setScroll] = useState({ left: 0, width: 1500 });
  const [ghost, setGhost] = useState<{
    clip: Clip;
    x: number;
    y: number;
    height: number;
    before?: string;
    movedLayer: boolean;
  } | null>(null);
  const [snapAt, setSnapAt] = useState<number | null>(null);
  const assets = useMemo(
    () => new Map(project.assets.map((asset) => [asset.id, asset])),
    [project.assets],
  );
  const duration = Math.max(
    30,
    useMemo(() => durationOf(project), [project]) + 8,
  );
  const width = Math.max(0, Math.ceil(duration * pps));
  const tick =
    [1, 2, 5, 10, 30, 60, 120, 300, 600, 1800].find(
      (step) => step * pps >= 54,
    ) ?? 3600;
  const firstTick = Math.max(0, Math.floor(scroll.left / (tick * pps)) - 1);
  const count = Math.min(
    Math.ceil(scroll.width / (tick * pps)) + 4,
    Math.ceil(duration / tick) - firstTick,
  );
  const ticks = Array.from(
    { length: Math.max(0, count) },
    (_, i) => (firstTick + i) * tick,
  );
  const tracks = useMemo(
    () => new Map(project.tracks.map((track) => [track.id, track])),
    [project.tracks],
  );
  const clipsByTrack = new Map<string, Clip[]>();
  const clipsById = useMemo(
    () => new Map(project.clips.map((clip) => [clip.id, clip])),
    [project.clips],
  );
  const joins = useMemo(() => cutPairs(project), [project]);
  for (const clip of project.clips) {
    if (
      gesture.current?.clip.id !== clip.id &&
      (endOf(clip) * pps < scroll.left - 350 ||
        clip.start * pps > scroll.left + scroll.width + 350)
    )
      continue;
    const lane = clipsByTrack.get(clip.trackId);
    if (lane) lane.push(clip);
    else clipsByTrack.set(clip.trackId, [clip]);
  }
  function seekOn(event: ReactPointerEvent<HTMLElement>, audible = false) {
    const root = scroller.current;
    if (!root) return;
    const bounds = root.querySelector(".ruler")?.getBoundingClientRect();
    if (!bounds) return;
    (audible ? scrub : seek)(
      roundTime(
        clamp(
          (event.clientX - bounds.left) / pps,
          0,
          durationOf(project),
        ),
        project.fps,
      ),
    );
  }

  function begin(
    event: ReactPointerEvent<HTMLDivElement>,
    clip: Clip,
    track: Track,
    mode: Gesture["mode"],
  ) {
    event.stopPropagation();
    if (event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      select(clip.id, true);
      return;
    }
    const keepSelection = selected.size > 1 && selected.has(clip.id);
    if (!keepSelection || track.locked) select(clip.id);
    if (track.locked) return;
    const rect = event.currentTarget
      .closest(".timeline-clip")
      ?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      clip,
      x: event.clientX,
      y: event.clientY,
      scroll: scroller.current?.scrollLeft ?? 0,
      mode,
      next: clip,
      pointer: event.pointerId,
      moved: false,
      grab: event.clientX - rect.left,
      height: rect.height,
      keepSelection,
    };
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || event.pointerId !== g.pointer) return;
    const raw =
      (event.clientX - g.x + (scroller.current?.scrollLeft ?? 0) - g.scroll) /
      pps;
    if (
      !g.moved &&
      Math.abs(event.clientX - g.x) + Math.abs(event.clientY - g.y) < 3
    )
      return;
    g.moved = true;
    const original = g.clip;
    const before = g.mode === "tail" ? endOf(original) : original.start;
    let nextTime = before + raw;
    let guide: number | null = null;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const targetId = hit?.closest<HTMLElement>("[data-lane]")?.dataset.lane;
    const target = targetId ? tracks.get(targetId) : undefined;
    const currentLane = tracks.get(original.trackId);
    const proposedTrack =
      g.mode === "move" && target && !target.locked && target.kind === currentLane?.kind
        ? target.id
        : original.trackId;
    if (snap && !event.altKey) {
      const edges = g.mode === "move"
        ? [nextTime, nextTime + original.length]
        : [nextTime];
      const laneEdges = project.clips
        .filter((clip) => clip.id !== original.id && clip.trackId === proposedTrack)
        .flatMap((clip) => [clip.start, endOf(clip)]);
      const guides = [current, 0, ...(project.markers ?? []).map((marker) => marker.at)];
      for (const candidates of [laneEdges, guides]) {
        let closest = 12 / pps;
        let adjustment = 0;
        for (const edge of edges) {
          for (const point of candidates) {
            const distance = point - edge;
            if (Math.abs(distance) < closest) {
              adjustment = distance;
              closest = Math.abs(distance);
              guide = point;
            }
          }
        }
        if (guide !== null) {
          nextTime += adjustment;
          break;
        }
      }
    }
    setSnapAt(guide);
    const delta = guide === null
      ? roundTime(nextTime - before, project.fps)
      : nextTime - before;
    const asset = original.assetId ? assets.get(original.assetId) : undefined;
    let preview: Clip;
    if (g.mode === "move") {
      g.before = hit?.closest<HTMLElement>(
        "[data-insert-track]",
      )?.dataset.insertTrack;
      const overlaps = project.clips.some(
        (clip) =>
          clip.id !== original.id &&
          clip.trackId === proposedTrack &&
          clip.start <
            Math.max(0, original.start + delta) + original.length - 0.001 &&
          endOf(clip) > Math.max(0, original.start + delta) + 0.001,
      );
      if (
        !g.before &&
        currentLane?.kind === "video" &&
        overlaps &&
        (target?.id !== original.trackId || delta !== 0)
      ) {
        g.before = proposedTrack;
      }
      preview = {
        ...original,
        start: Math.max(0, original.start + delta),
        trackId: proposedTrack,
      };
    } else if (g.mode === "fadeIn" || g.mode === "fadeOut") {
      const initial = original[g.mode];
      const length = clamp(roundTime(initial + (g.mode === "fadeIn" ? raw : -raw), project.fps), 0, original.length);
      preview = { ...original, [g.mode]: length };
      setSnapAt(null);
    } else {
      preview = trimClipEdge(original, g.mode, delta, project.fps, asset);
    }
    g.next = preview;
    setGhost({
      clip: preview,
      x: event.clientX - g.grab,
      y: event.clientY - g.height / 2,
      height: g.height,
      before: g.before,
      movedLayer: g.mode === "move",
    });
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    gesture.current = null;
    if (commit && g.moved)
      change(g.clip, g.next, g.before, g.mode === "move");
    else if (commit && g.keepSelection) select(g.clip.id);
    setGhost(null);
    setSnapAt(null);
  }

  function visualClip(clip: Clip, track: Track, floating = false) {
    const asset: Asset | undefined = clip.assetId
      ? assets.get(clip.assetId)
      : undefined;
    const cover = clip.compound?.clips.find(
      (child) => child.assetId && assets.get(child.assetId)?.poster,
    );
    const poster = mediaUrl(
      asset?.poster ?? assets.get(cover?.assetId ?? "")?.poster,
    );
    const tileWidth = clip.length * pps;
    const ICON = clip.compound ? Layers : icons[track.kind];
    const selectedClip = selected.has(clip.id);
    const canEditAudio = selectedClip && !track.locked;
    const hasAudioGraph = asset?.audio && !floating && tileWidth >= 28;
    const drawEnvelope = audioEnvelope === "draw-gain" ? "gain" : audioEnvelope === "pan" ? "pan" : undefined;
    const wave = track.kind === "audio" ? clipWaveform(clip, asset, tileWidth) : undefined;
    return (
      <div
        className={`timeline-clip ${track.kind} ${selected.has(clip.id) ? "selected" : ""} ${floating ? "ghost" : ""} ${clip.compound ? "compound" : ""} ${!floating && ghost?.clip.id === clip.id ? "drag-source" : ""}`}
        style={
          floating && ghost?.movedLayer
            ? {
                position: "fixed",
                left: ghost.x,
                top: ghost.y,
                width: Math.min(window.innerWidth, Math.max(5, tileWidth)),
                height: ghost.height,
              }
            : { left: clip.start * pps, width: Math.max(5, tileWidth) }
        }
        key={floating ? "moving" : clip.id}
        role="button"
        tabIndex={floating ? -1 : 0}
        aria-label={clip.label}
        aria-pressed={selected.has(clip.id)}
        aria-hidden={floating || undefined}
        data-media-clip={!floating && clip.assetId ? clip.id : undefined}
        data-template-slot={!floating && clip.templateSlot ? clip.id : undefined}
        data-empty-slot={!!clip.templateSlot && !clip.assetId || undefined}
        data-box-clip={floating ? undefined : clip.id}
        data-visual-clip={
          track.kind === "video" && !track.locked && !floating
            ? clip.id
            : undefined
        }
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.altKey && clip.compound) {
            event.preventDefault();
            event.stopPropagation();
            openCompound(clip.id);
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            select(clip.id, event.shiftKey || event.ctrlKey);
          }
          if (
            event.key === "ContextMenu" ||
            (event.shiftKey && event.key === "F10")
          ) {
            event.preventDefault();
            event.stopPropagation();
            const bounds = event.currentTarget.getBoundingClientRect();
            context(clip.id, bounds.left + 12, bounds.bottom, event.currentTarget);
          }
        }}
        onDoubleClick={() => {
          if (clip.compound && !floating) openCompound(clip.id);
        }}
        onContextMenu={(event) => {
          if (floating) return;
          event.preventDefault();
          context(clip.id, event.clientX, event.clientY);
        }}
        onPointerDown={(event) => begin(event, clip, track, "move")}
        onPointerMove={move}
        onPointerUp={(event) => finish(event, true)}
        onLostPointerCapture={(event) => finish(event, false)}
      >
        {!track.locked && !floating && (
          <>
            <div
              className="trim-handle start"
              onPointerDown={(event) => begin(event, clip, track, "head")}
            />
            <div
              className="trim-handle end"
              onPointerDown={(event) => begin(event, clip, track, "tail")}
            />
          </>
        )}
        {!track.locked && !floating && (asset?.audio || track.kind === "audio") && tileWidth >= 36 && <>
          <div className="fade-handle fade-in" title={`Drag audio fade in · ${clip.fadeIn.toFixed(2)} s`}
            style={{ left: clamp(clip.fadeIn * pps, 9, tileWidth - 18) }}
            onPointerDown={(event) => begin(event, clip, track, "fadeIn")}><Volume1 size={9} /></div>
          <div className="fade-handle fade-out" title={`Drag audio fade out · ${clip.fadeOut.toFixed(2)} s`}
            style={{ right: clamp(clip.fadeOut * pps, 9, tileWidth - 18) }}
            onPointerDown={(event) => begin(event, clip, track, "fadeOut")}><Volume1 size={9} /></div>
        </>}
        {track.kind === "video" && (clip.zoomIn || clip.visualFadeIn || clip.zoomOut || clip.visualFadeOut) ? (
          <span className="clip-animation-marker" title="Clip animation" aria-label="Clip animation">
            <Play size={10} />
          </span>
        ) : null}
        {track.kind === "video" && poster && (
          <div
            className="filmstrip"
            style={{ backgroundImage: `url("${poster}")` }}
          />
        )}
        <div className="clip-label">
          <ICON size={12} />
          {clip.label}
        </div>
        {(asset?.audio || track.kind === "audio") && (clip.fadeIn > 0 || clip.fadeOut > 0) && tileWidth >= 8 && (() => {
          const fadeInPct = clamp((clip.fadeIn / Math.max(0.001, clip.length)) * 1000, 0, 1000);
          const fadeOutPct = clamp((clip.fadeOut / Math.max(0.001, clip.length)) * 1000, 0, 1000);
          return (
            <svg className="clip-fade-overlay" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
              {fadeInPct > 0 && (
                <>
                  <polygon points={`0,0 ${fadeInPct},0 0,100`} className="clip-fade-shade" />
                  <line x1="0" y1="100" x2={fadeInPct} y2="0" className="clip-fade-line" />
                </>
              )}
              {fadeOutPct > 0 && (
                <>
                  <polygon points={`${1000 - fadeOutPct},0 1000,0 1000,100`} className="clip-fade-shade" />
                  <line x1={1000 - fadeOutPct} y1="0" x2="1000" y2="100" className="clip-fade-line" />
                </>
              )}
            </svg>
          );
        })()}
        {track.kind === "audio" && <Wave peaks={wave} />}
        {hasAudioGraph && audioEnvelope === "gain" && (track.kind === "audio" || selectedClip) &&
          <VolumeKeyframes points={clip.audioAutomation?.gain} length={clip.length} fps={project.fps}
            editable={canEditAudio} seek={(at) => seek(clip.start + at)}
            onChange={(gain) => change(clip, { ...clip, audioAutomation: { ...clip.audioAutomation, gain } })} />}
        {drawEnvelope && (asset?.audio || track.kind === "audio") && !floating && !track.locked && (selectedClip || clip.audioAutomation?.[drawEnvelope]?.length) && tileWidth >= 22 && (() => {
          const isGainEnvelope = drawEnvelope === "gain";
          const rawGainPoints = clip.audioAutomation?.gain ?? [];
          const baseVolume = clamp(clip.volume, 0, 200);
          const baseScalar = isGainEnvelope ? baseVolume / 100 : 1;
          const displayPoints = isGainEnvelope
            ? rawGainPoints.map((point) => ({
                ...point,
                value: Math.max(0, point.value * baseScalar),
              }))
            : clip.audioAutomation?.[drawEnvelope];
          const displayBaseValue = isGainEnvelope ? baseVolume : 0;
          const displayMax = isGainEnvelope ? Math.max(200, Math.round(baseScalar * 200)) : undefined;
          return (
            <AudioEnvelopeCurve
              key={drawEnvelope}
              channel={drawEnvelope}
              points={displayPoints}
              baseValue={displayBaseValue}
              displayMax={displayMax}
              current={current - clip.start}
              length={clip.length}
              fps={project.fps}
              onChange={(nextDisplayPoints) => {
                if (!isGainEnvelope) {
                  change(clip, {
                    ...clip,
                    audioAutomation: { ...clip.audioAutomation, [drawEnvelope]: nextDisplayPoints },
                  });
                  return;
                }
                if (!nextDisplayPoints.length) {
                  change(clip, {
                    ...clip,
                    audioAutomation: { ...clip.audioAutomation, gain: [] },
                  });
                  return;
                }
                const oldVolume = clip.volume;
                const matchOriginalIndex = (pt: AudioPoint) => {
                  const origIdx = rawGainPoints.findIndex((orig) => Math.abs(orig.at - pt.at) <= 1e-6);
                  if (origIdx < 0) return -1;
                  const origDisplay = displayPoints?.[origIdx];
                  return origDisplay && Math.abs(origDisplay.value - pt.value) <= 1e-6 ? origIdx : -1;
                };
                const editedPoints = nextDisplayPoints.filter((pt) => matchOriginalIndex(pt) < 0);
                const maxEditedDisplay = editedPoints.length
                  ? Math.max(...editedPoints.map((pt) => pt.value))
                  : 0;
                let nextVolume = oldVolume;
                if (editedPoints.length && !(oldVolume > 0 && (maxEditedDisplay * 100) / oldVolume <= 200)) {
                  nextVolume = Math.max(100, Math.ceil(maxEditedDisplay / 2));
                }
                const multiplierPoints = nextDisplayPoints.map((pt) => {
                  const origIdx = matchOriginalIndex(pt);
                  if (origIdx >= 0 && nextVolume === oldVolume) {
                    return rawGainPoints[origIdx];
                  }
                  return {
                    ...pt,
                    value: clamp(Math.round((pt.value * 100) / Math.max(1, nextVolume)), 0, 200),
                  };
                });
                change(clip, {
                  ...clip,
                  ...(nextVolume !== oldVolume ? { volume: nextVolume } : {}),
                  audioAutomation: { ...clip.audioAutomation, gain: multiplierPoints },
                });
              }}
            />
          );
        })()}
        {!floating &&
          clip.keys
            .filter((key) => key.at < clip.length)
            .map((key, i) => (
              <button
                key={i}
                className="timeline-key"
                style={{ left: key.at * pps }}
                title={`Seek to keyframe ${timecode(key.at, project.fps)}`}
                aria-label="Seek to keyframe"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  selectKey(clip, key.at);
                }}
              />
            ))}
      </div>
    );
  }

  return (
    <div
      className={`timeline-scroll ${libraryDragging || ghost?.movedLayer ? "show-layer-targets" : ""} ${transitionDragging ? "dropping-transition" : ""}`}
      ref={scroller}
      onPointerMove={(event) => drawMarquee(event)}
      onPointerUp={(event) => drawMarquee(event, true)}
      onLostPointerCapture={(event) => {
        if (event.target !== event.currentTarget || marqueeDrag.current?.pointer !== event.pointerId) return;
        marqueeDrag.current = null;
        setMarquee(undefined);
      }}
      onScroll={(event) =>
        setScroll({
          left: event.currentTarget.scrollLeft,
          width: event.currentTarget.clientWidth,
        })
      }
    >
      <div
        className="timeline-grid"
        style={
          {
            width: width + 168,
            "--tick": `${tick * pps}px`,
          } as React.CSSProperties
        }
      >
        <div className="timeline-row ruler-row">
          <div className="track-head ruler-head" ref={rulerHead}>Tracks</div>
          <div
            className="ruler"
            role="group"
            tabIndex={0}
            aria-label={`Timeline ruler at ${timecode(current, project.fps)}. Use arrow keys to seek.`}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              const step = (event.shiftKey ? 10 : 1) / project.fps;
              const value = event.key === "Home" ? 0 : event.key === "End" ? duration
                : event.key === "ArrowLeft" ? current - step : event.key === "ArrowRight" ? current + step : undefined;
              if (value === undefined) return;
              event.preventDefault();
              event.stopPropagation();
              seek(clamp(value, 0, duration));
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              if (event.button === 0) seekOn(event, true);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                seekOn(event, true);
            }}
          >
            {range && (
              <div
                className="timeline-range"
                style={{
                  left: range.start * pps,
                  width: (range.end - range.start) * pps,
                }}
              />
            )}
            {selectedGaps.map((gap) => <i aria-hidden="true" className="timeline-selected-gap" key={gap.start}
              style={{ left: gap.start * pps, width: (gap.end - gap.start) * pps }} />)}
            {(["rangeIn", "rangeOut"] as const).map(
              (point) =>
                project[point] != null && (
                  <i
                    key={point}
                    className="range-boundary"
                    style={{
                      left: Math.min(project[point]!, duration) * pps,
                    }}
                    title={point === "rangeIn" ? "Range In" : "Range Out"}
                  />
                ),
            )}
            {project.markers?.map((marker) => (
              <button
                type="button"
                key={marker.id}
                className="timeline-marker"
                style={{ left: marker.at * pps, background: marker.color }}
                title={`${marker.name} · double-click or right-click to edit`}
                aria-label={`Marker: ${marker.name}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => seek(marker.at)}
                onDoubleClick={() => editMarker(marker)}
                onContextMenu={(event) => { event.preventDefault(); editMarker(marker); }}
                onKeyDown={(event) => {
                  if (event.key === "F2") {
                    event.stopPropagation();
                    editMarker(marker);
                  }
                }}
              />
            ))}
            {ticks.map((t) => (
              <span key={t} style={{ left: t * pps }}>
                {t >= 3600
                  ? timecode(t, project.fps).slice(0, 8)
                  : timecode(t, project.fps).slice(3, 8)}
              </span>
            ))}
          </div>
        </div>
        {project.tracks.map((track) => {
          const ICON = icons[track.kind];
          return (
            <div key={track.id} className="timeline-row" style={track.height ? { height: clamp(track.height, 28, 140), minHeight: 0 } : undefined}>
              <div
                className={`layer-target ${ghost?.before === track.id ? "drop-target" : ""}`}
                data-insert-track={track.id}
                title="Drop here to create a track above"
              />
              <div
                className={`track-head${track.solo ? " track-solo" : ""}`}
                onContextMenu={(event) => {
                  event.preventDefault();
                  editTrack(track.id);
                }}
              >
                <ICON size={14} />
                <span
                  title={`Double-click to edit ${track.name}`}
                  onDoubleClick={() => editTrack(track.id)}
                >
                  {track.name}
                </span>
                <button
                  title="Move track up"
                  aria-label={`Move ${track.name} up`}
                  onClick={() => reorderTrack(track.id, -1)}
                >
                  <ChevronUp />
                </button>
                <button
                  title="Move track down"
                  aria-label={`Move ${track.name} down`}
                  onClick={() => reorderTrack(track.id, 1)}
                >
                  <ChevronDown />
                </button>
                <button
                  title={track.muted ? "Unmute" : "Mute"}
                  aria-label={track.muted ? "Unmute track" : "Mute track"}
                  onClick={() => toggleTrack(track.id, "muted")}
                >
                  {track.muted ? <VolumeX /> : <Volume2 />}
                </button>
                <button title={track.solo ? "Clear solo" : "Solo track"} aria-label={`Solo ${track.name}`}
                  aria-pressed={!!track.solo} onClick={() => toggleTrack(track.id, "solo")}>
                  <Headphones />
                </button>
                <button
                  title={track.hidden ? "Show" : "Hide"}
                  aria-label={track.hidden ? "Show track" : "Hide track"}
                  onClick={() => toggleTrack(track.id, "hidden")}
                >
                  {track.hidden ? <EyeOff /> : <Eye />}
                </button>
                <button
                  title={track.locked ? "Unlock" : "Lock"}
                  aria-label={track.locked ? "Unlock track" : "Lock track"}
                  onClick={() => toggleTrack(track.id, "locked")}
                >
                  {track.locked ? <Lock /> : <Unlock />}
                </button>
              </div>
              <div
                className={`track-lane ${track.kind} ${track.hidden ? "hidden-track" : ""} ${ghost?.movedLayer && !ghost.before && ghost.clip.trackId === track.id ? "clip-destination" : ""}`}
                data-lane={track.id}
                title="Drag empty space to select multiple clips"
                style={track.height ? { height: "100%" } : undefined}
                onPointerDown={(event) => {
                  if (
                    event.button === 0 &&
                    event.target === event.currentTarget &&
                    !marqueeDrag.current
                  ) {
                    const extend = event.shiftKey || event.ctrlKey || event.metaKey;
                    marqueeDrag.current = {
                      pointer: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                      extend,
                      moved: false,
                      baseSelection: extend ? [...selected] : [],
                    };
                    scroller.current?.setPointerCapture(event.pointerId);
                  }
                }}
              >
                {(clipsByTrack.get(track.id) ?? []).map((clip) =>
                  visualClip(clip, track),
                )}
                {(clipsByTrack.get(track.id) ?? []).map((clip) => {
                  const from = joins.get(clip.id);
                  if (!from) return null;
                  const transition = transitionAt(clip, clipsById.get(from));
                  return (
                    <button
                      type="button"
                      className={`cut-target ${transition ? "has-transition" : ""} ${selectedTransition === clip.id ? "chosen" : ""}`}
                      data-join={clip.id}
                      key={`join-${clip.id}`}
                      title={transition ? "Edit transition" : "Add a transition or drop one here"}
                      aria-label={`Transition into ${clip.label}`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => selectTransition(clip.id)}
                      style={{
                        left:
                          (clip.start + (transition?.centered ? 0 : (transition?.duration ?? 0) / 2)) *
                          pps,
                      }}
                    >
                      {transition ? (
                        <Workflow size={12} />
                      ) : (
                        <span aria-hidden="true">+</span>
                      )}
                    </button>
                  );
                })}
                {ghost?.clip.trackId === track.id &&
                  !ghost.movedLayer &&
                  visualClip(ghost.clip, track, true)}
              </div>
            </div>
          );
        })}
        <div
          className={`new-layer-bottom ${ghost?.before === "bottom" ? "drop-target" : ""}`}
          data-insert-track="bottom"
        >
          <span>Drop here to add a track</span>
        </div>
        {current * pps >= scroll.left - 0.001 && (
          <div className={`playhead ${current === 0 ? "at-start" : ""}`} style={{ left: 168 + Math.max(0, current) * pps }}>
            <span>{timecode(current, project.fps)}</span>
          </div>
        )}
        {snapAt !== null && (
          <div className="snap-guide" style={{ left: 168 + snapAt * pps }} />
        )}
        {marquee && <div className="timeline-marquee" style={marquee} aria-hidden="true" />}
      </div>
      {ghost?.movedLayer &&
        createPortal(
          <div className="clip-drag-overlay">
            {visualClip(ghost.clip, tracks.get(ghost.clip.trackId)!, true)}
          </div>,
          document.body,
        )}
    </div>
  );
}
