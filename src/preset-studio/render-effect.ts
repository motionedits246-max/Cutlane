import { revealPose } from "./reveal";
import { invoke } from "@tauri-apps/api/core";
import type { Asset } from "../model";
import { effectRate, opacityB, placement, type Effect } from "./effect";

export function paintEffect(canvas: HTMLCanvasElement, plate: HTMLCanvasElement, a: HTMLImageElement,
  b: HTMLImageElement, recipe: Effect, frame: number, subject?: HTMLImageElement) {
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d", { alpha: false }), next = plate.getContext("2d", { alpha: false });
  if (!ctx || !next) throw new Error("Canvas rendering is unavailable.");
  ctx.fillStyle = next.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  next.fillRect(0, 0, width, height);
  ctx.drawImage(a, ...placement(width, height, a.naturalWidth, a.naturalHeight, recipe.fitA));
  const rect = placement(width, height, b.naturalWidth, b.naturalHeight, recipe.fitB);
  if (recipe.reveal) {
    if (!subject) throw new Error("Prepare the subject from image B before rendering.");
    const pose = revealPose(recipe.reveal, frame, recipe.frames);
    if (pose.subject) {
      // Both subject and intact B are registered to the same source rectangle.
      ctx.drawImage(subject, rect[0], rect[1] + (height - rect[1]) * pose.offsetY, rect[2], rect[3]);
    }
    next.drawImage(b, ...rect);
    ctx.globalAlpha = pose.fullB;
  } else {
    next.drawImage(b, ...rect);
    ctx.globalAlpha = opacityB(recipe, frame);
  }
  ctx.drawImage(plate, 0, 0);
  ctx.globalAlpha = 1;
}

export function imageFrom(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => {
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 24_000_000) {
      throw new Error("Choose a still image no larger than 24 megapixels.");
    }
    return image;
  }, () => { throw new Error("That image could not be read. Try PNG, JPEG or WebP."); });
}

export async function renderEffect(recipe: Effect, a: HTMLImageElement, b: HTMLImageElement, size: { width: number; height: number },
  progress: (message: string) => void, signal: AbortSignal, subject?: HTMLImageElement) {
  const id = crypto.randomUUID();
  const canvas = Object.assign(document.createElement("canvas"), size);
  const plate = Object.assign(document.createElement("canvas"), size);
  await invoke("begin_studio_render", { id, ...size, count: recipe.frames });
  try {
    let batch: Uint8Array[] = [], bytes = 0, offset = 0;
    async function send() {
      if (!batch.length) return;
      signal.throwIfAborted();
      const body = new Uint8Array(bytes), view = new DataView(body.buffer);
      let cursor = 0;
      for (const png of batch) {
        view.setUint32(cursor, png.length, true);
        body.set(png, cursor + 4);
        cursor += png.length + 4;
      }
      await invoke("upload_title_frames", body.buffer, { headers: {
        "x-cutlane-job": id, "x-cutlane-layer": "0", "x-cutlane-offset": String(offset),
      } });
      offset += batch.length;
      batch = []; bytes = 0;
    }
    for (let frame = 0; frame < recipe.frames; frame++) {
      signal.throwIfAborted();
      paintEffect(canvas, plate, a, b, recipe, frame, subject);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) =>
        value ? resolve(value) : reject(new Error("Could not encode this preset frame.")), "image/png"));
      const png = new Uint8Array(await blob.arrayBuffer());
      if (batch.length && (batch.length === 12 || bytes + png.length + 4 > 8 * 1024 * 1024)) await send();
      batch.push(png); bytes += png.length + 4;
      progress(`Rendering frame ${frame + 1} of ${recipe.frames} · ${effectRate} fps`);
    }
    await send();
    signal.throwIfAborted();
    progress("Encoding MP4…");
    return await invoke<Asset>("finish_studio_render", { id, name: recipe.name });
  } finally {
    await invoke("discard_studio_render", { id }).catch(() => {});
    canvas.width = plate.width = 0;
  }
}


export async function extractSubject(image: HTMLImageElement, id: string, signal: AbortSignal) {
  const k = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.max(1, Math.round(image.naturalWidth * k)), height: Math.max(1, Math.round(image.naturalHeight * k)),
  });
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not read image B.");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((v) =>
    v ? resolve(v) : reject(new Error("Could not prepare image B.")), "image/png"));
  const bytes = await png.arrayBuffer();
  canvas.width = canvas.height = 0;
  signal.throwIfAborted();
  const result = await invoke<ArrayBuffer>("cutout_studio_still", bytes, { headers: { "x-cutlane-job": id } });
  signal.throwIfAborted();
  const url = URL.createObjectURL(new Blob([result], { type: "image/png" }));
  try { return await imageFrom(url); }
  finally { URL.revokeObjectURL(url); }
}
