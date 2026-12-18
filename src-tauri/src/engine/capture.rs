use std::path::{Path, PathBuf};

pub fn recorder_available() -> bool {
    cfg!(target_os = "macos") && Path::new("/usr/sbin/screencapture").is_file()
}

pub fn capture_program() -> &'static str {
    "/usr/sbin/screencapture"
}

pub fn screen_capture_args(output: &Path, include_audio: bool) -> Vec<String> {
    let mut args = vec![
        "-x".to_string(),
        "-v".to_string(),
        "-C".to_string(),
        "-k".to_string(),
        "-D1".to_string(),
    ];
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

pub fn recording_file_name(stamp: &str) -> String {
    format!("Paroom-{stamp}.mov")
}

pub fn joined_output(directory: &Path, stamp: &str) -> PathBuf {
    directory.join(recording_file_name(stamp))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_args_record_video_and_keep_the_path_intact() {
        let output = Path::new("/Movies/Paroom/My Recording.mov");
        let with_audio = screen_capture_args(output, true);
        assert_eq!(with_audio[1], "-v");
        assert!(with_audio.iter().any(|arg| arg == "-g"));
        assert_eq!(with_audio.last().map(String::as_str), Some(output.to_str().unwrap()));

        let silent = screen_capture_args(output, false);
        assert!(!silent.iter().any(|arg| arg == "-g"));
        assert_eq!(silent.len(), with_audio.len() - 1);
    }

    #[test]
    fn empty_capture_error_points_at_screen_recording_permission() {
        let message = explain_capture_failure("");
        assert!(message.contains("Screen Recording"));
        let detailed = explain_capture_failure("could not create image from display");
        assert!(detailed.contains("Screen Recording"));
    }

    #[test]
    fn file_name_is_a_mov_in_the_save_folder() {
        let path = joined_output(Path::new("/tmp/Paroom"), "2026-12-18-204900");
        assert_eq!(
            path,
            PathBuf::from("/tmp/Paroom/Paroom-2026-12-18-204900.mov")
        );
    }
}
