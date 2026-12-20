// The Windows editor only watches a new, explicitly selected local directory.
// No listening socket or command shell. Never connect a restricted file profile.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { checkTool } from "./runtime.mjs";

function requireFullSession() {
  if (process.env.CUTLANE_PROJECT_PATH || process.env.CUTLANE_AGENT ||
      ["TIMELINE", "COLOR", "ASSETS", "EXPORT"].some(k => /^(false|0)$/i.test(process.env["CUTLANE_ALLOW_" + k] ?? "")))
    throw new Error("Permission denied: use the restricted file bridge for desktop-generated profiles.");
}

export function launchDesktop(executable, session, project) {
  requireFullSession();
  if (process.platform !== "win32") throw new Error("Live mode needs the Windows build of Cutlane from this branch.");
  if (!session) throw new Error("Provide --session with a new private local directory.");
  const app = fs.realpathSync(executable);
  const file = project ? fs.realpathSync(project) : "";
  if (file && path.extname(file).toLowerCase() !== ".cutlane") throw new Error("Choose a .cutlane project.");
  const directory = path.resolve(session);
  fs.mkdirSync(directory, { mode: 0o700 });
  const child = spawn(app, [], { detached: true, stdio: "ignore", env: {
    ...process.env, CUTLANE_AGENT_DIR: directory, CUTLANE_AGENT_PROJECT: file,
  } });
  child.on("error", error => {
    console.error(JSON.stringify({ ok: false, error: error.message }));
    process.exitCode = 1;
  });
  child.once("spawn", () => {
    console.log(JSON.stringify({ ok: true, session: directory, pid: child.pid, status: "starting" }));
    child.unref();
  });
}

export function callDesktop(session, tool, args) {
  requireFullSession();
  const mode = checkTool(tool, args);
  if (!["desktop", "edit", "read", "inspect", "batch"].includes(mode) || args.projectPath || args.expectedRevision)
    throw new Error("Live tools use the active timeline. Use desktop.import_media, desktop.export and desktop.save for Windows I/O.");
  if (mode === "batch") for (const step of args.edits) checkTool(step.tool, step.args, true);
  const directory = fs.realpathSync(session);
  // Reject a missing entry before the editor can import a partial batch.
  if (tool === "desktop.import_media") {
    for (const file of args.paths) {
      if (!path.isAbsolute(file)) throw new Error(`Expected an absolute media path: ${file}`);
      const stat = fs.statSync(file, { throwIfNoEntry: false });
      if (!stat?.isFile() && !stat?.isDirectory()) throw new Error(`Media path unavailable: ${file}`);
    }
  }
  const id = randomUUID();
  const base = path.join(directory, id);
  const request = base + ".request";
  const response = base + ".response";
  const expires = Date.now() + 30000;
  fs.writeFileSync(base + ".tmp", JSON.stringify({ id, tool, args, expires }), { flag: "wx", mode: 0o600 });
  fs.renameSync(base + ".tmp", request);
  const wait = new Int32Array(new SharedArrayBuffer(4));
  try {
    while (!fs.existsSync(response)) {
      if (Date.now() > expires && fs.existsSync(request))
        throw new Error("No response from the Windows editor. Check the session and the app version.");
      if (Date.now() > expires + 120000)
        throw new Error("The editor accepted this request but has not finished. Inspect state before retrying.");
      Atomics.wait(wait, 0, 0, 60);
    }
    const reply = JSON.parse(fs.readFileSync(response, "utf8"));
    if (!reply.ok) throw new Error(reply.error || "Desktop action failed.");
    return { ok: true, tool, ...reply.result };
  } finally {
    fs.rmSync(request, { force: true });
    fs.rmSync(response, { force: true });
  }
}
