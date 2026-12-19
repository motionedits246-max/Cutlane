import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { model } from "./editor.mjs";

const suffix = process.platform === "win32" ? ".exe" : "";
const root = fileURLToPath(new URL("../../", import.meta.url));
const packaged = path.basename(root) === ".cutlane-embedded";
const checkout = packaged ? path.dirname(root) : root;

function executable(name) {
  const file = name + suffix;
  const local = name === "cutlane-render"
    ? path.join(packaged ? checkout : path.join(checkout, "cli", "target", "release"), file)
    : path.join(checkout, "media-tools", file);
  if (name !== "cutlane-render" && process.env.CUTLANE_FFMPEG_DIR)
    return path.resolve(process.env.CUTLANE_FFMPEG_DIR, file);
  return fs.existsSync(local) ? local : file;
}

function run(name, args) {
  const result = spawnSync(executable(name), args, { encoding: "utf8", windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.error?.code === "ENOENT") throw new Error(name === "cutlane-render"
    ? "Build cutlane-render using cli/Cargo.toml or put it on PATH. Plain video cuts can use engine=cuts."
    : `Install ${name} on PATH or set CUTLANE_FFMPEG_DIR.`);
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${name} failed: ${result.stderr.trim().slice(-2000)}`);
  return result.stdout;
}

function localFile(file) {
  const resolved = fs.realpathSync(file);
  if (!fs.statSync(resolved).isFile()) throw new Error("Choose a regular local file.");
  return resolved;
}

export function probe(file) {
  const source = localFile(file);
  const info = JSON.parse(run("ffprobe", ["-v", "error", "-protocol_whitelist", "file",
    "-show_format", "-show_streams", "-of", "json", source]));
  const video = info.streams.find(s => s.codec_type === "video" && !s.disposition?.attached_pic);
  const audio = info.streams.find(s => s.codec_type === "audio");
  if (!video && !audio) throw new Error("No usable streams in media.");
  const image = video && /\.(png|jpe?g|webp|bmp|tiff?)$/i.test(source);
  const duration = image ? 4 : Number(info.format?.duration ?? video?.duration ?? audio?.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Cannot determine media duration.");
  const [n, d] = (video?.avg_frame_rate ?? "0/0").split("/").map(Number);
  return {
    id: model.uid(), path: source, name: path.basename(source), kind: image ? "image" : video ? "video" : "audio",
    duration, width: video?.width ?? 0, height: video?.height ?? 0, audio: !!audio,
    fps: !image && d > 0 && n > 0 ? n / d : undefined, videoCodec: video?.codec_name,
    audioCodec: audio?.codec_name, channels: audio?.channels, bytes: fs.statSync(source).size,
  };
}

// The Windows LGPL build may lack libx264.
function videoEncoder() {
  const encoders = run("ffmpeg", ["-v", "error", "-encoders"]);
  if (/\blibx264\b/.test(encoders)) return ["-c:v", "libx264"];
  if (/\blibopenh264\b/.test(encoders)) return ["-c:v", "libopenh264", "-b:v", "8M"];
  return ["-c:v", "mpeg4", "-q:v", "3"];
}

function tempoFilters(rate) {
  if (rate === 1) return "";
  // Keep each stage in [0.5, 2] even at the native editor's extreme rates.
  const stages = Math.ceil(Math.abs(Math.log2(rate)));
  return `atempo=${Math.pow(rate, 1 / stages)},`.repeat(stages);
}

// Deliberately narrow portable export. Refuse edits that require compositing
// instead of silently dropping them. The native renderer handles full projects.
function cutsArguments(project, directory) {
  const clips = [...project.clips].sort((a, b) => a.start - b.start);
  const assets = new Map(project.assets.map(a => [a.id, a]));
  const track = project.tracks.find(t => t.id === clips[0]?.trackId);
  const unsupported = () => {
    throw new Error("The cuts engine needs contiguous plain video on one track. Use native export or the desktop editor for other timelines.");
  };
  if (!track || track.kind !== "video" || track.hidden || track.audioStrip || project.audioMix ||
      project.tracks.some(t => t.solo)) unsupported();
  const sound = !track.muted && clips.some(c => assets.get(c.assetId)?.audio);
  const inputs = [], filters = [], outputs = [];
  const { width, height, fps } = project;
  let cursor = 0;
  for (const [i, clip] of clips.entries()) {
    const asset = assets.get(clip.assetId);
    if (asset?.kind !== "video" || clip.trackId !== track.id || Math.abs(clip.start - cursor) > 0.00001 ||
        clip.x || clip.y || clip.rotation || clip.scale !== 100 || clip.opacity !== 100 ||
        clip.fit !== "contain" || clip.look !== "none" || clip.fadeIn || clip.fadeOut ||
        clip.keys?.length || clip.effects?.length || clip.grades?.length || clip.masks?.length ||
        clip.motions?.length || clip.cornerPin?.length || clip.audioStrip || clip.audioAutomation ||
        clip.transition || clip.retimeCurve || clip.compound || clip.multicam || clip.sequenceId ||
        clip.visualFadeIn || clip.visualFadeOut || clip.zoomIn || clip.zoomOut || clip.sourceCrop ||
        clip.layoutCell || clip.chromaKey || clip.plane || clip.flipX || clip.flipY || clip.crop ||
        clip.exposure || clip.saturation || clip.contrast || clip.temperature || clip.tint ||
        clip.motionParent || clip.transformExpressions || clip.basicLook || clip.letterbox ||
        clip.shutterAngle || clip.blendMode && clip.blendMode !== "normal" || !Number.isFinite(clip.volume)) unsupported();
    if (clip.source + clip.length * clip.rate > asset.duration + 0.0001)
      throw new Error("Clip goes beyond its source media.");
    cursor = model.endOf(clip);
    if (!path.isAbsolute(asset.path) && (!/^Media[\\/]/.test(asset.path) || asset.path.split(/[\\/]/).includes("..")))
      throw new Error("Relative media paths must be under Media/.");
    const file = path.isAbsolute(asset.path) ? asset.path : path.resolve(directory, asset.path.replaceAll("\\", "/"));
    const source = localFile(file);
    inputs.push("-protocol_whitelist", "file", "-ss", String(clip.source), "-t", String(clip.length * clip.rate), "-i", source);
    filters.push(`[${i}:V:0]setpts=(PTS-STARTPTS)/${clip.rate},scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p,` +
      `tpad=stop_mode=clone:stop_duration=1,trim=duration=${clip.length}[v${i}]`);
    outputs.push(`[v${i}]`);
    if (sound) {
      const audio = asset.audio
        ? `[${i}:a:0]asetpts=PTS-STARTPTS,${tempoFilters(clip.rate)}volume=${clip.volume / 100},apad`
        : "anullsrc=r=48000:cl=stereo";
      filters.push(`${audio},aformat=sample_rates=48000:channel_layouts=stereo,atrim=duration=${clip.length}[a${i}]`);
      outputs.push(`[a${i}]`);
    }
  }
  filters.push(`${outputs.join("")}concat=n=${clips.length}:v=1:a=${Number(sound)}[video]${sound ? "[audio]" : ""}`);
  return ["-nostdin", "-v", "error", "-n", ...inputs, "-filter_complex", filters.join(";"),
    "-map", "[video]", ...videoEncoder(), "-r", String(fps),
    ...(sound ? ["-map", "[audio]", "-c:a", "aac"] : []), "-movflags", "+faststart"];
}

export function render(project, file, args, scoped) {
  const engine = args.engine ?? "native";
  const ext = path.extname(args.outPath).toLowerCase();
  if (!/^\.(mp4|mov|webm|gif|apng|webp|png|jpg|mp3|wav)$/.test(ext)) throw new Error("Unsupported output extension.");
  if (engine === "cuts" && ext !== ".mp4") throw new Error("The cuts engine requires an MP4 output.");
  const output = scoped ? path.join(path.dirname(file), `cutlane-${model.uid()}${ext}`) : path.resolve(args.outPath);
  if (fs.existsSync(output)) throw new Error("Output already exists. Choose a new path.");
  // Publish only complete files, and never replace a concurrent export.
  const tmp = fs.mkdtempSync(path.join(path.dirname(output), ".cutlane-render-"));
  try {
    const destination = path.join(tmp, "output" + ext);
    if (engine === "native") run("cutlane-render", ["render", file, destination]);
    else run("ffmpeg", [...cutsArguments(project, path.dirname(file)), destination]);
    if (!fs.statSync(destination).size) throw new Error("The renderer returned an empty file.");
    fs.linkSync(destination, output);
    return { output, engine };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
