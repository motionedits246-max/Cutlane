// The model only receives these frames after a request from the user to inspect the picture.
export const AI_FRAME_TOOL = "project.inspect_frame";
export const AI_FRAME_TOOL_SCHEMA = `${AI_FRAME_TOOL} [Inspect]: Visually inspect one frame of the active timeline without moving the playhead, changing the edit, or reading audio. Args: { at?: number } where at is timeline time in seconds; omit only when the user requests the current playhead. On the next round inspect the actual attached still, not the metadata. A still does not establish motion or audio. Never assume visual details when no image was attached.`;
export const AI_FRAME_LIMIT = 4;
export const AI_FRAME_MAX_BASE64 = 480_000;

export type AiVisionFrame = {
  at: number;
  width: number;
  height: number;
  base64: string;
};

export function requestsTimelineVision(prompt: string): boolean {
  const text = prompt.trim();
  if (/\b(?:do not|don['’]t|never|without)\s+(?:\w+\s+){0,2}(?:send(?:ing)?|shar(?:e|ing)|upload(?:ing)?|read(?:ing)?|us(?:e|ing)|look(?:ing)?|view(?:ing)?|see(?:ing)?|inspect(?:ing)?|analy[sz](?:e|ing)|check(?:ing)?)\b/i.test(text)
      || /\b(?:no (?:uploads|sharing)|keep (?:it|this|the (?:media|video|image|footage|clip|project)) local)\b/i.test(text)) return false;
  const subject = /\b(?:frame|timestamp|playhead|footage|video|clip|scene|shot|intro|outro|timeline|screen|picture|preview)\b|\b\d+(?::\d{2}){1,2}\b/i.test(text);
  const see = /\b(?:look(?:s)?|watch|visually|see|view|describe|identify|what (?:do you see|is (?:on screen|visible)|happens)|how does .{0,60} look)\b/i.test(text);
  const inspect = /\b(?:inspect|analy[sz]e|review|check|compare|evaluate|examine|what(?:['’]s| is| color| colour)|is (?:there|it))\b/i.test(text);
  const pixels = /\b(?:frame|timestamp|visible|on screen|picture|colour|color|shot composition)\b|\b\d+(?::\d{2}){1,2}\b/i.test(text);
  if (!subject || (!see && !(inspect && pixels))) return false;
  // Metadata-only questions should not transfer picture pixels.
  if (/\b(?:how many clips|clip count|frame rate|file size|resolution|bitrate|duration|when does .* (?:start|end))\b/i.test(text)
      && !see) return false;
  return true;
}

export function validVisionFrames(outcomes: readonly { tool: string; ok: boolean; visionFrame?: AiVisionFrame }[]): AiVisionFrame[] {
  return outcomes.flatMap(({ tool, ok, visionFrame }) => {
    return tool === AI_FRAME_TOOL && ok && visionFrame && Number.isFinite(visionFrame.at) &&
      visionFrame.base64.length <= AI_FRAME_MAX_BASE64 && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(visionFrame.base64)
      ? [visionFrame] : [];
  }).slice(0, AI_FRAME_LIMIT);
}

type VisionProtocol = "gemini" | "anthropic" | "openai";
export function visualUserContent(protocol: "gemini", text: string, frames: readonly AiVisionFrame[]): unknown[];
export function visualUserContent(protocol: "anthropic" | "openai", text: string, frames: readonly AiVisionFrame[]): string | unknown[];
export function visualUserContent(protocol: VisionProtocol, text: string, frames: readonly AiVisionFrame[]): string | unknown[] {
  if (!frames.length) return protocol === "gemini" ? [{ text }] : text;
  const label = (frame: AiVisionFrame) => `Timeline preview still at ${frame.at.toFixed(3)}s (${frame.width}×${frame.height}).`;
  if (protocol === "gemini") return [{ text }, ...frames.flatMap((frame) => [
    { text: label(frame) }, { inlineData: { mimeType: "image/jpeg", data: frame.base64 } },
  ])];
  if (protocol === "anthropic") return [{ type: "text", text }, ...frames.flatMap((frame) => [
    { type: "text", text: label(frame) }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: frame.base64 } },
  ])];
  return [{ type: "text", text }, ...frames.flatMap((frame) => [
    { type: "text", text: label(frame) },
    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${frame.base64}` } },
  ])];
}
