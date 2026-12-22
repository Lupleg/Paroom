use std::path::{Path, PathBuf};

use crate::engine::edit::{find_tool, run_ffmpeg};
use crate::errors::AppError;

pub fn proxy_path(cache_dir: &Path, source: &Path) -> PathBuf {
    let stem = source
        .file_stem()
        .and_then(|item| item.to_str())
        .unwrap_or("clip");
    let hash = format!("{:x}", md5_like(source));
    cache_dir.join(format!("{stem}-{hash}-proxy.mp4"))
}

pub fn ensure_proxy(source: &Path, cache_dir: &Path) -> Result<PathBuf, AppError> {
    std::fs::create_dir_all(cache_dir)?;
    let output = proxy_path(cache_dir, source);
    if output.is_file() {
        if let (Ok(src_meta), Ok(proxy_meta)) = (source.metadata(), output.metadata()) {
            if proxy_meta.modified().ok() >= src_meta.modified().ok() {
                return Ok(output);
            }
        }
    }
    if find_tool("ffmpeg").is_none() {
        return Err(AppError::Message(
            "FFmpeg is required to build a proxy preview.".into(),
        ));
    }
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
        output.to_string_lossy().into_owned(),
    ];
    run_ffmpeg(&args)?;
    Ok(output)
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
