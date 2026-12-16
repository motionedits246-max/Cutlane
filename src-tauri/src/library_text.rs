use serde::{Deserialize, Serialize};
use std::borrow::Cow;

#[path = "title_motion.rs"]
pub(crate) mod title_motion;

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Visual {
    pub animation: Option<title_motion::Settings>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub svg: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lottie: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub svg_draw: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rich: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_image: Option<TitleImage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_fit: Option<TextBoxFit>,
    pub style: Option<String>,
    pub layout: Option<String>,
    pub align: Option<String>,
    pub font: Option<String>,
    pub plate: Option<String>,
    pub box_color: Option<String>,
    pub reveal: Option<String>,
    pub mask: Option<String>,
    pub axis: Option<String>,
    pub reveal_time: Option<f64>,
    pub blur_in: Option<bool>,
    pub scroll_period: Option<f64>,
    pub count: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct TitleImage {
    pub asset_id: String,
    pub x: f64,
    pub y: f64,
    pub zoom: f64,
}

#[derive(Deserialize, Serialize)]
pub(crate) struct TextBoxFit {
    pub width: f64,
    pub height: f64,
}

pub(crate) fn hex(value: &str) -> Option<&str> {
    let value = value.strip_prefix('#').unwrap_or(value);
    (value.len() == 6 && value.bytes().all(|byte| byte.is_ascii_hexdigit())).then_some(value)
}

pub(crate) fn draw_passes(style: Option<&str>, color: &str, size: f64) -> Vec<(String, String, i32, i32)> {
    let fill = format!("0x{color}");
    let pixel = |scale: f64| (scale * size).round().max(1.0) as i32;
    let mut passes = vec![];
    let mut options = String::new();
    match style {
        Some("stroke") => {
            options = format!(":borderw={}:bordercolor={fill}", pixel(0.045));
            return vec![(format!("{fill}@0"), options, 0, 0)];
        }
        Some("sticker") => options = format!(":borderw={}:bordercolor=white:shadowcolor=0x231C24:shadowx={}:shadowy={}", pixel(0.051), pixel(0.06), pixel(0.08)),
        Some("shadow") => options = format!(":shadowcolor=black@0.8:shadowx={}:shadowy={}", pixel(0.04), pixel(0.07)),
        Some("neon" | "glow") => {
            for (r, a) in [(0.19,0.075), (0.1,0.18), (0.045,0.6)] {
                passes.push((format!("{fill}@0"), format!(":borderw={}:bordercolor={fill}@{a}", pixel(r)), 0, 0));
            }
        }
        Some("extrude") => {
            for n in (1..=8).rev() {
                let offset = pixel(n as f64 / 48.0);
                passes.push(("0x352831".into(), String::new(), offset, offset));
            }
        }
        Some("rgb") => {
            let distance = pixel(0.045);
            passes.push(("0xFF3355".into(), String::new(), -distance, 1));
            passes.push(("0x16ECEC".into(), String::new(), distance, -1));
        }
        Some("raised" | "inset") => {
            let (light, dark) = if style == Some("raised") { ("white", "0x20252C") } else { ("0x20252C", "white") };
            let distance = pixel(0.025);
            passes.push((light.into(), String::new(), -distance, -distance));
            passes.push((dark.into(), String::new(), distance, distance));
        }
        _ => {}
    }
    passes.push((fill, options, 0, 0));
    passes
}

pub(crate) fn counter_content(text: &str, visual: &Visual, clock: &str) -> Option<String> {
    let elapsed = format!("max(0,{clock})");
    match visual.count.as_deref()? {
        "timestamp" => Some(format!("%{{eif:floor({elapsed}/3600):d:2}}:%{{eif:mod(floor({elapsed}/60),60):d:2}}:%{{eif:mod(floor({elapsed}),60):d:2}}")),
        mode @ ("countdown" | "counter") => {
            let source = text.trim();
            if source.is_empty() || source.len() > 6 || !source.bytes().all(|byte| byte.is_ascii_digit()) {
                return None;
            }
            let number = source.parse::<u32>().ok()?;
            let expr = if mode == "countdown" { format!("max(0,{number}-floor({elapsed}))") }
                else { format!("floor({number}*min(1,{elapsed}/1.2))") };
            let digits = if mode == "counter" { source.len() } else { 1 };
            Some(format!("%{{eif:{expr}:d:{digits}}}"))
        }
        _ => None,
    }
}

/// Return the prefix and its half-open interval on the clip's local clock.
pub(crate) fn steps<'a>(text: &'a str, visual: &Visual) -> Vec<(Cow<'a, str>, f64, Option<f64>)> {
    let reveal = visual.reveal.as_deref();
    let time = reveal_seconds(visual);
    if reveal == Some("decode") {
        let glyphs: Vec<_> = text.chars().collect();
        let alphabet = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let mut stages = (0..24).map(|step| {
            let locked = glyphs.len() * step / 24;
            let text: String = glyphs.iter().copied().enumerate().map(|(idx, glyph)| {
                if idx < locked || glyph.is_whitespace() {
                    glyph
                } else {
                    alphabet[(idx * 17 + step * 11) % alphabet.len()] as char
                }
            }).collect();
            (Cow::Owned(text), time * step as f64 / 24.0, Some(time * (step + 1) as f64 / 24.0))
        }).collect::<Vec<_>>();
        stages.push((Cow::Borrowed(text), time, None));
        return stages;
    }
    let mut ends = match reveal {
        Some("lines") => text.match_indices('\n').map(|(i, _)| i + 1).collect::<Vec<_>>(),
        Some("words") => {
            let mut indices = text.char_indices().peekable();
            let mut seen_word = false;
            let mut ends = Vec::new();
            while let Some((_, character)) = indices.next() {
                if !character.is_whitespace() {
                    seen_word = true;
                }
                if seen_word && character.is_whitespace() {
                    if let Some((next, character)) = indices.peek() {
                        if !character.is_whitespace() {
                            ends.push(*next);
                            seen_word = false;
                        }
                    }
                }
            }
            ends
        }
        Some("characters" | "erase") => text.char_indices().skip(1).map(|(i, _)| i).collect(),
        _ => return vec![(Cow::Borrowed(text), 0.0, None)],
    };
    if ends.last() != Some(&text.len()) {
        ends.push(text.len());
    }
    let group = ends.len().div_ceil(80).max(1);
    let count = ends.len().div_ceil(group);
    let erase = reveal == Some("erase");
    (0..=count).filter_map(|step| {
        let size = if erase { ends.len().saturating_sub(step * group) } else { (step * group).min(ends.len()) };
        if size == 0 { return None; }
        let time_at = |index| time * index as f64 / count.max(1) as f64;
        Some((Cow::Borrowed(&text[..ends[size - 1]]), time_at(step), (step < count).then(|| time_at(step + 1))))
    }).collect()
}

fn reveal_seconds(visual: &Visual) -> f64 {
    visual.reveal_time.filter(|v| v.is_finite()).unwrap_or(1.0).clamp(0.1, 8.0)
}

pub(crate) fn stagger_alpha(visual: &Visual, line: usize, count: usize, clock: &str) -> String {
    let seconds = reveal_seconds(visual);
    let delay = seconds * 0.65 * line as f64 / count.saturating_sub(1).max(1) as f64;
    format!("clip(({clock}-{delay:.6})/{:.6},0,1)", seconds * 0.35)
}

pub(crate) fn blur_in(visual: &Visual, start: f64, height: u32) -> Option<String> {
    if visual.blur_in != Some(true) {
        return None;
    }
    let seconds = reveal_seconds(visual);
    let passes = (0..6).map(|phase| {
        let from = start + seconds * phase as f64 / 6.0;
        let to = from + seconds / 6.0;
        let strength = 1.0 - phase as f64 / 6.0;
        let sigma = height as f64 * 0.008 * strength * strength;
        format!("gblur=sigma={sigma:.6}:steps=2:enable='gte(t,{from:.6})*lt(t,{to:.6})'")
    }).collect::<Vec<_>>().join(",");
    Some(format!("format=gbrap,premultiply=inplace=1,{passes},unpremultiply=inplace=1"))
}

pub(crate) fn mask(visual: &Visual, start: f64, length: f64) -> Option<String> {
    let name = visual.mask.as_deref()?;
    let seconds = reveal_seconds(visual);
    let local = format!("(T-({start:.6}))");
    let progress = if name == "erase" { format!("clip(({length:.6}-{local})/{seconds:.6},0,1)") }
        else { format!("clip({local}/{seconds:.6},0,1)") };
    let rank = match name {
        "left" | "erase" => "X/W",
        "right" => "1-X/W",
        "down" | "scan" => "Y/H",
        "up" => "1-Y/H",
        "diagonal" => "(X/W+Y/H)/2",
        "iris" => "hypot(2*X/W-1,2*Y/H-1)/sqrt(2)",
        "curtain" => "abs(2*X/W-1)",
        "shutter" => "mod(8*Y/H,1)",
        _ => return None,
    };
    let fade = if name == "scan" { format!("clip((1.05*({progress})-({rank}))/.05,0,1)") }
        else { format!("lte({rank},{progress})") };
    let matte = format!("if(lte({progress},0),0,if(gte({progress},1),1,{fade}))");
    let end = start + length;
    let (before, after) = if name == "erase" { ((end - seconds).max(start), end) }
        else { (start, (start + seconds).min(end)) };
    Some(format!("geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*({matte})':enable='between(t,{before:.6},{after:.6})'"))
}

pub(crate) fn stretch(visual: &Visual, start: f64) -> Option<String> {
    let seconds = reveal_seconds(visual);
    let end = start + seconds;
    let p = format!("clip((T-({start:.6}))/{seconds:.6},0,1)");
    let scale = format!("max(.01,({p})*({p})*(3-2*({p})))");
    let (x, y) = match visual.axis.as_deref()? {
        "width" => (format!("(X-W/2)/({scale})+W/2"), "Y".to_owned()),
        "height" => ("X".to_owned(), format!("(Y-H/2)/({scale})+H/2")),
        _ => return None,
    };
    let coords = format!("st(0,{x});st(1,{y})");
    Some(format!("geq=r='{coords};r(ld(0),ld(1))':g='{coords};g(ld(0),ld(1))':b='{coords};b(ld(0),ld(1))':a='{coords};if(between(ld(0),0,W-1)*between(ld(1),0,H-1),alpha(ld(0),ld(1)),0)':enable='between(t,{start:.6},{end:.6})'"))
}
