#[path = "masks.rs"]
mod masks;

#[path = "audio_sync.rs"]
pub mod audio_sync;

#[path = "audio_analysis.rs"]
mod audio_analysis;
#[path = "transform_expression.rs"]
mod transform_expression;
#[path = "input_color.rs"]
mod input_color;
#[path = "hdr_timeline.rs"]
mod hdr_timeline;
#[path = "cea708.rs"]
mod cea708;
#[path = "rolling_shutter.rs"]
mod rolling_shutter;
#[path = "warp_stabilization.rs"]
mod warp_stabilization;
#[path = "shared_media.rs"]
pub mod shared_media;
#[path = "corner_pin.rs"]
mod corner_pin;
#[path = "room_reduction.rs"]
pub mod room_reduction;

#[path = "audio_mix.rs"]
mod audio_mix;
use audio_mix::{AudioAutomation, AudioMix, AudioStrip};
#[path = "delivery_qc.rs"]
pub mod delivery_qc;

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

#[path = "visual_analysis.rs"]
pub mod visual_analysis;
use visual_analysis::SourceCrop;

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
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
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub smart_tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub people: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub visual_descriptions: Vec<VisualDescription>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct VisualDescription {
    pub at: f64,
    pub text: String,
    pub vector: String,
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
pub struct SourceSubclip {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub people: Vec<String>,
    pub id: String,
    pub name: String,
    pub start: f64,
    pub end: f64,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReversedSource {
    pub asset_id: String,
    pub start: f64,
    pub duration: f64,
}

#[path = "reverse_media.rs"]
mod reverse_media;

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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_color: Option<input_color::InputColor>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub library_digest: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) audio_codec: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_timecode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) channels: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) bytes: Option<u64>,
    pub poster: Option<PathBuf>,
    pub proxy: Option<PathBuf>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub optimized: Option<PathBuf>,
    pub peaks: Option<Vec<f32>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub transcript: Vec<CaptionWord>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub transcript_words: Vec<CaptionWord>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub speech_indexed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recording_kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stock_sound: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beats: Option<Vec<f64>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    signal: Option<audio_analysis::AudioSignal>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub alpha_video: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_asset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reversed_from: Option<ReversedSource>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub organization: Option<AssetOrganization>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub source_ranges: Vec<SourceSubclip>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_range: Option<ExportRange>,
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
    #[serde(rename = "audioRole", skip_serializing_if = "Option::is_none")]
    pub audio_role: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ripple: Option<bool>,
    #[serde(rename = "syncLock", skip_serializing_if = "Option::is_none")]
    pub sync_lock: Option<bool>,
    #[serde(rename = "audioStrip", skip_serializing_if = "Option::is_none")]
    pub audio_strip: Option<AudioStrip>,
}

#[derive(Deserialize, Serialize)]
pub struct Key {
    pub at: f64,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub scale: Option<f64>,
    pub rotation: Option<f64>,
    pub opacity: Option<f64>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub curves: HashMap<String, TransformCurve>,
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
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub whoosh: bool,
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
pub struct TemplateSlot { pub name: String }

#[derive(Deserialize, Serialize)]
pub struct Letterbox { aspect: String, fade: f64 }

#[derive(Deserialize, Serialize)]
pub struct LayoutCell {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[derive(Deserialize, Serialize)]
pub struct Anchor {
    x: f64,
    y: f64,
}

impl LayoutCell {
    fn dimensions(&self, w: u32, h: u32) -> Option<(u32, u32, f64, f64)> {
        if ![self.x, self.y, self.width, self.height].into_iter().all(f64::is_finite)
            || self.width < 1.0 || self.height < 1.0 || self.x < 0.0 || self.y < 0.0
            || self.x + self.width > 100.0001 || self.y + self.height > 100.0001 { return None; }
        let even = |span: f64, size: u32| ((span * size as f64 / 200.0).round() as u32 * 2).clamp(2, size);
        Some((even(self.width, w), even(self.height, h), self.x + self.width / 2.0 - 50.0,
            self.y + self.height / 2.0 - 50.0))
    }
}

#[derive(Deserialize, Serialize)]
pub struct FlatPlane {
    pitch: f64,
    yaw: f64,
    depth: f64,
    perspective: f64,
}

impl FlatPlane {
    fn append(&self, filters: &mut Vec<String>, width: u32, height: u32, frame_height: u32, anchor: Option<&Anchor>, fit: bool) {
        if self.pitch == 0.0 && self.yaw == 0.0 && self.depth == 0.0 { return; }
        let (w, h, frame) = (f64::from(width), f64::from(height), f64::from(frame_height));
        let (ox, oy) = anchor.map_or((w / 2.0, h / 2.0), |anchor|
            (w * (0.5 + anchor.x.clamp(-50.0, 50.0) / 100.0), h * (0.5 + anchor.y.clamp(-50.0, 50.0) / 100.0)));
        let depth = frame * self.depth.clamp(-60.0, 35.0) / 100.0;
        let lens = (frame * self.perspective.clamp(80.0, 400.0) / 100.0).max(0.95 * (w + h) + depth.max(0.0) + 4.0);
        let (sx, cx) = self.pitch.clamp(-60.0, 60.0).to_radians().sin_cos();
        let (sy, cy) = self.yaw.clamp(-60.0, 60.0).to_radians().sin_cos();
        let targets = [(0.0, 0.0), (w, 0.0), (0.0, h), (w, h)];
        let corners = std::array::from_fn(|i| {
            let (x, y) = targets[i / 2];
            let (x, y) = (x - ox, y - oy);
            let scale = lens / (lens - depth - y * sx * cy + x * sy);
            let target = if i % 2 == 0 {
                (ox + (x * cy + y * sx * sy) * scale) / w
            } else {
                (oy + y * cx * scale) / h
            };
            format!("{target:.8}")
        });
        filters.push("format=yuva444p".into());
        if !fit {
            filters.push(format!("pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black@0"));
        }
        filters.push(corner_pin::warp_filter(&corners));
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub link_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub motion_parent: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub motion_parent_at: Option<f64>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub transform_expressions: HashMap<String, transform_expression::TransformExpression>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expression_offset: Option<f64>,
    pub track_id: String,
    pub asset_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub template_slot: Option<TemplateSlot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub compound: Option<Compound>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub multicam: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sequence_id: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub grades: Vec<grading::Grade>,
    pub label: String,
    pub start: f64,
    pub source: f64,
    pub length: f64,
    pub rate: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    retime_curve: Option<EditableRetime>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub retime_interpolation: Option<FrameConversion>,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub rotation: f64,
    pub opacity: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blend_mode: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anchor: Option<Anchor>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub plane: Option<FlatPlane>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub corner_pin: Vec<corner_pin::CornerKey>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shutter_angle: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chroma_key: Option<ChromaKey>,
    pub volume: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_strip: Option<AudioStrip>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_automation: Option<AudioAutomation>,
    pub fit: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layout_cell: Option<LayoutCell>,
    pub look: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub basic_look: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub letterbox: Option<Letterbox>,
    pub effects: Vec<String>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub frame_inputs: HashMap<String, serde_json::Value>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub motions: Vec<serde_json::Value>,
    pub fade_in: f64,
    pub fade_out: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub audio_fade_curve: Option<String>,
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
    pub tint: Option<f64>,
    pub flip_x: Option<bool>,
    pub flip_y: Option<bool>,
    pub crop: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_crop: Option<SourceCrop>,
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub caption: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub caption_speaker: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub word_timing: Option<Vec<CaptionWord>>,
    pub text_box: Option<bool>,
    pub text_outline: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    text_visual: Option<library_text::Visual>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_style_id: Option<String>,
    pub color: String,
    pub font_size: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_role: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct EditableRetime {
    base: Box<Clip>,
    controls: [f64; 4],
    interpolation: FrameConversion,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub canvas: Option<CanvasSize>,
    pub tracks: Vec<Track>,
    pub clips: Vec<Clip>,
    #[serde(default)]
    pub markers: Vec<Marker>,
    pub range_in: Option<f64>,
    pub range_out: Option<f64>,
}

#[derive(Deserialize, Serialize)]
pub struct CanvasSize {
    pub width: u32,
    pub height: u32,
}

fn supported_canvas(width: u32, height: u32) -> bool {
    [width, height].into_iter().all(|size| (240..=3840).contains(&size) && size % 2 == 0)
}

#[derive(Clone, Copy)]
struct RenderGroup<'a> {
    clip: &'a Clip,
    from: f64,
    to: f64,
}

struct RenderLayer<'a> {
    track: &'a Track,
    stem_track: &'a Track,
    stem_role: &'a str,
    clip: &'a Clip,
    peers: &'a [Clip],
    start: f64,
    from: f64,
    to: f64,
    muted: bool,
    hidden: bool,
    transition: Option<CutTransition>,
    audio_tail: f64,
    adjacent_audio: Option<&'a Clip>,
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
    owner: Option<(&'a Track, Option<&'a str>)>,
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
        for (index, clip) in entries.iter().copied().enumerate() {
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
            let stem_track = owner.map_or(track, |(root, _)| root);
            let inherited = owner.and_then(|(_, role)| role);
            let role = clip.audio_role.as_deref().or(track.audio_role.as_deref()).or(inherited);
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
                    Some((stem_track, role)),
                );
                if isolate {
                    groups.pop();
                }
            } else {
                layers.push(RenderLayer {
                    track,
                    stem_track,
                    stem_role: role.unwrap_or("unassigned"),
                    clip,
                    peers: clips,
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
                    adjacent_audio: entries.get(index + 1).copied().filter(|next| (clip.start + clip.length - next.start).abs() < 0.001),
                    groups: groups.clone(),
                });
            }
        }
    }
}

fn validate_clips(clips: &[Clip], tracks: &[Track]) -> Result<()> {
    let audio = tracks.iter().filter(|track| track.kind == "audio").map(|track| track.id.as_str()).collect::<HashSet<_>>();
    for clip in clips {
        let minimum = if audio.contains(clip.track_id.as_str()) && clip.compound.is_none() { 1.0 / 48000.0 } else { 1.0 / 120.0 };
        if clip.start < 0.0
            || clip.source < 0.0
            || clip.length + 1e-9 < minimum
            || !(0.1..=10.0).contains(&clip.rate)
        {
            return Err(format!("Invalid time range or speed for {}.", clip.label));
        }
        if !corner_pin::valid(&clip.corner_pin, clip.length) {
            return Err(format!("Invalid corner pin points for {}.", clip.label));
        }
        if let Some(compound) = &clip.compound {
            if clip.source + clip.length > compound.duration + 0.0001 || clip.rate != 1.0 {
                return Err(format!("Invalid compound clip range for {}.", clip.label));
            }
            validate_clips(&compound.clips, &compound.tracks)?;
        }
    }
    Ok(())
}

#[derive(Deserialize, Serialize)]
pub struct Marker {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    pub id: String,
    pub at: f64,
    pub name: String,
    pub color: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resolved: Option<bool>,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
pub struct ExportRange {
    pub start: f64,
    pub end: f64,
}

#[derive(Deserialize, Serialize)]
pub struct AutomationEdit { pub id: String, pub action: String, pub clip: String }

#[derive(Deserialize, Serialize)]
pub struct ProjectActivity { pub id: String, pub at: String, pub actor: String, pub summary: String }

#[derive(Deserialize, Serialize)]
pub struct ProjectFont { pub id: String, pub name: String, pub data: String }

#[derive(Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ReviewStatus {
    Draft,
    InReview,
    Approved,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub version: u32,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub review_status: Option<ReviewStatus>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brand_kit: Option<serde_json::Value>,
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
    pub activity: Vec<ProjectActivity>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub fonts: Vec<ProjectFont>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub text_styles: Vec<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub bins: Vec<MediaBin>,
    pub assets: Vec<Asset>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub audio_mix: Option<AudioMix>,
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
            || !supported_canvas(self.width, self.height)
            || !(15..=60).contains(&self.fps)
        {
            return Err("Unsupported Cutlane project settings.".into());
        }
        validate_clips(&self.clips, &self.tracks)?;
        for sequence in &self.sequences {
            if sequence.canvas.as_ref().is_some_and(|size| !supported_canvas(size.width, size.height)) {
                return Err("Unsupported Cutlane timeline canvas.".into());
            }
            validate_clips(&sequence.clips, &sequence.tracks)?;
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
    pub fn export_needs_preview_proxy(&self, asset: &Asset) -> bool {
        match asset.kind.as_str() {
            "video" => !matches!(asset.video_codec.as_deref(), Some("h264" | "vp8" | "vp9")) ||
                !asset.path.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("mp4") || extension.eq_ignore_ascii_case("webm")),
            "audio" => !asset.path.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("wav") || extension.eq_ignore_ascii_case("mp3")),
            _ => false,
        }
    }

    pub fn review_copy(&self, asset: &Asset, destination: &Path) -> Result<()> {
        let conversion = asset.input_color.as_ref().and_then(input_color::InputColor::rec709);
        let resize = "scale=w='min(iw,854)':h='min(ih,480)':force_original_aspect_ratio=decrease:force_divisible_by=2";
        let filter = conversion.as_ref().map_or_else(|| resize.into(), |value| format!("{resize},{value}"));
        let encoders = self.encoders()?.into_iter().filter(|name| matches!(*name, "libx264" | "libopenh264" | "h264_mf"));
        self.transcode_preview(&asset.path, destination, encoders, &[], None, |command, codec| {
            command.args(["-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1", "-vf", &filter,
                "-pix_fmt", "yuv420p", "-r", "30", "-c:v", codec, "-b:v", "1250k", "-threads", "2",
                "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart"]);
            set_codec_options(command, codec, "fast");
            if codec == "h264_mf" { command.args(["-hw_encoding", "0"]); }
            if conversion.is_some() { input_color::tag_rec709(command, codec, true); }
        })?;
        Ok(())
    }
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
        let mut asset = Asset {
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
            input_color: video.filter(|_| !image).and_then(|stream| input_color::inspect(stream, &info["format"])),
            library_digest: None,
            audio_codec: audio_stream.and_then(|v| v["codec_name"].as_str()).map(str::to_owned),
            source_timecode: video.and_then(|stream| stream["tags"]["timecode"].as_str())
                .or_else(|| info["format"]["tags"]["timecode"].as_str())
                .or_else(|| streams.iter().find_map(|stream| stream["tags"]["timecode"].as_str()))
                .map(str::to_owned),
            channels: audio_stream.and_then(|v| v["channels"].as_u64()),
            bytes: fs::metadata(path).ok().map(|metadata| metadata.len()),
            poster,
            proxy: None,
            optimized: None,
            transcript: Vec::new(),
            transcript_words: Vec::new(),
            speech_indexed: false,
            recording_kind: None,
            stock_sound: None,
            peaks,
            beats,
            signal,
            alpha_video: kind == "video" && video.is_some_and(|stream| {
                stream["pix_fmt"].as_str().is_some_and(|format| {
                    ["yuva", "gbrap", "rgba", "bgra", "argb", "abgr", "ya8", "ya16"].iter().any(|prefix| format.starts_with(prefix))
                }) || ["alpha_mode", "ALPHA_MODE"].into_iter().any(|tag| {
                    stream["tags"][tag].as_str() == Some("1") || stream["tags"][tag].as_u64() == Some(1)
                })
            }),
            original_asset_id: None,
            reversed_from: None,
            organization: None,
            source_ranges: vec![],
            initial_range: None,
        };
        if asset.video_codec.as_deref() == Some("gif") {
            asset.proxy = Some(self.proxy(&asset, cache)?);
        }
        Ok(asset)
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

    pub fn remux_capture(&self, source: &Path, output: &Path, microphone: bool) -> Result<()> {
        let mut command = quiet_cmd(&self.ffmpeg);
        command.args(["-nostdin", "-v", "error", "-i"]).arg(source);
        if microphone {
            command.args(["-map", "0:a:0", "-vn", "-c:a", "libopus", "-ac", "1", "-b:a", "96k"]);
        } else {
            command.args(["-map", "0:v:0", "-map", "0:a:0?", "-c", "copy"]);
        }
        let saved = command.arg(output).output().map_err(str_error)?;
        if !saved.status.success() {
            return Err(error_tail(&saved.stderr));
        }
        Ok(())
    }

    fn transcode_preview(
        &self,
        source: &Path,
        destination: &Path,
        codecs: impl IntoIterator<Item = &'static str>,
        hardware: &[(&str, Option<&str>)],
        seek: Option<f64>,
        configure: impl Fn(&mut Command, &str),
    ) -> Result<bool> {
        let mut error = "No H.264 encoder is available for the preview copy.".to_owned();
        for codec in codecs {
            for decode in hardware.iter().copied().map(Some).chain(std::iter::once(None)) {
                let mut command = quiet_cmd(&self.ffmpeg);
                command.args(["-nostdin", "-y", "-v", "error", "-threads", "2", "-filter_threads", "1"]);
                if let Some((method, device)) = decode {
                    command.args(["-hwaccel", method]);
                    if let Some(device) = device {
                        command.args(["-hwaccel_device", device]);
                    }
                } else {
                    command.args(["-hwaccel", "none"]);
                }
                if let Some(seek) = seek { command.args(["-ss", &format!("{seek:.6}")]); }
                command.arg("-i").arg(source);
                configure(&mut command, codec);
                let output = command.arg(destination).output().map_err(missing_tool)?;
                if output.status.success() && fs::metadata(destination).is_ok_and(|item| item.len() > 0) {
                    return Ok(decode.is_some());
                }
                let _ = fs::remove_file(destination);
                let detail = error_tail(&output.stderr);
                if !detail.is_empty() { error = detail; }
            }
        }
        Err(error)
    }

    pub fn optimized_media(&self, asset: &Asset, cache: &Path) -> Result<PathBuf> {
        if asset.kind != "video" || asset.alpha_video {
            return Err("Choose a video without an alpha channel for an optimized copy.".into());
        }
        let output_path = cache.join(format!("{}-optimized.mp4", uuid::Uuid::new_v4()));
        let conversion = asset.input_color.as_ref().and_then(input_color::InputColor::rec709);
        let filter = conversion.as_ref().map_or_else(|| "pad=ceil(iw/2)*2:ceil(ih/2)*2".into(), |value|
            format!("pad=ceil(iw/2)*2:ceil(ih/2)*2,{value}"));
        let codecs = self.encoders()?.into_iter().filter(|name| matches!(*name, "libx264" | "libopenh264"));
        self.transcode_preview(&asset.path, &output_path, codecs, preferred_preview_decoders(), None, |command, codec| {
            command.args(["-map", "0:v:0", "-map", "0:a:0?", "-vf", &filter,
                "-pix_fmt", "yuv420p", "-fps_mode", "passthrough", "-c:v", codec, "-g", "1",
                "-threads", "2", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"]);
            if conversion.is_some() { input_color::tag_rec709(command, codec, true); }
            if codec == "libx264" {
                command.args(["-preset", "veryfast", "-crf", "17"]);
            } else {
                let bitrate = (asset.width as f64 * asset.height as f64 * asset.fps.unwrap_or(30.0) * 0.8)
                    .clamp(8_000_000.0, 160_000_000.0).round() as u64;
                command.args(["-b:v", &bitrate.to_string()]);
            }
        })?;
        Ok(output_path)
    }

    pub fn export_hdr_source(&self, asset: &Asset, start: f64, seconds: f64, destination: &Path) -> Result<()> {
        if asset.kind != "video" || asset.alpha_video || !asset.path.is_file() || !start.is_finite()
            || !seconds.is_finite() || start < 0.0 || seconds < 0.1 || start + seconds > asset.duration + 0.05 {
            return Err("Choose a valid HDR source range of at least 0.1 seconds.".into());
        }
        let output_dir = destination.parent().ok_or("Choose an output folder.")?;
        let input_color = asset.input_color.as_ref().ok_or("The source must have PQ or HLG color metadata.")?;
        if input_color.primaries.as_deref().is_some_and(|primaries| primaries != "bt2020") {
            return Err("HDR source export currently expects BT.2020 color primaries.".into());
        }
        let (transfer, transfer_code) = match input_color.signal {
            Some(input_color::ColorSignal::Pq) => ("smpte2084", 16),
            Some(input_color::ColorSignal::Hlg) => ("arib-std-b67", 18),
            _ => return Err("The source must have PQ or HLG color metadata.".into()),
        };
        let (matrix, matrix_code) = match input_color.matrix.as_deref() {
            Some("bt2020c") => ("bt2020c", 10),
            Some("bt2020nc") | None => ("bt2020nc", 9),
            _ => return Err("HDR source export currently expects a BT.2020 color matrix.".into()),
        };
        let range = if input_color.full_range { "pc" } else { "tv" };
        let color = format!("pad=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p10le,setparams=color_primaries=bt2020:color_trc={transfer}:colorspace={matrix}:range={range}");
        let headers = format!("av1_metadata=color_primaries=9:transfer_characteristics={transfer_code}:matrix_coefficients={matrix_code}:color_range={range}");
        let temp = tempfile::Builder::new().suffix(".mp4").tempfile_in(output_dir).map_err(str_error)?.into_temp_path();
        let output = quiet_cmd(&self.ffmpeg).args(["-nostdin", "-v", "error", "-y", "-threads", "2",
            "-ss", &format!("{start:.6}"), "-i"]).arg(&asset.path)
            .args(["-t", &format!("{seconds:.6}"), "-map", "0:V:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
                "-vf", &color, "-pix_fmt", "yuv420p10le", "-fps_mode", "passthrough",
                "-c:v", "libaom-av1", "-cpu-used", "6", "-row-mt", "1", "-crf", "25", "-b:v", "0", "-threads", "2",
                "-color_primaries", "bt2020", "-color_trc", transfer, "-colorspace", matrix, "-color_range", range,
                "-bsf:v", &headers, "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart+write_colr"])
            .arg(&*temp).output().map_err(missing_tool)?;
        if !output.status.success() { return Err(error_tail(&output.stderr)); }
        let encoded = fs::OpenOptions::new().write(true).open(&*temp).map_err(str_error)?;
        if encoded.metadata().map_err(str_error)?.len() == 0 { return Err("The HDR encoder returned an empty file.".into()); }
        encoded.sync_all().map_err(str_error)?;
        drop(encoded);
        temp.persist(destination).map_err(str_error)
    }

    pub fn warp_stabilize_range(
        &self, asset: &Asset, start: f64, seconds: f64, radius: u8, crop: u8,
        smoothing: f64, zoom: bool, skew: f64, auto_skew: bool, destination: &Path, cache: &Path,
    ) -> Result<Asset> {
        if asset.kind != "video" || asset.alpha_video || !asset.path.is_file() || !start.is_finite()
            || !seconds.is_finite() || start < 0.0 || seconds < 0.1 || start + seconds > asset.duration + 0.05
            || ![8, 16, 32].contains(&radius) || ![0, 4, 8, 12, 16].contains(&crop) || !skew.is_finite() {
            return Err("Choose an available video range of at least 0.1 seconds without an alpha channel.".into());
        }
        warp_stabilization::export(self, asset, start, seconds, warp_stabilization::Settings {
            search: radius, crop, smoothing, zoom, auto_skew, manual_skew: skew,
        }, destination, cache)?;
        match self.probe(destination, uuid::Uuid::new_v4().to_string(), cache) {
            Ok(mut result) => {
                result.name = format!("{} · Warp stabilized", asset.name);
                Ok(result)
            }
            Err(error) => { let _ = fs::remove_file(destination); Err(error) }
        }
    }

    pub fn stabilize_range(&self, asset: &Asset, start: f64, seconds: f64, radius: u8,
        crop_percent: u8, skew_degrees: f64, auto_skew: bool, destination: &Path, cache: &Path) -> Result<Asset> {
        if asset.kind != "video" || asset.alpha_video || !asset.path.is_file() || !start.is_finite()
            || !seconds.is_finite() || start < 0.0 || seconds < 0.1 || start + seconds > asset.duration + 0.05
            || ![8, 16, 32].contains(&radius) || ![0, 4, 8, 12, 16].contains(&crop_percent) || !skew_degrees.is_finite() {
            return Err("Choose an available video range of at least 0.1 seconds without an alpha channel.".into());
        }
        let keep = 1.0 - f64::from(crop_percent) / 100.0;
        let skew = skew_degrees.clamp(-15.0, 15.0).to_radians().tan();
        let mut work = None;
        let mut correction = if skew == 0.0 { String::new() } else { format!("shear=shx={skew:.8}:interp=bilinear,") };
        if auto_skew {
            if seconds > 120.0 { return Err("Split this shot into ranges of up to two minutes for automatic rolling-shutter analysis.".into()); }
            let folder = tempfile::tempdir_in(cache).map_err(str_error)?;
            let samples = rolling_shutter::estimate(self, asset, start, seconds, radius, folder.path())?;
            if !samples.is_empty() {
                rolling_shutter::write_commands(&samples, skew, folder.path())?;
                correction = "sendcmd=f=rolling-commands.txt,shear=interp=bilinear,".into();
                work = Some(folder);
            }
        }
        let filters = format!("pad=ceil(iw/2)*2:ceil(ih/2)*2,deshake=rx={radius}:ry={radius}:edge=mirror:search=less:contrast=60,{correction}crop=trunc(iw*{keep}/2)*2:trunc(ih*{keep}/2)*2");
        let codecs = self.encoders()?.into_iter().filter(|codec| matches!(*codec, "libx264" | "libopenh264"));
        let source = std::path::absolute(&asset.path).map_err(str_error)?;
        let absolute_destination = std::path::absolute(destination).map_err(str_error)?;
        self.transcode_preview(&source, &absolute_destination, codecs, &[], Some(start), |cmd, codec| {
            if let Some(folder) = &work { cmd.current_dir(folder.path()); }
            cmd.args(["-t", &format!("{seconds:.6}"), "-vf", &filters,
                "-map", "0:v:0", "-map", "0:a:0?", "-c:v", codec, "-pix_fmt", "yuv420p", "-fps_mode", "passthrough",
                "-c:a", "aac", "-b:a", "256k", "-threads", "2", "-movflags", "+faststart"]);
            if codec == "libx264" { cmd.args(["-preset", "veryfast", "-crf", "17"]); }
            else { cmd.args(["-b:v", "12000k"]); }
        })?;
        match self.probe(destination, uuid::Uuid::new_v4().to_string(), cache) {
            Ok(mut result) => {
                result.name = format!("{} · Stabilized", asset.name);
                Ok(result)
            }
            Err(error) => { let _ = fs::remove_file(destination); Err(error) }
        }
    }

    #[cfg(test)]
    pub fn preview_with_unusable_hardware(&self, source: &Path, output: &Path) -> Result<bool> {
        self.transcode_preview(source, output, ["mpeg4"], &[("cuda", Some("2147483647"))], None, |command, codec| {
            command.args(["-map", "0:v:0", "-an", "-c:v", codec, "-pix_fmt", "yuv420p"]);
        })
    }

    pub fn proxy(&self, asset: &Asset, cache: &Path) -> Result<PathBuf> {
        if asset.kind == "audio" {
            let proxy = cache.join(format!("{}-proxy.m4a", uuid::Uuid::new_v4()));
            let output = quiet_cmd(&self.ffmpeg)
                .args(["-nostdin", "-y", "-v", "error", "-threads", "2", "-i"])
                .arg(&asset.path)
                .args(["-map", "0:a:0", "-vn", "-ac", "2", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"])
                .arg(&proxy).output().map_err(missing_tool)?;
            if output.status.success() && fs::metadata(&proxy).is_ok_and(|item| item.len() > 0) { return Ok(proxy); }
            let _ = fs::remove_file(&proxy);
            return Err(error_tail(&output.stderr));
        }
        if asset.kind != "video" {
            return Err("Choose a video asset.".into());
        }
        if asset.alpha_video {
            let proxy = cache.join(format!("{}-proxy.webm", uuid::Uuid::new_v4()));
            let mut command = quiet_cmd(&self.ffmpeg);
            command.args(["-nostdin", "-y", "-v", "error", "-threads", "2", "-filter_threads", "2"]);
            match input_mode(asset) {
                InputMode::Vp8Alpha => { command.args(["-c:v", "libvpx"]); }
                InputMode::Vp9Alpha => { command.args(["-c:v", "libvpx-vp9"]); }
                _ => {}
            }
            let output = command.arg("-i").arg(&asset.path)
                .args(["-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale=-2:min(ih\\,540):force_divisible_by=2",
                    "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-crf", "28", "-b:v", "0", "-cpu-used", "5",
                    "-threads", "3", "-g", "15", "-c:a", "libopus"]).arg(&proxy).output().map_err(missing_tool)?;
            if output.status.success() { return Ok(proxy); }
            let _ = fs::remove_file(&proxy);
            return Err(error_tail(&output.stderr));
        }
        let proxy = cache.join(format!("{}-proxy.mp4", uuid::Uuid::new_v4()));
        let scale = "scale=-2:540:force_original_aspect_ratio=decrease:force_divisible_by=2";
        let conversion = asset.input_color.as_ref().and_then(input_color::InputColor::rec709);
        let filter = conversion.as_ref().map_or_else(|| scale.into(), |value| format!("{scale},{value}"));
        let codecs = self.encoders()?.into_iter().filter(|codec| *codec != "mpeg4");
        self.transcode_preview(&asset.path, &proxy, codecs, preferred_preview_decoders(), None, |command, codec| {
            command.args(["-map", "0:v:0", "-map", "0:a?", "-vf", &filter,
                "-pix_fmt", "yuv420p", "-g", "15", "-c:v", codec, "-b:v", "1600k"]);
            set_codec_options(command, codec, "fast");
            command.args(["-c:a", "aac", "-movflags", "+faststart"]);
            if conversion.is_some() { input_color::tag_rec709(command, codec, true); }
        })?;
        Ok(proxy)
    }
}

fn preferred_preview_decoders() -> &'static [(&'static str, Option<&'static str>)] {
    if cfg!(windows) { &[("d3d11va", None), ("cuda", None), ("qsv", None), ("dxva2", None)] } else { &[] }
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

#[cfg(windows)]
pub(crate) fn available_disk_bytes(folder: &Path) -> std::io::Result<Option<u64>> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetDiskFreeSpaceExW(folder: *const u16, caller: *mut u64, total: *mut u64, free: *mut u64) -> i32;
    }
    let mut path = folder.as_os_str().encode_wide().collect::<Vec<_>>();
    if path.last().is_some_and(|value| *value != b'\\' as u16 && *value != b'/' as u16) {
        path.push(b'\\' as u16);
    }
    path.push(0);
    let mut available = 0;
    let success = unsafe { GetDiskFreeSpaceExW(path.as_ptr(), &mut available, std::ptr::null_mut(), std::ptr::null_mut()) };
    if success == 0 { return Err(std::io::Error::last_os_error()); }
    Ok(Some(available))
}

#[cfg(not(windows))]
pub(crate) fn available_disk_bytes(_folder: &Path) -> std::io::Result<Option<u64>> {
    Ok(None)
}

pub fn check_disk_space(folder: &Path, needed: u64) -> Result<()> {
    if let Some(available) = available_disk_bytes(folder).map_err(str_error)? {
        if available < needed {
            return Err(format!("Drive for {} has {:.1} MB free. This operation needs about {:.1} MB.",
                folder.display(), available as f64 / 1_000_000.0, needed as f64 / 1_000_000.0));
        }
    }
    Ok(())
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

fn basic_adjustment_filters(clip: &Clip) -> Vec<String> {
    let exposure = clip.exposure.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.0025;
    let contrast = 1.0 + clip.contrast.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.008;
    let saturation = 1.0 + clip.saturation.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.01;
    let temperature = clip.temperature.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.0015;
    let tint = clip.tint.unwrap_or(0.0).clamp(-100.0, 100.0) * 0.002;
    let mut filters = Vec::new();
    if exposure != 0.0 || contrast != 1.0 || saturation != 1.0 {
        filters.push(grade(exposure, contrast, saturation));
    }
    if temperature != 0.0 {
        filters.push(format!("colorbalance=rs={temperature}:bs={}", -temperature));
    }
    if tint != 0.0 {
        filters.push(format!("lutrgb=g='val*{:.6}'", 1.0 - tint));
    }
    filters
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

// Older projects store two vertical controls with fixed horizontal coordinates.
#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(untagged)]
pub enum TransformCurve {
    Legacy([f64; 2]),
    Bezier([f64; 4]),
}

fn transform_curve_segment(clock: &str, from: f64, to: f64, a: f64, b: f64, handles: TransformCurve) -> String {
    let TransformCurve::Bezier([x1, y1, x2, y2]) = handles else {
        let TransformCurve::Legacy(pair) = handles else { unreachable!() };
        return masks::bezier_segment(clock, from, to, a, b, pair);
    };
    if a == b { return format!("{a:.8}"); }
    let (x1, x2) = (x1.clamp(0.0, 1.0), x2.clamp(0.0, 1.0));
    // A mathematically exact trim of a crossed-Y curve may put handles beyond the
    // normalized endpoints even though the curve itself stays within the interval.
    let (y1, y2) = (y1.clamp(-2.0, 3.0), y2.clamp(-2.0, 3.0));
    if (x1 - 1.0 / 3.0).abs() < 1e-10 && (x2 - 2.0 / 3.0).abs() < 1e-10
        && (0.0..=1.0).contains(&y1) && (0.0..=1.0).contains(&y2) {
        return masks::bezier_segment(clock, from, to, a, b, [y1, y2]);
    }
    let time = format!("clip(({clock}-({from:.9}))/{:.9},0,1)", to - from);
    let cubic = |v: &str, p: f64, q: f64| format!("((({:.12}*{v}+{:.12})*{v}+{:.12})*{v})",
        1.0 + 3.0 * (p - q), 3.0 * (q - 2.0 * p), 3.0 * p);
    let x = cubic("ld(0)", x1, x2);
    let y = cubic("ld(9)", y1, y2);
    // FFmpeg root() searches with ld(0) and restores it before returning.
    format!("(st(9,root({x}-{time},1));{a:.8}+({:.8})*{y})", b - a)
}

fn raw_motion(clip: &Clip, at: &str, channel: &str, base: f64, value: fn(&Key) -> Option<f64>) -> String {
    let mut points = vec![(0.0, base, None)];
    for key in &clip.keys {
        if key.at >= 0.0 && key.at <= clip.length {
            if let Some(next) = value(key) {
                points.push((key.at, next, key.curves.get(channel)));
            }
        }
    }
    points.sort_by(|a, b| a.0.total_cmp(&b.0));
    let (mut time, mut pos, _) = points[0];
    let mut segments = vec![];
    for (next, to, handles) in points.into_iter().skip(1) {
        if next > time {
            let expression = handles.map_or_else(
                || masks::segment(clip.interpolation.as_deref(), at, time, next, pos, to),
                |handles| transform_curve_segment(at, time, next, pos, to, *handles),
            );
            segments.push((next, expression));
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
    hdr: bool,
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
        let format = if hdr { ":format=yuv444p10" } else if groups.is_empty() {
            ""
        } else {
            ":format=auto"
        };
        graph.push(format!("[{parent}][{source}]overlay=eof_action=pass:repeatlast=0{format}:enable='gte(t,{from:.6})*lt(t,{to:.6})'[{tag}]"));
        *previous = tag;
    }
}

enum InputMode { Media, Still, Vp8Alpha, Vp9Alpha, FrameSequence }

fn input_mode(asset: &Asset) -> InputMode {
    if asset.kind == "image" { return InputMode::Still; }
    // The native VPx decoders omit the WebM auxiliary alpha plane.
    match (asset.alpha_video, asset.video_codec.as_deref()) {
        (true, Some("vp8")) => InputMode::Vp8Alpha,
        (true, Some("vp9") | None) => InputMode::Vp9Alpha,
        _ => InputMode::Media,
    }
}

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
        false, false, &mut layers, &mut Vec::new(), None);
    layers
}

fn needs_title_frames(project: &Project, clip: &Clip, shape_plain_text: bool) -> bool {
    let style = clip.text_visual.as_ref();
    if style.is_some_and(|style| style.svg.is_some() || style.rich.is_some() || style.lottie.is_some()
        || style.font.as_deref().is_some_and(|font| font.starts_with("system:"))) { return true; }
    match style.and_then(|style| style.animation.as_ref()) {
        None => style.is_some_and(|style| style.auto_fit.is_some()) || shape_plain_text && clip.text.as_deref().unwrap_or(&clip.label).chars().any(|ch|
            matches!(ch as u32, 0x0300..=0x036f | 0x0590..=0x1fff | 0x2c00..=0xd7ff | 0xf900..=0xfdff | 0xfe70..=0xfeff | 0x10000..=0x10ffff)),
        Some(animation) => (!project.reduce_text_motion || animation.id == "vector-shape") && library_text::title_motion::canvas_title(animation),
    }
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
    !clip.motions.is_empty() || clip.shutter_angle.is_some_and(|angle| angle > 0.0 && !clip.keys.is_empty())
        || clip.effects.iter().any(|id| library_effects().get(id).is_some_and(|effect| effect.frame.is_some()))
}

fn layer_blend(value: Option<&str>) -> Option<&'static str> {
    Some(match value? {
        "multiply" => "multiply", "screen" => "screen", "overlay" => "overlay",
        "soft-light" => "softlight", "hard-light" => "hardlight", "plus-lighter" => "addition",
        "darken" => "darken", "lighten" => "lighten", "color-dodge" => "dodge", "color-burn" => "burn",
        "difference" => "difference", "exclusion" => "exclusion",
        "hue" => "hue", "saturation" => "saturation", "color" => "color", "luminosity" => "luminosity",
        _ => return None,
    })
}

fn blend_pixels(graph: &mut Vec<String>, i: usize, mode: &str) {
    if !matches!(mode, "hue" | "saturation" | "color" | "luminosity") {
        graph.push(format!("[blendBackground{i}][blendForeground{i}]blend=all_mode={mode}:c3_expr='B'[blendResult{i}]"));
        return;
    }
    let back = ["r(X,Y)", "g(X,Y)", "b(X,Y)"];
    let front = ["r(X+W/2,Y)", "g(X+W/2,Y)", "b(X+W/2,Y)"];
    let lum = |[r, g, b]: [&str; 3]| format!("(0.3*{r}+0.59*{g}+0.11*{b})");
    let sat = |[r, g, b]: [&str; 3]| format!("(max({r},max({g},{b}))-min({r},min({g},{b})))");
    let basis = if matches!(mode, "hue" | "color") { front } else { back };
    let target_luma = lum(if mode == "luminosity" { front } else { back });
    let scale = match mode {
        "hue" => format!("{}/max(1e-7,{})", sat(back), sat(front)),
        "saturation" => format!("{}/max(1e-7,{})", sat(front), sat(back)),
        _ => "1".into(),
    };
    // Set the selected luma and saturation, then bring out-of-range channels back into gamut.
    let expr = ["r", "g", "b"].iter().enumerate().map(|(index, channel)| {
        let value = |k| format!("(({}-ld(0))*ld(1)+ld(2))", basis[k]);
        let [r, g, b] = [value(0), value(1), value(2)];
        let samples = [&r, &g, &b];
        format!("{channel}='st(0,{});st(1,{scale});st(2,{target_luma});st(3,min({r},min({g},{b})));st(4,max({r},max({g},{b})));\
            st(5,{});if(lt(ld(3),0),st(5,ld(2)+(ld(5)-ld(2))*ld(2)/max(1e-7,ld(2)-ld(3))));\
            if(gt(ld(4),255),ld(2)+(ld(5)-ld(2))*(255-ld(2))/max(1e-7,ld(4)-ld(2)),ld(5))'", lum(basis), samples[index])
    }).collect::<Vec<_>>().join(":");
    graph.push(format!("[blendBackground{i}][blendForeground{i}]hstack=inputs=2,geq={expr},crop=iw/2:ih:0:0[blendResult{i}]"));
}

fn composite_blend(
    graph: &mut Vec<String>, i: usize, mode: &str, previous: &str, video: &str,
    frame: (u32, u32, u32, f64), placement: &str, enable: &str, transparent_backdrop: bool,
) {
    let (w, h, fps, duration) = frame;
    let branches = if transparent_backdrop { 3 } else { 2 };
    let backdrop_alpha = if transparent_backdrop { format!("[blendBackdropInput{i}]") } else { String::new() };
    let foreground_original = if transparent_backdrop { format!("[blendForegroundColor{i}]") } else { String::new() };
    graph.push(format!("[{previous}]format=gbrap,split={branches}[blendBack{i}][blendBackground{i}]{backdrop_alpha}"));
    graph.push(format!("color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format=rgba[blendCanvas{i}]"));
    graph.push(format!("[blendCanvas{i}][{video}]overlay={placement}:eof_action=pass:repeatlast=0:format=auto,format=gbrap,split={branches}[blendForeground{i}][blendAlphaInput{i}]{foreground_original}"));
    graph.push(format!("[blendAlphaInput{i}]alphaextract[blendAlpha{i}]"));
    blend_pixels(graph, i, mode);
    let result = if transparent_backdrop {
        graph.push(format!("[blendBackdropInput{i}]alphaextract,format=gbrap[blendBackdropAlpha{i}]"));
        graph.push(format!("[blendForegroundColor{i}][blendResult{i}][blendBackdropAlpha{i}]maskedmerge[blendVisible{i}]"));
        format!("blendVisible{i}")
    } else { format!("blendResult{i}") };
    graph.push(format!("[{result}][blendAlpha{i}]alphamerge[blendLayer{i}]"));
    graph.push(format!("[blendBack{i}][blendLayer{i}]overlay=eof_action=pass:repeatlast=0:format=auto:enable='{enable}'[stage{i}]"));
}

pub fn title_frame_plan(project: &Project, range: Option<ExportRange>) -> Vec<TitleFramePlan> {
    title_frame_plan_for_export(project, range, false)
}

pub fn title_frame_plan_for_export(project: &Project, range: Option<ExportRange>, embed_subtitles: bool) -> Vec<TitleFramePlan> {
    build_title_frame_plan(project, range, embed_subtitles, true)
}

pub fn title_frame_plan_for_native_export(project: &Project, range: Option<ExportRange>, embed_subtitles: bool) -> Vec<TitleFramePlan> {
    build_title_frame_plan(project, range, embed_subtitles, false)
}

fn build_title_frame_plan(project: &Project, range: Option<ExportRange>, embed_subtitles: bool, shape_plain_text: bool) -> Vec<TitleFramePlan> {
    let mut plans = Vec::new();
    for (i, layer) in project_layers(project).into_iter().enumerate() {
        let span = if layer.track.kind == "text" && !layer.hidden && needs_title_frames(project, layer.clip, shape_plain_text)
            && !(embed_subtitles && layer.clip.caption)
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
    frames: &HashMap<usize, PreparedTitle>, hdr: bool,
) -> Result<()> {
    let Some((from, to)) = span else { return Ok(()); };
    let (first, end) = frame_window(from, to, fps, range);
    if end <= first { return Ok(()); }
    let entry = frames.get(&index).ok_or("Preset overlay frames are missing from this export.")?;
    if entry.first != first { return Err("Preset overlay timing changed during export.".into()); }
    let input = inputs.len();
    inputs.push((entry.path.clone(), InputMode::FrameSequence));
    let preparation = if hdr { hdr_timeline::GRAPHIC } else { "format=rgba" };
    graph.push(format!("[{input}:v:0]{preparation},settb=1/{fps},setpts=PTS+{first}[program{index}]"));
    let out = format!("programstage{index}");
    let overlay = if hdr { hdr_timeline::OVERLAY } else { "auto" };
    graph.push(format!("[{source}][program{index}]overlay=format={overlay}:eof_action=pass:repeatlast=0[{out}]"));
    *source = out;
    Ok(())
}

#[derive(Clone, Copy, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    #[default]
    H264,
    Hevc,
    Hevc10,
    Webm,
    Webmalpha,
    Av1,
    Prores,
    Prores4444,
    Dnxhr,
    Frames,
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
            Self::H264 | Self::Hevc | Self::Hevc10 | Self::Av1 => "mp4",
            Self::Prores | Self::Prores4444 | Self::Dnxhr => "mov",
            Self::Frames => "png",
            Self::Webm | Self::Webmalpha => "webm",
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
            Self::Hevc10 => "MP4 (H.265 10-bit)",
            Self::Av1 => "MP4 (AV1 10-bit)",
            Self::Prores => "MOV (ProRes 422 HQ)",
            Self::Prores4444 => "MOV (ProRes 4444 + alpha)",
            Self::Dnxhr => "MOV (DNxHR HQX)",
            Self::Frames => "PNG image sequence",
            Self::Webm => "WebM (VP9)",
            Self::Webmalpha => "WebM (VP9 + alpha)",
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
        matches!(self, Self::H264 | Self::Hevc | Self::Hevc10 | Self::Webm | Self::Webmalpha | Self::Av1 | Self::Prores | Self::Prores4444 | Self::Dnxhr)
    }

    fn alpha(self) -> bool {
        matches!(self, Self::Prores4444 | Self::Webmalpha | Self::Png | Self::Frames | Self::Apng)
    }

    pub fn sequence(self) -> bool {
        matches!(self, Self::Frames)
    }

    fn tags_rec709(self, project: &Project) -> bool {
        self.video() && !self.alpha() && project.assets.iter().any(|asset|
            asset.input_color.as_ref().and_then(input_color::InputColor::rec709).is_some())
    }

    pub fn accepts_bitrate(self) -> bool {
        self.video() && !matches!(self, Self::Prores | Self::Prores4444 | Self::Dnxhr)
    }

    fn pixel_format(self) -> &'static str {
        match self {
            Self::Prores | Self::Dnxhr => "yuv422p10le",
            Self::Prores4444 => "yuva444p10le",
            Self::Webmalpha => "yuva420p",
            Self::Av1 | Self::Hevc10 => "yuv420p10le",
            _ => "yuv420p",
        }
    }

    fn sound(self) -> bool {
        self.video() || !self.picture()
    }

    fn supports_surround(self) -> bool {
        self.video() || self == Self::Wav
    }

    fn audio_kbps(self, surround: bool) -> f64 {
        let stereo = if matches!(self, Self::Webm | Self::Webmalpha) { 128.0 } else { 192.0 };
        stereo * if surround && self.supports_surround() { 2.0 } else { 1.0 }
    }

    pub fn validate_bitrate(self, bitrate: Option<u32>) -> Result<()> {
        if bitrate.is_some_and(|rate| !self.accepts_bitrate() || !(100..=100_000).contains(&rate)) {
            return Err("Choose a video bitrate between 100 and 100,000 kb/s.".into());
        }
        Ok(())
    }

    fn encoders(self, legacy_fallback: bool) -> &'static [&'static str] {
        match self {
            Self::H264 if legacy_fallback => &["h264_nvenc", "h264_qsv", "h264_amf", "libx264", "libopenh264", "h264_mf", "mpeg4"],
            Self::H264 => &["h264_nvenc", "h264_qsv", "h264_amf", "libx264", "libopenh264", "h264_mf"],
            Self::Hevc => &["hevc_nvenc", "hevc_qsv", "hevc_amf", "libx265", "libkvazaar", "hevc_mf"],
            Self::Hevc10 => &["hevc_nvenc", "hevc_qsv", "hevc_amf", "libx265"],
            Self::Webm => &["vp9_qsv", "libvpx-vp9"],
            Self::Webmalpha => &["libvpx-vp9"],
            Self::Av1 => &["av1_nvenc", "av1_qsv", "av1_amf", "libsvtav1", "libaom-av1"],
            Self::Prores | Self::Prores4444 => &["prores_ks"],
            Self::Dnxhr => &["dnxhd"],
            Self::Gif => &["gif"],
            Self::Webp => &["libwebp_anim"],
            Self::Apng => &["apng"],
            Self::Png | Self::Frames => &["png"],
            Self::Jpg => &["mjpeg"],
            Self::Mp3 => &["libmp3lame"],
            Self::Wav => &["pcm_s16le"],
        }
    }

    fn configure(self, command: &mut Command, codec: &str, quality: &str, bitrate: Option<u32>, surround: bool) {
        if self.picture() {
            command.args(["-map", "[vout]", "-c:v", codec]);
        }
        if self.sound() {
            command.args(["-map", "[aout]"]);
        }
        if self.video() {
            command.args(["-pix_fmt", self.pixel_format()]);
            if matches!(self, Self::Prores) {
                command.args(["-profile:v", "3", "-vendor", "apl0"]);
            } else if matches!(self, Self::Prores4444) {
                command.args(["-profile:v", "4", "-alpha_bits", "16", "-vendor", "apl0"]);
            } else if matches!(self, Self::Dnxhr) {
                command.args(["-profile:v", "dnxhr_hqx"]);
            } else if codec == "libsvtav1" || codec == "libaom-av1" {
                let (speed, quality) = match quality { "fast" => ("8", "39"), "high" => ("5", "25"), _ => ("7", "33") };
                if codec == "libsvtav1" {
                    command.args(["-preset", speed, "-svtav1-params", "lp=4"]);
                } else {
                    command.args(["-cpu-used", speed, "-row-mt", "1"]);
                }
                if let Some(bitrate) = bitrate { command.args(["-b:v", &format!("{bitrate}k")]); }
                else { command.args(["-crf", quality, "-b:v", "0"]); }
            } else if codec == "libkvazaar" {
                let (preset, qp) = match quality { "fast" => ("ultrafast", 32), "high" => ("fast", 20), _ => ("superfast", 26) };
                // The bundled Windows build's optimized Kvazaar routines can
                // access invalid memory on hosted and older Windows CPUs.
                let cpu = if cfg!(windows) { ",cpuid=0" } else { "" };
                let parameters = format!("preset={preset},threads=2,qp={qp}{cpu}");
                command.args(["-kvazaar-params", &parameters]);
                if let Some(bitrate) = bitrate { command.args(["-b:v", &format!("{bitrate}k")]); }
            } else if let Some(bitrate) = bitrate {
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
            Self::H264 | Self::Hevc | Self::Hevc10 | Self::Av1 => {
                command.args(["-c:a", "aac", "-b:a", if surround { "384k" } else { "192k" }, "-movflags", "+faststart"]);
                if matches!(self, Self::Hevc | Self::Hevc10) { command.args(["-tag:v", "hvc1"]); }
            }
            Self::Prores | Self::Prores4444 | Self::Dnxhr => { command.args(["-c:a", "pcm_s24le", "-ar", "48000"]); }
            Self::Frames => { command.args(["-start_number", "1"]); }
            Self::Webm | Self::Webmalpha => { command.args(["-c:a", "libopus", "-b:a", if surround { "256k" } else { "128k" }]); }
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
            Self::Wav => { command.args(["-c:a", codec, "-ar", "48000", "-ac", if surround { "6" } else { "2" }]); }
        }
    }
}

#[derive(Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ReviewOptions {
    pub timecode: bool,
    pub safe_areas: bool,
    pub watermark: String,
}

#[derive(Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DeliveryExtras {
    pub review: ReviewOptions,
    pub chapters: bool,
    pub author: String,
    pub description: String,
    pub max_size_bytes: Option<u64>,
    pub loudness_lufs: Option<f64>,
    pub frame_conversion: FrameConversion,
    pub surround: bool,
    pub keywords: String,
    pub embedded_subtitles: bool,
    pub broadcast_captions: bool,
    pub broadcast708: bool,
    pub hdr_pq: bool,
}

#[derive(Clone, Copy, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum FrameConversion {
    #[default]
    Standard,
    OpticalFlow,
    FrameBlend,
    InverseTelecine,
}

fn size_budget_bitrate(format: ExportFormat, bytes: u64, duration: f64, surround: bool) -> Result<u32> {
    if !format.accepts_bitrate() || !(100_000..=100_000_000_000).contains(&bytes) {
        return Err("Choose a target size from 0.1 to 100,000 MB for a bitrate-based video format.".into());
    }
    let audio_rate = format.audio_kbps(surround);
    let video_rate = (bytes as f64 * 0.95 / (duration * 125.0) - audio_rate).floor();
    if video_rate < 100.0 {
        return Err("The target is too small for this duration. Increase the size limit or shorten the export range.".into());
    }
    Ok(video_rate.min(100_000.0) as u32)
}

fn metadata_file(project: &Project, range: Option<ExportRange>, extras: &DeliveryExtras, file: &Path) -> Result<bool> {
    if !extras.chapters && extras.author.trim().is_empty() && extras.description.trim().is_empty() && extras.keywords.trim().is_empty() {
        return Ok(false);
    }
    fn escape(text: &str) -> String {
        let mut out = String::new();
        for ch in text.chars() {
            if matches!(ch, '\\' | '=' | ';' | '#') { out.push('\\'); }
            out.push(if ch == '\r' || ch == '\n' { ' ' } else { ch });
        }
        out
    }
    let mut contents = format!(";FFMETADATA1
title={}
", escape(&project.name));
    if !extras.author.trim().is_empty() {
        contents.push_str(&format!("artist={}
", escape(extras.author.trim())));
    }
    if !extras.description.trim().is_empty() {
        contents.push_str(&format!("comment={}
", escape(extras.description.trim())));
    }
    if !extras.keywords.trim().is_empty() {
        let tags = extras.keywords.chars().take(500).collect::<String>();
        contents.push_str(&format!("keywords={}\n", escape(tags.trim())));
    }
    if extras.chapters {
        let origin = range.map_or(0.0, |r| r.start);
        let end = range.map_or_else(|| project.duration(), |r| r.end);
        let span = ((end - origin) * 1000.0).round() as u64;
        let mut marks = project.markers.iter().filter(|marker| marker.at >= origin && marker.at < end)
            .map(|marker| (((marker.at - origin) * 1000.0).round() as u64, &marker.name))
            .filter(|(at, _)| *at < span).collect::<Vec<_>>();
        marks.sort_by_key(|(at, _)| *at);
        marks.dedup_by_key(|(at, _)| *at);
        let start_title = "Start".to_owned();
        if marks.first().is_some_and(|(at, _)| *at > 0) {
            marks.insert(0, (0, &start_title));
        }
        for (i, (start, name)) in marks.iter().enumerate() {
            let finish = marks.get(i + 1).map_or(span, |(at, _)| *at);
            contents.push_str(&format!("[CHAPTER]
TIMEBASE=1/1000
START={start}
END={finish}
title={}
", escape(name)));
        }
    }
    fs::write(file, contents).map_err(str_error)?;
    Ok(true)
}

fn caption_render_intervals(project: &Project, range: Option<ExportRange>) -> Vec<(u64, u64, String)> {
    use std::collections::{BTreeMap, BTreeSet};
    let origin = range.map_or(0.0, |range| range.start);
    let end = range.map_or_else(|| project.duration(), |range| range.end);
    let ms = |time: f64| ((time - origin).max(0.0) * 1000.0).round() as u64;
    let mut events = BTreeMap::<u64, Vec<(usize, bool)>>::new();
    let mut captions = Vec::new();
    for layer in project_layers(project) {
        if layer.hidden || !layer.clip.caption || layer.track.kind != "text" { continue; }
        let Some(text) = layer.clip.text.as_deref() else { continue; };
        let text = text.lines().map(str::trim).filter(|line| !line.is_empty()).collect::<Vec<_>>().join("\n");
        let from = ms(layer.from.max(origin));
        let to = ms(layer.to.min(end));
        if text.is_empty() || from >= to { continue; }
        let index = captions.len();
        captions.push(text);
        events.entry(from).or_default().push((index, true));
        events.entry(to).or_default().push((index, false));
    }
    let mut active = BTreeSet::<usize>::new();
    let mut last = 0;
    let mut output = Vec::new();
    for (time, changes) in events {
        if time > last && !active.is_empty() {
            let lines = active.iter().map(|id| captions[*id].as_str()).collect::<Vec<_>>().join("\n");
            output.push((last, time, lines));
        }
        for (id, opening) in changes {
            if opening { active.insert(id); } else { active.remove(&id); }
        }
        last = time;
    }
    output
}

fn write_subtitle_track(project: &Project, range: Option<ExportRange>, file: &Path, broadcast: bool) -> Result<bool> {
    use std::collections::BTreeMap;
    let captions = caption_render_intervals(project, range);
    if captions.is_empty() { return Ok(false); }
    let output = if !broadcast {
        let stamp = |time: u64| format!("{:02}:{:02}:{:02},{:03}", time / 3_600_000, time / 60_000 % 60, time / 1000 % 60, time % 1000);
        captions.iter().enumerate().map(|(index, (start, end, text))| format!("{}\n{} --> {}\n{text}\n\n", index + 1,
            stamp(*start), stamp(*end))).collect::<String>()
    } else {
        let frame = |ms: u64| ms / 1000 * 30 + ((ms % 1000) * 30 + 500) / 1000;
        let parity = |byte: u8| byte | if byte.count_ones() % 2 == 0 { 0x80 } else { 0 };
        let mut rows = BTreeMap::new();
        for (start, end, text) in captions {
            let lines: Vec<_> = text.lines().collect();
            if lines.len() > 2 || lines.iter().any(|line| line.len() > 32 || !line.bytes().all(|byte|
                (0x20..=0x7a).contains(&byte) && !matches!(byte, b'*' | b'\\' | b'^' | b'_' | b'`'))) {
                return Err("CEA-608 captions accept two rows of 32 basic Latin characters each. Use selectable subtitles for longer or multilingual captions.".into());
            }
            if frame(end) <= frame(start) { continue; }
            let mut codes = String::from("9420 9420 94ae 94ae ");
            for (index, line) in lines.iter().enumerate() {
                codes.push_str(if index == 0 && lines.len() == 2 { "9440 9440 " } else { "94e0 94e0 " });
                for pair in line.as_bytes().chunks(2) {
                    codes.push_str(&format!("{:02x}{:02x} ", parity(pair[0]), parity(*pair.get(1).unwrap_or(&0))));
                }
            }
            codes.push_str("942f 942f");
            rows.insert(frame(start), codes);
            rows.insert(frame(end), "942c 942c 8080".into());
        }
        let Some((&last, _)) = rows.last_key_value() else { return Ok(false); };
        rows.insert(last + 1, "8080 8080 8080".into());
        let mut contents = String::from("Scenarist_SCC V1.0\n\n");
        for (at, data) in rows {
            contents.push_str(&format!("{:02}:{:02}:{:02}:{:02}\t{data}\n", at / 108_000, (at / 1800) % 60, (at / 30) % 60, at % 30));
        }
        contents
    };
    fs::write(file, output).map_err(str_error)?;
    Ok(true)
}

fn review_filters(review: &ReviewOptions, work: &Path, fps: u32, height: u32, range: Option<ExportRange>) -> Result<String> {
    let mut filters = Vec::new();
    if review.safe_areas {
        for (inset, span) in [("0.05", "0.90"), ("0.10", "0.80")] {
            filters.push(format!("drawbox=x=iw*{inset}:y=ih*{inset}:w=iw*{span}:h=ih*{span}:color=white@0.55:t=2"));
        }
    }
    let watermark = review.watermark.trim();
    let size = (height / 28).max(12);
    if !watermark.is_empty() {
        let text: String = watermark.chars().take(160).collect();
        fs::write(work.join("review-watermark.txt"), &text).map_err(str_error)?;
        let font = provide_font(work, None, &text, &[])?;
        filters.push(format!("drawtext=fontfile={font}:textfile=review-watermark.txt:expansion=none:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.5:boxborderw=6:x=(w-tw)/2:y=h*0.82"));
    }
    if review.timecode {
        let start = (range.map_or(0.0, |r| r.start) * fps as f64).round() as u64;
        let t = start / fps as u64;
        let font = provide_font(work, Some("mono"), "", &[])?;
        let counter = format!("{:02}\\:{:02}\\:{:02}\\:{:02}", (t / 3600) % 24, t / 60 % 60, t % 60, start % fps as u64);
        filters.push(format!("drawtext=fontfile={font}:timecode='{counter}':r={fps}:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.5:boxborderw=6:x=w*0.055:y=h*0.055"));
    }
    if filters.is_empty() { Ok(String::new()) }
    else { Ok(format!("{},", filters.join(","))) }
}

#[derive(Clone)]
pub enum StemTarget {
    Track(String),
    Role(String),
}

impl StemTarget {
    fn matches(&self, track: &Track, role: &str) -> bool {
        match self {
            Self::Track(id) => track.id == *id,
            Self::Role(name) => role == name,
        }
    }
}

fn whoosh_window(cut: Option<&CutTransition>, start: f64, from: f64, to: f64) -> Option<(f64, f64, f64)> {
    let cut = cut.filter(|cut| cut.whoosh)?;
    let cut_start = start - if cut.centered() { cut.duration / 2.0 } else { 0.0 };
    let origin = cut_start + (cut.duration - 0.56) / 2.0;
    let begin = cut_start.max(origin).max(from);
    let end = (cut_start + cut.duration).min(origin + 0.56).min(to);
    (end - begin > 0.001).then_some((origin, begin, end))
}

pub fn audio_stem_targets(project: &Project, by_role: bool) -> Vec<(String, StemTarget)> {
    let assets: HashSet<_> = project.assets.iter().filter(|asset| asset.audio).map(|asset| asset.id.as_str()).collect();
    let mut used = HashSet::new();
    let mut targets = Vec::new();
    for layer in project_layers(project) {
        if layer.muted { continue; }
        let media_audio = layer.clip.volume > 0.0 && layer.clip.asset_id.as_deref().is_some_and(|id| assets.contains(id));
        let whoosh = !layer.hidden && whoosh_window(layer.transition.as_ref(), layer.start, layer.from, layer.to).is_some();
        if by_role {
            for (needed, role) in [(media_audio, layer.stem_role), (whoosh, "effects")] {
                if needed && used.insert(role.to_owned()) {
                    targets.push((role.to_owned(), StemTarget::Role(role.to_owned())));
                }
            }
        } else if (media_audio || whoosh) && used.insert(layer.stem_track.id.clone()) {
            targets.push((layer.stem_track.name.clone(), StemTarget::Track(layer.stem_track.id.clone())));
        }
    }
    targets
}

#[derive(Clone, Default)]
pub struct ExportOptions {
    pub format: ExportFormat,
    pub bitrate: Option<u32>,
    pub legacy_fallback: bool,
    pub extras: DeliveryExtras,
    pub stem: Option<StemTarget>,
}

pub fn check_export_destination(tools: &Ffmpeg, output: &Path, seconds: f64,
    quality: &str, options: &ExportOptions) -> Result<()> {
    let format = options.format;
    if options.extras.hdr_pq && !matches!(format, ExportFormat::Av1 | ExportFormat::Hevc10) {
        return Err("Choose AV1 or 10-bit HEVC to export HDR PQ.".into());
    }
    if options.extras.embedded_subtitles && options.extras.broadcast_captions && format.extension() != "mov" {
        return Err("Choose a MOV format for CEA-608 closed captions.".into());
    }
    if options.extras.embedded_subtitles && options.extras.broadcast708 && format != ExportFormat::H264 {
        return Err("Choose MP4 (H.264) for CEA-708 closed captions.".into());
    }
    if tools.available_encoders(format.encoders(options.legacy_fallback))?.is_empty() {
        return Err(format!("The installed FFmpeg has no encoder for {}. Choose another export format.", format.label()));
    }
    check_export_space(output, seconds, quality, options)
}

fn check_export_space(output: &Path, seconds: f64, quality: &str, options: &ExportOptions) -> Result<()> {
    let format = options.format;
    let estimate = if let Some(maximum) = options.extras.max_size_bytes {
        size_budget_bitrate(format, maximum, seconds, options.extras.surround)?;
        maximum
    } else if let Some(rate) = options.bitrate {
        (seconds * (rate as f64 + format.audio_kbps(options.extras.surround)) * 125.0).ceil() as u64
    } else if format == ExportFormat::Wav {
        (seconds * if options.extras.surround { 576_000.0 } else { 192_000.0 }).ceil() as u64
    } else if format == ExportFormat::Mp3 {
        let rate = match quality { "fast" => 128.0, "high" => 320.0, _ => 192.0 };
        (seconds * rate * 125.0).ceil() as u64
    } else {
        // Automatic quality and PNG compression are content dependent.
        0
    };
    let directory = output.parent().filter(|folder| !folder.as_os_str().is_empty()).unwrap_or_else(|| Path::new("."));
    check_disk_space(directory, estimate.saturating_add(1_048_576))
}

struct Graph {
    inputs: Vec<(PathBuf, InputMode)>,
    pub filters: String,
    pub duration: f64,
}

impl Graph {
    fn build(project: &Project, work: &Path, range: Option<ExportRange>,
        title_frames: &HashMap<usize, PreparedTitle>, format: ExportFormat, extras: &DeliveryExtras, stem: Option<&StemTarget>) -> Result<Self> {
        project.validate()?;
        let duration = project.duration();
        if duration <= 0.0 {
            return Err("Add media or a title to the timeline before exporting.".into());
        }
        let (w, h, fps) = (project.width, project.height, project.fps);
        let hdr = extras.hdr_pq && format.picture();
        if hdr && !matches!(format, ExportFormat::Av1 | ExportFormat::Hevc10) {
            return Err("Choose AV1 or 10-bit HEVC to export HDR PQ.".into());
        }
        if hdr && (extras.review.timecode || extras.review.safe_areas || !extras.review.watermark.is_empty()) {
            return Err("Clear review proof overlays to make an HDR master. Export the proof in Rec.709.".into());
        }
        let overlay = if hdr { hdr_timeline::OVERLAY } else { "auto" };
        let graphic = if hdr { hdr_timeline::GRAPHIC } else { "format=rgba" };
        let surround = extras.surround && format.supports_surround() && stem.is_none();
        let assets: HashMap<_, _> = project.assets.iter().map(|a| (a.id.as_str(), a)).collect();
        let mut graph = Vec::new();
        if format.picture() {
            let color = if format.alpha() { "black@0" } else { "black" };
            let pixel_filter = if hdr { ",format=yuv444p10le" } else if format.alpha() { ",format=rgba" } else { "" };
            graph.push(format!("color=c={color}:s={w}x{h}:r={fps}:d={duration:.6}{pixel_filter}[base]"));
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
        let mut whoosh_file: Option<PathBuf> = None;
        let mut groups: Vec<(RenderGroup<'_>, String)> = Vec::new();
        for (i, layer) in layers.into_iter().enumerate() {
            let program = program_span(&layer);
            let RenderLayer {
                track,
                stem_track,
                stem_role,
                clip,
                peers,
                start,
                from,
                to,
                hidden,
                muted,
                transition,
                audio_tail,
                adjacent_audio,
                outgoing_cut,
                head_hold,
                tail_hold,
                window,
                groups: target_groups,
            } = layer;
            let transform = transform_expression::TransformScope { item: clip, peers };
            if format.picture() {
                let prefix = groups
                    .iter()
                    .zip(&target_groups)
                    .take_while(|((open, _), target)| std::ptr::eq(open.clip, target.clip))
                    .count();
                close_groups(&mut graph, &mut previous, &mut groups, prefix, i, hdr);
                for (depth, &group) in target_groups.iter().enumerate().skip(prefix) {
                    if hdr && !group.clip.grades.is_empty() {
                        return Err(format!("HDR export cannot preserve the compound color grade on ‘{}’.", group.clip.label));
                    }
                    let tag = format!("group_{i}_{depth}");
                    let group_format = if hdr { "yuva444p10le" } else { "rgba" };
                    graph.push(format!(
                        "color=c=black@0:s={w}x{h}:r={fps}:d={duration:.6},format={group_format}[{tag}]"
                    ));
                    groups.push((group, std::mem::replace(&mut previous, tag)));
                }
            }
            if format.sound() && !muted && !hidden && stem.is_none_or(|target| target.matches(stem_track, "effects")) {
                if let Some((origin, begin, end)) = whoosh_window(transition.as_ref(), start, from, to) {
                    if whoosh_file.is_none() {
                        let path = work.join("transition-whoosh.wav");
                        fs::write(&path, include_bytes!("../../src/transition-whoosh.wav")).map_err(str_error)?;
                        whoosh_file = Some(path);
                    }
                    let input = inputs.len();
                    inputs.push((whoosh_file.as_ref().unwrap().clone(), InputMode::Media));
                    let fade = ((end - begin) / 3.0).min(0.035);
                    let mut filters = vec![
                        format!("atrim=start={:.6}:end={:.6}", begin - origin, end - origin),
                        "asetpts=PTS-STARTPTS".into(),
                        format!("afade=d={fade:.6}"),
                        format!("afade=t=out:st={:.6}:d={fade:.6}", end - begin - fade),
                        "volume=0.32".into(),
                        "aformat=sample_rates=48000:channel_layouts=stereo".into(),
                    ];
                    if let Some(strip) = track.audio_strip.as_ref() { strip.append(&mut filters, 2); }
                    if !std::ptr::eq(stem_track, track) {
                        if let Some(strip) = stem_track.audio_strip.as_ref() { strip.append(&mut filters, 2); }
                    }
                    if surround { filters.push(audio_mix::route_surround(None).into()); }
                    filters.push(format!("adelay={}S:all=1", (begin * 48000.0).round() as u64));
                    graph.push(format!("[{input}:a:0]{}[whoosh{i}]", filters.join(",")));
                    audio.push(("effects", format!("[whoosh{i}]")));
                }
            }
            let (length, source, rate) = (clip.length, clip.source, clip.rate);
            let enable = format!("gte(t,{from:.6})*lt(t,{to:.6})");
            if hdr && !hidden && layer_blend(clip.blend_mode.as_deref()).is_some() {
                return Err(format!("Choose Normal blend mode on ‘{}’ for an HDR export.", clip.label));
            }
            if format.picture() && track.kind == "text" && !hidden {
                if clip.caption && extras.embedded_subtitles && format.video() { continue; }
                let text = clip.text.as_deref().unwrap_or(&clip.label);
                if text.trim().is_empty() {
                    continue;
                }
                if needs_title_frames(project, clip, title_frames.contains_key(&i)) {
                    let (first, end) = frame_window(from, to, fps, range);
                    if end <= first { continue; }
                    // Enable the staged interval on frame centers, not on rounded clip seconds:
                    // rounding 2/30 to .066667 makes the actual frame 2 fail the old time test.
                    let enable = format!("gte(t*{fps},{first}-0.5)*lt(t*{fps},{end}-0.5)");
                    let frames = title_frames.get(&i).ok_or("Text animation frames are missing from this export.")?;
                    if frames.first != first { return Err("Text animation timing changed during export.".into()); }
                    let input = inputs.len();
                    inputs.push((frames.path.clone(), InputMode::FrameSequence));
                    let configured = clip.text_visual.as_ref().and_then(|visual| visual.animation.as_ref());
                    let backdrop = configured.and_then(library_text::title_motion::backdrop);
                    if hdr && backdrop.is_some() {
                        return Err(format!("HDR export cannot preserve the backdrop refraction on ‘{}’.", clip.label));
                    }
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
                        graph.push(format!("[{input}:v:0]{graphic},settb=1/{fps},setpts=PTS+{first}[animatedtitle{i}]"));
                    }
                    if let Some(mode) = layer_blend(clip.blend_mode.as_deref()) {
                        composite_blend(&mut graph, i, mode, &previous, &format!("animatedtitle{i}"),
                            (w, h, fps, duration), "x=0:y=0", &enable, format.alpha() || !groups.is_empty());
                    } else {
                        graph.push(format!("[{previous}][animatedtitle{i}]overlay=eof_action=pass:repeatlast=0:format={overlay}:enable='{enable}'[stage{i}]"));
                    }
                    previous = format!("stage{i}");
                    continue;
                }
                let default = library_text::Visual::default();
                let visual = clip.text_visual.as_ref().unwrap_or(&default);
                let animation = visual.animation.as_ref().and_then(|settings|
                    library_text::title_motion::Motion::new(settings, length, project.reduce_text_motion));
                let font = provide_font(work, visual.font.as_deref(), text, &project.fonts)?;
                let fontbase = h as f64 * clip.font_size.clamp(1.0, 30.0) / 100.0;
                let clock = format!("(t-({start:.6}))");
                let text_scale = transform.value(&clock, "scale");
                let opacity = transform.value(&clock, "opacity");
                let fade_in = if clip.fade_in > 0.0 {
                    format!("min(1,{clock}/{:.6})", clip.fade_in)
                } else { "1".into() };
                let fade_out = if clip.fade_out > 0.0 {
                    format!("min(1,({length:.6}-{clock})/{:.6})", clip.fade_out)
                } else { "1".into() };
                let alpha = format!("clip(({opacity})/100,0,1)*clip(min({fade_in},{fade_out}),0,1)");
                let color = animation.as_ref().and_then(|effect| effect.tint())
                    .or_else(|| library_text::hex(&clip.color)).unwrap_or("FFFFFF");
                let x = transform.value(&clock, "x");
                let y = transform.value(&clock, "y");
                if let Some(plate) = visual.plate.as_deref().and_then(library_text::hex) {
                    let next = format!("title_plate{i}");
                    if hdr {
                        graph.push(format!("color=c=0x{plate}:s={w}x{h}:r={fps}:d={duration:.6},{graphic}[plate_color{i}]"));
                        graph.push(format!("[{previous}][plate_color{i}]overlay=format={overlay}:enable='{enable}'[{next}]"));
                    } else {
                        graph.push(format!("[{previous}]drawbox=c=0x{plate}:t=fill:enable='{enable}'[{next}]"));
                    }
                    previous = next;
                }
                let rotating = clip.rotation != 0.0 || clip.keys.iter().any(|key| key.rotation.is_some()) || transform.has_modifier("rotation");
                let stretch = library_text::stretch(visual, start);
                let mask = library_text::mask(visual, start, length);
                let blur = library_text::blur_in(visual, start, h);
                let animation_filters = animation.as_ref().map_or_else(Vec::new, |effect|
                    effect.filters(start, from, to, fontbase / h as f64 * clip.scale / 100.0, h));
                let centered_text = rotating || stretch.is_some() || !animation_filters.is_empty();
                let blend = layer_blend(clip.blend_mode.as_deref());
                let isolated = hdr || centered_text || mask.is_some() || blur.is_some() || blend.is_some();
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
                let alignment = match visual.align.as_deref() {
                    Some("left") => "L",
                    Some("right") => "R",
                    _ if prefix_reveal => "L",
                    _ => "C",
                };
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
                    let angle = transform.value(&clock, "rotation");
                    draws.push(format!("rotate=angle='({angle})*PI/180':c=none"));
                }
                if let Some(mask) = mask { draws.push(mask); }
                if let Some(blur) = blur { draws.push(blur); }
                if hdr { draws.push(hdr_timeline::GRAPHIC.into()); }
                if isolated {
                    graph.push(format!("[{source}]{}[title_render{i}]", draws.join(",")));
                    let offset_x = if centered_text {
                        format!("W*({})/100", transform.value(&clock, "x"))
                    } else { "0".to_owned() };
                    let offset_y = if centered_text { format!("H*({y})/100") } else { "0".to_owned() };
                    if let Some(mode) = blend {
                        composite_blend(&mut graph, i, mode, &previous, &format!("title_render{i}"),
                            (w, h, fps, duration), &format!("x='{offset_x}':y='{offset_y}'"), &enable, format.alpha() || !groups.is_empty());
                    } else {
                        graph.push(format!("[{previous}][title_render{i}]overlay=x='{offset_x}':y='{offset_y}':format={overlay}:eof_action=pass:repeatlast=0:enable='{enable}'[stage{i}]"));
                    }
                } else {
                    graph.push(format!("[{source}]{}[stage{i}]", draws.join(",")));
                }
                previous = format!("stage{i}");
                continue;
            }
            if format.picture() && track.kind == "effect" && !hidden {
                let basic_filters = basic_adjustment_filters(clip);
                if hdr && (!clip.grades.is_empty() || clip.look != "none" || !clip.effects.is_empty() || !basic_filters.is_empty()) {
                    return Err(format!("HDR export cannot preserve the adjustment effects on ‘{}’.", clip.label));
                }
                if let Some(spec) = clip.letterbox.as_ref() {
                    let aspect = if spec.aspect == "1.85" { 1.85 } else { 2.39 };
                    let bar = ((h as f64 - w as f64 / aspect) / 2.0).round().max(0.0) as u32;
                    if bar > 0 {
                        let fade = spec.fade.clamp(0.0, 5.0).min(length / 2.0);
                        let progress = if fade > 0.0 {
                            let p = format!("clip(min(t-({start:.6}),({:.6})-t)/{fade:.6},0,1)", start + length);
                            format!("({p})*({p})*(3-2*({p}))")
                        } else { "1".into() };
                        let mode = if hdr { ":format=yuv444p10" } else if format.alpha() { ":format=auto" } else { "" };
                        graph.push(format!("color=c=black:s=16x2:r={fps}:d={duration:.6},{graphic},scale={w}:{bar},split=2[barTop{i}][barBottom{i}]"));
                        graph.push(format!("[{previous}][barTop{i}]overlay=x=0:y='-{bar}*(1-({progress}))':enable='{enable}'{mode}[withTop{i}]"));
                        graph.push(format!("[withTop{i}][barBottom{i}]overlay=x=0:y='H-{bar}*({progress})':enable='{enable}'{mode}[withBars{i}]"));
                        previous = format!("withBars{i}");
                    }
                }
                let grade_filters = grading::filters(&clip.grades);
                if !grade_filters.is_empty() {
                    let filters: Vec<_> = grade_filters.into_iter().map(|filter| {
                        if filter.starts_with("format=") { filter }
                        else { format!("{filter}:enable='{enable}'") }
                    }).collect();
                    graph.push(format!("[{previous}]{}[grade_layer{i}]", filters.join(",")));
                    previous = format!("grade_layer{i}");
                }
                let clock = VisualClock { sources:&active_audio,start:from,span:to-from,zero:0.0 };
                previous = render_effects(&mut graph, previous, &format!("effect{i}"), &clip.look, &clip.effects, Some(&enable), &clock);
                if !basic_filters.is_empty() {
                    let filters: Vec<_> = basic_filters.into_iter().map(|filter| format!("{filter}:enable='{enable}'")).collect();
                    graph.push(format!("[{previous}]{}[adjustment{i}]", filters.join(",")));
                    previous = format!("adjustment{i}");
                }
                overlay_program(&mut graph, &mut inputs, &mut previous, i, fps, program, range, title_frames, hdr)?;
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
            let protected_edges = project.audio_mix.as_ref().is_some_and(|mix| mix.smooth_edges);
            let next_has_audio = protected_edges && adjacent_audio.is_some_and(|next| {
                next.volume > 0.0 && assets.get(next.asset_id.as_deref().unwrap_or("")).is_some_and(|source| source.audio)
            });
            let audio_handle = ((asset.duration - source) / rate - length).max(0.0);
            let micro_tail = if next_has_audio && outgoing_cut.is_none() && stem.is_none() { audio_handle.min(0.005) } else { 0.0 };
            let follow = outgoing_edit.filter(|(_, action)| matches!(*action, "tail" | "bridge"))
                .map_or(0.0, |(cut, action)| (cut.duration * if action == "bridge" { 0.5 } else { 1.0 })
                    .min(audio_handle)).max(micro_tail);
            let freeze = outgoing_edit.filter(|(_, action)| *action == "freeze")
                .map_or(0.0, |(cut, _)| cut.duration.min((length - 1.0 / fps as f64).max(0.0)));
            let audio_base = start - lead;
            let audio_length = lead + length + follow - freeze;
            let audio_from = if lead > 0.0 { audio_base.max(window.0) } else { from.max(start) };
            let audio_to = if follow > 0.0 { (start + length + follow).min(window.1) } else { to.min(start + length - freeze) };
            let render_audio =
                format.sound() && asset.audio && !muted && clip.volume > 0.0 && audio_to > audio_from &&
                stem.is_none_or(|target| target.matches(stem_track, stem_role));
            if !render_video && !render_audio {
                continue;
            }
            if !asset.path.is_file() {
                return Err(format!("Media is offline: {}", asset.name));
            }
            let input = inputs.len();
            let image = asset.kind == "image";
            let mode = input_mode(asset);
            inputs.push((asset.path.clone(), mode));

            if render_video {
                let raster = uses_raster(clip);
                let source_hdr = hdr && hdr_timeline::is_hdr(asset.input_color.as_ref());
                let conversion = clip.retime_interpolation.unwrap_or(extras.frame_conversion);
                if source_hdr && (raster || clip.chroma_key.is_some() || clip.fit == "blur"
                    || !clip.effects.is_empty() || clip.look != "none" || !clip.grades.is_empty()
                    || clip.exposure.unwrap_or(0.0) != 0.0 || clip.contrast.unwrap_or(0.0) != 0.0
                    || clip.saturation.unwrap_or(0.0) != 0.0 || clip.temperature.unwrap_or(0.0) != 0.0
                    || clip.tint.unwrap_or(0.0) != 0.0 || clip.plane.is_some() || !clip.corner_pin.is_empty()
                    || matches!(conversion, FrameConversion::OpticalFlow | FrameConversion::FrameBlend)) {
                    return Err(format!("HDR export cannot preserve the SDR effect, perspective, or frame interpolation on ‘{}’. Use an HDR-compatible edit or export in Rec.709.", clip.label));
                }
                if hdr && (transition.as_ref().is_some_and(|cut| library_cuts::lookup(&cut.kind).is_some())
                    || outgoing_cut.as_ref().is_some_and(|cut| library_cuts::lookup(&cut.kind).is_some())) {
                    return Err(format!("Use a standard dissolve or wipe at ‘{}’ for HDR export.", clip.label));
                }
                let (fit_w, fit_h, cell_x, cell_y) = clip.layout_cell.as_ref()
                    .and_then(|cell| cell.dimensions(w, h)).unwrap_or((w, h, 0.0, 0.0));
                let (picture, src_at, picture_rate) = if raster {
                    let frame = title_frames.get(&(RASTER_LAYER_BASE+i)).ok_or("Processed source frames are missing from this export.")?;
                    let index = inputs.len();
                    inputs.push((frame.path.clone(), InputMode::FrameSequence));
                    (index, 0.0, 1.0)
                } else {
                    (input, if image { 0.0 } else { source }, rate)
                };
                let picture_length = length - freeze;
                let frame_source = !raster && !image && !asset.alpha_video;
                let source_rate = asset.fps.unwrap_or(fps as f64) * picture_rate;
                let smooth = frame_source && matches!(conversion, FrameConversion::OpticalFlow | FrameConversion::FrameBlend)
                    && source_rate > 0.0 && source_rate < fps as f64 - 0.05;
                let lookahead = if smooth { 4.0 * picture_rate / source_rate } else { 0.0 };
                let mut edits = vec![format!("trim=start={src_at:.6}:duration={:.6}", picture_length * picture_rate + lookahead)];
                if !hdr && !raster && !asset.alpha_video {
                    if let Some(filter) = asset.input_color.as_ref().and_then(input_color::InputColor::rec709) {
                        edits.push("pad=ceil(iw/2)*2:ceil(ih/2)*2".into());
                        edits.push(filter);
                    }
                }
                if frame_source && extras.frame_conversion == FrameConversion::InverseTelecine
                    && asset.fps.is_some_and(|value| (value - 30_000.0 / 1_001.0).abs() < 0.015)
                {
                    edits.extend(["fieldmatch=combmatch=full".into(), "yadif=deint=interlaced".into(), "decimate".into()]);
                }
                edits.push(format!("setpts=(PTS-STARTPTS)/{picture_rate:.6}"));
                if smooth {
                    // The interpolator needs supporting frames on both sides of a sample.
                    // Pad short clips and trim the padding before timeline compositing.
                    let support = (4.0 / source_rate).min(2.0);
                    edits.extend(["format=yuv420p".into(),
                        format!("tpad=stop_mode=clone:stop_duration={support:.6}"),
                        format!("minterpolate=fps={fps}:mi_mode={}", if conversion == FrameConversion::FrameBlend { "blend" } else { "mci:mc_mode=aobmc:me_mode=bidir" }),
                        format!("tpad=stop_mode=clone:stop_duration={support:.6}"),
                        format!("setpts=N/({fps}*TB)"),
                        format!("trim=duration={picture_length:.6}")]);
                } else {
                    edits.push(format!("fps={fps}"));
                }
                if freeze > 0.0 {
                    edits.push(format!("tpad=stop_mode=clone:stop_duration={freeze:.6}"));
                }
                let (horizontal, vertical) = clip.source_crop.and_then(SourceCrop::fractions).unwrap_or_default();
                if !raster && (horizontal > 0.0 || vertical > 0.0) {
                    edits.push(format!("crop=w=iw-4*floor(iw*{horizontal:.8}/2):h=ih-4*floor(ih*{vertical:.8}/2)"));
                }
                if let Some(key) = clip.chroma_key.as_ref().filter(|_| !raster).and_then(ChromaKey::filter) {
                    edits.push("format=rgba".into());
                    edits.push(key);
                }
                let mut source = format!("{picture}:v:0");
                let raster_blur = clip.fit == "blur" && raster;
                let narrowed = clip.source_crop.is_some();
                let blurred = clip.fit == "blur" && !raster && asset.width > 0 && asset.height > 0 &&
                    (asset.width as f64 * (1.0 - 2.0 * horizontal) / (asset.height as f64 * (1.0 - 2.0 * vertical)) - w as f64 / h as f64).abs() > 0.005;
                if blurred {
                    graph.push(format!("[{source}]{},format=rgba,split=2[blur{i}_bg][blur{i}_fg]", edits.join(",")));
                    graph.push(format!("[blur{i}_bg]scale={w}:{h}:force_original_aspect_ratio=increase:force_divisible_by=2,crop={w}:{h},setsar=1,gblur=sigma={:.3}:steps=2[blur{i}_fill]", h as f64 / 36.0));
                    graph.push(format!("[blur{i}_fg]scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[blur{i}_front]"));
                    graph.push(format!("[blur{i}_fill][blur{i}_front]overlay=x=(W-w)/2:y=(H-h)/2:format=auto:shortest=1[blur{i}_fit]"));
                    source = format!("blur{i}_fit");
                    edits.clear();
                    edits.push("null".to_owned());
                }
                let ratio = if clip.fit == "cover" {
                    "increase"
                } else {
                    "decrease"
                };
                if !blurred {
                    edits.push(if raster_blur || raster && (narrowed || clip.layout_cell.is_some()) || clip.fit == "stretch" {
                        format!("scale={fit_w}:{fit_h}")
                    } else {
                        format!("scale={fit_w}:{fit_h}:force_original_aspect_ratio={ratio}:force_divisible_by=2")
                    });
                }
                if clip.fit == "cover" {
                    edits.push(format!("crop={fit_w}:{fit_h}"));
                }
                let scale = transform.value("t", "scale");
                let zoom_in = clip.zoom_in.filter(|time| *time > 0.0)
                    .map_or_else(|| "0".into(), |time| format!("clip(1-t/{time:.6},0,1)"));
                let zoom_out = clip.zoom_out.filter(|time| *time > 0.0)
                    .map_or_else(|| "0".into(), |time| format!("clip(1-({length:.6}-t)/{time:.6},0,1)"));
                let scale = format!("({scale})*(1+0.2*max({zoom_in},{zoom_out}))");
                let matte_graph = masks::graph(&clip.masks, fit_w, fit_h, fps, length);
                let scaled=format!("scale=w='max(2,trunc(iw*({scale})/200)*2)':h='max(2,trunc(ih*({scale})/200)*2)':eval=frame");
                if matte_graph.is_none() {
                    if let Some(plane) = clip.plane.as_ref() {
                        if blurred && (fit_w != w || fit_h != h) { edits.push(format!("scale={fit_w}:{fit_h}")); }
                        plane.append(&mut edits, fit_w, fit_h, h, clip.anchor.as_ref(), blurred || clip.fit == "cover" || clip.fit == "stretch");
                    }
                    corner_pin::append(&clip.corner_pin, fit_w, fit_h, fps,
                        !blurred && clip.fit != "cover" && clip.fit != "stretch" && clip.plane.is_none(), &mut edits);
                    edits.push(scaled.clone());
                }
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
                edits.extend(basic_adjustment_filters(clip));
                if hdr {
                    // Staged canvas and still assets carry sRGB, independent of the source file metadata.
                    let srgb = raster || image || asset.alpha_video || !source_hdr &&
                        (blurred || clip.chroma_key.is_some() || !clip.effects.is_empty() || !clip.grades.is_empty()
                            || clip.look != "none" || clip.temperature.unwrap_or(0.0) != 0.0 || clip.tint.unwrap_or(0.0) != 0.0
                            || clip.plane.is_some() || !clip.corner_pin.is_empty());
                    edits.push(hdr_timeline::clip_signal(asset.input_color.as_ref(), srgb)?);
                } else {
                    edits.push("format=rgba".into());
                }
                let input_label = if let Some(matte) = matte_graph {
                    if clip.fit != "cover" {
                        edits.push(format!("pad={fit_w}:{fit_h}:(ow-iw)/2:(oh-ih)/2:color=black@0"));
                    }
                    graph.push(format!(
                        "[{source}]{},split=2[orig{i}][getalpha{i}]",
                        edits.join(",")
                    ));
                    graph.push(format!("[getalpha{i}]alphaextract,setsar=1[alpha{i}]"));
                    let matte_format = if hdr { ",format=gray10le" } else { "" };
                    graph.push(format!("{matte}{matte_format}[matte{i}]"));
                    graph.push(format!(
                        "[alpha{i}][matte{i}]blend=all_mode=multiply:shortest=1[maskedalpha{i}]"
                    ));
                    graph.push(format!("[orig{i}][maskedalpha{i}]alphamerge[masked{i}]"));
                    edits.clear();
                    if let Some(plane) = clip.plane.as_ref() { plane.append(&mut edits, fit_w, fit_h, h, clip.anchor.as_ref(), true); }
                    corner_pin::append(&clip.corner_pin, fit_w, fit_h, fps, false, &mut edits);
                    edits.push(scaled);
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
                if clip.rotation != 0.0 || clip.keys.iter().any(|key| key.rotation.is_some()) || transform.has_modifier("rotation") {
                    let angle = transform.value("t", "rotation");
                    // Bound the canvas for animated angles without retaining transparent GPU-sized buffers.
                    edits.push(format!(
                        "rotate=angle='({angle})*PI/180':ow='hypot(iw,ih)':oh=ow:c=none"
                    ));
                }
                let crop = clip.crop.unwrap_or(0.0).clamp(0.0, 45.0) / 100.0;
                let animated_opacity = clip.keys.iter().any(|key| key.opacity.is_some()) || transform.has_modifier("opacity");
                let legacy_cut = transition.as_ref().filter(|cut| !cut.centered());
                let wipe = legacy_cut.and_then(|cut| wipe_axis(&cut.kind).map(|axis| (cut, axis)));
                if crop > 0.0 || animated_opacity || wipe.is_some() {
                    let opacity = transform.value("T", "opacity");
                    // A curve uses time only. Cache its root per frame (and per GEQ worker),
                    // rather than solving it for every pixel on low-end CPUs.
                    let opacity = if opacity.contains("root(") {
                        format!("(if(eq(ld(7),N+1),ld(8),(st(7,N+1);st(8,{opacity}))))")
                    } else { opacity };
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
                    edits.push(hdr_timeline::alpha(&mask, hdr));
                } else if clip.opacity < 100.0 {
                    let opacity = clip.opacity.clamp(0.0, 100.0) / 100.0;
                    edits.push(if hdr { format!("lutyuv=a='val*{opacity:.4}'") } else { format!("colorchannelmixer=aa={opacity:.4}") });
                }
                // FFmpeg's fade filter requires a fixed frame size. With animated scale,
                // modulate the current alpha plane instead, keeping masks and opacity.
                let changing_size = clip.keys.iter().any(|key| key.scale.is_some())
                    || transform.has_modifier("scale") || clip.motion_parent.is_some()
                    || clip.zoom_in.unwrap_or(0.0) > 0.0 || clip.zoom_out.unwrap_or(0.0) > 0.0;
                let fade_alpha = |incoming: bool, start: f64, duration: f64| {
                    if changing_size {
                        let ramp = format!("clip((T-{start:.6})/{duration:.6},0,1)");
                        let factor = if incoming { ramp } else { format!("1-{ramp}") };
                        hdr_timeline::alpha(&format!("alpha(X,Y)*({factor})"), hdr)
                    } else {
                        let direction = if incoming { "in" } else { "out" };
                        format!("fade=t={direction}:st={start:.6}:d={duration:.6}:alpha=1")
                    }
                };
                let fade_in = legacy_cut
                    .filter(|cut| cut.kind == "dissolve")
                    .map(|cut| cut.duration)
                    .unwrap_or(clip.fade_in)
                    .max(clip.visual_fade_in.unwrap_or(0.0));
                if fade_in > 0.0 {
                    edits.push(fade_alpha(true, 0.0, fade_in.min(length)));
                }
                let fade_out = clip.fade_out.max(clip.visual_fade_out.unwrap_or(0.0));
                if fade_out > 0.0 {
                    let duration = fade_out.min(length);
                    edits.push(fade_alpha(false, length - duration, duration));
                }
                if head_hold > 0.0 || tail_hold > 0.0 {
                    edits.push(format!("tpad=start_mode=clone:start_duration={head_hold:.6}:stop_mode=clone:stop_duration={tail_hold:.6}"));
                }
                if let Some(cut) = transition.as_ref().filter(|cut| cut.centered()) {
                    if cut.kind == "dissolve" {
                        edits.push(fade_alpha(true, 0.0, cut.duration));
                    } else if let Some(axis) = wipe_axis(&cut.kind) {
                        edits.push(hdr_timeline::alpha(&format!("alpha(X,Y)*lte({axis},min(1,T/{:.6}))", cut.duration), hdr));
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
                let mut x = transform.value(&format!("(t-({start:.6}))"), "x");
                let mut y = transform.value(&format!("(t-({start:.6}))"), "y");
                if let Some((cut, LibraryCut::Slide { x: dx, y: dy, smooth, .. })) = library_cut {
                    slide_position(&mut x, &mut y, visual_start, cut.duration, (*dx, *dy), *smooth, false);
                }
                if let Some(cut) = outgoing_cut.as_ref() {
                    if let Some(LibraryCut::Slide { x: dx, y: dy, push: true, smooth }) = library_cuts::lookup(&cut.kind) {
                        let cut_start = start + length - cut.duration * if cut.centered() { 0.5 } else { 1.0 };
                        slide_position(&mut x, &mut y, cut_start, cut.duration, (*dx, *dy), *smooth, true);
                    }
                }
                let transparent_backdrop = format.alpha() || !groups.is_empty();
                let format = if hdr { ":format=yuv444p10" } else if groups.is_empty() {
                    ""
                } else {
                    ":format=auto"
                };
                let (anchor_x, anchor_y) = if let Some(anchor) = clip.anchor.as_ref() {
                    let clock = format!("(t-({start:.6}))");
                    let angle = transform.value(&clock, "rotation");
                    let scale = transform.value(&clock, "scale");
                    let px = anchor.x.clamp(-50.0, 50.0) * fit_w as f64 / 100.0;
                    let py = anchor.y.clamp(-50.0, 50.0) * fit_h as f64 / 100.0;
                    let fx = if clip.flip_x == Some(true) { -px } else { px };
                    let fy = if clip.flip_y == Some(true) { -py } else { py };
                    let rotation = format!("({angle})*PI/180");
                    (format!("+({px:.6})-({scale})/100*(({fx:.6})*cos({rotation})-({fy:.6})*sin({rotation}))"),
                        format!("+({py:.6})-({scale})/100*(({fx:.6})*sin({rotation})+({fy:.6})*cos({rotation}))"))
                } else { (String::new(), String::new()) };
                let placement = format!("x='(W-w)/2+W*({x}+{cell_x:.6})/100{anchor_x}':y='(H-h)/2+H*({y}+{cell_y:.6})/100{anchor_y}'");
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
                            let font = provide_font(work,None,&text,&[])?;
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
                                let mode = input_mode(asset);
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
                } else if let Some(mode) = layer_blend(clip.blend_mode.as_deref()) {
                    composite_blend(&mut graph, i, mode, &previous, &video, (w, h, fps, duration), &placement, &enable, transparent_backdrop);
                } else {
                    graph.push(format!("[{previous}][{video}]overlay={placement}:eof_action=pass:repeatlast=0{format}:enable='{enable}'[stage{i}]"));
                }
                previous = format!("stage{i}");
                overlay_program(&mut graph, &mut inputs, &mut previous, i, fps, program, range, title_frames, hdr)?;
            }

            if render_audio {
                let mut edits = vec![
                    format!("atrim=start={:.6}:duration={:.6}", source - lead * rate, audio_length * rate),
                    "asetpts=PTS-STARTPTS".into(),
                ];
                let mut tempo = rate;
                while tempo < 0.5 {
                    edits.push("atempo=0.5".into());
                    tempo *= 2.0;
                }
                while tempo > 2.0 {
                    edits.push("atempo=2".into());
                    tempo /= 2.0;
                }
                if tempo != 1.0 {
                    edits.push(format!("atempo={tempo:.6}"));
                }
                let mut audio_input = format!("{input}:a:0");
                if let Some(fx) = clip.audio_strip.as_ref().and_then(|strip| strip.fx.as_ref()).filter(|fx| fx.reflection_ms.is_some()) {
                    let trimmed = format!("reflectionTrim{i}");
                    let position = graph.len();
                    if let Some(fixed) = audio_mix::compensate_reflection(&mut graph, &trimmed, i, audio_length, fx) {
                        graph.insert(position, format!("[{audio_input}]{}[{trimmed}]", edits.join(",")));
                        edits.clear();
                        audio_input = fixed;
                    }
                }
                let protection = if protected_edges { (length / 4.0).min(0.005) } else { 0.0 };
                let fade_in = clip
                    .fade_in
                    .max(transition.as_ref().filter(|cut| !cut.centered() && library_cuts::edit(&cut.kind).is_none()).map_or(0.0, |cut| cut.duration))
                    .max((lead * 0.57).min(0.20))
                    .max(protection)
                    .min(length);
                let fade_out = clip.fade_out.max(audio_tail).max((follow * 0.57).min(0.2)).max(protection).max(micro_tail).min(length);
                let curve = match clip.audio_fade_curve.as_deref() {
                    Some("equalPower") => "qsin", Some("smooth") => "hsin", _ => "tri",
                };
                if fade_in > 0.0 {
                    edits.push(format!("afade=t=in:d={fade_in:.6}:curve={curve}"));
                }
                if fade_out > 0.0 {
                    edits.push(format!(
                        "afade=t=out:st={:.6}:d={fade_out:.6}:curve={curve}",
                        audio_length - fade_out
                    ));
                }
                edits.push(format!(
                    "volume={:.5}",
                    clip.volume.clamp(0.0, 200.0) / 100.0
                ));
                let clip_strip = clip.audio_strip.as_ref();
                let track_strip = track.audio_strip.as_ref();
                let owner_strip = if std::ptr::eq(stem_track, track) { None } else { stem_track.audio_strip.as_ref() };
                let strips = [clip_strip, track_strip, owner_strip];
                let route = strips.iter().flatten().find_map(|strip| strip.surround.as_deref());
                let automation = clip.audio_automation.as_ref().and_then(|curve| curve.filter(lead));
                let preserve = surround && asset.channels == Some(6) && route.is_none() && automation.is_none() &&
                    !strips.iter().flatten().any(|strip| strip.requires_stereo());
                if let Some(strip) = clip_strip { strip.append(&mut edits, asset.channels.unwrap_or(2)); }
                edits.push(if preserve { "aformat=sample_rates=48000:channel_layouts=5.1" }
                    else { "aformat=sample_rates=48000:channel_layouts=stereo" }.into());
                if let Some(filter) = automation { edits.push(filter); }
                for strip in [track_strip, owner_strip].into_iter().flatten() {
                    strip.append(&mut edits, if preserve { 6 } else { 2 });
                }
                if surround && !preserve { edits.push(audio_mix::route_surround(route).into()); }
                if audio_from > audio_base || audio_to < audio_base + audio_length {
                    edits.push(format!(
                        "atrim=start={:.6}:end={:.6}",
                        audio_from - audio_base,
                        audio_to - audio_base
                    ));
                    edits.push("asetpts=PTS-STARTPTS".into());
                }
                edits.push(format!("adelay={}S:all=1", (audio_from * 48000.0).round() as u64));
                graph.push(format!("[{audio_input}]{}[aud{i}]", edits.join(",")));
                audio.push((stem_role, format!("[aud{i}]")));
            }
        }
        for (_, matte) in outgoing_mattes { graph.push(format!("[{matte}]nullsink")); }
        close_groups(&mut graph, &mut previous, &mut groups, 0, usize::MAX, hdr);
        let (mut video_trim, audio_trim, output_duration) = if let Some(range) = range {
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
        if format.picture() { video_trim.push_str(&review_filters(&extras.review, work, fps, h, range)?); }
        match format {
            ExportFormat::Gif => {
                graph.push(format!("[{previous}]{video_trim}format=rgb24,split[giff][palf]"));
                graph.push("[palf]palettegen=stats_mode=single[pal]".into());
                graph.push("[giff][pal]paletteuse=new=1[vout]".into());
            }
            ExportFormat::Apng | ExportFormat::Png | ExportFormat::Frames => graph.push(format!("[{previous}]{video_trim}format=rgba[vout]")),
            ExportFormat::Jpg => graph.push(format!("[{previous}]{video_trim}format=yuvj444p[vout]")),
            _ if format.picture() => {
                let pixel_format = format.pixel_format();
                if hdr {
                    graph.push(format!("[{previous}]{video_trim}format={pixel_format},{}[vout]", hdr_timeline::FRAME_TAG));
                } else if format.tags_rec709(project) {
                    let signal = input_color::REC709_FRAME_TAG;
                    graph.push(format!("[{previous}]{video_trim}format={pixel_format},{signal}[vout]"));
                } else {
                    graph.push(format!("[{previous}]{video_trim}format={pixel_format}[vout]"));
                }
            }
            _ => {}
        }
        if format.sound() {
            audio_mix::finish(&mut graph, audio, project.audio_mix.as_ref(), stem.is_some(), duration, &audio_trim, extras.loudness_lufs, surround);
        }
        Ok(Self {
            inputs,
            filters: graph.join(";\n"),
            duration: output_duration,
        })
    }
}

fn provide_font(work: &Path, family: Option<&str>, text: &str, fonts: &[ProjectFont]) -> Result<String> {
    if let Some(id) = family.and_then(|family| family.strip_prefix("project:")) {
        use base64::Engine;
        use sha2::{Digest, Sha256};
        if id.len() != 24 || !id.bytes().all(|byte| byte.is_ascii_hexdigit()) { return Err("Invalid project font identifier.".into()); }
        let font = fonts.iter().find(|font| font.id == id).ok_or("A title uses a missing project font.")?;
        let filename = format!("font-{id}.ttf");
        let target = work.join(&filename);
        if !target.is_file() {
            if font.data.len() > 5_600_000 { return Err("The project font is too large.".into()); }
            let bytes = base64::engine::general_purpose::STANDARD.decode(&font.data).map_err(str_error)?;
            let hash: String = Sha256::digest(&bytes)[..12].iter().map(|byte| format!("{byte:02x}")).collect();
            if hash != id || !(bytes.starts_with(b"\x00\x01\x00\x00") || bytes.starts_with(b"OTTO")) {
                return Err("The project font is damaged or unsupported.".into());
            }
            fs::write(target, bytes).map_err(str_error)?;
        }
        return Ok(filename);
    }
    let (file, windows_font, script_font) = if text.chars().any(|c| matches!(c as u32, 0x0900..=0x097f)) {
        ("font-devanagari.ttf", "Nirmala.ttf", "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf")
    } else if text.chars().any(|c| matches!(c as u32, 0x0e00..=0x0e7f)) {
        ("font-thai.ttf", "LeelawUI.ttf", "/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf")
    } else if family == Some("mono") {
        ("font-mono.ttf", "consola.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf")
    } else if family == Some("serif") {
        ("font-serif.ttf", "georgia.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf")
    } else {
        ("font.ttf", "segoeui.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
    };
    let target = work.join(file);
    if target.is_file() {
        return Ok(file.into());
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
            return Ok(file.into());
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
            InputMode::Vp8Alpha => { command.args(["-c:v", "libvpx"]); }
            InputMode::Vp9Alpha => { command.args(["-c:v", "libvpx-vp9"]); }
            InputMode::FrameSequence => { command.args(["-f", "image2", "-framerate", &fps, "-start_number", "0"]); }
            InputMode::Media => {}
        }
        command.args(["-threads", "2", "-i"]).arg(path);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoudnessReport {
    pub integrated: Option<f64>,
    pub momentary_max: Option<f64>,
    pub short_term_max: Option<f64>,
    pub true_peak: Option<f64>,
    pub samples: Vec<LoudnessSample>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoudnessSample { at: f64, momentary: Option<f64>, short_term: Option<f64> }

pub fn measure_loudness(tools: &Ffmpeg, project: &Project, range: Option<ExportRange>) -> Result<LoudnessReport> {
    use std::io::{BufRead, BufReader};
    use std::time::{Duration, Instant};

    let work = tempfile::tempdir().map_err(str_error)?;
    let graph = Graph::build(project, work.path(), range, &HashMap::new(), ExportFormat::Wav, &DeliveryExtras::default(), None)?;
    let script = format!("{};\n[aout]ebur128=peak=true[meter]", graph.filters);
    fs::write(work.path().join("loudness.ffgraph"), script).map_err(str_error)?;
    let log = work.path().join("loudness.log");
    let mut command = quiet_cmd(&tools.ffmpeg);
    command.args(["-nostdin", "-nostats", "-v", "info", "-filter_complex_threads", "2"]);
    append_inputs(&mut command, &graph, project.fps);
    let mut child = command.args(["-filter_complex_script", "loudness.ffgraph", "-map", "[meter]", "-f", "null", "-"])
        .current_dir(work.path()).stdout(Stdio::null()).stderr(fs::File::create(&log).map_err(str_error)?)
        .spawn().map_err(missing_tool)?;
    let deadline = Instant::now() + Duration::from_secs(240);
    loop {
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Loudness analysis timed out. Try a shorter timeline range.".into());
        }
        match child.try_wait() {
            Ok(Some(status)) if status.success() => break,
            Ok(Some(_)) => { return Err(error_tail(&fs::read(&log).unwrap_or_default())); }
            Ok(None) => std::thread::sleep(Duration::from_millis(80)),
            Err(error) => { let _ = child.kill(); let _ = child.wait(); return Err(str_error(error)); }
        }
    }
    let mut result = LoudnessReport { integrated: None, momentary_max: None, short_term_max: None, true_peak: None, samples: Vec::new() };
    let sample_step = (graph.duration / 1800.0).max(0.1);
    let mut next_sample = 0.0;
    let origin = range.map_or(0.0, |range| range.start);
    let values = BufReader::new(fs::File::open(log).map_err(str_error)?).lines();
    for line in values.map_while(std::result::Result::ok) {
        let value = |field| line.split_once(field)?.1.split_whitespace().next()?.parse::<f64>().ok().filter(|v| v.is_finite());
        if line.contains("TARGET:") {
            let momentary = value(" M:").filter(|v| *v > -120.0);
            let short_term = value(" S:").filter(|v| *v > -120.0);
            if let Some(v) = momentary {
                result.momentary_max = Some(result.momentary_max.map_or(v, |peak| peak.max(v)));
            }
            if let Some(v) = short_term {
                result.short_term_max = Some(result.short_term_max.map_or(v, |peak| peak.max(v)));
            }
            if let Some(at) = value("] t:").filter(|at| *at + 0.002 >= next_sample) {
                result.samples.push(LoudnessSample { at: origin + at, momentary, short_term });
                next_sample += sample_step;
            }
        } else if line.trim_start().starts_with("I:") {
            result.integrated = value("I:").filter(|v| *v > -70.0);
        } else if line.trim_start().starts_with("Peak:") {
            result.true_peak = value("Peak:");
        }
    }
    Ok(result)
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
    export_with_candidates(tools, project, output, quality, range, title_frames, stop, overwrite, options, None, report)
}

#[cfg(test)]
pub(crate) fn export_after_failed_hardware(
    tools: &Ffmpeg, project: &Project, output: &Path, fallback: &'static str,
) -> Result<String> {
    // Exercise the real FFmpeg error and retry path, independent of its NVENC build.
    export_with_candidates(tools, project, output, "fast", None, &HashMap::new(),
        &std::sync::atomic::AtomicBool::new(false), false, ExportOptions::default(),
        Some(vec!["h264_nvenc", fallback]), |_| {})
}

fn export_with_candidates(
    tools: &Ffmpeg,
    project: &Project,
    output: &Path,
    quality: &str,
    range: Option<ExportRange>,
    title_frames: &HashMap<usize, PreparedTitle>,
    stop: &std::sync::atomic::AtomicBool,
    overwrite: bool,
    options: ExportOptions,
    candidates: Option<Vec<&'static str>>,
    report: impl Fn(f64),
) -> Result<String> {
    use std::io::{BufRead, BufReader};
    use std::sync::{atomic::Ordering, mpsc};
    use std::time::Duration;

    let format = options.format;
    format.validate_bitrate(options.bitrate)?;
    if options.extras.embedded_subtitles && options.extras.broadcast_captions && format.extension() != "mov" {
        return Err("Choose a MOV format for CEA-608 closed captions.".into());
    }
    if options.extras.embedded_subtitles && options.extras.broadcast708 && format != ExportFormat::H264 {
        return Err("Choose MP4 (H.264) for CEA-708 closed captions.".into());
    }
    let folder = output.parent().ok_or("Choose an output directory.")?;
    check_export_space(output, range.map_or_else(|| project.duration(), |range| range.end - range.start), quality, &options)?;
    if project.assets.iter().any(|a| {
        a.path == output
            || fs::canonicalize(&a.path)
                .ok()
                .zip(fs::canonicalize(output).ok())
                .is_some_and(|(a, b)| a == b)
    }) {
        return Err("Choose a different file name to preserve your source media.".into());
    }
    let captions708 = if options.extras.embedded_subtitles && options.extras.broadcast708 {
        cea708::Captions::new(caption_render_intervals(project, range), project.fps)?
    } else { None };
    let mut encoders = match candidates.as_ref() {
        Some(override_list) => override_list.clone(),
        None => tools.available_encoders(format.encoders(options.legacy_fallback))?,
    };
    if captions708.is_some() {
        // The caption clock follows display order with no inter-frame reordering.
        encoders.retain(|codec| matches!(*codec, "libx264" | "libopenh264"));
    }
    if encoders.is_empty() {
        return Err(format!("The installed FFmpeg has no available encoder for {} with these settings.", format.label()));
    }
    let work = tempfile::tempdir().map_err(str_error)?;
    check_disk_space(work.path(), 1_048_576)?;
    let graph = Graph::build(project, work.path(), range, title_frames, format, &options.extras, options.stem.as_ref())?;
    let limit = options.extras.max_size_bytes;
    let surround = options.extras.surround && format.supports_surround() && options.stem.is_none();
    let starting_bitrate = limit.map(|bytes| size_budget_bitrate(format, bytes, graph.duration, surround)).transpose()?.or(options.bitrate);
    let metadata = format.video() && metadata_file(project, range, &options.extras, &work.path().join("output.ffmetadata"))?;
    let broadcast = options.extras.broadcast_captions;
    let (subtitle_format, subtitle_file) = if broadcast { ("scc", "subtitles.scc") } else { ("srt", "subtitles.srt") };
    let subtitles = options.extras.embedded_subtitles && !options.extras.broadcast708 && format.video() &&
        write_subtitle_track(project, range, &work.path().join(subtitle_file), broadcast)?;
    fs::write(work.path().join("timeline.ffgraph"), &graph.filters).map_err(str_error)?;
    let frames = if format.sequence() {
        if output.exists() { return Err("Choose a new folder name for the PNG sequence.".into()); }
        Some(tempfile::Builder::new().prefix("cutlane-frames-").tempdir_in(folder).map_err(str_error)?)
    } else { None };
    let pending = if frames.is_none() {
        Some(tempfile::Builder::new().suffix(&format!(".{}", format.extension()))
            .tempfile_in(folder).map_err(str_error)?.into_temp_path())
    } else { None };
    let output_path = match (&frames, &pending) {
        (Some(directory), _) => directory.path().join("frame-%08d.png"),
        (_, Some(file)) => file.to_path_buf(),
        _ => unreachable!(),
    };
    let uncaptioned = work.path().join("video-without-caption-data.mp4");
    let render_path = if captions708.is_some() { &uncaptioned } else { &output_path };
    let mut errors = Vec::new();
    let mut size_error = None;
    let mut published_progress = 0.0_f64;
    'encoders: for codec in encoders {
        let mut bitrate = starting_bitrate;
        for attempt in 0..3 {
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
            let additional_input = graph.inputs.len();
            if metadata { command.args(["-f", "ffmetadata", "-i", "output.ffmetadata"]); }
            if subtitles { command.args(["-f", subtitle_format, "-i", subtitle_file]); }
            if metadata {
                let index = additional_input.to_string();
                command.args(["-map_metadata", &index, "-map_chapters", &index]);
            }
            if subtitles {
                let mapping = format!("{}:s:0", additional_input + usize::from(metadata));
                let codec = if broadcast { "copy" } else if matches!(format, ExportFormat::Webm | ExportFormat::Webmalpha) { "webvtt" } else { "mov_text" };
                command.args(["-map", &mapping, "-c:s", codec]);
            }
            command.args([
                "-filter_complex_script", "timeline.ffgraph",
                "-t", &format!("{:.6}", graph.duration),
                "-threads", "4",
            ]);
            format.configure(&mut command, codec, quality, bitrate, surround);
            if captions708.is_some() {
                command.args(["-bf", "0"]);
                if codec == "libx264" { command.args(["-a53cc", "0"]); }
            }
            if options.extras.hdr_pq { hdr_timeline::tag(&mut command, codec); }
            else if format.tags_rec709(project) {
                input_color::tag_rec709(&mut command, codec, matches!(format.extension(), "mp4" | "mov"));
            }
            #[cfg(test)]
            if candidates.is_some() && codec == "h264_nvenc" {
                // Request an out-of-range index even on a workstation with a real GPU.
                command.args(["-gpu", "2147483647"]);
            }
            command.args(["-progress", "pipe:1", "-nostats"])
                .arg(render_path)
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
                    published_progress = published_progress.max((seconds / graph.duration).clamp(0.0, 0.99));
                    report(published_progress);
                }
            };
            let _ = reader.join();
            let first_frame = frames.as_ref().map(|dir| dir.path().join("frame-00000001.png"));
            let written = fs::metadata(first_frame.as_ref().unwrap_or(render_path)).map(|m| m.len()).unwrap_or(0);
            if result?.success() && written > 0 {
                if stop.load(Ordering::Relaxed) {
                    return Err("Canceled".into());
                }
                let written = if let Some(captions) = &captions708 {
                    captions.mux(tools, &uncaptioned, &output_path, work.path(), project.fps, stop)?;
                    fs::metadata(&output_path).map_err(str_error)?.len()
                } else { written };
                if let (Some(limit), Some(rate)) = (limit, bitrate) {
                    if written > limit {
                        size_error = Some(format!("Could not fit the complete video under {:.2} MB. Try a smaller resolution or a higher size limit.", limit as f64 / 1_000_000.0));
                        let next_rate = (rate as f64 * limit as f64 / written as f64 * 0.9).floor().max(100.0) as u32;
                        if attempt < 2 && next_rate < rate {
                            bitrate = Some(next_rate);
                            continue;
                        }
                        continue 'encoders;
                    }
                }
                if let Some(frames) = frames {
                    fs::create_dir(output).map_err(str_error)?;
                    let mut installed = Vec::new();
                    let install = (|| -> Result<()> {
                        for entry in fs::read_dir(frames.path()).map_err(str_error)? {
                            let entry = entry.map_err(str_error)?;
                            let path = output.join(entry.file_name());
                            let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&path).map_err(str_error)?;
                            installed.push(path);
                            std::io::copy(&mut fs::File::open(entry.path()).map_err(str_error)?, &mut file).map_err(str_error)?;
                        }
                        Ok(())
                    })();
                    if install.is_err() {
                        for path in installed { let _ = fs::remove_file(path); }
                        let _ = fs::remove_dir(output);
                    }
                    install?;
                } else if let Some(pending) = pending {
                    if overwrite { pending.persist(output).map_err(str_error)?; }
                    else { pending.persist_noclobber(output).map_err(str_error)?; }
                }
                return Ok(if codec == "mpeg4" { "MP4 (MPEG-4 Part 2)".to_owned() }
                    else { format!("{} · {codec}", format.label()) });
            }
            let detail = error_tail(&fs::read(work.path().join("render.log")).unwrap_or_default());
            errors.push(if detail.is_empty() { format!("{codec} did not produce an output file.") }
                else { format!("{codec}: {detail}") });
            continue 'encoders;
        }
    }
    Err(size_error.unwrap_or_else(|| if errors.is_empty() {
        format!("FFmpeg has no available encoder for {}.", format.label())
    } else {
        errors.join("\n\n")
    }))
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
    let graph = Graph::build(project, work.path(), Some(ExportRange { start, end }), &HashMap::new(), ExportFormat::Png, &DeliveryExtras::default(), None)?;
    fs::write(work.path().join("still.ffgraph"), &graph.filters).map_err(str_error)?;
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
