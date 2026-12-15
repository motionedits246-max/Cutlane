import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
const originalFetch = globalThis.fetch;
const originalDecode = globalThis.createImageBitmap;
try {
  const { listImageModels, generateAiImage } = await server.ssrLoadModule("/src/ai-images.ts");
  const { DEFAULT_AI_CONTROL_CONFIG, fetchProviderModels, planAiEdits } = await server.ssrLoadModule("/src/ai-providers.ts");
  const { imageGenerationRequested, requestsImageDrivenVideo, requestsGeneratedVideo } = await server.ssrLoadModule("/src/ai-plan-response.ts");
  const { executeAiTool, summarizeProjectForAi, formatToolSchemasForPrompt } = await server.ssrLoadModule("/src/ai-agent-tools.ts");
  const { runAiSession } = await server.ssrLoadModule("/src/ai-session.ts");
  const { emptyProject } = await server.ssrLoadModule("/src/model.ts");

  assert.equal(imageGenerationRequested("Generate an image of a street at night"), true);
  assert.equal(imageGenerationRequested("How can I generate an image?"), false);
  assert.equal(imageGenerationRequested('Add a title that says "Generate an image"'), false);
  assert.equal(imageGenerationRequested("Generate a video using my existing image."), false);
  assert.equal(requestsGeneratedVideo("Create an image for my video"), false);
  assert.equal(requestsImageDrivenVideo("Generate a video using my existing image"), true);
  assert.equal(requestsImageDrivenVideo("Generate an image of a cat then make a video"), true);

  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a1kAAAAASUVORK5CYII=";
  const requests = [];
  const respond = (body) => new Response(JSON.stringify(body), { status: 200 });
  let chatCalls = [];
  globalThis.createImageBitmap = async (blob) => {
    assert.equal(blob.type, "image/png");
    assert.deepEqual(Buffer.from(await blob.arrayBuffer()), Buffer.from(png, "base64"));
    return { width: 1, height: 1, close() {} };
  };
  globalThis.fetch = async (url, opts) => {
    const { hostname, pathname } = new URL(url);
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    requests.push({ hostname, pathname, body, headers: opts.headers });
    if (pathname.endsWith("/models") && hostname.includes("googleapis")) return respond({ models: [
      { name: "models/gemini-test-image", displayName: "Gemini Image", supportedGenerationMethods: ["generateContent"] },
      { name: "models/imagen-test", displayName: "Imagen", supportedGenerationMethods: ["predict"] },
      { name: "models/gemini-test-chat", displayName: "Gemini Chat", supportedGenerationMethods: ["generateContent"] },
    ] });
    if (pathname.endsWith("/v1/models") && hostname === "api.openai.com") return respond({
      data: [{ id: "gpt-image-test" }, { id: "gpt-test-chat" }],
    });
    if (pathname.endsWith("/images/models")) return respond({
      data: [{ id: "fake/model", name: "OpenRouter Image Model" }],
    });
    if (pathname.endsWith("/chat/completions")) {
      const planned = chatCalls.shift();
      assert(planned, "planner sent an unexpected extra chat request");
      if (typeof planned === "function") return respond({ choices: [{ message: { content: JSON.stringify(planned(body)) } }] });
      return respond({ choices: [{ message: { content: JSON.stringify(planned) } }] });
    }
    if (pathname.endsWith(":generateContent")) return respond({ candidates: [{ content: { parts: [
      { thought: true, inlineData: { data: "not-the-final-image" } },
      { inlineData: { mimeType: "image/png", data: png } },
    ] } }] });
    if (pathname.endsWith(":predict")) return respond({ predictions: [{ bytesBase64Encoded: png }] });
    if (pathname.endsWith("/images/generations") || pathname.endsWith("/images")) return respond({ data: [{ b64_json: png }] });
    throw new Error(`Unexpected request: ${url}`);
  };
  const config = structuredClone(DEFAULT_AI_CONTROL_CONFIG);
  config.activeProvider = "openai";
  config.activeImageProvider = "gemini";
  config.providers.gemini.apiKey = "mock-google";
  config.providers.gemini.imageModel = "gemini-test-image";
  config.providers.openai.apiKey = "mock-openai";
  config.providers.openai.imageModel = "gpt-image-test";
  config.providers.openai.model = "gpt-test-chat";
  config.providers.openrouter.apiKey = "mock-router";
  config.providers.openrouter.imageModel = "fake/model";
  const { gemini, openai, openrouter } = config.providers;
  assert.deepEqual((await listImageModels(gemini)).map(({ id }) => id), ["gemini-test-image", "imagen-test"]);
  assert.deepEqual((await fetchProviderModels(gemini)).map(({ id }) => id), ["gemini-test-chat"]);
  assert.deepEqual((await listImageModels(openai)).map(({ id }) => id), ["gpt-image-test"]);
  assert.deepEqual((await listImageModels(openrouter)).map(({ id }) => id), ["fake/model"]);
  assert.equal((await generateAiImage(openai, "An image of a cat")).type, "image/png");
  assert.equal((await generateAiImage(openrouter, "An image of a cat")).type, "image/png");
  assert.equal((await generateAiImage({ ...gemini, imageModel: "imagen-test" }, "An image of a cat")).type, "image/png");
  const compatible = { ...openai, id: "custom-imagetest", protocol: "openai", imageModel: "partner/custom-image", apiKey: "", noKeyRequired: true, baseUrl: "https://example.test/v1" };
  assert.equal((await generateAiImage(compatible, "An image of a cat")).type, "image/png");
  assert.equal(requests.at(-1).headers.Authorization, undefined);
  assert.equal(requests.at(-1).body.model, "partner/custom-image");

  const imagePrompt = "Make a video using a new image of a cat.";
  let active = emptyProject();
  const tool = (name, args) => ({ tool: name, args });
  chatCalls = [
    { summary: "Generating the still", calls: [tool("assets.generate_image_ai", { prompt: "Detailed image of a tuxedo cat" })] },
    (body) => {
      assert.match(JSON.stringify(body), /image-test-asset/);
      return { summary: "Adding the still", calls: [tool("timeline.add_image_clip", { assetId: "image-test-asset", start: 0, duration: 4 })] };
    },
    (body) => {
      assert.match(JSON.stringify(body), /Placed/);
      return { summary: "Animating the still", calls: [tool("timeline.add_keyframe", { clipId: active.clips[0].id, channel: "scale", at: 1, value: 120 })] };
    },
    { summary: "Created an editable video with a generated cat image and a scale keyframe.", calls: [] },
  ];
  const ctrl = new AbortController();
  const runtime = {
    getProject: () => active, getSelectedClipId: () => undefined, getPlayhead: () => 0,
    commitProject: (fn) => { active = fn(active); },
    getAiConfig: () => config, signal: ctrl.signal,
    splitAtPlayhead: () => assert.fail(), duplicateSelected: () => assert.fail(),
    async importGeneratedFile(file, options) {
      assert.equal(file.type, "image/png");
      assert.equal(options.addToTimeline, false);
      assert.equal(options.reportAssetId, true);
      assert.equal(active.clips.length, 0);
      active = { ...active, assets: [{ id: "image-test-asset", kind: "image", duration: 4, name: file.name }, ...active.assets] };
      return `Imported "${file.name}" to Media Library. (asset ID: image-test-asset)`;
    },
  };
  const result = await runAiSession({
    signal: ctrl.signal, assertCurrent: () => {},
    plan: (outcomes) => planAiEdits(imagePrompt, summarizeProjectForAi(active, undefined, 0), formatToolSchemasForPrompt(), config, ctrl.signal, [], outcomes),
    execute: async (call) => ({ tool: call.tool, ok: true, output: await executeAiTool(call.tool, call.args, runtime) }),
  });
  assert.equal(active.clips[0].assetId, "image-test-asset");
  assert.equal(active.clips[0].length, 4);
  assert.equal(active.clips[0].keys[0].scale, 120);
  assert.match(result.reply, /editable video/);
  assert.equal(chatCalls.length, 0);
  const imageCall = requests.find(({ pathname }) => pathname.endsWith("gemini-test-image:generateContent"));
  assert.equal(imageCall.headers["x-goog-api-key"], "mock-google");
  assert.equal(imageCall.body.contents[0].parts[0].text, "Detailed image of a tuxedo cat");
  assert(!JSON.stringify(imageCall.body).includes("image-test-asset"));
  assert.equal(requests.filter(({ pathname }) => pathname.endsWith("/chat/completions")).length, 4);

  // A missing image model gives a capability-specific response, without consuming provider credits.
  delete config.providers.gemini.imageModel;
  const before = requests.length;
  const noModel = await planAiEdits("Generate an image of a cat", "{}", "", config, ctrl.signal);
  assert.equal(noModel.calls.length, 0);
  assert.match(noModel.summary, /AI Studio → Image/);
  assert.equal(requests.length, before);
  console.log("AI image models: provider discovery/routing, separate chat and image model, inline image bytes, no-charge missing-model handling, and generation → Media → timeline → keyframe → final verified.");
} finally {
  globalThis.fetch = originalFetch;
  globalThis.createImageBitmap = originalDecode;
  await server.close();
}
