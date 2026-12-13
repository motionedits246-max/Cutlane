import { localFaces, readModelFrames } from "./local-picture-models";
import { describeFace, linkFaceSamples, type FaceTrack } from "./face-motion";
import type { Asset, Clip } from "./model";

export async function scanFaces(asset: Asset, clip: Clip, fps: number, signal: AbortSignal, status: (message: string) => void,
    keepSingleDetections = false) {
  const interval = Math.max(1, Math.round(fps / 10)) / fps;
  const count = asset.kind === "image" ? 1 : Math.ceil(clip.length / interval);
  if (count > 900 || count < 1) throw new Error("Use a clip up to 90 seconds for face analysis.");
  status("Preparing the local face model…");
  const model = await localFaces();
  const tracks: FaceTrack[] = [];
  try {
    let index = 0;
    await readModelFrames(asset, clip, fps, Array.from({length: count}, (_, i) => i * interval), signal, (frame, at) => {
      if (index++ % 10 === 0) status(`Analyzing faces · ${index} of ${count} frames`);
      const aspect = frame.width / frame.height;
      const faces = model.detect(frame).faceLandmarks.flatMap((points) => describeFace(at, points, aspect) ?? []);
      if (faces.length) linkFaceSamples(tracks, faces, aspect, interval * 2.2);
    });
  } finally {
    model.close();
  }
  return { tracks: tracks.filter((track) => keepSingleDetections || track.length > 1 || count <= 2), interval };
}
