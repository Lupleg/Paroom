use std::path::PathBuf;

use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

pub mod recording;
pub mod studio;

use crate::engine;
use crate::errors::AppError;
use crate::platform;
use crate::storage::{self, AppState, Settings};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub identifier: String,
    pub platform: String,
    pub arch: String,
    pub database_path: String,
    pub save_location: String,
    pub capture_ready: bool,
    pub capture_backend: String,
    pub capture_detail: String,
    pub audio_backend: String,
    pub camera_backend: String,
    pub encoder_backend: String,
}

#[tauri::command]
pub async fn get_app_info(app: AppHandle, state: State<'_, AppState>) -> Result<AppInfo, AppError> {
    let settings = storage::load_settings(&state.db).await?;
    let capture = engine::capture_status();
    Ok(AppInfo {
        name: "Paroom".into(),
        version: app.package_info().version.to_string(),
        identifier: app.config().identifier.clone(),
        platform: platform::operating_system().into(),
        arch: platform::architecture().into(),
        database_path: state.db_path.clone(),
        save_location: settings.save_location,
        capture_ready: capture.ready,
        capture_backend: capture.backend,
        capture_detail: capture.detail,
        audio_backend: platform::audio_backend().into(),
        camera_backend: platform::camera_backend().into(),
        encoder_backend: platform::encoder_backend().into(),
    })
}

#[tauri::command]
pub async fn get_dashboard(
    state: State<'_, AppState>,
) -> Result<storage::DashboardStats, AppError> {
    storage::dashboard_stats(&state.db).await
}

#[tauri::command]
pub async fn list_recordings(
    state: State<'_, AppState>,
    search: Option<String>,
    sort: Option<String>,
    direction: Option<String>,
) -> Result<Vec<storage::Recording>, AppError> {
    let search = search.unwrap_or_default();
    if search.chars().count() > 200 {
        return Err(AppError::InvalidInput("search is too long".into()));
    }
    let sort = storage::parse_sort(sort.as_deref().unwrap_or("createdAt"))?;
    let direction = storage::parse_direction(direction.as_deref().unwrap_or("desc"))?;
    storage::list_recordings(&state.db, &search, sort, direction).await
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<Settings, AppError> {
    storage::load_settings(&state.db).await
}

#[tauri::command]
pub async fn update_setting(
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<Settings, AppError> {
    let canonical = storage::validate_setting(&key, &value)?;
    if canonical == storage::KEY_SAVE_LOCATION {
        let path = PathBuf::from(&value);
        if path.exists() && !path.is_dir() {
            return Err(AppError::InvalidInput(
                "save location must be a folder".into(),
            ));
        }
        std::fs::create_dir_all(&path)?;
    }
    storage::update_setting(&state.db, canonical, &value).await?;
    storage::load_settings(&state.db).await
}

#[tauri::command]
pub async fn reveal_save_location(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), AppError> {
    let settings = storage::load_settings(&state.db).await?;
    let path = PathBuf::from(&settings.save_location);
    if path.exists() && !path.is_dir() {
        return Err(AppError::InvalidInput(
            "save location is not a folder".into(),
        ));
    }
    std::fs::create_dir_all(&path)?;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|err| AppError::Message(err.to_string()))?;
    Ok(())
}
