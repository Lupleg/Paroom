use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;

use crate::engine::edit::{find_tool, probe_media, run_ffmpeg};
use crate::errors::AppError;

static PROXY_LOCK: Mutex<()> = Mutex::new(());

pub fn proxy_path(cache_dir: &Path, source: &Path) -> PathBuf {
    let stem = source
        .file_stem()
        .and_then(|item| item.to_str())
        .unwrap_or("clip");
    let hash = format!("{:x}", md5_like(source));
    cache_dir.join(format!("{stem}-{hash}-proxy.mp4"))
}

pub fn ensure_proxy(source: &Path, cache_dir: &Path) -> Result<PathBuf, AppError> {
    let _guard = PROXY_LOCK
        .lock()
        .map_err(|_| AppError::Message("Could not lock proxy generation.".into()))?;
    std::fs::create_dir_all(cache_dir)?;
    let output = proxy_path(cache_dir, source);
    if proxy_is_current(source, &output) {
        return Ok(output);
    }
    if find_tool("ffmpeg").is_none() {
        return Err(AppError::Message(
            "FFmpeg is required to build a proxy preview.".into(),
        ));
    }
    let partial = output.with_extension("partial.mp4");
    let _ = std::fs::remove_file(&partial);
    let args = vec![
        "-y".into(),
        "-i".into(),
        source.to_string_lossy().into_owned(),
        "-vf".into(),
        "scale=960:-2".into(),
        "-c:v".into(),
        "libx264".into(),
        "-preset".into(),
        "veryfast".into(),
        "-crf".into(),
        "28".into(),
        "-c:a".into(),
        "aac".into(),
        "-b:a".into(),
        "96k".into(),
        "-movflags".into(),
        "+faststart".into(),
        partial.to_string_lossy().into_owned(),
    ];
    run_ffmpeg(&args)?;
    if !proxy_is_readable(&partial) {
        let _ = std::fs::remove_file(&partial);
        return Err(AppError::Message(
            "Paroom could not build a usable preview file.".into(),
        ));
    }
    std::fs::rename(&partial, &output)?;
    Ok(output)
}

fn proxy_is_current(source: &Path, output: &Path) -> bool {
    if !output.is_file() || !proxy_is_readable(output) {
        return false;
    }
    match (source.metadata(), output.metadata()) {
        (Ok(src_meta), Ok(proxy_meta)) => proxy_meta.modified().ok() >= src_meta.modified().ok(),
        _ => false,
    }
}

fn proxy_is_readable(path: &Path) -> bool {
    if probe_media(path).is_err() {
        return false;
    }
    let Some(ffprobe) = find_tool("ffprobe") else {
        return false;
    };
    let Ok(output) = Command::new(ffprobe)
        .args(["-v", "error", "-i"])
        .arg(path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output()
    else {
        return false;
    };
    output.status.success() && output.stderr.is_empty()
}

fn md5_like(path: &Path) -> u64 {
    let text = path.to_string_lossy();
    let mut hash = 0xcbf29ce484222325u64;
    for byte in text.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}
