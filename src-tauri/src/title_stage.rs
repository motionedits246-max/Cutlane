use super::{str_error, PreparedTitle, TitleFramePlan};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::time::Instant;

struct Sequence {
    plan: TitleFramePlan,
    directory: PathBuf,
    written: usize,
}

impl Sequence {
    fn frame(&self, index: usize) -> PathBuf {
        self.directory.join(format!("{index:07}.png"))
    }
}

pub struct TitleStage {
    storage: tempfile::TempDir,
    sequences: HashMap<usize, Sequence>,
    width: u32,
    height: u32,
    total: usize,
    written: usize,
    last_upload: Instant,
}

impl TitleStage {
    pub fn new(plans: &[TitleFramePlan], width: u32, height: u32) -> Result<Self, String> {
        let storage = tempfile::tempdir().map_err(str_error)?;
        let mut sequences = HashMap::new();
        let mut total = 0usize;
        for plan in plans {
            let directory = storage.path().join(plan.layer.to_string());
            fs::create_dir(&directory).map_err(str_error)?;
            total = total.checked_add(plan.count).ok_or("Too many title frames.")?;
            sequences.insert(plan.layer, Sequence { directory, plan:plan.clone(), written: 0 });
        }
        Ok(Self { storage, sequences, width, height, total, written: 0, last_upload: Instant::now() })
    }

    pub fn complete(&self) -> bool { self.total == self.written }
    pub fn stalled(&self) -> bool { self.last_upload.elapsed().as_secs() > 180 }
    pub fn progress(&self) -> (usize, usize) { (self.written,self.total) }

    pub fn frames(&self) -> Result<HashMap<usize, PreparedTitle>, String> {
        if !self.complete() { return Err("Text animation export has incomplete frames.".into()); }
        Ok(self.sequences.iter().map(|(id, sequence)| (*id, PreparedTitle {
            first: sequence.plan.first,
            path: self.storage.path().join(id.to_string()).join("%07d.png"),
        })).collect())
    }

    pub fn upload(&mut self, layer: usize, offset: usize, data: &[u8]) -> Result<(), String> {
        if data.is_empty() || data.len() > 48 * 1024 * 1024 {
            return Err("Invalid text animation frame batch size.".into());
        }
        let sequence = self.sequences.get_mut(&layer).ok_or("Unknown text animation layer.")?;
        if offset != sequence.written {
            return Err("Text animation frames arrived out of order.".into());
        }
        let mut frames = Vec::new();
        let mut rest = data;
        while !rest.is_empty() {
            if rest.len() < 4 || frames.len() >= 32 || offset + frames.len() >= sequence.plan.count {
                return Err("Invalid text animation frame batch.".into());
            }
            let length = u32::from_le_bytes(rest[..4].try_into().unwrap()) as usize;
            rest = &rest[4..];
            let frame = rest.get(..length).ok_or("Incomplete text animation frame.")?;
            rest = &rest[length..];
            if frame.is_empty() {
                if offset + frames.len() == 0 { return Err("The first text frame must contain an image.".into()); }
            } else if frame.len() < 33 || !frame.starts_with(b"\x89PNG\r\n\x1a\n") || &frame[12..16] != b"IHDR"
                || u32::from_be_bytes(frame[16..20].try_into().unwrap()) != self.width
                || u32::from_be_bytes(frame[20..24].try_into().unwrap()) != self.height {
                return Err("Text animation frame has the wrong canvas format.".into());
            }
            frames.push(frame);
        }

        let mut paths = Vec::new();
        for (index, frame) in frames.iter().enumerate() {
            let index = offset + index;
            let path = sequence.frame(index);
            let write = if frame.is_empty() {
                let previous = sequence.frame(index - 1);
                fs::hard_link(&previous, &path).or_else(|_| fs::copy(previous,&path).map(|_| ()))
            } else {
                fs::OpenOptions::new().write(true).create_new(true).open(&path)
                    .and_then(|mut file| file.write_all(frame))
            };
            paths.push(path);
            if let Err(error) = write {
                for path in paths { let _ = fs::remove_file(path); }
                return Err(str_error(error));
            }
        }
        sequence.written += frames.len();
        self.written += frames.len();
        self.last_upload = Instant::now();
        Ok(())
    }
}

/// Encode a complete, zero-indexed Studio sequence to a standalone opaque clip.
pub fn encode_studio_mp4(tools: &super::Ffmpeg, frames: &PreparedTitle, output: &std::path::Path) -> Result<(), String> {
    if frames.first != 0 { return Err("Preset Studio render must start at frame zero.".into()); }
    let folder = output.parent().ok_or("Preset Studio output has no folder.")?;
    let staging = tempfile::tempdir_in(folder).map_err(str_error)?;
    let target = staging.path().join("studio.mp4");
    let mut error = "No compatible MP4 encoder is installed.".to_owned();
    for codec in tools.encoders()? {
        let mut command = super::quiet_cmd(&tools.ffmpeg);
        command.args(["-nostdin", "-v", "error", "-framerate", "30", "-start_number", "0", "-i"])
            .arg(&frames.path).args(["-an", "-c:v", codec, "-pix_fmt", "yuv420p"]);
        match codec {
            "libx264" => { command.args(["-preset", "veryfast", "-crf", "18"]); }
            "mpeg4" => { command.args(["-q:v", "3"]); }
            _ => { command.args(["-b:v", "12000k"]); }
        }
        let response = command.args(["-movflags", "+faststart", "-y"]).arg(&target)
            .output().map_err(str_error)?;
        if response.status.success() {
            if output.exists() { return Err("Preset Studio output already exists.".into()); }
            return fs::rename(&target, output).map_err(str_error);
        }
        error = format!("{codec}: {}", super::error_tail(&response.stderr));
        let _ = fs::remove_file(&target);
    }
    Err(error)
}
