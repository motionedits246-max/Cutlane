export type PlannedToolCall = { tool: string; args: Record<string, unknown>; reason?: string };
export type AiPlanResponse = { summary: string; calls: PlannedToolCall[] };

export class IncompleteAiPlan extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function decodeAiPlan(text: string, finish: string | undefined, videoRequested = false): AiPlanResponse {
  if (["MAX_TOKENS", "MAX_OUTPUT_TOKENS", "length", "max_tokens", "model_context_window_exceeded"].includes(finish ?? "")) {
    throw new IncompleteAiPlan("The provider stopped before completing its edit plan.");
  }
  const body = text.trim();
  const fenced = /^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i.exec(body);
  let value: unknown;
  try {
    value = JSON.parse(fenced?.[1] ?? body);
  } catch {
    throw new IncompleteAiPlan("The provider did not return a complete JSON edit plan.");
  }
  if (!isRecord(value) || typeof value.summary !== "string" || !Array.isArray(value.calls) || value.calls.length > 24) {
    throw new IncompleteAiPlan("The edit plan was missing a summary or a valid calls list.");
  }
  const calls = value.calls.map((call: unknown) => {
    if (!isRecord(call) || typeof call.tool !== "string" || !/^[a-z_]+\.[a-z_]+$/.test(call.tool)
      || !isRecord(call.args) || (call.reason !== undefined && typeof call.reason !== "string")) {
      throw new IncompleteAiPlan("One of the edit instructions was incomplete.");
    }
    if (call.tool === "assets.generate_video_code"
      && (typeof call.args.html !== "string" || !/^\s*<cutlane-video(?:\s|>)/i.test(call.args.html)
      || !/<\/cutlane-video>\s*$/i.test(call.args.html))) {
      throw new IncompleteAiPlan("The generated video was missing its complete <cutlane-video> scene.");
    }
    return { tool: call.tool, args: call.args, reason: call.reason } as PlannedToolCall;
  });
  if (videoRequested && !calls.some((call) => call.tool === "assets.generate_video_code")) {
    throw new IncompleteAiPlan("The plan did not include a generated video scene.");
  }
  // Never run a destructive replacement before the new generated asset exists.
  // The original stays available even when video rendering or import fails.
  if (calls.some((call) => call.tool === "assets.generate_video_code") && calls.some((call) => call.tool !== "assets.generate_video_code")) {
    throw new IncompleteAiPlan("Video generation and other edits must be done in separate turns.");
  }
  return { summary: value.summary.trim().slice(0, 1000) || (calls.length ? "Applying edits." : "No edits needed."), calls };
}

export function requestsGeneratedVideo(prompt: string): boolean {
  const q = prompt.trim().toLowerCase();
  if (/^(?:how (?:do|can|would|to)|what|why|explain|show me how)\b/.test(q)
      || /\b(?:do not|don't|never) (?:generate|make|create|render|build)\b/.test(q)
      || /\b(?:cut|trim|export|resize|compress|convert|color grade|speed up) (?:my|the|this|that|an existing)\b/.test(q)) return false;
  return /\b(?:make|create|generate|build|design|produce|render)\b[\s\S]{0,120}\b(?:video|intro|outro|motion graphic(?:s)?|moving logo|animated title sequence)\b/.test(q)
    || /\b(?:make|create|generate|build|design|produce)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:3d\s+)?animation\b/.test(q)
    || /\b(?:animate)\b[\s\S]{0,70}\b(?:logo|intro|outro)\b/.test(q);
}
