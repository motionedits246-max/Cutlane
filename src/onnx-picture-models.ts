/// <reference types="vite/client" />
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import loader from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import wasm from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import { onnxVisionModel } from "./desktop";
import type { Landmark } from "./face-motion";

env.wasm.numThreads = 1;
env.wasm.proxy = false;
env.wasm.wasmPaths = { mjs: new URL(loader, location.href).href, wasm: new URL(wasm, location.href).href };
env.logLevel = "error";

export async function createPictureSession(id: "identity" | "plates" | "repair") {
  return InferenceSession.create(await onnxVisionModel(id), {executionProviders: ["wasm"]});
}

function pixels(frame: HTMLCanvasElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", {willReadFrequently: true})!;
  ctx.drawImage(frame, 0, 0, width, height);
  return ctx;
}

function channels(image: ImageData, divisor = 1, bgr = false) {
  const length = image.width * image.height;
  const data = new Float32Array(length * 3);
  for (let i = 0; i < length; i++) {
    data[i] = image.data[4 * i + (bgr ? 2 : 0)] / divisor;
    data[length + i] = image.data[4 * i + 1] / divisor;
    data[length * 2 + i] = image.data[4 * i + (bgr ? 0 : 2)] / divisor;
  }
  return new Tensor("float32", data, [1, 3, image.height, image.width]);
}

const reference: [number, number][] = [[38.29, 51.70], [73.53, 51.50], [56.03, 71.74], [41.55, 92.37], [70.73, 92.20]];
export function alignFace(frame: HTMLCanvasElement, face: Landmark[]) {
  const mid = (a: number, b: number) => ({ x: (face[a].x + face[b].x) / 2, y: (face[a].y + face[b].y) / 2 });
  const points = [mid(33,133), mid(362,263), face[1], face[61], face[291]]
    .map(({ x,y }) => [x * frame.width, y * frame.height]);
  const center = (rows: number[][], axis: number) => rows.reduce((sum, row) => sum + row[axis], 0) / rows.length;
  const [x, y, xx, yy] = [center(points, 0), center(points, 1), center(reference, 0), center(reference, 1)];
  let denominator = 0, dot = 0, cross = 0;
  points.forEach(([px, py], i) => {
    const u = px - x, v = py - y, du = reference[i][0] - xx, dv = reference[i][1] - yy;
    denominator += u*u + v*v;
    dot += u*du + v*dv;
    cross += u*dv - v*du;
  });
  if (!(denominator > 32)) throw new Error("The face is too small to match.");
  const a = dot / denominator, b = cross / denominator;
  const aligned = document.createElement("canvas");
  aligned.width = aligned.height = 112;
  const ctx = aligned.getContext("2d", {willReadFrequently: true})!;
  ctx.setTransform(a, b, -b, a, xx - a*x + b*y, yy - b*x - a*y);
  ctx.drawImage(frame, 0, 0);
  return ctx.getImageData(0,0,112,112);
}

export async function faceSignature(session: InferenceSession, image: ImageData) {
  const result = await session.run({ data: channels(image) });
  const vector = result.fc1.data as Float32Array;
  const norm = Math.hypot(...vector);
  if (vector.length !== 128 || !Number.isFinite(norm) || norm < .001) throw new Error("Could not read the face signature.");
  return Float32Array.from(vector, (value) => value / norm);
}

export const faceSimilarity = (a: Float32Array, b: Float32Array) => a.reduce((sum, value, index) => sum + value * b[index], 0);

const platePriors = [8,16,32,64].flatMap((step, level) =>
  Array.from({length: Math.floor(240 / step)}, (_, y) =>
    Array.from({length: Math.floor(320 / step)}, (_, x) =>
      [[10,16,24],[32,48],[64,96],[128,192,256]][level].map((size) =>
        [(x + .5) * step / 320, (y + .5) * step / 240, size / 320, size / 240]))).flat(2));

export type PrivacyBox = { x: number; y: number; width: number; height: number };
export function decodePlateBoxes(loc: ArrayLike<number>, conf: ArrayLike<number>, iou: ArrayLike<number>): PrivacyBox[] {
  const candidates: (PrivacyBox & {confidence: number})[] = [];
  platePriors.forEach(([x,y,width,height], index) => {
    const confidence = Math.sqrt(conf[index * 2 + 1] * Math.max(0, Math.min(iou[index], 1)));
    if (!(confidence >= .60)) return;
    const corners = [4,6,10,12].map((offset) => [
      x + loc[index*14 + offset] * .1 * width,
      y + loc[index*14 + offset + 1] * .1 * height,
    ]);
    const left = Math.max(0, Math.min(...corners.map((point) => point[0])));
    const right = Math.min(1, Math.max(...corners.map((point) => point[0])));
    const top = Math.max(0, Math.min(...corners.map((point) => point[1])));
    const bottom = Math.min(1, Math.max(...corners.map((point) => point[1])));
    if (right - left > .015 && bottom - top > .006) candidates.push({
      x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, confidence,
    });
  });
  const kept: PrivacyBox[] = [];
  for (const box of candidates.sort((a,b) => b.confidence - a.confidence)) {
    const duplicate = kept.some((other) => {
      const width = Math.max(0, Math.min(box.x + box.width/2, other.x + other.width/2) -
        Math.max(box.x - box.width/2, other.x - other.width/2));
      const height = Math.max(0, Math.min(box.y + box.height/2, other.y + other.height/2) -
        Math.max(box.y - box.height/2, other.y - other.height/2));
      return width*height / Math.max(.00001, box.width*box.height + other.width*other.height - width*height) > .3;
    });
    if (!duplicate) kept.push(box);
    if (kept.length === 8) break;
  }
  return kept;
}

export async function plateBoxes(session: InferenceSession, frame: HTMLCanvasElement) {
  const image = pixels(frame, 320, 240).getImageData(0,0,320,240);
  const tensors = await session.run({input: channels(image, 1, true)});
  return decodePlateBoxes(tensors.loc.data as Float32Array, tensors.conf.data as Float32Array, tensors.iou.data as Float32Array);
}

export async function repairPicture(session: InferenceSession, frame: HTMLCanvasElement,
    brush: number[][], columns: number, rows: number) {
  const size = 512, area = size * size;
  const context = pixels(frame, size, size);
  const raster = new Uint8Array(columns * rows);
  for (const [y, ...spans] of brush) for (let i = 0; i + 1 < spans.length; i += 2)
    raster.fill(1, y * columns + spans[i], y * columns + spans[i + 1]);
  const mask = new Float32Array(area);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    mask[y * size + x] = raster[Math.floor(y * rows / size) * columns + Math.floor(x * columns / size)];
  const tensors = await session.run({ image: channels(context.getImageData(0, 0, size, size), 255),
    mask: new Tensor("float32", mask, [1, 1, size, size]) });
  const data = tensors.output.data as Float32Array;
  if (data.length !== area * 3 || data.some((value) => !Number.isFinite(value))) throw new Error("The repair model returned an invalid image.");
  const output = context.createImageData(size, size);
  for (let i = 0; i < area; i++) {
    for (let channel = 0; channel < 3; channel++) output.data[i * 4 + channel] = data[channel * area + i];
    output.data[i * 4 + 3] = 255;
  }
  context.putImageData(output, 0, 0);
  const corrected = document.createElement("canvas");
  corrected.width = frame.width;
  corrected.height = frame.height;
  corrected.getContext("2d")!.drawImage(context.canvas, 0, 0, frame.width, frame.height);
  return corrected;
}
