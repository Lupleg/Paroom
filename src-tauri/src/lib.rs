mod commands;
mod engine;
mod errors;
mod platform;
mod storage;

use std::path::PathBuf;

use errors::AppError;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let db_path = app
                .path()
                .app_data_dir()
                .map_err(|err| -> Box<dyn std::error::Error> { err.to_string().into() })?
                .join("paroom.db");
            if let Some(parent) = db_path.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let save_dir = resolve_save_dir(app.handle())?;
            let pool = tauri::async_runtime::block_on(async {
                let pool = storage::connect(&db_path).await?;
                storage::migrate(&pool).await?;
                storage::seed_settings(&pool, &save_dir).await?;
                Ok::<_, AppError>(pool)
            })
            .map_err(|err| -> Box<dyn std::error::Error> { Box::new(err) })?;

            app.manage(storage::AppState {
                db: pool,
                db_path: db_path.to_string_lossy().into_owned(),
            });
            app.manage(engine::Recorder::default());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::get_dashboard,
            commands::list_recordings,
            commands::get_settings,
            commands::update_setting,
            commands::reveal_save_location,
            commands::recording::begin_recording,
            commands::recording::stop_recording,
            commands::recording::open_recording,
            commands::recording::delete_recording,
            commands::recording::recording_status,
            commands::recording::append_recording,
            commands::recording::open_area_selector,
            commands::recording::submit_area,
            commands::recording::cancel_area,
            commands::studio::get_studio_status,
            commands::studio::probe_studio_recording,
            commands::studio::open_studio_session,
            commands::studio::save_studio_project,
            commands::studio::restore_studio_version,
            commands::studio::probe_studio_path,
            commands::studio::studio_waveform,
            commands::studio::studio_proxy,
            commands::studio::studio_captions,
            commands::studio::import_studio_media,
            commands::studio::export_studio_project,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Paroom");
}

fn resolve_save_dir(app: &tauri::AppHandle) -> Result<PathBuf, Box<dyn std::error::Error>> {
    let mut candidates = Vec::new();
    if let Ok(dir) = app.path().video_dir() {
        candidates.push(dir.join("Paroom"));
    }
    if let Ok(home) = app.path().home_dir() {
        let folder = if cfg!(target_os = "macos") {
            "Movies"
        } else {
            "Videos"
        };
        candidates.push(home.join(folder).join("Paroom"));
    }
    if let Ok(data) = app.path().app_data_dir() {
        candidates.push(data.join("recordings"));
    }

    for candidate in candidates {
        if std::fs::create_dir_all(&candidate).is_ok() {
            return Ok(candidate);
        }
    }

    Err("could not create a recordings folder".into())
}
