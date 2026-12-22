use std::path::Path;
use std::process::{Command, Stdio};

use crate::engine::edit::find_tool;
use crate::errors::AppError;

pub fn waveform_peaks(path: &Path, buckets: usize) -> Result<Vec<f32>, AppError> {
    let ffmpeg = find_tool("ffmpeg")
        .ok_or_else(|| AppError::Message("FFmpeg is required to read the waveform.".into()))?;
    let buckets = buckets.clamp(32, 2_000);
    let output = Command::new(ffmpeg)
        .args(["-v", "error", "-i"])
        .arg(path)
        .args(["-ac", "1", "-ar", "4000", "-f", "f32le", "-"])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|error| AppError::Message(format!("Could not read the waveform. {error}")))?;
    if !output.status.success() {
        return Ok(vec![0.0; buckets]);
    }
    let samples: Vec<f32> = output
        .stdout
        .chunks_exact(4)
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]).abs())
        .collect();
    if samples.is_empty() {
        return Ok(vec![0.0; buckets]);
    }
    let mut peaks = vec![0.0f32; buckets];
    for (index, sample) in samples.iter().enumerate() {
        let bucket = index * buckets / samples.len();
        if *sample > peaks[bucket] {
            peaks[bucket] = *sample;
        }
    }
    let max = peaks.iter().copied().fold(0.0f32, f32::max).max(0.0001);
    for peak in &mut peaks {
        *peak = (*peak / max).clamp(0.0, 1.0);
    }
    Ok(peaks)
}
