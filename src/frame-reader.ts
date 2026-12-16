import { styleSourceTime } from "./effect-styles";
import { paintShutterBlur } from "./shutter-blur";
import { cornerPinAt } from "./corner-pin";
import { createCornerPinPainter } from "./corner-pin-preview";
import { applyMaskPixels } from "./mask";
import type { ProgramAudio } from "./timeline-signal";
import { createClipMotionPainter, motionSourceTime } from "./clip-motion";
import { mediaUrl } from "./desktop";
import { poseAt, type Asset, type Clip, type RenderClip, type SourceCrop } from "./model";
import { paintChroma } from "./chroma";
import { frameClock, frameHistoryNeeded, frameType, paintFrameEffects, resetMemory } from "./frame-effects";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function waitForMedia(element: HTMLMediaElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    const remove = () => {
      clearTimeout(timeout);
      element.removeEventListener(event,ready);
      element.removeEventListener("error",failed);
      signal.removeEventListener("abort",failed);
    };
    const ready = () => { remove(); resolve(); };
    const failed = () => { remove(); reject(new Error("Could not decode the preset source frame.")); };
    const timeout = setTimeout(failed,20000);
    element.addEventListener(event,ready,{once:true});
    element.addEventListener("error",failed,{once:true});
    signal.addEventListener("abort",failed,{once:true});
    if (signal.aborted) failed();
  });
}

function reader(asset: Asset, signal: AbortSignal, attached = false) {
  const url = mediaUrl(asset.path);
  if (!url) throw new Error("Preset source media is offline.");
  if (asset.kind === "image") {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    const decoded = image.decode();
    return { source: image, async seek() { await decoded; }, dispose() { image.removeAttribute("src"); } };
  }
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.preload = "auto";
  video.crossOrigin = "anonymous";
  const decoded = waitForMedia(video,"loadeddata",signal);
  video.src = url;
  if (attached) {
    // Chromium can defer decoded data for detached paused videos.
    Object.assign(video.style, { position: "fixed", width: "1px", height: "1px", opacity: "0", pointerEvents: "none" });
    video.setAttribute("aria-hidden", "true");
    document.body.append(video);
  }
  return {
    source: video,
    async seek(time: number) {
      await decoded;
      const target = Math.max(0,Math.min(time,video.duration-.001));
      if (Math.abs(target-video.currentTime) < .001 && !video.seeking) return;
      const sought = waitForMedia(video,"seeked",signal);
      video.currentTime = target;
      await sought;
    },
    dispose() { video.removeAttribute("src"); video.load(); video.remove(); },
  };
}

function draw(ctx: Context, picture: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement, fit: string, crop?: SourceCrop) {
  const [width,height] = picture instanceof HTMLVideoElement ? [picture.videoWidth,picture.videoHeight]
    : picture instanceof HTMLImageElement ? [picture.naturalWidth,picture.naturalHeight] : [picture.width,picture.height];
  const {width:w,height:h} = ctx.canvas;
  ctx.clearRect(0,0,w,h);
  if (!width || !height) return;
  const left = Math.floor(width * Math.max(0, Math.min(.35, crop?.horizontal ?? 0)));
  const top = Math.floor(height * Math.max(0, Math.min(.35, crop?.vertical ?? 0)));
  const iw = width - 2 * left, ih = height - 2 * top;
  const paint = (x: number, y: number, w: number, h: number) => ctx.drawImage(picture,left,top,iw,ih,x,y,w,h);
  if (fit === "stretch") { paint(0,0,w,h); return; }
  if (fit === "blur" && Math.abs(iw/ih - w/h) > 0.005) {
    const scale = Math.max(w/iw,h/ih) * 1.08;
    ctx.save();
    ctx.filter = `blur(${Math.max(1,h/36)}px)`;
    paint((w-iw*scale)/2,(h-ih*scale)/2,iw*scale,ih*scale);
    ctx.restore();
  }
  const scale = (fit === "cover" ? Math.max : Math.min)(w/iw,h/ih);
  paint((w-iw*scale)/2,(h-ih*scale)/2,iw*scale,ih*scale);
}

export function makeFrameReader(asset: Asset, assets: Asset[], width: number, height: number, fps: number, size: number, preview = false, attached = false) {
  const abort = new AbortController();
  const primary = reader(asset,abort.signal,attached);
  const mapReaders = new Map<string,ReturnType<typeof reader>>();
  const maps = new Map<string,ImageData>();
  const picture = document.createElement("canvas");
  const factor = Math.min(1,size/Math.max(width,height));
  picture.width = Math.max(1,Math.round(width*factor)); picture.height = Math.max(1,Math.round(height*factor));
  const context = picture.getContext("2d",{willReadFrequently:true})!;
  const map = document.createElement("canvas");
  map.width = picture.width; map.height = picture.height;
  const mapContext = map.getContext("2d",{willReadFrequently:true})!;
  const keyed = document.createElement("canvas");
  const matteLayer = document.createElement("canvas");
  matteLayer.width = map.width;
  matteLayer.height = map.height;
  const matteContext = matteLayer.getContext("2d")!;
  let memory = resetMemory();
  const paintMotion = createClipMotionPainter();
  let shutterBuffer: HTMLCanvasElement | undefined;
  let pin: ReturnType<typeof createCornerPinPainter> | undefined;

  async function drawSource(clip: Clip, ids: string[], time: number, reduced:boolean) {
    const motionTime=reduced?time:motionSourceTime(clip.motions,time,clip.length,fps);
    const clock=ids.reduce((at,id)=>styleSourceTime(id,at,clip.frameInputs?.[id]),motionTime);
    await primary.seek(clip.source + frameClock(ids,clock,fps)*clip.rate);
    let source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement = primary.source;
    if (clip.chromaKey) {
      paintChroma(keyed,primary.source,clip.chromaKey,size);
      source = keyed;
    }
    draw(context,source,clip.fit,clip.sourceCrop);
  }

  return {
    picture,
    async paint(clip: Clip, time: number, prepareHistory = false, audio?:ProgramAudio, reduced=false, matte?: RenderClip, useSourceHandles=false) {
      const ids = clip.effects.filter(frameType);
      const mapEntries:[string,string|undefined][] = [
        ...ids.map((id):[string,string|undefined]=>[id,id === "track-matte" ? matte?.clip.assetId
          : id === "cutout-edge-refine" && Number(clip.frameInputs?.[id]?.options?.detail) > 0
            ? asset.originalAssetId : clip.frameInputs?.[id]?.asset]),
        ...(clip.motions ?? []).map((motion):[string,string|undefined]=>[motion.id,motion.asset]),
      ];
      const activeAssets = new Set(mapEntries.map(([,asset])=>asset));
      for (const [id,input] of mapReaders) {
        if (!activeAssets.has(id)) { input.dispose(); mapReaders.delete(id); }
      }
      if (!useSourceHandles) time = Math.max(0,Math.min(time,clip.length-1/(fps*4)));
      if (prepareHistory && frameHistoryNeeded(ids) && (memory.previous.length === 0 || memory.at === undefined || time < memory.at || time-memory.at > .20)) {
        memory=resetMemory();
        for (let n=7;n>=1;n--) {
          const at = time-n/fps;
          if (at<0) continue;
          await drawSource(clip,ids,at,reduced);
          paintFrameEffects(context,ids,clip.frameInputs,maps,at,memory,fps);
        }
      }
      await drawSource(clip,ids,time,reduced);
      maps.clear();
      for (const [id,assetId] of mapEntries) {
        const auxiliary = assets.find((item)=>item.id===assetId && item.kind!=="audio");
        if (!auxiliary) continue;
        let input = mapReaders.get(auxiliary.id);
        if (!input) { input=reader(auxiliary,abort.signal); mapReaders.set(auxiliary.id,input); }
        if (id === "track-matte" && matte) {
          const at = clip.start + time;
          if (at < matte.from || at >= matte.to) continue;
          const source = matte.clip;
          const local = Math.max(0, Math.min(source.length, at - source.start));
          await input.seek(source.source + local * source.rate);
          let picture: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement = input.source;
          if (source.chromaKey) {
            paintChroma(keyed, input.source, source.chromaKey, size);
            picture = keyed;
          }
          draw(matteContext, picture, source.fit, source.sourceCrop);
          const pose = poseAt(source, local);
          const cell = source.layoutCell;
          const scale = pose.scale / 100;
          mapContext.clearRect(0, 0, map.width, map.height);
          mapContext.save();
          mapContext.globalAlpha = Math.max(0, Math.min(1, pose.opacity / 100));
          mapContext.translate(map.width * ((cell ? cell.x + cell.width / 2 : 50) + pose.x) / 100,
            map.height * ((cell ? cell.y + cell.height / 2 : 50) + pose.y) / 100);
          mapContext.rotate(pose.rotation * Math.PI / 180);
          mapContext.scale(scale * (source.flipX ? -1 : 1) * (cell?.width ?? 100) / 100,
            scale * (source.flipY ? -1 : 1) * (cell?.height ?? 100) / 100);
          mapContext.drawImage(matteLayer, -map.width / 2, -map.height / 2);
          mapContext.restore();
        } else {
          const guide = id === "cutout-edge-refine";
          await input.seek(guide ? clip.source + frameClock(ids, time, fps) * clip.rate : time);
          const matchClip = guide || id === "object-repair" || id === "point-repair";
          draw(mapContext, input.source, matchClip ? clip.fit : "stretch", matchClip ? clip.sourceCrop : undefined);
        }
        maps.set(id,mapContext.getImageData(0,0,map.width,map.height));
      }
      if (ids.length) paintFrameEffects(context,ids,clip.frameInputs,maps,time,memory,fps,audio);
      if (clip.motions?.length) paintMotion(context,clip.motions,time,clip.length,fps,clip.masks,maps,reduced);
      if (clip.shutterAngle && clip.keys.length) {
        shutterBuffer ??= document.createElement("canvas");
        paintShutterBlur(context, shutterBuffer, clip, time, fps);
      }
      if (preview && clip.cornerPin?.length) {
        pin ??= createCornerPinPainter();
        if (clip.masks?.length) applyMaskPixels(context, clip.masks, time);
        pin.paint(context, cornerPinAt(clip.cornerPin, time));
      }
    },
    dispose() {
      abort.abort();
      primary.dispose();
      for (const input of mapReaders.values()) input.dispose();
      if (shutterBuffer) shutterBuffer.width = 0;
      pin?.dispose();
    },
  };
}

export function resolveTrackMatte(clip: Clip, entry: RenderClip, layers: RenderClip[]) {
  const id = clip.frameInputs?.["track-matte"]?.matteClip;
  if (!id || !clip.effects.includes("track-matte")) return undefined;
  return layers.find((layer) => layer.clip.id === id && layer.track.kind === "video" &&
    layer.groups.length === entry.groups.length && layer.groups.every((group, i) => group.id === entry.groups[i].id));
}
