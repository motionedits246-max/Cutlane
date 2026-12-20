// Resolve the same extensionless TypeScript and JSON imports as Vite, scoped to
// the editor's module graph. Node 24 handles type stripping.
import { registerHooks } from "node:module";
const source = new URL("../../src/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(source) && specifier.startsWith("./")) {
      if (specifier.endsWith(".json")) return { ...next(specifier, context), importAttributes: { type: "json" } };
      if (!specifier.includes(".", 2)) return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});

const [project, engine, registry] = await Promise.all([
  import("./project.mjs"), import("./editor.mjs"), import("./tools.mjs"),
]).finally(() => hooks.deregister());
export const { executeTool } = project;
export const { history, model } = engine;
export const { tools, checkTool } = registry;
