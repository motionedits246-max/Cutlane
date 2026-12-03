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
        if encoder.is_some_and(|encoder| !has_encoder(encoder)) { continue; }
        let path = work.path().join(format!("{}.{}", format.label(), format.extension()));
        let options = ExportOptions { format, bitrate: video.filter(|_| format.video()).map(|_| 600), legacy_fallback: false };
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
