use sqlx::SqlitePool;

use crate::errors::AppError;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Recording {
    pub id: String,
    pub title: String,
    pub file_path: String,
    pub thumbnail_path: Option<String>,
    pub duration: i64,
    pub file_size: i64,
    pub resolution: Option<String>,
    pub frame_rate: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RecordingSort {
    CreatedAt,
    Title,
    Duration,
    FileSize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SortDirection {
    Asc,
    Desc,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub total_recordings: i64,
    pub storage_bytes: i64,
    pub save_location: String,
    pub recent: Vec<Recording>,
}

const RECORDING_COLUMNS: &str = "id, title, file_path, thumbnail_path, duration, file_size, resolution, frame_rate, created_at, updated_at";

pub fn parse_sort(value: &str) -> Result<RecordingSort, AppError> {
    match value {
        "createdAt" | "created_at" => Ok(RecordingSort::CreatedAt),
        "title" => Ok(RecordingSort::Title),
        "duration" => Ok(RecordingSort::Duration),
        "fileSize" | "file_size" => Ok(RecordingSort::FileSize),
        _ => Err(AppError::InvalidInput(
            "sort must be createdAt, title, duration, or fileSize".into(),
        )),
    }
}

pub fn parse_direction(value: &str) -> Result<SortDirection, AppError> {
    match value {
        "asc" => Ok(SortDirection::Asc),
        "desc" => Ok(SortDirection::Desc),
        _ => Err(AppError::InvalidInput(
            "direction must be asc or desc".into(),
        )),
    }
}

pub fn like_pattern(search: &str) -> String {
    let mut escaped = String::with_capacity(search.len());
    for ch in search.chars() {
        if matches!(ch, '\\' | '%' | '_') {
            escaped.push('\\');
        }
        escaped.push(ch);
    }
    format!("%{escaped}%")
}

pub async fn dashboard_stats(pool: &SqlitePool) -> Result<DashboardStats, AppError> {
    let total_recordings: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM recordings")
        .fetch_one(pool)
        .await?;
    let storage_bytes: i64 =
        sqlx::query_scalar("SELECT COALESCE(SUM(file_size), 0) FROM recordings")
            .fetch_one(pool)
            .await?;
    let recent = sqlx::query_as::<_, Recording>(&format!(
        "SELECT {RECORDING_COLUMNS}
         FROM recordings
         ORDER BY created_at DESC
         LIMIT 6"
    ))
    .fetch_all(pool)
    .await?;
    let settings = super::settings::load_settings(pool).await?;

    Ok(DashboardStats {
        total_recordings,
        storage_bytes,
        save_location: settings.save_location,
        recent,
    })
}

pub async fn list_recordings(
    pool: &SqlitePool,
    search: &str,
    sort: RecordingSort,
    direction: SortDirection,
) -> Result<Vec<Recording>, AppError> {
    let sql = format!(
        "SELECT {RECORDING_COLUMNS}
         FROM recordings
         WHERE title LIKE ?1 ESCAPE '\\'
         ORDER BY {} {}, created_at DESC
         LIMIT 500",
        sort_column(sort),
        direction_sql(direction),
    );
    let recordings = sqlx::query_as::<_, Recording>(&sql)
        .bind(like_pattern(search))
        .fetch_all(pool)
        .await?;
    Ok(recordings)
}

fn sort_column(sort: RecordingSort) -> &'static str {
    match sort {
        RecordingSort::CreatedAt => "created_at",
        RecordingSort::Title => "title",
        RecordingSort::Duration => "duration",
        RecordingSort::FileSize => "file_size",
    }
}

pub struct NewRecording {
    pub id: String,
    pub title: String,
    pub file_path: String,
    pub duration_ms: i64,
    pub file_size: i64,
    pub resolution: String,
    pub frame_rate: i64,
    pub microphone_name: Option<String>,
    pub camera_name: String,
    pub recording_mode: String,
}

pub async fn insert_recording(
    pool: &SqlitePool,
    recording: &NewRecording,
) -> Result<Recording, AppError> {
    let now = chrono::Utc::now().to_rfc3339();
    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO recordings (
            id, title, file_path, thumbnail_path, duration, file_size,
            resolution, frame_rate, created_at, updated_at
         ) VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?6, ?7, ?8, ?8)",
    )
    .bind(&recording.id)
    .bind(&recording.title)
    .bind(&recording.file_path)
    .bind(recording.duration_ms.max(0))
    .bind(recording.file_size.max(0))
    .bind(&recording.resolution)
    .bind(recording.frame_rate)
    .bind(&now)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        "INSERT INTO recording_metadata (
            recording_id, microphone_name, camera_name, recording_mode, video_codec, audio_codec
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    )
    .bind(&recording.id)
    .bind(&recording.microphone_name)
    .bind(&recording.camera_name)
    .bind(&recording.recording_mode)
    .bind("h264")
    .bind("aac")
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let saved = sqlx::query_as::<_, Recording>(&format!(
        "SELECT {RECORDING_COLUMNS} FROM recordings WHERE id = ?1"
    ))
    .bind(&recording.id)
    .fetch_one(pool)
    .await?;
    Ok(saved)
}

pub fn valid_recording_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 80
        && id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_')
}

pub async fn recording(pool: &SqlitePool, id: &str) -> Result<Option<Recording>, AppError> {
    let row = sqlx::query_as::<_, Recording>(&format!(
        "SELECT {RECORDING_COLUMNS} FROM recordings WHERE id = ?1"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

pub async fn recording_path(pool: &SqlitePool, id: &str) -> Result<Option<String>, AppError> {
    let path = sqlx::query_scalar("SELECT file_path FROM recordings WHERE id = ?1")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    Ok(path)
}

pub async fn delete_recording(pool: &SqlitePool, id: &str) -> Result<bool, AppError> {
    let result = sqlx::query("DELETE FROM recordings WHERE id = ?1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() > 0)
}

fn direction_sql(direction: SortDirection) -> &'static str {
    match direction {
        SortDirection::Asc => "ASC",
        SortDirection::Desc => "DESC",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sort_parser_rejects_arbitrary_sql() {
        assert!(parse_sort("created_at; drop table recordings").is_err());
        assert!(parse_direction("desc; delete from recordings").is_err());
        assert_eq!(parse_sort("fileSize").unwrap(), RecordingSort::FileSize);
    }

    #[test]
    fn like_pattern_escapes_wildcards() {
        assert_eq!(like_pattern(r"100%_done"), r"%100\%\_done%");
        assert_eq!(like_pattern(""), "%%");
    }

    #[test]
    fn recording_ids_reject_path_characters() {
        assert!(valid_recording_id("rec-1_ok"));
        assert!(!valid_recording_id(""));
        assert!(!valid_recording_id("../secret"));
        assert!(!valid_recording_id("id with space"));
        assert!(!valid_recording_id(&"a".repeat(81)));
    }
}
