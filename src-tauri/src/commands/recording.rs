use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use chrono::Local;
use tauri::utils::config::Color;
use tauri::webview::WebviewWindowBuilder;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl};
use tauri_plugin_opener::OpenerExt;

use crate::engine::{
    ActiveSession, BUBBLE_SIZE, Recorder, bubble_origin, capture_program, explain_capture_failure,
    joined_output, logical_work_area, recorder_available, screen_capture_args,
};
use crate::errors::AppError;
use crate::storage::{self, AppState, NewRecording};

const BUBBLE_LABEL: &str = "camera-bubble";

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingSession {
    pub id: String,
    pub file_path: String,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct RecordingNotice {
    ok: bool,
    message: String,
}

enum WatchAction {
    Keep,
    Retry,
    Fail {
        parked: Option<(i32, i32)>,
        path: PathBuf,
        stderr: Arc<Mutex<String>>,
    },
}

#[tauri::command]
pub async fn begin_recording(
    app: AppHandle,
    recorder: State<'_, Recorder>,
    db: State<'_, AppState>,
) -> Result<RecordingSession, AppError> {
    if !recorder_available() {
        return Err(AppError::Message(
            "Screen recording is not available on this system yet.".into(),
        ));
    }
    if recorder.lock().is_some() {
        return Err(AppError::Message(
            "A recording is already in progress.".into(),
        ));
    }

    let settings = storage::load_settings(&db.db).await?;
    let directory = PathBuf::from(&settings.save_location);
    std::fs::create_dir_all(&directory)?;
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S").to_string();
    let path = joined_output(&directory, &stamp);
    let parked = park_main(&app);
    if let Err(error) = open_bubble(&app, &settings.webcam_position) {
        restore_main(&app, parked);
        return Err(error);
    }
    let (child, stderr) = match spawn_capture(&path, true) {
        Ok(spawned) => spawned,
        Err(error) => {
            restore_main(&app, parked);
            close_bubble(&app);
            return Err(error);
        }
    };

    let id = new_id();
    let resolution = primary_resolution(&app).unwrap_or(settings.resolution);
    {
        let mut guard = recorder.lock();
        if guard.is_some() {
            let mut child = child;
            stop_child(&mut child);
            let _ = std::fs::remove_file(&path);
            restore_main(&app, parked);
            close_bubble(&app);
            return Err(AppError::Message(
                "A recording is already in progress.".into(),
            ));
        }
        *guard = Some(ActiveSession {
            id: id.clone(),
            path: path.clone(),
            started: Instant::now(),
            started_at: Local::now(),
            child,
            stderr,
            parked_position: parked,
            resolution,
            frame_rate: i64::from(settings.frame_rate),
            include_audio: true,
            retried_without_audio: false,
        });
    }

    watch_capture(app, recorder.inner.clone(), id.clone());
    Ok(RecordingSession {
        id,
        file_path: path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
pub async fn stop_recording(
    app: AppHandle,
    recorder: State<'_, Recorder>,
    db: State<'_, AppState>,
) -> Result<storage::Recording, AppError> {
    let session = recorder.lock().take();
    let Some(session) = session else {
        return Err(AppError::Message(
            "No recording is in progress.".into(),
        ));
    };

    let parked = session.parked_position;
    let path = session.path.clone();
    let started = session.started;
    let started_at = session.started_at;
    let resolution = session.resolution.clone();
    let frame_rate = session.frame_rate;
    let include_audio = session.include_audio;
    let id = session.id.clone();
    let stderr = session.stderr.clone();

    let session = tauri::async_runtime::spawn_blocking(move || {
        let mut session = session;
        stop_child(&mut session.child);
        session
    })
    .await
    .map_err(|error| AppError::Message(error.to_string()))?;

    std::thread::sleep(Duration::from_millis(80));
    restore_main(&app, parked);
    close_bubble(&app);

    let size = std::fs::metadata(&path).map(|meta| meta.len()).unwrap_or(0);
    if size < 4096 {
        let _ = std::fs::remove_file(&path);
        let captured = stderr
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clone();
        let message = if captured.trim().is_empty() {
            "The recording was too short to save. Let it run for a couple of seconds, then stop."
                .to_string()
        } else {
            explain_capture_failure(&captured)
        };
        let _ = session;
        notify(&app, false, message.clone());
        return Err(AppError::Message(message));
    }

    let duration = i64::try_from(started.elapsed().as_millis()).unwrap_or(i64::MAX);
    let saved = storage::insert_recording(
        &db.db,
        &NewRecording {
            id,
            title: started_at
                .format("Recording %b %d, %Y %I:%M %p")
                .to_string(),
            file_path: path.to_string_lossy().into_owned(),
            duration_ms: duration,
            file_size: i64::try_from(size).unwrap_or(i64::MAX),
            resolution,
            frame_rate,
            microphone_name: include_audio.then(|| "Default microphone".to_string()),
            camera_name: "Camera".to_string(),
        },
    )
    .await?;
    notify(&app, true, format!("Saved {}.", saved.title));
    Ok(saved)
}

#[tauri::command]
pub async fn open_recording(
    app: AppHandle,
    db: State<'_, AppState>,
    id: String,
) -> Result<(), AppError> {
    if id.len() > 80
        || id
            .chars()
            .any(|ch| !ch.is_ascii_alphanumeric() && ch != '-' && ch != '_')
    {
        return Err(AppError::InvalidInput("unknown recording".into()));
    }
    let Some(path) = storage::recording_path(&db.db, &id).await? else {
        return Err(AppError::InvalidInput(
            "That recording is not in the library.".into(),
        ));
    };
    if !PathBuf::from(&path).is_file() {
        return Err(AppError::Message(
            "The video file is no longer in the recordings folder.".into(),
        ));
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|error| AppError::Message(error.to_string()))?;
    Ok(())
}

fn watch_capture(app: AppHandle, inner: Arc<Mutex<Option<ActiveSession>>>, id: String) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(900));
        let recorder = Recorder { inner };
        let action = {
            let mut guard = recorder.lock();
            let Some(session) = guard.as_mut() else {
                return;
            };
            if session.id != id {
                return;
            }
            let exited = matches!(session.child.try_wait(), Ok(Some(_)));
            if !exited {
                WatchAction::Keep
            } else if session.include_audio && !session.retried_without_audio {
                let path = session.path.clone();
                let parked = session.parked_position;
                let _ = std::fs::remove_file(&path);
                match spawn_capture(&path, false) {
                    Ok((child, stderr)) => {
                        session.child = child;
                        session.stderr = stderr;
                        session.include_audio = false;
                        session.retried_without_audio = true;
                        session.started = Instant::now();
                        WatchAction::Retry
                    }
                    Err(error) => {
                        guard.take();
                        WatchAction::Fail {
                            parked,
                            path,
                            stderr: Arc::new(Mutex::new(error.to_string())),
                        }
                    }
                }
            } else {
                let parked = session.parked_position;
                let path = session.path.clone();
                let stderr = session.stderr.clone();
                guard.take();
                WatchAction::Fail {
                    parked,
                    path,
                    stderr,
                }
            }
        };

        match action {
            WatchAction::Keep => {}
            WatchAction::Retry => watch_capture(app, recorder.inner.clone(), id),
            WatchAction::Fail {
                parked,
                path,
                stderr,
            } => {
                std::thread::sleep(Duration::from_millis(80));
                let text = stderr
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .clone();
                let _ = std::fs::remove_file(path);
                restore_main(&app, parked);
                notify(&app, false, explain_capture_failure(&text));
                close_bubble(&app);
            }
        }
    });
}

fn spawn_capture(path: &std::path::Path, include_audio: bool) -> Result<(Child, Arc<Mutex<String>>), AppError> {
    let mut command = Command::new(capture_program());
    command
        .args(screen_capture_args(path, include_audio))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|error| {
        AppError::Message(format!("Could not start screen recording. {error}"))
    })?;
    let stderr = Arc::new(Mutex::new(String::new()));
    if let Some(mut pipe) = child.stderr.take() {
        let sink = stderr.clone();
        std::thread::spawn(move || {
            use std::io::Read;
            let mut buf = String::new();
            let _ = pipe.read_to_string(&mut buf);
            *sink.lock().unwrap_or_else(|error| error.into_inner()) = buf;
        });
    }
    Ok((child, stderr))
}

fn park_main(app: &AppHandle) -> Option<(i32, i32)> {
    let window = app.get_webview_window("main")?;
    let position = window.outer_position().ok();
    let _ = window.set_content_protected(true);
    let _ = window.set_focusable(false);
    let _ = window.set_position(PhysicalPosition::new(-16_000, -16_000));
    position.map(|point| (point.x, point.y))
}

fn restore_main(app: &AppHandle, parked: Option<(i32, i32)>) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if let Some((x, y)) = parked {
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
    let _ = window.set_content_protected(false);
    let _ = window.set_focusable(true);
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

fn open_bubble(app: &AppHandle, corner: &str) -> Result<(), AppError> {
    if let Some(existing) = app.get_webview_window(BUBBLE_LABEL) {
        let _ = existing.destroy();
    }
    let (x, y) = bubble_position(app, corner);
    WebviewWindowBuilder::new(app, BUBBLE_LABEL, WebviewUrl::App("index.html".into()))
        .title("Paroom camera")
        .inner_size(BUBBLE_SIZE, BUBBLE_SIZE)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .resizable(false)
        .shadow(false)
        .skip_taskbar(true)
        .focused(false)
        .accept_first_mouse(true)
        .visible_on_all_workspaces(true)
        .background_color(Color(0, 0, 0, 0))
        .build()
        .map_err(|error| {
            AppError::Message(format!("Could not open the camera bubble. {error}"))
        })?;
    Ok(())
}

fn bubble_position(app: &AppHandle, corner: &str) -> (f64, f64) {
    let Some(window) = app.get_webview_window("main") else {
        return (72.0, 72.0);
    };
    let Ok(Some(monitor)) = window.primary_monitor() else {
        return (72.0, 72.0);
    };
    let area = monitor.work_area();
    let (x, y, width, height) = logical_work_area(
        area.position.x,
        area.position.y,
        area.size.width,
        area.size.height,
        monitor.scale_factor(),
    );
    bubble_origin(x, y, width, height, corner)
}

fn primary_resolution(app: &AppHandle) -> Option<String> {
    let window = app.get_webview_window("main")?;
    let monitor = window.primary_monitor().ok()??;
    let size = monitor.size();
    Some(format!("{}x{}", size.width, size.height))
}

fn close_bubble(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(BUBBLE_LABEL) {
        let _ = window.destroy();
    }
}

fn notify(app: &AppHandle, ok: bool, message: impl Into<String>) {
    let _ = app.emit(
        "recording-finished",
        RecordingNotice {
            ok,
            message: message.into(),
        },
    );
}

fn new_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("rec-{nanos}")
}

fn stop_child(child: &mut Child) {
    if matches!(child.try_wait(), Ok(Some(_))) {
        return;
    }
    interrupt(child);
    let deadline = Instant::now() + Duration::from_secs(6);
    loop {
        match child.try_wait() {
            Ok(Some(_)) | Err(_) => return,
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return;
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(40)),
        }
    }
}

#[cfg(unix)]
fn interrupt(child: &Child) {
    unsafe {
        libc::kill(child.id() as i32, libc::SIGINT);
    }
}

#[cfg(not(unix))]
fn interrupt(child: &Child) {
    let _ = child.id();
}
