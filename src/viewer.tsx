import { titleImageUrl } from "./title-photo-fill";
import { compatibilityPreview } from "./preview-compatibility";
import { MotionPath } from "./motion-path";
import { resolveTrackMatte } from "./frame-reader";
import { fadeCurve } from "./audio-samples";
import { socialSafeZones } from "./safe-zones";
import { barHeight } from "./letterbox";
import { effectStyleUsesAudio } from "./effect-styles";
import { ScenePreview } from "./scene-preview";
import { frameType } from "./frame-effects";
import { previewRatio, scaledPreview, useScaledPicture } from "./preview-quality";
import { useFramePreview } from "./frame-preview";
import presetEffects from "./preset-effects.json";
import { ParticlePreview, particleFields } from "./preset-particles";
import { GlowFilters, glowLayers } from "./preset-glow";
import { MatteFilters, matteLayers } from "./preset-matte";
import { PrintFilters, printFor } from "./preset-print";
import { FringeFilters, fringeLayers, fringeFor } from "./preset-fringe";
import { SilhouetteFilters, silhouetteFor } from "./preset-silhouette";
import { ProgramPreview } from "./preset-program-preview";
import { cutProgram, effectProgram, programCutWeight, programUsesAudio, type ProgramAudio } from "./preset-programs";
import { audioAt, audioStrength, previewDucking } from "./timeline-signal";
import { applyPreviewStrip, previewStrip, releasePreviewStrip, roleOf } from "./audio-mix";
import { CutAudio } from "./transition-audio";
import { useLumaCut } from "./luma-cut-preview";
import { titleFont, revealText, staggerAlpha, titleAxes, titleFocus, titleMaskStyle, titleStyle } from "./preset-text";
import { titleAnimation, titleMotionMask, titleMotionStyle, typedTitle } from "./title-motion";
import { TitlePreview } from "./title-preview";
import { complexTitle } from "./rich-title";
import { titleTiming } from "./title-timing";
import { geometryFor, geometryAudio, SpatialFilters } from "./spatial-effect";
import { cutEdit, cutScene, cutField, cutGrade, cutMask, cutVisual, fieldOpacity, gradeOpacity, mixWeights, slideOffset, smoothstep, transformPose } from "./preset-cut-preview";
import { paintChroma, sampleFrameColor } from "./chroma";
import { activeGrades, GradeEffects } from "./grade";
import { MoveDiagonal2, Pipette } from "lucide-react";
import { maskAlphaAt, previewMatte } from "./mask";
import { MaskHandles, type MaskEdit } from "./mask-handles";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useId,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import { mediaUrl } from "./desktop";
import {
  animationScale,
  effects,
  renderClips,
  looks,
  opacityAt,
  poseAt,
  preserveTransformScope,
  clamp,
  type CutTransition,
  type Asset,
  type Clip,
  type Project,
  type RenderClip,
} from "./model";

type LibraryEffect = { css: string; overlay?: string; pulse?: number[] };
const libraryEffects: Record<string, LibraryEffect> = presetEffects;
function effectFilter(id: string, offset: number) {
  const record = libraryEffects[id];
  if (record?.pulse) {
    const [gain, hz, phase] = record.pulse;
    return `brightness(${1 + gain * Math.sin(2 * Math.PI * hz * offset + phase)})`;
  }
  return record?.css ?? effects.find((item) => item.id === id)?.css;
}
const effectBackground = (ids: string[]) => ids.map((id) => libraryEffects[id]?.overlay).filter(Boolean).reverse().join(",");
const spatialLayers = (ids: string[], time: number, audio?: ProgramAudio) => ids.flatMap((id, index) => {
  const field = geometryFor(id);
  return field ? [{ field,id:`${id}-${index}`,time,strength:audioStrength(geometryAudio(id),audio) }] : [];
});
const spatialUrl = (prefix: string, id: string, index: number) =>
  geometryFor(id) ? `url("#${prefix}-${id}-${index}")` : undefined;

function basicAdjustmentFilters(clip: Clip, tintId?: string) {
  return [
    clip.exposure ? `brightness(${1 + clip.exposure * .005})` : undefined,
    clip.contrast ? `contrast(${1 + clip.contrast * .008})` : undefined,
    clip.saturation ? `saturate(${1 + clip.saturation * .01})` : undefined,
    clip.tint && tintId ? `url("#${tintId}-basic-tint")` : undefined,
    clip.temperature ? `sepia(${Math.abs(clip.temperature) * .002}) hue-rotate(${clip.temperature < 0 ? 170 : 0}deg)` : undefined,
  ];
}

function BasicTint({ id, tint }: { id: string; tint?: number }) {
  if (!tint) return null;
  return (
    <svg width="0" height="0" aria-hidden="true" className="filter-defs">
      <filter id={`${id}-basic-tint`} colorInterpolationFilters="sRGB">
        <feComponentTransfer><feFuncG type="linear" slope={1 - clamp(tint, -100, 100) * .002} /></feComponentTransfer>
      </filter>
    </svg>
  );
}

function OverlayEffect({ clip, time, width, height, fps, audio, bypassGrade }: {
  clip: Clip; time: number; width: number; height: number; fps: number; audio?: ProgramAudio; bypassGrade?: boolean;
}) {
  const id = useId();
  const grades = useMemo(() => bypassGrade ? [] : activeGrades(clip), [clip.grades, bypassGrade]);
  const glows = useMemo(() => glowLayers(clip.effects), [clip.effects]);
  const mattes = useMemo(() => matteLayers(clip.effects), [clip.effects]);
  const particles = useMemo(() => particleFields(clip.effects), [clip.effects]);
  const programs = clip.effects.flatMap((effect) => {
    const id = effectProgram(effect);
    return id ? [{ id }] : [];
  });
  const filter = [
    grades.length ? `url("#${id}-grade")` : undefined,
    ...clip.effects.flatMap((effect, index) => [
      glows.some((glow) => glow.index === index) ? `url("#${id}-${index}")` : effectFilter(effect, time),
      spatialUrl(id,effect,index),
      silhouetteFor(effect) ? `url("#${id}-silhouette-${index}")` : undefined,
      fringeFor(effect) ? `url("#${id}-fringe-${index}")` : undefined,
      printFor(effect) ? `url("#${id}-print-${index}")` : undefined,
      mattes.some((matte) => matte.index === index) ? `url("#${id}-matte-${index}")` : undefined,
    ]),
    looks.find((look) => look.id === clip.look)?.css,
    ...(!bypassGrade ? basicAdjustmentFilters(clip, id) : []),
  ].filter(Boolean).join(" ");
  const background = effectBackground(clip.effects);
  if (!filter && !background && !particles.length && !programs.length) return null;
  return <>
    {grades.length > 0 && <GradeEffects grades={grades} id={`${id}-grade`} />}
    {!bypassGrade && <BasicTint id={id} tint={clip.tint} />}
    <GlowFilters layers={glows} prefix={id} time={time} />
    <SilhouetteFilters effects={clip.effects} prefix={id} time={time} />
    <FringeFilters layers={fringeLayers(clip.effects,id)} />
    <PrintFilters effects={clip.effects} prefix={id} />
    <MatteFilters layers={mattes} prefix={id} ratio={width / height} />
    <SpatialFilters layers={spatialLayers(clip.effects,time,audio)} prefix={id} />
    <div className="viewer-effect" style={{ backdropFilter: filter || undefined, background: background || undefined }} />
    <ParticlePreview fields={particles} time={time} width={width} height={height} />
    <ProgramPreview programs={programs} time={Math.max(0, time - clip.start)} fps={fps} width={width} height={height} audio={audio} />
  </>;
}

export type ViewerZoom = "fit" | "fill" | "100" | "200";
export type ViewerGuide = "off" | "grid" | "title" | "social" | "shorts" | "reels" | "tiktok";
const viewerSafeZones: Partial<Record<ViewerGuide, string>> = Object.fromEntries(
  Object.entries(socialSafeZones).map(([id, zone]) => [id, `${zone.top}% ${zone.right}% ${zone.bottom}% ${zone.left}%`]),
);
export type ViewerBackground = "black" | "checker" | "color";

type Props = {
  project: Project;
  time: number;
  playing: boolean;
  playbackRate: number;
  scrubbing?: boolean;
  quality: string;
  zoom: ViewerZoom;
  guide: ViewerGuide;
  background: ViewerBackground;
  backgroundColor: string;
  sampleLook?: string;
  selected?: string | null;
  maskEdit?: MaskEdit;
  motionPath?: Clip;
  textDraft?: { id: string; value: string };
  compatibilitySources?: ReadonlySet<string>;
  onPreviewError?: (asset: Asset, path: string) => void;
  onSelect: (id: string) => void;
  onMove: (id: string, change: Partial<Clip>) => void;
  bypassGrade?: boolean;
  pointPicker?: { clipId: string; choose: (x: number, y: number) => void; cancel: () => void };
  colorPicker?: { clipId: string; choose: (color: string) => void; cancel: () => void };
};

const canvasArrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

function Stream({
  clip,
  asset,
  offset,
  playing,
  playbackRate,
  scrubbing,
  audible,
  visible,
  transition,
  audioTail,
  outgoingCut,
  sampleLook,
  width,
  height,
  fps,
  audio,
  splitAudio,
  matteAsset,
  trackMatte,
  projectAssets,
  reducedMotion,
  quality,
  hitKey,
  focused,
  sampling,
  bypassGrade,
  mixLeft,
  mixRight,
  smoothAudio,
  compatibilityCopy,
  onPreviewError,
}: {
  clip: Clip;
  width: number;
  height: number;
  fps: number;
  audio?: ProgramAudio;
  splitAudio?: boolean;
  matteAsset?: Asset;
  trackMatte?: RenderClip;
  projectAssets: Asset[];
  reducedMotion?:boolean;
  quality: string;
  asset: Asset;
  offset: number;
  playing: boolean;
  playbackRate: number;
  scrubbing?: boolean;
  audible: boolean;
  visible: boolean;
  transition?: CutTransition;
  audioTail?: number;
  outgoingCut?: CutTransition;
  sampleLook?: string;
  hitKey: string;
  focused: boolean;
  sampling: boolean;
  bypassGrade?: boolean;
  mixLeft: number;
  mixRight: number;
  smoothAudio: boolean;
  compatibilityCopy?: string;
  onPreviewError?: (asset: Asset, path: string) => void;
}) {
  const media = useRef<HTMLMediaElement | null>(null);
  const attachMedia = useCallback((element: HTMLMediaElement | null) => {
    if (media.current && media.current !== element) releasePreviewStrip(media.current);
    media.current = element;
  }, []);
  const image = useRef<HTMLImageElement>(null);
  const keyedSurface = useRef<HTMLCanvasElement>(null);
  const key = visible && !sampling ? clip.chromaKey : undefined;
  const qualityRatio = previewRatio(quality);
  const targetSize = Math.round(Math.max(width, height) * qualityRatio);
  const previewSize = scaledPreview(quality) || quality === "Full" ? targetSize : playing ? 540 : 960;
  const [chromaReady, setChromaReady] = useState(false);
  const previousOffset = useRef(offset);
  const filterId = useId();
  const glowId = useId();
  const glows = useMemo(() => glowLayers(clip.effects), [clip.effects]);
  const mattes = useMemo(() => matteLayers(clip.effects), [clip.effects]);
  const particles = useMemo(() => particleFields(clip.effects), [clip.effects]);
  const glowFilters = !sampling && glows.length ? <GlowFilters layers={glows} prefix={glowId} time={Math.max(0,offset)} /> : null;
  const grades = useMemo(
    () => (bypassGrade ? [] : activeGrades(clip)),
    [clip.grades, bypassGrade],
  );
  const [cors, setCors] = useState(true);
  const tintFilter = !bypassGrade && !sampling && clip.tint ? (
    <BasicTint id={filterId} tint={clip.tint} />
  ) : null;
  const gradeFilter = grades.length ? (
    <GradeEffects grades={grades} id={filterId} />
  ) : null;
  const local = clamp(offset, 0, clip.length);
  const freeze = cutEdit(outgoingCut?.kind) === "freeze"
    ? Math.min(outgoingCut!.duration,Math.max(0,clip.length-1/fps)) : 0;
  const freezeAt = clip.length - freeze;
  const frozen = freeze > 0 && offset >= freezeAt;
  const holding = !splitAudio && (offset < 0 || offset >= clip.length) || frozen;
  const moving = playing && playbackRate > 0 && !holding;
  const mediaRate = clamp(clip.rate * Math.abs(playbackRate), 0.0625, 16);
  const pose = poseAt(clip, local);
  const scale = pose.scale * animationScale(clip, local);
  const progress = transition
    ? clamp(offset / transition.duration + (transition.centered ? 0.5 : 0), 0, 1)
    : 1;
  const dissolve = transition?.kind === "dissolve";
  const cut = cutVisual(transition?.kind);
  const previousKey = transition && hitKey.slice(0,hitKey.lastIndexOf("/") + 1) + transition.from;
  const lumaMask = useLumaCut(!sampling && cut?.mode === "luma" ? cut : undefined,previousKey,progress,width,height,{
    url:mediaUrl(matteAsset?.path),kind:matteAsset?.kind,duration:transition?.duration,
    text:transition?.matteText,shape:transition?.matteShape,
  });
  const exit = cutVisual(outgoingCut?.kind);
  const shift = cut?.mode === "slide" ? slideOffset(cut, progress) : [0, 0];
  const exitP = outgoingCut
    ? clamp((offset - clip.length) / outgoingCut.duration + (outgoingCut.centered ? .5 : 1), 0, 1)
    : 0;
  const fields = !sampling && visible
    ? [cutField(cut, progress, false, audio), cutField(exit, exitP, true, audio)].filter((entry) => entry !== undefined)
    : [];
  const fieldLayers = fields.flatMap(({ id, time, strength, camera, cameraId, surface, progress }, index) => {
    const field = id ? geometryFor(id) : undefined;
    return [
      ...(field ? [{ field, id: `cut-field-${id}-${index}`, time, strength }] : []),
      ...(camera ? [{ field: camera, id: `cut-camera-${cameraId}-${index}`, time: 0, strength }] : []),
      ...(surface ? [{
        field: surface, id: `cut-face-${transition?.kind ?? "none"}-${outgoingCut?.kind ?? "none"}-${index}`, time: progress, strength: 1,
      }] : []),
    ];
  });
  const blurs = fields.flatMap(({ blur, strength }, index) => {
    if (!blur) return [];
    const band = Math.ceil(strength * 3) / 3;
    return [{
      id: `${filterId}-cut-blur-${index}`,
      x: Math.max(1, Math.round(blur[0] * height * band / 1080)) / (width * Math.sqrt(3)),
      y: Math.max(1, Math.round(blur[1] * height * band / 1080)) / (height * Math.sqrt(3)),
    }];
  });
  const cutFringe = fields.flatMap(({ id, strength }, index) => {
    const fringe = id && fringeFor(id);
    return fringe ? [{ id:`${filterId}-cut-fringe-${index}`,fringe,strength }] : [];
  });
  const cutPrint = fields.flatMap((field,index) => {
    const print = field.print && printFor(field.print);
    return print ? [{ id:`${filterId}-cut-print-${index}`,print,strength:field.strength }] : [];
  });
  const mix = !sampling && visible
    ? [mixWeights(cut,progress), mixWeights(exit,exitP,true)].filter((item)=>item !== undefined) : [];
  const deformation = !sampling && visible
    ? <>
      <SpatialFilters layers={[...spatialLayers(clip.effects, local,audio), ...fieldLayers]} prefix={filterId} />
      <SilhouetteFilters effects={clip.effects} prefix={filterId} time={local} />
      <FringeFilters layers={[...fringeLayers(clip.effects,filterId), ...cutFringe]} />
      <PrintFilters effects={clip.effects} prefix={filterId} extras={cutPrint} />
      <MatteFilters layers={mattes} prefix={filterId} ratio={width / height} />
    </>
    : null;
  const exiting = exit?.mode === "slide" && exit.push ? slideOffset(exit, exitP, true) : [0, 0];
  const [, inX, inY, inAngle, inLeft, inTop, inAlpha] = transformPose(cut, progress);
  const [, outX, outY, outAngle, outLeft, outTop, outAlpha] = transformPose(exit, exitP, true);
  const blendAt = cut?.mode === "dip" ? (1 + cut.hold) / 2 : 0;
  const alpha =
    opacityAt(clip, local, dissolve && !transition?.centered) * inAlpha * outAlpha *
    (dissolve ? progress : cut?.mode === "dip" ? clamp((progress - blendAt) / (1 - blendAt), 0, 1)
      : cut?.mode === "blend" ? cut.curve === "smooth" ? smoothstep(progress) : progress
      : cut?.mode === "grade" ? gradeOpacity(cut, progress)
      : cut?.mode === "field" ? fieldOpacity(cut, progress) : 1);
  const transitionGrades = !sampling && visible
    ? [cutGrade(cut, progress), cutGrade(exit, exitP)].filter((entry) => entry !== undefined)
    : [];
  const transitionFilters = transitionGrades.length || blurs.length || mix.length ? (
    <svg width="0" height="0" aria-hidden="true" className="filter-defs">
      <defs>{mix.map(([r,g,b],index)=><filter key={`mix-${index}`} id={`${filterId}-cut-mix-${index}`} colorInterpolationFilters="sRGB">
        <feComponentTransfer>
          <feFuncR type="linear" slope={r} /><feFuncG type="linear" slope={g} /><feFuncB type="linear" slope={b} />
        </feComponentTransfer>
      </filter>)}{transitionGrades.map(({ saturation, channels }, index) => (
        <filter key={index} id={`${filterId}-cut-${index}`} colorInterpolationFilters="sRGB">
          {saturation !== 1 && <feColorMatrix type="saturate" values={String(saturation)} />}
          <feComponentTransfer>
            <feFuncR type="table" tableValues={channels[0]} />
            <feFuncG type="table" tableValues={channels[1]} />
            <feFuncB type="table" tableValues={channels[2]} />
          </feComponentTransfer>
      </filter>
      ))}
      {blurs.map(({ id, x, y }) => <filter key={id} id={id} x="0" y="0" width="1" height="1"
        filterUnits="objectBoundingBox" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={`${x} ${y}`} edgeMode="duplicate" />
      </filter>)}</defs>
    </svg>
  ) : null;
  const dip = cut?.mode === "dip" && visible && !sampling && progress < 1
    ? <div className="viewer-effect" style={{ background: `#${cut.color}`, opacity: Math.min(1, progress / (1 - blendAt)) }} />
    : null;
  const crop = clip.crop ?? 0;
  const wipe = (1 - progress) * 100;
  const top = transition?.kind === "wipe-up" ? Math.max(crop, wipe) : crop;
  const right = transition?.kind === "wipe" ? Math.max(crop, wipe) : crop;
  const bottom = transition?.kind === "wipe-down" ? Math.max(crop, wipe) : crop;
  const left = transition?.kind === "wipe-left" ? Math.max(crop, wipe) : crop;
  const diagonal = progress * 200;
  const shape = transition?.kind === "diagonal"
    ? progress < 0.5
      ? `polygon(0 0, ${diagonal}% 0, 0 ${diagonal}%)`
      : `polygon(0 0, 100% 0, 100% ${diagonal - 100}%, ${diagonal - 100}% 100%, 0 100%)`
    : transition?.kind === "iris" ? `ellipse(${progress * 70.71}% ${progress * 70.71}% at center)`
    : transition?.kind === "box" ? `inset(${wipe / 2}%)`
    : transition?.kind === "barn" ? `inset(0 ${wipe / 2}%)`
    : undefined;
  const matte =
    visible && !sampling && clip.masks?.length
      ? previewMatte(
          clip.masks,
          local,
          width,
          height,
          quality === "Full" ? 384 : playing ? 192 : 320,
        )
      : undefined;

  const previewCopy = quality === "Optimized" ? asset.optimized ?? asset.proxy
    : quality === "Auto" || scaledPreview(quality) ? asset.proxy ?? asset.optimized
    : quality === "Proxy" ? asset.proxy : undefined;
  const previewPath = compatibilityCopy || (!sampling && !key && previewCopy) || asset.path;
  const url = mediaUrl(previewPath);
  function mediaError() {
    setCors(false);
    onPreviewError?.(asset, previewPath);
  }
  const filters = [
    looks.find((look) => look.id === (sampleLook ?? clip.look))?.css,
    ...basicAdjustmentFilters(clip, !sampling && !bypassGrade ? filterId : undefined),
    ...clip.effects.flatMap((id, index) => [
      glows.some((glow) => glow.index === index) ? `url("#${glowId}-${index}")` : effectFilter(id, local),
      spatialUrl(filterId,id,index),
      silhouetteFor(id) ? `url("#${filterId}-silhouette-${index}")` : undefined,
      fringeFor(id) ? `url("#${filterId}-fringe-${index}")` : undefined,
      printFor(id) ? `url("#${filterId}-print-${index}")` : undefined,
      mattes.some((matte) => matte.index === index) ? `url("#${filterId}-matte-${index}")` : undefined,
    ]),
    grades.length ? `url("#${filterId}")` : undefined,
    ...transitionGrades.map((_, index) => `url("#${filterId}-cut-${index}")`),
    ...fieldLayers.map(({ id }) => `url("#${filterId}-${id}")`),
    ...blurs.map(({ id }) => `url("#${id}")`),
    ...cutPrint.map(({ id }) => `url("#${id}")`),
    ...cutFringe.map(({ id }) => `url("#${id}")`),
    ...mix.map((_,index) => `url("#${filterId}-cut-mix-${index}")`),
  ]
    .filter(Boolean)
    .join(" ");

  function synchronize(force = false) {
    const element = media.current;
    if (!element || !url || !Number.isFinite(element.duration)) return;
    const pictureTime = frozen ? Math.max(0, freezeAt-1/fps) : local;
    const sourceTime = splitAudio && !frozen ? offset : Math.max(0, Math.min(pictureTime, clip.length - (offset >= clip.length ? 1 / 120 : 0)));
    const desired = Math.min(
      Math.max(0, element.duration - 0.001),
      Math.max(0, clip.source + sourceTime * clip.rate),
    );
    const drift = Math.abs(element.currentTime - desired);
    if (force || drift > (moving && !scrubbing ? 0.26 : 0.008)) {
      if (!element.seeking || force || drift > 0.6)
        element.currentTime = desired;
    }
    if (element.playbackRate !== mediaRate) element.playbackRate = mediaRate;
    const protection = smoothAudio ? Math.min(.005, clip.length / 4) : 0;
    const fadeIn = Math.max(protection, clip.fadeIn, transition?.centered ? 0 : transition?.duration ?? 0);
    const fadeOut = Math.max(protection, clip.fadeOut, audioTail ?? 0);
    const gain = splitAudio ? 1 : Math.min(
      1,
      fadeIn > 0 ? fadeCurve(offset / fadeIn, clip.audioFadeCurve) : 1,
      fadeOut > 0 ? fadeCurve((clip.length - offset) / fadeOut, clip.audioFadeCurve) : 1,
    );
    const level = holding ? 0 : clamp((clip.volume / 100) * gain, 0, 2);
    applyPreviewStrip(element, level * mixLeft, level * mixRight, asset.audio, clip.audioStrip?.channel);
    if (moving && element.paused) void element.play().catch(() => {});
    if (!moving && !element.paused) element.pause();
  }

  useEffect(() => {
    const previous = previousOffset.current;
    const wasHolding = !splitAudio && (previous < 0 || previous >= clip.length) || freeze > 0 && previous >= freezeAt;
    synchronize(holding !== wasHolding || offset + 0.012 < previous);
    previousOffset.current = offset;
  });
  useEffect(() => {
    const canvas = keyedSurface.current;
    const source = image.current ?? media.current;
    if (!key || !canvas || !(source instanceof HTMLImageElement || source instanceof HTMLVideoElement))
      return;
    const element = source;
    function paint() {
      if (element instanceof HTMLVideoElement && element.readyState < 2) return;
      if (element instanceof HTMLImageElement && !element.complete) return;
      try {
        paintChroma(canvas!, element, key!, previewSize);
        setChromaReady(true);
      } catch {
        // A video reloading after a seek can temporarily have no readable frame.
        setChromaReady(false);
      }
    }
    paint();
    if (element instanceof HTMLImageElement) {
      element.addEventListener("load", paint);
      return () => element.removeEventListener("load", paint);
    }
    let frame = 0;
    const draw = () => {
      paint();
      frame = element.requestVideoFrameCallback(draw);
    };
    if (typeof element.requestVideoFrameCallback === "function")
      frame = element.requestVideoFrameCallback(draw);
    for (const name of ["loadeddata", "seeked", "timeupdate"])
      element.addEventListener(name, paint);
    return () => {
      if (frame) element.cancelVideoFrameCallback(frame);
      for (const name of ["loadeddata", "seeked", "timeupdate"])
        element.removeEventListener(name, paint);
    };
  }, [key, url, previewSize]);

  const rasterActive = visible && !sampling && asset.kind !== "audio" &&
    (clip.fit === "blur" || !!clip.sourceCrop || !!clip.cornerPin?.length || clip.effects.some(frameType) || !!clip.motions?.length || (!!clip.shutterAngle && !!clip.keys.length));
  const cell = clip.layoutCell;
  const cellWidth = cell?.width ?? 100, cellHeight = cell?.height ?? 100;
  const frameWidth = Math.max(2, Math.round(width * cellWidth / 100));
  const frameHeight = Math.max(2, Math.round(height * cellHeight / 100));
  const raster = useFramePreview(asset,projectAssets,clip,frozen ? Math.max(0,freezeAt-1/fps) : local,
    rasterActive,frameWidth,frameHeight,fps,playing,audio,reducedMotion,
    scaledPreview(quality) || quality === "Full" ? targetSize : 480, trackMatte);
  const reducedPicture = useScaledPicture(media, image,
    scaledPreview(quality) && visible && !sampling && !key && !rasterActive && asset.kind !== "audio",
    qualityRatio, frameWidth, frameHeight, url);
  const transitionMask = !sampling && cut?.mode === "mask" && transition && progress < 1
    ? cutMask(transition.kind, cut, progress)
    : undefined;
  const images = [clip.cornerPin?.length && raster.ready ? undefined : matte, transitionMask, lumaMask].filter(Boolean).map((url) => `url("${url}")`);
  const plane = !sampling && clip.plane;
  const tilt = plane ? ` perspective(max(${plane.perspective}cqh, calc(${cellWidth * .95}cqw + ${cellHeight * .95 + Math.max(0, plane.depth)}cqh)))` +
    ` translateZ(${plane.depth}cqh) rotateY(${plane.yaw}deg) rotateX(${plane.pitch}deg)` : "";
  const style = {
    ...(cell ? { left: `${cell.x}%`, top: `${cell.y}%`, width: `${cellWidth}%`, height: `${cellHeight}%` } : {}),
    transformOrigin: clip.anchor ? `${50 + clip.anchor.x}% ${50 + clip.anchor.y}%` : undefined,
    transform: `translate(${100 / cellWidth * (pose.x + shift[0] + exiting[0] + inLeft + outLeft)}%, ${100 / cellHeight * (pose.y + shift[1] + exiting[1] + inTop + outTop)}%) rotate(${pose.rotation + inAngle + outAngle}deg) scale(${inX * outX * (scale / 100) * (clip.flipX ? -1 : 1)},${inY * outY * (scale / 100) * (clip.flipY ? -1 : 1)})${tilt}`,
    clipPath: sampling ? undefined : shape ??
      ((top || right || bottom || left) ? `inset(${top}% ${right}% ${bottom}% ${left}%)` : undefined),
    opacity: sampling ? 1 : alpha * (cut?.mode === "luma" && !lumaMask ? progress : 1),
    mixBlendMode: sampling ? undefined : cut?.mode === "mix" && progress < 1 ? "plus-lighter" as const : clip.blendMode,
    maskImage: images.length ? images.join(", ") : undefined,
    maskSize: images.length ? "100% 100%" : undefined,
    maskComposite: images.length > 1 ? "intersect" : undefined,
    filter: !sampling && filters ? filters : undefined,
    objectFit: clip.fit === "stretch" ? "fill" as const : clip.fit === "blur" ? "contain" as const : clip.fit,
    visibility: visible ? ("visible" as const) : ("hidden" as const),
  };
  const background = !sampling && visible && effectBackground(clip.effects);
  const effectOverlay = background
    ? <div className="viewer-effect" style={{ ...style, filter: undefined, background }} />
    : null;
  const particleOverlay = visible && !sampling && particles.length
    ? <ParticlePreview fields={particles} width={width} height={height} time={local} style={{ ...style, filter: undefined }} />
    : null;
  const programs = visible && !sampling ? clip.effects.flatMap((effect) => {
    const id = effectProgram(effect);
    return id ? [{ id }] : [];
  }) : [];
  const cutGraphic = visible && !sampling ? cutProgram(transition?.kind) : undefined;
  const programOverlay = <>
    <ProgramPreview programs={programs} time={local} fps={fps} width={width} height={height}
      audio={audio} style={{ ...style, filter: undefined }} />
    {cutGraphic && <ProgramPreview programs={[{ id: cutGraphic, weight: programCutWeight(progress) }]}
      time={progress * (transition?.duration ?? 0)} fps={fps} width={width} height={height} audio={audio} />}
  </>;
  const visibleKey = key && chromaReady;
  const sourceStyle = (visibleKey || raster.ready || reducedPicture.ready) ? { ...style, visibility: "hidden" as const } : style;
  const rasterOutput = rasterActive && <canvas
    ref={raster.surface}
    className={`viewer-layer ${focused ? "viewer-selected" : ""}`}
    style={raster.ready ? style : { ...style, visibility: "hidden" }}
    data-view-key={raster.ready ? hitKey : undefined}
    aria-label="Frame effect preview"
  />;
  const scaledOutput = scaledPreview(quality) && visible && !sampling && !key && !rasterActive && asset.kind !== "audio" &&
    <canvas ref={reducedPicture.output} className={`viewer-layer ${focused ? "viewer-selected" : ""}`}
      style={reducedPicture.ready ? style : { ...style, visibility: "hidden" }}
      data-view-key={reducedPicture.ready ? hitKey : undefined} aria-label={`${quality} resolution preview`} />;
  const keyedOutput = key && (
    <canvas
      ref={keyedSurface}
      className={`viewer-layer ${focused ? "viewer-selected" : ""}`}
      style={chromaReady && !raster.ready ? style : { ...style, visibility: "hidden" }}
      data-view-key={chromaReady && !raster.ready ? hitKey : undefined}
      aria-label="Chroma key preview"
    />
  );
  if (asset.kind === "image")
    return visible ? (
      <>
        {gradeFilter}{tintFilter}
        {transitionFilters}
        {glowFilters}
        {deformation}
        {dip}
        <img
          className={`viewer-layer ${focused ? "viewer-selected" : ""}`}
          data-view-key={visibleKey || raster.ready || reducedPicture.ready ? undefined : hitKey}
          data-chroma-source={sampling || undefined}
          ref={image}
          draggable={false}
          src={url}
          crossOrigin={cors ? "anonymous" : undefined}
          onError={() => setCors(false)}
          style={sourceStyle}
          alt=""
        />
        {keyedOutput}
        {rasterOutput}{scaledOutput}
        {effectOverlay}
        {particleOverlay}
        {programOverlay}
      </>
    ) : null;
  if (asset.kind === "audio")
    return audible ? (
      <audio
        src={url}
        crossOrigin={cors ? "anonymous" : undefined}
        onError={mediaError}
        preload="auto"
        ref={attachMedia}
        onLoadedMetadata={() => synchronize(true)}
      />
    ) : null;
  if (!visible && !audible) return null;
  return (
    <>
      {gradeFilter}{tintFilter}
      {transitionFilters}
      {glowFilters}
      {deformation}
      {dip}
      <video
        className={`viewer-layer ${focused ? "viewer-selected" : ""}`}
        data-view-key={visible && !visibleKey && !raster.ready ? hitKey : undefined}
        data-chroma-source={sampling || undefined}
        draggable={false}
        src={url}
        crossOrigin={cors ? "anonymous" : undefined}
        onError={mediaError}
        style={sourceStyle}
        muted={!audible}
        playsInline
        preload="auto"
        ref={attachMedia}
        onLoadedMetadata={() => synchronize(true)}
      />
      {keyedOutput}
        {rasterOutput}{scaledOutput}
      {effectOverlay}
      {particleOverlay}
      {programOverlay}
    </>
  );
}

export function Viewer({
  project,
  time,
  playing,
  playbackRate,
  scrubbing,
  quality,
  zoom,
  guide,
  background,
  backgroundColor,
  sampleLook,
  selected,
  maskEdit,
  motionPath,
  textDraft,
  onSelect,
  onMove,
  compatibilitySources,
  onPreviewError,
  bypassGrade,
  colorPicker,
  pointPicker,
}: Props) {
  const entries = useMemo(() => renderClips(project), [project]);
  const duckGain = previewDucking(project, entries, time);
  const signal = entries.some(({ clip, track, from, to, cut, outgoingCut }) => {
    if (track.hidden || time < from || time >= to) return false;
    const driven = [cut, outgoingCut].some((item) => {
      const visual = cutVisual(item?.kind);
      return visual?.mode === "field" && !!visual.audio;
    });
    return driven || clip.effects.some((id) => programUsesAudio(effectProgram(id)) || geometryAudio(id) || effectStyleUsesAudio(id))
      || programUsesAudio(cutProgram(cut?.kind));
  }) ? audioAt(project, entries, time) : undefined;
  const assets = useMemo(
    () => new Map(project.assets.map((asset) => [asset.id, asset])),
    [project.assets],
  );
  const [draft, setDraft] = useState<{
    key: string;
    x?: number;
    y?: number;
    fontSize?: number;
    scale?: number;
  }>();
  const [sampleError, setSampleError] = useState("");
  const picking = !!colorPicker;
  const pickingPoint = !!pointPicker;
  const viewerSurface = useRef<HTMLDivElement>(null);
  const [pickerPosition, setPickerPosition] = useState({ x: .5, y: .5 });
  const [showPickerPosition, setShowPickerPosition] = useState(false);
  useEffect(() => {
    if (picking || pickingPoint) {
      setSampleError("");
      setPickerPosition({ x: .5, y: .5 });
      setShowPickerPosition(false);
      viewerSurface.current?.focus({ preventScroll: true });
    }
  }, [picking, pickingPoint]);
  const gesture = useRef<{
    key: string;
    id: string;
    pointer: number;
    x: number;
    y: number;
    bounds: DOMRect;
    pose: { x: number; y: number };
    resize?: { x: number; y: number; radius: number; size: number; property: "fontSize" | "scale" };
    last?: Partial<Clip>;
  } | null>(null);
  const visibleEntries = new Map(
    entries
      .filter((entry) => (time >= entry.from && time < entry.to || !entry.track.muted && entry.audioWindow
         && time >= entry.audioWindow.from && time < entry.audioWindow.to) &&
        (!colorPicker || entry.clip.id === colorPicker.clipId) && (!pointPicker || entry.clip.id === pointPicker.clipId))
      .map((entry) => [entry.key, entry]),
  );


  function selectPoint(viewer: HTMLDivElement, x: number, y: number) {
    if (pointPicker) {
      pointPicker.choose((x - .5) * 100, (y - .5) * 100);
      return;
    }
    const bounds = viewer.getBoundingClientRect();
    const source = viewer.querySelector<HTMLImageElement | HTMLVideoElement>("[data-chroma-source]");
    try {
      const color = source && sampleFrameColor(source, viewer, bounds.left + x * bounds.width, bounds.top + y * bounds.height);
      if (color) colorPicker?.choose(color);
      else setSampleError("Move to the visible clip once the frame loads.");
    } catch {
      setSampleError("Could not read this frame. Try another frame or use the color picker.");
    }
  }

  function onCanvasKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const delta = canvasArrows[event.key];
    const stop = () => { event.preventDefault(); event.stopPropagation(); };
    if (colorPicker || pointPicker) {
      if (event.key === "Escape") {
        stop();
        (colorPicker ?? pointPicker)?.cancel();
      } else if (event.key === "Enter") {
        stop();
        selectPoint(event.currentTarget, pickerPosition.x, pickerPosition.y);
      } else if (delta) {
        stop();
        const step = event.shiftKey ? .05 : .01;
        setPickerPosition(({ x, y }) => ({ x: clamp(x + step * delta[0], .001, .999), y: clamp(y + step * delta[1], .001, .999) }));
        setShowPickerPosition(true);
      }
      return;
    }
    if (!delta || playing || maskEdit?.draw) return;
    const entry = [...visibleEntries.values()].find((item) => item.owner === selected && item.clip.id === selected
      && !item.groups.length && !item.track.locked && !item.track.hidden && ["video", "text"].includes(item.track.kind)
      && time >= item.from && time < item.to);
    if (!entry) return;
    const step = event.shiftKey ? 10 : 1;
    const pose = poseAt(entry.clip, time - entry.clip.start);
    stop();
    onMove(entry.owner, { x: clamp(pose.x + step * delta[0], -150, 150), y: clamp(pose.y + step * delta[1], -150, 150) });
  }

  function resizeTitle(event: KeyboardEvent<HTMLButtonElement>, entry: RenderClip) {
    const delta = canvasArrows[event.key];
    if (!delta || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const step = (delta[0] - delta[1]) * (event.shiftKey ? 1 : .25);
    const visual = entry.clip.textVisual;
    if (visual?.svg || visual?.lottie || visual?.animation?.id === "vector-shape") {
      onMove(entry.owner, { scale: clamp(entry.clip.scale + step * 4, 5, 400) });
    } else {
      onMove(entry.owner, { fontSize: clamp(entry.clip.fontSize + step, 1, 30) });
    }
  }

  function startMove(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    if (colorPicker || pointPicker) {
      event.preventDefault();
      selectPoint(event.currentTarget, x, y);
      return;
    }
    if (maskEdit?.draw) return;
    const handle =
      event.target instanceof Element
        ? event.target.closest("[data-title-resize]")
        : null;
    if (handle) {
      const title = handle.closest<HTMLElement>("[data-view-key]");
      const entry = title && visibleEntries.get(title.dataset.viewKey ?? "");
      if (!entry || entry.track.locked || entry.groups.length) return;
      const rect = title!.getBoundingClientRect();
      const x = rect.left + rect.width / 2,
        y = rect.top + rect.height / 2;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = {
        key: entry.key,
        id: entry.owner,
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        pose: entry.clip,
        bounds,
        resize: {
          x,
          y,
          radius: Math.max(
            1,
            Math.hypot(event.clientX - x, event.clientY - y),
          ),
          size: entry.clip.textVisual?.svg || entry.clip.textVisual?.animation?.id === "vector-shape" ? entry.clip.scale : entry.clip.fontSize,
          property: entry.clip.textVisual?.svg || entry.clip.textVisual?.animation?.id === "vector-shape" ? "scale" : "fontSize",
        },
      };
      return;
    }
    for (const element of document.elementsFromPoint(
      event.clientX,
      event.clientY,
    )) {
      if (!(element instanceof HTMLElement) || !element.dataset.viewKey)
        continue;
      const entry = visibleEntries.get(element.dataset.viewKey);
      if (!entry) continue;
      const { clip, owner, track, key } = entry;
      const offset = time - clip.start;
      if (opacityAt(clip, offset) < 0.02) continue;
      const pose = poseAt(clip, offset);
      if (track.kind === "video") {
        const { width, height } = project;
        const dx = (x - 0.5 - pose.x / 100) * width,
          dy = (y - 0.5 - pose.y / 100) * height;
        const angle = (pose.rotation * Math.PI) / 180;
        const u =
          ((dx * Math.cos(angle) + dy * Math.sin(angle)) * 100) / pose.scale;
        const v =
          ((-dx * Math.sin(angle) + dy * Math.cos(angle)) * 100) / pose.scale;
        const asset = assets.get(clip.assetId ?? "");
        const ratio =
          asset?.width && asset.height
            ? asset.width * (1 - 2 * (clip.sourceCrop?.horizontal ?? 0)) / (asset.height * (1 - 2 * (clip.sourceCrop?.vertical ?? 0)))
            : width / height;
        const crop = clip.crop ?? 0;
        const halfWidth = Math.min(
          width * (0.5 - crop / 100),
          (clip.fit === "contain" ? height * ratio : width) / 2,
        );
        const halfHeight = Math.min(
          height * (0.5 - crop / 100),
          (clip.fit === "contain" ? width / ratio : height) / 2,
        );
        if (Math.abs(u) > halfWidth || Math.abs(v) > halfHeight) continue;
        const pointX = 0.5 + (clip.flipX ? -u : u) / width;
        const pointY = 0.5 + (clip.flipY ? -v : v) / height;
        if (
          entry.cut?.kind === "wipe" &&
          pointX > offset / entry.cut.duration
        )
          continue;
        if (
          clip.masks?.length &&
          maskAlphaAt(clip.masks, offset, pointX, pointY, width, height) < 0.1
        )
          continue;
      }
      onSelect(owner);
      if (track.locked || owner !== clip.id) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = {
        key,
        id: owner,
        pointer: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        bounds,
        pose,
      };
      return;
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    if (!g.last && Math.hypot(dx, dy) < 2) return;
    g.last = g.resize
      ? {
          [g.resize.property]: clamp(
            (g.resize.size *
              Math.hypot(
                event.clientX - g.resize.x,
                event.clientY - g.resize.y,
              )) /
              g.resize.radius,
            g.resize.property === "scale" ? 5 : 1,
            g.resize.property === "scale" ? 400 : 30,
          ),
        }
      : {
          x: clamp(g.pose.x + (dx * 100) / g.bounds.width, -150, 150),
          y: clamp(g.pose.y + (dy * 100) / g.bounds.height, -150, 150),
        };
    setDraft({ key: g.key, ...g.last });
  }

  function finish(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const g = gesture.current;
    if (!g || g.pointer !== event.pointerId) return;
    gesture.current = null;
    setDraft(undefined);
    if (commit && g.last) onMove(g.id, g.last);
  }

  return (
    <div className={`viewer-stage${zoom === "fill" ? " viewer-fill" : zoom === "fit" ? "" : " viewer-zoomed"}`}>
      <div
        className={`viewer-canvas ${draft ? "moving" : ""} ${picking || pointPicker ? "picking-chroma" : ""}`}
        data-background={background}
        ref={viewerSurface}
        tabIndex={0}
        role="group"
        aria-label={picking || pickingPoint
          ? "Preview picker. Arrow keys move the target and Enter selects."
          : "Program preview. Arrow keys move the selected clip while paused."}
        onKeyDown={onCanvasKey}
        style={{
          aspectRatio: `${project.width} / ${project.height}`,
          backgroundColor: background === "color" ? backgroundColor : undefined,
          width: zoom === "fit"
            ? `min(100%, calc(var(--stage-height) * ${project.width / project.height}))`
            : zoom === "fill" ? "100%" : `${project.width * Number(zoom) / 100}px`,
        }}
        onPointerDown={startMove}
        onPointerMove={move}
        onPointerUp={(event) => finish(event, true)}
        onLostPointerCapture={(event) => finish(event, false)}
      >
        {paintGroups(
          [...visibleEntries.values()].map((entry) => ({
            groups: entry.groups,
            node: (() => {
              const {
                clip: original,
                track,
                owner,
                key,
                cut,
                audioTail,
                outgoingCut,
              } = entry;
              const offset = time - original.start;
              const edited =
                maskEdit?.clip.id === key ? maskEdit.clip : original;
              const moving = draft?.key === key ? draft : undefined;
              const clip = preserveTransformScope(original, moving
                ? {
                    ...edited,
                    x: moving.x ?? edited.x,
                    y: moving.y ?? edited.y,
                    fontSize: moving.fontSize ?? edited.fontSize,
                    scale: moving.scale ?? edited.scale,
                    keys:
                      moving.x == null
                        ? edited.keys
                        : edited.keys.map(({ x: _x, y: _y, ...key }) => key),
                  }
                : edited);
              const focused = selected === owner && !maskEdit && !playing;
              if (track.kind === "effect" && clip.letterbox) {
                const height = barHeight(project.width, project.height, clip.length, offset, clip.letterbox);
                return track.hidden ? null : <div key={key} className="viewer-effect cinematic-bars" aria-hidden="true">
                  <i style={{ height: `${height}%` }} /><i style={{ height: `${height}%` }} />
                </div>;
              }
              if (track.kind === "effect") {
                return track.hidden ? null : <OverlayEffect key={key} clip={clip} time={time} width={project.width}
                  height={project.height} fps={project.fps} audio={signal} bypassGrade={bypassGrade} />;
              }
              if (track.kind === "text") {
                const content =
                  textDraft?.id === key ? textDraft.value : clip.text;
                if (track.hidden || !content) return null;
                const pose = poseAt(clip, offset);
                const visual = clip.textVisual;
                const motion = visual?.animation;
                const originalProfile = titleAnimation(motion?.id);
                const shape = motion?.id === "vector-shape";
                if (visual?.svg || visual?.lottie || visual?.rich || visual?.titleImage || (originalProfile?.renderer === "canvas" && (!project.reduceTextMotion || shape)) ||
                    (!motion && (visual?.autoFit || complexTitle(content)))) {
                  const editedTitle = preserveTransformScope(clip, { ...clip, text: content, textVisual: shape && project.reduceTextMotion
                    ? { ...visual, animation: { ...motion, strength: 0 } } : visual });
                  const layer = entries.find((entry) => entry.key === key);
                  return <div key={key} className="viewer-text-overlay" style={{ mixBlendMode: clip.blendMode }}>
                    <TitlePreview clip={editedTitle} imageUrl={titleImageUrl(editedTitle, project.assets)} time={offset} width={project.width}
                      height={project.height} timing={layer ? titleTiming(project,entries,layer) : {}} quality={quality} />
                    <div className={`viewer-title viewer-title-hit ${clip.caption ? "viewer-caption-title" : ""} ${focused ? "viewer-selected" : ""}`}
                      data-view-key={key} style={{
                        left: `${50 + pose.x}%`, top: `${50 + pose.y}%`, fontSize: `${clip.fontSize}cqh`,
                        width: shape ? `${motion.parameters?.width ?? 46}%` : undefined,
                        maxWidth: clip.caption && visual?.autoFit ? `${visual.autoFit.width}cqw` : undefined,
                        height: shape ? `${motion.parameters?.height ?? 24}%` : undefined,
                        transform: `translate(-50%,-50%) rotate(${pose.rotation}deg) scale(${pose.scale/100})`,
                      }}>
                      <span aria-hidden="true" dir="auto">{content}</span>
                      {focused && !track.locked && owner === original.id && (
                        <button type="button" className="title-resize" data-title-resize aria-label="Resize title with arrow keys"
                          onKeyDown={(event) => resizeTitle(event, entry)}>
                          <MoveDiagonal2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>;
                }
                const profile = project.reduceTextMotion && originalProfile
                  ? titleAnimation(originalProfile.phase === "exit" ? "ta013" : "ta001")
                  : originalProfile;
                const ink = motion?.tint ?? originalProfile?.color ?? clip.color;
                const displayed = motion && profile?.typing
                  ? typedTitle(content, motion, profile, offset, clip.length)
                  : visual ? revealText(content, visual, offset) : content;
                const revealMask = motion && profile
                  ? titleMotionMask(motion, profile, offset, clip.length, pose.x, pose.y, clip.fontSize * pose.scale / 100)
                  : titleMaskStyle(visual, offset, clip.length);
                const [width, height] = titleAxes(visual, offset);
                const lines = displayed.split("\n");
                const [headline, ...detail] = lines;
                const staggered = visual?.reveal === "stagger";
                const prefixReveal = (!!profile?.typing && (motion?.strength ?? 1) > 0) || (visual?.reveal && !staggered);
                const travel = visual?.scrollPeriod
                  ? 110 - 220 * ((Math.max(0, offset) % visual.scrollPeriod) / visual.scrollPeriod)
                  : 0;
                return <div key={key} className="viewer-text-overlay" style={{ mixBlendMode: clip.blendMode }}>
                  {visual?.plate && <div className="viewer-effect" style={{ background: visual.plate }} />}
                  <div className={revealMask ? "viewer-title-mask" : "viewer-text-overlay"} style={revealMask}>
                  <div
                    className={`viewer-title ${clip.caption ? "viewer-caption-title" : ""} ${focused ? "viewer-selected" : ""}`}
                    dir={clip.caption ? "auto" : undefined}
                    data-view-key={key}
                    style={{
                      left: `${50 + pose.x + travel}%`,
                      top: `${50 + pose.y}%`,
                      color: ink,
                      WebkitTextStroke: clip.textOutline ? "0.045em #000" : undefined,
                      background: clip.textBox ? visual?.boxColor ?? "#000b" : undefined,
                      fontFamily: titleFont(visual?.font),
                      textAlign: visual?.align ?? (prefixReveal ? "left" : undefined),
                      fontSize: `${clip.fontSize}cqh`,
                      transform: `translate(${prefixReveal ? "-30cqw" : "-50%"},-50%) rotate(${pose.rotation}deg) scale(${width * pose.scale / 100},${height * pose.scale / 100})`,
                      opacity: opacityAt(clip, offset),
                      filter: titleFocus(visual, offset),
                      ...titleStyle(visual?.style, ink),
                    }}
                  >
                    {motion && profile ? (profile.unit === "line" ? lines : [displayed]).map((line, index, items) => (
                      <span key={index} dir="auto" style={titleMotionStyle(motion, profile, offset, clip.length, ink, index, items.length)}>
                        {profile.unit === "block" && visual?.layout === "headline" && detail.length && !profile.typing
                          ? <>{headline}<span className="viewer-title-detail">{detail.join("\n")}</span></>
                          : line || "\u00a0"}
                      </span>
                    )) : staggered ? lines.map((line, index) => <span key={index} style={{
                      display: "block", opacity: staggerAlpha(index, lines.length, offset, visual?.revealTime ?? 1),
                    }}>{line || "\u00a0"}</span>) : visual?.layout === "headline" && detail.length ? <>
                      {headline}
                      <span className="viewer-title-detail">{detail.join("\n")}</span>
                    </> : displayed || (focused ? " " : "")}
                    {focused && !track.locked && owner === original.id && (
                      <button
                        type="button"
                        className="title-resize"
                        data-title-resize
                        aria-label="Resize title with arrow keys"
                        title="Resize title"
                        onKeyDown={(event) => resizeTitle(event, entry)}
                      >
                        <MoveDiagonal2 size={12} />
                      </button>
                    )}
                  </div>
                  </div>
                </div>;
              }
              const asset = assets.get(clip.assetId ?? "");
              if (!asset) return null;
              const mix = previewStrip(project, clip, track, entry.audioOwner, entry.inheritedAudioRole, offset);
              const duck = roleOf(clip, track, entry.inheritedAudioRole) === "music" ? duckGain : 1;
              const cutStart=clip.start-(cut?.centered ? cut.duration/2 : 0);
              const sceneActive=!picking && !track.hidden && cut && cutScene(cut.kind) && time>=Math.max(cutStart,entry.from)
                && time<Math.min(cutStart+cut.duration,entry.to);
              return <Fragment key={key}>
                {cut?.whoosh && <CutAudio entry={entry} time={time} project={project} playing={playing} rate={playbackRate} />}
                <Stream
                  key={key}
                  hitKey={key}
                  focused={focused}
                  sampling={picking}
                  clip={clip}
                  bypassGrade={picking || bypassGrade}
                  asset={asset}
                  compatibilityCopy={compatibilityPreview(asset, compatibilitySources?.has(asset.path) ?? false)}
                  onPreviewError={onPreviewError}
                  offset={offset}
                  playing={playing}
                  playbackRate={playbackRate}
                  mixLeft={mix.left * duck}
                  mixRight={mix.right * duck}
                  smoothAudio={!!project.audioMix?.smoothEdges}
                  scrubbing={scrubbing}
                  visible={track.kind === "video" && !track.hidden && time >= entry.from && time < entry.to}
                  audible={!track.muted && asset.audio && (!entry.audioWindow || time >= entry.audioWindow.from && time < entry.audioWindow.to)}
                  splitAudio={!!entry.audioWindow && (offset < 0 || offset >= clip.length)}
                  transition={cut}
                  projectAssets={project.assets}
                  reducedMotion={project.reduceClipMotion}
                  matteAsset={cut?.matteAsset ? assets.get(cut.matteAsset) : undefined}
                  trackMatte={resolveTrackMatte(clip, entry, entries)}
                  audioTail={audioTail}
                  outgoingCut={outgoingCut}
                  width={project.width}
                  height={project.height}
                  fps={project.fps}
                  audio={signal}
                  quality={quality}
                  sampleLook={selected === owner ? sampleLook : undefined}
                />
                {sceneActive && <ScenePreview project={project} layers={entries} incoming={entry} time={time} />}
              </Fragment>;
            })(),
          })),
          !!bypassGrade,
        )}
        {guide !== "off" && !picking && !pointPicker && <div aria-hidden="true" className={`viewer-guide viewer-guide-${guide}`}>
          {guide === "title" && <><i /><i /></>}
          {viewerSafeZones[guide] && <i className="viewer-safe-zone" style={{ inset: viewerSafeZones[guide] }} />}
        </div>}
        {(picking || pickingPoint) && showPickerPosition && <span className="viewer-picker-reticle" aria-hidden="true"
          style={{ left: `${pickerPosition.x * 100}%`, top: `${pickerPosition.y * 100}%` }} />}
        {colorPicker && (
          <div className="chroma-picker-guide">
            <div role="status"><Pipette size={14} /> {sampleError || "Click a color or use arrow keys and Enter"}</div>
            <button type="button" onPointerDown={(event) => event.stopPropagation()}
              onClick={colorPicker.cancel} title="Cancel color picking (Esc)">Cancel</button>
          </div>
        )}
        {pointPicker && (
          <div className="chroma-picker-guide">
            <div role="status">Click a point or use arrow keys and Enter</div>
            <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={pointPicker.cancel}>Cancel</button>
          </div>
        )}
        {maskEdit && !picking && !pointPicker && (
          <MaskHandles
            {...maskEdit}
            key={maskEdit.mask.id}
            time={time}
            width={project.width}
            height={project.height}
          />
        )}
        {motionPath && !playing && !maskEdit && !picking && !pointPicker && <MotionPath key={motionPath.id}
          clip={motionPath} fps={project.fps} time={time} setKeys={(keys) => onMove(motionPath.id, { keys })} />}
      </div>
    </div>
  );
}

function GradeGroup({
  clip,
  bypass,
  children,
}: {
  clip: Clip;
  bypass: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const grades = useMemo(
    () => (bypass ? [] : activeGrades(clip)),
    [clip.grades, bypass],
  );
  const filter = grades.length
    ? `url("#${id}")`
    : clip.compound?.tracks.some((track) => track.kind === "effect")
      ? "opacity(1)"
      : undefined;
  return (
    <div className="viewer-group" style={{ filter }}>
      {!!grades.length && <GradeEffects grades={grades} id={id} />}
      {children}
    </div>
  );
}

function paintGroups(
  items: { groups: Clip[]; node: React.ReactNode }[],
  bypass: boolean,
  depth = 0,
): React.ReactNode[] {
  const result: React.ReactNode[] = [];
  let i = 0;
  while (i < items.length) {
    const group = items[i].groups[depth];
    if (!group) {
      result.push(items[i++].node);
      continue;
    }
    let end = i + 1;
    while (end < items.length && items[end].groups[depth] === group) end++;
    result.push(
      <GradeGroup key={group.id} clip={group} bypass={bypass}>
        {paintGroups(items.slice(i, end), bypass, depth + 1)}
      </GradeGroup>,
    );
    i = end;
  }
  return result;
}
