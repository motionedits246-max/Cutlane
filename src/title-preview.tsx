import { decodeTitleImage, paintTitleImage } from "./title-photo-fill";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Clip } from "./model";
import { paintAdvancedTitle, type TitleTiming } from "./title-canvas";
import { previewRatio, scaledPreview } from "./preview-quality";
import { titleAnimation } from "./title-motion";
import { loadArtwork, paintArtwork } from "./svg-artwork";
import { loadLottie, type LottieGraphic } from "./lottie-graphic";

export function TitlePreview({ clip, time, width, height, timing, quality, imageUrl }: {
  clip: Clip; time: number; width: number; height: number; timing: TitleTiming; quality: string; imageUrl?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const effectId = useId();
  const [mask,setMask] = useState<string>();
  const svg = clip.textVisual?.svg;
  const lottie = clip.textVisual?.lottie;
  const [player, setPlayer] = useState<{ source: LottieGraphic; renderer: Awaited<ReturnType<typeof loadLottie>> }>();
  const draw = !!clip.textVisual?.svgDraw;
  const [artwork, setArtwork] = useState<{ svg: string; decoded: Awaited<ReturnType<typeof loadArtwork>> }>();
  useEffect(() => {
    if (!svg) return;
    let active = true;
    void loadArtwork(svg, draw).then((decoded) => { if (active) setArtwork({ svg, decoded }); }).catch(() => {});
    return () => { active = false; };
  }, [svg, draw]);
  useEffect(() => {
    if (!lottie) return;
    let active = true;
    let renderer: Awaited<ReturnType<typeof loadLottie>> | undefined;
    void loadLottie(lottie, 960).then((loaded) => {
      if (active) { renderer = loaded; setPlayer({ source: lottie, renderer }); }
      else loaded.dispose();
    }).catch(() => {});
    return () => { active = false; renderer?.dispose(); };
  }, [lottie]);
  const [fill, setFill] = useState<{ source: string; image: HTMLImageElement }>();
  const [fillError, setFillError] = useState<string>();
  const wantsImage = !!clip.textVisual?.titleImage;
  useEffect(() => {
    if (!wantsImage) return;
    let active = true;
    setFillError(undefined);
    void decodeTitleImage(imageUrl).then((image) => {
      if (active && imageUrl) setFill({ source: imageUrl, image });
    }).catch(() => {
      if (active) setFillError("Title image fill offline");
    });
    return () => { active = false; };
  }, [imageUrl, wantsImage]);
  const backdrop = titleAnimation(clip.textVisual?.animation?.id)?.backdrop;
  const scale = scaledPreview(quality) ? previewRatio(quality) : quality === "Full" ? 1 : Math.min(1, 960 / Math.max(width,height));
  const w = Math.max(2, Math.round(width * scale));
  const h = Math.max(2, Math.round(height * scale));
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0,0,w,h);
    if (wantsImage) {
      if (fill && fill.source === imageUrl) paintTitleImage(ctx, clip, time, fill.image);
    } else if (lottie) {
      if (player?.source === lottie) player.renderer.paint(ctx, clip, time);
    } else if (svg && artwork?.svg === svg) paintArtwork(ctx, artwork.decoded, clip, time);
    else if (!svg) paintAdvancedTitle(ctx,clip,time,timing);
    if (backdrop) setMask(ref.current!.toDataURL());
  }, [clip,time,w,h,timing,backdrop,svg,artwork,lottie,player,fill,imageUrl,wantsImage]);
  return <>
    {wantsImage && fillError && <span className="viewer-title viewer-title-hit" role="status">{fillError}</span>}
    {!!backdrop && !!mask && <>
      <svg width="0" height="0" aria-hidden="true" className="filter-defs">
        <filter id={effectId} colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={backdrop === "water" ? ".012 .037" : ".018 .026"}
            numOctaves="2" seed={backdrop === "water" ? Math.floor(time*8)%25 : 3} result="ripples" />
          <feDisplacementMap in="SourceGraphic" in2="ripples" scale={backdrop === "prism" ? 18 : 11}
            xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className="viewer-layer viewer-title-canvas" style={{
        maskImage:`url("${mask}")`,maskSize:"100% 100%",
        backdropFilter:backdrop === "frost" ? "blur(6px) saturate(.81)" : `url("#${effectId}") contrast(1.09)`,
      }} />
    </>}
    <canvas ref={ref} className="viewer-layer viewer-title-canvas" width={w} height={h}
      style={backdrop ? {opacity:backdrop === "frost" ? .38 : .27} : undefined}
      data-title-style={wantsImage ? "image-fill" : lottie ? "lottie" : svg ? "svg-artwork" : clip.textVisual?.animation?.id} aria-hidden="true" />
  </>;
}
