import { snapshot, type Effect } from "./effect";

export const portableType = "cutlane.effect";
export const portableSuffix = ".cutlane-effect.json";
export const portableMaxBytes = 32 * 1024;
const recipeFields = ["version", "name", "frames", "fitA", "fitB", "curve"];
const revealFields = ["riseStart", "riseEnd", "revealEnd"];

const isRecord = (data: unknown): data is Record<string, unknown> =>
  !!data && typeof data === "object" && !Array.isArray(data);
function hasExactFields(data: Record<string, unknown>, fields: string[]) {
  return Object.keys(data).length === fields.length && fields.every((f) => Object.hasOwn(data, f));
}

export function exportPortableEffect(recipe: Effect) {
  // Current settings only. Neither history nor local bindings enter this envelope.
  return JSON.stringify({ format: portableType, version: 1, recipe: snapshot(recipe) }) + "\n";
}

export function importPortableEffect(text: string): Effect {
  if (new TextEncoder().encode(text).length > portableMaxBytes) throw new Error("The preset file is too large.");
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error("The preset file is not readable JSON."); }
  if (!isRecord(data) || !hasExactFields(data, ["format", "version", "recipe"]) ||
      data.format !== portableType || data.version !== 1 || !isRecord(data.recipe)) {
    throw new Error("This file is not a supported Cutlane effect preset.");
  }
  const recipe = data.recipe;
  const reveal = Object.hasOwn(recipe, "reveal");
  if (!hasExactFields(recipe, reveal ? [...recipeFields, "reveal"] : recipeFields) ||
      (reveal && (!isRecord(recipe.reveal) || !hasExactFields(recipe.reveal, revealFields)))) {
    throw new Error("This preset contains unsupported fields. A Cutlane effect can only contain settings.");
  }
  return snapshot(recipe);
}
