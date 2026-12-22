use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use crate::engine::edit::{helper_path, run_ffmpeg};
use crate::errors::AppError;

pub fn keyed_path(work_dir: &Path, source: &Path) -> PathBuf {
    let stem = source
        .file_stem()
        .and_then(|item| item.to_str())
        .unwrap_or("clip");
    work_dir.join(format!("{stem}-cutout.mov"))
}

pub fn ensure_cutout(source: &Path, work_dir: &Path) -> Result<PathBuf, AppError> {
    std::fs::create_dir_all(work_dir)?;
    let output = keyed_path(work_dir, source);
    if output.is_file() {
        return Ok(output);
    }
    let helper = helper_path("paroom-segment").ok_or_else(|| {
        AppError::Message(
            "Subject cutout needs the Paroom helper on this Mac. Use chroma key if the helper is unavailable.".into(),
        )
    })?;
    let mask = work_dir.join("mask.mp4");
    let status = Command::new(helper)
        .arg(source)
        .arg(&mask)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| AppError::Message(format!("Could not start subject cutout. {error}")))?;
    if !status.status.success() {
        let detail = String::from_utf8_lossy(&status.stderr);
        return Err(AppError::Message(if detail.trim().is_empty() {
            "Paroom could not isolate the subject in this clip.".into()
        } else {
            detail.trim().to_string()
        }));
    }
    let args = vec![
        "-y".into(),
        "-i".into(),
        source.to_string_lossy().into_owned(),
        "-i".into(),
        mask.to_string_lossy().into_owned(),
        "-filter_complex".into(),
        "[1:v]scale=iw:ih,format=gray[mask];[0:v][mask]alphamerge,format=yuva444p[v]".into(),
        "-map".into(),
        "[v]".into(),
        "-map".into(),
        "0:a?".into(),
        "-c:v".into(),
        "qtrle".into(),
        "-c:a".into(),
        "aac".into(),
        output.to_string_lossy().into_owned(),
    ];
    run_ffmpeg(&args)?;
    Ok(output)
}
