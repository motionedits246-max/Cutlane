#[path = "masks.rs"]
mod masks;

#[path = "audio_analysis.rs"]
mod audio_analysis;

#[path = "grading.rs"]
mod grading;

#[path = "library_cuts.rs"]
mod library_cuts;
use library_cuts::LibraryCut;
#[path = "print_effect.rs"]
mod print_effect;
#[path = "silhouette_effect.rs"]
mod silhouette_effect;
#[path = "spatial_effect.rs"]
mod spatial_effect;

#[path = "library_text.rs"]
mod library_text;

#[path = "title_stage.rs"]
pub mod title_stage;

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

type Result<T> = std::result::Result<T, String>;

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetOrganization {
    pub bin_id: Option<String>,
    pub favorite: Option<bool>,
    pub rating: Option<u8>,
    pub label: Option<String>,
    pub added_at: Option<u64>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaBin {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_id: Option<String>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    pub kind: String,
    pub duration: f64,
    pub width: u32,
    pub height: u32,
    pub audio: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    fps: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    video_codec: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    audio_codec: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    channels: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) bytes: Option<u64>,
    pub poster: Option<PathBuf>,
    pub proxy: Option<PathBuf>,
    pub peaks: Option<Vec<f32>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beats: Option<Vec<f64>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    signal: Option<audio_analysis::AudioSignal>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub alpha_video: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_asset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organization: Option<AssetOrganization>,
}

#[derive(Deserialize, Serialize)]
pub struct Track {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub muted: bool,
    pub hidden: bool,
    pub locked: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub solo: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
}

#[derive(Deserialize, Serialize)]
pub struct Key {
    pub at: f64,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub scale: Option<f64>,
    pub rotation: Option<f64>,
    pub opacity: Option<f64>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct CaptionWord {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CutTransition {
    pub from: String,
    pub kind: String,
    pub duration: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub centered: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matte_asset: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matte_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub matte_shape: Option<masks::Mask>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scene: Option<serde_json::Value>,
}

impl CutTransition {
    fn centered(&self) -> bool {
        self.centered.unwrap_or(false)
    }
}

fn wipe_axis(kind: &str) -> Option<&'static str> {
    match kind {
        "wipe" => Some("X/W"),
        "wipe-left" => Some("1-X/W"),
        "wipe-down" => Some("Y/H"),
        "wipe-up" => Some("1-Y/H"),
        "diagonal" => Some("(X/W+Y/H)/2"),
        "iris" => Some("hypot(2*X/W-1,2*Y/H-1)/sqrt(2)"),
        "box" => Some("max(abs(2*X/W-1),abs(2*Y/H-1))"),
        "barn" => Some("abs(2*X/W-1)"),
        _ => None,
    }
}

#[derive(Deserialize, Serialize)]
pub struct ChromaKey {
    pub color: String,
    pub tolerance: f64,
    pub feather: f64,
}

impl ChromaKey {
    fn filter(&self) -> Option<String> {
        let hex = self.color.strip_prefix('#')?;
        if hex.len() != 6 || !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return None;
        }
        let channel = |index| u8::from_str_radix(&hex[index..index + 2], 16).ok();
        let (r, g, b) = (channel(0)?, channel(2)?, channel(4)?);
        let tolerance = self.tolerance.clamp(1.0, 100.0) / 100.0;
        let feather = self.feather.clamp(0.0, 100.0) / 100.0;
        let distance = format!("sqrt((pow(r(X,Y)-{r},2)+pow(g(X,Y)-{g},2)+pow(b(X,Y)-{b},2))/195075)");
        let strength = if feather > 0.0 {
            format!("clip(({distance}-{tolerance:.5})/{feather:.5},0,1)")
        } else {
            format!("gt({distance},{tolerance:.5})")
        };
        Some(format!("geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*({strength})'"))
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub id: String,
    pub track_id: String,
    pub asset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub compound: Option<Compound>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub grades: Vec<grading::Grade>,
    pub label: String,
    pub start: f64,
    pub source: f64,
    pub length: f64,
    pub rate: f64,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub rotation: f64,
    pub opacity: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chroma_key: Option<ChromaKey>,
    pub volume: f64,
    pub fit: String,
    pub look: String,
    pub effects: Vec<String>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub frame_inputs: HashMap<String, serde_json::Value>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub motions: Vec<serde_json::Value>,
    pub fade_in: f64,
    pub fade_out: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_fade_in: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_fade_out: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zoom_in: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zoom_out: Option<f64>,
    pub keys: Vec<Key>,
    pub interpolation: Option<String>,
    #[serde(default)]
    pub masks: Vec<masks::Mask>,
    pub transition: Option<CutTransition>,
    pub exposure: Option<f64>,
    pub contrast: Option<f64>,
    pub saturation: Option<f64>,
    pub temperature: Option<f64>,
    pub flip_x: Option<bool>,
    pub flip_y: Option<bool>,
    pub crop: Option<f64>,
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub caption: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub word_timing: Option<Vec<CaptionWord>>,
    pub text_box: Option<bool>,
    pub text_outline: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    text_visual: Option<library_text::Visual>,
    pub color: String,
    pub font_size: f64,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Compound {
    pub tracks: Vec<Track>,
    pub clips: Vec<Clip>,
    pub duration: f64,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub markers: Vec<Marker>,
    pub range_in: Option<f64>,
    pub range_out: Option<f64>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sequence {
    pub id: String,
    pub name: String,
    pub tracks: Vec<Track>,
    pub clips: Vec<Clip>,
    #[serde(default)]
    pub markers: Vec<Marker>,
    pub range_in: Option<f64>,
    pub range_out: Option<f64>,
}

#[derive(Clone, Copy)]
struct RenderGroup<'a> {
    clip: &'a Clip,
    from: f64,
    to: f64,
}

struct RenderLayer<'a> {
    track: &'a Track,
    clip: &'a Clip,
    start: f64,
    from: f64,
    to: f64,
    muted: bool,
    hidden: bool,
    transition: Option<CutTransition>,
    audio_tail: f64,
    outgoing_cut: Option<CutTransition>,
    head_hold: f64,
    tail_hold: f64,
    window: (f64, f64),
    groups: Vec<RenderGroup<'a>>,
}

fn render_layers<'a>(
    tracks: &'a [Track],
    clips: &'a [Clip],
    shift: f64,
    window: (f64, f64),
    hidden: bool,
    muted: bool,
    layers: &mut Vec<RenderLayer<'a>>,
    groups: &mut Vec<RenderGroup<'a>>,
) {
    let by_id: HashMap<_, _> = clips.iter().map(|clip| (clip.id.as_str(), clip)).collect();
    let mut by_track: HashMap<&str, Vec<&Clip>> = HashMap::new();
    let mut cuts = HashMap::new();
    let mut outgoing_cuts = HashMap::new();
    let mut tails: HashMap<&str, f64> = HashMap::new();
    let mut holds: HashMap<&str, f64> = HashMap::new();
    for clip in clips {
        by_track.entry(&clip.track_id).or_default().push(clip);
        if let Some(cut) = clip.transition.as_ref().filter(|cut| {
            cut.duration > 0.0
                && by_id.get(cut.from.as_str()).is_some_and(|from| {
                    from.track_id == clip.track_id
                        && from.start < clip.start
                        && (from.start + from.length - clip.start
                            - if cut.centered() || library_cuts::edit(&cut.kind).is_some() { 0.0 } else { cut.duration })
                            .abs() < 0.002
                })
        }) {
            cuts.insert(clip.id.as_str(), cut);
            outgoing_cuts.insert(cut.from.as_str(), cut);
            if library_cuts::edit(&cut.kind).is_some() { continue; }
            let (map, length) = if cut.centered() {
                (&mut holds, cut.duration / 2.0)
            } else {
                (&mut tails, cut.duration)
            };
            map.entry(&cut.from)
                .and_modify(|value| *value = value.max(length))
                .or_insert(length);
        }
    }
    let picture_solo = tracks.iter().any(|track| track.kind != "audio" && track.solo && !track.hidden);
    let audio_solo = tracks.iter().any(|track| track.kind == "audio" && track.solo && !track.muted);
    for track in tracks.iter().rev() {
        let Some(mut entries) = by_track.remove(track.id.as_str()) else {
            continue;
        };
        entries.sort_by(|a, b| a.start.total_cmp(&b.start));
        let excluded = track.kind != "audio" && picture_solo && !track.solo;
        let hidden = hidden || track.hidden || excluded;
        let muted = muted || track.muted || excluded || (audio_solo && (track.kind != "audio" || !track.solo));
        for clip in entries {
            let start = clip.start + shift;
            let cut = cuts.get(clip.id.as_str()).copied();
            let head_hold = cut.filter(|cut| cut.centered() && library_cuts::edit(&cut.kind).is_none())
                .map_or(0.0, |cut| cut.duration / 2.0);
            let tail_hold = holds.get(clip.id.as_str()).copied().unwrap_or_default();
            let from = (start - head_hold).max(window.0);
            let to = (start + clip.length + tail_hold).min(window.1);
            if to <= from {
                continue;
            }
            if let Some(compound) = &clip.compound {
                let isolate = clip.grades.iter().any(|item| item.enabled)
                    || compound.tracks.iter().any(|track| track.kind == "effect");
                if isolate {
                    groups.push(RenderGroup { clip, from, to });
                }
                render_layers(
                    &compound.tracks,
                    &compound.clips,
                    start - clip.source,
                    (from, to),
                    hidden,
                    muted,
                    layers,
                    groups,
                );
                if isolate {
                    groups.pop();
                }
            } else {
                layers.push(RenderLayer {
                    track,
                    clip,
                    start,
                    from,
                    to,
                    muted,
                    hidden,
                    transition: cut.cloned(),
                    head_hold,
                    tail_hold,
                    window,
                    outgoing_cut: outgoing_cuts.get(clip.id.as_str()).map(|cut| (**cut).clone()),
                    audio_tail: tails.get(clip.id.as_str()).copied().unwrap_or_default(),
                    groups: groups.clone(),
                });
            }
        }
    }
}

fn validate_clips(clips: &[Clip]) -> Result<()> {
    for clip in clips {
        if clip.start < 0.0
            || clip.source < 0.0
            || clip.length < 1.0 / 120.0
            || !(0.25..=4.0).contains(&clip.rate)
        {
            return Err(format!("Invalid time range or speed for {}.", clip.label));
        }
        if let Some(compound) = &clip.compound {
            if clip.source + clip.length > compound.duration + 0.0001 || clip.rate != 1.0 {
                return Err(format!("Invalid compound clip range for {}.", clip.label));
            }
            validate_clips(&compound.clips)?;
        }
    }
    Ok(())
}

#[derive(Deserialize, Serialize)]
pub struct Marker {
    pub id: String,
    pub at: f64,
    pub name: String,
    pub color: String,
}

#[derive(Clone, Copy, Deserialize)]
pub struct ExportRange {
    pub start: f64,
    pub end: f64,
}

#[derive(Deserialize, Serialize)]
pub struct AutomationEdit { pub id: String, pub action: String, pub clip: String }

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub version: u32,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub match_first_clip: bool,
    #[serde(default)]
    pub reduce_text_motion: bool,
    #[serde(default)]
    pub reduce_clip_motion: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub automation_edits: Vec<AutomationEdit>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bins: Vec<MediaBin>,
    pub assets: Vec<Asset>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sequences: Vec<Sequence>,
    pub tracks: Vec<Track>,
    pub clips: Vec<Clip>,
    #[serde(default)]
    pub markers: Vec<Marker>,
    pub range_in: Option<f64>,
    pub range_out: Option<f64>,
}

impl Project {
    pub fn duration(&self) -> f64 {
        self.clips
            .iter()
            .map(|c| c.start + c.length)
            .fold(0.0, f64::max)
    }

    pub fn validate_range(&self, range: ExportRange) -> Result<()> {
        let length = range.end - range.start;
        if !range.start.is_finite()
            || !range.end.is_finite()
            || range.start < 0.0
            || range.end > self.duration() + 0.0001
            || length < 1.0 / self.fps as f64 - 0.0001
        {
            return Err("Set valid In and Out points before exporting a range.".into());
        }
        Ok(())
    }

    pub fn validate(&self) -> Result<()> {
        if self.version != 1
            || !(240..=3840).contains(&self.width)
            || !(240..=3840).contains(&self.height)
            || self.width % 2 != 0
            || self.height % 2 != 0
            || !(15..=60).contains(&self.fps)
        {
            return Err("Unsupported Cutlane project settings.".into());
        }
        validate_clips(&self.clips)?;
        for sequence in &self.sequences {
            validate_clips(&sequence.clips)?;
        }
        Ok(())
    }
}

#[derive(Clone)]
pub struct Ffmpeg {
    pub ffmpeg: PathBuf,
    pub ffprobe: PathBuf,
}

impl Ffmpeg {
    pub fn locate(resource_dir: Option<&Path>) -> Self {
        fn locate(name: &str, resource_dir: Option<&Path>) -> PathBuf {
            let bin = format!("{name}{}", std::env::consts::EXE_SUFFIX);
            let executable = std::env::current_exe().ok();
            let beside = executable
                .as_deref()
                .and_then(Path::parent)
                .map(|p| p.join("media-tools"));
            [
                resource_dir.map(|p| p.join("media-tools")),
                beside,
                std::env::var_os("CUTLANE_FFMPEG_DIR").map(PathBuf::from),
            ]
            .into_iter()
            .flatten()
            .map(|p| p.join(&bin))
            .find(|p| p.is_file())
            .unwrap_or_else(|| PathBuf::from(bin))
        }
        Self {
            ffmpeg: locate("ffmpeg", resource_dir),
            ffprobe: locate("ffprobe", resource_dir),
        }
    }

    pub fn probe(&self, path: &Path, id: String, cache: &Path) -> Result<Asset> {
        let output = quiet_cmd(&self.ffprobe)
            .args([
                "-v",
                "error",
                "-show_format",
                "-show_streams",
                "-of",
                "json",
            ])
            .arg(path)
            .output()
            .map_err(missing_tool)?;
        if !output.status.success() {
            return Err(error_tail(&output.stderr));
        }
        let info: serde_json::Value = serde_json::from_slice(&output.stdout).map_err(str_error)?;
        let streams = info["streams"].as_array().ok_or("Media has no streams.")?;
        let video = streams
            .iter()
            .find(|v| v["codec_type"] == "video" && v["disposition"]["attached_pic"] != 1);
        let audio_stream = streams.iter().find(|v| v["codec_type"] == "audio");
        let audio = audio_stream.is_some();
        let image = path.extension().and_then(OsStr::to_str).is_some_and(|ext| {
            ["jpg", "jpeg", "png", "webp", "bmp", "tif", "tiff"]
                .contains(&ext.to_ascii_lowercase().as_str())
        });
        let kind = if image {
            "image"
        } else if video.is_some() {
            "video"
        } else if audio {
            "audio"
        } else {
            return Err("This file has no usable media streams.".into());
        };
        let duration = if image {
            4.0
        } else {
            info["format"]["duration"]
                .as_str()
                .or_else(|| video.and_then(|v| v["duration"].as_str()))
                .and_then(|v| v.parse::<f64>().ok())
                .filter(|v| v.is_finite() && *v > 0.0)
                .ok_or("Could not determine the media duration.")?
        };
        let poster = cache.join(format!("{id}.jpg"));
        let poster = if video.is_some() || image {
            let written = quiet_cmd(&self.ffmpeg)
                .args(["-nostdin", "-y", "-v", "error", "-i"])
                .arg(path)
                .args([
                    "-vf",
                    "scale=320:-2:force_original_aspect_ratio=decrease",
                    "-frames:v",
                    "1",
                    "-threads",
                    "1",
                ])
                .arg(&poster)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .is_ok_and(|s| s.success());
            written.then_some(poster)
        } else {
            None
        };
        let (peaks, beats, signal) = audio.then(|| self.waveform(path, duration)).flatten()
            .map_or((None, None, None), |(peaks, beats, signal)| (Some(peaks), Some(beats), signal));
        let fps = video.filter(|_| !image).and_then(|stream| {
            ["avg_frame_rate", "r_frame_rate"].into_iter().find_map(|key| {
                let (numerator, denominator) = stream[key].as_str()?.split_once('/')?;
                let value = numerator.parse::<f64>().ok()? / denominator.parse::<f64>().ok()?;
                (value.is_finite() && value > 0.0).then_some(value)
            })
        });
        Ok(Asset {
            id,
            name: path
                .file_name()
                .unwrap_or(path.as_os_str())
                .to_string_lossy()
                .into_owned(),
            path: path.to_owned(),
            kind: kind.into(),
            duration,
            width: video.and_then(|v| v["width"].as_u64()).unwrap_or(0) as u32,
            height: video.and_then(|v| v["height"].as_u64()).unwrap_or(0) as u32,
            audio,
            fps,
            video_codec: video.and_then(|v| v["codec_name"].as_str()).map(str::to_owned),
            audio_codec: audio_stream.and_then(|v| v["codec_name"].as_str()).map(str::to_owned),
            channels: audio_stream.and_then(|v| v["channels"].as_u64()),
            bytes: fs::metadata(path).ok().map(|metadata| metadata.len()),
            poster,
            proxy: None,
            peaks,
            beats,
            signal,
            alpha_video: false,
            original_asset_id: None,
            organization: None,
        })
    }

    fn waveform(&self, path: &Path, duration: f64) -> Option<(Vec<f32>, Vec<f64>, Option<audio_analysis::AudioSignal>)> {
        let mut process = quiet_cmd(&self.ffmpeg)
            .args(["-nostdin", "-v", "error", "-i"])
            .arg(path)
            .args(["-map", "0:a:0", "-vn", "-ac", "1", "-ar", "8000", "-t", "14400", "-f", "s16le", "pipe:1"])
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        let result = audio_analysis::analyze(process.stdout.take()?, duration);
        process.wait().ok()?.success().then_some(result)
    }

    pub fn encoders(&self) -> Result<Vec<&'static str>> {
        self.available_encoders(&["libx264", "libopenh264", "h264_mf", "mpeg4"])
    }

    fn available_encoders(&self, candidates: &[&'static str]) -> Result<Vec<&'static str>> {
        let output = quiet_cmd(&self.ffmpeg)
            .args(["-hide_banner", "-encoders"])
            .output()
            .map_err(missing_tool)?;
        let text = String::from_utf8_lossy(&output.stdout);
        Ok(candidates.iter().copied()
            .filter(|codec| {
                text.lines()
                    .any(|line| line.split_whitespace().nth(1) == Some(*codec))
            })
            .collect())
    }

    pub fn proxy(&self, asset: &Asset, cache: &Path) -> Result<PathBuf> {
        if asset.kind != "video" {
            return Err("Choose a video asset.".into());
        }
        let proxy = cache.join(format!("{}-proxy.mp4", uuid::Uuid::new_v4()));
        let codecs = self.encoders()?;
        let mut error = "No H.264 encoder available for proxies.".to_owned();
        for codec in codecs.into_iter().filter(|v| *v != "mpeg4") {
            let mut command = quiet_cmd(&self.ffmpeg);
            command
                .args(["-nostdin", "-y", "-v", "error", "-threads", "2", "-i"])
                .arg(&asset.path)
                .args([
                    "-map",
                    "0:v:0",
                    "-map",
                    "0:a?",
                    "-vf",
                    "scale=-2:540:force_original_aspect_ratio=decrease:force_divisible_by=2",
                    "-pix_fmt",
                    "yuv420p",
                    "-g",
                    "15",
                    "-c:v",
                    codec,
                    "-b:v",
                    "1600k",
                ]);
            set_codec_options(&mut command, codec, "fast");
            let output = command
                .args(["-c:a", "aac", "-movflags", "+faststart"])
                .arg(&proxy)
                .output()
                .map_err(missing_tool)?;
            if output.status.success() {
                return Ok(proxy);
            }
            error = error_tail(&output.stderr);
        }
        let _ = fs::remove_file(&proxy);
        Err(error)
    }
}

pub fn quiet_cmd(program: &Path) -> Command {
    let command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut command = command;
        command.creation_flags(0x08000000);
        command
    }
    #[cfg(not(windows))]
    {
        command
    }
}

pub fn str_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}
fn missing_tool(error: std::io::Error) -> String {
    format!("Could not launch FFmpeg or FFprobe. {error}")
}
pub fn error_tail(bytes: &[u8]) -> String {
    let text = String::from_utf8_lossy(bytes);
    let lines = text.lines().rev().take(9).collect::<Vec<_>>();
    lines.into_iter().rev().collect::<Vec<_>>().join("\n")
}

pub fn set_codec_options(cmd: &mut Command, codec: &str, quality: &str) {
    match codec {
        "libx264" => {
            cmd.args([
                "-preset",
                if quality == "fast" {
                    "veryfast"
                } else {
                    "medium"
                },
                "-crf",
                match quality {
                    "fast" => "25",
                    "high" => "17",
                    _ => "21",
                },
            ]);
        }
        "h264_mf" => {
            cmd.args(["-hw_encoding", "0"]);
        }
        "mpeg4" => {
            cmd.args(["-q:v", if quality == "high" { "3" } else { "5" }]);
        }
        _ => {}
    }
}

// The Windows package ships the LGPL FFmpeg build, which includes lutyuv.
fn grade(brightness: f64, contrast: f64, saturation: f64) -> String {
    let center = "floor((minval+maxval+1)/2)";
    let luma = format!("(val-{center})*{contrast}+{center}+{brightness}*(maxval-minval)");
    let chroma = format!("(val-{center})*{saturation}+{center}");
    format!("lutyuv=y='{luma}':u='{chroma}':v='{chroma}'")
}

#[derive(Deserialize)]
struct LibraryEffect {
    filters: Vec<String>,
    geometry: Option<spatial_effect::Geometry>,
    program: Option<String>,
    frame: Option<String>,
    print: Option<print_effect::Print>,
    silhouette: Option<silhouette_effect::Silhouette>,
    fringe: Option<Fringe>,
    audio: Option<String>,
    #[serde(default)]
    glow: Vec<Glow>,
}

#[derive(Deserialize)]
struct Fringe {
    offsets: [[f64; 2]; 3],
}

impl Fringe {
    fn filter(&self, strength: &str) -> String {
        let channel = |plane, index: usize| {
            let [x, y] = self.offsets[index];
            format!("{plane}='{plane}(X-({x})*W*({strength}),Y-({y})*H*({strength}))'")
        };
        format!("geq={}:{}:{}:a='alpha(X,Y)'",channel("r",0),channel("g",1),channel("b",2))
    }
}

#[derive(Deserialize)]
struct Glow {
    filters: Vec<String>,
    opacity: f64,
    pulse: Option<[f64; 2]>,
}

fn library_effects() -> &'static HashMap<String, LibraryEffect> {
    static EFFECTS: std::sync::OnceLock<HashMap<String, LibraryEffect>> = std::sync::OnceLock::new();
    EFFECTS.get_or_init(|| {
        serde_json::from_str(include_str!("../../src/preset-effects.json"))
            .expect("compiled preset effects")
    })
}

struct VisualClock<'a> {
    sources: &'a [audio_analysis::AudioWindow<'a>],
    start: f64,
    span: f64,
    zero: f64,
}

impl VisualClock<'_> {
    fn strength(&self, control: &str) -> String {
        audio_analysis::envelope(self.sources,control,self.start,self.span,self.zero)
    }
}

fn visual_filters(look: &str, effects: &[String], clock: &VisualClock<'_>) -> Vec<String> {
    let mut filters = match look {
        "blue" => vec!["hue=h=12:s=1.22".into(), grade(0.0, 1.12, 1.0)],
        "frost" => vec![grade(0.07, 0.91, 0.66)],
        "amber" => vec!["colorbalance=rs=.09:bs=-.08".into(), grade(0.0, 1.13, 1.2)],
        "soft" => vec![grade(0.04, 0.85, 0.9)],
        "nordic" => vec![grade(-0.02, 1.22, 0.72)],
        "cinema" => vec![grade(-0.04, 1.29, 1.32)],
        "warm" => vec!["colorbalance=rs=.07:bs=-.06".into(), grade(0.07, 1.0, 1.28)],
        "vintage" => vec!["colorbalance=rs=.12:bs=-.08".into(), grade(0.0, 0.89, 0.79)],
        "matte" => vec![grade(0.0, 0.79, 0.86)],
        "mono" => vec![grade(0.0, 1.23, 0.0)],
        "high" => vec![grade(0.12, 1.0, 0.82)],
        _ => vec![],
    };
    for effect in effects {
        if let Some(record) = library_effects().get(effect) {
            filters.extend(record.filters.iter().cloned());
            if let Some(fringe) = &record.fringe {
                filters.push("format=gbrap".into());
                filters.push(fringe.filter("1"));
            }
            if let Some(effect) = &record.silhouette {
                filters.push("format=gbrap".into());
                filters.push(effect.filter());
            }
            if let Some(print) = &record.print {
                filters.push("format=gbrap".into());
                filters.push(print.filter("1"));
            }
            if let Some(geometry) = &record.geometry {
                let strength = record.audio.as_deref().map_or_else(|| "1".into(),|key| clock.strength(key));
                filters.push(geometry.filter("T", &strength));
            }
            continue;
        }
        let filter = match effect.as_str() {
            "glow" => grade(0.035, 1.0, 1.16),
            "blur" => "gblur=sigma=4".into(),
            "detail" => "unsharp=5:5:0.55".into(),
            "noir" => grade(0.0, 1.32, 0.0),
            "warmth" => {
                filters.push("colorbalance=rs=.08:bs=-.05".into());
                grade(0.0, 1.0, 1.38)
            }
            "cold" => "hue=h=17:s=1.28".into(),
            "wash" => grade(0.07, 0.79, 1.0),
            "dark" => grade(-0.10, 1.15, 1.0),
            "bleach" => grade(0.0, 1.36, 0.35),
            "moonlight" => {
                filters.push("colorbalance=rs=-.08:bs=.15:rh=-.07:bh=.10".into());
                grade(-0.17, 0.90, 0.64)
            }
            "golden" => {
                filters.push("colorbalance=rm=.06:bm=-.05:rh=.11:bh=-.12".into());
                grade(0.02, 0.93, 1.26)
            }
            "steel" => {
                filters.push("colorbalance=rs=-.05:bs=.12:bm=.08".into());
                grade(0.0, 1.0, 0.54)
            }
            "sepia" => {
                filters.push(grade(0.0, 1.0, 0.0));
                "colorbalance=rs=.11:gs=.031:bs=-.08:rm=.12:gm=.04:bm=-.10:rh=.12:gh=.03:bh=-.1".into()
            }
            "monochrome" => grade(0.0, 1.0, 0.0),
            "hue-shift" => "hue=h=45".into(),
            "saturation-crush" => grade(0.0, 1.0, 0.17),
            "vibrance" => "vibrance=intensity=.46".into(),
            "faded-matte" => grade(0.0, 0.76, 0.86),
            "pastel-wash" => grade(0.055, 0.86, 0.60),
            "gaussian" => "gblur=sigma=3".into(),
            "box-blur" => "avgblur=sizeX=6:sizeY=6:planes=7".into(),
            "defocus" => "gblur=sigma=9".into(),
            "half-tone" => grade(0.035, 0.88, 0.0),
            _ => continue,
        };
        filters.push(filter);
    }
    filters
}

fn render_effects(
    graph: &mut Vec<String>,
    mut source: String,
    tag: &str,
    look: &str,
    effects: &[String],
    enable: Option<&str>,
    clock: &VisualClock<'_>,
) -> String {
    let append = |graph: &mut Vec<String>, source: &str, filter: &str, output: &str| {
        let clause = enable.filter(|_| !filter.starts_with("format=")).map_or_else(String::new, |expression| {
            let separator = if filter.contains('=') { ':' } else { '=' };
            format!("{separator}enable='{expression}'")
        });
        graph.push(format!("[{source}]{filter}{clause}[{output}]"));
    };
    for (index, filter) in visual_filters(look, &[],clock).iter().enumerate() {
        let output = format!("{tag}_look{index}");
        append(graph, &source, filter, &output);
        source = output;
    }
    for (index, effect) in effects.iter().enumerate() {
        for (part, filter) in visual_filters("", std::slice::from_ref(effect),clock).iter().enumerate() {
            let output = format!("{tag}_{index}_{part}");
            append(graph, &source, filter, &output);
            source = output;
        }
        let Some(spec) = library_effects().get(effect) else { continue; };
        for (pass, glow) in spec.glow.iter().enumerate() {
            let node = format!("{tag}_{index}_glow{pass}");
            graph.push(format!("[{source}]format=gbrap,split=2[{node}_base][{node}_copy]"));
            let branch = glow.filters.iter().map(|filter| {
                match enable {
                    Some(expression) if !filter.starts_with("format=") => {
                        let separator = if filter.contains('=') { ':' } else { '=' };
                        format!("{filter}{separator}enable='{expression}'")
                    }
                    _ => filter.clone(),
                }
            }).collect::<Vec<_>>().join(",");
            graph.push(format!("[{node}_copy]{branch},format=gbrap[{node}_light]"));
            let amount = glow.opacity.clamp(0.0, 1.0);
            let clause = enable.map_or_else(String::new, |expression| format!(":enable='{expression}'"));
            let blend = glow.pulse.map_or_else(
                || format!("c0_mode=screen:c1_mode=screen:c2_mode=screen:c0_opacity={amount}:c1_opacity={amount}:c2_opacity={amount}"),
                |[hz, minimum]| {
                    let value = format!("A+(255-A)*B/255*{amount}*({minimum}+(1-{minimum})*(.5+.5*sin(2*PI*{hz}*T)))");
                    format!("c0_expr='{value}':c1_expr='{value}':c2_expr='{value}'")
                },
            );
            graph.push(format!("[{node}_base][{node}_light]blend={blend}:c3_expr='A'{clause}[{node}]"));
            source = node;
        }
    }
    source
}

fn transition_field(cut: &LibraryCut, duration: f64, start: f64, height: u32, outgoing: bool,
    clock: &VisualClock<'_>) -> Vec<String> {
    let LibraryCut::Field { effect, rate, power, blur, pan, spin, surfaces, print, audio, .. } = cut else { return Vec::new(); };
    let progress = |clock| format!("clip(({clock}-({start:.8}))/{duration:.8},0,1)");
    let weight = |clock| format!("pow(max(0,sin(PI*{})),{power})", progress(clock));
    let end = start + duration;
    let enable = format!(":enable='gte(t,{start:.8})*lt(t,{end:.8})'");
    let mut filters = Vec::new();
    let strength = audio.as_deref().map_or_else(|| weight("T"), |control| format!("({})*({})",weight("T"),clock.strength(control)));
    if let Some(field) = effect.as_ref().and_then(|id| library_effects().get(id)).and_then(|record| record.geometry.as_ref()) {
        let warp = field.filter(&format!("{rate}*{}", progress("T")), &strength);
        filters.push(format!("{warp}{enable}"));
    }
    if let Some(fringe) = effect.as_ref().and_then(|id| library_effects().get(id)).and_then(|record| record.fringe.as_ref()) {
        filters.push("format=gbrap".into());
        filters.push(format!("{}{enable}",fringe.filter(&weight("T"))));
    }
    if pan.is_some() || spin.is_some() {
        let direction = if outgoing { 1.0 } else { -1.0 };
        let canvas = spatial_effect::Geometry::camera(
            pan.unwrap_or_default().map(|value| value * direction),
            spin.unwrap_or_default() * direction,
        );
        let warp = canvas.filter("0", &weight("T"));
        filters.push(format!("{warp}{enable}"));
    }
    if let Some([exit, enter]) = surfaces {
        let face = if outgoing { exit } else { enter };
        let warp = face.filter(&progress("T"), "1");
        filters.push(format!("{warp}{enable}"));
    }
    if let Some(print) = print.as_ref().and_then(|id| library_effects().get(id)).and_then(|record| record.print.as_ref()) {
        filters.push("format=gbrap".into());
        filters.push(format!("{}{enable}", print.filter(&weight("T"))));
    }
    if let Some([horizontal,vertical])=blur {
        let amount=weight("t");
        for band in 1..=3 {
            let size=|width| ((width as f64*height as f64*band as f64/3240.0).round() as u32).clamp(1,180);
            filters.push(format!("avgblur=sizeX={}:sizeY={}:planes=7:enable='gt(t,{start:.8})*lt(t,{end:.8})*gt({amount},{})*lte({amount},{})'",
                size(*horizontal),size(*vertical),(band-1) as f64/3.0,band as f64/3.0));
        }
    }
    filters
}

fn slide_position(x: &mut String, y: &mut String, at: f64, duration: f64, direction: (f64, f64), smooth: bool, outgoing: bool) {
    let linear = format!("clip((t-({at:.6}))/{duration:.6},0,1)");
    let progress = if smooth { library_cuts::smooth(&linear) } else { linear };
    let shifted = if outgoing { format!("-({progress})") } else { format!("1-({progress})") };
    x.push_str(&format!("+100*({})*({shifted})", direction.0));
    y.push_str(&format!("+100*({})*({shifted})", direction.1));
}

fn motion(clip: &Clip, at: &str, base: f64, value: fn(&Key) -> Option<f64>) -> String {
    let mut points = vec![(0.0, base)];
    for key in &clip.keys {
        if key.at >= 0.0 && key.at <= clip.length {
            if let Some(next) = value(key) {
                points.push((key.at, next));
            }
        }
    }
    points.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut time, mut pos) = points[0];
    let mut segments = vec![];
    for (next, to) in points.into_iter().skip(1) {
        if next > time {
            segments.push((
                next,
                masks::segment(clip.interpolation.as_deref(), at, time, next, pos, to),
            ));
        }
        time = next;
        pos = to;
    }
    segments
        .into_iter()
        .rev()
        .fold(format!("{pos:.5}"), |rest, (end, line)| {
            format!("if(lt({at},{end:.6}),{line},{rest})")
        })
}

fn close_groups(
    graph: &mut Vec<String>,
    previous: &mut String,
    groups: &mut Vec<(RenderGroup<'_>, String)>,
    keep: usize,
    next: usize,
) {
    while groups.len() > keep {
        let (group, parent) = groups.pop().expect("open compound group");
        let depth = groups.len();
        let mut source = previous.clone();
        let filters = grading::filters(&group.clip.grades);
        if !filters.is_empty() {
            let tag = format!("group_grade_{next}_{depth}");
            graph.push(format!("[{source}]{}[{tag}]", filters.join(",")));
            source = tag;
        }
        let tag = format!("group_out_{next}_{depth}");
        let (from, to) = (group.from, group.to);
        let format = if groups.is_empty() {
            ""
        } else {
            ":format=auto"
        };
        graph.push(format!("[{parent}][{source}]overlay=eof_action=pass:repeatlast=0{format}:enable='gte(t,{from:.6})*lt(t,{to:.6})'[{tag}]"));
        *previous = tag;
    }
}

enum InputMode { Media, Still, AlphaVideo, FrameSequence }

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TitleFramePlan {
    pub layer: usize,
    pub clip_id: String,
    pub origin: f64,
    pub first: usize,
    pub count: usize,
    pub raster: bool,
}

pub struct PreparedTitle {
    pub first: usize,
    pub path: PathBuf,
}

fn project_layers(project: &Project) -> Vec<RenderLayer<'_>> {
    let mut layers = Vec::new();
    render_layers(&project.tracks, &project.clips, 0.0, (0.0, project.duration()),
        false, false, &mut layers, &mut Vec::new());
    layers
}

fn needs_title_frames(project: &Project, clip: &Clip) -> bool {
    !project.reduce_text_motion && clip.text_visual.as_ref().and_then(|style| style.animation.as_ref())
        .is_some_and(library_text::title_motion::canvas_title)
}

fn frame_window(from: f64, to: f64, fps: u32, range: Option<ExportRange>) -> (usize, usize) {
    let (from, to) = range.map_or((from, to), |selection| (from.max(selection.start), to.min(selection.end)));
    let frame = |time: f64| (time * fps as f64 - 0.000_001).ceil().max(0.0) as usize;
    (frame(from), frame(to))
}

fn program_span(layer: &RenderLayer<'_>) -> Option<(f64, f64)> {
    if layer.hidden || !matches!(layer.track.kind.as_str(), "video" | "effect") {
        return None;
    }
    if layer.clip.effects.iter().any(|id| library_effects().get(id).is_some_and(|fx| fx.program.is_some())) {
        return Some((layer.from, layer.to));
    }
    let cut = layer.transition.as_ref().filter(|cut| library_cuts::has_program(&cut.kind))?;
    let start = layer.start - if cut.centered() { cut.duration / 2.0 } else { 0.0 };
    Some((layer.from.max(start), layer.to.min(start + cut.duration)))
}

const RASTER_LAYER_BASE: usize = 1 << 30;

fn uses_raster(clip: &Clip) -> bool {
    !clip.motions.is_empty() || clip.effects.iter().any(|id| library_effects().get(id).is_some_and(|effect| effect.frame.is_some()))
}

pub fn title_frame_plan(project: &Project, range: Option<ExportRange>) -> Vec<TitleFramePlan> {
    let mut plans = Vec::new();
    for (i, layer) in project_layers(project).into_iter().enumerate() {
        let span = if layer.track.kind == "text" && !layer.hidden && needs_title_frames(project, layer.clip)
            && !layer.clip.text.as_deref().unwrap_or(&layer.clip.label).trim().is_empty() {
            Some((layer.from, layer.to))
        } else {
            program_span(&layer)
        };
        if let Some((from, to)) = span {
            let (first, end) = frame_window(from, to, project.fps, range);
            if end > first { plans.push(TitleFramePlan { layer: i, clip_id: layer.clip.id.clone(),
                origin: layer.start, first, count: end-first, raster: false }); }
        }
        if layer.track.kind == "video" && !layer.hidden && uses_raster(layer.clip)
            && project.assets.iter().any(|asset| Some(asset.id.as_str()) == layer.clip.asset_id.as_deref() && asset.kind != "audio") {
            let count = (layer.clip.length * project.fps as f64).ceil() as usize;
            if count > 0 { plans.push(TitleFramePlan { layer: RASTER_LAYER_BASE+i, clip_id: layer.clip.id.clone(),
                origin: layer.start, first: 0, count, raster: true }); }
        }
    }
    plans
}

fn overlay_program(
    graph: &mut Vec<String>, inputs: &mut Vec<(PathBuf, InputMode)>, source: &mut String,
    index: usize, fps: u32, span: Option<(f64, f64)>, range: Option<ExportRange>,
    frames: &HashMap<usize, PreparedTitle>,
) -> Result<()> {
    let Some((from, to)) = span else { return Ok(()); };
    let (first, end) = frame_window(from, to, fps, range);
    if end <= first { return Ok(()); }
    let entry = frames.get(&index).ok_or("Preset overlay frames are missing from this export.")?;
    if entry.first != first { return Err("Preset overlay timing changed during export.".into()); }
    let input = inputs.len();
    inputs.push((entry.path.clone(), InputMode::FrameSequence));
    graph.push(format!("[{input}:v:0]format=rgba,settb=1/{fps},setpts=PTS+{first}[program{index}]"));
    let out = format!("programstage{index}");
    graph.push(format!("[{source}][program{index}]overlay=format=auto:eof_action=pass:repeatlast=0[{out}]"));
    *source = out;
    Ok(())
}

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    #[default]
    H264,
    Hevc,
    Webm,
    Gif,
    Webp,
    Apng,
    Png,
    Jpg,
    Mp3,
    Wav,
}

impl ExportFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::H264 | Self::Hevc => "mp4",
            Self::Webm => "webm",
            Self::Gif => "gif",
            Self::Webp => "webp",
            Self::Apng => "apng",
            Self::Png => "png",
            Self::Jpg => "jpg",
            Self::Mp3 => "mp3",
            Self::Wav => "wav",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::H264 => "MP4 (H.264)",
            Self::Hevc => "MP4 (H.265)",
            Self::Webm => "WebM (VP9)",
            Self::Gif => "Animated GIF",
            Self::Webp => "Animated WebP",
            Self::Apng => "Animated PNG",
            Self::Png => "PNG still frame",
            Self::Jpg => "JPEG still frame",
            Self::Mp3 => "MP3 audio",
            Self::Wav => "WAV audio",
        }
    }

    pub fn picture(self) -> bool {
        !matches!(self, Self::Mp3 | Self::Wav)
    }

    pub fn video(self) -> bool {
        matches!(self, Self::H264 | Self::Hevc | Self::Webm)
    }

    fn sound(self) -> bool {
        self.video() || !self.picture()
    }

    pub fn validate_bitrate(self, bitrate: Option<u32>) -> Result<()> {
        if bitrate.is_some_and(|rate| !self.video() || !(100..=100_000).contains(&rate)) {
            return Err("Choose a video bitrate between 100 and 100,000 kb/s.".into());
        }
        Ok(())
    }

    fn encoders(self, legacy_fallback: bool) -> &'static [&'static str] {
        match self {
            Self::H264 if legacy_fallback => &["h264_nvenc", "h264_qsv", "h264_amf", "libx264", "libopenh264", "h264_mf", "mpeg4"],
            Self::H264 => &["h264_nvenc", "h264_qsv", "h264_amf", "libx264", "libopenh264", "h264_mf"],
            Self::Hevc => &["hevc_nvenc", "hevc_qsv", "hevc_amf", "libx265", "hevc_mf"],
            Self::Webm => &["vp9_qsv", "libvpx-vp9"],
            Self::Gif => &["gif"],
            Self::Webp => &["libwebp_anim"],
            Self::Apng => &["apng"],
            Self::Png => &["png"],
            Self::Jpg => &["mjpeg"],
            Self::Mp3 => &["libmp3lame"],
            Self::Wav => &["pcm_s16le"],
        }
    }

    fn configure(self, command: &mut Command, codec: &str, quality: &str, bitrate: Option<u32>) {
        if self.picture() {
            command.args(["-map", "[vout]", "-c:v", codec]);
        }
        if self.sound() {
            command.args(["-map", "[aout]"]);
        }
        if self.video() {
            command.args(["-pix_fmt", "yuv420p"]);
            if let Some(bitrate) = bitrate {
                command.args(["-b:v", &format!("{bitrate}k")]);
                if matches!(codec, "libx264" | "libx265") {
                    command.args(["-preset", "veryfast"]);
                }
            } else if matches!(codec, "libx265" | "libvpx-vp9") {
                let factor = match quality { "fast" => "32", "high" => "20", _ => "26" };
                command.args(["-crf", factor]);
                if codec == "libx265" {
                    command.args(["-preset", "veryfast", "-x265-params", "pools=2:log-level=error"]);
                } else {
                    command.args(["-b:v", "0", "-cpu-used", "4"]);
                }
            } else {
                if !matches!(codec, "libx264" | "mpeg4") {
                    let rate = match quality { "fast" => "4000k", "high" => "14000k", _ => "8000k" };
                    command.args(["-b:v", rate]);
                }
                set_codec_options(command, codec, quality);
            }
            if codec == "hevc_mf" || (codec == "h264_mf" && bitrate.is_some()) {
                command.args(["-hw_encoding", "0"]);
            }
        }
        match self {
            Self::H264 | Self::Hevc => {
                command.args(["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"]);
                if matches!(self, Self::Hevc) { command.args(["-tag:v", "hvc1"]); }
            }
            Self::Webm => { command.args(["-c:a", "libopus", "-b:a", "128k"]); }
            Self::Gif => { command.args(["-loop", "0"]); }
            Self::Webp => {
                let value = match quality { "fast" => "63", "high" => "92", _ => "80" };
                command.args(["-loop", "0", "-quality", value]);
            }
            Self::Apng => { command.args(["-plays", "0", "-f", "apng"]); }
            Self::Png => { command.args(["-frames:v", "1", "-update", "1"]); }
            Self::Jpg => { command.args(["-frames:v", "1", "-update", "1", "-q:v", "2"]); }
            Self::Mp3 => {
                let rate = match quality { "fast" => "128k", "high" => "320k", _ => "192k" };
                command.args(["-c:a", codec, "-b:a", rate]);
            }
            Self::Wav => { command.args(["-c:a", codec, "-ar", "48000", "-ac", "2"]); }
        }
    }
}

#[derive(Clone, Copy, Default)]
pub struct ExportOptions {
    pub format: ExportFormat,
    pub bitrate: Option<u32>,
    pub legacy_fallback: bool,
}

struct Graph {
    inputs: Vec<(PathBuf, InputMode)>,
    pub filters: String,
    pub duration: f64,
}

impl Graph {
    fn build(project: &Project, work: &Path, range: Option<ExportRange>,
        title_frames: &HashMap<usize, PreparedTitle>, format: ExportFormat) -> Result<Self> {
        project.validate()?;
        let duration = project.duration();
        if duration <= 0.0 {
            return Err("Add media or a title to the timeline before exporting.".into());
        }
        let (w, h, fps) = (project.width, project.height, project.fps);
        let assets: HashMap<_, _> = project.assets.iter().map(|a| (a.id.as_str(), a)).collect();
        let mut graph = Vec::new();
        if format.picture() {
            graph.push(format!("color=c=black:s={w}x{h}:r={fps}:d={duration:.6}[base]"));
        }
        let mut inputs = vec![];
        let mut audio = vec![];
        let mut previous = "base".to_owned();
        let layers = project_layers(project);
        let active_audio = layers.iter().filter_map(|layer| {
            let asset = assets.get(layer.clip.asset_id.as_deref()?)?;
            let signal = asset.signal.as_ref()?;
            let clip = layer.clip;
            if !asset.audio || layer.muted || clip.volume <= 0.0 { return None; }
            Some(audio_analysis::AudioWindow {
                signal, from:layer.from.max(layer.start), to:layer.to.min(layer.start+clip.length),
                start:layer.start, source:clip.source, rate:clip.rate, volume:clip.volume.clamp(0.0,200.0)/100.0,
            })
        }).collect::<Vec<_>>();
        let mut outgoing_mattes = HashMap::new();
        let mut groups: Vec<(RenderGroup<'_>, String)> = Vec::new();
        for (i, layer) in layers.into_iter().enumerate() {
            let program = program_span(&layer);
            let RenderLayer {
                track,
                clip,
                start,
                from,
                to,
                hidden,
                muted,
                transition,
                audio_tail,
                outgoing_cut,
                head_hold,
                tail_hold,
                window,
                groups: target_groups,
            } = layer;
            if format.picture() {
                let prefix = groups
                    .iter()
                    .zip(&target_groups)
                    .take_while(|((open, _), target)| std::ptr::eq(open.clip, target.clip))
                    .count();
                close_groups(&mut graph, &mut previous, &mut groups, prefix, i);
                for (depth, &group) in target_groups.iter().enumerate().skip(prefix) {
                    let tag = format!("group_{i}_{depth}");
                    graph.push(format!(
                        "color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format=rgba[{tag}]"
                    ));
                    groups.push((group, std::mem::replace(&mut previous, tag)));
                }
            }
            let (length, source, rate) = (clip.length, clip.source, clip.rate);
            let enable = format!("gte(t,{from:.6})*lt(t,{to:.6})");
            if format.picture() && track.kind == "text" && !hidden {
                let text = clip.text.as_deref().unwrap_or(&clip.label);
                if text.trim().is_empty() {
                    continue;
                }
                if needs_title_frames(project, clip) {
                    let (first, end) = frame_window(from, to, fps, range);
                    if end <= first { continue; }
                    let frames = title_frames.get(&i).ok_or("Text animation frames are missing from this export.")?;
                    if frames.first != first { return Err("Text animation timing changed during export.".into()); }
                    let input = inputs.len();
                    inputs.push((frames.path.clone(), InputMode::FrameSequence));
                    let configured = clip.text_visual.as_ref().and_then(|visual| visual.animation.as_ref());
                    let backdrop = configured.and_then(library_text::title_motion::backdrop);
                    if let Some(backdrop) = backdrop {
                        let opacity = if backdrop == "frost" { 0.38 } else { 0.27 };
                        graph.push(format!("[{input}:v:0]format=rgba,settb=1/{fps},setpts=PTS+{first},split=2[ink{i}][glassmask{i}]"));
                        graph.push(format!("[glassmask{i}]alphaextract[glassalpha{i}]"));
                        graph.push(format!("[{previous}]split=2[glassbase{i}][glasscopy{i}]"));
                        let glass = if backdrop == "frost" {
                            "gblur=sigma=6:steps=2".into()
                        } else {
                            let (distortion, speed) = match backdrop { "prism" => (0.037, 0.4), "water" => (0.030, 4.8), _ => (0.016, 0.65) };
                            let sample = |channel| format!("{channel}(X+W*{distortion}*sin(Y/H*36+T*{speed}),Y+H*{distortion}*cos(X/W*29-T*{speed}))");
                            format!("geq=r='{}':g='{}':b='{}'", sample("r"), sample("g"), sample("b"))
                        };
                        graph.push(format!("[glasscopy{i}]{glass}[refracted{i}]"));
                        graph.push(format!("[refracted{i}][glassalpha{i}]alphamerge[stained{i}]"));
                        graph.push(format!("[glassbase{i}][stained{i}]overlay=eof_action=pass:repeatlast=0:format=auto:enable='{enable}'[glass{i}]"));
                        graph.push(format!("[ink{i}]colorchannelmixer=aa={opacity}[animatedtitle{i}]"));
                        previous = format!("glass{i}");
                    } else {
                        graph.push(format!("[{input}:v:0]format=rgba,settb=1/{fps},setpts=PTS+{first}[animatedtitle{i}]"));
                    }
                    graph.push(format!("[{previous}][animatedtitle{i}]overlay=eof_action=pass:repeatlast=0:format=auto:enable='{enable}'[stage{i}]"));
                    previous = format!("stage{i}");
                    continue;
                }
                let default = library_text::Visual::default();
                let visual = clip.text_visual.as_ref().unwrap_or(&default);
                let animation = visual.animation.as_ref().and_then(|settings|
                    library_text::title_motion::Motion::new(settings, length, project.reduce_text_motion));
                let font = provide_font(work, visual.font.as_deref() == Some("mono"), text)?;
                let fontbase = h as f64 * clip.font_size.clamp(1.0, 30.0) / 100.0;
                let clock = format!("(t-({start:.6}))");
                let text_scale = motion(clip, &clock, clip.scale, |key| key.scale);
                let opacity = motion(clip, &clock, clip.opacity, |key| key.opacity);
                let fade_in = if clip.fade_in > 0.0 {
                    format!("min(1,{clock}/{:.6})", clip.fade_in)
                } else { "1".into() };
                let fade_out = if clip.fade_out > 0.0 {
                    format!("min(1,({length:.6}-{clock})/{:.6})", clip.fade_out)
                } else { "1".into() };
                let alpha = format!("clip(({opacity})/100,0,1)*clip(min({fade_in},{fade_out}),0,1)");
                let color = animation.as_ref().and_then(|effect| effect.tint())
                    .or_else(|| library_text::hex(&clip.color)).unwrap_or("FFFFFF");
                let x = motion(clip, &clock, clip.x.clamp(-150.0, 150.0), |k| k.x);
                let y = motion(clip, &clock, clip.y.clamp(-150.0, 150.0), |k| k.y);
                if let Some(plate) = visual.plate.as_deref().and_then(library_text::hex) {
                    let next = format!("title_plate{i}");
                    graph.push(format!("[{previous}]drawbox=c=0x{plate}:t=fill:enable='{enable}'[{next}]"));
                    previous = next;
                }
                let rotating = clip.rotation != 0.0 || clip.keys.iter().any(|key| key.rotation.is_some());
                let stretch = library_text::stretch(visual, start);
                let mask = library_text::mask(visual, start, length);
                let blur = library_text::blur_in(visual, start, h);
                let animation_filters = animation.as_ref().map_or_else(Vec::new, |effect|
                    effect.filters(start, from, to, fontbase / h as f64 * clip.scale / 100.0, h));
                let centered_text = rotating || stretch.is_some() || !animation_filters.is_empty();
                let isolated = centered_text || mask.is_some() || blur.is_some();
                let source = if isolated {
                    let label = format!("title_layer{i}");
                    let seconds = to - from + 1.0 / fps as f64;
                    graph.push(format!("color=c=black@0:s={w}x{h}:r={fps}:d={seconds:.6},format=rgba,setpts=PTS+({from:.6})/TB[{label}]"));
                    label
                } else {
                    previous.clone()
                };
                let staggered = visual.reveal.as_deref() == Some("stagger");
                let line_units = animation.as_ref().is_some_and(|effect| effect.line_units());
                let prefix_reveal = visual.reveal.is_some() && !staggered
                    || animation.as_ref().is_some_and(|effect| effect.types_text());
                let left = if prefix_reveal { "w*.2" } else { "(w-tw)/2" };
                let mut x = if centered_text { left.to_owned() } else { format!("{left}+w*({x})/100") };
                if let Some(period) = visual.scroll_period.filter(|value| (1.0..=30.0).contains(value)) {
                    x.push_str(&format!("+w*(1.1-2.2*mod(max(0,{clock}),{period})/{period})"));
                }
                let y_offset = if centered_text { "0".to_owned() } else { format!("h*({y})/100") };
                let box_color = visual.box_color.as_deref().and_then(library_text::hex)
                    .map_or_else(|| "black@0.72".into(), |hex| format!("0x{hex}"));
                let alignment = if visual.align.as_deref() == Some("left") || prefix_reveal { "L" } else { "C" };
                let counter = library_text::counter_content(text, visual, &clock);
                let expansion = if counter.is_some() { "normal" } else { "none" };
                let mut draws = Vec::new();
                let styled;
                let content = if visual.style.as_deref() == Some("underline") {
                    styled = text.chars().flat_map(|glyph| {
                        std::iter::once(glyph).chain((!glyph.is_whitespace()).then_some('\u{0332}'))
                    }).collect::<String>();
                    styled.as_str()
                } else {
                    counter.as_deref().unwrap_or(text)
                };
                let stages = animation.as_ref().and_then(|effect| effect.typing_steps(content))
                    .unwrap_or_else(|| library_text::steps(content, visual).into_iter()
                        .map(|(text, from, until)| (text, from, until, None)).collect());
                for (step, (prefix, from, until, blink)) in stages.into_iter().enumerate() {
                    let mut active = format!("{enable}*gte({clock},{from:.6})");
                    if let Some(until) = until {
                        active.push_str(&format!("*lt({clock},{until:.6})"));
                    }
                    if let Some(visible) = blink {
                        let relation = if visible { "lt" } else { "gte" };
                        active.push_str(&format!("*{relation}(mod(max(0,{clock}),.64),.32)"));
                    }
                    let mut lines = vec![(prefix.as_ref(), 1.0, 0.0)];
                    if let Some((large, small)) = prefix.split_once('\n').filter(|_| visual.layout.as_deref() == Some("headline")) {
                        lines = vec![(large, 1.0, -0.29), (small, 0.55, 0.49)];
                    }
                    if staggered || line_units {
                        let values = prefix.split('\n');
                        let middle = values.clone().count().saturating_sub(1) as f64 / 2.0;
                        lines = values.enumerate().map(|(line, value)| (value, 1.0, (line as f64 - middle) * 1.15)).collect();
                    }
                    let count = lines.len();
                    for (line, (part, size, down)) in lines.into_iter().enumerate() {
                        if part.is_empty() { continue; }
                        let mut alpha = if staggered {
                            format!("{alpha}*({})", library_text::stagger_alpha(visual, line, count, &clock))
                        } else { alpha.clone() };
                        let textfile = format!("title{i}_{step}_{line}.txt");
                        fs::write(work.join(&textfile), part).map_err(str_error)?;
                        let baseline = fontbase * down;
                        let motion_style = animation.as_ref().and_then(|effect| effect.style()).or(visual.style.as_deref());
                        let mut px = x.clone();
                        let mut py = y_offset.clone();
                        let mut scale = text_scale.clone();
                        let mut ghost = Vec::new();
                        let mut glow = "1".to_owned();
                        if let Some(effect) = &animation {
                            let phase = effect.phase(&clock, if line_units { line } else { 0 }, if line_units { count } else { 1 });
                            let field = |name, rest| effect.field(name, &phase, rest);
                            if effect.has("alpha") { alpha.push_str(&format!("*clip({},0,1)", field("alpha", 1.0))); }
                            if effect.has("scale") { scale = format!("({scale})*max(.001,{})", field("scale", 1.0)); }
                            if effect.has("x") { px.push_str(&format!("+h*({})/1080", field("x", 0.0))); }
                            if effect.has("travel") { px.push_str(&format!("+w*({})", field("travel", 0.0))); }
                            if effect.has("y") { py.push_str(&format!("+h*({})/1080", field("y", 0.0))); }
                            if effect.has("rise") { py.push_str(&format!("+{fontbase}*1.15*({})", field("rise", 0.0))); }
                            if effect.has("shadow") {
                                let dim = field("shadow", 0.0);
                                ghost.push(("0x171014", "0".into(), format!("{fontbase}*.15"), format!("0.9*clip({dim},0,1)")));
                            }
                            if effect.has("rgb") {
                                let shift = field("rgb", 0.0);
                                let level = format!("clip({shift},0,1)");
                                ghost.push(("0xFF3255", format!("-6*h*({shift})/1080"), "0".into(), level.clone()));
                                ghost.push(("0x1ACCEC", format!("6*h*({shift})/1080"), "0".into(), level));
                            }
                            if effect.has("glow") { glow = format!("clip({},0,1)", field("glow", 1.0)); }
                        }
                        let fontsize = format!("max(1,{fontbase}*{size}*({scale})/100)");
                        let common = format!("drawtext=textfile={textfile}:fontfile={font}:expansion={expansion}:text_align={alignment}:fontsize='{fontsize}'");
                        for (fill, dx, dy, level) in ghost {
                            draws.push(format!("{common}:fontcolor={fill}:alpha='({alpha})*({level})':x='{px}+({dx})':y='(h-th)/2+{py}+({baseline})+({dy})':enable='{active}'"));
                        }
                        let halo_size = animation.as_ref().map_or(1.0, |effect| effect.halo_size());
                        let passes = library_text::draw_passes(motion_style, color, fontbase * size * halo_size);
                        for (pass, (fill, style, dx, dy)) in passes.iter().enumerate() {
                            let box_style = if clip.text_box == Some(true) && pass == 0 {
                                format!(":box=1:boxcolor={box_color}:boxborderw={}", (fontbase * 0.11).round().max(1.0))
                            } else { String::new() };
                            let outline = if clip.text_outline == Some(true) && motion_style.is_none() { ":borderw=2:bordercolor=black" } else { "" };
                            let halo = if motion_style == Some("neon") && pass + 1 < passes.len() { &glow } else { "1" };
                            draws.push(format!("{common}:fontcolor={fill}{box_style}{outline}{style}:alpha='({alpha})*({halo})':x='{px}+({dx})':y='(h-th)/2+{py}+({baseline})+({dy})':enable='{active}'"));
                        }
                    }
                }
                if draws.is_empty() {
                    continue;
                }
                if let Some(stretch) = stretch { draws.push(stretch); }
                draws.extend(animation_filters);
                if rotating {
                    let angle = motion(clip, &clock, clip.rotation, |key| key.rotation);
                    draws.push(format!("rotate=angle='({angle})*PI/180':c=none"));
                }
                if let Some(mask) = mask { draws.push(mask); }
                if let Some(blur) = blur { draws.push(blur); }
                if isolated {
                    graph.push(format!("[{source}]{}[title_render{i}]", draws.join(",")));
                    let offset_x = if centered_text {
                        format!("W*({})/100", motion(clip, &clock, clip.x.clamp(-150.0, 150.0), |k| k.x))
                    } else { "0".to_owned() };
                    let offset_y = if centered_text { format!("H*({y})/100") } else { "0".to_owned() };
                    graph.push(format!("[{previous}][title_render{i}]overlay=x='{offset_x}':y='{offset_y}':format=auto:eof_action=pass:repeatlast=0:enable='{enable}'[stage{i}]"));
                } else {
                    graph.push(format!("[{source}]{}[stage{i}]", draws.join(",")));
                }
                previous = format!("stage{i}");
                continue;
            }
            if format.picture() && track.kind == "effect" && !hidden {
                let clock = VisualClock { sources:&active_audio,start:from,span:to-from,zero:0.0 };
                previous = render_effects(&mut graph, previous, &format!("effect{i}"), &clip.look, &clip.effects, Some(&enable), &clock);
                overlay_program(&mut graph, &mut inputs, &mut previous, i, fps, program, range, title_frames)?;
                continue;
            }
            let Some(asset) = clip
                .asset_id
                .as_deref()
                .and_then(|id| assets.get(id).copied())
            else {
                continue;
            };
            let render_video = format.picture() && track.kind == "video" && asset.kind != "audio" && !hidden;
            let incoming_edit = transition.as_ref().and_then(|cut| library_cuts::edit(&cut.kind).map(|action| (cut, action)));
            let outgoing_edit = outgoing_cut.as_ref().and_then(|cut| library_cuts::edit(&cut.kind).map(|action| (cut, action)));
            let lead = incoming_edit.filter(|(_, action)| matches!(*action, "lead" | "bridge"))
                .map_or(0.0, |(cut, action)| (cut.duration * if action == "bridge" { 0.5 } else { 1.0 }).min(source / rate));
            let follow = outgoing_edit.filter(|(_, action)| matches!(*action, "tail" | "bridge"))
                .map_or(0.0, |(cut, action)| (cut.duration * if action == "bridge" { 0.5 } else { 1.0 })
                    .min(((asset.duration - source) / rate - length).max(0.0)));
            let freeze = outgoing_edit.filter(|(_, action)| *action == "freeze")
                .map_or(0.0, |(cut, _)| cut.duration.min((length - 1.0 / fps as f64).max(0.0)));
            let audio_base = start - lead;
            let audio_length = lead + length + follow - freeze;
            let audio_from = if lead > 0.0 { audio_base.max(window.0) } else { from.max(start) };
            let audio_to = if follow > 0.0 { (start + length + follow).min(window.1) } else { to.min(start + length - freeze) };
            let render_audio =
                format.sound() && asset.audio && !muted && clip.volume > 0.0 && audio_to > audio_from;
            if !render_video && !render_audio {
                continue;
            }
            if !asset.path.is_file() {
                return Err(format!("Media is offline: {}", asset.name));
            }
            let input = inputs.len();
            let image = asset.kind == "image";
            let mode = if image { InputMode::Still } else if asset.alpha_video { InputMode::AlphaVideo } else { InputMode::Media };
            inputs.push((asset.path.clone(), mode));

            if render_video {
                let raster = uses_raster(clip);
                let (picture, src_at, picture_rate) = if raster {
                    let frame = title_frames.get(&(RASTER_LAYER_BASE+i)).ok_or("Processed source frames are missing from this export.")?;
                    let index = inputs.len();
                    inputs.push((frame.path.clone(), InputMode::FrameSequence));
                    (index, 0.0, 1.0)
                } else {
                    (input, if image { 0.0 } else { source }, rate)
                };
                let mut edits = vec![
                    format!("trim=start={src_at:.6}:duration={:.6}", (length - freeze) * picture_rate),
                    format!("setpts=(PTS-STARTPTS)/{picture_rate:.6}"),
                    format!("fps={fps}"),
                ];
                if freeze > 0.0 {
                    edits.push(format!("tpad=stop_mode=clone:stop_duration={freeze:.6}"));
                }
                if let Some(key) = clip.chroma_key.as_ref().filter(|_| !raster).and_then(ChromaKey::filter) {
                    edits.push("format=rgba".into());
                    edits.push(key);
                }
                let ratio = if clip.fit == "cover" {
                    "increase"
                } else {
                    "decrease"
                };
                edits.push(if clip.fit == "stretch" {
                    format!("scale={w}:{h}")
                } else {
                    format!("scale={w}:{h}:force_original_aspect_ratio={ratio}:force_divisible_by=2")
                });
                if clip.fit == "cover" {
                    edits.push(format!("crop={w}:{h}"));
                }
                let scale = motion(clip, "t", clip.scale.clamp(5.0, 400.0), |k| {
                    k.scale.map(|v| v.clamp(5.0, 400.0))
                });
                let zoom_in = clip.zoom_in.filter(|time| *time > 0.0)
                    .map_or_else(|| "0".into(), |time| format!("clip(1-t/{time:.6},0,1)"));
                let zoom_out = clip.zoom_out.filter(|time| *time > 0.0)
                    .map_or_else(|| "0".into(), |time| format!("clip(1-({length:.6}-t)/{time:.6},0,1)"));
                let scale = format!("({scale})*(1+0.2*max({zoom_in},{zoom_out}))");
                let matte_graph = masks::graph(&clip.masks, w, h, fps, length);
                let scaled=format!("scale=w='max(2,trunc(iw*({scale})/200)*2)':h='max(2,trunc(ih*({scale})/200)*2)':eval=frame");
                if matte_graph.is_none() {
                    edits.push(scaled.clone());
                }
                let mut source = format!("{picture}:v:0");
                let clock = VisualClock { sources:&active_audio,start,span:length,zero:start };
                let branched = clip.effects.iter().any(|id| library_effects().get(id).is_some_and(|entry| !entry.glow.is_empty()));
                if branched {
                    let base = format!("vid{i}_base");
                    graph.push(format!("[{source}]{}[{base}]", edits.join(",")));
                    source = render_effects(&mut graph, base, &format!("vid{i}_fx"), &clip.look, &clip.effects, None,&clock);
                    edits.clear();
                } else {
                    edits.extend(visual_filters(&clip.look, &clip.effects,&clock));
                }
                edits.extend(grading::filters(&clip.grades));
                let exposure = clip.exposure.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.0025;
                let contrast = 1.0 + clip.contrast.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.008;
                let saturation = 1.0 + clip.saturation.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.01;
                let temperature = clip.temperature.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.0015;
                if exposure != 0.0 || contrast != 1.0 || saturation != 1.0 {
                    edits.push(grade(exposure, contrast, saturation));
                }
                if temperature != 0.0 {
                    edits.push(format!("colorbalance=rs={temperature}:bs={}", -temperature));
                }
                edits.push("format=rgba".into());
                let input_label = if let Some(matte) = matte_graph {
                    if clip.fit != "cover" {
                        edits.push(format!("pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black@0"));
                    }
                    graph.push(format!(
                        "[{source}]{},split=2[orig{i}][getalpha{i}]",
                        edits.join(",")
                    ));
                    graph.push(format!("[getalpha{i}]alphaextract,setsar=1[alpha{i}]"));
                    graph.push(format!("{matte}[matte{i}]"));
                    graph.push(format!(
                        "[alpha{i}][matte{i}]blend=all_mode=multiply:shortest=1[maskedalpha{i}]"
                    ));
                    graph.push(format!("[orig{i}][maskedalpha{i}]alphamerge[masked{i}]"));
                    edits = vec![scaled];
                    format!("masked{i}")
                } else {
                    source
                };
                if clip.flip_x == Some(true) {
                    edits.push("hflip".into());
                }
                if clip.flip_y == Some(true) {
                    edits.push("vflip".into());
                }
                if clip.rotation != 0.0 || clip.keys.iter().any(|key| key.rotation.is_some()) {
                    let angle = motion(clip, "t", clip.rotation, |key| key.rotation);
                    // Bound the canvas for animated angles without retaining transparent GPU-sized buffers.
                    edits.push(format!(
                        "rotate=angle='({angle})*PI/180':ow='hypot(iw,ih)':oh=ow:c=none"
                    ));
                }
                let crop = clip.crop.unwrap_or(0.0).clamp(0.0, 45.0) / 100.0;
                let animated_opacity = clip.keys.iter().any(|key| key.opacity.is_some());
                let legacy_cut = transition.as_ref().filter(|cut| !cut.centered());
                let wipe = legacy_cut.and_then(|cut| wipe_axis(&cut.kind).map(|axis| (cut, axis)));
                if crop > 0.0 || animated_opacity || wipe.is_some() {
                    let opacity = motion(clip, "T", clip.opacity.clamp(0.0, 100.0), |key| {
                        key.opacity.map(|value| value.clamp(0.0, 100.0))
                    });
                    let mut mask = format!("alpha(X,Y)*({opacity})/100");
                    if crop > 0.0 {
                        let edge = 1.0 - crop;
                        mask.push_str(&format!(
                            "*between(X/W,{crop},{edge})*between(Y/H,{crop},{edge})"
                        ));
                    }
                    if let Some((cut, axis)) = wipe {
                        mask.push_str(&format!("*lte({axis},min(1,T/{:.6}))", cut.duration));
                    }
                    edits.push(format!("geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='{mask}'"));
                } else if clip.opacity < 100.0 {
                    edits.push(format!(
                        "colorchannelmixer=aa={:.4}",
                        clip.opacity.clamp(0.0, 100.0) / 100.0
                    ));
                }
                let fade_in = legacy_cut
                    .filter(|cut| cut.kind == "dissolve")
                    .map(|cut| cut.duration)
                    .unwrap_or(clip.fade_in)
                    .max(clip.visual_fade_in.unwrap_or(0.0));
                if fade_in > 0.0 {
                    edits.push(format!(
                        "fade=t=in:st=0:d={:.6}:alpha=1",
                        fade_in.min(length)
                    ));
                }
                let fade_out = clip.fade_out.max(clip.visual_fade_out.unwrap_or(0.0));
                if fade_out > 0.0 {
                    let duration = fade_out.min(length);
                    edits.push(format!(
                        "fade=t=out:st={:.6}:d={duration:.6}:alpha=1",
                        length - duration
                    ));
                }
                if head_hold > 0.0 || tail_hold > 0.0 {
                    edits.push(format!("tpad=start_mode=clone:start_duration={head_hold:.6}:stop_mode=clone:stop_duration={tail_hold:.6}"));
                }
                if let Some(cut) = transition.as_ref().filter(|cut| cut.centered()) {
                    if cut.kind == "dissolve" {
                        edits.push(format!("fade=t=in:st=0:d={:.6}:alpha=1", cut.duration));
                    } else if let Some(axis) = wipe_axis(&cut.kind) {
                        edits.push(format!(
                            "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*lte({axis},min(1,T/{:.6}))'",
                            cut.duration
                        ));
                    }
                }
                let visual_start = start - head_hold;
                let library_cut = transition.as_ref().and_then(|cut| library_cuts::lookup(&cut.kind).map(|look| (cut, look)));
                if let Some((cut, look)) = library_cut {
                    let clock = VisualClock { sources:&active_audio,start:visual_start,span:cut.duration,zero:visual_start };
                    edits.extend(transition_field(look, cut.duration, 0.0, h, false,&clock));
                    if let Some(filter) = library_cuts::color_filter(look, cut.duration, 0.0) {
                        edits.push(filter);
                    }
                    if let Some(filter) = library_cuts::transform(look, cut.duration, 0.0, false, w, h) {
                        edits.push(filter);
                    }
                    if let Some(filter) = library_cuts::alpha(look, cut.duration) {
                        edits.push(filter);
                    }
                    if let LibraryCut::Dip { color, hold } = look {
                        let duration = cut.duration;
                        let fade = duration * (1.0 - hold) / 2.0;
                        graph.push(format!("color=c=0x{color}:s={w}x{h}:r={fps}:d={duration:.6},format=rgba,fade=t=in:st=0:d={fade:.6}:alpha=1,setpts=PTS+({visual_start:.6})/TB[dip{i}]"));
                        graph.push(format!("[{previous}][dip{i}]overlay=eof_action=pass:repeatlast=0:enable='{enable}'[dip_stage{i}]"));
                        previous = format!("dip_stage{i}");
                    }
                }
                if let Some(cut) = outgoing_cut.as_ref() {
                    if let Some(look) = library_cuts::lookup(&cut.kind) {
                        let overlap = cut.duration * if cut.centered() { 0.5 } else { 1.0 };
                        let cut_start = start + length - overlap - visual_start;
                        let clock = VisualClock { sources:&active_audio,start:visual_start+cut_start,span:cut.duration,zero:visual_start };
                        edits.extend(transition_field(look, cut.duration, cut_start, h, true,&clock));
                        if let Some(filter) = library_cuts::color_filter(look, cut.duration, cut_start) {
                            edits.push(filter);
                        }
                        if let Some(filter) = library_cuts::transform(look, cut.duration, cut_start, true, w, h) {
                            edits.push(filter);
                        }
                    }
                }
                edits.push(format!("setpts=PTS-STARTPTS+({visual_start:.6})/TB"));
                graph.push(format!("[{input_label}]{}[vid{i}]", edits.join(",")));
                let mut x = motion(clip, &format!("(t-({start:.6}))"), clip.x, |k| k.x);
                let mut y = motion(clip, &format!("(t-({start:.6}))"), clip.y, |k| k.y);
                if let Some((cut, LibraryCut::Slide { x: dx, y: dy, smooth, .. })) = library_cut {
                    slide_position(&mut x, &mut y, visual_start, cut.duration, (*dx, *dy), *smooth, false);
                }
                if let Some(cut) = outgoing_cut.as_ref() {
                    if let Some(LibraryCut::Slide { x: dx, y: dy, push: true, smooth }) = library_cuts::lookup(&cut.kind) {
                        let cut_start = start + length - cut.duration * if cut.centered() { 0.5 } else { 1.0 };
                        slide_position(&mut x, &mut y, cut_start, cut.duration, (*dx, *dy), *smooth, true);
                    }
                }
                let format = if groups.is_empty() {
                    ""
                } else {
                    ":format=auto"
                };
                let placement = format!("x='(W-w)/2+W*({x})/100':y='(H-h)/2+H*({y})/100'");
                let mut video = format!("vid{i}");
                if outgoing_cut.as_ref().and_then(|cut| library_cuts::lookup(&cut.kind))
                    .and_then(library_cuts::matte_source).is_some_and(|source| matches!(source,"alpha"|"tracked")) {
                    let regular = format!("vidmain{i}");
                    graph.push(format!("[{video}]split=2[{regular}][tmatteClip{i}]"));
                    graph.push(format!("color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format=rgba[tmatteBlank{i}]"));
                    let result = format!("tmatte{i}");
                    graph.push(format!("[tmatteBlank{i}][tmatteClip{i}]overlay={placement}:eof_action=pass:repeatlast=0:format=auto[{result}]"));
                    if let Some(old) = outgoing_mattes.insert(clip.id.as_str(),result) {
                        graph.push(format!("[{old}]nullsink"));
                    }
                    video = regular;
                }
                let source_matte = library_cut.and_then(|(cut, look)| library_cuts::luma_matte(look, visual_start, cut.duration));
                let mixer = library_cut.and_then(|(cut, look)| library_cuts::mix_filter(look,visual_start,cut.duration));
                if let Some(matte) = source_matte {
                    let (cut, look) = library_cut.expect("matte for an existing cut");
                    let method = library_cuts::matte_source(look);
                    let input = match method {
                        Some("alpha" | "tracked") => outgoing_mattes.remove(cut.from.as_str()),
                        Some("shape" | "path") => cut.matte_shape.as_ref().and_then(|shape| {
                            let shape = masks::expanding(shape,cut.duration);
                            let prepared = masks::graph(&[shape],w,h,fps,duration-visual_start)?;
                            let node = format!("customMatte{i}");
                            graph.push(format!("{prepared},setpts=PTS+({visual_start:.6})/TB[{node}]"));
                            Some(node)
                        }),
                        Some("text") => {
                            let text = cut.matte_text.as_deref().unwrap_or("CUTLANE").trim();
                            let text: String = text.chars().take(40).collect();
                            let font = provide_font(work,false,&text)?;
                            let path = format!("cut-matte-{i}.txt");
                            fs::write(work.join(&path),&text).map_err(str_error)?;
                            let step = format!("clip((t-({visual_start:.6}))/{:.6},0,1)",cut.duration);
                            let size = (h as f64 * 0.25).min(w as f64 * 1.53 / text.chars().count().max(1) as f64);
                            let node = format!("typedMatte{i}");
                            graph.push(format!("color=c=black:s={w}x{h}:r={fps}:d={duration:.6},drawtext=fontfile={font}:textfile={path}:expansion=none:fontcolor=white:fontsize='max(6,{size:.4}*(.55+.55*{step}))':x=(w-tw)/2:y=(h-th)/2:fix_bounds=1[{node}]"));
                            Some(node)
                        }
                        Some("asset" | "logo" | "image" | "depth" | "subject" | "sky") => {
                            if let Some(asset) = cut.matte_asset.as_deref().and_then(|id| assets.get(id))
                                .filter(|asset| asset.kind != "audio") {
                                if !asset.path.is_file() { return Err(format!("Matte is offline: {}",asset.name)); }
                                let input = inputs.len();
                                let mode = if asset.kind == "image" { InputMode::Still } else if asset.alpha_video { InputMode::AlphaVideo } else { InputMode::Media };
                                inputs.push((asset.path.clone(),mode));
                                let node = format!("customMatte{i}");
                                graph.push(format!("[{input}:v:0]format=rgba,scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black@0,fps={fps},tpad=stop_mode=clone:stop_duration={duration:.6},trim=duration={:.6},setsar=1,setpts=PTS-STARTPTS+({visual_start:.6})/TB[{node}]",duration-visual_start));
                                Some(node)
                            } else { None }
                        }
                        _ => None,
                    };
                    if let Some(input) = input {
                        graph.push(format!("[{input}]{matte}[lumaMatte{i}]"));
                    } else {
                        graph.push(format!("[{previous}]split=2[lumaA{i}][lumaSrc{i}]"));
                        previous = format!("lumaA{i}");
                        graph.push(format!("[lumaSrc{i}]{matte}[lumaMatte{i}]"));
                    }
                    graph.push(format!("color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format=rgba[lumaBlank{i}]"));
                    graph.push(format!("[lumaBlank{i}][{video}]overlay={placement}:eof_action=pass:repeatlast=0:format=auto,format=gbrap,split=2[lumaB{i}][lumaAlphaIn{i}]"));
                    graph.push(format!("[lumaAlphaIn{i}]alphaextract[lumaAlpha{i}]"));
                    graph.push(format!("[lumaAlpha{i}][lumaMatte{i}]blend=all_mode=multiply:shortest=1[lumaMask{i}]"));
                    graph.push(format!("[lumaB{i}][lumaMask{i}]alphamerge[lumaBMask{i}]"));
                    graph.push(format!("[{previous}][lumaBMask{i}]overlay=eof_action=pass:repeatlast=0{format}:enable='{enable}'[stage{i}]"));
                } else if let Some(mix) = mixer {
                    graph.push(format!("[{previous}]split=2[mixBack{i}][mixAraw{i}]"));
                    graph.push(format!("[mixAraw{i}]format=gbrap[mixA{i}]"));
                    graph.push(format!("color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format=rgba[mixBlank{i}]"));
                    graph.push(format!("[mixBlank{i}][{video}]overlay={placement}:eof_action=pass:repeatlast=0:format=auto,format=gbrap,split=2[mixB{i}][mixBraw{i}]"));
                    graph.push(format!("[mixBraw{i}]alphaextract[mixAlpha{i}]"));
                    graph.push(format!("[mixA{i}][mixB{i}]{mix}[mixRGB{i}]"));
                    graph.push(format!("[mixRGB{i}][mixAlpha{i}]alphamerge[mixed{i}]"));
                    graph.push(format!("[mixBack{i}][mixed{i}]overlay=eof_action=pass:repeatlast=0{format}:enable='{enable}'[stage{i}]"));
                } else {
                    graph.push(format!("[{previous}][{video}]overlay={placement}:eof_action=pass:repeatlast=0{format}:enable='{enable}'[stage{i}]"));
                }
                previous = format!("stage{i}");
                overlay_program(&mut graph, &mut inputs, &mut previous, i, fps, program, range, title_frames)?;
            }

            if render_audio {
                let mut edits = vec![
                    format!("atrim=start={:.6}:duration={:.6}", source - lead * rate, audio_length * rate),
                    "asetpts=PTS-STARTPTS".into(),
                ];
                if rate < 0.5 {
                    edits.push("atempo=0.5".into());
                }
                if rate > 2.0 {
                    edits.push("atempo=2".into());
                }
                let tempo = if rate < 0.5 {
                    rate * 2.0
                } else if rate > 2.0 {
                    rate / 2.0
                } else {
                    rate
                };
                if tempo != 1.0 {
                    edits.push(format!("atempo={tempo:.6}"));
                }
                let fade_in = clip
                    .fade_in
                    .max(transition.as_ref().filter(|cut| !cut.centered() && library_cuts::edit(&cut.kind).is_none()).map_or(0.0, |cut| cut.duration))
                    .max((lead * 0.57).min(0.20))
                    .min(length);
                let fade_out = clip.fade_out.max(audio_tail).max((follow * 0.57).min(0.2)).min(length);
                if fade_in > 0.0 {
                    edits.push(format!("afade=t=in:d={fade_in:.6}"));
                }
                if fade_out > 0.0 {
                    edits.push(format!(
                        "afade=t=out:st={:.6}:d={fade_out:.6}",
                        audio_length - fade_out
                    ));
                }
                edits.push(format!(
                    "volume={:.5}",
                    clip.volume.clamp(0.0, 200.0) / 100.0
                ));
                if audio_from > audio_base || audio_to < audio_base + audio_length {
                    edits.push(format!(
                        "atrim=start={:.6}:end={:.6}",
                        audio_from - audio_base,
                        audio_to - audio_base
                    ));
                    edits.push("asetpts=PTS-STARTPTS".into());
                }
                edits.push(format!("adelay={}:all=1", (audio_from * 1000.0).round() as u64));
                graph.push(format!("[{input}:a:0]{}[aud{i}]", edits.join(",")));
                audio.push(format!("[aud{i}]"));
            }
        }
        for (_, matte) in outgoing_mattes { graph.push(format!("[{matte}]nullsink")); }
        close_groups(&mut graph, &mut previous, &mut groups, 0, usize::MAX);
        let (video_trim, audio_trim, output_duration) = if let Some(range) = range {
            project.validate_range(range)?;
            let (start, end) = (range.start, range.end);
            (
                format!("trim=start={start:.6}:end={end:.6},setpts=PTS-STARTPTS,"),
                format!(",atrim=start={start:.6}:end={end:.6},asetpts=PTS-STARTPTS"),
                end - start,
            )
        } else {
            (String::new(), String::new(), duration)
        };
        match format {
            ExportFormat::Gif => {
                graph.push(format!("[{previous}]{video_trim}format=rgb24,split[giff][palf]"));
                graph.push("[palf]palettegen=stats_mode=single[pal]".into());
                graph.push("[giff][pal]paletteuse=new=1[vout]".into());
            }
            ExportFormat::Apng | ExportFormat::Png => graph.push(format!("[{previous}]{video_trim}format=rgb24[vout]")),
            ExportFormat::Jpg => graph.push(format!("[{previous}]{video_trim}format=yuvj444p[vout]")),
            _ if format.picture() => graph.push(format!("[{previous}]{video_trim}format=yuv420p[vout]")),
            _ => {}
        }
        if format.sound() && audio.is_empty() {
            graph.push(format!(
                "anullsrc=r=48000:cl=stereo,atrim=duration={duration:.6}{audio_trim}[aout]"
            ));
        } else if format.sound() {
            graph.push(format!("{}amix=inputs={}:duration=longest:normalize=0,alimiter=limit=.95:latency=1,apad,atrim=duration={duration:.6}{audio_trim}[aout]",
                audio.join(""), audio.len()));
        }
        Ok(Self {
            inputs,
            filters: graph.join(";\n"),
            duration: output_duration,
        })
    }
}

fn provide_font(work: &Path, mono: bool, text: &str) -> Result<&'static str> {
    let (file, windows_font, script_font) = if text.chars().any(|c| matches!(c as u32, 0x0900..=0x097f)) {
        ("font-devanagari.ttf", "Nirmala.ttf", "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf")
    } else if text.chars().any(|c| matches!(c as u32, 0x0e00..=0x0e7f)) {
        ("font-thai.ttf", "LeelawUI.ttf", "/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf")
    } else if mono {
        ("font-mono.ttf", "consola.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf")
    } else {
        ("font.ttf", "segoeui.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
    };
    let target = work.join(file);
    if target.is_file() {
        return Ok(file);
    }
    let windows = std::env::var_os("WINDIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("C:/Windows"))
        .join("Fonts");
    for font in [
        windows.join(windows_font),
        PathBuf::from(script_font),
        windows.join("arial.ttf"),
        PathBuf::from("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ] {
        if font.is_file() {
            fs::copy(font, &target).map_err(str_error)?;
            return Ok(file);
        }
    }
    Err("A compatible system font is required to export titles.".into())
}

pub fn export_project(
    tools: &Ffmpeg,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    stop: &std::sync::atomic::AtomicBool,
    report: impl Fn(f64),
) -> Result<String> {
    export_with_titles(tools, project, output, quality, range, &HashMap::new(), stop, report)
}

fn append_inputs(command: &mut Command, graph: &Graph, fps: u32) {
    let fps = fps.to_string();
    for (path, mode) in &graph.inputs {
        match mode {
            InputMode::Still => { command.args(["-loop", "1", "-framerate", &fps]); }
            InputMode::AlphaVideo => { command.args(["-c:v", "libvpx-vp9"]); }
            InputMode::FrameSequence => { command.args(["-f", "image2", "-framerate", &fps, "-start_number", "0"]); }
            InputMode::Media => {}
        }
        command.args(["-threads", "2", "-i"]).arg(path);
    }
}

pub fn export_with_titles(
    tools: &Ffmpeg,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    title_frames: &HashMap<usize, PreparedTitle>,
    stop: &std::sync::atomic::AtomicBool,
    report: impl Fn(f64),
) -> Result<String> {
    export_with_title_frames(tools, project, output, quality, range, title_frames, stop, true, report)
}

pub fn export_with_title_frames(
    tools: &Ffmpeg,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    title_frames: &HashMap<usize, PreparedTitle>,
    stop: &std::sync::atomic::AtomicBool,
    overwrite: bool,
    report: impl Fn(f64),
) -> Result<String> {
    export_with_options(tools, project, output, quality, range, title_frames, stop, overwrite,
        ExportOptions { legacy_fallback: true, ..ExportOptions::default() }, report)
}

pub fn export_with_options(
    tools: &Ffmpeg,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    title_frames: &HashMap<usize, PreparedTitle>,
    stop: &std::sync::atomic::AtomicBool,
    overwrite: bool,
    options: ExportOptions,
    report: impl Fn(f64),
) -> Result<String> {
    use std::io::{BufRead, BufReader};
    use std::sync::{atomic::Ordering, mpsc};
    use std::time::Duration;

    let format = options.format;
    format.validate_bitrate(options.bitrate)?;
    let folder = output.parent().ok_or("Choose an output directory.")?;
    if project.assets.iter().any(|a| {
        a.path == output
            || fs::canonicalize(&a.path)
                .ok()
                .zip(fs::canonicalize(output).ok())
                .is_some_and(|(a, b)| a == b)
    }) {
        return Err("Choose a different file name to preserve your source media.".into());
    }
    let work = tempfile::tempdir().map_err(str_error)?;
    let graph = Graph::build(project, work.path(), range, title_frames, format)?;
    fs::write(work.path().join("timeline.ffgraph"), &graph.filters).map_err(str_error)?;
    let pending = tempfile::Builder::new()
        .suffix(&format!(".{}", format.extension()))
        .tempfile_in(folder)
        .map_err(str_error)?
        .into_temp_path();
    let output_path: &Path = pending.as_ref();
    let encoders = tools.available_encoders(format.encoders(options.legacy_fallback))?;
    let mut last_error = format!("FFmpeg has no available encoder for {}.", format.label());
    for codec in encoders {
        if stop.load(Ordering::Relaxed) {
            return Err("Canceled".into());
        }
        let stderr = fs::File::create(work.path().join("render.log")).map_err(str_error)?;
        let mut command = quiet_cmd(&tools.ffmpeg);
        command.args([
            "-nostdin",
            "-y",
            "-v",
            "error",
            "-filter_complex_threads",
            "2",
        ]);
        append_inputs(&mut command, &graph, project.fps);
        command.args([
            "-filter_complex_script", "timeline.ffgraph",
            "-t", &format!("{:.6}", graph.duration),
            "-threads", "4",
        ]);
        format.configure(&mut command, codec, quality, options.bitrate);
        command.args(["-progress", "pipe:1", "-nostats"])
            .arg(output_path)
            .stdout(Stdio::piped())
            .stderr(stderr);
        let mut child = command
            .current_dir(work.path())
            .spawn()
            .map_err(missing_tool)?;
        let stream = child.stdout.take().expect("export stdout is piped");
        let (send, receive) = mpsc::channel();
        let reader = std::thread::spawn(move || {
            for line in BufReader::new(stream)
                .lines()
                .map_while(std::result::Result::ok)
            {
                if let Some(time) = line
                    .strip_prefix("out_time_us=")
                    .and_then(|v| v.parse::<f64>().ok())
                {
                    let _ = send.send(time / 1_000_000.0);
                }
            }
        });
        let result = loop {
            if stop.load(Ordering::Relaxed) {
                let _ = child.kill();
                let _ = child.wait();
                break Err("Canceled".to_string());
            }
            if let Some(status) = child.try_wait().map_err(str_error)? {
                break Ok(status);
            }
            if let Ok(seconds) = receive.recv_timeout(Duration::from_millis(120)) {
                report((seconds / graph.duration).clamp(0.0, 0.99));
            }
        };
        let _ = reader.join();
        if result?.success() && fs::metadata(output_path).is_ok_and(|m| m.len() > 0) {
            if stop.load(Ordering::Relaxed) {
                return Err("Canceled".into());
            }
            if overwrite {
                pending.persist(output).map_err(str_error)?;
            } else {
                pending.persist_noclobber(output).map_err(str_error)?;
            }
            return Ok(if codec == "mpeg4" { "MP4 (MPEG-4 Part 2)".to_owned() }
                else { format!("{} · {codec}", format.label()) });
        }
        let detail = error_tail(&fs::read(work.path().join("render.log")).unwrap_or_default());
        last_error = if detail.is_empty() { format!("{codec} did not produce an output file.") }
            else { format!("{codec}: {detail}") };
    }
    Err(last_error)
}

pub fn export_still(tools: &Ffmpeg, project: &Project, output: &Path, at: f64) -> Result<()> {
    project.validate()?;
    if !at.is_finite() || project.duration() <= 0.0 {
        return Err("Place an image or video on the timeline before exporting a frame.".into());
    }
    if project.assets.iter().any(|asset| {
        asset.path == output
            || fs::canonicalize(&asset.path)
                .ok()
                .zip(fs::canonicalize(output).ok())
                .is_some_and(|(a, b)| a == b)
    }) {
        return Err("Choose a different file name to preserve your source media.".into());
    }
    let folder = output.parent().ok_or("Choose an output directory.")?;
    let frame = 1.0 / project.fps as f64;
    let start = (at / frame).floor().max(0.0) * frame;
    let start = start.min((project.duration() - frame).max(0.0));
    let end = (start + frame).min(project.duration());
    let work = tempfile::tempdir().map_err(str_error)?;
    let graph = Graph::build(project, work.path(), Some(ExportRange { start, end }), &HashMap::new(), ExportFormat::H264)?;
    fs::write(
        work.path().join("still.ffgraph"),
        format!("{};[aout]anullsink", graph.filters),
    )
    .map_err(str_error)?;
    let pending = tempfile::Builder::new()
        .suffix(".png")
        .tempfile_in(folder)
        .map_err(str_error)?
        .into_temp_path();
    let pending_path: &Path = pending.as_ref();
    let mut command = quiet_cmd(&tools.ffmpeg);
    command.args([
        "-nostdin",
        "-y",
        "-v",
        "error",
        "-filter_complex_threads",
        "2",
    ]);
    append_inputs(&mut command, &graph, project.fps);
    let result = command
        .args([
            "-filter_complex_script",
            "still.ffgraph",
            "-map",
            "[vout]",
            "-frames:v",
            "1",
            "-c:v",
            "png",
            "-threads",
            "1",
            "-update",
            "1",
        ])
        .arg(pending_path)
        .current_dir(work.path())
        .output()
        .map_err(missing_tool)?;
    if !result.status.success() {
        return Err(error_tail(&result.stderr));
    }
    if fs::metadata(pending_path).map_err(str_error)?.len() == 0 {
        return Err("No visible frame was rendered at the playhead.".into());
    }
    pending.persist(output).map_err(str_error)?;
    Ok(())
}
