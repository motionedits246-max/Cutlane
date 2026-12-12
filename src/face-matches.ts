import { localFaces, readModelFrames } from "./local-picture-models";
import { alignFace, createPictureSession, faceSignature, faceSimilarity } from "./onnx-picture-models";
import { describeFace } from "./face-motion";
import { newClip, uid, type Asset, type Clip, type Project, type Track } from "./model";

export type FaceMatch = { asset: Asset; at: number; score: number };

export async function findFaceMatches(reference: Asset, at: number, assets: readonly Asset[], fps: number,
    signal: AbortSignal, progress: (text: string) => void): Promise<FaceMatch[]> {
  const faceModel = await localFaces();
  try {
    const identity = await createPictureSession("identity");
    try {
      const track = {id: "face-scan", kind: "video"} as Track;
      const analysisClip = (asset: Asset): Clip => ({
        ...newClip(track, 0, asset), source: 0, length: asset.duration,
      });
      let signature: Float32Array | undefined;
      await readModelFrames(reference, analysisClip(reference), fps, [at], signal, async (frame) => {
        const faces = faceModel.detect(frame).faceLandmarks.filter((face) => describeFace(0, face, frame.width/frame.height));
        if (faces.length !== 1) throw new Error("Choose a reference frame that shows one clear face.");
        signature = await faceSignature(identity, alignFace(frame, faces[0]));
      }, 640);
      if (!signature) throw new Error("Could not read the reference face.");
      const found: FaceMatch[] = [];
      for (const [index, asset] of assets.entries()) {
        signal.throwIfAborted();
        progress(`Looking for the reference face · ${index + 1} of ${assets.length}`);
        const range = asset.initialRange ?? {start: 0, end: asset.duration};
        const times = asset.kind === "image" ? [0] : [0.12, .39, .63, .88].map((part) => range.start + part*(range.end-range.start));
        let best: FaceMatch | undefined;
        try {
          await readModelFrames(asset, analysisClip(asset), fps, times, signal, async (frame, at) => {
            for (const face of faceModel.detect(frame).faceLandmarks) {
              if (!describeFace(at, face, frame.width/frame.height)) continue;
              const score = faceSimilarity(signature!, await faceSignature(identity, alignFace(frame, face)));
              if (score >= .52 && (!best || score > best.score)) best = { asset, at, score };
            }
          }, 640);
        } catch {
          signal.throwIfAborted();
          continue;
        }
        if (best) found.push(best);
      }
      return found.sort((a,b) => b.score - a.score);
    } finally {
      await identity.release();
    }
  } finally {
    faceModel.close();
  }
}

export function addReviewedFaceTag(project: Project, match: FaceMatch, name: string) {
  const assets = project.assets.map((asset) => {
    if (asset.id !== match.asset.id || asset.path !== match.asset.path) return asset;
    const names = (values: string[] = []) => values.some((value) => value.toLocaleLowerCase() === name.toLocaleLowerCase())
      ? values : [...values, name];
    if (asset.kind === "image") return {...asset, organization: {...asset.organization, people: names(asset.organization?.people)}};
    const shot = asset.sourceRanges?.find(({ start, end }) => match.at >= start && match.at < end);
    if (shot) return {...asset, sourceRanges: asset.sourceRanges?.map((item) => item === shot ? {...item, people: names(item.people)} : item)};
    const start = Math.max(0, Math.round((match.at - .45) * project.fps) / project.fps);
    const end = Math.min(asset.duration, Math.max(start + 1/project.fps, Math.round((match.at + .55) * project.fps) / project.fps));
    if (end <= start) return asset;
    return {...asset, sourceRanges: [...(asset.sourceRanges ?? []), {id: uid(), name, start, end, people:[name]}]};
  });
  return { ...project, assets };
}
