use std::path::PathBuf;
use std::process::Child;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use chrono::{DateTime, Local};

use super::CaptureRegion;

pub struct ActiveSession {
    pub id: String,
    pub path: PathBuf,
    pub started: Instant,
    pub started_at: DateTime<Local>,
    pub child: Option<Child>,
    pub stderr: Arc<Mutex<String>>,
    pub parked_position: Option<(i32, i32)>,
    pub resolution: String,
    pub frame_rate: i64,
    pub include_audio: bool,
    pub retried_without_audio: bool,
    pub region: Option<CaptureRegion>,
    pub camera_only: bool,
    pub mode: String,
}

#[derive(Clone)]
pub struct Recorder {
    pub inner: Arc<Mutex<Option<ActiveSession>>>,
}

impl Default for Recorder {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(None)),
        }
    }
}

impl Recorder {
    pub fn lock(&self) -> std::sync::MutexGuard<'_, Option<ActiveSession>> {
        self.inner.lock().unwrap_or_else(|err| err.into_inner())
    }
}
