import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
try {
  const { AI_FRAME_TOOL, requestsTimelineVision, validVisionFrames, visualUserContent } = await server.ssrLoadModule("/src/ai-vision.ts");
  const { timelineSampleTime } = await server.ssrLoadModule("/src/ai-timeline-frame.ts");
  const { DEFAULT_AI_CONTROL_CONFIG, planAiEdits } = await server.ssrLoadModule("/src/ai-providers.ts");
  const { formatToolSchemasForPrompt } = await server.ssrLoadModule("/src/ai-agent-tools.ts");
  for (const request of ["Describe the video at 00:02", "Inspect the frame at the playhead", "What color is the clip at 5s?", "How does my intro look?"]) {
    assert(requestsTimelineVision(request), request);
  }
  for (const request of ["How many clips on the timeline?", "Check the frame rate", "What is the video duration?", "Check the timeline",
    "Analyze this video frame without uploading it", "Look at the clip, but don't send the image", "Review this frame and keep the video local"]) {
    assert(!requestsTimelineVision(request), request);
  }
  const project = { clips: [{ start: 0, length: 2 }], fps: 25 };
  assert.equal(timelineSampleTime(project, 1.25), 1.24);
  assert.equal(timelineSampleTime(project, 2), 1.96);
  for (const at of [-1, 2.1, null, Infinity, "1.4"]) assert.throws(() => timelineSampleTime(project, at), /Choose a timeline timestamp/);
  assert.throws(() => timelineSampleTime({ clips: [], fps: 25 }, 0), /empty/);

  const frame = { at: 1.24, width: 640, height: 360, base64: "/9j/AA==" };
  const outcome = { tool: AI_FRAME_TOOL, ok: true, output: "Prepared timeline still", visionFrame: frame };
  assert.deepEqual(validVisionFrames([outcome, { ...outcome, ok: false }, { ...outcome, tool: "not.a.frame" }]), [frame]);
  assert.equal(validVisionFrames(new Array(8).fill(outcome)).length, 4);
  assert.deepEqual(validVisionFrames([{ ...outcome, visionFrame: { ...frame, base64: "not an image" } }]), []);
  assert(!formatToolSchemasForPrompt().includes(AI_FRAME_TOOL));

  for (const protocol of ["gemini", "anthropic", "openai"]) {
    const cfg = structuredClone(DEFAULT_AI_CONTROL_CONFIG);
    cfg.activeProvider = protocol;
    Object.assign(cfg.providers[protocol], { model: "mock-vision", apiKey: "mock" });
    const payloads = [];
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (_url, init) => {
        const payload = JSON.parse(init.body);
        payloads.push(payload);
        const visual = JSON.stringify(payload).includes(frame.base64);
        const response = JSON.stringify({ calls: [], summary: visual ? "The frame is blue." : "There are two clips." });
        return Response.json(protocol === "gemini" ? { candidates: [{ content: { parts: [{ text: response }] } }] }
          : protocol === "anthropic" ? { content: [{ type: "text", text: response }] }
            : { choices: [{ message: { content: response } }] });
      };
      const visual = await planAiEdits("Describe the video at 1.24s", "{}", formatToolSchemasForPrompt(true), cfg, undefined, [], [outcome]);
      assert.equal(visual.summary, "The frame is blue.");
      const sent = protocol === "gemini" ? payloads[0].contents[0].parts : payloads[0].messages.at(-1).content;
      assert.deepEqual(sent, visualUserContent(protocol, sent[0].text, [frame]));
      assert(!sent[0].text.includes(frame.base64), "Base64 must not appear in the text results.");
      assert.match(sent[1].text, /1\.240s/);
      const normal = await planAiEdits("How many clips on the timeline?", "{}", formatToolSchemasForPrompt(), cfg, undefined, [], [outcome]);
      assert.equal(normal.summary, "There are two clips.");
      assert(!JSON.stringify(payloads[1]).includes(frame.base64));
    } finally { globalThis.fetch = originalFetch; }
  }
  const offline = await planAiEdits("Describe the video at 00:02", "{}", formatToolSchemasForPrompt(), DEFAULT_AI_CONTROL_CONFIG);
  assert.equal(offline.calls.length, 0);
  assert.match(offline.summary, /No image was sent/);
  console.log("Timeline vision: timestamp bounds, explicit visual gate, frame cap, offline guidance and all three multimodal API request shapes passed.");
} finally {
  await server.close();
}
