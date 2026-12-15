export type PlannedToolCall = { tool: string; args: Record<string, unknown>; reason?: string };
export type AiPlanResponse = { summary: string; calls: PlannedToolCall[] };

export class IncompleteAiPlan extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function decodeAiPlan(text: string, finish: string | undefined, videoRequested = false, needImageClip = false, needNewImage = false): AiPlanResponse {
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
  if (needNewImage && (calls.length !== 1 || calls[0].tool !== "assets.generate_image_ai")) {
    throw new IncompleteAiPlan("Generate the requested image first with assets.generate_image_ai as the only call in this batch.");
  }
  if (needImageClip && !needNewImage && !calls.some((call) => call.tool === "timeline.add_image_clip")) {
    throw new IncompleteAiPlan("Place the requested image on the timeline using its real Media Library asset ID before finishing.");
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
  const video = /\b(?:make|create|generate|build|design|produce|render)\b(?:(?![.!?;\n]|\b(?:image|picture|photo|still|poster|illustration|thumbnail)s?\b)[\s\S]){0,105}\b(?:video(?![- ](?:game|editor|player|camera))|intro|outro|motion graphic(?:s)?|moving logo|animated title sequence)\b/;
  return video.test(q)
    || /\b(?:make|create|generate|build|design|produce)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:3d\s+)?animation\b/.test(q)
    || /\b(?:animate)\b[\s\S]{0,70}\b(?:logo|intro|outro)\b/.test(q);
}

export function imageGenerationRequested(prompt: string): boolean {
  if (/^(?:how (?:do|can|would|to)|what|why|explain|show me how)\b/i.test(prompt.trim()) ||
    /\b(?:do not|don’t|don't|never) (?:generate|make|create|render|draw)\b/i.test(prompt)) return false;
  const image = /\b(?:generate|create|make|draw|design|render|produce|synthesi[sz]e)\b[^.!?;\n]{0,110}\b(?:image|images|picture|pictures|illustration|illustrations|poster|thumbnail|photo|still|artwork)s?\b/i;
  // "Generate a video from my existing image" is not an instruction to buy a new image.
  const instruction = prompt.replace(/"[^"\n]*"|“[^”\n]*”|`[^`\n]*`|(^|\s)'[^'\n]*'(?=\s|[.!?,;]|$)/g, " ");
  return instruction.split(/(?:\bthen\b|;|\n)/i).some((phrase) => {
    const match = phrase.match(image);
    if (!match || /\b(?:don't|do not|never|no need to)\s+(?:generate|create|make|draw|design|render|produce)\b/i.test(phrase)) return false;
    return !/\b(?:from|using|with)\s+(?:my|the existing|an existing|the attached|this)\s+[^.!?]{0,40}\b(?:image|picture|photo|still)s?\b/i.test(match[0]);
  });
}

export function requestsImageDrivenVideo(prompt: string): boolean {
  return requestsGeneratedVideo(prompt) && (
    imageGenerationRequested(prompt) ||
    /\b(?:from|using|with|based on|out of|animate)\b[^.!?;\n]{0,75}\b(?:image|picture|photo|still|illustration|artwork)s?\b/i.test(prompt)
  );
}
