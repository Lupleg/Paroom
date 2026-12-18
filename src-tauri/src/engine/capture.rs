use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CaptureRegion {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CapturePlan {
    Screen,
    Area(CaptureRegion),
    Camera,
}

impl CapturePlan {
    pub fn extension(self) -> &'static str {
        match self {
            CapturePlan::Camera => "mp4",
            CapturePlan::Screen | CapturePlan::Area(_) => "mov",
        }
    }

    pub fn region(self) -> Option<CaptureRegion> {
        match self {
            CapturePlan::Area(region) => Some(region),
            CapturePlan::Screen | CapturePlan::Camera => None,
        }
    }

    pub fn is_camera(self) -> bool {
        matches!(self, CapturePlan::Camera)
    }

    pub fn label(self) -> &'static str {
        match self {
            CapturePlan::Screen => "screen",
            CapturePlan::Area(_) => "area",
            CapturePlan::Camera => "camera",
        }
    }
}

pub fn capture_plan(
    mode: &str,
    x: Option<f64>,
    y: Option<f64>,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<CapturePlan, &'static str> {
    match mode {
        "screen" => Ok(CapturePlan::Screen),
        "camera" => Ok(CapturePlan::Camera),
        "area" => {
            let (Some(x), Some(y), Some(width), Some(height)) = (x, y, width, height) else {
                return Err("Choose an area before recording.");
            };
            if ![x, y, width, height].iter().all(|value| value.is_finite()) {
                return Err("The selected area is not valid.");
            }
            if !(80.0..=10_000.0).contains(&width) || !(80.0..=10_000.0).contains(&height) {
                return Err("The selected area needs to be at least 80 by 80.");
            }
            Ok(CapturePlan::Area(CaptureRegion {
                x: x.round() as i32,
                y: y.round() as i32,
                width: width.round() as i32,
                height: height.round() as i32,
            }))
        }
        _ => Err("Choose full screen, a selected area, or camera."),
    }
}

pub fn recorder_available() -> bool {
    cfg!(target_os = "macos") && Path::new("/usr/sbin/screencapture").is_file()
}

pub fn capture_program() -> &'static str {
    "/usr/sbin/screencapture"
}

pub fn screen_capture_args(
    output: &Path,
    include_audio: bool,
    region: Option<CaptureRegion>,
) -> Vec<String> {
    let mut args = vec!["-x".to_string(), "-v".to_string(), "-C".to_string(), "-k".to_string()];
    if let Some(region) = region {
        args.push(format!(
            "-R{},{},{},{}",
            region.x, region.y, region.width, region.height
        ));
    } else {
        args.push("-D1".to_string());
    }
    if include_audio {
        args.push("-g".to_string());
    }
    args.push(output.to_string_lossy().into_owned());
    args
}

pub fn explain_capture_failure(stderr: &str) -> String {
    let text = stderr.trim();
    let lower = text.to_ascii_lowercase();
    if text.is_empty()
        || lower.contains("could not create")
        || lower.contains("permission")
        || lower.contains("not authorized")
        || lower.contains("tcc")
    {
        "Paroom could not record the screen. Allow Paroom in System Settings → Privacy & Security → Screen Recording, allow the microphone if you want sound, then try again.".into()
    } else {
        format!("Screen recording failed. {text}")
    }
}

pub fn joined_output(directory: &Path, stamp: &str, extension: &str) -> PathBuf {
    directory.join(format!("Paroom-{stamp}.{extension}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_args_record_video_and_keep_the_path_intact() {
        let output = Path::new("/Movies/Paroom/My Recording.mov");
        let with_audio = screen_capture_args(output, true, None);
        assert_eq!(with_audio[1], "-v");
        assert!(with_audio.iter().any(|arg| arg == "-D1"));
        assert!(with_audio.iter().any(|arg| arg == "-g"));
        assert_eq!(
            with_audio.last().map(String::as_str),
            Some(output.to_str().unwrap())
        );

        let silent = screen_capture_args(output, false, None);
        assert!(!silent.iter().any(|arg| arg == "-g"));
        assert_eq!(silent.len(), with_audio.len() - 1);
    }

    #[test]
    fn area_capture_uses_the_rectangle_and_not_the_whole_display() {
        let output = Path::new("/tmp/Paroom/area.mov");
        let region = CaptureRegion {
            x: 120,
            y: 80,
            width: 640,
            height: 360,
        };
        let args = screen_capture_args(output, true, Some(region));
        assert!(args.iter().any(|arg| arg == "-R120,80,640,360"));
        assert!(!args.iter().any(|arg| arg == "-D1"));
    }

    #[test]
    fn capture_plan_accepts_the_three_modes() {
        assert_eq!(capture_plan("screen", None, None, None, None), Ok(CapturePlan::Screen));
        assert_eq!(capture_plan("camera", None, None, None, None), Ok(CapturePlan::Camera));
        assert_eq!(
            capture_plan("area", Some(10.4), Some(20.6), Some(800.0), Some(450.0)),
            Ok(CapturePlan::Area(CaptureRegion {
                x: 10,
                y: 21,
                width: 800,
                height: 450,
            }))
        );
        assert!(capture_plan("area", None, None, None, None).is_err());
        assert!(capture_plan("area", Some(0.0), Some(0.0), Some(40.0), Some(400.0)).is_err());
        assert!(capture_plan("window", None, None, None, None).is_err());
        assert_eq!(CapturePlan::Camera.extension(), "mp4");
        assert_eq!(CapturePlan::Screen.extension(), "mov");
    }

    #[test]
    fn empty_capture_error_points_at_screen_recording_permission() {
        let message = explain_capture_failure("");
        assert!(message.contains("Screen Recording"));
        let detailed = explain_capture_failure("could not create image from display");
        assert!(detailed.contains("Screen Recording"));
    }

    #[test]
    fn file_name_is_in_the_save_folder() {
        let path = joined_output(Path::new("/tmp/Paroom"), "2026-12-18-204900", "mov");
        assert_eq!(
            path,
            PathBuf::from("/tmp/Paroom/Paroom-2026-12-18-204900.mov")
        );
    }
}
