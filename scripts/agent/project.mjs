import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { model, editor, history } from "./editor.mjs";
import { inspectKeys } from "./edits.mjs";
import { executeEdit, inspect, validateProject } from "./session-edits.mjs";
import { checkTool } from "./tools.mjs";
import { probe, render } from "./media.mjs";

const revision = data => crypto.createHash("sha256").update(data).digest("hex");

function createProject(file, args) {
  const project = model.emptyProject();
  project.name = args.name ?? path.parse(file).name;
  if (args.mediaPath) {
    const asset = probe(args.mediaPath);
    Object.assign(project, editor.matchCanvas(asset, project.fps));
    project.assets.push(asset);
    const kind = asset.kind === "audio" ? "audio" : "video";
    project.clips.push(model.newClip(project.tracks.find(t => t.kind === kind), 0, asset));
  }
  for (const key of ["width", "height", "fps"]) if (args[key] !== undefined) project[key] = args[key];
  return project;
}

function updatedDocument(doc, project, next) {
  const prior = doc.history;
  // A full plan is one desktop undo. Preserve unfamiliar history formats intact.
  let saved = prior;
  if (!prior || (prior.version === 1 && Array.isArray(prior.past) && Array.isArray(prior.future))) {
    const state = history.restoreHistory(project, prior);
    if (!prior || (state.past.length === prior.past.length && state.future.length === prior.future.length))
      saved = history.saveHistory(history.recordEdit(state, () => next));
  }
  return doc.project ? { ...doc, project: next, history: saved } : { ...next, history: saved };
}

function save(file, document, expected) {
  const data = JSON.stringify(document, null, 2) + "\n";
  const temp = path.join(path.dirname(file), `.cutlane-${model.uid()}.tmp`);
  const lock = file + ".agent.lock";
  const fd = fs.openSync(lock, "wx");
  try {
    fs.writeFileSync(temp, data, { flag: "wx", flush: true, mode: expected ? fs.statSync(file).mode : 0o600 });
    if (expected) {
      if (revision(fs.readFileSync(file)) !== expected) throw new Error("Project changed on disk. Inspect again.");
      fs.renameSync(temp, file);
    } else {
      fs.linkSync(temp, file);
    }
    return revision(data);
  } finally {
    fs.closeSync(fd);
    fs.rmSync(lock, { force: true });
    fs.rmSync(temp, { force: true });
  }
}

function projectPath(request, scope, create) {
  if (!request && !scope) throw new Error("Provide --project <file.cutlane> or projectPath.");
  const file = request ? (create ? path.resolve(request) : fs.realpathSync(request)) : scope;
  if (scope && file !== scope) throw new Error("This bridge profile is limited to its selected Cutlane project.");
  if (path.extname(file).toLowerCase() !== ".cutlane") throw new Error("Choose a .cutlane project file.");
  if (create && fs.existsSync(file)) throw new Error("Project already exists. Choose a new file.");
  return file;
}

export function executeTool(tool, args = {}, fallbackProjectPath, output) {
  const mode = checkTool(tool, args);
  if (mode === "desktop") throw new Error("Start the Windows editor with --launch-desktop and pass --session DIR.");
  const scopedInput = process.env.CUTLANE_PROJECT_PATH?.trim();
  const scope = scopedInput ? fs.realpathSync(scopedInput) : undefined;
  if (scope && path.extname(scope).toLowerCase() !== ".cutlane")
    throw new Error("A bridge profile must point to a saved .cutlane project.");
  if (scope && (output || mode === "create" || mode === "import"))
    throw new Error("This bridge profile is limited to its selected Cutlane project and existing media.");
  if (output && !["edit", "import", "batch"].includes(mode)) throw new Error("--output is for saving edited projects only.");
  if (mode === "asset") return generateSvg(args, scope);
  const { projectPath: requested, dryRun, expectedRevision, ...params } = args;
  const create = mode === "create";
  const file = projectPath(requested ?? fallbackProjectPath, scope, create);
  const destination = output ? projectPath(output, undefined, true) : file;
  if (output && fs.realpathSync(path.dirname(file)) !== fs.realpathSync(path.dirname(destination)))
    throw new Error("Save the copy beside the original to preserve relative Media paths.");

  const raw = create ? null : fs.readFileSync(file);
  const stamp = raw && revision(raw);
  if (expectedRevision && expectedRevision !== stamp) throw new Error("Project changed on disk. Inspect again.");
  const doc = create ? createProject(file, params) : JSON.parse(raw.toString("utf8").replace(/^\uFEFF/, ""));
  const { history: _history, ...flat } = doc;
  const project = doc.project ? { version: doc.version, ...doc.project } : flat;
  validateProject(project);
  const result = { ok: true, tool, projectPath: destination };
  if (mode === "inspect") return { ...result, ...inspectKeys(project, tool, params) };
  if (mode === "read") return { ...result, revision: stamp, ...inspect(project) };
  if (mode === "export") {
    if (doc.project && params.engine !== "cuts") throw new Error("Native export needs a flat project saved by Cutlane.");
    return { ...result, ...render(project, file, params, !!scope) };
  }

  let next = project;
  if (mode === "import") {
    const asset = probe(params.mediaPath);
    next = { ...project, assets: [...project.assets, asset] };
    result.assetId = asset.id;
  } else if (!create) {
    const edit = executeEdit(project, tool, params, mode);
    next = edit.next;
    Object.assign(result, edit.result);
  }
  validateProject(next);
  result.dryRun = !!dryRun;
  result.revision = stamp;
  if (!dryRun) {
    const document = create ? next : updatedDocument(doc, project, next);
    result.revision = save(destination, document, output ? null : stamp);
  }
  return { ...result, state: inspect(next) };
}

function generateSvg(args, scope) {
  let out;
  if (scope) {
    const dir = path.dirname(scope);
    const name = path.basename(String(args.outPath || "")).replace(/\.svg$/i, "").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 64);
    out = path.join(dir, `${name || "cutlane-ai-asset"}-${crypto.randomUUID().slice(0, 8)}.svg`);
  } else {
    out = path.resolve(String(args.outPath || "cutlane-ai-asset.svg"));
  }
  const w = Math.min(8192, Math.max(16, Number(args.width) || 1920));
  const h = Math.min(8192, Math.max(16, Number(args.height) || 1080));
  const title = String(args.prompt || "CUTLANE STUDIO").replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#1c3b6a"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<text x="50%" y="50%" text-anchor="middle" fill="#eef2f6" font-family="system-ui,sans-serif" font-size="${Math.round(h * 0.065)}" font-weight="700">${title}</text>
</svg>`;
  fs.writeFileSync(out, svg, { encoding: "utf8", flag: "wx" });
  return { ok: true, tool: "assets.generate_svg_asset", output: out };
}
