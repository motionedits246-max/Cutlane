import { mediaUrl } from "./desktop";
import { preserveTransformScope, type Asset, type Clip } from "./model";
import { paintRichTitle } from "./rich-title";
import type { CanvasContext } from "./title-canvas";

export type TitleImageFill = { assetId: string; x: number; y: number; zoom: number };
export const titleImageDefaults = { x: 0, y: 0, zoom: 100 } as const;

export function validTitleImageFill(v?: TitleImageFill): v is TitleImageFill {
  return !!v && typeof v.assetId === "string" && /^[\w-]{1,80}$/.test(v.assetId)
    && Number.isFinite(v.x) && Math.abs(v.x) <= 100 && Number.isFinite(v.y) && Math.abs(v.y) <= 100
    && Number.isFinite(v.zoom) && v.zoom >= 100 && v.zoom <= 300;
}

export function titleImageUrl(clip: Clip, assets: readonly Asset[]) {
  const image = clip.textVisual?.titleImage;
  if (!validTitleImageFill(image)) return;
  const asset = assets.find((a) => a.id === image.assetId && a.kind === "image");
  if (!asset || /^https?:/i.test(asset.path)) return;
  return mediaUrl(asset.path);
}

export async function decodeTitleImage(url?: string) {
  if (!url) throw new Error("A title’s image fill is offline. Relink the still image before exporting.");
  const image = new Image();
  if (!url.startsWith("blob:")) image.crossOrigin = "anonymous";
  image.src = url;
  try { await image.decode(); }
  catch { throw new Error("Could not decode a title’s image fill. Relink it or use a solid fill."); }
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 24_000_000) {
    throw new Error("Title image fills must be valid stills up to 24 megapixels.");
  }
  return image;
}

const masks = new WeakMap<object, CanvasContext>();
function maskFor(ctx: CanvasContext): CanvasContext {
  let layer = masks.get(ctx.canvas);
  if (!layer) {
    const canvas = typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(ctx.canvas.width, ctx.canvas.height)
      : document.createElement("canvas");
    layer = canvas.getContext("2d") as CanvasContext | undefined;
    if (!layer) throw new Error("Could not create the title glyph mask.");
    masks.set(ctx.canvas, layer);
  }
  if (layer.canvas.width !== ctx.canvas.width) layer.canvas.width = ctx.canvas.width;
  if (layer.canvas.height !== ctx.canvas.height) layer.canvas.height = ctx.canvas.height;
  return layer;
}

/** Image covers the project canvas and is clipped strictly to the shaped title glyphs. */
export function paintTitleImage(ctx: CanvasContext, clip: Clip, at: number, image: HTMLImageElement) {
  const binding = clip.textVisual?.titleImage;
  if (!validTitleImageFill(binding)) throw new Error("Invalid title image fill settings.");
  const { width, height } = ctx.canvas;
  const layer = maskFor(ctx);
  const glyph = preserveTransformScope(clip, { ...clip, color: "#FFFFFF", textBox: false, textOutline: false,
    textVisual: { font: clip.textVisual?.font, align: clip.textVisual?.align,
      rich: { spans: [], direction: clip.textVisual?.rich?.direction ?? "auto", path: "straight" } } });
  layer.clearRect(0, 0, width, height);
  paintRichTitle(layer, glyph, at);
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * binding.zoom / 100;
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  layer.save();
  layer.globalCompositeOperation = "source-in";
  layer.drawImage(image,
    (width - w) / 2 + (w - width) * binding.x / 200, (height - h) / 2 + (h - height) * binding.y / 200, w, h);
  layer.restore();
  ctx.drawImage(layer.canvas, 0, 0);
}
