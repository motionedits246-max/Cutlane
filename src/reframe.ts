import { animationScale, clamp, poseAt, type Asset, type Clip, type Key } from "./model";

export function reframeSourcePoint(
  clip: Clip, asset: Asset, width: number, height: number, x: number, y: number,
) {
  const pose = poseAt(clip, 0);
  const fit = clip.fit === "cover" ? Math.max : Math.min;
  const sizing = fit(width / asset.width, height / asset.height);
  const zoom = pose.scale * animationScale(clip, 0) / 100;
  const shownWidth = (clip.fit === "stretch" ? width : sizing * asset.width) * zoom;
  const shownHeight = (clip.fit === "stretch" ? height : sizing * asset.height) * zoom;
  const dx = width * (x - pose.x) / 100, dy = height * (y - pose.y) / 100;
  const angle = pose.rotation * Math.PI / 180;
  const sourceX = (dx * Math.cos(angle) + dy * Math.sin(angle)) * (clip.flipX ? -1 : 1) / shownWidth * 100;
  const sourceY = (-dx * Math.sin(angle) + dy * Math.cos(angle)) * (clip.flipY ? -1 : 1) / shownHeight * 100;
  if (!Number.isFinite(sourceX) || !Number.isFinite(sourceY) || Math.abs(sourceX) >= 50 || Math.abs(sourceY) >= 50)
    throw new Error("Pick a point inside the footage.");
  return { x: sourceX, y: sourceY };
}

export function reframeClip(clip: Clip, asset: Asset, tracked: Key[], width: number, height: number): Clip {
  const xRatio = width / asset.width, yRatio = height / asset.height;
  const scale = Math.max(xRatio, yRatio);
  const zoom = 100 * scale / Math.min(xRatio, yRatio);
  if (!Number.isFinite(zoom) || zoom > 400)
    throw new Error("This aspect ratio needs a zoom beyond 400%. Crop the source or choose a wider canvas.");
  const visibleX = asset.width * scale / width, visibleY = asset.height * scale / height;
  const keys = new Map<number, Key>(
    clip.keys.filter((key) => key.opacity !== undefined).map(({ at, opacity }) => [at, { at, opacity }]),
  );
  for (const key of tracked) {
    const x = clamp(-(key.x ?? 0) * visibleX * (clip.flipX ? -1 : 1), (1 - visibleX) * 50, (visibleX - 1) * 50);
    const y = clamp(-(key.y ?? 0) * visibleY * (clip.flipY ? -1 : 1), (1 - visibleY) * 50, (visibleY - 1) * 50);
    keys.set(key.at, { ...keys.get(key.at), at: key.at, x, y });
  }
  const initial = keys.get(0);
  return { ...clip, x: initial?.x ?? 0, y: initial?.y ?? 0,
    fit: "contain", scale: zoom, rotation: 0, crop: undefined, zoomIn: undefined, zoomOut: undefined,
    keys: [...keys.values()].sort((a, b) => a.at - b.at), interpolation: "linear" };
}
