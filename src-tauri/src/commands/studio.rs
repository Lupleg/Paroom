use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::Local;
use tauri::{AppHandle, Manager, State};

use crate::engine::captions::transcribe_media;
use crate::engine::edit::{list_fonts, probe_media, studio_status, MediaProbe, StudioStatus};
use crate::engine::export::export_project;
use crate::engine::joined_output;
use crate::engine::project::{default_project, validate_project, StudioProject};
use crate::engine::proxy::ensure_proxy;
use crate::engine::waveform::waveform_peaks;
use crate::errors::AppError;
use crate::storage::{self, AppState, NewRecording};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioMedia {
    pub recording: storage::Recording,
    pub probe: MediaProbe,
    pub file_path: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioSession {
    pub media: StudioMedia,
    pub project: StudioProject,
    pub versions: Vec<storage::StudioVersion>,
    pub fonts: Vec<String>,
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
    probe_recording(recording).await
}

#[tauri::command]
pub async fn open_studio_session(
    db: State<'_, AppState>,
    id: String,
) -> Result<StudioSession, AppError> {
    let media = probe_recording(load_recording(&db, &id).await?).await?;
    let project = match storage::load_project(&db.db, &id).await? {
        Some(project) => project,
        None => default_project(
            &media.recording.id,
            &media.recording.title,
            &media.file_path,
            &media.probe,
        ),
    };
    let versions = storage::list_versions(&db.db, &id).await?;
    Ok(StudioSession {
        media,
        project,
        versions,
        fonts: list_fonts(),
    })
}

#[tauri::command]
pub async fn save_studio_project(
    db: State<'_, AppState>,
    project: StudioProject,
    version: Option<bool>,
) -> Result<Vec<storage::StudioVersion>, AppError> {
    validate_project(&project)?;
    storage::save_project(&db.db, &project, version.unwrap_or(false)).await?;
    storage::list_versions(&db.db, &project.recording_id).await
}

#[tauri::command]
pub async fn restore_studio_version(
    db: State<'_, AppState>,
    recording_id: String,
    version_id: i64,
) -> Result<StudioProject, AppError> {
    if !storage::valid_recording_id(&recording_id) {
        return Err(AppError::InvalidInput("unknown recording".into()));
    }
    storage::load_version(&db.db, &recording_id, version_id).await
}

#[tauri::command]
pub async fn import_studio_media(
    db: State<'_, AppState>,
    path: String,
) -> Result<storage::Recording, AppError> {
    let source = allowed_media_path(&path)?;
    if let Some(existing) = recording_for_path(&db, &source).await? {
        return Ok(existing);
    }
    let settings = storage::load_settings(&db.db).await?;
    let directory = PathBuf::from(&settings.save_location);
    std::fs::create_dir_all(&directory)?;
    let probe = {
        let source = source.clone();
        tauri::async_runtime::spawn_blocking(move || probe_media(&source))
            .await
            .map_err(|error| AppError::Message(error.to_string()))??
    };
    if !probe.has_video {
        return Err(AppError::InvalidInput(
            "Import a video file to edit it in Studios.".into(),
        ));
    }
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S").to_string();
    let extension = source
        .extension()
        .and_then(|item| item.to_str())
        .unwrap_or("mp4");
    let destination = joined_output(&directory, &format!("{stamp}-import"), extension);
    std::fs::copy(&source, &destination)?;
    let size = std::fs::metadata(&destination)
        .map(|meta| meta.len())
        .unwrap_or(0);
    let title = source
        .file_stem()
        .and_then(|item| item.to_str())
        .unwrap_or("Imported video")
        .to_string();
    storage::insert_recording(
        &db.db,
        &NewRecording {
            id: new_id(),
            title,
            file_path: destination.to_string_lossy().into_owned(),
            duration_ms: probe.duration_ms,
            file_size: i64::try_from(size).unwrap_or(i64::MAX),
            resolution: format!("{}x{}", probe.width, probe.height),
            frame_rate: probe.fps.round() as i64,
            microphone_name: if probe.has_audio {
                Some("Imported audio".into())
            } else {
                None
            },
            camera_name: "Import".into(),
            recording_mode: "import".into(),
        },
    )
    .await
}

#[tauri::command]
pub async fn probe_studio_path(path: String) -> Result<MediaProbe, AppError> {
    let path = allowed_media_path(&path)?;
    tauri::async_runtime::spawn_blocking(move || probe_media(&path))
        .await
        .map_err(|error| AppError::Message(error.to_string()))?
}

#[tauri::command]
pub async fn studio_waveform(path: String) -> Result<Vec<f32>, AppError> {
    let path = allowed_media_path(&path)?;
    tauri::async_runtime::spawn_blocking(move || waveform_peaks(&path, 480))
        .await
        .map_err(|error| AppError::Message(error.to_string()))?
}

#[tauri::command]
pub async fn studio_proxy(app: AppHandle, path: String) -> Result<String, AppError> {
    let source = allowed_media_path(&path)?;
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|error| AppError::Message(error.to_string()))?
        .join("proxies");
    let proxy = tauri::async_runtime::spawn_blocking(move || ensure_proxy(&source, &cache))
        .await
        .map_err(|error| AppError::Message(error.to_string()))??;
    Ok(proxy.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn studio_captions(app: AppHandle, path: String) -> Result<Vec<crate::engine::project::Caption>, AppError> {
    let source = allowed_media_path(&path)?;
    let work = app
        .path()
        .app_cache_dir()
        .map_err(|error| AppError::Message(error.to_string()))?
        .join("captions");
    tauri::async_runtime::spawn_blocking(move || transcribe_media(&source, &work))
        .await
        .map_err(|error| AppError::Message(error.to_string()))?
}

#[tauri::command]
pub async fn export_studio_project(
    db: State<'_, AppState>,
    project: StudioProject,
) -> Result<storage::Recording, AppError> {
    if !studio_status().ready {
        return Err(AppError::Message(
            "FFmpeg is required to edit recordings. Install FFmpeg, then reopen Paroom.".into(),
        ));
    }
    validate_project(&project)?;
    let source = load_recording(&db, &project.recording_id).await?;
    storage::save_project(&db.db, &project, true).await?;

    let settings = storage::load_settings(&db.db).await?;
    let directory = PathBuf::from(&settings.save_location);
    std::fs::create_dir_all(&directory)?;
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S").to_string();
    let output = joined_output(&directory, &format!("{stamp}-edit"), "mp4");
    let work = std::env::temp_dir().join(format!(
        "paroom-studio-{}",
        output
            .file_stem()
            .and_then(|name| name.to_str())
            .unwrap_or("edit")
    ));

    let exported = tauri::async_runtime::spawn_blocking({
        let output = output.clone();
        let work = work.clone();
        let project = project.clone();
        move || {
            let result = export_project(&project, &output, &work);
            let _ = std::fs::remove_dir_all(&work);
            result?;
            probe_media(&output)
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
            frame_rate: project.export.fps,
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

async fn probe_recording(recording: storage::Recording) -> Result<StudioMedia, AppError> {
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

async fn recording_for_path(
    db: &AppState,
    path: &PathBuf,
) -> Result<Option<storage::Recording>, AppError> {
    let wanted = path.to_string_lossy();
    let recordings = storage::list_recordings(
        &db.db,
        "",
        storage::parse_sort("createdAt")?,
        storage::parse_direction("desc")?,
    )
    .await?;
    Ok(recordings
        .into_iter()
        .find(|recording| recording.file_path == wanted))
}

async fn load_recording(db: &AppState, id: &str) -> Result<storage::Recording, AppError> {
    if !storage::valid_recording_id(id) {
        return Err(AppError::InvalidInput("unknown recording".into()));
    }
    storage::recording(&db.db, id)
        .await?
        .ok_or_else(|| AppError::InvalidInput("That recording is not in the library.".into()))
}

fn allowed_media_path(path: &str) -> Result<PathBuf, AppError> {
    let path = PathBuf::from(path);
    if !path.is_file() {
        return Err(AppError::InvalidInput("That media file is missing.".into()));
    }
    let ext = path
        .extension()
        .and_then(|item| item.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(
        ext.as_str(),
        "mp4" | "mov" | "m4v" | "webm" | "mkv" | "wav" | "mp3" | "aac" | "m4a" | "aiff"
    ) {
        return Err(AppError::InvalidInput(
            "Studios can open common video and audio files only.".into(),
        ));
    }
    Ok(path)
}

fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("rec-{nanos}")
}
