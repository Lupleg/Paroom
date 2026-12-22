use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};

use crate::errors::AppError;

const MAX_TEXT_OVERLAYS: usize = 8;
const MAX_TEXT_LEN: usize = 120;
const MIN_CLIP_MS: i64 = 200;
const MIN_CROP: i64 = 16;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioStatus {
    pub ready: bool,
    pub ffmpeg_path: Option<String>,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaProbe {
    pub duration_ms: i64,
    pub width: i64,
    pub height: i64,
    pub has_audio: bool,
    pub has_video: bool,
    pub fps: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CropRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextOverlay {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub font_size: i64,
    pub color: String,
    pub start_ms: i64,
    pub end_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioEdit {
    pub volume: f64,
    pub muted: bool,
    pub fade_in_ms: i64,
    pub fade_out_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditRequest {
    pub recording_id: String,
    pub start_ms: i64,
    pub end_ms: i64,
    pub crop: Option<CropRect>,
    pub texts: Vec<TextOverlay>,
    pub audio: AudioEdit,
}

#[derive(Debug, Clone)]
pub struct PreparedEdit {
    pub start_ms: i64,
    pub duration_ms: i64,
    pub crop: Option<(i64, i64, i64, i64)>,
    pub texts: Vec<PreparedText>,
    pub audio: AudioEdit,
    pub has_audio: bool,
}

#[derive(Debug, Clone)]
pub struct PreparedText {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub font_size: i64,
    pub color: String,
    pub start_ms: i64,
    pub end_ms: i64,
    pub shadow: bool,
    pub background: bool,
    pub background_color: String,
}

pub fn studio_status() -> StudioStatus {
    match find_tool("ffmpeg") {
        Some(path) if find_tool("ffprobe").is_some() => StudioStatus {
            ready: true,
            ffmpeg_path: Some(path.to_string_lossy().into_owned()),
            detail: "FFmpeg is ready for timeline editing and export.".into(),
        },
        _ => StudioStatus {
            ready: false,
            ffmpeg_path: None,
            detail: "FFmpeg is required to edit recordings. Install FFmpeg, then reopen Paroom."
                .into(),
        },
    }
}

pub fn helper_path(name: &str) -> Option<PathBuf> {
    let file_name = tool_file_name(name);
    let mut candidates = Vec::new();
    if let Ok(explicit) = std::env::var(format!("PAROOM_{}", name.replace('-', "_").to_ascii_uppercase())) {
        candidates.push(PathBuf::from(explicit));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join(&file_name));
            candidates.push(dir.join("helpers").join(&file_name));
            candidates.push(
                dir.join(format!("{name}.app"))
                    .join("Contents/MacOS")
                    .join(&file_name),
            );
        }
    }
    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("helpers/bin")
            .join(&file_name),
    );
    candidates.into_iter().find(|path| path.is_file())
}

pub fn find_tool(name: &str) -> Option<PathBuf> {
    let file_name = tool_file_name(name);
    let mut candidates = Vec::new();
    if let Ok(explicit) = std::env::var(format!("PAROOM_{}", name.to_ascii_uppercase())) {
        candidates.push(PathBuf::from(explicit));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join(&file_name));
            candidates.push(dir.join("bin").join(&file_name));
        }
    }
    candidates.push(PathBuf::from("/opt/homebrew/bin").join(&file_name));
    candidates.push(PathBuf::from("/usr/local/bin").join(&file_name));
    candidates.push(PathBuf::from("/usr/bin").join(&file_name));
    if let Some(path) = std::env::var_os("PATH") {
        candidates.extend(std::env::split_paths(&path).map(|dir| dir.join(&file_name)));
    }
    candidates.into_iter().find(|path| path.is_file())
}

pub fn probe_media(path: &Path) -> Result<MediaProbe, AppError> {
    let ffprobe = find_tool("ffprobe").ok_or_else(|| {
        AppError::Message("FFmpeg is required to inspect this recording.".into())
    })?;
    let output = Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
        ])
        .arg(path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| AppError::Message(format!("Could not inspect the recording. {error}")))?;
    if !output.status.success() {
        return Err(AppError::Message(
            "Paroom could not read that video file.".into(),
        ));
    }
    parse_probe(&output.stdout)
}

pub fn parse_probe(bytes: &[u8]) -> Result<MediaProbe, AppError> {
    let value: serde_json::Value = serde_json::from_slice(bytes)
        .map_err(|_| AppError::Message("The video probe was not valid.".into()))?;
    let streams = value
        .get("streams")
        .and_then(|item| item.as_array())
        .cloned()
        .unwrap_or_default();
    let video = streams.iter().find(|stream| {
        stream.get("codec_type").and_then(|item| item.as_str()) == Some("video")
    });
    let has_audio = streams.iter().any(|stream| {
        stream.get("codec_type").and_then(|item| item.as_str()) == Some("audio")
    });
    let Some(video) = video else {
        if !has_audio {
            return Err(AppError::Message(
                "That file does not contain audio or video.".into(),
            ));
        }
        let duration_ms = duration_ms_from_probe(&value, &serde_json::Value::Null);
        if duration_ms < MIN_CLIP_MS {
            return Err(AppError::Message(
                "That recording is too short to edit.".into(),
            ));
        }
        return Ok(MediaProbe {
            duration_ms,
            width: 0,
            height: 0,
            has_audio: true,
            has_video: false,
            fps: 30.0,
        });
    };
    let width = video
        .get("width")
        .and_then(|item| item.as_i64())
        .unwrap_or(0);
    let height = video
        .get("height")
        .and_then(|item| item.as_i64())
        .unwrap_or(0);
    if width < MIN_CROP || height < MIN_CROP {
        return Err(AppError::Message(
            "That recording is too small to edit.".into(),
        ));
    }
    let duration_ms = duration_ms_from_probe(&value, video);
    if duration_ms < MIN_CLIP_MS {
        return Err(AppError::Message(
            "That recording is too short to edit.".into(),
        ));
    }
    Ok(MediaProbe {
        duration_ms,
        width,
        height,
        has_audio,
        has_video: true,
        fps: fps_from_stream(video),
    })
}

fn fps_from_stream(video: &serde_json::Value) -> f64 {
    let raw = video
        .get("avg_frame_rate")
        .or_else(|| video.get("r_frame_rate"))
        .and_then(|item| item.as_str())
        .unwrap_or("30/1");
    let mut parts = raw.split('/');
    let num = parts.next().and_then(|item| item.parse::<f64>().ok()).unwrap_or(30.0);
    let den = parts.next().and_then(|item| item.parse::<f64>().ok()).unwrap_or(1.0);
    if den == 0.0 {
        30.0
    } else {
        (num / den).clamp(1.0, 120.0)
    }
}

pub fn prepare_edit(request: &EditRequest, probe: &MediaProbe) -> Result<PreparedEdit, AppError> {
    if request.start_ms < 0 || request.end_ms > probe.duration_ms + 40 {
        return Err(AppError::InvalidInput(
            "The cut points must stay inside the recording.".into(),
        ));
    }
    let start_ms = request.start_ms.max(0);
    let end_ms = request.end_ms.min(probe.duration_ms);
    if end_ms - start_ms < MIN_CLIP_MS {
        return Err(AppError::InvalidInput(
            "Keep at least a fifth of a second of video.".into(),
        ));
    }
    let crop = match &request.crop {
        Some(crop) => Some(normalize_crop(crop, probe.width, probe.height)?),
        None => None,
    };
    if request.texts.len() > MAX_TEXT_OVERLAYS {
        return Err(AppError::InvalidInput(
            "Use eight text overlays or fewer.".into(),
        ));
    }
    let mut texts = Vec::new();
    for overlay in &request.texts {
        texts.push(prepare_text(overlay, start_ms, end_ms)?);
    }
    let audio = AudioEdit {
        volume: request.audio.volume.clamp(0.0, 2.0),
        muted: request.audio.muted,
        fade_in_ms: request.audio.fade_in_ms.clamp(0, 10_000),
        fade_out_ms: request.audio.fade_out_ms.clamp(0, 10_000),
    };
    Ok(PreparedEdit {
        start_ms,
        duration_ms: end_ms - start_ms,
        crop,
        texts,
        audio,
        has_audio: probe.has_audio,
    })
}

pub fn ffmpeg_args(
    input: &Path,
    output: &Path,
    edit: &PreparedEdit,
    overlays: &[PathBuf],
    crf: u8,
) -> Result<Vec<String>, AppError> {
    if overlays.len() != edit.texts.len() {
        return Err(AppError::Message(
            "Each text overlay needs a rendered image.".into(),
        ));
    }

    let mut args = vec!["-y".into(), "-i".into(), input.to_string_lossy().into_owned()];
    for overlay in overlays {
        args.push("-loop".into());
        args.push("1".into());
        args.push("-i".into());
        args.push(overlay.to_string_lossy().into_owned());
    }
    args.push("-ss".into());
    args.push(ms_timestamp(edit.start_ms));
    args.push("-t".into());
    args.push(ms_timestamp(edit.duration_ms));

    if overlays.is_empty() {
        if let Some((x, y, width, height)) = edit.crop {
            args.push("-vf".into());
            args.push(format!("crop={width}:{height}:{x}:{y}"));
        }
    } else {
        args.push("-filter_complex".into());
        args.push(overlay_graph(edit, overlays.len()));
        args.push("-map".into());
        args.push("[vout]".into());
        if edit.has_audio && !edit.audio.muted {
            args.push("-map".into());
            args.push("0:a".into());
        }
    }

    if edit.has_audio && !edit.audio.muted {
        let mut audio_filters = vec![format!("volume={:.3}", edit.audio.volume)];
        if edit.audio.fade_in_ms > 0 {
            audio_filters.push(format!(
                "afade=t=in:st=0:d={:.3}",
                edit.audio.fade_in_ms as f64 / 1000.0
            ));
        }
        if edit.audio.fade_out_ms > 0 {
            let fade = edit.audio.fade_out_ms.min(edit.duration_ms);
            let start = (edit.duration_ms - fade).max(0) as f64 / 1000.0;
            audio_filters.push(format!(
                "afade=t=out:st={start:.3}:d={:.3}",
                fade as f64 / 1000.0
            ));
        }
        args.push("-af".into());
        args.push(audio_filters.join(","));
        args.extend(["-c:a".into(), "aac".into(), "-b:a".into(), "160k".into()]);
    } else {
        args.push("-an".into());
    }

    args.extend([
        "-c:v".into(),
        "libx264".into(),
        "-preset".into(),
        "veryfast".into(),
        "-crf".into(),
        crf.to_string(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-movflags".into(),
        "+faststart".into(),
        output.to_string_lossy().into_owned(),
    ]);
    Ok(args)
}

pub fn run_ffmpeg(args: &[String]) -> Result<(), AppError> {
    let ffmpeg = find_tool("ffmpeg")
        .ok_or_else(|| AppError::Message("FFmpeg is required to export this edit.".into()))?;
    let output = Command::new(ffmpeg)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| AppError::Message(format!("Could not start FFmpeg. {error}")))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    let detail = stderr
        .lines()
        .rev()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("FFmpeg could not export the edit.");
    Err(AppError::Message(format!("Export failed. {detail}")))
}

pub fn find_font() -> Option<PathBuf> {
    find_font_named(None)
}

pub fn find_font_named(family: Option<&str>) -> Option<PathBuf> {
    if let Some(family) = family {
        let needle = family.to_ascii_lowercase();
        for path in list_font_files() {
            let name = path
                .file_stem()
                .and_then(|item| item.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if name.contains(&needle) {
                return Some(path);
            }
        }
    }
    const CANDIDATES: &[&str] = &[
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
        "C:\\Windows\\Fonts\\arial.ttf",
        "C:\\Windows\\Fonts\\segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ];
    CANDIDATES
        .iter()
        .map(PathBuf::from)
        .find(|path| path.is_file())
        .or_else(|| list_font_files().into_iter().next())
}

pub fn list_fonts() -> Vec<String> {
    let mut names: Vec<String> = list_font_files()
        .into_iter()
        .filter_map(|path| {
            path.file_stem()
                .and_then(|item| item.to_str())
                .map(|item| item.to_string())
        })
        .collect();
    names.sort();
    names.dedup();
    names.truncate(80);
    names
}

fn list_font_files() -> Vec<PathBuf> {
    let mut roots = vec![
        PathBuf::from("/System/Library/Fonts"),
        PathBuf::from("/System/Library/Fonts/Supplemental"),
        PathBuf::from("/Library/Fonts"),
        PathBuf::from("C:\\Windows\\Fonts"),
        PathBuf::from("/usr/share/fonts/truetype"),
    ];
    if let Ok(home) = std::env::var("HOME") {
        roots.push(PathBuf::from(home).join("Library/Fonts"));
    }
    let mut files = Vec::new();
    for root in roots {
        let Ok(entries) = std::fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let ext = path
                .extension()
                .and_then(|item| item.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if matches!(ext.as_str(), "ttf" | "otf") {
                files.push(path);
            }
        }
    }
    files
}

pub fn crf_for_quality(quality: &str) -> u8 {
    match quality {
        "standard" => 23,
        "maximum" => 18,
        _ => 20,
    }
}

fn prepare_text(
    overlay: &TextOverlay,
    clip_start: i64,
    clip_end: i64,
) -> Result<PreparedText, AppError> {
    let text = overlay.text.trim();
    if text.is_empty() {
        return Err(AppError::InvalidInput("Text overlays cannot be empty.".into()));
    }
    if text.chars().count() > MAX_TEXT_LEN {
        return Err(AppError::InvalidInput(
            "Keep each text overlay to 120 characters.".into(),
        ));
    }
    if !overlay.x.is_finite() || !overlay.y.is_finite() {
        return Err(AppError::InvalidInput(
            "A text overlay position is not valid.".into(),
        ));
    }
    let start_ms = overlay.start_ms.max(clip_start);
    let end_ms = overlay.end_ms.min(clip_end);
    if end_ms - start_ms < 80 {
        return Err(AppError::InvalidInput(
            "Each text overlay needs a visible time range.".into(),
        ));
    }
    Ok(PreparedText {
        text: text.to_string(),
        x: overlay.x.clamp(0.0, 1.0),
        y: overlay.y.clamp(0.0, 1.0),
        font_size: overlay.font_size.clamp(16, 96),
        color: normalize_color(&overlay.color)?,
        start_ms: start_ms - clip_start,
        end_ms: end_ms - clip_start,
        shadow: true,
        background: false,
        background_color: "#000000".into(),
    })
}

fn normalize_crop(crop: &CropRect, width: i64, height: i64) -> Result<(i64, i64, i64, i64), AppError> {
    if ![crop.x, crop.y, crop.width, crop.height]
        .iter()
        .all(|value| value.is_finite())
    {
        return Err(AppError::InvalidInput("The crop area is not valid.".into()));
    }
    let mut x = (crop.x.clamp(0.0, 1.0) * width as f64).round() as i64;
    let mut y = (crop.y.clamp(0.0, 1.0) * height as f64).round() as i64;
    let mut crop_w = (crop.width.clamp(0.0, 1.0) * width as f64).round() as i64;
    let mut crop_h = (crop.height.clamp(0.0, 1.0) * height as f64).round() as i64;
    crop_w = even(crop_w.max(MIN_CROP));
    crop_h = even(crop_h.max(MIN_CROP));
    x = even(x.max(0));
    y = even(y.max(0));
    if x + crop_w > width {
        crop_w = even((width - x).max(MIN_CROP));
    }
    if y + crop_h > height {
        crop_h = even((height - y).max(MIN_CROP));
    }
    if crop_w < MIN_CROP || crop_h < MIN_CROP || x + crop_w > width || y + crop_h > height {
        return Err(AppError::InvalidInput(
            "The crop area must stay inside the video.".into(),
        ));
    }
    if x == 0 && y == 0 && crop_w >= width - 1 && crop_h >= height - 1 {
        return Ok((0, 0, even(width), even(height)));
    }
    Ok((x, y, crop_w, crop_h))
}

fn normalize_color(value: &str) -> Result<String, AppError> {
    let color = value.trim();
    if color.len() == 7
        && color.starts_with('#')
        && color.chars().skip(1).all(|ch| ch.is_ascii_hexdigit())
    {
        return Ok(color.to_ascii_lowercase());
    }
    Err(AppError::InvalidInput(
        "Text color must be a hex value such as #ffffff.".into(),
    ))
}

fn overlay_graph(edit: &PreparedEdit, overlay_count: usize) -> String {
    let mut graph = String::new();
    let mut current = "0:v".to_string();
    if let Some((x, y, width, height)) = edit.crop {
        graph.push_str(&format!("[0:v]crop={width}:{height}:{x}:{y}[base];"));
        current = "base".into();
    }
    for (index, overlay) in edit.texts.iter().enumerate() {
        let next = if index + 1 == overlay_count {
            "vout".to_string()
        } else {
            format!("v{index}")
        };
        graph.push_str(&format!(
            "[{current}][{}:v]overlay=x=(W*{})-(w/2):y=(H*{})-(h/2):enable='between(t,{:.3},{:.3})':eof_action=repeat[{next}];",
            index + 1,
            overlay.x,
            overlay.y,
            overlay.start_ms as f64 / 1000.0,
            overlay.end_ms as f64 / 1000.0
        ));
        current = next;
    }
    graph.trim_end_matches(';').to_string()
}

fn duration_ms_from_probe(root: &serde_json::Value, video: &serde_json::Value) -> i64 {
    let seconds = root
        .pointer("/format/duration")
        .and_then(|item| item.as_str())
        .and_then(|item| item.parse::<f64>().ok())
        .or_else(|| {
            video
                .get("duration")
                .and_then(|item| item.as_str())
                .and_then(|item| item.parse::<f64>().ok())
        })
        .unwrap_or(0.0);
    (seconds * 1000.0).round() as i64
}

fn ms_timestamp(ms: i64) -> String {
    format!("{:.3}", ms.max(0) as f64 / 1000.0)
}

fn even(value: i64) -> i64 {
    value - (value % 2)
}

fn tool_file_name(name: &str) -> String {
    if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn probe() -> MediaProbe {
        MediaProbe {
            duration_ms: 10_000,
            width: 1920,
            height: 1080,
            has_audio: true,
            has_video: true,
            fps: 30.0,
        }
    }

    fn request() -> EditRequest {
        EditRequest {
            recording_id: "rec-1".into(),
            start_ms: 1_000,
            end_ms: 8_000,
            crop: Some(CropRect {
                x: 0.1,
                y: 0.1,
                width: 0.5,
                height: 0.5,
            }),
            texts: vec![TextOverlay {
                text: "Hello: studio".into(),
                x: 0.5,
                y: 0.8,
                font_size: 36,
                color: "#FFFFFF".into(),
                start_ms: 1_500,
                end_ms: 4_000,
            }],
            audio: AudioEdit {
                volume: 0.8,
                muted: false,
                fade_in_ms: 400,
                fade_out_ms: 600,
            },
        }
    }

    #[test]
    fn parse_probe_reads_video_and_audio() {
        let json = br#"{
            "streams": [
                {"codec_type":"video","width":1280,"height":720,"duration":"4.2"},
                {"codec_type":"audio"}
            ],
            "format": {"duration":"4.25"}
        }"#;
        let probe = parse_probe(json).unwrap();
        assert_eq!(probe.width, 1280);
        assert_eq!(probe.height, 720);
        assert_eq!(probe.duration_ms, 4250);
        assert!(probe.has_audio);
        assert!(probe.has_video);
    }

    #[test]
    fn prepare_edit_normalizes_crop_and_text() {
        let prepared = prepare_edit(&request(), &probe()).unwrap();
        assert_eq!(prepared.start_ms, 1_000);
        assert_eq!(prepared.duration_ms, 7_000);
        assert_eq!(prepared.crop, Some((192, 108, 960, 540)));
        assert_eq!(prepared.texts[0].text, "Hello: studio");
        assert_eq!(prepared.texts[0].start_ms, 500);
        assert_eq!(prepared.texts[0].color, "#ffffff");
    }

    #[test]
    fn ffmpeg_args_keep_paths_and_overlay_text() {
        let prepared = prepare_edit(&request(), &probe()).unwrap();
        let args = ffmpeg_args(
            Path::new("/Movies/Paroom/source file.mov"),
            Path::new("/Movies/Paroom/edit.mp4"),
            &prepared,
            &[PathBuf::from("/tmp/title overlay.png")],
            20,
        )
        .unwrap();
        assert!(args.windows(2).any(|pair| pair == ["-i", "/Movies/Paroom/source file.mov"]));
        assert!(args.windows(2).any(|pair| pair == ["-i", "/tmp/title overlay.png"]));
        assert_eq!(args.last().map(String::as_str), Some("/Movies/Paroom/edit.mp4"));
        let filter = args
            .windows(2)
            .find(|pair| pair[0] == "-filter_complex")
            .map(|pair| pair[1].as_str())
            .unwrap();
        assert!(filter.contains("crop=960:540:192:108"));
        assert!(filter.contains("overlay=x=(W*0.5)-(w/2):y=(H*0.8)-(h/2)"));
        assert!(args.iter().any(|arg| arg == "libx264"));
        assert!(args.iter().any(|arg| arg.contains("volume=0.800")));
        assert!(!args.iter().any(|arg| arg.contains("drawtext")));
    }

    #[test]
    fn muted_export_drops_audio() {
        let mut request = request();
        request.audio.muted = true;
        request.texts.clear();
        request.crop = None;
        let prepared = prepare_edit(&request, &probe()).unwrap();
        let args = ffmpeg_args(
            Path::new("/tmp/in.mov"),
            Path::new("/tmp/out.mp4"),
            &prepared,
            &[],
            23,
        )
        .unwrap();
        assert!(args.iter().any(|arg| arg == "-an"));
        assert!(!args.iter().any(|arg| arg == "-af"));
    }

    #[test]
    fn rejects_cut_outside_the_recording() {
        let mut request = request();
        request.start_ms = 9_900;
        request.end_ms = 10_000;
        assert!(prepare_edit(&request, &probe()).is_err());
    }

    #[test]
    fn exports_cut_crop_text_and_audio_when_ffmpeg_is_available() {
        if find_tool("ffmpeg").is_none() || find_tool("ffprobe").is_none() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("paroom-studio-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let input = dir.join("source.mp4");
        let output = dir.join("edit.mp4");
        let generated = std::process::Command::new(find_tool("ffmpeg").unwrap())
            .args([
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=640x360:rate=30:duration=3",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=3",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
            ])
            .arg(&input)
            .output()
            .unwrap();
        assert!(generated.status.success(), "could not create a test clip");

        let probe = probe_media(&input).unwrap();
        assert!(probe.has_audio);
        let request = EditRequest {
            recording_id: "rec-test".into(),
            start_ms: 400,
            end_ms: 2_200,
            crop: Some(CropRect {
                x: 0.1,
                y: 0.1,
                width: 0.8,
                height: 0.8,
            }),
            texts: vec![TextOverlay {
                text: "Studio: cut".into(),
                x: 0.5,
                y: 0.8,
                font_size: 28,
                color: "#ffffff".into(),
                start_ms: 400,
                end_ms: 2_200,
            }],
            audio: AudioEdit {
                volume: 0.7,
                muted: false,
                fade_in_ms: 200,
                fade_out_ms: 200,
            },
        };
        let prepared = prepare_edit(&request, &probe).unwrap();
        let font = find_font().expect("a system font is required for text overlays");
        let overlay = dir.join("title.png");
        crate::engine::text_raster::render_text_png(&prepared.texts[0], &font, &overlay).unwrap();
        let args = ffmpeg_args(&input, &output, &prepared, &[overlay], 23).unwrap();
        run_ffmpeg(&args).unwrap();
        let exported = probe_media(&output).unwrap();
        assert!(exported.duration_ms >= 1_500 && exported.duration_ms <= 2_200);
        assert!(exported.width < probe.width);
        assert!(exported.height < probe.height);
        assert!(exported.has_audio);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
