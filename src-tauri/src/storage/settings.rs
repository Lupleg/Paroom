use std::collections::HashMap;
use std::path::Path;

use chrono::Utc;
use sqlx::SqlitePool;

use crate::errors::AppError;

pub const KEY_RESOLUTION: &str = "resolution";
pub const KEY_FRAME_RATE: &str = "frame_rate";
pub const KEY_VIDEO_QUALITY: &str = "video_quality";
pub const KEY_SAVE_LOCATION: &str = "save_location";
pub const KEY_MICROPHONE_ID: &str = "microphone_id";
pub const KEY_CAMERA_ID: &str = "camera_id";
pub const KEY_WEBCAM_POSITION: &str = "webcam_position";
pub const KEY_COUNTDOWN_SECONDS: &str = "countdown_seconds";
pub const KEY_THEME: &str = "theme";

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub resolution: String,
    pub frame_rate: u32,
    pub video_quality: String,
    pub save_location: String,
    pub microphone_id: String,
    pub camera_id: String,
    pub webcam_position: String,
    pub countdown_seconds: u32,
    pub theme: String,
}

pub async fn seed_settings(pool: &SqlitePool, save_location: &Path) -> Result<(), AppError> {
    let now = Utc::now().to_rfc3339();
    let save_location = save_location.to_string_lossy().to_string();
    let defaults = [
        (KEY_RESOLUTION, "1920x1080".to_string()),
        (KEY_FRAME_RATE, "30".to_string()),
        (KEY_VIDEO_QUALITY, "high".to_string()),
        (KEY_SAVE_LOCATION, save_location),
        (KEY_MICROPHONE_ID, "default".to_string()),
        (KEY_CAMERA_ID, "default".to_string()),
        (KEY_WEBCAM_POSITION, "bottom-right".to_string()),
        (KEY_COUNTDOWN_SECONDS, "3".to_string()),
        (KEY_THEME, "system".to_string()),
    ];

    for (key, value) in defaults {
        sqlx::query(
            "INSERT INTO settings (key, value, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO NOTHING",
        )
        .bind(key)
        .bind(value)
        .bind(&now)
        .execute(pool)
        .await?;
    }

    Ok(())
}

pub async fn load_settings(pool: &SqlitePool) -> Result<Settings, AppError> {
    let rows: Vec<(String, String)> =
        sqlx::query_as("SELECT key, value FROM settings")
            .fetch_all(pool)
            .await?;
    let values: HashMap<String, String> = rows.into_iter().collect();

    Ok(Settings {
        resolution: required(&values, KEY_RESOLUTION)?.to_string(),
        frame_rate: parse_u32(required(&values, KEY_FRAME_RATE)?, "frame rate")?,
        video_quality: required(&values, KEY_VIDEO_QUALITY)?.to_string(),
        save_location: required(&values, KEY_SAVE_LOCATION)?.to_string(),
        microphone_id: required(&values, KEY_MICROPHONE_ID)?.to_string(),
        camera_id: required(&values, KEY_CAMERA_ID)?.to_string(),
        webcam_position: required(&values, KEY_WEBCAM_POSITION)?.to_string(),
        countdown_seconds: parse_u32(required(&values, KEY_COUNTDOWN_SECONDS)?, "countdown")?,
        theme: required(&values, KEY_THEME)?.to_string(),
    })
}

pub async fn update_setting(pool: &SqlitePool, key: &str, value: &str) -> Result<(), AppError> {
    let key = validate_setting(key, value)?;
    let now = Utc::now().to_rfc3339();
    sqlx::query(
        "INSERT INTO settings (key, value, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at",
    )
    .bind(key)
    .bind(value)
    .bind(now)
    .execute(pool)
    .await?;
    Ok(())
}

pub fn validate_setting(key: &str, value: &str) -> Result<&'static str, AppError> {
    let canonical = canonical_key(key).ok_or_else(|| {
        AppError::InvalidInput(format!("unknown setting '{key}'"))
    })?;

    match canonical {
        KEY_RESOLUTION => {
            one_of(
                value,
                &["1280x720", "1920x1080", "2560x1440", "3840x2160"],
                "resolution",
            )?;
        }
        KEY_FRAME_RATE => one_of(value, &["24", "30", "60"], "frame rate")?,
        KEY_VIDEO_QUALITY => one_of(value, &["standard", "high", "maximum"], "video quality")?,
        KEY_SAVE_LOCATION => {
            if !is_absolute_path(value) {
                return Err(AppError::InvalidInput(
                    "save location must be an absolute folder path".into(),
                ));
            }
        }
        KEY_MICROPHONE_ID | KEY_CAMERA_ID => validate_device_id(value)?,
        KEY_WEBCAM_POSITION => one_of(
            value,
            &["top-left", "top-right", "bottom-left", "bottom-right"],
            "webcam position",
        )?,
        KEY_COUNTDOWN_SECONDS => one_of(value, &["0", "3", "5", "10"], "countdown")?,
        KEY_THEME => one_of(value, &["system", "light", "dark"], "theme")?,
        _ => {
            return Err(AppError::InvalidInput(format!(
                "unknown setting '{canonical}'"
            )));
        }
    }

    Ok(canonical)
}

pub fn is_absolute_path(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 1024
        && !value.contains('\0')
        && Path::new(value).is_absolute()
}

fn canonical_key(key: &str) -> Option<&'static str> {
    match key {
        "resolution" => Some(KEY_RESOLUTION),
        "frame_rate" | "frameRate" => Some(KEY_FRAME_RATE),
        "video_quality" | "videoQuality" => Some(KEY_VIDEO_QUALITY),
        "save_location" | "saveLocation" => Some(KEY_SAVE_LOCATION),
        "microphone_id" | "microphoneId" => Some(KEY_MICROPHONE_ID),
        "camera_id" | "cameraId" => Some(KEY_CAMERA_ID),
        "webcam_position" | "webcamPosition" => Some(KEY_WEBCAM_POSITION),
        "countdown_seconds" | "countdownSeconds" => Some(KEY_COUNTDOWN_SECONDS),
        "theme" => Some(KEY_THEME),
        _ => None,
    }
}

fn one_of(value: &str, allowed: &[&str], label: &str) -> Result<(), AppError> {
    if allowed.contains(&value) {
        Ok(())
    } else {
        Err(AppError::InvalidInput(format!(
            "{label} must be one of: {}",
            allowed.join(", ")
        )))
    }
}

fn validate_device_id(value: &str) -> Result<(), AppError> {
    if value.is_empty() || value.len() > 512 {
        return Err(AppError::InvalidInput(
            "device id is empty or too long".into(),
        ));
    }
    if value
        .chars()
        .any(|ch| ch.is_control() || matches!(ch, '"' | '\'' | ';'))
    {
        return Err(AppError::InvalidInput(
            "device id contains unsupported characters".into(),
        ));
    }
    Ok(())
}

fn required<'a>(values: &'a HashMap<String, String>, key: &str) -> Result<&'a str, AppError> {
    values.get(key).map(String::as_str).ok_or_else(|| {
        AppError::InvalidInput(format!("missing setting '{key}'"))
    })
}

fn parse_u32(value: &str, label: &str) -> Result<u32, AppError> {
    value.parse::<u32>().map_err(|_| {
        AppError::InvalidInput(format!("stored {label} is invalid"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_known_settings() {
        assert_eq!(
            validate_setting("resolution", "1920x1080").unwrap(),
            KEY_RESOLUTION
        );
        assert_eq!(validate_setting("frameRate", "60").unwrap(), KEY_FRAME_RATE);
        assert_eq!(validate_setting("theme", "dark").unwrap(), KEY_THEME);
        assert!(validate_setting("microphone_id", "default").is_ok());
    }

    #[test]
    fn rejects_unknown_or_unsafe_values() {
        assert!(validate_setting("api_key", "secret").is_err());
        assert!(validate_setting("theme", "neon").is_err());
        assert!(validate_setting("frame_rate", "120").is_err());
        assert!(validate_setting("save_location", "relative/folder").is_err());
        assert!(validate_setting("save_location", "/tmp/paroom\0hidden").is_err());
        assert!(validate_setting("camera_id", "cam';drop").is_err());
    }

    #[test]
    fn absolute_paths_follow_the_host() {
        let path = std::env::temp_dir();
        let text = path.to_string_lossy().to_string();
        assert!(is_absolute_path(&text));
        assert!(!is_absolute_path(""));
        assert!(!is_absolute_path("Paroom"));
    }
}
