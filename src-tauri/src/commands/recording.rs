use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::Engine;
use chrono::Local;
use tauri::utils::config::Color;
use tauri::webview::WebviewWindowBuilder;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl};
use tauri_plugin_opener::OpenerExt;

use crate::engine::{
    ActiveSession, BUBBLE_SIZE, CapturePlan, CaptureRegion, Recorder, bubble_origin, capture_plan,
    capture_program, explain_capture_failure, joined_output, logical_work_area, recorder_available,
    screen_capture_args,
};
use crate::errors::AppError;
use crate::storage::{self, AppState, NewRecording};

const BUBBLE_LABEL: &str = "camera-bubble";
const AREA_LABEL: &str = "area-select";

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

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingStatus {
    pub active: bool,
    pub mode: String,
}

#[derive(Clone, serde::Serialize)]
struct AreaPayload {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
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
    mode: String,
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<RecordingSession, AppError> {
    let plan = capture_plan(&mode, x, y, width, height)
        .map_err(|message| AppError::InvalidInput(message.to_string()))?;
    if !plan.is_camera() && !recorder_available() {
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
    let path = joined_output(&directory, &stamp, plan.extension());
    let parked = park_main(&app);
    let corner = bubble_corner(&app, &settings.webcam_position, plan.region());
    if let Err(error) = open_bubble(&app, corner.0, corner.1) {
        restore_main(&app, parked);
        return Err(error);
    }

    let (child, stderr) = if plan.is_camera() {
        (None, Arc::new(Mutex::new(String::new())))
    } else {
        match spawn_capture(&path, true, plan.region()) {
            Ok((child, stderr)) => (Some(child), stderr),
            Err(error) => {
                restore_main(&app, parked);
                close_bubble(&app);
                return Err(error);
            }
        }
    };

    let id = new_id();
    let resolution = match plan {
        CapturePlan::Area(region) => format!("{}x{}", region.width, region.height),
        CapturePlan::Camera => "720x720".to_string(),
        CapturePlan::Screen => primary_resolution(&app).unwrap_or(settings.resolution),
    };
    {
        let mut guard = recorder.lock();
        if guard.is_some() {
            if let Some(mut child) = child {
                stop_child(&mut child);
            }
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
            region: plan.region(),
            camera_only: plan.is_camera(),
            mode: plan.label().to_string(),
        });
    }

    if !plan.is_camera() {
        watch_capture(app, recorder.inner.clone(), id.clone());
    }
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
    let mode = session.mode.clone();

    let session = tauri::async_runtime::spawn_blocking(move || {
        let mut session = session;
        if let Some(child) = session.child.as_mut() {
            stop_child(child);
        }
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
            recording_mode: mode,
        },
    )
    .await?;
    notify(&app, true, format!("Saved {}.", saved.title));
    Ok(saved)
}

#[tauri::command]
pub fn recording_status(recorder: State<'_, Recorder>) -> RecordingStatus {
    let guard = recorder.lock();
    match guard.as_ref() {
        Some(session) => RecordingStatus {
            active: true,
            mode: session.mode.clone(),
        },
        None => RecordingStatus {
            active: false,
            mode: String::new(),
        },
    }
}

#[tauri::command]
pub fn append_recording(recorder: State<'_, Recorder>, data: String) -> Result<(), AppError> {
    if data.len() > 2_800_000 {
        return Err(AppError::InvalidInput("recording chunk is too large".into()));
    }
    let path = {
        let guard = recorder.lock();
        let Some(session) = guard.as_ref() else {
            return Err(AppError::Message("No recording is in progress.".into()));
        };
        if !session.camera_only {
            return Err(AppError::InvalidInput(
                "This recording is capturing the screen.".into(),
            ));
        }
        session.path.clone()
    };
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.trim())
        .map_err(|_| AppError::InvalidInput("recording data is not valid".into()))?;
    let mut file = OpenOptions::new().create(true).append(true).open(path)?;
    file.write_all(&bytes)?;
    Ok(())
}

#[tauri::command]
pub fn open_area_selector(app: AppHandle) -> Result<(), AppError> {
    if let Some(existing) = app.get_webview_window(AREA_LABEL) {
        let _ = existing.destroy();
    }
    let Some((x, y, width, height)) = monitor_frame(&app) else {
        return Err(AppError::Message("Paroom could not find a display.".into()));
    };
    WebviewWindowBuilder::new(&app, AREA_LABEL, WebviewUrl::App("index.html".into()))
        .title("Choose an area")
        .inner_size(width, height)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .resizable(false)
        .shadow(false)
        .skip_taskbar(true)
        .focused(true)
        .accept_first_mouse(true)
        .visible_on_all_workspaces(true)
        .background_color(Color(0, 0, 0, 0))
        .build()
        .map_err(|error| AppError::Message(format!("Could not open the area selector. {error}")))?;
    Ok(())
}

#[tauri::command]
pub fn submit_area(app: AppHandle, x: f64, y: f64, width: f64, height: f64) -> Result<(), AppError> {
    if ![x, y, width, height].iter().all(|value| value.is_finite()) {
        return Err(AppError::InvalidInput("The selected area is not valid.".into()));
    }
    let _ = app.emit(
        "area-selected",
        AreaPayload {
            x,
            y,
            width,
            height,
        },
    );
    close_area(&app);
    Ok(())
}

#[tauri::command]
pub fn cancel_area(app: AppHandle) {
    let _ = app.emit("area-cancelled", ());
    close_area(&app);
}

#[tauri::command]
pub async fn delete_recording(
    recorder: State<'_, Recorder>,
    db: State<'_, AppState>,
    id: String,
) -> Result<(), AppError> {
    if !storage::valid_recording_id(&id) {
        return Err(AppError::InvalidInput("unknown recording".into()));
    }
    if recorder
        .lock()
        .as_ref()
        .is_some_and(|session| session.id == id)
    {
        return Err(AppError::Message(
            "Stop the recording before deleting it.".into(),
        ));
    }
    let Some(saved) = storage::recording(&db.db, &id).await? else {
        return Err(AppError::InvalidInput(
            "That recording is not in the library.".into(),
        ));
    };
    remove_saved_file(&saved.file_path)?;
    if let Some(thumbnail) = saved.thumbnail_path.as_deref() {
        remove_saved_file(thumbnail)?;
    }
    if !storage::delete_recording(&db.db, &id).await? {
        return Err(AppError::InvalidInput(
            "That recording is not in the library.".into(),
        ));
    }
    Ok(())
}

#[tauri::command]
pub async fn open_recording(
    app: AppHandle,
    db: State<'_, AppState>,
    id: String,
) -> Result<(), AppError> {
    if !storage::valid_recording_id(&id) {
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
            let exited = session
                .child
                .as_mut()
                .is_some_and(|child| matches!(child.try_wait(), Ok(Some(_))));
            if !exited {
                WatchAction::Keep
            } else if session.include_audio && !session.retried_without_audio {
                let path = session.path.clone();
                let parked = session.parked_position;
                let region = session.region;
                let _ = std::fs::remove_file(&path);
                match spawn_capture(&path, false, region) {
                    Ok((child, stderr)) => {
                        session.child = Some(child);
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

fn spawn_capture(
    path: &std::path::Path,
    include_audio: bool,
    region: Option<CaptureRegion>,
) -> Result<(Child, Arc<Mutex<String>>), AppError> {
    let mut command = Command::new(capture_program());
    command
        .args(screen_capture_args(path, include_audio, region))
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

fn bubble_corner(app: &AppHandle, corner: &str, region: Option<CaptureRegion>) -> (f64, f64) {
    if let Some(region) = region {
        let margin = 28.0;
        let x = if corner.ends_with("left") {
            f64::from(region.x) + margin
        } else {
            f64::from(region.x + region.width) - BUBBLE_SIZE - margin
        };
        let y = if corner.starts_with("top") {
            f64::from(region.y) + margin
        } else {
            f64::from(region.y + region.height) - BUBBLE_SIZE - margin
        };
        return (x.max(f64::from(region.x)), y.max(f64::from(region.y)));
    }
    bubble_position(app, corner)
}

fn open_bubble(app: &AppHandle, x: f64, y: f64) -> Result<(), AppError> {
    if let Some(existing) = app.get_webview_window(BUBBLE_LABEL) {
        let _ = existing.destroy();
    }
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

fn monitor_frame(app: &AppHandle) -> Option<(f64, f64, f64, f64)> {
    let window = app.get_webview_window("main").or_else(|| {
        app.webview_windows()
            .into_values()
            .next()
    })?;
    let monitor = window.primary_monitor().ok()??;
    let position = monitor.position();
    let size = monitor.size();
    Some(logical_work_area(
        position.x,
        position.y,
        size.width,
        size.height,
        monitor.scale_factor(),
    ))
}

fn close_area(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(AREA_LABEL) {
        let _ = window.destroy();
    }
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

fn remove_saved_file(path: &str) -> Result<(), AppError> {
    if path.is_empty() {
        return Ok(());
    }
    let path = PathBuf::from(path);
    match std::fs::symlink_metadata(&path) {
        Ok(meta) if meta.file_type().is_dir() => Err(AppError::Message(
            "The saved path is a folder, so the recording was left in place.".into(),
        )),
        Ok(_) => {
            std::fs::remove_file(&path)?;
            Ok(())
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

#[cfg(unix)]
fn interrupt(child: &Child) {
    unsafe {
        libc::kill(child.id() as i32, libc::SIGINT);
    }
}

#[cfg(test)]
mod tests {
    use super::remove_saved_file;

    #[test]
    fn missing_file_is_already_gone() {
        let path = std::env::temp_dir().join("paroom-missing-recording.mov");
        let _ = std::fs::remove_file(&path);
        assert!(remove_saved_file(&path.to_string_lossy()).is_ok());
    }

    #[test]
    fn deletes_a_regular_file_and_refuses_a_folder() {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let file = std::env::temp_dir().join(format!("paroom-delete-{nanos}.mov"));
        let folder = std::env::temp_dir().join(format!("paroom-delete-dir-{nanos}"));
        std::fs::write(&file, b"video").unwrap();
        std::fs::create_dir_all(&folder).unwrap();

        assert!(remove_saved_file(&file.to_string_lossy()).is_ok());
        assert!(!file.exists());
        assert!(remove_saved_file(&folder.to_string_lossy()).is_err());
        assert!(folder.is_dir());

        let _ = std::fs::remove_dir(&folder);
    }
}

#[cfg(not(unix))]
fn interrupt(child: &Child) {
    let _ = child.id();
}
