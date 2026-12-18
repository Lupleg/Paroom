use serde::Serialize;

use crate::platform;

/// Capture status reported to the desktop shell.
///
/// `ready` stays false until the native recording engine is linked.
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
    CaptureStatus {
        ready: false,
        backend: backend.to_string(),
        detail: format!(
            "{backend} is the capture backend for this operating system. It is not linked in this build, so Paroom cannot start a recording yet."
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_is_not_marked_ready_before_the_engine_exists() {
        let status = capture_status();
        assert!(!status.ready);
        assert!(!status.backend.is_empty());
        assert!(status.detail.contains(&status.backend));
    }

    #[test]
    #[cfg(target_os = "macos")]
    fn macos_names_screencapturekit() {
        assert_eq!(capture_status().backend, "ScreenCaptureKit");
    }

    #[test]
    #[cfg(target_os = "windows")]
    fn windows_names_graphics_capture() {
        assert_eq!(capture_status().backend, "Windows.Graphics.Capture");
    }
}
