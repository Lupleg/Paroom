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
}
