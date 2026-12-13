import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const timeout = 30_000;
const toolRoot = process.env.CUTLANE_TEST_NODE_MODULES;
assert.ok(toolRoot && process.argv[2], "Provide the Playwright tools directory and Cutlane executable.");
const { chromium } = createRequire(join(toolRoot, "package.json"))("playwright-core");
const folder = await mkdtemp(join(tmpdir(), "cutlane-native-photo-"));
const project = join(folder, "Photo Project.clphoto");
const broken = join(folder, "Damaged.clphoto");
await writeFile(broken, "{", "utf8");

async function waitFor(name, predicate, maxTime = timeout) {
  const start = Date.now();
  while (Date.now() - start < maxTime) {
    if (await predicate()) return;
    await delay(150);
  }
  throw new Error(`Timed out waiting for ${name}.`);
}

const server = createServer();
await new Promise((done, fail) => {
  server.once("error", fail);
  server.listen(0, "127.0.0.1", done);
});
const { port } = server.address();
await new Promise((done) => server.close(done));
const endpoint = `http://127.0.0.1:${port}`;
const executable = resolve(process.argv[2]);
const editor = spawn(executable, [], {
  cwd: dirname(executable),
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`,
    WEBVIEW2_USER_DATA_FOLDER: join(folder, "WebView"),
  },
  stdio: "ignore",
});
editor.on("error", (error) => console.error(error));
let browser;

async function native(action, path) {
  const args = [
    "-NoProfile", "-NonInteractive", "-STA", "-ExecutionPolicy", "Bypass", "-File",
    fileURLToPath(new URL("./native-photo-windows.ps1", import.meta.url)),
    "-EditorId", String(editor.pid), "-Action", action,
  ];
  if (path) args.push("-FilePath", path);
  try {
    await exec("powershell.exe", args, { timeout, windowsHide: true });
  } catch (error) {
    throw new Error(`${action} failed. ${error.stderr ?? error.message}`, { cause: error });
  }
}

try {
  await waitFor("Cutlane's WebView2 debugging endpoint", async () => {
    if (editor.exitCode !== null) throw new Error(`Cutlane exited with ${editor.exitCode}.`);
    try { return (await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1_000) })).ok; }
    catch { return false; }
  }, 45_000);
  browser = await chromium.connectOverCDP(endpoint, { timeout });
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? await context.waitForEvent("page", { timeout });
  page.setDefaultTimeout(timeout);

  const photoTool = page.getByRole("button", { name: /^Photo editor$/i }).first();
  await photoTool.click();
  const studio = page.getByRole("region", { name: "Photo editor" });
  const photoTitle = studio.locator(".photo-doc-title");
  const save = studio.getByRole("button", { name: "Save", exact: true });
  const open = studio.getByRole("button", { name: "Open project", exact: true });
  const newCanvas = studio.locator(".photo-bar").getByRole("button", { name: "New canvas", exact: true });
  const layers = studio.getByRole("tab", { name: /^Layers/ });
  const dirty = () => waitFor("unsaved edit", async () => (await photoTitle.textContent()).includes("•"));
  const clean = () => waitFor("saved canvas", async () => !(await photoTitle.textContent()).includes("•"));

  await newCanvas.click();
  await layers.click();
  await studio.getByTitle("Add shape layer").click();
  await dirty();
  await save.click();
  await native("Cancel");
  await waitFor("Save re-enabled after cancellation", () => save.isEnabled());
  await dirty();
  await assert.rejects(readFile(project), { code: "ENOENT" });
  console.log("Canceled native Save and preserved the dirty canvas.");

  await save.click();
  await native("Save", project);
  await clean();
  const original = JSON.parse(await readFile(project, "utf8"));
  assert.ok(original.layers.some((layer) => layer.kind === "shape"));
  await studio.getByTitle("Add text layer").click();
  await save.click();
  await clean();
  const latest = JSON.parse(await readFile(project, "utf8"));
  assert.equal(latest.layers.length, original.layers.length + 1);
  assert.ok(latest.layers.some((layer) => layer.kind === "text"));
  console.log("Saved with the native dialog, then overwrote the same project with the added text layer.");

  await newCanvas.click();
  await open.click();
  await native("Cancel");
  await waitFor("Open re-enabled after cancellation", () => open.isEnabled());
  assert.match(await layers.textContent(), /\(1\)/);
  await open.click();
  await native("Open", project);
  await waitFor("all saved layers to reopen", async () => (await layers.textContent()).includes(`(${latest.layers.length})`));
  await studio.getByTitle("Add shape layer").click();
  await open.click();
  await native("Open", broken);
  await studio.getByText(/damaged or not valid JSON/).waitFor();
  await dirty();
  console.log("Reopened the layered project. Canceled Open and a damaged project left the current canvas intact.");

  const closePrompt = page.waitForEvent("dialog");
  await native("Close");
  const close = await closePrompt;
  assert.match(close.message(), /unsaved Photo Studio changes/);
  await close.dismiss();
  await dirty();
  const keyPrompt = page.waitForEvent("dialog");
  await native("AltF4");
  const key = await keyPrompt;
  assert.match(key.message(), /unsaved Photo Studio changes/);
  await key.accept();
  await photoTool.waitFor();
  console.log("Verified Windows Close and Alt+F4 both prompt for unsaved Photo Studio changes.");

  await page.getByRole("button", { name: "Settings", exact: true }).first().click();
  const settings = page.locator(".settings-nav");
  await settings.getByRole("button", { name: "Updates", exact: true }).click();
  const check = page.getByRole("button", { name: "Check for updates", exact: true });
  await check.click();
  const status = page.locator(".app-update-status");
  await waitFor("native updater response", async () => {
    const detail = await status.textContent();
    if (await status.locator(".app-update-error").count()) throw new Error(detail);
    return /up to date|An update is available|Download incomplete|Download complete/.test(detail);
  }, 35_000);
  console.log(`Windows updater responded successfully. ${await status.textContent()}`);
  await settings.getByRole("button", { name: "General", exact: true }).click();
  await page.locator("#editor-local-only").check();
  await settings.getByRole("button", { name: "Updates", exact: true }).click();
  await waitFor("Local-only mode to disable updater checks", () => check.isDisabled());
  console.log("Confirmed Local-only mode disables manual update checks.");
} finally {
  editor.kill();
  await browser?.close().catch(() => {});
}
