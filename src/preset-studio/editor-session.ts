import type { Asset } from "../model";

/** A locally derived cutout or reverse proxy does not consume another import slot. */
export function studioSources(assets: readonly Asset[]): Asset[] {
  return assets.filter((asset) => !asset.originalAssetId && !asset.reversedFrom);
}
export const MAX_STUDIO_SOURCES = 2;
