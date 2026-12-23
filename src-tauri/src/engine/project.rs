use serde::{Deserialize, Serialize};

use crate::engine::edit::{CropRect, MediaProbe};
use crate::errors::AppError;

const MIN_CLIP_MS: i64 = 80;
const MAX_CLIPS: usize = 48;
const MAX_TRACKS: usize = 8;
const MAX_TITLES: usize = 24;
const MAX_CAPTIONS: usize = 400;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioProject {
    pub recording_id: String,
    pub title: String,
    pub aspect: String,
    pub canvas_width: i64,
    pub canvas_height: i64,
    pub fps: i64,
    pub focus_x: f64,
    pub focus_y: f64,
    pub tracks: Vec<Track>,
    pub clips: Vec<Clip>,
    pub titles: Vec<Title>,
    pub captions: Vec<Caption>,
    pub color: ColorGrade,
    pub lut: Option<String>,
    pub mix: Mix,
    pub export: ExportSettings,
    pub use_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub muted: bool,
    pub locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub id: String,
    pub track_id: String,
    pub recording_id: Option<String>,
    pub source_path: String,
    pub timeline_start_ms: i64,
    pub source_in_ms: i64,
    pub source_out_ms: i64,
    #[serde(default)]
    pub source_duration_ms: i64,
    pub speed: f64,
    pub reverse: bool,
    pub volume: f64,
    pub muted: bool,
    pub fade_in_ms: i64,
    pub fade_out_ms: i64,
    pub transform: Transform,
    pub keyframes: Vec<Keyframe>,
    pub transition: Option<Transition>,
    pub chroma: Option<ChromaKey>,
    pub remove_background: bool,
    pub noise_reduction: bool,
    pub crop: Option<CropRect>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transform {
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub rotation: f64,
    pub opacity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Keyframe {
    pub time_ms: i64,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub rotation: f64,
    pub opacity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transition {
    pub kind: String,
    pub duration_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChromaKey {
    pub color: String,
    pub similarity: f64,
    pub blend: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Title {
    pub id: String,
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub font_size: i64,
    pub color: String,
    pub font_family: String,
    pub shadow: bool,
    pub background: bool,
    pub background_color: String,
    pub start_ms: i64,
    pub end_ms: i64,
    pub motion: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Caption {
    pub id: String,
    pub text: String,
    pub start_ms: i64,
    pub end_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColorGrade {
    pub exposure: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub temperature: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mix {
    pub ducking: bool,
    pub duck_amount: f64,
    pub master_volume: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSettings {
    pub preset: String,
    pub width: i64,
    pub height: i64,
    pub fps: i64,
    pub bitrate_kbps: i64,
    pub codec: String,
}

impl Clip {
    pub fn source_duration_ms(&self) -> i64 {
        (self.source_out_ms - self.source_in_ms).max(0)
    }

    pub fn timeline_duration_ms(&self) -> i64 {
        let speed = self.speed.clamp(0.25, 4.0);
        ((self.source_duration_ms() as f64) / speed).round() as i64
    }

    pub fn timeline_end_ms(&self) -> i64 {
        self.timeline_start_ms + self.timeline_duration_ms()
    }
}

pub fn canvas_for_aspect(aspect: &str) -> (i64, i64) {
    match aspect {
        "9:16" => (1080, 1920),
        "1:1" => (1080, 1080),
        _ => (1920, 1080),
    }
}

pub fn default_project(
    recording_id: &str,
    title: &str,
    path: &str,
    probe: &MediaProbe,
) -> StudioProject {
    let (canvas_width, canvas_height) = canvas_for_aspect("16:9");
    StudioProject {
        recording_id: recording_id.into(),
        title: title.into(),
        aspect: "16:9".into(),
        canvas_width,
        canvas_height,
        fps: probe.fps.round() as i64,
        focus_x: 0.5,
        focus_y: 0.5,
        tracks: vec![
            Track {
                id: "v1".into(),
                kind: "video".into(),
                name: "Video".into(),
                muted: false,
                locked: false,
            },
            Track {
                id: "v2".into(),
                kind: "overlay".into(),
                name: "B-roll".into(),
                muted: false,
                locked: false,
            },
            Track {
                id: "a1".into(),
                kind: "audio".into(),
                name: "Voice".into(),
                muted: false,
                locked: false,
            },
            Track {
                id: "a2".into(),
                kind: "audio".into(),
                name: "Music".into(),
                muted: false,
                locked: false,
            },
        ],
        clips: vec![Clip {
            id: "clip-main".into(),
            track_id: "v1".into(),
            recording_id: Some(recording_id.into()),
            source_path: path.into(),
            timeline_start_ms: 0,
            source_in_ms: 0,
            source_out_ms: probe.duration_ms,
            source_duration_ms: probe.duration_ms,
            speed: 1.0,
            reverse: false,
            volume: 1.0,
            muted: false,
            fade_in_ms: 0,
            fade_out_ms: 0,
            transform: Transform {
                x: 0.5,
                y: 0.5,
                scale: 1.0,
                rotation: 0.0,
                opacity: 1.0,
            },
            keyframes: Vec::new(),
            transition: None,
            chroma: None,
            remove_background: false,
            noise_reduction: false,
            crop: None,
        }],
        titles: Vec::new(),
        captions: Vec::new(),
        color: ColorGrade {
            exposure: 0.0,
            contrast: 1.0,
            saturation: 1.0,
            temperature: 0.0,
        },
        lut: None,
        mix: Mix {
            ducking: false,
            duck_amount: 0.35,
            master_volume: 1.0,
        },
        export: ExportSettings {
            preset: "1080p".into(),
            width: canvas_width,
            height: canvas_height,
            fps: 30,
            bitrate_kbps: 12_000,
            codec: "h264".into(),
        },
        use_proxy: probe.width >= 2560 || probe.height >= 1440,
    }
}

pub fn timeline_duration_ms(project: &StudioProject) -> i64 {
    let clips = project
        .clips
        .iter()
        .map(Clip::timeline_end_ms)
        .max()
        .unwrap_or(0);
    let titles = project.titles.iter().map(|item| item.end_ms).max().unwrap_or(0);
    let captions = project
        .captions
        .iter()
        .map(|item| item.end_ms)
        .max()
        .unwrap_or(0);
    clips.max(titles).max(captions).max(MIN_CLIP_MS)
}

pub fn validate_project(project: &StudioProject) -> Result<(), AppError> {
    if project.tracks.is_empty() || project.tracks.len() > MAX_TRACKS {
        return Err(AppError::InvalidInput(
            "Use between one and eight tracks.".into(),
        ));
    }
    if project.clips.is_empty() || project.clips.len() > MAX_CLIPS {
        return Err(AppError::InvalidInput(
            "Keep between one and forty-eight clips on the timeline.".into(),
        ));
    }
    if project.titles.len() > MAX_TITLES {
        return Err(AppError::InvalidInput("Use 24 titles or fewer.".into()));
    }
    if project.captions.len() > MAX_CAPTIONS {
        return Err(AppError::InvalidInput("Use 400 captions or fewer.".into()));
    }
    if !matches!(project.aspect.as_str(), "16:9" | "9:16" | "1:1") {
        return Err(AppError::InvalidInput(
            "Aspect ratio must be 16:9, 9:16, or 1:1.".into(),
        ));
    }
    if !matches!(project.export.codec.as_str(), "h264" | "h265") {
        return Err(AppError::InvalidInput("Export codec must be H.264 or H.265.".into()));
    }
    if ![24, 30, 60].contains(&project.export.fps) {
        return Err(AppError::InvalidInput(
            "Export frame rate must be 24, 30, or 60.".into(),
        ));
    }
    for clip in &project.clips {
        if clip.source_out_ms - clip.source_in_ms < MIN_CLIP_MS {
            return Err(AppError::InvalidInput(
                "Each clip needs a usable source range.".into(),
            ));
        }
        if clip.speed < 0.25 || clip.speed > 4.0 {
            return Err(AppError::InvalidInput(
                "Clip speed must stay between 0.25x and 4x.".into(),
            ));
        }
        if clip.source_path.trim().is_empty() {
            return Err(AppError::InvalidInput("A clip is missing its media file.".into()));
        }
        if !project.tracks.iter().any(|track| track.id == clip.track_id) {
            return Err(AppError::InvalidInput(
                "A clip is placed on an unknown track.".into(),
            ));
        }
    }
    Ok(())
}

pub fn even(value: i64) -> i64 {
    value - (value % 2)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::edit::MediaProbe;

    #[test]
    fn default_project_places_the_recording_on_the_video_track() {
        let probe = MediaProbe {
            duration_ms: 4_000,
            width: 1920,
            height: 1080,
            has_audio: true,
            has_video: true,
            fps: 30.0,
        };
        let project = default_project("rec-1", "Demo", "/tmp/demo.mp4", &probe);
        assert_eq!(project.clips.len(), 1);
        assert_eq!(timeline_duration_ms(&project), 4_000);
        validate_project(&project).unwrap();
    }

    #[test]
    fn speed_changes_timeline_length() {
        let mut clip = default_project(
            "rec-1",
            "Demo",
            "/tmp/demo.mp4",
            &MediaProbe {
                duration_ms: 4_000,
                width: 1280,
                height: 720,
                has_audio: true,
                has_video: true,
                fps: 30.0,
            },
        )
        .clips
        .remove(0);
        clip.speed = 2.0;
        assert_eq!(clip.timeline_duration_ms(), 2_000);
    }
}
