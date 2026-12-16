#[allow(dead_code)]
#[path = "../src/media.rs"]
mod media;

use media::{export_project, Ffmpeg, Project};
use serde_json::{json, Value};
use std::{path::Path, sync::atomic::AtomicBool};

fn clip(id: &str, track: &str, asset: &str, start: f64, length: f64) -> Value {
    json!({
        "id":id,"trackId":track,"assetId":asset,"label":id,"start":start,"source":0,
        "length":length,"rate":1,"x":0,"y":0,"scale":100,"rotation":0,"opacity":100,
        "volume":85,"fit":"cover","look":"none","effects":[],"fadeIn":0,"fadeOut":0,
        "keys":[],"color":"#FFFFFF","fontSize":7
    })
}

fn track(id: &str, kind: &str) -> Value {
    json!({"id":id,"kind":kind,"name":id,"muted":false,"hidden":false,"locked":false})
}

#[test]
fn large_projects_have_no_fixed_media_track_or_clip_limit() {
    let tracks = (0..100)
        .map(|i| track(&i.to_string(), "video"))
        .collect::<Vec<_>>();
    let clips = (0..600)
        .map(|i| clip(&i.to_string(), &(i % 100).to_string(), "1", i as f64, 1.))
        .collect::<Vec<_>>();
    let assets = (0..1100).map(|i| json!({
        "id":i.to_string(),"name":format!("{i}.png"),"path":format!("{i}.png"),"kind":"image",
        "width":320,"height":240,"duration":4,"audio":false
    })).collect::<Vec<_>>();
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Large timeline","width":1920,"height":1080,"fps":30,
        "tracks":tracks,"assets":assets,"clips":clips
    }))
    .unwrap();
    project.validate().unwrap();
    let reopened: Project = serde_json::from_slice(&serde_json::to_vec(&project).unwrap()).unwrap();
    assert_eq!(
        (
            reopened.assets.len(),
            reopened.tracks.len(),
            reopened.clips.len()
        ),
        (1100, 100, 600)
    );
}

#[test]
fn room_reduction_preserves_trim_and_stereo_while_attenuating_multiple_reflections() {
    let directory = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let raw = directory.path().join("room.raw");
    let original = directory.path().join("room.wav");
    let restored = directory.path().join("restored.wav");
    let frames = 72_000;
    let reflections = [(0, 1.0), (85, 0.37), (132, 0.30), (171, 0.24), (216, 0.16), (280, 0.11)];
    let samples: Vec<_> = (0..frames).map(|frame| {
        let time = frame as f32 / 48_000.0 - 0.25;
        let phrase = |t: f32| if (0.0..0.065).contains(&t) {
            (std::f32::consts::PI * t / 0.065).sin() *
                ((std::f32::consts::TAU * 440.0 * t).sin() + 0.5 * (std::f32::consts::TAU * 960.0 * t).sin()) * 0.35
        } else { 0.0 };
        reflections.iter().map(|(delay, level)| phrase(time - *delay as f32 / 1000.0) * level).sum::<f32>()
    }).collect();
    let stereo: Vec<_> = samples.iter().flat_map(|sample| [*sample, sample * 0.5].into_iter().flat_map(f32::to_le_bytes)).collect();
    std::fs::write(&raw, stereo).unwrap();
    assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "f32le", "-ar", "48000", "-ac", "2", "-i"])
        .arg(&raw).args(["-c:a", "pcm_s16le"]).arg(&original).status().unwrap().success());
    let source = tools.probe(&original, "room".into(), directory.path()).unwrap();
    let result = media::room_reduction::reduce_room(&tools, &source, 0.15, 0.9, 85, 700, &restored, directory.path()).unwrap();
    assert!((result.duration - 0.9).abs() < 0.0001);
    let output = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&restored)
        .args(["-f", "f32le", "pipe:1"]).output().unwrap();
    assert!(output.status.success());
    let pcm: Vec<_> = output.stdout.chunks_exact(4).map(|sample| f32::from_le_bytes(sample.try_into().unwrap())).collect();
    assert_eq!(pcm.len(), 43_200 * 2);
    let energy = |start: usize, stop: usize, channel: usize| {
        pcm[start * 2 + channel..stop * 2].iter().step_by(2).map(|sample| sample.powi(2)).sum::<f32>()
    };
    let original_energy = |start: usize, stop: usize| samples[start + 7200..stop + 7200].iter().map(|s| s.powi(2)).sum::<f32>();
    let direct = energy(4800, 7800, 0) / original_energy(4800, 7800);
    let tail = energy(8800, 22_000, 0) / original_energy(8800, 22_000);
    assert!(direct > 0.75 && tail < 0.42, "direct energy ratio {direct:.3}, tail ratio {tail:.3}");
    assert!((energy(4800, 7800, 1) / energy(4800, 7800, 0) - 0.25).abs() < 0.001);
}

#[test]
fn top_track_and_wipe_render_in_export() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make_media = |name: &str, args: &[&str]| {
        let file = work.path().join(name);
        let status = media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-y"])
            .args(args)
            .arg(&file)
            .status()
            .unwrap();
        assert!(status.success());
        tools.probe(&file, name.to_owned(), work.path()).unwrap()
    };
    let assets = [
        make_media(
            "red.png",
            &[
                "-f",
                "lavfi",
                "-i",
                "color=red:s=320x240",
                "-frames:v",
                "1",
                "-threads",
                "1",
            ],
        ),
        make_media(
            "blue.png",
            &[
                "-f",
                "lavfi",
                "-i",
                "color=blue:s=320x240",
                "-frames:v",
                "1",
                "-threads",
                "1",
            ],
        ),
        make_media(
            "sample.mp4",
            &[
                "-f",
                "lavfi",
                "-i",
                "testsrc2=s=320x240:r=30:d=3",
                "-c:v",
                "mpeg4",
                "-threads",
                "1",
            ],
        ),
        make_media(
            "audio.wav",
            &["-f", "lavfi", "-i", "sine=d=2", "-c:a", "pcm_s16le"],
        ),
    ];
    let mut incoming = clip("incoming", "front", "blue.png", 1.5, 2.);
    incoming["transition"] = json!({"from":"outgoing","kind":"wipe","duration":0.5});
    incoming["keys"] =
        json!([{"at":0.5,"rotation":0},{"at":1.5,"rotation":5},{"at":1.7,"opacity":90}]);
    let clips = [
        clip("outgoing", "front", "red.png", 0., 2.),
        incoming,
        clip("background", "back", "sample.mp4", 0., 3.),
        clip("sound", "audio", "audio.wav", 0., 2.),
    ];
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Layers","width":320,"height":240,"fps":30,
        "assets":assets,"tracks":[track("front","video"),track("back","video"),track("audio","audio")],
        "clips":clips
    })).unwrap();
    let output = work.path().join("timeline.mp4");
    export_project(
        &tools,
        &project,
        &output,
        "fast",
        None,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    let rendered = tools.probe(&output, "out".to_owned(), work.path()).unwrap();
    assert_eq!(
        (rendered.width, rendered.height, rendered.audio),
        (320, 240, true)
    );
    let first = frame(&tools, "0.4", &output);
    let pixel = 3 * (120 * 320 + 40);
    assert!(first[pixel] > 215 && first[pixel + 2] < 28);
    let wipe = frame(&tools, "1.75", &output);
    let left = 3 * (120 * 320 + 70);
    let right = 3 * (120 * 320 + 245);
    assert!(wipe[left + 2] > 195 && wipe[right] > 195);
}

fn frame(tools: &Ffmpeg, time: &str, path: &Path) -> Vec<u8> {
    let pixels = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-ss", time, "-i"])
        .arg(path)
        .args([
            "-frames:v",
            "1",
            "-threads",
            "1",
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "pipe:1",
        ])
        .output()
        .unwrap();
    assert!(pixels.status.success());
    pixels.stdout
}

#[test]
fn masks_animate_and_export_within_marked_range() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make = |name: &str, filter: &str, video: bool| {
        let path = work.path().join(name);
        let mut cmd = media::quiet_cmd(&tools.ffmpeg);
        cmd.args([
            "-v", "error", "-y", "-f", "lavfi", "-i", filter, "-threads", "1",
        ]);
        cmd.args(if video {
            ["-c:v", "mpeg4"]
        } else {
            ["-frames:v", "1"]
        });
        assert!(cmd.arg(&path).status().unwrap().success());
        tools.probe(&path, name.into(), work.path()).unwrap()
    };
    let assets = [
        make("front.mp4", "color=blue:s=320x240:d=3:r=24", true),
        make("back.png", "color=red:s=320x240", false),
    ];
    fn mask(id: &str, shape: &str, op: &str, width: f64) -> Value {
        json!({"id":id,"shape":shape,"operation":op,"enabled":true,"inverted":false,
              "x":50,"y":50,"width":width,"height":50,"rotation":0,"feather":8,
              "expansion":0,"rounding":0,"opacity":100,"keys":[]})
    }
    let mut circle = mask("circle", "circle", "intersect", 75.);
    circle["interpolation"] = json!("smooth");
    circle["keys"] = json!([
      {"at":0,"x":50,"y":50,"width":75,"height":50,"rotation":0,"feather":8,"expansion":0,"rounding":0,"opacity":100},
      {"at":2,"x":75,"y":50,"width":75,"height":50,"rotation":0,"feather":8,"expansion":0,"rounding":0,"opacity":100}
    ]);
    let mut square = mask("square", "square", "subtract", 18.);
    square["rotation"] = json!(15);
    let mut front = clip("masked", "front", "front.mp4", 0., 3.);
    front["masks"] = json!([circle, square]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Masks","width":320,"height":240,"fps":24,"assets":assets,
        "tracks":[track("front","video"),track("back","video")],
        "clips":[front,clip("background","back","back.png",0.,3.)],
        "rangeIn":1,"rangeOut":2,"markers":[{"id":"m","name":"Edit","at":1,"color":"#D8BC80"}]
    }))
    .unwrap();
    let roundtrip: Project =
        serde_json::from_slice(&serde_json::to_vec(&project).unwrap()).unwrap();
    assert_eq!(roundtrip.range_in, Some(1.));
    assert_eq!(roundtrip.markers[0].name, "Edit");
    assert_eq!(roundtrip.clips[0].masks.len(), 2);
    let output = work.path().join("range.mp4");
    export_project(
        &tools,
        &roundtrip,
        &output,
        "fast",
        Some(media::ExportRange { start: 1., end: 2. }),
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    let rendered = tools.probe(&output, "result".into(), work.path()).unwrap();
    assert!((rendered.duration - 1.).abs() < 0.06);
    let pixels = frame(&tools, "0.125", &output);
    let hole = (120 * 320 + 160) * 3;
    let off = (120 * 320 + 25) * 3;
    let inside = (120 * 320 + 225) * 3;
    assert!(pixels[hole] > 205 && pixels[hole + 2] < 40);
    assert!(pixels[off] > 205 && pixels[off + 2] < 40);
    assert!(pixels[inside + 2] > 205 && pixels[inside] < 40);
}

#[test]
fn trimmed_compound_exports_custom_mask_and_layer_effect_order() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make = |name: &str, source: &str, options: &[&str]| {
        let path = work.path().join(name);
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-y", "-f", "lavfi", "-i", source])
            .args(options)
            .arg(&path)
            .status()
            .unwrap()
            .success());
        tools.probe(&path, name.into(), work.path()).unwrap()
    };
    let assets = [
        make(
            "red.png",
            "color=red:s=320x240",
            &["-frames:v", "1", "-threads", "1"],
        ),
        make(
            "blue.png",
            "color=blue:s=320x240",
            &["-frames:v", "1", "-threads", "1"],
        ),
        make("tone.wav", "sine=d=2", &["-c:a", "pcm_s16le"]),
    ];
    let mut front = clip("front", "inside", "blue.png", 0., 2.);
    front["masks"] = json!([{
      "id":"polygon","shape":"custom","points":[[-1,-1],[1,-1],[1,1],[0,0],[-1,1]],
      "operation":"intersect","enabled":true,"inverted":false,"x":50,"y":50,
      "width":60,"height":60,"rotation":0,"feather":1,"expansion":0,"rounding":0,"opacity":100
    }]);
    let mut compound = clip("group", "group-track", "", 0.25, 0.75);
    compound["source"] = json!(0.75);
    compound["compound"] = json!({
      "duration":2,"tracks":[track("inside","video"),track("sound","audio")],
      "clips":[front,clip("tone","sound","tone.wav",0.,2.)]
    });
    let mut effect = clip("look", "effects", "", 0.25, 0.75);
    effect["effects"] = json!(["noir"]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Compound","width":320,"height":240,"fps":24,
        "tracks":[track("group-track","video"),track("effects","effect"),track("background","video")],
        "clips":[compound,effect,clip("base","background","red.png",0.,1.5)],"assets":assets
    })).unwrap();
    let reopened: Project = serde_json::from_slice(&serde_json::to_vec(&project).unwrap()).unwrap();
    let output = work.path().join("compound.mp4");
    export_project(
        &tools,
        &reopened,
        &output,
        "fast",
        None,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();

    let sample = |at: &str, x: usize, y: usize| {
        let rgb = frame(&tools, at, &output);
        let index = (y * 320 + x) * 3;
        [rgb[index], rgb[index + 1], rgb[index + 2]]
    };
    let [r, g, b] = sample("0.5", 160, 90);
    assert!(b > 205 && r < 35 && g < 35, "inside polygon: {r}, {g}, {b}");
    let [r, g, b] = sample("0.5", 160, 175);
    assert!(
        r.abs_diff(g) < 10 && r.abs_diff(b) < 10,
        "cutout shows graded base: {r}, {g}, {b}"
    );
    let [r, g, b] = sample("1.25", 160, 90);
    assert!(
        r > 205 && g < 35 && b < 35,
        "outside compound span: {r}, {g}, {b}"
    );

    let audio = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-i"])
        .arg(&output)
        .args(["-vn", "-ac", "1", "-ar", "48000", "-f", "s16le", "pipe:1"])
        .output()
        .unwrap();
    assert!(audio.status.success());
    let samples: Vec<_> = audio
        .stdout
        .chunks_exact(2)
        .map(|pair| i16::from_le_bytes([pair[0], pair[1]]).unsigned_abs())
        .collect();
    assert!(samples[0..8000].iter().all(|amp| *amp < 20));
    assert!(samples[20_000..35_000].iter().any(|amp| *amp > 1000));
    assert!(samples[55_000..65_000].iter().all(|amp| *amp < 20));
}

#[test]
fn compound_grade_is_isolated_and_still_export_uses_the_active_sequence() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make = |name: &str, color: &str| {
        let path = work.path().join(name);
        let status = media::quiet_cmd(&tools.ffmpeg)
            .args([
                "-v",
                "error",
                "-y",
                "-f",
                "lavfi",
                "-i",
                &format!("color={color}:s=320x240"),
                "-frames:v",
                "1",
                "-threads",
                "1",
            ])
            .arg(&path)
            .status()
            .unwrap();
        assert!(status.success());
        tools.probe(&path, name.into(), work.path()).unwrap()
    };
    let red = make("red.png", "red");
    let blue = make("blue.png", "blue");
    let hidden_title = clip("animated title", "titles", "", 0.0, 1.0);
    let mut title = hidden_title;
    title["text"] = json!("Hello");
    title["scale"] = json!(80);
    title["x"] = json!(160);
    title["keys"] = json!([{"at":0.5,"scale":100,"opacity":100}]);
    let mut actor = clip("actor", "inside", "blue.png", 0.0, 1.0);
    actor["scale"] = json!(45);
    let mut group = clip("compound", "group", "", 0.0, 1.0);
    group["compound"] = json!({"duration":1,"tracks":[track("inside","video")],"clips":[actor],"markers":[{"id":"m","at":0,"name":"Beat","color":"#CCCCCC"}]});
    group["grades"] = json!([{
        "id":"desaturate","enabled":true,"lift":[0,0,0],"gamma":[1,1,1],"gain":[1,1,1],"exposure":0,"saturation":0,"hue":11,
        "curves":{"all":[[0.25,0.3]],"red":[],"green":[],"blue":[]}
    }]);
    let original = json!({
        "version":1,"name":"Grading","width":320,"height":240,"fps":24,"assets":[red,blue],
        "tracks":[track("titles","text"),track("group","video"),track("plate","video")],
        "clips":[title,group,clip("background","plate","red.png",0.0,1.0)],
        "sequences":[{"id":"cut2","name":"Second cut","tracks":[track("video","video")],"clips":[clip("alternate","video","blue.png",0.0,1.0)]}]
    });
    let project: Project = serde_json::from_value(original).unwrap();
    let reopened: Project = serde_json::from_slice(&serde_json::to_vec(&project).unwrap()).unwrap();
    assert_eq!(reopened.sequences[0].name, "Second cut");
    assert_eq!(
        reopened.clips[1].compound.as_ref().unwrap().markers[0].name,
        "Beat"
    );
    let still = work.path().join("grade.png");
    media::export_still(&tools, &reopened, &still, 0.5).unwrap();
    let rgb = frame(&tools, "0", &still);
    let center = (120 * 320 + 160) * 3;
    let side = (120 * 320 + 30) * 3;
    assert!(
        rgb[center] > 15
            && rgb[center].abs_diff(rgb[center + 1]) < 10
            && rgb[center].abs_diff(rgb[center + 2]) < 10,
        "compound center was {:?}",
        &rgb[center..center + 3]
    );
    assert!(
        rgb[side] > 210 && rgb[side + 1] < 30 && rgb[side + 2] < 30,
        "grade spilled onto a lower layer"
    );
}

#[test]
fn centered_transitions_keep_clip_boundaries_and_blend_across_both_sides() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let assets: Vec<_> = ["red", "blue", "green"]
        .into_iter()
        .map(|color| {
            let path = work.path().join(format!("{color}.png"));
            assert!(media::quiet_cmd(&tools.ffmpeg)
                .args(["-v", "error", "-y", "-f", "lavfi", "-i"])
                .arg(format!("color={color}:s=320x240"))
                .args(["-frames:v", "1", "-threads", "1"])
                .arg(&path)
                .status()
                .unwrap()
                .success());
            tools.probe(&path, color.into(), work.path()).unwrap()
        })
        .collect();
    let red = clip("red", "video", "red", 0., 1.);
    let mut blue = clip("blue", "video", "blue", 1., 1.);
    blue["transition"] =
        json!({"from":"red","kind":"dissolve","centered":true,"duration":0.4});
    let mut green = clip("green", "video", "green", 2., 1.);
    green["transition"] =
        json!({"from":"blue","kind":"wipe-left","centered":true,"duration":0.4});
    green["zoomIn"] = json!(0.4);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Shared cuts","width":320,"height":240,"fps":30,
        "assets":assets,"tracks":[track("video","video")],"clips":[red,blue,green]
    }))
    .unwrap();
    let output = work.path().join("centered.mp4");
    export_project(
        &tools,
        &project,
        &output,
        "fast",
        None,
        &AtomicBool::new(false),
        |_| {},
    )
    .unwrap();
    let render = tools.probe(&output, "render".into(), work.path()).unwrap();
    assert!((render.duration - 3.0).abs() < 0.04);

    let left = 3 * (120 * 320 + 45);
    let right = 3 * (120 * 320 + 275);
    for time in ["0.90", "1.00", "1.10"] {
        let blend = frame(&tools, time, &output);
        assert!(blend[left] > 30 && blend[left + 2] > 30, "{time}");
    }
    let wipe = frame(&tools, "2.00", &output);
    assert!(wipe[left + 2] > 180 && wipe[right + 1] > 90);
    let final_frame = frame(&tools, "2.75", &output);
    assert!(final_frame[left + 1] > 90 && final_frame[left + 2] < 25);
}

#[test]
fn chroma_key_keeps_foreground_and_reveals_lower_track() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make = |name: &str, filter: &str| {
        let path = work.path().join(format!("{name}.png"));
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-y", "-f", "lavfi", "-i", filter, "-frames:v", "1", "-threads", "1"])
            .arg(&path)
            .status()
            .unwrap()
            .success());
        tools.probe(&path, name.into(), work.path()).unwrap()
    };
    let assets = [
        make("screen", "color=lime:s=320x240,drawbox=x=180:y=0:w=140:h=240:c=red:t=fill"),
        make("plate", "color=blue:s=320x240"),
    ];
    let mut foreground = clip("green screen", "front", "screen", 0., 1.);
    foreground["chromaKey"] = json!({"color":"#00ff00","tolerance":12,"feather":5});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Chroma key","width":320,"height":240,"fps":30,
        "assets":assets,"tracks":[track("front","video"),track("back","video")],
        "clips":[foreground,clip("background","back","plate",0.,1.)]
    })).unwrap();
    let output = work.path().join("chroma.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let pixels = frame(&tools, "0.5", &output);
    let left = 3 * (120 * 320 + 70);
    let right = 3 * (120 * 320 + 245);
    assert!(pixels[left + 2] > 200 && pixels[left + 1] < 30);
    assert!(pixels[right] > 200 && pixels[right + 1] < 30);
}

#[test]
fn preset_shape_and_caption_styles_render_with_lgpl_ffmpeg() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let make_still = |name: &str, color: &str| {
        let path = work.path().join(name);
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("color={color}:s=320x240"),
                "-frames:v", "1", "-threads", "1"])
            .arg(&path).status().unwrap().success());
        tools.probe(&path, name.to_owned(), work.path()).unwrap()
    };
    let assets = [make_still("red.png", "red"), make_still("blue.png", "blue")];
    let a = clip("a", "visual", "red.png", 0., 1.);
    let mut b = clip("b", "visual", "blue.png", 1., 1.);
    b["effects"] = json!(["box-blur", "vibrance"]);
    b["transition"] = json!({"from": "a", "kind": "iris", "duration": 0.4, "centered": true});
    let mut subtitle = clip("subtitle", "caption", "unused", 0., 2.);
    subtitle["assetId"] = Value::Null;
    subtitle["y"] = json!(36);
    subtitle["text"] = json!("Caption");
    subtitle["textBox"] = json!(true);
    subtitle["textOutline"] = json!(true);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Preset render","width":320,"height":240,"fps":30,
        "assets":assets,"tracks":[track("caption","text"),track("visual","video")],
        "clips":[a,b,subtitle]
    })).unwrap();
    let output = work.path().join("preset.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let middle = frame(&tools, "1.0", &output);
    let center = 3 * (120 * 320 + 160);
    let corner = 3 * (10 * 320 + 10);
    assert!(middle[center + 2] > 170 && middle[corner] > 170,
        "The iris should reveal the incoming blue clip from the center");
}

#[test]
fn legacy_avi_and_raw_aac_get_compatible_preview_copies() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let avi = work.path().join("legacy.avi");
    let audio = work.path().join("track.aac");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240:r=24:d=1",
            "-threads", "1", "-c:v", "mpeg4"])
        .arg(&avi).status().unwrap().success());
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "sine=f=420:d=1", "-threads", "1", "-c:a", "aac"])
        .arg(&audio).status().unwrap().success());
    let legacy_video = tools.probe(&avi, "legacy".to_owned(), work.path()).unwrap();
    let avi_copy = tools.proxy(&legacy_video, work.path()).unwrap();
    assert_eq!(avi_copy.extension().and_then(|ext| ext.to_str()), Some("mp4"));
    assert!(frame(&tools, "0.25", &avi_copy)[0] > 160);
    let track = tools.probe(&audio, "raw".to_owned(), work.path()).unwrap();
    let audio_copy = tools.proxy(&track, work.path()).unwrap();
    assert_eq!(audio_copy.extension().and_then(|ext| ext.to_str()), Some("m4a"));
    let decoded = tools.probe(&audio_copy, "compatible".to_owned(), work.path()).unwrap();
    assert_eq!(decoded.kind, "audio");
    assert!((decoded.duration - track.duration).abs() < 0.15);
    assert!(avi.is_file() && audio.is_file());
}

#[test]
fn imports_and_decodes_the_common_format_matrix() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    for (extension, codec, kind) in [
        ("mp4", "mpeg4", "video"), ("mov", "mpeg4", "video"), ("mkv", "mpeg4", "video"), ("avi", "mpeg4", "video"),
        ("webm", "libvpx-vp9", "video"), ("mp3", "libmp3lame", "audio"), ("wav", "pcm_s16le", "audio"), ("aac", "aac", "audio"),
        ("png", "png", "image"), ("jpg", "mjpeg", "image"), ("webp", "libwebp", "image"), ("gif", "gif", "video"),
    ] {
        let path = work.path().join(format!("fixture.{extension}"));
        let mut ffmpeg = media::quiet_cmd(&tools.ffmpeg);
        ffmpeg.args(["-v", "error", "-f", "lavfi"]);
        if kind == "audio" {
            ffmpeg.args(["-i", "sine=frequency=550:duration=0.5", "-c:a", codec]);
        } else {
            ffmpeg.args(["-i", "testsrc2=s=320x240:r=12:d=0.5", "-c:v", codec, "-threads", "1"]);
            if kind == "image" { ffmpeg.args(["-frames:v", "1"]); }
        }
        assert!(ffmpeg.arg(&path).status().unwrap().success(), "{extension}");
        let asset = tools.probe(&path, extension.to_owned(), work.path()).unwrap();
        assert_eq!(asset.kind, kind, "{extension}");
        if kind == "audio" {
            assert!(asset.peaks.is_some(), "{extension}");
        } else {
            assert_eq!((asset.width, asset.height), (320, 240), "{extension}");
            let image = asset.proxy.as_deref().unwrap_or(&path);
            let decoded = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(image)
                .args(["-frames:v", "1", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"])
                .output().unwrap();
            assert!(decoded.status.success() && decoded.stdout.iter().any(|pixel| *pixel > 150), "{extension}");
        }
    }
}

#[test]
fn reverses_audio_and_picture_across_chunk_boundaries() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let input = work.path().join("source.mkv");
    assert!(media::quiet_cmd(&tools.ffmpeg).args([
        "-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240:r=24:d=4.5",
        "-f", "lavfi", "-i", "color=blue:s=320x240:r=24:d=4.5",
        "-f", "lavfi", "-i", r"aevalsrc=if(lt(t\,4.5)\,0.02\,0.8)*sin(2*PI*440*t):s=48000:d=9",
        "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]", "-map", "[v]", "-map", "2:a",
        "-threads", "2", "-c:v", "mpeg4", "-c:a", "pcm_s16le",
    ]).arg(&input).status().unwrap().success());
    let asset = tools.probe(&input, "source".into(), work.path()).unwrap();
    let output = work.path().join("reverse.mp4");
    let reverse = tools.reverse_range(&asset, 1.0, 7.0, &output, work.path()).unwrap();
    assert_eq!(reverse.reversed_from.unwrap().asset_id, "source");
    assert!((reverse.duration - 7.0).abs() < 0.1);
    assert!(frame(&tools, "0.1", &output)[2] > 190);
    assert!(frame(&tools, "6.7", &output)[0] > 190);
    let energy = |at| {
        let audio = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-ss", at, "-i"]).arg(&output)
            .args(["-t", "0.25", "-map", "0:a", "-f", "s16le", "pipe:1"]).output().unwrap();
        assert!(audio.status.success());
        audio.stdout.chunks_exact(2).map(|x| i16::from_le_bytes([x[0], x[1]]).unsigned_abs() as u64).sum::<u64>()
    };
    assert!(energy("0.5") > energy("6.5") * 8);
}

#[test]
fn frame_conversion_exports_optical_flow_and_inverse_telecine() {
    use media::{export_with_options, DeliveryExtras, ExportOptions, FrameConversion};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    for (name, recipe, filter, conversion) in [
        ("flow", "testsrc2=s=320x240:r=12:d=1.5", "null", FrameConversion::OpticalFlow),
        ("blend", "testsrc2=s=320x240:r=12:d=1.5", "null", FrameConversion::FrameBlend),
        ("pulldown", "testsrc2=s=320x240:r=24000/1001:d=1.5", "telecine=pattern=23", FrameConversion::InverseTelecine),
    ] {
        let input = work.path().join(format!("{name}.mkv"));
        assert!(media::quiet_cmd(&tools.ffmpeg).args([
            "-v", "error", "-f", "lavfi", "-i", recipe, "-vf", filter, "-c:v", "mpeg4", "-threads", "2",
        ]).arg(&input).status().unwrap().success());
        let asset = tools.probe(&input, name.into(), work.path()).unwrap();
        let fps = if name == "flow" { 30 } else { 24 };
        let project: Project = serde_json::from_value(json!({
            "version": 1, "name": "Frame conversion", "width": 320, "height": 240, "fps": fps,
            "assets": [asset], "tracks": [track("picture", "video")],
            "clips": [clip("moving", "picture", name, 0.0, 1.25)]
        })).unwrap();
        let output = work.path().join(format!("{name}.mp4"));
        let options = ExportOptions { extras: DeliveryExtras { frame_conversion: conversion, ..Default::default() },
            ..Default::default() };
        export_with_options(&tools, &project, &output, "fast", None, &Default::default(),
            &AtomicBool::new(false), false, options, |_| {}).unwrap();
        let rate = media::quiet_cmd(&tools.ffprobe).args(["-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=r_frame_rate", "-of", "default=nw=1:nk=1"]).arg(&output).output().unwrap();
        assert_eq!(String::from_utf8_lossy(&rate.stdout).trim(), format!("{fps}/1"));
        let peaks = ["0.1", "0.8", "1.14"].map(|at| frame(&tools, at, &output).into_iter().max());
        assert!(peaks.into_iter().all(|peak| peak.is_some_and(|value| value > 160)), "{name}: {peaks:?}");
    }
}

#[test]
fn tagged_hdr_sources_make_rec709_proxies_and_exports() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    for (name, transfer) in [("pq", "smpte2084"), ("hlg", "arib-std-b67")] {
        let input = work.path().join(format!("{name}.mkv"));
        let encoding = format!("zscale=pin=709:min=709:tin=709:p=2020:m=2020_ncl:t={transfer}:npl=100,format=yuv420p10le");
        assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:r=24:d=1",
            "-vf", &encoding, "-c:v", "ffv1", "-color_primaries", "bt2020", "-colorspace", "bt2020nc", "-color_trc", transfer, "-color_range", "tv"])
            .arg(&input).status().unwrap().success());
        let asset = tools.probe(&input, name.into(), work.path()).unwrap();
        assert_eq!(serde_json::to_value(&asset).unwrap()["inputColor"]["signal"], name);
        let hdr_export = work.path().join(format!("{name}-hdr.mp4"));
        tools.export_hdr_source(&asset, 0.125, 0.75, &hdr_export).unwrap();
        let native_hdr = tools.probe(&hdr_export, "hdr-output".into(), work.path()).unwrap();
        let native_tags = serde_json::to_value(&native_hdr).unwrap();
        assert_eq!(native_tags["inputColor"]["signal"], name);
        assert_eq!(native_tags["inputColor"]["primaries"], "bt2020");
        assert_eq!(native_tags["inputColor"]["matrix"], "bt2020nc");
        assert_eq!(native_tags["videoCodec"], "av1");
        assert!((native_hdr.duration - 0.75).abs() < 0.05);
        let stream = media::quiet_cmd(&tools.ffprobe).args(["-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=pix_fmt", "-of", "default=nk=1:nw=1"]).arg(&hdr_export).output().unwrap();
        assert_eq!(String::from_utf8_lossy(&stream.stdout).trim(), "yuv420p10le");
        let proxy = tools.proxy(&asset, work.path()).unwrap();
        let project: Project = serde_json::from_value(json!({"version":1,"name":"HDR source","width":320,"height":240,"fps":24,
            "assets":[asset],"tracks":[track("picture","video")],"clips":[clip("picture","picture",name,0.0,1.0)]})).unwrap();
        let output = work.path().join(format!("{name}.mp4"));
        export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
        for file in [proxy, output] {
            let color = tools.probe(&file, "709".into(), work.path()).unwrap();
            let tags = media::quiet_cmd(&tools.ffprobe).args(["-v", "error", "-select_streams", "v:0", "-show_entries",
                "stream=codec_name,color_space,color_transfer,color_primaries,color_range", "-of", "compact"]).arg(&file).output().unwrap();
            assert_eq!(serde_json::to_value(&color).unwrap()["inputColor"]["signal"], "rec709",
                "{} {}", file.display(), String::from_utf8_lossy(&tags.stdout));
            let rgb = frame(&tools, "0.5", &file);
            assert!(rgb.iter().any(|&sample| sample > 100));
        }
    }
}

#[test]
fn hdr_timeline_composites_hlg_pq_sdr_and_titles_at_ten_bit() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut assets = Vec::new();
    for (name, level, transfer, primaries, matrix) in [
        ("pq", 800, "smpte2084", "bt2020", "bt2020nc"),
        ("hlg", 750, "arib-std-b67", "bt2020", "bt2020nc"),
        ("sdr", 940, "bt709", "bt709", "bt709"),
    ] {
        let source = work.path().join(format!("{name}.mkv"));
        let color = format!("format=yuv420p10le,geq=lum={level}:cb=512:cr=512,setparams=color_primaries={primaries}:colorspace={matrix}:color_trc={transfer}:range=limited");
        assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i", "color=gray:s=320x240:r=24:d=1.2",
            "-vf", &color, "-c:v", "ffv1", "-color_primaries", primaries, "-colorspace", matrix,
            "-color_trc", transfer, "-color_range", "tv"]).arg(&source).status().unwrap().success());
        let asset = tools.probe(&source, name.into(), work.path()).unwrap();
        assert_eq!(serde_json::to_value(&asset).unwrap()["inputColor"]["signal"], if name == "sdr" { "rec709" } else { name });
        assets.push(asset);
    }
    let mut top = clip("sdr-overlay", "overlay", "sdr", 0.0, 1.0);
    top["scale"] = json!(25.0);
    let mut caption = clip("title", "title", "", 0.1, 1.8);
    caption["assetId"] = Value::Null;
    caption["text"] = json!("HDR");
    caption["y"] = json!(-30.0);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Mixed HDR","width":320,"height":240,"fps":24,
        "assets": assets, "tracks":[track("title","text"),track("overlay","video"),track("base","video")],
        "clips":[clip("pq","base","pq",0.0,1.0), clip("hlg","base","hlg",1.0,1.0), top, caption]
    })).unwrap();
    let output = work.path().join("composited-hdr.mp4");
    let options = ExportOptions { format: ExportFormat::Av1,
        extras: DeliveryExtras { hdr_pq: true, ..Default::default() }, ..Default::default() };
    export_with_options(&tools, &project, &output, "fast", None, &Default::default(),
        &AtomicBool::new(false), false, options, |_| {}).unwrap();
    let original = tools.probe(&output, "hdr".into(), work.path()).unwrap();
    let tags = serde_json::to_value(&original).unwrap();
    assert_eq!(tags["inputColor"]["signal"], "pq");
    assert_eq!(tags["inputColor"]["primaries"], "bt2020");
    let get_plane = |at: &str| {
        let decoded = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-ss", at, "-i"]).arg(&output)
            .args(["-frames:v","1","-pix_fmt","yuv420p10le","-f","rawvideo","-threads","1","pipe:1"]).output().unwrap();
        assert!(decoded.status.success(), "{}", media::error_tail(&decoded.stderr));
        decoded.stdout
    };
    let at = |plane: &[u8], x: usize, y: usize| {
        let i = (y * 320 + x) * 2;
        u16::from_le_bytes([plane[i], plane[i + 1]])
    };
    let frame = get_plane("0.5");
    let highlights = at(&frame, 20, 20);
    let overlay = at(&frame, 160, 120);
    assert!((790..810).contains(&highlights), "PQ highlights changed to {highlights}");
    assert!((35..62).any(|y| (132..189).any(|x| at(&frame, x, y) < highlights - 100)),
        "The SDR title did not composite into the HDR picture.");
    assert!((500..620).contains(&overlay), "SDR white was not mapped to reference white: {overlay}");
    let hlg = get_plane("1.4");
    assert!((400..850).contains(&at(&hlg, 20, 20)));
}

#[test]
fn surround_delivery_preserves_sources_and_routes_selected_channels() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let front = work.path().join("front.wav");
    let rear = work.path().join("rear.wav");
    for (path, graph) in [
        (&front, "sine=frequency=440:duration=0.5"),
        (&rear, "aevalsrc=0|0|0|0|0.35*sin(2*PI*620*t)|0:s=48000:d=0.5:c=5.1"),
    ] {
        assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i", graph])
            .arg(path).status().unwrap().success());
    }
    let assets = [tools.probe(&front, "voice".into(), work.path()).unwrap(),
        tools.probe(&rear, "room".into(), work.path()).unwrap()];
    let mut talk = clip("voice", "center", "voice", 0.0, 0.5);
    talk["audioStrip"] = json!({"surround": "center"});
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "5.1 mix", "width": 320, "height": 240, "fps": 24,
        "assets": assets, "tracks": [track("center", "audio"), track("rear", "audio")],
        "clips": [talk, clip("room", "rear", "room", 0.5, 0.5)]
    })).unwrap();
    let output = work.path().join("surround.wav");
    let options = ExportOptions { format: ExportFormat::Wav, extras: DeliveryExtras { surround: true, ..Default::default() },
        ..Default::default() };
    export_with_options(&tools, &project, &output, "balanced", None, &Default::default(),
        &AtomicBool::new(false), false, options, |_| {}).unwrap();
    let probe = media::quiet_cmd(&tools.ffprobe)
        .args(["-v", "error", "-show_entries", "stream=channel_layout", "-of", "default=nw=1:nk=1"])
        .arg(&output).output().unwrap();
    assert_eq!(String::from_utf8_lossy(&probe.stdout).trim(), "5.1");
    for (at, channel) in [("0.1", 2), ("0.65", 4)] {
        let result = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-ss", at, "-i"]).arg(&output)
            .args(["-t", "0.1", "-f", "s16le", "pipe:1"]).output().unwrap();
        assert!(result.status.success());
        let mut peaks = [0; 6];
        for sample in result.stdout.chunks_exact(12) {
            for i in 0..6 {
                peaks[i] = peaks[i].max(i16::from_le_bytes([sample[2 * i], sample[2 * i + 1]]).unsigned_abs());
            }
        }
        assert!(peaks[channel] > 500 && peaks.iter().enumerate().all(|(i, amplitude)| i == channel || *amplitude < 100), "{peaks:?}");
    }
}

#[test]
fn selectable_captions_respect_export_range_and_remain_separate_from_picture() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions, ExportRange};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut cue = clip("caption", "titles", "", 0.5, 1.0);
    cue["assetId"] = Value::Null;
    cue["caption"] = json!(true);
    cue["text"] = json!("Selectable caption");
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Caption test", "width": 320, "height": 240, "fps": 24,
        "assets": [], "tracks": [track("titles", "text")], "clips": [cue]
    })).unwrap();
    for (format, codec) in [(ExportFormat::H264, "mov_text"), (ExportFormat::Webm, "webvtt")] {
        let output = work.path().join(format!("caption.{}", format.extension()));
        let options = ExportOptions { format, extras: DeliveryExtras {
            embedded_subtitles: true, author: "Cutlane".into(), keywords: "Travel,Outdoor".into(), ..Default::default()
        }, ..Default::default() };
        export_with_options(&tools, &project, &output, "fast", Some(ExportRange { start: 0.75, end: 1.25 }),
            &Default::default(), &AtomicBool::new(false), false, options, |_| {}).unwrap();
        let probe = media::quiet_cmd(&tools.ffprobe)
            .args(["-v", "error", "-select_streams", "s:0", "-show_streams", "-show_format", "-of", "json"])
            .arg(&output).output().unwrap();
        let data: Value = serde_json::from_slice(&probe.stdout).unwrap();
        assert_eq!(data["streams"][0]["codec_name"], codec);
        let tags = data["format"]["tags"].as_object().unwrap();
        assert!(tags.iter().any(|(name, value)| name.eq_ignore_ascii_case("keywords") && value == "Travel,Outdoor"), "{tags:?}");
        let samples = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
            .args(["-map", "0:s:0", "-f", "srt", "pipe:1"]).output().unwrap();
        assert!(samples.status.success());
        let srt = String::from_utf8_lossy(&samples.stdout);
        let times = srt.lines().nth(1).unwrap_or("").split(" --> ").map(|stamp|
            stamp.strip_prefix("00:00:00,").unwrap_or("").parse::<u32>().unwrap_or(999)).collect::<Vec<_>>();
        assert!(times.len() == 2 && times[0] <= 10 && times[1].saturating_sub(times[0]) == 500 &&
            srt.contains("Selectable caption"), "{srt}");
        assert!(frame(&tools, "0.2", &output).iter().all(|pixel| *pixel < 20));
    }
}

#[test]
fn mov_embeds_decodable_cea608_caption_pairs() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let caption = |id, start, text| {
        let mut cue = clip(id, "captions", "", start, 0.8);
        cue["assetId"] = Value::Null;
        cue["caption"] = json!(true);
        cue["text"] = json!(text);
        cue
    };
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"CEA-608 delivery","width":320,"height":240,"fps":30,
        "assets":[],"tracks":[track("captions","text")],
        "clips":[caption("clip1",0.25,"Hello\nLine two"),caption("clip2",1.35,"Goodbye")]
    })).unwrap();
    let options = ExportOptions { format: ExportFormat::Prores,
        extras: DeliveryExtras { embedded_subtitles: true, broadcast_captions: true, ..Default::default() }, ..Default::default() };
    let output = work.path().join("broadcast.mov");
    export_with_options(&tools, &project, &output, "fast", None,
        &Default::default(), &AtomicBool::new(false), false, options, |_| {}).unwrap();
    let probe = media::quiet_cmd(&tools.ffprobe).args(["-v", "error", "-select_streams", "s:0",
        "-show_entries", "stream=codec_name,codec_tag_string", "-of", "csv=p=0"]).arg(&output).output().unwrap();
    assert_eq!(String::from_utf8_lossy(&probe.stdout).trim(), "eia_608,c608");
    let decoded = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-map", "0:s:0", "-f", "srt", "pipe:1"]).output().unwrap();
    assert!(decoded.status.success(), "{}", media::error_tail(&decoded.stderr));
    let text = String::from_utf8_lossy(&decoded.stdout);
    assert!(text.contains("Hello") && text.contains("Line two") && text.contains("Goodbye"), "{text}");
}

#[test]
fn layer_blend_modes_preserve_transforms_and_opacity() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let top = work.path().join("top.png");
    let base = work.path().join("base.png");
    for (file, color) in [(&top, "red"), (&base, "green")] {
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("color={color}:s=320x240"),
                "-frames:v", "1", "-threads", "1"])
            .arg(file).status().unwrap().success());
    }
    let assets = [tools.probe(&top, "top".into(), work.path()).unwrap(), tools.probe(&base, "base".into(), work.path()).unwrap()];
    let mut over = clip("top", "overlay", "top", 0.0, 1.0);
    over["blendMode"] = json!("screen");
    over["scale"] = json!(50.0);
    let template = json!({
        "version": 1, "name": "Blend stack", "width": 320, "height": 240, "fps": 24,
        "assets": assets, "tracks": [track("overlay", "video"), track("base", "video")],
        "clips": [over, clip("base", "base", "base", 0.0, 1.0)]
    });
    let project: Project = serde_json::from_value(template.clone()).unwrap();
    let output = work.path().join("blend.mp4");
    media::export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let rgb = frame(&tools, "0.25", &output);
    let center = (120 * 320 + 160) * 3;
    let side = (120 * 320 + 20) * 3;
    assert!(rgb[center] > 200 && rgb[center + 1] > 95 && rgb[center + 2] < 30);
    assert!(rgb[side] < 30 && rgb[side + 1] > 95 && rgb[side + 2] < 30);
    let mut tilted = template.clone();
    tilted["clips"][0]["plane"] = json!({"pitch": 46, "yaw": 35, "depth": -25, "perspective": 200});
    tilted["clips"][0]["blendMode"] = json!("color");
    let project: Project = serde_json::from_value(tilted).unwrap();
    let output = work.path().join("blended-plane.mp4");
    media::export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let rgb = frame(&tools, "0.25", &output);
    assert!(rgb[center] > 206 && rgb[center + 2] < 35 && rgb[center + 1] < 45,
        "{:?}", &rgb[center..center + 3]);
    assert!(rgb[side] < 30 && rgb[side + 1] > 95 && rgb[side + 2] < 30);
    let mut text = template;
    let mut title = clip("title", "overlay", "", 0.0, 1.0);
    title["text"] = json!("Title");
    title["fontSize"] = json!(22);
    title["color"] = json!("#FF0000");
    title["blendMode"] = json!("multiply");
    text["tracks"][0] = track("overlay", "text");
    text["clips"][0] = title;
    let project: Project = serde_json::from_value(text).unwrap();
    let output = work.path().join("blended-title.mp4");
    media::export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let rgb = frame(&tools, "0.25", &output);
    let dark = rgb.chunks_exact(3).filter(|pixel| pixel.iter().all(|channel| *channel < 32)).count();
    assert!(dark > 100, "{dark} dark title pixels");
}

#[test]
fn transform_parenting_expressions_and_corner_pins_export_over_time() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let still = work.path().join("red.png");
    assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240",
        "-frames:v", "1", "-threads", "1"]).arg(&still).status().unwrap().success());
    let asset = tools.probe(&still, "red".into(), work.path()).unwrap();
    let mut parent = clip("driver", "hidden", "red", 0.0, 1.0);
    parent["keys"] = json!([{ "at": 1.0, "x": 40 }]);
    let mut hidden = track("hidden", "video");
    hidden["hidden"] = json!(true);
    let mut child = clip("child", "child", "red", 0.0, 1.0);
    child["motionParent"] = json!("driver");
    child["scale"] = json!(30);
    child["transformExpressions"] = json!({ "y": { "kind": "loop", "frequency": 1.0, "amplitude": 20.0 } });
    let template = json!({"version":1,"name":"Geometry","width":320,"height":240,"fps":24,
        "assets":[asset],"tracks":[track("child", "video"), hidden],"clips":[child, parent]});
    let bounds = |rgb: &[u8]| {
        let (mut x, mut y, mut count) = (0_usize, 0_usize, 0_usize);
        for (i, pixel) in rgb.chunks_exact(3).enumerate() {
            if pixel[0] > 150 && pixel[1] < 48 && pixel[2] < 48 { x += i % 320; y += i / 320; count += 1; }
        }
        assert!(count > 200, "expected visible red image");
        (x / count, y / count, count)
    };
    let render = |input: Value, name: &str| {
        let project: Project = serde_json::from_value(input).unwrap();
        let output = work.path().join(name);
        media::export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
        output
    };
    let output = render(template.clone(), "linked.mp4");
    let first = bounds(&frame(&tools, "0.25", &output));
    let last = bounds(&frame(&tools, "0.75", &output));
    assert!(last.0 > first.0 + 45 && first.1 > last.1 + 70, "{first:?}, {last:?}");
    let mut pins = template;
    pins["clips"][0]["motionParent"] = Value::Null;
    pins["clips"][0]["scale"] = json!(100);
    pins["clips"][0]["transformExpressions"] = json!({});
    pins["clips"][0]["cornerPin"] = json!([
        { "at": 0.0, "corners": [[0.12, 0.20], [0.44, 0.24], [0.15, 0.76], [0.42, 0.7]] },
        { "at": 1.0, "corners": [[0.52, 0.20], [0.84, 0.24], [0.55, 0.76], [0.82, 0.7]] }
    ]);
    let output = render(pins, "pinned.mp4");
    let early = frame(&tools, "0.16", &output);
    let first = bounds(&early);
    let last = bounds(&frame(&tools, "0.79", &output));
    assert!(last.0 > first.0 + 55 && (first.1 as i32 - last.1 as i32).abs() < 10, "{first:?}, {last:?}");
    assert!(early[0] < 20 && first.2 < 16000 && last.2 < 16000);
}

#[test]
fn unavailable_gpu_decoder_and_encoder_fall_back_to_cpu() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let input = work.path().join("color.mp4");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=blue:s=320x240:r=24:d=1",
            "-threads", "1", "-c:v", "mpeg4"])
        .arg(&input).status().unwrap().success());
    let copy = work.path().join("preview.mp4");
    assert!(!tools.preview_with_unusable_hardware(&input, &copy).unwrap());
    assert!(frame(&tools,"0.5",&copy)[2] > 180);
    let asset = tools.probe(&input, "input".to_string(), work.path()).unwrap();
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Fallback", "width": 320, "height": 240, "fps": 24,
        "assets": [asset], "tracks": [track("video", "video")],
        "clips": [clip("picture", "video", "input", 0., 1.)]
    })).unwrap();
    let fallback = tools.encoders().unwrap().into_iter()
        .find(|name| matches!(*name, "libx264" | "libopenh264")).expect("software H.264 encoder");
    let output = work.path().join("fallback.mp4");
    let codec = media::export_after_failed_hardware(&tools, &project, &output, fallback).unwrap();
    assert!(codec.ends_with(fallback), "{codec}");
    assert!(frame(&tools,"0.5",&output)[2] > 180);
}

#[test]
fn timeline_adjustment_grading_stacks_and_respects_its_span() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let png = work.path().join("grade.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&png).status().unwrap().success());
    let asset = tools.probe(&png, "grade".to_owned(), work.path()).unwrap();
    let grade = |name: &str, amount: f64| json!({
        "id":name, "enabled":true, "lift":[0,0,0], "gamma":[1,1,1], "gain":[amount,1,1],
        "exposure":0, "saturation":1, "hue":0, "curves":{"all":[],"red":[],"green":[],"blue":[]}
    });
    let mut video = clip("picture", "video", "grade", 0., 2.);
    video["grades"] = json!([grade("clip",0.75)]);
    let mut layer = clip("timeline", "grade-layer", "unused", 0.5, 1.);
    layer["assetId"] = Value::Null;
    layer["grades"] = json!([grade("timeline",0.5)]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Stacked grade","width":320,"height":240,"fps":24,"assets":[asset],
        "tracks":[track("grade-layer","effect"),track("video","video")],"clips":[layer,video]
    })).unwrap();
    let output = work.path().join("graded.mp4");
    export_project(&tools,&project,&output,"fast",None,&AtomicBool::new(false), |_| {}).unwrap();
    let center = 3 * (320 * 120 + 160);
    let before = frame(&tools,"0.25",&output)[center];
    let during = frame(&tools,"1",&output)[center];
    let after = frame(&tools,"1.75",&output)[center];
    assert!((160..215).contains(&before), "{before}");
    assert!((75..115).contains(&during), "{during}");
    assert!(before.abs_diff(after) < 8, "{before} {after}");
}

#[test]
fn bezier_opacity_and_reveal_masks_render_in_export() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let assets: Vec<_> = ["red", "blue"].iter().map(|color| {
        let path = work.path().join(format!("{color}.png"));
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("color={color}:s=320x240"),
                "-frames:v", "1", "-threads", "1"])
            .arg(&path).status().unwrap().success());
        tools.probe(&path, color.to_string(), work.path()).unwrap()
    }).collect();

    let mut alpha = clip("fade", "picture", "red", 0., 1.);
    alpha["opacity"] = json!(0);
    alpha["keys"] = json!([{ "at": 1, "opacity": 100, "curves": { "opacity": [0, 0] } }]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Curve","width":320,"height":240,"fps":24,
        "assets":assets,"tracks":[track("picture","video")],"clips":[alpha]
    })).unwrap();
    let curved = work.path().join("curved.mp4");
    export_project(&tools,&project,&curved,"fast",None,&AtomicBool::new(false), |_| {}).unwrap();
    let middle = frame(&tools,"0.5",&curved);
    assert!((20..65).contains(&middle[3 * (320 * 120 + 160)]));

    // With x(t)=t³ and y(t)=t, half-time progress is cbrt(.5), not .5.
    let mut free_curve = clip("free-curve", "picture", "red", 0., 1.);
    free_curve["opacity"] = json!(0);
    free_curve["keys"] = json!([{ "at": 1, "opacity": 100,
        "curves": { "opacity": [0, 1.0 / 3.0, 0, 2.0 / 3.0] } }]);
    let free_project: Project = serde_json::from_value(json!({
        "version":1,"name":"Free curve","width":320,"height":240,"fps":24,
        "assets":assets,"tracks":[track("picture","video")],"clips":[free_curve]
    })).unwrap();
    let path = work.path().join("free-curve.mp4");
    export_project(&tools,&free_project,&path,"fast",None,&AtomicBool::new(false), |_| {}).unwrap();
    let center = 3 * (320 * 120 + 160);
    let early = frame(&tools,"0.125",&path)[center];
    let mid = frame(&tools,"0.5",&path)[center];
    assert!((105..152).contains(&early) && (177..227).contains(&mid),
        "unexpected free-curve output at .125s / .5s: {early} / {mid}");

    for kind in ["iris", "diagonal", "t079", "t080"] {
        let mut incoming = clip("incoming", "picture", "blue", 1., 1.);
        incoming["transition"] = json!({"from":"outgoing","kind":kind,"duration":0.6,"centered":true});
        let project: Project = serde_json::from_value(json!({
            "version":1,"name":"Reveal","width":320,"height":240,"fps":24,
            "assets":assets,"tracks":[track("picture","video")],
            "clips":[clip("outgoing","picture","red",0.,1.), incoming]
        })).unwrap();
        let path = work.path().join(format!("{kind}.mp4"));
        export_project(&tools,&project,&path,"fast",None,&AtomicBool::new(false), |_| {}).unwrap();
        assert!(frame(&tools, "0.50", &path)[0] > 180, "{kind} before");
        assert!(frame(&tools, "1.50", &path)[2] > 180, "{kind} after");
        let middle = frame(&tools, "1", &path);
        assert!(middle.chunks_exact(3).any(|rgb| rgb[0] > 110 && rgb[0] > rgb[2]), "{kind} outgoing");
        assert!(middle.chunks_exact(3).any(|rgb| rgb[2] > 110 && rgb[2] > rgb[0]), "{kind} incoming");
    }
}

#[test]
fn library_titles_and_centered_cuts_render_to_video() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let assets: Vec<_> = ["red", "blue"].iter().map(|color| {
        let path = work.path().join(format!("{color}.png"));
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("color={color}:s=320x240"),
                "-frames:v", "1", "-threads", "1"])
            .arg(&path).status().unwrap().success());
        tools.probe(&path, color.to_string(), work.path()).unwrap()
    }).collect();
    let pixel = |image: &[u8], x: usize, y: usize| {
        use std::convert::TryFrom;
        <[u8; 3]>::try_from(&image[3 * (320 * y + x)..][..3]).unwrap()
    };
    for kind in ["t020", "t041", "t050", "t062", "t068", "t076", "t151", "t156", "t424"] {
        let a = clip("a", "visual", "red", 0., 1.);
        let mut b = clip("b", "visual", "blue", 1., 1.);
        b["transition"] = json!({"from":"a","kind":kind,"duration":0.8,"centered":true});
        let mut title = clip("title", "text", "unused", 0., 2.);
        title["assetId"] = Value::Null;
        title["text"] = json!("Reveal title");
        title["y"] = json!(31);
        title["rotation"] = json!(-14);
        title["textVisual"] = json!({"reveal":"characters","revealTime":0.5,"style":"neon"});
        let mut timer = clip("counter", "text2", "unused", 0., 2.);
        timer["assetId"] = Value::Null;
        timer["y"] = json!(-35);
        timer["text"] = json!("5");
        timer["textVisual"] = json!({"count":"countdown","font":"mono"});
        let project: Project = serde_json::from_value(json!({
            "version":1,"name":"Cutlane library","width":320,"height":240,"fps":30,
            "assets":assets, "tracks":[track("text2","text"),track("text","text"),track("visual","video")],
            "clips":[a,b,title,timer]
        })).unwrap();
        let output = work.path().join(format!("{kind}.mp4"));
        export_project(&tools,&project,&output,"fast",None,&AtomicBool::new(false), |_| {}).unwrap();
        let before = frame(&tools,"0.32",&output);
        let after = frame(&tools,"1.57",&output);
        assert!(pixel(&before, 157, 90)[0] > 200);
        assert!(pixel(&after, 157, 90)[2] > 200);
        let during = frame(&tools,"0.99",&output);
        if kind == "t020" {
            assert!(pixel(&during, 157, 90).iter().all(|channel| *channel < 30));
        } else if kind == "t424" {
            let [r, g, b] = pixel(&during, 157, 90);
            assert!(g > 200 && r.abs_diff(b) > 170);
        } else {
            let mut colors = [0,0];
            for x in (32..288).step_by(16) {
                for y in (67..154).step_by(11) {
                    let [r, _, b] = pixel(&during, x, y);
                    colors[0] += usize::from(r > 200);
                    colors[1] += usize::from(b > 200);
                }
            }
            assert!(colors.iter().all(|count| *count > 0), "{kind} {colors:?}");
        }
    }
}

#[test]
fn document_title_motion_preserves_the_readable_hold() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut title = clip("title", "text", "unused", 0.1, 1.2);
    title["text"] = json!("Fade-in");
    title["fontSize"] = json!(12);
    title["textVisual"] = json!({"animation":{"id":"ta001","delay":0.2,"speed":0.5}});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Text animation hold","width":320,"height":240,"fps":30,
        "assets":[],"tracks":[track("text","text")],"clips":[title]
    })).unwrap();
    let output = work.path().join("title-motion.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let peak = |time| frame(&tools,time,&output).into_iter().filter(|&channel| channel > 225).count();
    assert_eq!(peak("0.12"), 0);
    assert!(peak("0.81") > 100);
    let first = peak("0.81");
    let later = peak("1.20");
    assert!(first.abs_diff(later) < first / 10, "{first} versus {later}");
}

#[test]
fn plain_fitted_title_uses_the_same_canvas_export_path_with_motion_reduced() {
    let mut title = clip("fitted", "text", "unused", 0.25, 1.);
    title["assetId"] = Value::Null;
    title["text"] = json!("A self-fitting title");
    title["textVisual"] = json!({"autoFit":{"width":45,"height":20}});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Fitted title","width":320,"height":240,"fps":24,"reduceTextMotion":true,
        "assets":[],"tracks":[track("text","text")],"clips":[title]
    })).unwrap();
    let plans = media::title_frame_plan(&project, None);
    assert_eq!(plans.len(), 1);
    assert_eq!((plans[0].clip_id.as_str(), plans[0].first, plans[0].count), ("fitted", 6, 24));
}

#[test]
fn canvas_title_batches_render_at_the_exact_timeline_frame() {
    use media::title_stage::TitleStage;
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut title = clip("caption", "text", "unused", 0.26, 0.60);
    title["text"] = json!("A title");
    title["textVisual"] = json!({"animation":{"id":"ta047","parameters":{"accent":"#aa2200"}}});
    let mut tail = clip("tail", "text", "unused", 0.9, 0.2);
    tail["text"] = json!("");
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Raster title","width":320,"height":240,"fps":30,
        "assets":[],"tracks":[track("text","text")],"clips":[title,tail]
    })).unwrap();
    let png = work.path().join("frame.png");
    let status = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v","error","-f","lavfi","-i","color=red:s=320x240","-frames:v","1","-threads","1"])
        .arg(&png).status().unwrap();
    assert!(status.success());
    let image = std::fs::read(png).unwrap();
    let plans = media::title_frame_plan(&project, None);
    let plan = &plans[0];
    assert_eq!((plan.first,plan.count),(8,18));
    let mut stage = TitleStage::new(&plans,320,240).unwrap();
    assert!(stage.frames().is_err());
    assert!(stage.upload(plan.layer,0,&[0;4]).is_err());
    let mut batch = (image.len() as u32).to_le_bytes().to_vec();
    batch.extend(image);
    batch.resize(batch.len()+4*(plan.count-1),0);
    assert!(stage.upload(plan.layer,1,&batch).is_err());
    stage.upload(plan.layer,0,&batch).unwrap();
    assert!(stage.complete());
    let path = work.path().join("titles.mp4");
    media::export_with_titles(&tools,&project,&path,"fast",None,&stage.frames().unwrap(),
        &AtomicBool::new(false),|_|{}).unwrap();
    let before = frame(&tools,"0.23",&path);
    let painted = frame(&tools,"0.266",&path);
    let after = frame(&tools,"0.92",&path);
    assert!(before[0] < 15);
    assert!(painted[0] > 210);
    assert!(after[0] < 15);
}

#[test]
fn compound_glow_is_timed_and_spreads_only_around_bright_detail() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let png = work.path().join("point.png");
    let rendered = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i",
            "color=black:s=320x240,drawbox=x=137:y=96:w=46:h=48:c=white:t=fill",
            "-frames:v", "1", "-threads", "1"])
        .arg(&png).output().unwrap();
    assert!(rendered.status.success());
    let asset = tools.probe(&png, "point".to_owned(), work.path()).unwrap();
    let plate = clip("point", "video", "point", 0.0, 2.0);
    let mut glow = clip("glow", "effects", "point", 1.0, 1.0);
    glow["assetId"] = Value::Null;
    glow["effects"] = json!(["e031","e033"]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Timed glow","width":320,"height":240,"fps":30,
        "assets":[asset],"tracks":[track("effects","effect"),track("video","video")],
        "clips":[plate,glow]
    })).unwrap();
    let output = work.path().join("glow.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let before = frame(&tools, "0.50", &output);
    let after = frame(&tools, "1.50", &output);
    let halo = 3 * (120 * 320 + 187);
    let corner = 3 * (5 * 320 + 5);
    assert!(before[halo] < 10);
    assert!(after[halo] > before[halo] + 12, "{} -> {}", before[halo], after[halo]);
    assert!(after[corner] < 10);
}

#[test]
fn snowfall_moves_and_respects_the_effect_tracks_time_range() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let png = work.path().join("night.png");
    let still = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=black:s=320x240",
            "-frames:v", "1", "-threads", "1"])
        .arg(&png).output().unwrap();
    assert!(still.status.success());
    let asset = tools.probe(&png, "night".to_owned(), work.path()).unwrap();
    let plate = clip("night", "video", "night", 0.0, 2.0);
    let mut snow = clip("snow", "effects", "night", 0.7, 1.0);
    snow["assetId"] = Value::Null;
    snow["effects"] = json!(["e220"]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Snow timing","width":320,"height":240,"fps":30,
        "assets":[asset],"tracks":[track("effects","effect"),track("video","video")],
        "clips":[plate,snow]
    })).unwrap();
    let output = work.path().join("snow.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let before = frame(&tools, "0.35", &output);
    let first = frame(&tools, "1.00", &output);
    let second = frame(&tools, "1.30", &output);
    let after = frame(&tools, "1.85", &output);
    assert!(before.iter().all(|&channel| channel < 6));
    let bright_pixels = |frame: &[u8]| frame.iter().filter(|&&channel| channel >= 6).count();
    // A lossy export can retain a few high-contrast residual pixels after the cut.
    assert!(bright_pixels(&after) < bright_pixels(&first) / 80);
    assert!(first.iter().filter(|&&channel| channel > 28).count() > 500);
    assert!(first.iter().zip(&second).filter(|(&one,&two)| one.abs_diff(two) > 18).count() > 200);
}

#[test]
fn titles_sharpen_and_fade_in_each_line_on_schedule() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut focus = clip("focus", "text", "unused", 0.0, 1.3);
    focus["text"] = json!("FOCUS");
    focus["fontSize"] = json!(11);
    focus["textVisual"] = json!({"blurIn":true,"revealTime":0.86});
    let mut stagger = clip("stagger", "text", "unused", 1.3, 1.5);
    stagger["text"] = json!("FIRST\nSECOND\nTHIRD");
    stagger["textVisual"] = json!({"reveal":"stagger","revealTime":1.2});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Title reveal timing","width":320,"height":240,"fps":30,
        "assets":[],"tracks":[track("text","text")],"clips":[focus,stagger]
    })).unwrap();
    let output = work.path().join("titles.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let bright = |frame: &[u8], from: usize, to: usize| {
        frame[320 * 3 * from..320 * 3 * to].iter().filter(|&&channel| channel > 225).count()
    };
    let soft = frame(&tools, "0.07", &output);
    let sharp = frame(&tools, "0.93", &output);
    assert!(bright(&sharp, 80, 160) > bright(&soft, 80, 160) + 50);
    let first_line = frame(&tools, "1.77", &output);
    let all_lines = frame(&tools, "2.60", &output);
    assert!(bright(&first_line, 83, 109) > 20);
    assert_eq!(bright(&first_line, 124, 160), 0);
    assert!(bright(&all_lines, 124, 160) > 20);
}

#[test]
fn renders_aspect_ratio_outputs_and_preserves_an_existing_file() {
    use media::export_with_title_frames;
    use std::collections::HashMap;

    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let source = work.path().join("source.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&source).status().unwrap().success());
    let asset = tools.probe(&source, "source".into(), work.path()).unwrap();
    let mut project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Aspect ratios", "width": 960, "height": 540, "fps": 24,
        "assets": [asset], "tracks": [track("picture", "video")],
        "clips": [clip("sample", "picture", "source", 0.0, 0.5)]
    })).unwrap();
    let stop = AtomicBool::new(false);
    let frames = HashMap::new();
    for (name, width, height) in [("16x9", 960, 540), ("9x16", 540, 960), ("1x1", 540, 540)] {
        (project.width, project.height) = (width, height);
        let path = work.path().join(format!("{name}.mp4"));
        export_with_title_frames(&tools, &project, &path, "fast", None, &frames, &stop, false, |_| {}).unwrap();
        let rendered = tools.probe(&path, name.into(), work.path()).unwrap();
        assert_eq!((rendered.width, rendered.height), (width, height));
        assert!((rendered.duration - 0.5).abs() < 0.09);
    }
    let existing = work.path().join("existing.mp4");
    std::fs::write(&existing, b"existing contents").unwrap();
    assert!(export_with_title_frames(&tools, &project, &existing, "fast", None, &frames, &stop, false, |_| {}).is_err());
    assert_eq!(std::fs::read(&existing).unwrap(), b"existing contents");
}

#[test]
fn delivery_formats_encode_the_requested_streams() {
    use media::{export_with_options, ExportFormat, ExportOptions, ExportRange};
    use std::collections::HashMap;

    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let source = work.path().join("colors.mkv");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:r=30:d=1",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:v", "ffv1", "-c:a", "pcm_s16le"])
        .arg(&source).status().unwrap().success());
    let asset = tools.probe(&source, "source".into(), work.path()).unwrap();
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Delivery", "width": 320, "height": 240, "fps": 24,
        "assets": [asset], "tracks": [track("picture", "video")],
        "clips": [clip("sample", "picture", "source", 0.0, 1.0)]
    })).unwrap();
    let stop = AtomicBool::new(false);
    let frames = HashMap::new();
    let range = Some(ExportRange { start: 0.25, end: 0.75 });
    let encoder_list = media::quiet_cmd(&tools.ffmpeg).args(["-hide_banner", "-encoders"]).output().unwrap();
    let has_encoder = |id| String::from_utf8_lossy(&encoder_list.stdout).lines()
        .any(|line| line.split_whitespace().nth(1) == Some(id));

    for (format, video, audio, encoder) in [
        (ExportFormat::H264, Some("h264"), Some("aac"), None),
        (ExportFormat::Hevc, Some("hevc"), Some("aac"), Some("libx265")),
        (ExportFormat::Webm, Some("vp9"), Some("opus"), None),
        (ExportFormat::Gif, Some("gif"), None, None),
        (ExportFormat::Webp, Some("webp"), None, None),
        (ExportFormat::Apng, Some("apng"), None, None),
        (ExportFormat::Png, Some("png"), None, None),
        (ExportFormat::Jpg, Some("mjpeg"), None, None),
        (ExportFormat::Mp3, None, Some("mp3"), None),
        (ExportFormat::Wav, None, Some("pcm_s16le"), None),
    ] {
        if encoder.is_some_and(|encoder| !has_encoder(encoder) && !has_encoder("libkvazaar")) { continue; }
        let path = work.path().join(format!("{}.{}", format.label(), format.extension()));
        let options = ExportOptions { format, bitrate: video.filter(|_| format.video()).map(|_| 600), legacy_fallback: false, ..ExportOptions::default() };
        export_with_options(&tools, &project, &path, "fast", range, &frames, &stop, false, options, |_| {})
            .unwrap_or_else(|error| panic!("{}: {error}", format.label()));
        if matches!(format, ExportFormat::Webp) {
            let file = std::fs::read(path).unwrap();
            assert_eq!(&file[8..12], b"WEBP");
            assert!(file.windows(4).filter(|bytes| *bytes == b"ANMF").count() > 1);
            continue;
        }
        let probe = media::quiet_cmd(&tools.ffprobe)
            .args(["-v", "error", "-show_entries", "stream=codec_name,codec_type,r_frame_rate", "-of", "json"])
            .arg(path).output().unwrap();
        assert!(probe.status.success());
        let metadata: Value = serde_json::from_slice(&probe.stdout).unwrap();
        let streams = metadata["streams"].as_array().unwrap();
        let stream = |kind| streams.iter().find(|stream| stream["codec_type"] == kind);
        assert_eq!(stream("video").and_then(|stream| stream["codec_name"].as_str()), video);
        assert_eq!(stream("audio").and_then(|stream| stream["codec_name"].as_str()), audio);
        if format.video() { assert_eq!(stream("video").unwrap()["r_frame_rate"], "24/1"); }
    }
    assert!(ExportFormat::Mp3.validate_bitrate(Some(600)).is_err());
    assert!(ExportFormat::H264.validate_bitrate(Some(0)).is_err());
}

#[test]
fn professional_delivery_writes_frames_chapters_and_ten_bit_video() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions, ExportRange, ReviewOptions};
    use std::collections::HashMap;

    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let picture = work.path().join("picture.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=black:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&picture).status().unwrap().success());
    let asset = tools.probe(&picture, "image".into(), work.path()).unwrap();
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Review #1", "width": 320, "height": 240, "fps": 24,
        "assets": [asset], "tracks": [track("picture", "video")],
        "clips": [clip("still", "picture", "image", 0.0, 1.0)],
        "markers": [{"id": "intro", "at": 0.5, "name": "Client; intro", "color": "#FFFFFF"}]
    })).unwrap();
    let stop = AtomicBool::new(false);
    let frames = HashMap::new();
    let scope = Some(ExportRange { start: 0.25, end: 0.75 });
    let encoder_list = media::quiet_cmd(&tools.ffmpeg).args(["-hide_banner", "-encoders"]).output().unwrap();
    let has_encoder = |id| String::from_utf8_lossy(&encoder_list.stdout).lines()
        .any(|line| line.split_whitespace().nth(1) == Some(id));
    let extras = DeliveryExtras {
        review: ReviewOptions { timecode: true, safe_areas: true, watermark: "Approval 100% #1".into() },
        chapters: true, author: "Client #1".into(), ..DeliveryExtras::default()
    };
    for (format, codec, pixel, encoders) in [
        (ExportFormat::Prores, "prores", "yuv422p10le", &["prores_ks"][..]),
        (ExportFormat::Dnxhr, "dnxhd", "yuv422p10le", &["dnxhd"][..]),
        (ExportFormat::Av1, "av1", "yuv420p10le", &["libaom-av1", "libsvtav1"][..]),
        (ExportFormat::Hevc10, "hevc", "yuv420p10le", &["libx265"][..]),
    ] {
        if !encoders.iter().copied().any(has_encoder) { continue; }
        let output = work.path().join(format!("{codec}.{}", format.extension()));
        let options = ExportOptions { format, extras: extras.clone(), ..ExportOptions::default() };
        export_with_options(&tools, &project, &output, "fast", scope, &frames, &stop, false, options, |_| {})
            .unwrap_or_else(|error| panic!("{codec}: {error}"));
        let probe = media::quiet_cmd(&tools.ffprobe)
            .args(["-v", "error", "-show_streams", "-show_chapters", "-show_format", "-of", "json"])
            .arg(&output).output().unwrap();
        assert!(probe.status.success());
        let metadata: Value = serde_json::from_slice(&probe.stdout).unwrap();
        assert_eq!(metadata["streams"][0]["codec_name"], codec);
        assert_eq!(metadata["streams"][0]["pix_fmt"], pixel);
        assert_eq!(metadata["format"]["tags"]["artist"], "Client #1");
        let chapter = metadata["chapters"].as_array().unwrap().iter()
            .find(|chapter| chapter["tags"]["title"] == "Client; intro").unwrap();
        assert_eq!(chapter["start_time"], "0.250000");
    }
    let directory = work.path().join("Frames");
    let options = ExportOptions { format: ExportFormat::Frames, ..ExportOptions::default() };
    export_with_options(&tools, &project, &directory, "fast", scope, &frames, &stop, false, options, |_| {}).unwrap();
    assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 12);
    assert!(directory.join("frame-00000001.png").is_file());
    assert!(directory.join("frame-00000012.png").is_file());
}

#[test]
fn blurred_fill_and_size_limit_render_full_duration() {
    use media::{export_with_options, DeliveryExtras, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let picture = work.path().join("square.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=240x240",
            "-vf", "drawbox=x=75:y=75:w=90:h=90:color=blue:t=fill", "-frames:v", "1", "-threads", "1"])
        .arg(&picture).status().unwrap().success());
    let asset = tools.probe(&picture, "square".into(), work.path()).unwrap();
    let mut item = clip("shot", "video", "square", 0.0, 4.0);
    item["fit"] = json!("blur");
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Size and framing","width":480,"height":240,"fps":24,
        "assets":[asset],"tracks":[track("video","video")],"clips":[item]
    })).unwrap();
    let output = work.path().join("Review.mp4");
    let stop = AtomicBool::new(false);
    let options = |limit| ExportOptions { format: ExportFormat::H264,
        extras: DeliveryExtras { max_size_bytes: Some(limit), ..DeliveryExtras::default() }, ..ExportOptions::default() };
    let render = |options, overwrite| export_with_options(&tools, &project, &output, "fast", None,
        &Default::default(), &stop, overwrite, options, |_| {});
    render(options(250_000), false).unwrap();
    let complete = std::fs::read(&output).unwrap();
    assert!(complete.len() <= 250_000);
    let result = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-ss", "3.5", "-i"]).arg(&output)
        .args(["-frames:v", "1", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        .output().unwrap();
    assert!(result.status.success());
    assert_eq!(result.stdout.len(), 480*240*3);
    let pixel = |x: usize, y: usize| &result.stdout[(y*480+x)*3..(y*480+x)*3+3];
    assert!(pixel(30,120)[0] > 160, "blurred fill in pillarbox: {:?}", pixel(30,120));
    assert!(pixel(240,120)[2] > 160, "sharp foreground: {:?}", pixel(240,120));
    assert!(render(options(100_000), true).unwrap_err().contains("target is too small"));
    assert_eq!(std::fs::read(&output).unwrap(), complete);
}

#[test]
fn scene_detection_and_symmetric_border_crop_use_the_source_range() {
    use media::visual_analysis::{detect_black_borders, detect_shots};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let stop = AtomicBool::new(false);
    let movie = work.path().join("Scenes.mp4");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=black:size=320x240:rate=24:duration=3",
            "-vf", "drawbox=color=white:t=fill:enable='gte(t,1)*lt(t,2)'", "-c:v", "mpeg4", "-threads", "1"])
        .arg(&movie).status().unwrap().success());
    let cuts = detect_shots(&tools, &movie, 0.25, 2.5, 0.30, &stop).unwrap();
    assert_eq!(cuts.len(), 2, "{cuts:?}");
    assert!((cuts[0] - 0.75).abs() < 0.045 && (cuts[1] - 1.75).abs() < 0.045, "{cuts:?}");
    let barred = work.path().join("Barred.mp4");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:size=320x160:rate=24:duration=2",
            "-vf", "pad=320:240:0:40:black", "-c:v", "mpeg4", "-threads", "1"])
        .arg(&barred).status().unwrap().success());
    let crop = detect_black_borders(&tools, &barred, 0.0, 2.0, &stop).unwrap().unwrap();
    assert_eq!(crop.horizontal, 0.0);
    assert!((crop.vertical - 1.0 / 6.0).abs() < 0.02, "{crop:?}");
    let asset = tools.probe(&barred, "barred".into(), work.path()).unwrap();
    let mut item = clip("shot", "video", "barred", 0.0, 2.0);
    item["fit"] = json!("stretch");
    item["sourceCrop"] = json!(crop);
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Crop detected borders", "width": 480, "height": 240, "fps": 24,
        "assets": [asset], "tracks": [track("video", "video")], "clips": [item]
    })).unwrap();
    let output = work.path().join("Cropped.png");
    media::export_still(&tools, &project, &output, 0.5).unwrap();
    let frame = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-frames:v", "1", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        .output().unwrap();
    assert!(frame.status.success());
    assert!(frame.stdout[(10*480+240)*3] > 160);
}

#[test]
fn audio_retime_preserves_pitch_at_supported_speed_endpoints() {
    use media::{export_with_options, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let tone = work.path().join("Tone.wav");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=12:sample_rate=48000"])
        .arg(&tone).status().unwrap().success());
    let asset = tools.probe(&tone, "tone".into(), work.path()).unwrap();
    for speed in [0.1, 0.25, 1.0, 4.0, 10.0] {
        let mut item = clip("excerpt", "audio", "tone", 0.0, 1.0);
        item["source"] = json!(0.5);
        item["rate"] = json!(speed);
        let project: Project = serde_json::from_value(json!({
            "version":1,"name":"Pitch-preserving excerpt","width":320,"height":240,"fps":24,
            "assets":[asset],"tracks":[track("audio","audio")],"clips":[item]
        })).unwrap();
        let output = work.path().join(format!("Tone-{speed}.wav"));
        export_with_options(&tools, &project, &output, "high", None, &Default::default(), &AtomicBool::new(false), false,
            ExportOptions { format: ExportFormat::Wav, ..ExportOptions::default() }, |_| {}).unwrap();
        let pcm = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
            .args(["-ac", "1", "-ar", "48000", "-f", "s16le", "-"]).output().unwrap();
        assert!(pcm.status.success());
        assert_eq!(pcm.stdout.len(), 96_000);
        let frames = pcm.stdout.chunks_exact(2).skip(12_000).take(24_000)
            .map(|pair| i16::from_le_bytes([pair[0], pair[1]])).collect::<Vec<_>>();
        let crossings = frames.windows(2).filter(|pair| pair[0] < 0 && pair[1] >= 0).count();
        assert!(crossings.abs_diff(220) <= 2, "{speed}×: {crossings} crossings in 0.5s");
    }
}

#[test]
fn audio_stems_filter_tracks_and_roles_without_shifting_timeline_time() {
    use media::{audio_stem_targets, export_with_options, ExportFormat, ExportOptions, StemTarget};
    use std::collections::HashMap;
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let audio = |id: &str, tone: u32| {
        let path = work.path().join(format!("{id}.wav"));
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("sine=frequency={tone}:duration=1"), "-ac", "1"])
            .arg(&path).status().unwrap().success());
        tools.probe(&path, id.into(), work.path()).unwrap()
    };
    let mut speech_track = track("speech", "audio");
    speech_track["audioRole"] = json!("dialogue");
    let mut music = clip("bed", "music", "music", 0.0, 1.0);
    music["audioRole"] = json!("music");
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Stems", "width": 320, "height": 240, "fps": 24,
        "assets": [audio("speech", 440), audio("music", 880)],
        "tracks": [speech_track, track("music", "audio")],
        "clips": [clip("voice", "speech", "speech", 0.25, 0.75), music]
    })).unwrap();
    assert_eq!(audio_stem_targets(&project, false).len(), 2);
    assert_eq!(audio_stem_targets(&project, true).len(), 2);

    for (name, target, expected) in [
        ("dialogue", StemTarget::Role("dialogue".into()), 440),
        ("music", StemTarget::Track("music".into()), 880),
    ] {
        let wav = work.path().join(format!("stem-{name}.wav"));
        let settings = ExportOptions { format: ExportFormat::Wav, stem: Some(target), ..ExportOptions::default() };
        export_with_options(&tools, &project, &wav, "balanced", None, &HashMap::new(), &AtomicBool::new(false),
            false, settings, |_| {}).unwrap();
        let pcm = media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-i"]).arg(&wav).args(["-f", "s16le", "-ac", "1", "-ar", "48000", "pipe:1"])
            .output().unwrap();
        assert!(pcm.status.success());
        let samples: Vec<_> = pcm.stdout.chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]])).collect();
        assert_eq!(samples.len(), 48000);
        if name == "dialogue" { assert!(samples[..10000].iter().all(|sample| *sample == 0)); }
        let crossings = samples[24000..48000].windows(2).filter(|pair| pair[0] <= 0 && pair[1] > 0).count();
        assert!((crossings as isize - expected / 2).abs() <= 2, "{name}: {crossings}");
    }
}

#[test]
fn alpha_exports_preserve_transparency_through_reimport() {
    use media::{export_with_options, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let picture = work.path().join("Red.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&picture).status().unwrap().success());
    let source = tools.probe(&picture, "picture".into(), work.path()).unwrap();
    let mut item = clip("layer", "video", "picture", 0.0, 0.5);
    item["scale"] = json!(50);
    item["opacity"] = json!(55);
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Alpha", "width": 320, "height": 240, "fps": 24,
        "assets": [source], "tracks": [track("video", "video")], "clips": [item]
    })).unwrap();
    let encoders = media::quiet_cmd(&tools.ffmpeg).args(["-v", "quiet", "-encoders"]).output().unwrap();
    let encoders = String::from_utf8_lossy(&encoders.stdout);
    let frame_alpha = |file: &Path, codec: Option<&str>| {
        let mut decode = media::quiet_cmd(&tools.ffmpeg);
        decode.args(["-v", "error"]);
        if let Some(name) = codec { decode.args(["-c:v", name]); }
        let pixels = decode.arg("-i").arg(file)
            .args(["-frames:v", "1", "-threads", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"])
            .output().unwrap();
        assert!(pixels.status.success(), "{}", String::from_utf8_lossy(&pixels.stderr));
        assert_eq!(pixels.stdout.len(), 320 * 240 * 4);
        assert!(pixels.stdout[3] < 3, "{} corner alpha {}", file.display(), pixels.stdout[3]);
        let middle = pixels.stdout[(120 * 320 + 160) * 4 + 3];
        assert!((132..=148).contains(&middle), "{} center alpha {middle}", file.display());
    };
    for (format, name, encoder, decoder) in [
        (ExportFormat::Png, "Still.png", "png", None),
        (ExportFormat::Prores4444, "Clip.mov", "prores_ks", None),
        (ExportFormat::Webmalpha, "Clip.webm", "libvpx-vp9", Some("libvpx-vp9")),
    ] {
        if !encoders.lines().any(|line| line.split_whitespace().nth(1) == Some(encoder)) { continue; }
        let output = work.path().join(name);
        export_with_options(&tools, &project, &output, "balanced", None, &Default::default(), &AtomicBool::new(false),
            false, ExportOptions { format, ..ExportOptions::default() }, |_| {}).unwrap();
        frame_alpha(&output, decoder);
        if format == ExportFormat::Png { continue; }
        let imported = tools.probe(&output, "roundtrip".into(), work.path()).unwrap();
        assert!(imported.alpha_video, "{} should be recognized as an alpha source", output.display());
        if format == ExportFormat::Prores4444 && encoders.contains("libvpx-vp9") {
            frame_alpha(&tools.proxy(&imported, work.path()).unwrap(), Some("libvpx-vp9"));
        }
        let reopened: Project = serde_json::from_value(json!({
            "version": 1, "name": "Roundtrip", "width": 320, "height": 240, "fps": 24,
            "assets": [imported], "tracks": [track("video", "video")],
            "clips": [clip("layer", "video", "roundtrip", 0.0, 0.5)]
        })).unwrap();
        let roundtrip = work.path().join(format!("{name}.png"));
        media::export_still(&tools, &reopened, &roundtrip, 0.1).unwrap();
        frame_alpha(&roundtrip, None);
    }
}

#[test]
fn audio_envelopes_follow_the_clip_clock_in_marked_export() {
    use media::{export_with_options, ExportFormat, ExportOptions, ExportRange};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let source = work.path().join("Tone.wav");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "sine=frequency=550:sample_rate=48000:duration=4"])
        .arg(&source).status().unwrap().success());
    let mut item = clip("sound", "audio", "tone", 1.0, 3.0);
    item["audioAutomation"] = json!({
        "gain":[{"at":0,"value":0},{"at":1,"value":0},{"at":2,"value":100}],
        "pan":[{"at":0,"value":-100},{"at":1,"value":-100},{"at":2,"value":100}],
    });
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Envelope clock","width":320,"height":240,"fps":24,
        "assets":[tools.probe(&source, "tone".into(), work.path()).unwrap()],
        "tracks":[track("audio","audio")], "clips":[item]
    })).unwrap();
    let output = work.path().join("Automation.wav");
    export_with_options(&tools, &project, &output, "balanced", Some(ExportRange { start: 1.5, end: 3.5 }),
        &Default::default(), &AtomicBool::new(false), false, ExportOptions { format: ExportFormat::Wav, ..Default::default() }, |_| {}).unwrap();
    let pcm = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-f", "s16le", "pipe:1"]).output().unwrap();
    assert!(pcm.status.success());
    assert_eq!(pcm.stdout.len(), 96_000 * 4);
    assert!(pcm.stdout[..20_000 * 4].iter().all(|byte| *byte == 0));
    let frame = &pcm.stdout[80_000 * 4..];
    assert!(frame.chunks_exact(4).all(|sample| sample[0] == 0 && sample[1] == 0));
    assert!(frame.chunks_exact(4).any(|sample| i16::from_le_bytes([sample[2], sample[3]]) > 1000));
}

#[test]
fn audio_mixer_routes_ducks_and_measures_the_exported_mix() {
    use media::{export_with_options, measure_loudness, DeliveryExtras, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let tone = |id: &str, frequency: u32, duration: u32| {
        let path = work.path().join(format!("{id}.wav"));
        assert!(media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("sine=frequency={frequency}:sample_rate=48000:duration={duration}")])
            .arg(&path).status().unwrap().success());
        tools.probe(&path, id.into(), work.path()).unwrap()
    };
    let mut dialogue = track("voice", "audio");
    dialogue["audioRole"] = json!("dialogue");
    dialogue["audioStrip"] = json!({"pan": 100});
    let mut music = track("bed", "audio");
    music["audioRole"] = json!("music");
    let mut voice = clip("speaker", "voice", "voice", 1.5, 2.0);
    voice["audioStrip"] = json!({"channel":"left", "fx":{"voiceFix":25,"eqHz":440,"eqDb":2,"compressorDb":-20,"deEss":30,"gateDb":-50}});
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Mix", "width": 320, "height": 240, "fps": 24,
        "audioMix": {"duckDepthDb": 20, "duckReleaseMs": 150, "smoothEdges": true,
            "buses": {"music": {"gain":60, "pan":-100}}, "master":{"fx":{"limiterDb":-3}}},
        "assets": [tone("voice", 440, 3), tone("music", 880, 6)], "tracks": [dialogue, music],
        "clips": [voice, clip("music", "bed", "music", 0.0, 6.0)]
    })).unwrap();
    let render = |name: &str, loudness_lufs| {
        let output = work.path().join(name);
        export_with_options(&tools, &project, &output, "balanced", None, &Default::default(), &AtomicBool::new(false), false,
            ExportOptions { format: ExportFormat::Wav, extras: DeliveryExtras { loudness_lufs, ..Default::default() }, ..Default::default() }, |_| {}).unwrap();
        output
    };
    let output = render("Mix.wav", None);
    let pcm = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-f", "s16le", "-c:a", "pcm_s16le", "pipe:1"]).output().unwrap();
    assert!(pcm.status.success());
    assert_eq!(pcm.stdout.len(), 48_000 * 6 * 4);
    let peak = |from: usize, length: usize, channel: usize| -> i16 {
        pcm.stdout.chunks_exact(4).skip(from).take(length).map(|s| i16::from_le_bytes([s[channel * 2], s[channel * 2 + 1]]).abs()).max().unwrap()
    };
    let before = peak(24_000, 24_000, 0);
    assert_eq!(peak(24_000, 24_000, 1), 0);
    assert!(peak(108_000, 24_000, 1) > 1000);
    assert!(peak(108_000, 24_000, 0) < before / 2);
    assert!((peak(216_000, 24_000, 0) - before).abs() < 100);
    let report = measure_loudness(&tools, &project, None).unwrap();
    assert!(report.integrated.is_some() && report.momentary_max.is_some() && report.short_term_max.is_some());
    assert!(report.true_peak.unwrap() < -3.0);
    let normalized = render("Normalized.wav", Some(-16.0));
    let snapshot: Project = serde_json::from_value(json!({
        "version":1,"name":"Measure normalized mix","width":320,"height":240,"fps":24,
        "assets":[tools.probe(&normalized, "normalized".into(), work.path()).unwrap()],
        "tracks":[track("audio","audio")], "clips":[clip("mix","audio","normalized",0.0,6.0)]
    })).unwrap();
    let level = measure_loudness(&tools, &snapshot, None).unwrap().integrated.unwrap();
    assert!((level + 16.0).abs() < 2.5, "integrated loudness {level}");
}

#[test]
fn waveform_sync_decodes_trimmed_recordings_with_different_levels() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut random = 17u32;
    let mut level = 0i16;
    let audio: Vec<_> = (0..112_000).map(|sample| {
        if sample % 880 == 0 {
            random = random.wrapping_mul(1664525).wrapping_add(1013904223);
            level = 1500 + (random >> 22) as i16 * 12;
        }
        if sample % 20 < 10 { level } else { -level }
    }).collect();
    let wave = |name: &str, samples: &[i16], gain: i16| {
        let pcm = work.path().join(format!("{name}.pcm"));
        let wav = work.path().join(format!("{name}.wav"));
        std::fs::write(&pcm, samples.iter().flat_map(|sample| (sample / gain).to_le_bytes()).collect::<Vec<_>>()).unwrap();
        let output = media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "s16le", "-ar", "8000", "-ac", "1", "-i"]).arg(pcm).arg(&wav).output().unwrap();
        assert!(output.status.success(), "{}", media::error_tail(&output.stderr));
        wav
    };
    let reference = wave("camera", &audio, 1);
    let take = wave("recorder", &audio[19_200..], 3);
    let source = |path, start| serde_json::from_value(json!({"path":path, "start": start, "duration": 9})).unwrap();
    let matched = media::audio_sync::sync_audio(&tools, source(reference, 1.0), source(take, 0.2)).unwrap();
    assert!((matched.offset - 1.6).abs() < 0.021, "offset {}", matched.offset);
    assert!(matched.correlation > 0.85, "correlation {}", matched.correlation);
}

#[test]
fn optimized_media_has_seekable_intra_frames_and_keeps_source_timing() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let original = work.path().join("source10bit.mkv");
    let made = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=24:duration=2",
            "-f", "lavfi", "-i", "sine=duration=2", "-c:v", "ffv1", "-pix_fmt", "yuv420p10le",
            "-threads", "1", "-filter_threads", "1", "-c:a", "pcm_s16le"])
        .arg(&original).output().unwrap();
    assert!(made.status.success(), "{}", media::error_tail(&made.stderr));
    let asset = tools.probe(&original, "source".into(), work.path()).unwrap();
    let copy = tools.optimized_media(&asset, work.path()).unwrap();
    assert_ne!(copy, asset.path);
    assert!(asset.path.is_file());
    let probe = tools.probe(&copy, "copy".into(), work.path()).unwrap();
    assert_eq!((probe.width, probe.height, probe.audio), (asset.width, asset.height, asset.audio));
    assert!((probe.duration - asset.duration).abs() < 1.0 / 24.0);
    let frames = media::quiet_cmd(&tools.ffprobe).args([
        "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=key_frame",
        "-of", "csv=p=0",
    ]).arg(copy).output().unwrap();
    assert!(frames.status.success());
    let rows: Vec<_> = String::from_utf8(frames.stdout).unwrap().lines()
        .filter(|line| !line.is_empty()).map(|line| line.trim_end_matches(',').to_owned()).collect();
    assert_eq!(rows.len(), 48);
    assert!(rows.iter().all(|line| line == "1"));
}

#[test]
fn transition_whoosh_is_centered_and_exported_as_effects() {
    use media::{audio_stem_targets, export_with_options, ExportFormat, ExportOptions, StemTarget};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let picture = work.path().join("frame.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=gray:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&picture).status().unwrap().success());
    let source = tools.probe(&picture, "frame".into(), work.path()).unwrap();
    let mut incoming = clip("incoming", "video", "frame", 1.0, 1.0);
    incoming["transition"] = json!({"from":"outgoing","kind":"t041","duration":0.5,"centered":true,"whoosh":true});
    let project: Project = serde_json::from_value(json!({
        "version":1, "name":"Whoosh", "width":320, "height":240, "fps":24, "assets":[source],
        "tracks":[track("video","video")],
        "clips":[clip("outgoing","video","frame",0.0,1.0), incoming]
    })).unwrap();
    let stems = audio_stem_targets(&project, true);
    assert_eq!(stems.len(), 1);
    assert_eq!(stems[0].0, "effects");
    let output = work.path().join("sfx.wav");
    export_with_options(&tools, &project, &output, "balanced", None, &Default::default(), &AtomicBool::new(false),
        false, ExportOptions { format: ExportFormat::Wav, stem: Some(StemTarget::Role("effects".into())),
            ..ExportOptions::default() }, |_| {}).unwrap();
    let decoded = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(output)
        .args(["-f", "s16le", "-ar", "48000", "-ac", "1", "pipe:1"]).output().unwrap();
    assert!(decoded.status.success());
    let pcm: Vec<_> = decoded.stdout.chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]])).collect();
    assert_eq!(pcm.len(), 96_000);
    assert!(pcm[..35_000].iter().all(|n| *n == 0));
    assert!(pcm[43_000..53_000].iter().any(|n| n.abs() > 900));
    assert!(pcm[61_000..].iter().all(|n| *n == 0));
}

#[test]
fn remuxed_captures_are_reimportable_with_duration() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let stream = work.path().join("stream.webm");
    let recorded = media::quiet_cmd(&tools.ffmpeg).args([
        "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:r=15:d=1",
        "-f", "lavfi", "-i", "sine=f=330:d=1", "-c:v", "libvpx", "-threads", "1", "-c:a", "libopus",
        "-f", "webm", "-live", "1",
    ]).arg(&stream).output().unwrap();
    assert!(recorded.status.success(), "{}", media::error_tail(&recorded.stderr));
    for microphone in [false, true] {
        let path = work.path().join(if microphone { "voice.webm" } else { "capture.webm" });
        tools.remux_capture(&stream, &path, microphone).unwrap();
        let asset = tools.probe(&path, "record".into(), work.path()).unwrap();
        assert!((asset.duration - 1.0).abs() < 0.08);
        assert!(asset.audio);
        assert_eq!(asset.kind, if microphone { "audio" } else { "video" });
    }
}

#[test]
fn basic_title_fonts_alignment_and_tint_render_from_saved_properties() {
    use media::{export_with_options, ExportFormat, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let frame = work.path().join("Gray.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v", "error", "-f", "lavfi", "-i", "color=gray:s=320x240", "-frames:v", "1", "-threads", "1"])
        .arg(&frame).status().unwrap().success());
    let source = tools.probe(&frame, "frame".into(), work.path()).unwrap();
    let mut picture = clip("picture", "video", "frame", 0.0, 0.5);
    picture["tint"] = json!(65);
    let mut title = clip("headline", "title", "frame", 0.0, 0.5);
    title["assetId"] = Value::Null;
    title["text"] = json!("Wide title example\nShort");
    title["fontSize"] = json!(12);
    title["textBox"] = json!(true);
    title["textStyleId"] = json!("brand");
    title["textVisual"] = json!({"font":"serif","align":"right","boxColor":"#1A1A1A"});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Appearance","width":320,"height":240,"fps":24,"assets":[source],
        "tracks":[track("title","text"),track("video","video")],"clips":[title,picture],
        "textStyles":[{"id":"brand","name":"Brand","color":"#FFFFFF","fontSize":12}]
    })).unwrap();
    let serialized = serde_json::to_value(&project).unwrap();
    assert_eq!(serialized["clips"][0]["textStyleId"], "brand");
    assert_eq!(serialized["textStyles"][0]["name"], "Brand");
    let render = |project: &Project, name: &str| {
        let path = work.path().join(name);
        export_with_options(&tools, project, &path, "high", None, &Default::default(), &AtomicBool::new(false), false,
            ExportOptions { format: ExportFormat::H264, legacy_fallback: true, ..ExportOptions::default() }, |_| {}).unwrap();
        media::quiet_cmd(&tools.ffmpeg).args(["-v","error","-i"]).arg(path)
            .args(["-frames:v","1","-threads","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"]).output().unwrap().stdout
    };
    let pixels_right = render(&project, "right.mp4");
    let mut left = serialized;
    left["clips"][0]["textVisual"]["align"] = json!("left");
    let pixels_left = render(&serde_json::from_value(left).unwrap(), "left.mp4");
    assert_eq!(pixels_right.len(), 320 * 240 * 3);
    let colored = &pixels_right[0..3];
    assert!(colored[0].saturating_sub(colored[1]) >= 4, "tinted gray {colored:?}");
    assert_ne!(pixels_right, pixels_left);
}

#[test]
fn cinematic_bars_open_hold_and_close_on_the_clip_clock() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let frame = work.path().join("white.png");
    assert!(media::quiet_cmd(&tools.ffmpeg)
        .args(["-v","error","-f","lavfi","-i","color=white:s=320x240","-frames:v","1","-threads","1"])
        .arg(&frame).status().unwrap().success());
    let source = tools.probe(&frame, "white".into(), work.path()).unwrap();
    let mut bars = clip("bars", "overlay", "white", 0.0, 1.0);
    bars["assetId"] = Value::Null;
    bars["letterbox"] = json!({"aspect":"2.39","fade":0.25});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Animated bars","width":320,"height":240,"fps":24,
        "assets":[source],"tracks":[track("overlay","effect"),track("video","video")],
        "clips":[bars,clip("picture","video","white",0.0,1.0)]
    })).unwrap();
    let path = work.path().join("bars.mp4");
    export_project(&tools,&project,&path,"balanced",None,&AtomicBool::new(false),|_|{}).unwrap();
    let decoded = media::quiet_cmd(&tools.ffmpeg).args(["-v","error","-i"]).arg(path)
        .args(["-threads","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"]).output().unwrap();
    assert!(decoded.status.success());
    let pixel = |frame: usize, x: usize, y: usize| decoded.stdout[(frame * 320 * 240 + y * 320 + x) * 3];
    assert!(pixel(0,160,20)>210);
    assert!(pixel(12,160,20)<25 && pixel(12,160,220)<25);
    assert!(pixel(12,160,120)>210);
    assert!(pixel(23,160,20)>200);
}

#[test]
fn animated_gif_import_creates_an_alpha_capable_timed_preview() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let path = work.path().join("Animated.gif");
    let generated = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v","error","-f","lavfi","-i","testsrc2=s=64x48:r=10:d=1","-threads","1","-loop","0"])
        .arg(&path).output().unwrap();
    assert!(generated.status.success(), "{}", media::error_tail(&generated.stderr));
    let asset = tools.probe(&path, "gif".into(), work.path()).unwrap();
    assert_eq!(asset.kind, "video");
    assert!((asset.duration - 1.0).abs() < 0.12);
    let preview = tools.probe(asset.proxy.as_ref().unwrap(), "preview".into(), work.path()).unwrap();
    assert_eq!((preview.width, preview.height), (asset.width, asset.height));
    assert!(preview.duration >= 0.8);
    let frames = media::quiet_cmd(&tools.ffmpeg)
        .args(["-v","error","-i"]).arg(&preview.path)
        .args(["-frames:v","10","-f","framemd5","pipe:1"]).output().unwrap();
    assert!(frames.status.success());
    let text = String::from_utf8(frames.stdout).unwrap();
    let hashes: std::collections::HashSet<_> = text.lines().filter(|line| !line.starts_with('#'))
        .filter_map(|line| line.rsplit(',').next()).collect();
    assert!(hashes.len() > 2);
}

#[test]
fn variable_frame_rate_video_stays_in_sync_after_trim_and_export() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let input = work.path().join("phone-vfr.mp4");
    let made = media::quiet_cmd(&tools.ffmpeg).args([
        "-v","error","-f","lavfi","-i","color=black:s=320x240:r=30:d=2.5",
        "-f","lavfi","-i","aevalsrc=if(gte(t\\,1)\\,0.35*sin(2*PI*440*t)\\,0):s=48000:d=2.5",
        "-vf","drawbox=c=white:t=fill:enable='gte(t,1)',select='eq(mod(n,7),0)+eq(mod(n,5),0)'",
        "-fps_mode","vfr","-c:v","mpeg4","-q:v","3","-c:a","aac","-threads","1",
    ]).arg(&input).output().unwrap();
    assert!(made.status.success(), "{}", media::error_tail(&made.stderr));
    let asset = tools.probe(&input, "phone".into(), work.path()).unwrap();
    let mut item = clip("phone", "video", "phone", 0.0, 2.0);
    item["source"] = json!(0.2);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"VFR phone footage","width":320,"height":240,"fps":30,
        "assets":[asset],"tracks":[track("video","video")],"clips":[item]
    })).unwrap();
    let path = work.path().join("conformed.mp4");
    export_project(&tools, &project, &path,"balanced",None,&AtomicBool::new(false),|_|{}).unwrap();
    let frame = media::quiet_cmd(&tools.ffmpeg).args(["-v","error","-i"]).arg(&path)
        .args(["-an","-vf","scale=2:2,format=gray","-threads","1","-f","rawvideo","pipe:1"]).output().unwrap();
    assert!(frame.status.success(), "{}", media::error_tail(&frame.stderr));
    let picture_at = frame.stdout.chunks_exact(4).position(|pixels| pixels[0] > 150).unwrap() as f64 / 30.0;
    let pcm = media::quiet_cmd(&tools.ffmpeg).args(["-v","error","-i"]).arg(&path)
        .args(["-vn","-ac","1","-ar","48000","-f","s16le","pipe:1"]).output().unwrap();
    assert!(pcm.status.success());
    let sound_at = pcm.stdout.chunks_exact(2).position(|pair| i16::from_le_bytes([pair[0], pair[1]]).abs() > 250).unwrap() as f64 / 48000.0;
    assert!((picture_at - sound_at).abs() < 0.05, "picture {picture_at}, audio {sound_at}");
    assert!((sound_at - 0.8).abs() < 0.035);
}

#[test]
fn split_screen_and_corner_pivot_use_the_same_canvas_positions_on_export() {
    let workspace = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let mut assets = Vec::new();
    for color in ["red", "lime"] {
        let path = workspace.path().join(format!("{color}.png"));
        let output = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i"])
            .arg(format!("color={color}:s=320x240")).args(["-frames:v", "1", "-threads", "1"])
            .arg(&path).output().unwrap();
        assert!(output.status.success(), "{}", media::error_tail(&output.stderr));
        assets.push(tools.probe(&path, color.into(), workspace.path()).unwrap());
    }
    let mut left = clip("left", "left", "red", 0.0, 1.0);
    left["layoutCell"] = json!({"x": 0, "y": 0, "width": 50, "height": 100});
    let mut right = clip("right", "right", "lime", 0.0, 1.0);
    right["layoutCell"] = json!({"x": 50, "y": 0, "width": 50, "height": 100});
    let mut pivot = clip("pivot", "right", "lime", 1.0, 1.0);
    pivot["anchor"] = json!({"x": -50, "y": 0});
    pivot["scale"] = json!(50);
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Picture cells and pivot", "width": 320, "height": 240, "fps": 30,
        "assets": assets, "tracks": [track("left", "video"), track("right", "video")],
        "clips": [left, right, pivot]
    })).unwrap();
    let output = workspace.path().join("cells.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let rgb = |frame: &[u8], x: usize| {
        let i = 3 * (120 * 320 + x);
        [frame[i], frame[i+1], frame[i+2]]
    };
    let split = frame(&tools, "0.2", &output);
    let red = rgb(&split, 20);
    let green = rgb(&split, 305);
    assert!(red[0] > 230 && red[1] < 20, "{red:?}");
    assert!(green[1] > 230 && green[0] < 20, "{green:?}");
    let anchored = frame(&tools, "1.2", &output);
    assert!(rgb(&anchored, 20)[1] > 230);
    assert!(rgb(&anchored, 220).iter().all(|channel| *channel < 20));
}

#[test]
fn delivery_qc_detects_black_frames_luma_and_audio() {
    let workspace = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let path = workspace.path().join("qc.mp4");
    let generated = media::quiet_cmd(&tools.ffmpeg).args([
        "-v", "error", "-f", "lavfi", "-i", "color=black:s=320x240:r=30:d=2",
        "-f", "lavfi", "-i", "sine=f=1000:r=48000:d=2",
        "-vf", "drawbox=c=white:t=fill:enable='gte(t,0.5)'", "-c:v", "mpeg4", "-c:a", "aac", "-threads", "1",
    ]).arg(&path).output().unwrap();
    assert!(generated.status.success(), "{}", media::error_tail(&generated.stderr));
    let report = serde_json::to_value(media::delivery_qc::inspect(&tools, &path).unwrap()).unwrap();
    assert_eq!(report["black"], json!([[0.0, 0.5]]));
    assert_eq!(report["lumaMin"], 16);
    assert_eq!(report["lumaMax"], 235);
    assert!(report["integratedLufs"].as_f64().unwrap() < -15.0);
    assert!(report["truePeakDb"].as_f64().unwrap() < -10.0);
}

#[test]
fn spectral_edits_attenuate_the_selected_frequency_inside_the_time_range() {
    let workspace = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let path = workspace.path().join("tones.wav");
    let generated = media::quiet_cmd(&tools.ffmpeg).args([
        "-v", "error", "-f", "lavfi", "-i", "aevalsrc=0.2*sin(2*PI*440*t)+0.2*sin(2*PI*960*t):s=48000:d=2",
    ]).arg(&path).output().unwrap();
    assert!(generated.status.success(), "{}", media::error_tail(&generated.stderr));
    let asset = tools.probe(&path, "sound".into(), workspace.path()).unwrap();
    let mut item = clip("tone", "audio", "sound", 0.0, 95999.0 / 48000.0);
    item["audioStrip"] = json!({"fx": {"spectralNotches": [{"start": 0.75, "end": 1.5, "low": 410, "high": 470}]}});
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "Tone repair", "width": 320, "height": 240, "fps": 30,
        "assets": [asset], "tracks": [track("audio", "audio")], "clips": [item]
    })).unwrap();
    let output_path = workspace.path().join("repaired.mp4");
    export_project(&tools, &project, &output_path, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let result = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output_path)
        .args(["-vn", "-ac", "1", "-ar", "48000", "-f", "s16le", "pipe:1"]).output().unwrap();
    assert!(result.status.success(), "{}", media::error_tail(&result.stderr));
    let amplitude = |start: usize, frequency: f64| {
        let samples = result.stdout.chunks_exact(2).skip(start).take(12000);
        let (sine, cosine) = samples.enumerate().fold((0.0, 0.0), |(sine, cosine), (i, pair)| {
            let phase = i as f64 * std::f64::consts::TAU * frequency / 48000.0;
            let value = f64::from(i16::from_le_bytes([pair[0], pair[1]]));
            (sine + value * phase.sin(), cosine + value * phase.cos())
        });
        sine.hypot(cosine)
    };
    let before = amplitude(12000, 440.0);
    let repaired = amplitude(48000, 440.0);
    let keep = amplitude(48000, 960.0) / amplitude(12000, 960.0);
    assert!(repaired / before < 0.2, "{before} {repaired}");
    assert!((0.85..1.15).contains(&keep), "{keep}");
}

#[test]
fn reflection_removal_cancels_a_delayed_copy_without_muting_the_direct_sound() {
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let input = work.path().join("echo.wav");
    let generated = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i",
        "aevalsrc='if(between(t,0.01,0.025),0.24*sin(2*PI*1000*t),0)+if(between(t,0.07,0.085),0.12*sin(2*PI*1000*(t-.06)),0)':s=48000:d=0.4",
    ]).arg(&input).output().unwrap();
    assert!(generated.status.success(), "{}", media::error_tail(&generated.stderr));
    let asset = tools.probe(&input, "echo".into(), work.path()).unwrap();
    let mut audio = clip("take", "audio", "echo", 0., 0.4);
    audio["audioStrip"] = json!({"fx":{"reflectionMs":60,"reflectionDepth":50}});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Room repair","width":320,"height":240,"fps":30,
        "assets":[asset],"tracks":[track("audio","audio")],"clips":[audio]
    })).unwrap();
    let output = work.path().join("fixed.mp4");
    export_project(&tools, &project, &output, "fast", None, &AtomicBool::new(false), |_| {}).unwrap();
    let result = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-vn", "-ac", "1", "-ar", "48000", "-f", "s16le", "pipe:1"]).output().unwrap();
    assert!(result.status.success());
    let peak = |at: usize| result.stdout.chunks_exact(2).skip(at).take(700)
        .map(|frame| i16::from_le_bytes([frame[0], frame[1]]).unsigned_abs()).max().unwrap_or(0);
    let (direct, reflected) = (peak(480), peak(3360));
    assert!(direct > 2500 && reflected < direct / 12, "direct={direct}, reflected={reflected}");
}

#[test]
fn stabilization_preserves_a_trimmed_clip_and_audio_with_edge_crop() {
    let workspace = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let path = workspace.path().join("camera-shake.mp4");
    let generated = media::quiet_cmd(&tools.ffmpeg).args([
        "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=356x266:r=30:d=2",
        "-f", "lavfi", "-i", "sine=f=440:r=48000:d=2", "-vf", "crop=320:240:18+10*sin(n):12+8*cos(n)",
        "-c:v", "mpeg4", "-c:a", "aac", "-threads", "1",
    ]).arg(&path).output().unwrap();
    assert!(generated.status.success(), "{}", media::error_tail(&generated.stderr));
    let asset = tools.probe(&path, "camera".into(), workspace.path()).unwrap();
    let output = workspace.path().join("stabilized.mp4");
    let result = tools.stabilize_range(&asset, 0.3, 1.2, 16, 4, -2.0, true, &output, workspace.path()).unwrap();
    assert!((result.duration - 1.2).abs() < 0.05, "{}", result.duration);
    assert!(result.audio);
    let metadata = serde_json::to_value(result).unwrap();
    assert_eq!(metadata["width"], 306);
    assert_eq!(metadata["height"], 230);
    let warped = workspace.path().join("warp-stabilized.mp4");
    let result = tools.warp_stabilize_range(&asset, 0.3, 1.2, 16, 8, 0.5, true, 0.0, true,
        &warped, workspace.path()).unwrap();
    assert!((result.duration - 1.2).abs() < 0.06, "{}", result.duration);
    assert!(result.audio);
    assert_eq!((result.width, result.height), (320, 240));
}

#[test]
fn mp4_embeds_cea708_as_a53_video_data() {
    use media::{export_with_options, DeliveryExtras, ExportRange, ExportOptions};
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let audio = work.path().join("sound.wav");
    assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=3"])
        .arg(&audio).status().unwrap().success());
    let asset = tools.probe(&audio, "tone".into(), work.path()).unwrap();
    let mut caption = clip("title", "captions", "", 1.0, 1.1);
    caption["assetId"] = Value::Null;
    caption["caption"] = json!(true);
    caption["text"] = json!("Cutlane 708\nSecond row");
    let project: Project = serde_json::from_value(json!({
        "version": 1, "name": "708 delivery", "width": 320, "height": 240, "fps": 30, "assets": [asset],
        "tracks": [track("sound","audio"), track("captions","text")], "clips": [clip("a","sound","tone",0.0,3.0),caption],
        "markers": [{"id":"chapter","at":1.25,"name":"Chapter one","color":"#ffffff"}]
    })).unwrap();
    let options = ExportOptions { extras: DeliveryExtras {
        embedded_subtitles: true, broadcast708: true, chapters: true, ..Default::default()
    }, ..Default::default() };
    let output = work.path().join("broadcast708.mp4");
    export_with_options(&tools, &project, &output, "fast", Some(ExportRange { start: 0.5, end: 2.75 }),
        &Default::default(), &AtomicBool::new(false), false, options, |_| {}).unwrap();
    let probe = media::quiet_cmd(&tools.ffprobe).args(["-v", "error", "-show_frames", "-show_chapters", "-show_streams", "-of", "json"])
        .arg(&output).output().unwrap();
    assert!(probe.status.success());
    let value: Value = serde_json::from_slice(&probe.stdout).unwrap();
    let streams = value["streams"].as_array().unwrap();
    assert_eq!(streams[0]["codec_name"], "h264");
    assert_eq!(streams[1]["codec_name"], "aac");
    assert!(value["chapters"].as_array().unwrap().iter().any(|chapter| chapter["tags"]["title"] == "Chapter one"));
    assert!(value["frames"].as_array().unwrap().iter().flat_map(|f| f["side_data_list"].as_array().into_iter().flatten())
        .any(|data| data["side_data_type"].as_str().is_some_and(|kind| kind.contains("Closed Captions"))), "{}", value["streams"]);
    if let Some(extractor) = std::env::var_os("CUTLANE_TEST_CCEXTRACTOR") {
        let transport = work.path().join("transport.ts");
        assert!(media::quiet_cmd(&tools.ffmpeg).args(["-v","error","-i"]).arg(&output)
            .args(["-map","0:v","-map","0:a","-c","copy","-f","mpegts"]).arg(&transport).status().unwrap().success());
        let subtitles = work.path().join("recovered.srt");
        let decode = std::process::Command::new(extractor).arg(&transport)
            .args(["--service", "1", "-out=srt", "-o"]).arg(&subtitles).output().unwrap();
        assert!(decode.status.success(), "{}", media::error_tail(&decode.stderr));
        let content = std::fs::read_dir(work.path()).unwrap().filter_map(|path| path.ok())
            .filter(|file| file.path().extension().is_some_and(|name| name == "srt"))
            .filter_map(|file| std::fs::read_to_string(file.path()).ok()).collect::<Vec<_>>().join("\n");
        assert!(content.contains("Cutlane 708") && content.contains("Second row"), "{content}\n{}", String::from_utf8_lossy(&decode.stdout));
    }
}

#[path = "support/preset_studio_spike.rs"]
mod preset_studio_spike;
