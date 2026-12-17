export const MAX_STUDIO_ASSET_BYTES = 24 * 1024 * 1024;
export const MAX_STUDIO_ASSET_XML_BYTES = 4 * Math.ceil(MAX_STUDIO_ASSET_BYTES / 3) + 4096;
const HEADER = '<?xml version="1.0" encoding="UTF-8"?>\n';
const ROOT = '<cutlane-assets version="1">';
const END = '</cutlane-assets>';
const types: Readonly<Record<string, string>> = Object.freeze({
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm",
});
const escapeName = (name: string) => name.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescapeName = (name: string) => name.replace(/&(amp|quot|lt|gt);/g, (_entity, word) =>
  ({ amp: "&", quot: '"', lt: "<", gt: ">" })[word as "amp" | "quot" | "lt" | "gt"]);
function typeFor(name: string): string {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (!name || name.length > 255 || !name.includes(".") || name !== name.trim() ||
      /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(name) ||
      /[\/\\:\u0000-\u001f\u007f\ud800-\udfff"<>|?*]/u.test(name) || !Object.hasOwn(types, ext)) {
    throw new Error("Asset XML supports PNG, JPEG, WebP, MP4 and WebM files with plain filenames.");
  }
  return types[ext];
}
function checkTotal(size: number) {
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_STUDIO_ASSET_BYTES) {
    throw new Error("Asset XML supports up to 24 MiB of image and video files combined.");
  }
}
function base64(bytes: Uint8Array): string {
  const blocks: string[] = [];
  for (let start = 0; start < bytes.length; start += 24576) {
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(start, start + 24576))));
  }
  return blocks.join("");
}
function looksLikeMedia(bytes: Uint8Array, type: string) {
  const ascii = (text: string, offset = 0) => [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  switch (type) {
    case "image/png": return bytes[0] === 137 && ascii("PNG\r\n\x1a\n", 1);
    case "image/jpeg": return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    case "image/webp": return ascii("RIFF") && ascii("WEBP", 8);
    case "video/mp4": return ascii("ftyp", 4) && !ascii("avif", 8) && !ascii("avis", 8);
    case "video/webm": return bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163;
    default: return false;
  }
}
export async function encodeStudioAssetXml(files: readonly File[]): Promise<string> {
  const entries = [...files];
  if (entries.length < 1 || entries.length > 2) throw new Error("Choose one or two media files for Asset XML.");
  checkTotal(entries.reduce((total, file) => total + file.size, 0));
  const nodes: string[] = [];
  for (const file of entries) {
    checkTotal(file.size);
    const type = typeFor(file.name);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length !== file.size || !looksLikeMedia(bytes, type)) throw new Error("Asset bytes do not match the image or video filename.");
    nodes.push('  <asset name="' + escapeName(file.name) + '" type="' + type +
      '" bytes="' + bytes.length + '" encoding="base64">' + base64(bytes) + '</asset>');
  }
  return HEADER + ROOT + "\n" + nodes.join("\n") + "\n" + END + "\n";
}
export function decodeStudioAssetXml(text: string): File[] {
  if (text.length > MAX_STUDIO_ASSET_XML_BYTES) throw new Error("Asset XML file is too large.");
  const doc = text.replace(/^\uFEFF/, "").trim();
  const shapeError = () => new Error("Choose a Cutlane Assets XML v1 file.");
  const open = /^(?:<\?xml version="1\.0" encoding="UTF-8"\?>[ \n\r\t]*)?<cutlane-assets version="1">[ \n\r\t]*/.exec(doc);
  if (!open || !doc.endsWith(END)) throw shapeError();
  const assets: File[] = [];
  const entry = /<asset name="([^"<>]{1,1530})" type="([a-z0-9/+.-]{1,35})" bytes="([1-9][0-9]{0,7})" encoding="base64">([A-Za-z0-9+/]+={0,2})<\/asset>[ \n\r\t]*/y;
  entry.lastIndex = open[0].length;
  let total = 0;
  while (entry.lastIndex < doc.length - END.length) {
    if (assets.length >= 2) throw new Error("Asset XML may contain at most two media files.");
    const row = entry.exec(doc);
    if (!row) throw shapeError();
    const [, xmlName, type, count, encoded] = row;
    const name = unescapeName(xmlName);
    if (escapeName(name) !== xmlName || typeFor(name) !== type) throw shapeError();
    const size = Number(count);
    checkTotal(total += size);
    const remainder = size % 3;
    if (encoded.length !== 4 * Math.ceil(size / 3) ||
        (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0) !== (3 - remainder) % 3) throw shapeError();
    if (remainder) {
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      const tail = alphabet.indexOf(encoded[encoded.length - 4 + remainder]);
      if (tail < 0 || (tail & (remainder === 1 ? 15 : 3)) !== 0) throw shapeError();
    }
    const binary = atob(encoded);
    if (binary.length !== size) throw shapeError();
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = binary.charCodeAt(i);
    if (!looksLikeMedia(bytes, type)) throw new Error("Asset bytes do not match the image or video filename.");
    assets.push(new File([bytes], name, { type, lastModified: 0 }));
  }
  if (!assets.length || entry.lastIndex !== doc.length - END.length) throw shapeError();
  return assets;
}
