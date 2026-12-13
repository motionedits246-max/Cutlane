use crate::media::{error_tail, quiet_cmd, str_error, Ffmpeg};
use serde::Serialize;
use std::fs;
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Serialize, Debug, PartialEq)]
pub struct SilenceRange { pub start: f64, pub end: f64 }

#[derive(Clone, Serialize)]
pub struct EdgeSilence { pub head: f64, pub tail: f64 }

pub fn silence_at_edges(ranges: &[SilenceRange], duration: f64) -> Option<EdgeSilence> {
    let head = ranges.first().filter(|span| span.start <= 0.015).map_or(0.0, |span| span.end);
    let tail = ranges.last().filter(|span| span.end >= duration - 0.03).map_or(0.0, |span| duration - span.start);
    (head + tail > 0.0 && head + tail < duration - 0.02).then_some(EdgeSilence { head, tail })
}

pub fn parse_silence(log: &str, duration: f64) -> Vec<SilenceRange> {
    let mut ranges = Vec::new();
    let mut start = None;
    for line in log.lines().filter(|line| line.contains("silencedetect")) {
        let time = |label| line.split_once(label)
            .and_then(|(_, value)| value.split_whitespace().next())
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite())
            .map(|value| value.clamp(0.0, duration));
        if let Some(value) = time("silence_start:") {
            start = Some(value);
        }
        if let (Some(from), Some(end)) = (start, time("silence_end:")) {
            if end > from { ranges.push(SilenceRange { start: from, end }); }
            start = None;
        }
    }
    if let Some(start) = start.filter(|start| *start < duration) {
        ranges.push(SilenceRange { start, end: duration });
    }
    ranges
}

pub fn detect_silence(
    tools: &Ffmpeg, source: &Path, start: f64, seconds: f64, threshold: f64, minimum: f64,
    stop: &AtomicBool,
) -> Result<Vec<SilenceRange>, String> {
    let log = tempfile::NamedTempFile::new().map_err(str_error)?;
    let filter = format!("silencedetect=noise={threshold:.3}dB:d={minimum:.4}");
    let mut child = quiet_cmd(&tools.ffmpeg)
        .args(["-nostdin", "-nostats", "-v", "info", "-ss", &start.to_string(), "-protocol_whitelist", "file,pipe", "-i"])
        .arg(source)
        .args(["-t", &seconds.to_string(), "-map", "0:a:0", "-vn", "-af", &filter, "-f", "null", "-"])
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::from(log.reopen().map_err(str_error)?))
        .spawn().map_err(str_error)?;
    let deadline = Instant::now() + Duration::from_secs(180);
    loop {
        if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err(if stop.load(Ordering::Relaxed) { "Canceled" } else { "Pause analysis timed out." }.into());
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                let bytes = fs::read(log.path()).map_err(str_error)?;
                if !status.success() { return Err(error_tail(&bytes)); }
                return Ok(parse_silence(&String::from_utf8_lossy(&bytes), seconds));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(str_error(error));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_relative_ranges_and_clamps_trailing_silence() {
        let log = "[silencedetect @ test] silence_start: 0.54\n[silencedetect @ test] silence_end: 1.13 | silence_duration: 0.59\n[silencedetect @ test] silence_start: 2.0\n";
        assert_eq!(parse_silence(log, 3.0), vec![SilenceRange { start: 0.54, end: 1.13 }, SilenceRange { start: 2.0, end: 3.0 }]);
        let edges = silence_at_edges(&parse_silence(log, 3.0), 3.0).unwrap();
        assert_eq!((edges.head, edges.tail), (0.0, 1.0));
        assert!(silence_at_edges(&[SilenceRange { start: 0.0, end: 3.0 }], 3.0).is_none());
    }

    #[test]
    fn ffmpeg_finds_pause_inside_trimmed_audio() {
        let tools = Ffmpeg::locate(None);
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("speech.wav");
        let command = quiet_cmd(&tools.ffmpeg)
            .args(["-v", "error", "-f", "lavfi", "-i", "aevalsrc=0.2*sin(2*PI*440*t)*not(between(t\\,1\\,2)):s=16000:d=3"])
            .arg(&file).status().unwrap();
        assert!(command.success());
        let spans = detect_silence(&tools, &file, 0.5, 2.0, -35.0, 0.3, &AtomicBool::new(false)).unwrap();
        assert_eq!(spans.len(), 1);
        assert!((spans[0].start - 0.5).abs() < 0.02);
        assert!((spans[0].end - 1.5).abs() < 0.02);
        let spans = detect_silence(&tools, &file, 1.1, 1.3, -35.0, 0.3, &AtomicBool::new(false)).unwrap();
        let edges = silence_at_edges(&spans, 1.3).unwrap();
        assert!((edges.head - 0.9).abs() < 0.02);
        assert_eq!(edges.tail, 0.0);
    }
}
