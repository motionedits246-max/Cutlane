// Package the same source graph used by the CLI in the single .mjs file
// exported from AI Studio. Collect dependencies at build time without npm.
import { registerHooks } from "node:module";
import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url).href;
const source = {};
function collect(url) {
  if (url.startsWith(root)) source[url.slice(root.length)] = readFileSync(new URL(url), "utf8");
}
const hooks = registerHooks({
  load(url, context, next) {
    collect(url);
    return next(url, context);
  },
});
await import("./agent/windows.mjs");
hooks.deregister();
collect(new URL("./cutlane-ai-cli.mjs", import.meta.url).href);
collect(new URL("../package.json", import.meta.url).href);

const payload = gzipSync(JSON.stringify(source)).toString("base64");
const bundle = `#!/usr/bin/env node
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
const sources = JSON.parse(gunzipSync(Buffer.from("${payload}", "base64")));
const root = new URL("./.cutlane-embedded/", import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("node:")) return next(specifier, context);
    const url = new URL(specifier, context.parentURL).href;
    if (!url.startsWith(root) || !Object.hasOwn(sources, url.slice(root.length))) throw new Error("Missing Cutlane module: " + specifier);
    return { url, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(root)) return next(url, context);
    const format = url.endsWith(".ts") ? "module-typescript" : url.endsWith(".json") ? "json" : "module";
    return { source: sources[url.slice(root.length)], format, shortCircuit: true };
  },
});
await import(root + "scripts/cutlane-ai-cli.mjs");
hooks.deregister();
`;
writeFileSync(process.argv[2], bundle);
