import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const [browser, ffprobe = "ffprobe"] = process.argv.slice(2);
if (!browser) throw new Error("Usage: node scripts/check-virtual-capture.mjs <Chromium executable> [ffprobe executable]");
const root = resolve("dist");
await access(join(root, "index.html"));
const profile = await mkdtemp(join(tmpdir(), "cutlane-capture-"));
const types = new Map([[".html", "text/html"], [".js", "text/javascript"], [".css", "text/css"],
  [".webp", "image/webp"], [".png", "image/png"], [".wav", "audio/wav"]]);
const server = createServer((request, response) => {
  const route = new URL(request.url, "http://localhost").pathname;
  const path = resolve(root, route === "/" ? "index.html" : `.${route}`);
  if (!path.startsWith(root + sep)) { response.writeHead(404).end(); return; }
  const stream = createReadStream(path);
  stream.once("open", () => {
    response.setHeader("Content-Type", types.get(extname(path)) ?? "application/octet-stream");
    stream.pipe(response);
  });
  stream.once("error", () => response.writeHead(404).end());
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const pageUrl = `http://127.0.0.1:${server.address().port}/`;
const args = ["--headless", "--disable-gpu", "--disable-dev-shm-usage", "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
  `--user-data-dir=${profile}`, "about:blank"];
if (process.env.CUTLANE_CAPTURE_TEST_NO_SANDBOX === "1") args.unshift("--no-sandbox");
const chromium = spawn(browser, args, { stdio: "ignore", windowsHide: true });
const closed = new Promise((done) => { chromium.once("exit", done); chromium.once("error", done); });
let socket;

async function poll(probe, title) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await probe();
    if (result) return result;
    await wait(100);
  }
  throw new Error(`Timed out waiting for ${title}.`);
}

// Instrument the IPC boundary on the loopback test page. Camera and microphone
// still use MediaRecorder and Chromium's synthetic device tracks.
function captureFixture(origin) {
  if (location.origin !== origin) return;
  const captures = [];
  window.__cutlaneTestCaptures = captures;
  window.isTauri = true;
  let callback = 0;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    transformCallback: () => ++callback,
    convertFileSrc: (path) => path,
    invoke: async (name, bytes, options) => {
      if (name === "cache_size") return 0;
      if (name === "list_drafts" || name === "missing_media" || name === "import_media") return [];
      if (name !== "save_recording") return null;
      const kind = options.headers["x-cutlane-capture"];
      const container = options.headers["x-cutlane-container"];
      const video = kind !== "microphone";
      const take = {
        id: `fixture-${kind}`, name: `Virtual ${kind} take`, kind: video ? "video" : "audio",
        path: URL.createObjectURL(new Blob([bytes], { type: `${video ? "video" : "audio"}/${container}` })),
        duration: 1, width: video ? 320 : 0, height: video ? 240 : 0, fps: 24, audio: kind !== "screen",
        recordingKind: kind,
      };
      const pieces = new Uint8Array(bytes);
      let string = "";
      for (let i = 0; i < pieces.length; i += 8192) string += String.fromCharCode(...pieces.subarray(i, i + 8192));
      captures.push({ kind, container, data: btoa(string) });
      return take;
    },
  };
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    let count = 0;
    ctx.fillRect(0, 0, 320, 240);
    const stream = canvas.captureStream(24);
    const timer = setInterval(() => {
      if (stream.getVideoTracks()[0].readyState === "ended") { clearInterval(timer); return; }
      ctx.fillStyle = count++ % 2 ? "#eeaa33" : "#3344ee";
      ctx.fillRect(0, 0, 320, 240);
    }, 40);
    return stream;
  };
}

try {
  const address = await poll(async () => {
    const portFile = await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "");
    return portFile.split(/\r?\n/)[0];
  }, "Chromium");
  const [page] = await (await fetch(`http://127.0.0.1:${address}/json/list`)).json();
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ready, failed) => {
    socket.addEventListener("open", ready, { once: true });
    socket.addEventListener("error", failed, { once: true });
  });
  let next = 0;
  const pending = new Map();
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
  });
  const send = (method, params = {}) => new Promise((ready, failed) => {
    const id = ++next;
    pending.set(id, (reply) => {
      pending.delete(id);
      if (reply.error) failed(new Error(reply.error.message)); else ready(reply.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    return result.result.value;
  }
  const button = (text) => `[...document.querySelectorAll("button")].find(item=>item.innerText.trim()===${JSON.stringify(text)})`;
  const click = (text) => evaluate(`${button(text)}.click()`);
  const until = (expression, title) => poll(() => evaluate(expression), title);
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(${captureFixture.toString()})(${JSON.stringify(new URL(pageUrl).origin)})`,
  });
  await send("Page.navigate", { url: pageUrl });
  await until("!!document.querySelector('.home-create')", "home page");
  assert.equal(await evaluate("window.isTauri"), true, "Desktop capture fixture is available");
  await evaluate("document.querySelector('.home-create').click()");
  await until("!!document.querySelector('[role=dialog] button[type=submit]')", "project dialog");
  await evaluate("document.querySelector('[role=dialog] button[type=submit]').click()");

  async function openRecording(command) {
    await evaluate(`document.querySelector('[aria-label^="Command palette"]').click()`);
    await until(`!!document.querySelector('[aria-label="Search commands"]')`, "command search");
    await evaluate(`(() => {
      const input = document.querySelector('[aria-label="Search commands"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(command)});
      input.dispatchEvent(new Event("input", {bubbles: true}));
    })()`);
    const choice = `[...document.querySelectorAll('.editor-search-results [role=option]')].find(item=>item.textContent.includes(${JSON.stringify(command)}))`;
    try { await until(`!!${choice}`, command); }
    catch (error) {
      throw new Error(`${error.message} ${await evaluate("document.querySelector('[role=dialog]')?.innerText")}`);
    }
    await evaluate(`${choice}.click()`);
    await until(`!!${button("Prepare capture")}`, "capture preparation");
  }

  async function record(command, kind, codecType) {
    await openRecording(command);
    if (kind === "screen") {
      await evaluate(`document.querySelector('[aria-label="Recording destination"]').click()`);
      await until(`[...document.querySelectorAll(".select-options [role=option]")].some(item=>item.innerText==="Media bin")`, "capture destination");
      await evaluate(`[...document.querySelectorAll(".select-options [role=option]")].find(item=>item.innerText==="Media bin").click()`);
    }
    await click("Prepare capture");
    await until(`!!${button("Start recording")}`, "virtual devices");
    await click("Start recording");
    await until(`!!${button("Stop and save")}`, "recording");
    await wait(900);
    await click("Stop and save");
    const payload = await until(`window.__cutlaneTestCaptures.find(item=>item.kind===${JSON.stringify(kind)})`, "recorded bytes");
    const recorded = join(profile, `${kind}.${payload.container}`);
    await writeFile(recorded, Buffer.from(payload.data, "base64"));
    const probe = JSON.parse(execFileSync(ffprobe, ["-v", "error", "-count_packets", "-show_streams", "-of", "json", recorded], { encoding: "utf8" }));
    assert.ok(probe.streams.some((stream) => stream.codec_type === codecType && Number(stream.nb_read_packets) > 2), kind);
    await until(`!!${button("Add take at playhead")}`, "saved take");
    await evaluate(`document.querySelector('[aria-label="Close dialog"]').click()`);
    const onTimeline = await evaluate(`!!document.querySelector('[aria-label="Virtual ${kind} take"].timeline-clip')`);
    assert.equal(onTimeline, kind !== "screen", `${kind} placement`);
  }

  await until(`!!document.querySelector('[aria-label^="Command palette"]')`, "editor");
  await record("Record voice-over", "microphone", "audio");
  await record("Record webcam", "webcam", "video");
  await record("Record screen", "screen", "video");
  console.log("Virtual microphone, webcam and synthetic screen clips produced readable media and reached the selected destination.");
} finally {
  socket?.close();
  chromium.kill();
  await Promise.race([closed, wait(2000)]);
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
