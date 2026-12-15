import { isCustomProviderId, normalizeProviderBase } from "./ai-connections";
import { getProviderText, postProviderJson, type ByokProviderConfig } from "./ai-providers";

export type ImageModel = { id: string; label: string };

const MODEL_ID = /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,159}$/;
const MAX_BASE64 = 24 * 1024 * 1024;
export const supportsImageGeneration = (provider: ByokProviderConfig) =>
  provider.id === "gemini" || provider.id === "openai" || provider.id === "openrouter" ||
  provider.id === "custom" || (isCustomProviderId(provider.id) && provider.protocol === "openai");


function imageConnection(provider: ByokProviderConfig) {
  if (!supportsImageGeneration(provider)) throw new Error("Choose a provider with an image generation API.");
  const key = provider.apiKey.trim();
  if (!key && provider.noKeyRequired !== true) throw new Error(`Add an API key for ${provider.name} in AI settings first.`);
  return {
    base: normalizeProviderBase(provider.baseUrl),
    headers: {
      "content-type": "application/json",
      ...(provider.id === "gemini" ? { "x-goog-api-key": key } : (key ? { Authorization: `Bearer ${key}` } : {})),
    } as Record<string, string>,
  };
}

function requestError(provider: ByokProviderConfig, status: number): Error {
  const hint = status === 401 || status === 403 ? " Check the API key and the model’s access."
    : status === 404 ? " Check that the image model is still available for this provider."
    : status === 429 ? " Check the account’s quota or try again later."
    : status === 400 ? " The provider rejected the model or prompt."
    : "";
  return new Error(`${provider.name} returned HTTP ${status}.${hint}`);
}

export async function listImageModels(provider: ByokProviderConfig, signal?: AbortSignal): Promise<ImageModel[]> {
  const { base, headers } = imageConnection(provider);
  const found = new Map<string, string>();
  let pageToken = "";
  for (let page = 0; page < 6; page++) {
    const params = new URLSearchParams();
    if (provider.id === "gemini") {
      params.set("pageSize", "100");
      if (pageToken) params.set("pageToken", pageToken);
    }
    const listRoute = provider.id === "openrouter" ? "/images/models" : "/models";
    const result = await getProviderText(`${base}${listRoute}${params.size ? `?${params}` : ""}`, headers, signal);
    if (!result.ok) throw requestError(provider, result.status);
    const data = JSON.parse(result.body) as {
      models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[];
      data?: { id?: string; name?: string; architecture?: { output_modalities?: string[] } }[];
      nextPageToken?: string;
    };
    if (provider.id === "gemini") {
      for (const model of data.models ?? []) {
        const id = model.name?.replace(/^models\//, "") ?? "";
        const methods = model.supportedGenerationMethods ?? [];
        if (MODEL_ID.test(id) && (
          (/^imagen-/i.test(id) && methods.includes("predict")) ||
          (/^gemini-.*\bimage\b/i.test(id) && methods.includes("generateContent"))
        )) found.set(id, model.displayName?.slice(0, 100) || id);
      }
    } else {
      for (const model of data.data ?? []) {
        const id = model.id ?? "";
        const image = provider.id === "openrouter" || model.architecture?.output_modalities?.includes("image") ||
          /^(?:gpt-image-|chatgpt-image-|dall-e-)/i.test(id);
        if (MODEL_ID.test(id) && image) found.set(id, model.name?.slice(0, 100) || id);
      }
    }
    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : "";
    if (provider.id !== "gemini" || !pageToken) break;
  }
  return [...found].sort(([a], [b]) => a.localeCompare(b)).map(([id, label]) => ({ id, label }));
}

function readImage(data: string): { bytes: Uint8Array<ArrayBuffer>; mime: string; extension: string } {
  if (typeof data !== "string" || !data.length || data.length > MAX_BASE64) {
    throw new Error("The returned image is empty or exceeds Cutlane’s image size limit.");
  }
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    throw new Error("The provider did not return valid image data.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return { bytes, mime: "image/png", extension: "png" };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { bytes, mime: "image/jpeg", extension: "jpg" };
  if (binary.startsWith("RIFF") && binary.slice(8, 12) === "WEBP") return { bytes, mime: "image/webp", extension: "webp" };
  throw new Error("The provider did not return a PNG, JPEG or WebP image.");
}

export async function generateAiImage(
  provider: ByokProviderConfig,
  rawPrompt: string,
  signal?: AbortSignal,
): Promise<File> {
  const { base, headers } = imageConnection(provider);
  const model = provider.imageModel?.trim().replace(/^models\//, "") ?? "";
  if (!MODEL_ID.test(model) || (provider.id === "gemini" && !/^[\w.-]+$/.test(model))) throw new Error("Choose a valid image model first.");
  const prompt = rawPrompt.trim();
  if (!prompt || prompt.length > 4000) throw new Error("Enter an image prompt between 1 and 4,000 characters.");

  const imagen = provider.id === "gemini" && /^imagen-/i.test(model);
  const openaiCompatible = provider.id !== "gemini";
  const openrouter = provider.id === "openrouter";
  const url = openaiCompatible ? `${base}${openrouter ? "/images" : "/images/generations"}` :
    `${base}/models/${encodeURIComponent(model)}:${imagen ? "predict" : "generateContent"}`;
  const payload = openaiCompatible
    ? { model, prompt, n: 1, ...(openrouter || /^dall-e-/i.test(model) ? { response_format: "b64_json" } : {}) }
    : imagen
      ? { instances: [{ prompt }], parameters: { sampleCount: 1 } }
      : { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE", "TEXT"] } };
  const result = await postProviderJson(url, headers, payload, signal, 120);
  if (!result.ok) throw requestError(provider, result.status);
  if (result.body.length > MAX_BASE64 + 256 * 1024) throw new Error("The image response exceeds Cutlane’s size limit.");
  const json = JSON.parse(result.body) as {
    data?: { b64_json?: string }[];
    predictions?: { bytesBase64Encoded?: string }[];
    candidates?: { content?: { parts?: { inlineData?: { data?: string }; inline_data?: { data?: string }; thought?: boolean }[] } }[];
  };
  const part = json.candidates?.flatMap(({ content }) => content?.parts ?? [])
    .find((item) => !item.thought && (item.inlineData?.data || item.inline_data?.data));
  const encoded = openaiCompatible ? json.data?.[0]?.b64_json : imagen ? json.predictions?.[0]?.bytesBase64Encoded :
    part?.inlineData?.data ?? part?.inline_data?.data;
  if (!encoded) throw new Error("The provider returned no image. Check the selected image model and try a different prompt.");
  const { bytes, mime, extension } = readImage(encoded);
  const buffer = await createImageBitmap(new Blob([bytes], { type: mime }));
  try {
    if (buffer.width > 8192 || buffer.height > 8192 || buffer.width * buffer.height > 32_000_000) {
      throw new Error("The generated image dimensions exceed Cutlane’s size limit.");
    }
  } finally {
    buffer.close();
  }
  if (signal?.aborted) throw new DOMException("Request cancelled.", "AbortError");
  const readable = prompt.slice(0, 64).replace(/[^a-z\d]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
  return new File([bytes], `ai-${readable || "image"}-${Date.now().toString(36)}.${extension}`, { type: mime });
}
