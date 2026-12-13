#[allow(dead_code)]
#[path = "../../src-tauri/src/media.rs"]
mod media;
#[allow(dead_code)]
#[path = "../../src-tauri/src/project_file.rs"]
mod project_file;
mod resume;

use media::{DeliveryExtras, ExportFormat, ExportOptions, ExportRange, Ffmpeg};
use serde::Deserialize;
use std::collections::HashMap;
use std::ffi::OsString;
use std::fs;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

type Result<T> = std::result::Result<T, String>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct RenderJob {
    project: PathBuf,
    output: PathBuf,
    timeline: Option<String>,
    format: Option<ExportFormat>,
    quality: Option<String>,
    range: Option<ExportRange>,
    bitrate: Option<u32>,
    #[serde(default)]
    slots: HashMap<String, PathBuf>,
    #[serde(default)]
    texts: HashMap<String, String>,
    #[serde(default)]
    extras: DeliveryExtras,
    #[serde(default)]
    overwrite: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Batch {
    jobs: Vec<RenderJob>,
}

fn apply_template_variant(tools: &Ffmpeg, project: &mut media::Project, base: &Path,
    slots: HashMap<String, PathBuf>, texts: HashMap<String, String>) -> Result<()> {
    if slots.is_empty() && texts.is_empty() { return Ok(()); }
    let cache = tempfile::tempdir().map_err(media::str_error)?;
    for (label, path) in slots {
        let mut matches = project.clips.iter_mut().filter(|clip|
            clip.template_slot.as_ref().is_some_and(|slot| slot.name == label || clip.id == label));
        let clip = matches.next().ok_or_else(|| format!("Footage slot {label:?} does not exist."))?;
        if matches.next().is_some() { return Err(format!("More than one footage slot is named {label:?}. Specify a clip ID.")); }
        let asset = tools.probe(&base.join(path), uuid::Uuid::new_v4().to_string(), cache.path())?;
        if !matches!(asset.kind.as_str(), "video" | "image") { return Err(format!("Footage slot {label:?} needs video or an image.")); }
        let speed = if asset.kind == "image" { 1.0 } else { clip.rate.min(asset.duration / clip.length) };
        if !speed.is_finite() || speed < 0.1 { return Err(format!("Source media for {label:?} is too short.")); }
        clip.asset_id = Some(asset.id.clone());
        clip.source = 0.0;
        clip.rate = speed;
        project.assets.push(asset);
    }
    for (label, content) in texts {
        if content.chars().count() > 1000 { return Err(format!("Text for {label:?} exceeds 1,000 characters.")); }
        let mut matches = project.clips.iter_mut().filter(|clip| clip.text.is_some() && (clip.label == label || clip.id == label));
        let clip = matches.next().ok_or_else(|| format!("Title or caption {label:?} does not exist."))?;
        if matches.next().is_some() { return Err(format!("More than one title or caption is named {label:?}. Specify a clip ID.")); }
        clip.text = Some(content);
        clip.word_timing = None;
    }
    if let Some(clip) = project.clips.iter().find(|clip| clip.template_slot.is_some() && clip.asset_id.is_none()) {
        return Err(format!("Fill the template slot {:?} before rendering this variant.", clip.label));
    }
    Ok(())
}

fn render(tools: &Ffmpeg, job: RenderJob, base: &Path) -> Result<()> {
    let source = base.join(job.project);
    let destination = base.join(job.output);
    let mut project = project_file::read(&source)?.project;
    if let Some(timeline) = job.timeline {
        let index = project.sequences.iter().position(|item| item.id == timeline || item.name == timeline)
            .ok_or_else(|| format!("Timeline {timeline:?} was not found in {}.", source.display()))?;
        let item = project.sequences.swap_remove(index);
        if let Some(canvas) = item.canvas {
            project.width = canvas.width;
            project.height = canvas.height;
        }
        project.tracks = item.tracks;
        project.clips = item.clips;
        project.markers = item.markers;
        project.range_in = item.range_in;
        project.range_out = item.range_out;
    }
    apply_template_variant(tools, &mut project, base, job.slots, job.texts)?;
    let format = match job.format {
        Some(format) => format,
        None => match destination.extension().and_then(|part| part.to_str()).unwrap_or_default().to_ascii_lowercase().as_str() {
            "mp4" => ExportFormat::H264,
            "webm" => ExportFormat::Webm,
            "mov" => ExportFormat::Prores,
            "gif" => ExportFormat::Gif,
            "apng" => ExportFormat::Apng,
            "webp" => ExportFormat::Webp,
            "png" => ExportFormat::Png,
            "jpg" => ExportFormat::Jpg,
            "wav" => ExportFormat::Wav,
            "mp3" => ExportFormat::Mp3,
            _ => return Err("Choose a supported output extension or set the format explicitly.".into()),
        },
    };
    if !format.sequence() && !destination.extension().and_then(|part| part.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case(format.extension()))
    {
        return Err(format!("{} output needs the .{} extension.", format.label(), format.extension()));
    }
    if destination.exists() && !job.overwrite {
        return Err(format!("{} already exists. Choose another path or enable overwrite.", destination.display()));
    }
    if format.picture() && !media::title_frame_plan_for_native_export(&project, job.range, format.video() && job.extras.embedded_subtitles).is_empty() {
        return Err("This timeline uses browser-rendered titles or effects. Export it from the Cutlane desktop app.".into());
    }
    let quality = job.quality.as_deref().unwrap_or("balanced");
    if !matches!(quality, "fast" | "balanced" | "high") {
        return Err("Quality must be fast, balanced or high.".into());
    }
    let settings = ExportOptions { format, bitrate: job.bitrate, extras: job.extras, ..ExportOptions::default() };
    let progress = std::cell::Cell::new(0);
    let codec = media::export_with_options(tools, &project, &destination, quality, job.range, &HashMap::new(),
        &AtomicBool::new(false), job.overwrite, settings, |fraction| {
            let step = (fraction * 10.0) as u8;
            if step > progress.get() { eprintln!("{}% {}", step * 10, destination.display()); progress.set(step); }
        })?;
    println!("{} · {codec}", destination.display());
    Ok(())
}

const USAGE: &str = "cutlane-render render <project.cutlane> <output>\ncutlane-render resume <project.cutlane> <output.mp4> <chunk-seconds>\ncutlane-render batch <jobs.json>";

fn run() -> Result<()> {
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    let directory = std::env::current_dir().map_err(media::str_error)?;
    let tools = Ffmpeg::locate(None);
    match args.as_slice() {
        [mode, project, output] if mode == "render" => render(&tools, RenderJob {
            project: project.into(), output: output.into(), timeline: None, format: None, quality: None,
            range: None, bitrate: None, slots: HashMap::new(), texts: HashMap::new(),
            extras: DeliveryExtras::default(), overwrite: false,
        }, &directory),
        [mode, project, output, seconds] if mode == "resume" => {
            let seconds = seconds.to_str().and_then(|value| value.parse().ok()).ok_or("Enter a chunk size in seconds.")?;
            resume::render(&tools, &directory.join(project), &directory.join(output), seconds)
        }
        [mode, path] if mode == "batch" => {
            let path = directory.join(path);
            let file = fs::File::open(&path).map_err(media::str_error)?;
            let batch: Batch = serde_json::from_reader(BufReader::new(file)).map_err(media::str_error)?;
            let base = path.parent().ok_or("Invalid batch path.")?;
            if batch.jobs.is_empty() { return Err("The manifest has no render jobs.".into()); }
            let mut failures = 0;
            for (index, job) in batch.jobs.into_iter().enumerate() {
                if let Err(error) = render(&tools, job, base) {
                    eprintln!("Job {} · {error}", index + 1);
                    failures += 1;
                }
            }
            if failures > 0 { return Err(format!("{failures} render jobs failed.")); }
            Ok(())
        }
        [arg] if arg == "--help" || arg == "-h" => { println!("{USAGE}"); Ok(()) }
        [arg] if arg == "--version" => { println!("cutlane-render {}", env!("CARGO_PKG_VERSION")); Ok(()) }
        _ => Err(USAGE.into()),
    }
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
