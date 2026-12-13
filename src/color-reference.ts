import { validGrade } from "./clip-presets";
import { makeFrameReader } from "./frame-reader";
import { activeGrades, freshGrade, gradeTables, type Grade } from "./grade";
import { clamp, type Asset, type Clip } from "./model";

type Band = [number, number, number];
export type ColorSample = [Band, Band, Band];
export type ReferenceStill = { image: string; levels: ColorSample };
export type GradeReference = {
  id: string;
  name: string;
  grades: Grade[];
  still?: ReferenceStill;
};
const storageKey = "cutlane.grade-gallery.v1";
const galleryLimit = 12;
const imageLimit = 200_000;
const sampleSize = 480;

export function colorLevels(data: Uint8ClampedArray): ColorSample {
  const histogram = Array.from({ length: 3 }, () => new Uint32Array(256));
  let count = 0;
  for (let at = 0; at + 3 < data.length; at += 4) {
    if (data[at + 3] < 230) continue;
    count++;
    for (let channel = 0; channel < 3; channel++) histogram[channel][data[at + channel]]++;
  }
  if (!count) throw new Error("The reference frame has no visible picture.");
  const quantiles = (bins: Uint32Array): Band => {
    const levels: number[] = [];
    let cumulative = 0;
    for (let i = 0; i < bins.length && levels.length < 3; i++) {
      cumulative += bins[i];
      while (levels.length < 3 && cumulative >= count * [.1, .5, .9][levels.length]) levels.push(i / 255);
    }
    return [levels[0], levels[1], levels[2]];
  };
  return [quantiles(histogram[0]), quantiles(histogram[1]), quantiles(histogram[2])];
}

export function matchColorLevels(source: ColorSample, reference: ColorSample): Grade {
  const grade = freshGrade();
  for (let channel = 0; channel < 3; channel++) {
    const [low, mid, high] = source[channel];
    const [targetLow, targetMid, targetHigh] = reference[channel];
    const spread = high - low;
    const gain = clamp(spread > .04 ? (targetHigh - targetLow) / spread : 1, .5, 2);
    grade.gain[channel] = gain;
    grade.lift[channel] = clamp(targetMid / gain - mid, -.3, .3);
  }
  return grade;
}

export const autoColorId = "auto-color";

export function autoColorGrade(samples: ColorSample): Grade {
  const grade = freshGrade(autoColorId);
  const weights = [.2126, .7152, .0722];
  const luma = (band: number) => samples.reduce((sum, channel, index) => sum + channel[band] * weights[index], 0);
  const middle = luma(1);
  const highlight = luma(2);
  const spread = highlight - luma(0);
  if (highlight < .035 || spread < .025) return grade;

  grade.contrast = clamp(.66 / spread, .86, 1.22);
  const correctedMid = Math.max(.015, (middle - .5) * grade.contrast + .5);
  const correctedHigh = Math.max(.015, (highlight - .5) * grade.contrast + .5);
  const baselineExposure = clamp(.44 / correctedMid, .72, 1.55);
  grade.exposure = Math.log2(Math.min(baselineExposure, .94 / correctedHigh));

  for (const [index, channel] of samples.entries()) {
    // Use upper midtones for a restrained gray-world balance. Leave intentional saturated colors visible.
    const mid = (channel[1] + channel[2]) / 2;
    const gray = (middle + highlight) / 2;
    const balance = gray / Math.max(.06, mid);
    grade.gain[index] = clamp(1 + (balance - 1) * .65, .82, 1.18);
  }
  return grade;
}

export function readGradeGallery(): GradeReference[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.slice(0, galleryLimit).filter((item): item is GradeReference => {
      if (!item || typeof item.id !== "string" || typeof item.name !== "string" ||
          !Array.isArray(item.grades) || item.grades.length > 100 || !item.grades.every(validGrade)) return false;
      return item.still === undefined || (typeof item.still?.image === "string" &&
        item.still.image.startsWith("data:image/jpeg;base64,") && item.still.image.length <= imageLimit &&
        Array.isArray(item.still.levels) && item.still.levels.length === 3 &&
        item.still.levels.every((band: unknown) => Array.isArray(band) && band.length === 3 &&
          band.every((value) => typeof value === "number" && value >= 0 && value <= 1)));
    });
  } catch { return []; }
}

export function writeGradeGallery(entries: GradeReference[]) {
  if (entries.length > galleryLimit) throw new Error("The gallery is full. Remove an entry to make room.");
  localStorage.setItem(storageKey, JSON.stringify(entries));
}

function snapshot(canvas: HTMLCanvasElement): ReferenceStill {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The picture preview is unavailable.");
  const image = canvas.toDataURL("image/jpeg", .72);
  if (image.length > imageLimit) throw new Error("The reference image exceeds the gallery size limit.");
  return { image, levels: colorLevels(ctx.getImageData(0, 0, canvas.width, canvas.height).data) };
}

export async function importReferenceStill(file: File): Promise<ReferenceStill> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 24 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP image up to 24 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const factor = Math.min(1, sampleSize / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * factor));
    canvas.height = Math.max(1, Math.round(image.height * factor));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return snapshot(canvas);
  } finally { image.close(); }
}

export async function captureGradeStill(clip: Clip, asset: Asset, fps: number, time: number): Promise<ReferenceStill> {
  const sampleClip = { ...clip, effects: [], motions: undefined, chromaKey: undefined, fit: "stretch" as const };
  const reader = makeFrameReader({ ...asset, path: asset.optimized || asset.proxy || asset.path },
    [], Math.max(asset.width || 480, 1), Math.max(asset.height || 270, 1), fps, sampleSize);
  try {
    await reader.paint(sampleClip, time - clip.start);
    const { picture } = reader;
    const ctx = picture.getContext("2d");
    if (!ctx) throw new Error("The picture preview is unavailable.");
    for (const grade of activeGrades(clip)) {
      const [red, green, blue] = gradeTables(grade);
      const frame = ctx.getImageData(0, 0, picture.width, picture.height);
      for (let at = 0; at < frame.data.length; at += 4) {
        frame.data[at] = red[frame.data[at]] * 255;
        frame.data[at + 1] = green[frame.data[at + 1]] * 255;
        frame.data[at + 2] = blue[frame.data[at + 2]] * 255;
      }
      ctx.putImageData(frame, 0, 0);
      if (grade.saturation !== 1 || grade.hue !== 0) {
        const stage = document.createElement("canvas");
        stage.width = picture.width;
        stage.height = picture.height;
        const output = stage.getContext("2d");
        if (!output) throw new Error("The picture preview is unavailable.");
        output.filter = `saturate(${clamp(grade.saturation, 0, 2)}) hue-rotate(${grade.hue}deg)`;
        output.drawImage(picture, 0, 0);
        ctx.clearRect(0, 0, picture.width, picture.height);
        ctx.drawImage(stage, 0, 0);
      }
    }
    return snapshot(picture);
  } finally { reader.dispose(); }
}
