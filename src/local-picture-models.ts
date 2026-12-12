/// <reference types="vite/client" />
import { FaceLandmarker, FilesetResolver, InteractiveSegmenter, ObjectDetector } from "@mediapipe/tasks-vision";
import simdLoader from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import simdWasm from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";
import loader from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url";
import wasm from "../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url";
import { visionModel } from "./desktop";
import type { Asset, Clip } from "./model";
import { makeFrameReader } from "./frame-reader";

async function wasmFiles() {
  return await FilesetResolver.isSimdSupported()
    ? { wasmLoaderPath: simdLoader, wasmBinaryPath: simdWasm }
    : { wasmLoaderPath: loader, wasmBinaryPath: wasm };
}

export async function localFaces() {
  const [files, data] = await Promise.all([wasmFiles(), visionModel("faces")]);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(data), delegate: "CPU" },
    numFaces: 4,
    minFaceDetectionConfidence: .55,
    minFacePresenceConfidence: .55,
    runningMode: "IMAGE",
  });
}

export async function localPointMask() {
  const [files, data] = await Promise.all([wasmFiles(), visionModel("point-mask")]);
  return InteractiveSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(data), delegate: "CPU" },
    outputCategoryMask: true,
    outputConfidenceMasks: false,
  });
}

export async function localScreens() {
  const [files, data] = await Promise.all([wasmFiles(), visionModel("screens")]);
  return ObjectDetector.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: new Uint8Array(data), delegate: "CPU" },
    runningMode: "IMAGE",
    categoryAllowlist: ["tv", "laptop", "cell phone"],
    scoreThreshold: .32,
    maxResults: 8,
  });
}

export async function readModelFrames(asset: Asset, clip: Clip, fps: number, times: number[],
    signal: AbortSignal, read: (picture: HTMLCanvasElement, at: number) => void | Promise<void>, size = 480) {
  const source = { ...asset, path: asset.optimized ?? asset.proxy ?? asset.path };
  const reader = makeFrameReader(source, [], asset.width, asset.height, fps, size);
  const raw: Clip = { ...clip, fit: "stretch", sourceCrop: undefined, effects: [], chromaKey: undefined, motions: undefined,
    shutterAngle: undefined, retimeCurve: undefined };
  const abort = () => reader.dispose();
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (const at of times) {
      signal.throwIfAborted();
      await reader.paint(raw, at);
      signal.throwIfAborted();
      await read(reader.picture, at);
      // Allow repaint and cancellation between seeks and inference calls.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    signal.removeEventListener("abort", abort);
    reader.dispose();
  }
}
