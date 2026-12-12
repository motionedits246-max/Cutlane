import type { Asset, Project, SourceSubclip } from "./model";

export function personNames(text: string) {
  const names = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const name = line.trim().replace(/\s+/g, " ");
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  if (names.size > 20 || [...names.values()].some((name) => name.length > 64)) {
    throw new Error("Use up to 20 names with 64 characters or fewer per name.");
  }
  return [...names.values()];
}

export function personMatches(assets: readonly Asset[], query: string) {
  const needle = query.trim().toLowerCase();
  const results: { asset: Asset; shot?: SourceSubclip; names: string[] }[] = [];
  function collect(asset: Asset, names: string[], shot?: SourceSubclip) {
    if (names.some((name) => name.toLowerCase().includes(needle))) results.push({ asset, shot, names });
  }
  for (const asset of assets) {
    collect(asset, asset.organization?.people ?? []);
    for (const shot of asset.sourceRanges ?? []) collect(asset, shot.people ?? [], shot);
  }
  return results;
}

export function setPersonTags(project: Project, assetId: string, shotId: string, people: string[]) {
  const asset = project.assets.find(({ id }) => id === assetId);
  const shot = asset?.sourceRanges?.find(({ id }) => id === shotId);
  if (!asset || (shotId && !shot)) return project;
  const before = (shot ? shot.people : asset.organization?.people) ?? [];
  if (before.length === people.length && before.every((name, index) => name === people[index])) return project;
  const patched = shot
    ? { ...asset, sourceRanges: asset.sourceRanges!.map((range) => range === shot ? { ...range, people } : range) }
    : { ...asset, organization: { ...asset.organization, people } };
  return { ...project, assets: project.assets.map((item) => item === asset ? patched : item) };
}
