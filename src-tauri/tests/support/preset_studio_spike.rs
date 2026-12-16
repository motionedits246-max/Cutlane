use super::{clip, media, track, AtomicBool, Ffmpeg, Project, Value, json};

// Included by timeline_render: exercises the real Windows staging and final video path.
#[test]
fn preset_studio_indexed_frames_survive_native_stage_and_export() {
    use media::title_stage::TitleStage;
    use std::{fs, path::PathBuf, process::Command};

    const WIDTH: u32 = 1920;
    const HEIGHT: u32 = 1080;
    let work = tempfile::tempdir().unwrap();
    let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../scripts/check-preset-studio-spike.mjs");
    let generator = Command::new("node").arg(script).arg(work.path()).output().unwrap();
    assert!(generator.status.success(), "fixture generation: {}",
        String::from_utf8_lossy(&generator.stderr));
    let tools = Ffmpeg::locate(None);
    let mut title = clip("studio", "text", "unused", 2. / 30., 5. / 30.);
    title["assetId"] = Value::Null;
    title["text"] = json!("Indexed preset fixture");
    title["textVisual"] = json!({"animation":{"id":"ta047","parameters":{"accent":"#aa2200"}}});
    let mut tail = clip("tail", "text", "unused", 7. / 30., 2. / 30.);
    tail["assetId"] = Value::Null;
    tail["text"] = json!("");
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Preset Studio slice zero","width":WIDTH,"height":HEIGHT,"fps":30,
        "assets":[],"tracks":[track("text","text")],"clips":[title,tail]
    })).unwrap();
    let plans = media::title_frame_plan(&project, None);
    assert_eq!(plans.len(), 1);
    let plan = &plans[0];
    assert_eq!((plan.first, plan.count), (2, 5));

    let mut stage = TitleStage::new(&plans, WIDTH, HEIGHT).unwrap();
    let first = fs::read(work.path().join("part0.batch")).unwrap();
    let second = fs::read(work.path().join("part1.batch")).unwrap();
    assert!(stage.upload(plan.layer, 2, &second).is_err());
    stage.upload(plan.layer, 0, &first).unwrap();
    assert_eq!(stage.progress(), (2, 5));
    assert!(stage.frames().is_err());
    stage.upload(plan.layer, 2, &second).unwrap();
    let prepared = stage.frames().unwrap();
    let directory = prepared[&plan.layer].path.parent().unwrap();

    for index in [0, 2, 4] {
        let png = directory.join(format!("{index:07}.png"));
        let decoded = media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-i"]).arg(png)
            .args(["-frames:v", "1", "-threads", "1", "-pix_fmt", "rgba", "-f", "rawvideo", "-"])
            .output().unwrap();
        assert!(decoded.status.success(), "staged PNG decode: {}", String::from_utf8_lossy(&decoded.stderr));
        let expected = fs::read(work.path().join(format!("expect{index}.rgba"))).unwrap();
        assert_eq!(decoded.stdout.len(), (WIDTH * HEIGHT * 4) as usize);
        assert!(decoded.stdout == expected, "lossless RGBA mismatch for staged frame {index}");
    }

    let output = work.path().join("preset-spike.mp4");
    media::export_with_titles(&tools, &project, &output, "fast", None, &prepared,
        &AtomicBool::new(false), |_| {}).unwrap();
    let probe = media::quiet_cmd(&tools.ffprobe)
        .args(["-v", "error", "-select_streams", "v:0", "-show_frames",
            "-show_entries", "frame=best_effort_timestamp_time", "-of", "json"])
        .arg(&output).output().unwrap();
    assert!(probe.status.success(), "timestamp probe: {}", String::from_utf8_lossy(&probe.stderr));
    let timestamps: Value = serde_json::from_slice(&probe.stdout).unwrap();
    let timestamps = timestamps["frames"].as_array().unwrap();
    assert_eq!(timestamps.len(), 9);
    for (index, data) in timestamps.iter().enumerate() {
        let time: f64 = data["best_effort_timestamp_time"].as_str().unwrap().parse().unwrap();
        assert!((time - index as f64 / 30.).abs() < 0.000002, "frame {index}: {time}");
    }
    let video = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-an", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        .output().unwrap();
    assert!(video.status.success(), "final decode: {}", String::from_utf8_lossy(&video.stderr));
    let frame_bytes = (WIDTH * HEIGHT * 3) as usize;
    assert_eq!(video.stdout.len(), 9 * frame_bytes, "1080p export must retain all nine frames");
    let pixel = |frame: usize, x: usize, y: usize| {
        let offset = frame * frame_bytes + (y * WIDTH as usize + x) * 3;
        let p = &video.stdout[offset..offset + 3];
        [p[0], p[1], p[2]]
    };
    let close = |actual: [u8; 3], expected: [u8; 3], tol| {
        assert!(actual.into_iter().zip(expected).all(|(a,b)| a.abs_diff(b) <= tol),
            "{actual:?} not within {tol} of {expected:?}");
    };
    close(pixel(1, 480, 270), [0, 0, 0], 14);
    close(pixel(2, 480, 270), [240, 20, 12], 24);
    close(pixel(4, 480, 270), [126, 30, 126], 24);
    close(pixel(6, 480, 270), [12, 40, 240], 24);
    close(pixel(6, 1440, 270), [128, 0, 128], 24);
    close(pixel(6, 480, 810), [0, 0, 0], 14);
    close(pixel(7, 480, 270), [0, 0, 0], 14);
}


#[test]
fn preset_studio_encode_opaque_clip_with_exact_frame_count() {
    use media::title_stage::{encode_studio_mp4, TitleStage};
    use std::{fs, path::PathBuf, process::Command};
    let work = tempfile::tempdir().unwrap();
    let script = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../scripts/check-preset-studio-spike.mjs");
    let generator = Command::new("node").arg(script).arg(work.path()).output().unwrap();
    assert!(generator.status.success(), "{}", String::from_utf8_lossy(&generator.stderr));

    let plan = media::TitleFramePlan { layer: 0, clip_id: "studio".into(), origin: 0.0, first: 0, count: 5, raster: false };
    let mut stage = TitleStage::new(&[plan], 1920, 1080).unwrap();
    stage.upload(0, 0, &fs::read(work.path().join("part0.batch")).unwrap()).unwrap();
    stage.upload(0, 2, &fs::read(work.path().join("part1.batch")).unwrap()).unwrap();
    let output = work.path().join("studio.mp4");
    let tools = Ffmpeg::locate(None);
    encode_studio_mp4(&tools, &stage.frames().unwrap()[&0], &output).unwrap();
    let video = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&output)
        .args(["-an", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        .output().unwrap();
    assert!(video.status.success(), "{}", String::from_utf8_lossy(&video.stderr));
    let frame = 1920 * 1080 * 3;
    assert_eq!(video.stdout.len(), 5 * frame);
    let sample = |index: usize, rgb: [u8; 3]| {
        let offset = index * frame + (270 * 1920 + 480) * 3;
        assert!(video.stdout[offset..offset+3].iter().copied().zip(rgb).all(|(actual, expected)| actual.abs_diff(expected) < 24));
    };
    sample(0, [240, 20, 12]);
    sample(2, [126, 30, 126]);
    sample(4, [12, 40, 240]);
}

#[test]
fn studio_image_fill_survives_project_serialization_and_requires_canvas_frames() {
    let mut title = clip("photo-title", "text", "unused", 0.25, 1.);
    title["assetId"] = Value::Null;
    title["text"] = json!("नमस्ते");
    // No rich style is present; the image binding itself must request staging.
    let fill = json!({"assetId":"still-source","x":24.0,"y":-11.0,"zoom":175.0});
    title["textVisual"] = json!({"titleImage":fill});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Image title","width":320,"height":240,"fps":24,
        "assets":[],"tracks":[track("text","text")],"clips":[title]
    })).unwrap();
    let saved = serde_json::to_value(&project).unwrap();
    assert_eq!(saved["clips"][0]["textVisual"]["titleImage"], fill);
    let reopened: Project = serde_json::from_value(saved).unwrap();
    let plans = media::title_frame_plan(&reopened, None);
    assert_eq!(plans.len(), 1);
    assert_eq!((plans[0].clip_id.as_str(), plans[0].first, plans[0].count), ("photo-title", 6, 24));
}

#[test]
fn studio_transition_stages_only_centered_cut_frames_without_changing_duration() {
    use media::title_stage::TitleStage;
    let work = tempfile::tempdir().unwrap();
    let tools = Ffmpeg::locate(None);
    let plate = |name: &str, color: &str| {
        let path = work.path().join(format!("{name}.png"));
        let rendered = media::quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", &format!("color={color}:s=432x242"), "-frames:v", "1", "-threads", "1"])
            .arg(&path).output().unwrap();
        assert!(rendered.status.success(), "{}", String::from_utf8_lossy(&rendered.stderr));
        path
    };
    let red = tools.probe(&plate("a", "red"), "a".into(), work.path()).unwrap();
    let blue = tools.probe(&plate("b", "blue"), "b".into(), work.path()).unwrap();
    let a = clip("out", "video", "a", 0.0, 0.5);
    let mut b = clip("in", "video", "b", 0.5, 0.5);
    b["transition"] = json!({"from":"out","kind":"studio-dissolve","duration":0.25,"centered":true});
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Studio transition","width":432,"height":242,"fps":24,
        "assets":[red,blue],"tracks":[track("video","video")],"clips":[a,b]
    })).unwrap();
    project.validate().unwrap();
    let plans = media::title_frame_plan(&project, None);
    assert_eq!(plans.len(), 1);
    assert_eq!((plans[0].clip_id.as_str(), plans[0].first, plans[0].count), ("in", 9, 6));
    let mut stage = TitleStage::new(&plans, 432, 242).unwrap();
    let green = std::fs::read(plate("composite", "lime")).unwrap();
    let mut batch = (green.len() as u32).to_le_bytes().to_vec();
    batch.extend(green);
    batch.resize(batch.len() + 4 * (plans[0].count - 1), 0);
    stage.upload(plans[0].layer, 0, &batch).unwrap();
    let out = work.path().join("studio-cut.mp4");
    media::export_with_titles(&tools, &project, &out, "fast", None, &stage.frames().unwrap(),
        &AtomicBool::new(false), |_| {}).unwrap();
    let video = media::quiet_cmd(&tools.ffmpeg).args(["-v", "error", "-i"]).arg(&out)
        .args(["-an", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
        .output().unwrap();
    assert!(video.status.success(), "{}", String::from_utf8_lossy(&video.stderr));
    let frame = 432 * 242 * 3;
    assert_eq!(video.stdout.len(), 24 * frame);
    let p = |index, channel| video.stdout[index * frame + (121 * 432 + 216) * 3 + channel];
    assert!(p(8, 0) > 210);
    assert!(p(9, 1) > 210 && p(14, 1) > 210);
    assert!(p(15, 2) > 210);
}

#[test]
fn studio_title_finish_and_hold_keys_survive_reopen_and_request_staging() {
    let mut title = clip("studio-finish", "text", "unused", 0.0, 2.0);
    title["assetId"] = Value::Null;
    title["text"] = json!("नमस्ते العربية 👩‍💻");
    let rich = json!({
        "direction":"auto","path":"straight",
        "appearance":{
            "outline":{"color":"#ff0000","weight":8},
            "shadow":{"color":"#111111","blur":12,"distance":8},
            "gradientStop":{"color":"#00ff00","position":0.4}
        },
        "spans":[{"from":0,"to":6000,"style":"Gradient","color":"#abcdef","accent":"#012345"}]
    });
    title["textVisual"] = json!({"rich":rich});
    title["keys"] = json!([{"at":0.5,"scale":100.0},{"at":1.0,"scale":106.0},{"at":1.5,"scale":100.0}]);
    let project: Project = serde_json::from_value(json!({
        "version":1,"name":"Title finish","width":720,"height":406,"fps":24,
        "assets":[],"tracks":[track("text","text")],"clips":[title]
    })).unwrap();
    project.validate().unwrap();
    let saved = serde_json::to_value(&project).unwrap();
    assert_eq!(saved["clips"][0]["textVisual"]["rich"], rich);
    assert_eq!(saved["clips"][0]["keys"][1]["scale"], json!(106.0));
    let reopened: Project = serde_json::from_value(saved).unwrap();
    let plans = media::title_frame_plan(&reopened, None);
    assert_eq!(plans.len(), 1);
    assert_eq!((plans[0].clip_id.as_str(), plans[0].first, plans[0].count),
        ("studio-finish", 0, 48));
}
