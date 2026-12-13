import { localScreens, readModelFrames } from "./local-picture-models";
import { createPictureSession, plateBoxes, type PrivacyBox } from "./onnx-picture-models";
import { linkFaceSamples, type FaceTrack } from "./face-motion";
import type { Asset, Clip } from "./model";

export async function scanPrivacy(asset: Asset, clip: Clip, fps: number, type: "plates" | "screens",
    signal: AbortSignal, progress: (text: string) => void) {
  const interval = Math.max(1, Math.round(fps / 8)) / fps;
  const count = asset.kind === "image" ? 1 : Math.ceil(clip.length / interval);
  if (count > 720 || count < 1) throw new Error("Use a clip up to 90 seconds for privacy analysis.");
  progress(type === "plates" ? "Preparing the license plate model" : "Preparing the screen model");
  const screens = type === "screens" ? await localScreens() : undefined;
  const plates = type === "plates" ? await createPictureSession("plates") : undefined;
  const tracks: FaceTrack[] = [];
  try {
    let index = 0;
    await readModelFrames(asset, clip, fps, Array.from({length: count}, (_, i) => i * interval), signal, async (frame, at) => {
      if (index++ % 8 === 0) progress(`Scanning ${type} · ${index} of ${count} frames`);
      let boxes: PrivacyBox[] = [];
      if (screens) boxes = screens.detect(frame).detections.flatMap(({ boundingBox }) => {
        if (!boundingBox) return [];
        const {originX, originY, width, height} = boundingBox;
        return [{ x: (originX + width/2) / frame.width, y: (originY + height/2) / frame.height,
          width: width / frame.width, height: height / frame.height }];
      });
      if (plates) boxes = await plateBoxes(plates, frame);
      linkFaceSamples(tracks, boxes.map((box) => ({ ...box, at, mouth: 0, eyes: [] })),
        frame.width / frame.height, interval * 2.2);
    }, 640);
  } finally {
    screens?.close();
    await plates?.release();
  }
  return {tracks, interval};
}
