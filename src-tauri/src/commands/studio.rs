use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::Local;
use tauri::State;

use crate::engine::edit::{
    crf_for_quality, ffmpeg_args, find_font, prepare_edit, probe_media, run_ffmpeg, studio_status,
    EditRequest, MediaProbe, StudioStatus,
};
use crate::engine::joined_output;
use crate::engine::text_raster::render_text_png;
use crate::errors::AppError;
use crate::storage::{self, AppState, NewRecording};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioMedia {
    pub recording: storage::Recording,
    pub probe: MediaProbe,
    pub file_path: String,
}

#[tauri::command]
pub fn get_studio_status() -> StudioStatus {
    studio_status()
}

#[tauri::command]
pub async fn probe_studio_recording(
    db: State<'_, AppState>,
    id: String,
) -> Result<StudioMedia, AppError> {
    let recording = load_recording(&db, &id).await?;
    let path = PathBuf::from(&recording.file_path);
    if !path.is_file() {
        return Err(AppError::Message(
            "The video file is no longer in the recordings folder.".into(),
        ));
    }
    let probe = tauri::async_runtime::spawn_blocking({
        let path = path.clone();
        move || probe_media(&path)
    })
    .await
    .map_err(|error| AppError::Message(error.to_string()))??;
    Ok(StudioMedia {
        file_path: recording.file_path.clone(),
        recording,
        probe,
    })
}

#[tauri::command]
pub async fn export_studio_edit(
    db: State<'_, AppState>,
    request: EditRequest,
) -> Result<storage::Recording, AppError> {
    if !studio_status().ready {
        return Err(AppError::Message(
            "FFmpeg is required to edit recordings. Install FFmpeg, then reopen Paroom.".into(),
        ));
    }
    let source = load_recording(&db, &request.recording_id).await?;
    let input = PathBuf::from(&source.file_path);
    if !input.is_file() {
        return Err(AppError::Message(
            "The video file is no longer in the recordings folder.".into(),
        ));
    }

    let settings = storage::load_settings(&db.db).await?;
    let directory = PathBuf::from(&settings.save_location);
    std::fs::create_dir_all(&directory)?;
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S").to_string();
    let output = joined_output(&directory, &format!("{stamp}-edit"), "mp4");
    let quality = settings.video_quality.clone();

    let exported = tauri::async_runtime::spawn_blocking({
        let input = input.clone();
        let output = output.clone();
        move || {
            let probe = probe_media(&input)?;
            let prepared = prepare_edit(&request, &probe)?;
            let overlay_dir = std::env::temp_dir().join(format!(
                "paroom-studio-{}",
                output
                    .file_stem()
                    .and_then(|name| name.to_str())
                    .unwrap_or("edit")
            ));
            let exported = (|| {
                let overlays = if prepared.texts.is_empty() {
                    Vec::new()
                } else {
                    let font = find_font().ok_or_else(|| {
                        AppError::Message("Paroom could not find a font for text overlays.".into())
                    })?;
                    std::fs::create_dir_all(&overlay_dir)?;
                    let mut paths = Vec::new();
                    for (index, text) in prepared.texts.iter().enumerate() {
                        let path = overlay_dir.join(format!("text-{index}.png"));
                        render_text_png(text, &font, &path)?;
                        paths.push(path);
                    }
                    paths
                };
                let args = ffmpeg_args(
                    &input,
                    &output,
                    &prepared,
                    &overlays,
                    crf_for_quality(&quality),
                )?;
                run_ffmpeg(&args)?;
                probe_media(&output)
            })();
            let _ = std::fs::remove_dir_all(&overlay_dir);
            exported
        }
    })
    .await
    .map_err(|error| AppError::Message(error.to_string()))?;

    let probe = match exported {
        Ok(probe) => probe,
        Err(error) => {
            let _ = std::fs::remove_file(&output);
            return Err(error);
        }
    };

    let size = std::fs::metadata(&output).map(|meta| meta.len()).unwrap_or(0);
    if size < 1024 {
        let _ = std::fs::remove_file(&output);
        return Err(AppError::Message(
            "The edited video was empty, so it was not saved.".into(),
        ));
    }

    storage::insert_recording(
        &db.db,
        &NewRecording {
            id: new_id(),
            title: format!("{} edit", source.title),
            file_path: output.to_string_lossy().into_owned(),
            duration_ms: probe.duration_ms,
            file_size: i64::try_from(size).unwrap_or(i64::MAX),
            resolution: format!("{}x{}", probe.width, probe.height),
            frame_rate: source.frame_rate.unwrap_or(30),
            microphone_name: if probe.has_audio {
                Some("Edited audio".into())
            } else {
                None
            },
            camera_name: "Studio".into(),
            recording_mode: "studio".into(),
        },
    )
    .await
}

async fn load_recording(db: &AppState, id: &str) -> Result<storage::Recording, AppError> {
    if !storage::valid_recording_id(id) {
        return Err(AppError::InvalidInput("unknown recording".into()));
    }
    storage::recording(&db.db, id)
        .await?
        .ok_or_else(|| AppError::InvalidInput("That recording is not in the library.".into()))
}

fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("rec-{nanos}")
}
