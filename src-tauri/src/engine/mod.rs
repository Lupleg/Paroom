mod bubble;
pub mod captions;
mod capture;
pub mod edit;
pub mod export;
pub mod lut;
pub mod project;
pub mod proxy;
pub mod segment;
mod session;
pub mod text_raster;
pub mod waveform;

pub use bubble::{BUBBLE_SIZE, bubble_origin, logical_work_area};
pub use capture::{
    capture_plan, capture_program, explain_capture_failure, joined_output, recorder_available,
    screen_capture_args, CapturePlan, CaptureRegion,
};
pub use session::{ActiveSession, Recorder};

use serde::Serialize;

use crate::platform;

/// Capture status reported to the desktop shell.
///
/// `ready` is true only when this operating system has a screen recorder Paroom can start.
/// ScreenCaptureKit and Windows.Graphics.Capture are not interchangeable,
/// and this module must not call into React or Tauri command handlers.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureStatus {
    pub ready: bool,
    pub backend: String,
    pub detail: String,
}

pub fn capture_status() -> CaptureStatus {
    let backend = platform::capture_backend();
    let ready = recorder_available();
    let detail = if ready {
        format!(
            "{backend} records the display. Your camera stays in a circular window on top of the screen and is part of the recording."
        )
    } else {
        format!(
            "{backend} is the capture backend for this operating system. It is not linked in this build, so Paroom cannot start a recording yet."
        )
    };
    CaptureStatus {
        ready,
        backend: backend.to_string(),
        detail,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_ready_follows_the_system_recorder() {
        let status = capture_status();
        assert_eq!(status.ready, recorder_available());
        assert!(!status.backend.is_empty());
        assert!(status.detail.contains(&status.backend));
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn macos_names_screencapturekit_and_can_record() {
        let status = capture_status();
        assert_eq!(status.backend, "ScreenCaptureKit");
        assert!(status.ready);
        assert!(status.detail.contains("circular window"));
    }

    #[test]
    #[cfg(target_os = "windows")]
    fn windows_names_graphics_capture() {
        assert_eq!(capture_status().backend, "Windows.Graphics.Capture");
        assert!(!capture_status().ready);
    }
}
