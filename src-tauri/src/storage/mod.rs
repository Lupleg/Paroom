mod db;
pub mod projects;
mod recordings;
mod settings;

pub use db::{AppState, connect, migrate};
pub use projects::{StudioVersion, list_versions, load_project, load_version, save_project};
pub use recordings::{
    DashboardStats, NewRecording, Recording, dashboard_stats, delete_recording, insert_recording,
    list_recordings, parse_direction, parse_sort, recording, recording_path, valid_recording_id,
};
pub use settings::{
    KEY_SAVE_LOCATION, Settings, load_settings, seed_settings, update_setting, validate_setting,
};

#[cfg(test)]
mod tests {
    use super::recordings::{RecordingSort, SortDirection};
    use super::*;
    use chrono::Utc;
    use std::path::Path;

    #[tokio::test]
    async fn migration_seeds_settings_and_enforces_foreign_keys() {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!("paroom-phase1-{nanos}.db"));
        let _ = std::fs::remove_file(&path);

        let pool = connect(&path).await.expect("connect");
        migrate(&pool).await.expect("migrate");
        let save_dir = std::env::temp_dir().join(format!("paroom-saves-{nanos}"));
        seed_settings(&pool, &save_dir).await.expect("seed");

        let settings = load_settings(&pool).await.expect("settings");
        assert_eq!(settings.resolution, "1920x1080");
        assert_eq!(settings.frame_rate, 30);
        assert_eq!(settings.video_quality, "high");
        assert_eq!(settings.countdown_seconds, 3);
        assert_eq!(settings.theme, "system");
        assert_eq!(settings.webcam_position, "bottom-right");
        assert_eq!(
            settings.save_location,
            save_dir.to_string_lossy().to_string()
        );

        seed_settings(&pool, Path::new("/tmp/should-not-replace"))
            .await
            .expect("reseed");
        let settings = load_settings(&pool).await.expect("settings after reseed");
        assert_eq!(
            settings.save_location,
            save_dir.to_string_lossy().to_string()
        );

        update_setting(&pool, "theme", "dark").await.expect("theme");
        assert_eq!(load_settings(&pool).await.unwrap().theme, "dark");
        assert!(update_setting(&pool, "theme", "neon").await.is_err());

        let now = Utc::now().to_rfc3339();
        sqlx::query(
            "INSERT INTO recordings (
                id, title, file_path, thumbnail_path, duration, file_size,
                resolution, frame_rate, created_at, updated_at
             ) VALUES (?1, ?2, ?3, NULL, ?4, ?5, ?6, ?7, ?8, ?8)",
        )
        .bind("rec-1")
        .bind("100% done")
        .bind(save_dir.join("demo.mp4").to_string_lossy().to_string())
        .bind(65_000_i64)
        .bind(4096_i64)
        .bind("1920x1080")
        .bind(30_i64)
        .bind(&now)
        .execute(&pool)
        .await
        .unwrap();

        sqlx::query(
            "INSERT INTO recording_metadata (
                recording_id, microphone_name, camera_name, recording_mode, video_codec, audio_codec
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .bind("rec-1")
        .bind("Built-in Microphone")
        .bind(Option::<String>::None)
        .bind("screen")
        .bind("h264")
        .bind("aac")
        .execute(&pool)
        .await
        .unwrap();

        let stats = dashboard_stats(&pool).await.unwrap();
        assert_eq!(stats.total_recordings, 1);
        assert_eq!(stats.storage_bytes, 4096);
        assert_eq!(stats.recent.len(), 1);
        assert_eq!(stats.recent[0].title, "100% done");

        let found = list_recordings(&pool, "100%", RecordingSort::Title, SortDirection::Asc)
            .await
            .unwrap();
        assert_eq!(found.len(), 1);

        let injection = list_recordings(
            &pool,
            "'; DROP TABLE recordings; --",
            RecordingSort::CreatedAt,
            SortDirection::Desc,
        )
        .await
        .unwrap();
        assert!(injection.is_empty());

        let still_there: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM recordings")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(still_there, 1);

        assert!(delete_recording(&pool, "rec-1").await.unwrap());
        assert!(!delete_recording(&pool, "rec-1").await.unwrap());
        let metadata_left: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM recording_metadata")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(metadata_left, 0);
        assert!(recording(&pool, "rec-1").await.unwrap().is_none());

        pool.close().await;
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(format!("{}-wal", path.display()));
        let _ = std::fs::remove_file(format!("{}-shm", path.display()));
    }
}
