use chrono::Utc;
use sqlx::SqlitePool;

use crate::engine::project::StudioProject;
use crate::errors::AppError;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioVersion {
    pub id: i64,
    pub created_at: String,
}

pub async fn load_project(
    pool: &SqlitePool,
    recording_id: &str,
) -> Result<Option<StudioProject>, AppError> {
    let json: Option<String> =
        sqlx::query_scalar("SELECT project_json FROM studio_projects WHERE recording_id = ?1")
            .bind(recording_id)
            .fetch_optional(pool)
            .await?;
    match json {
        Some(json) => serde_json::from_str(&json)
            .map(Some)
            .map_err(|_| AppError::Message("The saved studio project could not be read.".into())),
        None => Ok(None),
    }
}

pub async fn save_project(
    pool: &SqlitePool,
    project: &StudioProject,
    keep_version: bool,
) -> Result<(), AppError> {
    let json = serde_json::to_string(project)
        .map_err(|_| AppError::Message("The studio project could not be saved.".into()))?;
    let now = Utc::now().to_rfc3339();
    sqlx::query(
        "INSERT INTO studio_projects (recording_id, project_json, updated_at)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(recording_id) DO UPDATE SET project_json = excluded.project_json, updated_at = excluded.updated_at",
    )
    .bind(&project.recording_id)
    .bind(&json)
    .bind(&now)
    .execute(pool)
    .await?;
    if keep_version {
        sqlx::query(
            "INSERT INTO studio_versions (recording_id, project_json, created_at) VALUES (?1, ?2, ?3)",
        )
        .bind(&project.recording_id)
        .bind(&json)
        .bind(&now)
        .execute(pool)
        .await?;
        sqlx::query(
            "DELETE FROM studio_versions WHERE recording_id = ?1 AND id NOT IN (
                SELECT id FROM studio_versions WHERE recording_id = ?1 ORDER BY id DESC LIMIT 20
             )",
        )
        .bind(&project.recording_id)
        .execute(pool)
        .await?;
    }
    Ok(())
}

pub async fn list_versions(
    pool: &SqlitePool,
    recording_id: &str,
) -> Result<Vec<StudioVersion>, AppError> {
    let rows = sqlx::query_as::<_, (i64, String)>(
        "SELECT id, created_at FROM studio_versions WHERE recording_id = ?1 ORDER BY id DESC LIMIT 20",
    )
    .bind(recording_id)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(id, created_at)| StudioVersion { id, created_at })
        .collect())
}

pub async fn load_version(
    pool: &SqlitePool,
    recording_id: &str,
    version_id: i64,
) -> Result<StudioProject, AppError> {
    let json: Option<String> = sqlx::query_scalar(
        "SELECT project_json FROM studio_versions WHERE recording_id = ?1 AND id = ?2",
    )
    .bind(recording_id)
    .bind(version_id)
    .fetch_optional(pool)
    .await?;
    let json = json.ok_or_else(|| AppError::InvalidInput("That version is no longer saved.".into()))?;
    serde_json::from_str(&json)
        .map_err(|_| AppError::Message("The saved studio version could not be read.".into()))
}
