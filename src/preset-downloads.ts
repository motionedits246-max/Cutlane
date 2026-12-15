import { localOnlyEnabled, presetRequest } from "./local-mode";
import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clipMotionProfile } from "./clip-motion";
import clipMotionStyles from "./clip-motion-styles.json";
import presetCuts from "./preset-cuts.json";
import presetEffects from "./preset-effects.json";
import textAnimations from "./text-animations.json";
import baseRecipes from "../preset-packs/v2/recipes.json";
import textSpecs from "../preset-packs/v2/text-recipes.json";
import { desktop } from "./desktop";
import { effects, looks, type Key } from "./model";
import { validTextKeys, validTextVisual, type TextVisual } from "./preset-text";

const releases = "https://github.com/motionedits246-max/Cutlane/releases/download/";
export type PresetKind = "text" | "transition" | "animation" | "effect" | "filter";
const kinds: PresetKind[] = ["text", "transition", "animation", "effect", "filter"];
type Shard = PresetKind | "catalog";

function assetUrl(shard: Shard, file: string) {
  const tag = shard === "catalog" ? "presets-v5" : `presets-v5-${shard}`;
  return `${releases}${tag}/${file}`;
}

export const cuts = ["dissolve", "wipe", "wipe-left", "wipe-down", "wipe-up", "diagonal", "iris", "box", "barn"] as const;
export type CutKind = (typeof cuts)[number] | keyof typeof presetCuts;
export type Recipe = {
  duration: number;
  operation?: string;
  size?: number;
  x?: number;
  y?: number;
  color?: string;
  sample?: string;
  visual?: TextVisual;
  keys?: Key[];
  outline?: boolean;
  box?: boolean;
  motion?: "scale" | "slide" | "rise" | "drop" | "crawl" | "roll";
  enter?: boolean;
  exit?: boolean;
  style?: "fade" | "zoom";
};
export type Preset = {
  id: string;
  kind: PresetKind;
  name: string;
  category: string;
  tags?: string[];
  description?: string;
  package?: string;
  bundle?: string;
  offset?: number;
  length?: number;
  tile?: number;
  atlas?: number;
};
type Atlas = { file: string; columns: number; rows: number; frames: number };
type AtlasPages = Partial<Record<PresetKind, Atlas[]>>;
type Catalog = { version: 4; entries: Preset[]; atlases: AtlasPages };
export type PresetStatus = "ready" | "loading" | "download" | "unavailable";

const editorEffectIds = new Set([
  "recipe-grain",
  "luma-key",
  "difference-key",
  "track-matte",
  "secondary-grade",
  "input-lut",
  "output-lut",
]);
const visualSpecKeys = new Set([
  "style", "layout", "align", "font", "plate", "boxColor",
  "reveal", "revealTime", "count", "scrollPeriod", "mask", "axis", "blurIn", "animation",
]);
const clampDuration = (value: unknown, fallback = 0.5) =>
  Math.max(0.05, Math.min(30, typeof value === "number" && Number.isFinite(value) ? value : fallback));

const bundledRecipeCache = new Map<string, Recipe | null>();

export function bundledRecipe(kind: PresetKind, id: string): Recipe | undefined {
  const key = `${kind}/${id}`;
  if (bundledRecipeCache.has(key)) return bundledRecipeCache.get(key) ?? undefined;
  let candidate: unknown;
  if (kind === "filter") {
    if (looks.some((item) => item.id === id)) candidate = { duration: 4, operation: id };
  } else if (kind === "effect") {
    if (!editorEffectIds.has(id) && Object.hasOwn(presetEffects, id)) {
      candidate = { duration: 4, operation: id };
    } else if (Object.hasOwn(baseRecipes.effect, id)) {
      const pair = (baseRecipes.effect as Record<string, string[]>)[id];
      candidate = { duration: 4, operation: pair[0] };
    } else if (effects.some((item) => item.id === id)) {
      candidate = { duration: 4, operation: id };
    }
  } else if (kind === "transition") {
    if (Object.hasOwn(presetCuts, id)) {
      const cut = (presetCuts as Record<string, { duration?: number }>)[id];
      candidate = { operation: id, duration: clampDuration(cut.duration, 0.5) };
    } else if (Object.hasOwn(baseRecipes.transition, id)) {
      const pair = (baseRecipes.transition as Record<string, (string | number)[]>)[id];
      candidate = { operation: String(pair[0]), duration: clampDuration(pair[1], 0.5) };
    } else if (cuts.some((cut) => cut === id)) {
      candidate = { operation: id, duration: 0.6 };
    }
  } else if (kind === "animation") {
    if (Object.hasOwn(clipMotionStyles, id)) {
      const style = (clipMotionStyles as Record<string, { duration?: number }>)[id];
      candidate = { operation: id, duration: clampDuration(style.duration, 0.5) };
    } else if (Object.hasOwn(baseRecipes.animation, id)) {
      const rec = (baseRecipes.animation as Record<string, (string | boolean)[]>)[id];
      candidate = { duration: 0.65, style: rec[2], enter: Boolean(rec[3]), exit: Boolean(rec[4]) };
    }
  } else if (kind === "text") {
    if (Object.hasOwn(baseRecipes.text, id)) {
      candidate = (baseRecipes.text as Record<string, unknown>)[id];
    } else if (Object.hasOwn(textSpecs, id)) {
      const raw = (textSpecs as Record<string, Record<string, unknown>>)[id];
      const base: Record<string, unknown> = {};
      const visual: Record<string, unknown> = {};
      for (const [field, val] of Object.entries(raw)) {
        if (visualSpecKeys.has(field)) visual[field] = val;
        else base[field] = val;
      }
      candidate = Object.keys(visual).length ? { ...base, visual } : base;
    } else if (Object.hasOwn(textAnimations, id)) {
      const anim = (textAnimations as Record<string, { name: string; unit?: string; renderer?: string; speech?: boolean }>)[id];
      const multilined = anim.unit === "line" || id === "ta044";
      let sample = multilined ? "Look closer\nFollow the light\nFind the story" : anim.name;
      if (anim.renderer === "canvas") {
        if (anim.speech) sample = "Make a great idea happen!";
        else if (anim.unit === "word") sample = id === "ta062" ? "Make Contact" : "Ready Set Create";
        else if (anim.unit === "letter") sample = anim.name.replace(" Letters", "");
      }
      if (id === "ta074") sample = "Make the cut\nFind the light\nKeep moving";
      if (id === "ta083") sample = "> cutlane preview\n  Loading footage\n  Ready";
      candidate = {
        sample,
        duration: 4,
        size: 8,
        x: 0,
        y: 0,
        color: "#f5ebd4",
        visual: id === "ta083" ? { animation: { id }, font: "mono" } : { animation: { id } },
      };
    }
  }
  const valid = validRecipe(kind, candidate) ? candidate : null;
  bundledRecipeCache.set(key, valid);
  return valid ?? undefined;
}

let cachedFallbackCatalog: Catalog | undefined;
function getFallbackCatalog(): Catalog {
  if (cachedFallbackCatalog) return cachedFallbackCatalog;
  const entries: Preset[] = [];
  const seen = new Set<string>();
  const addEntry = (entry: Preset) => {
    const key = `${entry.kind}/${entry.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ ...entry, package: entry.package ?? "bundled" });
  };
  for (const [id, spec] of Object.entries(presetEffects as Record<string, { name?: string }>)) {
    if (editorEffectIds.has(id) || !spec?.name) continue;
    addEntry({ id, kind: "effect", name: spec.name, category: id.startsWith("fx") ? "Style library" : "Effects" });
  }
  for (const item of effects) addEntry({ id: item.id, kind: "effect", name: item.name, category: "Built-in" });
  for (const [id, cut] of Object.entries(presetCuts as Record<string, { name?: string; mode?: string }>)) {
    if (!cut?.name) continue;
    addEntry({ id, kind: "transition", name: cut.name, category: cut.mode ? cut.mode[0].toUpperCase() + cut.mode.slice(1) : "Transitions" });
  }
  for (const id of cuts) addEntry({ id, kind: "transition", name: id[0].toUpperCase() + id.slice(1).replace("-", " "), category: "Basic" });
  for (const [id, anim] of Object.entries(clipMotionStyles as Record<string, { name?: string; phase?: string }>)) {
    if (!anim?.name) continue;
    addEntry({ id, kind: "animation", name: anim.name, category: anim.phase ? anim.phase[0].toUpperCase() + anim.phase.slice(1) : "Motion" });
  }
  for (const [id, anim] of Object.entries(baseRecipes.animation as Record<string, (string | boolean)[]>)) {
    addEntry({ id, kind: "animation", name: String(anim[0]), category: String(anim[1] || "Motion") });
  }
  for (const [id, spec] of Object.entries(textSpecs as Record<string, { sample?: string }>)) {
    addEntry({ id, kind: "text", name: String(spec.sample ?? id).split("\n")[0].slice(0, 48), category: "Titles" });
  }
  for (const [id, anim] of Object.entries(textAnimations as Record<string, { name?: string }>)) {
    if (!anim?.name || !/^ta\d+$/.test(id)) continue;
    addEntry({ id, kind: "text", name: anim.name, category: "Text animations" });
  }
  for (const item of looks) {
    if (item.id === "none") continue;
    addEntry({ id: item.id, kind: "filter", name: item.name, category: "Looks" });
  }
  cachedFallbackCatalog = { version: 4, entries, atlases: {} };
  return cachedFallbackCatalog;
}

// Creator Pack renderers are bundled here, not advertised to older v5 clients.
const creatorIds = (prefix: string, start: number, count: number) =>
  new Set(Array.from({ length: count }, (_, i) => prefix + (start + i)));
const creatorSections = {
  transition: { ids: creatorIds("t", 501, 19), name: "Transitions" },
  animation: { ids: creatorIds("a", 101, 5), name: "Animations" },
  effect: { ids: creatorIds("fx", 101, 4), name: "Effects" },
  text: { ids: creatorIds("ta", 101, 3), name: "Text" },
  filter: undefined,
};
export function withBundledCreatorPack(catalog: Catalog = getFallbackCatalog()): Catalog {
  const creator = getFallbackCatalog().entries.filter(({ kind, id }) =>
    creatorSections[kind]?.ids.has(id) && bundledRecipe(kind, id));
  const add = new Map(creator.map((entry) => [
    `${entry.kind}/${entry.id}`,
    { ...entry, category: `Creator Pack · ${creatorSections[entry.kind]?.name}` },
  ]));
  const entries = catalog.entries.map((entry) => {
    const key = `${entry.kind}/${entry.id}`;
    const local = add.get(key);
    if (!local) return entry;
    add.delete(key);
    return { ...entry, category: local.category };
  });
  return { ...catalog, entries: [...entries, ...add.values()] };
}

const catalogKey = "cutlane.catalog.v5";
const recipesKey = "cutlane.recipes.v2";
const safeFile = /^(?:catalog\.json|recipes-[0-9a-f]{64}\.bin|atlas-[0-9a-f]{64}\.webp)$/;
const safeBundle = /^recipes-[0-9a-f]{64}\.bin$/;
const maxRecipe = 8192;
const maxBundle = maxRecipe * 50;
type RecipeRange = { offset: number; length: number; package: string };
const safeEntryId = /^[a-z0-9][a-z0-9-]{0,37}$/;
const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const shortText = (value: unknown, max: number): value is string =>
  typeof value === "string" && !!value.trim() && value.length <= max;

function load<T>(key: string): T | undefined {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; }
  catch { return undefined; }
}

function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* Retain the in-memory copy if the storage quota was reached. */ }
}

async function bytes(shard: Shard, file: string, range?: RecipeRange) {
  if (!safeFile.test(file) || (!!range !== safeBundle.test(file))) throw new Error("Invalid preset asset name.");
  const limit = range ? maxBundle : file === "catalog.json" ? 1_500_000 : 4_000_000;
  if (localOnlyEnabled()) throw new Error("Preset downloads are disabled in Local-only mode.");
  let data: ArrayBuffer;
  if (desktop) {
    data = await invoke<ArrayBuffer>("preset_asset", { shard, file, offset: range?.offset, length: range?.length });
  } else {
    const headers = range ? { Range: `bytes=${range.offset}-${range.offset + range.length - 1}` } : undefined;
    const request = presetRequest();
    try {
      const response = await fetch(assetUrl(shard, file), { signal: request.signal, headers });
      if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}.`);
      data = await response.arrayBuffer();
      if (range && response.status === 200 && data.byteLength <= maxBundle) {
        data = data.slice(range.offset, range.offset + range.length);
      }
    } finally { request.finish(); }
  }
  if (!(data instanceof ArrayBuffer) || data.byteLength === 0 || data.byteLength > limit ||
      (range && data.byteLength !== range.length)) throw new Error("Unexpected preset asset size.");
  const digest = (range?.package ?? file).match(/[0-9a-f]{64}/)?.[0];
  if (digest) {
    const actual = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (digest !== actual) throw new Error("The preset asset did not pass its integrity check.");
  }
  return data;
}

function validAtlas(value: unknown): value is Atlas {
  if (!value || typeof value !== "object") return false;
  const atlas = value as Atlas;
  return typeof atlas.file === "string" && /^atlas-[0-9a-f]{64}\.webp$/.test(atlas.file) &&
    Number.isInteger(atlas.columns) && bounded(atlas.columns, 1, 12) &&
    Number.isInteger(atlas.rows) && bounded(atlas.rows, 1, 50) &&
    Number.isInteger(atlas.frames) && bounded(atlas.frames, 1, 4);
}

export function parseCatalog(value: unknown): Catalog {
  const catalog = value as Catalog | undefined;
  if (catalog?.version !== 4 || !Array.isArray(catalog.entries) || !catalog.atlases ||
      !catalog.entries.length || catalog.entries.length > 5_000)
    throw new Error("The GitHub preset catalog has an unsupported format.");
  const atlases: AtlasPages = {};
  for (const kind of kinds) {
    const pages = catalog.atlases[kind];
    if (pages === undefined) continue;
    if (!Array.isArray(pages) || pages.length > 100 || !pages.every(validAtlas))
      throw new Error("A preview sheet is invalid.");
    atlases[kind] = pages;
  }
  const entries = new Set<string>();
  for (const entry of catalog.entries) {
    if (!entry || !kinds.includes(entry.kind) || typeof entry.id !== "string" || !safeEntryId.test(entry.id) ||
        !shortText(entry.name, 120) || !shortText(entry.category, 120) ||
        (entry.tags !== undefined && (!Array.isArray(entry.tags) || entry.tags.length > 12 || !entry.tags.every((tag) => shortText(tag, 30)))) ||
        (entry.description !== undefined && !shortText(entry.description, 800)) ||
        entries.has(`${entry.kind}/${entry.id}`))
      throw new Error("The preset catalog contains an invalid entry.");
    entries.add(`${entry.kind}/${entry.id}`);
    if (entry.package !== undefined) {
      const page = entry.atlas;
      const atlas = typeof page === "number" && Number.isInteger(page) ? atlases[entry.kind]?.[page] : undefined;
      if (typeof entry.package !== "string" || !/^recipe-[0-9a-f]{64}\.json$/.test(entry.package) ||
          typeof entry.bundle !== "string" || !safeBundle.test(entry.bundle) ||
          !Number.isInteger(entry.offset) || !bounded(entry.offset, 0, maxBundle - 1) ||
          !Number.isInteger(entry.length) || !bounded(entry.length, 1, maxRecipe) ||
          entry.offset + entry.length > maxBundle || !atlas ||
          !Number.isInteger(entry.tile) || !bounded(entry.tile, 0, atlas.rows * atlas.columns - 1))
        throw new Error("The preset catalog contains an invalid download.");
    }
  }
  return { ...catalog, atlases };
}

export function validRecipe(kind: PresetKind, value: unknown): value is Recipe {
  if (!value || typeof value !== "object") return false;
  const recipe = value as Recipe;
  if (!bounded(recipe.duration, 0.05, 30)) return false;
  if (kind === "text")
    return bounded(recipe.size, 1, 30) && bounded(recipe.y, -100, 100)
      && (recipe.x === undefined || bounded(recipe.x, -100, 100))
      && /^#[0-9a-f]{6}$/i.test(recipe.color ?? "") && shortText(recipe.sample, 200)
      && (recipe.visual === undefined || validTextVisual(recipe.visual))
      && (recipe.keys === undefined || validTextKeys(recipe.keys, recipe.duration))
      && (recipe.outline === undefined || typeof recipe.outline === "boolean")
      && (recipe.box === undefined || typeof recipe.box === "boolean")
      && (recipe.motion === undefined || ["scale", "slide", "rise", "drop", "crawl", "roll"].includes(recipe.motion));
  if (kind === "animation")
    return !!clipMotionProfile(recipe.operation) || (recipe.style === "fade" || recipe.style === "zoom")
      && typeof recipe.enter === "boolean" && typeof recipe.exit === "boolean"
      && (recipe.enter || recipe.exit);
  if (kind === "transition")
    return recipe.operation === "remove" || cuts.some((kind) => kind === recipe.operation)
      || (typeof recipe.operation === "string" && Object.hasOwn(presetCuts, recipe.operation));
  if (kind === "effect" && typeof recipe.operation === "string" && Object.hasOwn(presetEffects, recipe.operation)) return true;
  return (kind === "effect" ? effects : looks).some((item) => item.id === recipe.operation);
}

async function atlasBlob(shard: Shard, file: string) {
  let cache: Cache | undefined;
  try { cache = await caches.open("cutlane-previews-v2"); } catch { /* Cache is optional. */ }
  const request = new Request(assetUrl(shard, file));
  const cached = await cache?.match(request).catch(() => undefined)
    ?? await cache?.match(`${releases}presets-v4-${shard}/${file}`).catch(() => undefined)
    ?? await cache?.match(`${releases}presets-v3/${file}`).catch(() => undefined)
    ?? await cache?.match(`${releases}presets-v2/${file}`).catch(() => undefined);
  if (cached) return cached.blob();
  const blob = new Blob([await bytes(shard, file)], { type: "image/webp" });
  void cache?.put(request, new Response(blob)).catch(() => {});
  return blob;
}

export function usePresetDownloads(localOnly: boolean) {
  const [catalog, setCatalog] = useState<Catalog | undefined>(() => {
    try { return parseCatalog(load(catalogKey)); } catch { return getFallbackCatalog(); }
  });
  const [ready, setReady] = useState<Record<string, Recipe>>(() => load(recipesKey) ?? {});
  const [pending, setPending] = useState<string[]>([]);
  const requests = useRef(new Set<string>());
  const previews = useRef(new Map<string, string>());
  const previewRequests = useRef(new Set<string>());
  const active = useRef(true);
  const [, updatePreviews] = useState(0);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<"loading" | "live" | "offline">("loading");
  const [previewErrors, setPreviewErrors] = useState<PresetKind[]>([]);
  const catalogRequest = useRef(0);
  const effectiveCatalog = useMemo(() => withBundledCreatorPack(catalog), [catalog]);
  const entryIndex = useMemo(() => new Map(effectiveCatalog.entries.map((entry) =>
    [`${entry.kind}/${entry.id}`, entry])), [effectiveCatalog]);

  async function refresh() {
    const request = ++catalogRequest.current;
    if (localOnly) { setStatus("offline"); setCatalog((current) => current ?? getFallbackCatalog()); return; }
    setStatus("loading");
    setPreviewErrors([]);
    try {
      const raw: unknown = JSON.parse(new TextDecoder().decode(await bytes("catalog", "catalog.json")));
      const live = parseCatalog(raw);
      if (request !== catalogRequest.current) return;
      save(catalogKey, raw);
      setCatalog(live);
      setStatus("live");
    } catch {
      if (request !== catalogRequest.current) return;
      setCatalog((current) => current ?? getFallbackCatalog());
      setStatus("offline");
    }
    setRevision(request);
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      ++catalogRequest.current;
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current.clear();
    };
  }, []);
  useEffect(() => { void refresh(); }, [localOnly]);
  const loadPreview = useCallback(async (kind: PresetKind, shard: Shard, file: string) => {
    const key = `${shard}/${file}`;
    if (previews.current.has(key) || previewRequests.current.has(key)) return;
    if (localOnlyEnabled()) return;
    previewRequests.current.add(key);
    try {
      const blob = await atlasBlob(shard, file);
      if (!active.current) return;
      previews.current.set(key, URL.createObjectURL(blob));
      updatePreviews((count) => count + 1);
    } catch {
      if (active.current && status === "live" && !localOnlyEnabled()) {
        setPreviewErrors((old) => old.includes(kind) ? old : [...old, kind]);
      }
    } finally {
      previewRequests.current.delete(key);
    }
  }, [status]);

  function find(kind: PresetKind, id: string) {
    return entryIndex.get(`${kind}/${id}`);
  }
  function recipe(kind: PresetKind, id: string) {
    const file = find(kind, id)?.package;
    const value = file ? ready[file] : undefined;
    if (validRecipe(kind, value)) return value;
    return bundledRecipe(kind, id);
  }
  async function download(kind: PresetKind, id: string) {
    if (bundledRecipe(kind, id)) return;
    const { package: file, bundle, offset, length } = find(kind, id) ?? {};
    if (!file || !bundle || offset === undefined || length === undefined)
      throw new Error("This preset has no released recipe yet.");
    if (requests.current.has(file)) return;
    requests.current.add(file);
    setPending((items) => [...items, file]);
    try {
      const raw = await bytes(kind, bundle, { offset, length, package: file });
      const value: unknown = JSON.parse(new TextDecoder().decode(raw));
      if (!validRecipe(kind, value)) throw new Error("This recipe requires a different Cutlane version.");
      setReady((old) => {
        const update = { ...old, [file]: value };
        save(recipesKey, update);
        return update;
      });
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (/could not resolve host|timed out|failed to connect|network|curl/i.test(text)) {
        throw new Error("Offline: preset could not be downloaded from GitHub.");
      }
      throw error;
    } finally {
      requests.current.delete(file);
      setPending((items) => items.filter((item) => item !== file));
    }
  }
  function state(kind: PresetKind, id: string): PresetStatus {
    if (recipe(kind, id)) return "ready";
    const file = find(kind, id)?.package;
    return !file ? "unavailable" : localOnly ? "unavailable"
      : pending.includes(file) ? "loading" : "download";
  }
  function preview(entry: Preset) {
    if (entry.tile === undefined) return undefined;
    const atlas = effectiveCatalog.atlases[entry.kind]?.[entry.atlas ?? -1];
    if (!atlas) return undefined;
    const shard: Shard = entry.kind;
    return { atlas, url: previews.current.get(`${shard}/${atlas.file}`), tile: entry.tile,
      kind: entry.kind, shard, revision };
  }
  return { catalog: effectiveCatalog, status, localOnly, previewErrors, preview, loadPreview, refresh, find, recipe, download, state };
}
export type PresetLibrary = ReturnType<typeof usePresetDownloads>;
