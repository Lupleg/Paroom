use std::path::Path;
use std::process::{Command, Stdio};

use serde::Deserialize;

use crate::engine::edit::{find_tool, helper_path};
use crate::engine::project::Caption;
use crate::errors::AppError;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HelperCue {
    text: String,
    start_ms: i64,
    end_ms: i64,
}

pub fn transcribe_media(path: &Path, work_dir: &Path) -> Result<Vec<Caption>, AppError> {
    std::fs::create_dir_all(work_dir)?;
    let wav = work_dir.join("speech.wav");
    extract_wav(path, &wav)?;
    let helper = helper_path("paroom-transcribe").ok_or_else(|| {
        AppError::Message(
            "On-device captioning is not available in this build. Speech recognition needs the Paroom helper on macOS.".into(),
        )
    })?;
    let output = Command::new(&helper)
        .arg(&wav)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| AppError::Message(format!("Could not start captioning. {error}")))?;
    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr);
        let message = detail.trim();
        return Err(AppError::Message(if message.is_empty() {
            "Paroom could not transcribe this recording on this computer.".into()
        } else {
            message.to_string()
        }));
    }
    let cues: Vec<HelperCue> = serde_json::from_slice(&output.stdout).map_err(|_| {
        AppError::Message("The caption helper returned unreadable text.".into())
    })?;
    Ok(cues
        .into_iter()
        .enumerate()
        .filter(|(_, cue)| !cue.text.trim().is_empty() && cue.end_ms > cue.start_ms)
        .map(|(index, cue)| Caption {
            id: format!("cap-{index}"),
            text: cue.text.trim().chars().take(120).collect(),
            start_ms: cue.start_ms.max(0),
            end_ms: cue.end_ms.max(cue.start_ms + 200),
        })
        .collect())
}

fn extract_wav(input: &Path, output: &Path) -> Result<(), AppError> {
    let ffmpeg = find_tool("ffmpeg")
        .ok_or_else(|| AppError::Message("FFmpeg is required to caption this recording.".into()))?;
    let status = Command::new(ffmpeg)
        .args(["-y", "-i"])
        .arg(input)
        .args(["-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"])
        .arg(output)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| AppError::Message(format!("Could not extract speech audio. {error}")))?;
    if status.success() {
        Ok(())
    } else {
        Err(AppError::Message(
            "This recording has no audio to caption.".into(),
        ))
    }
}
