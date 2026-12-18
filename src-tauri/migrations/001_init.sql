-- Paroom stores metadata only. Video bytes stay on the filesystem.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS recordings (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    file_path TEXT NOT NULL,
    thumbnail_path TEXT,
    -- Duration is stored in milliseconds.
    duration INTEGER NOT NULL DEFAULT 0 CHECK (duration >= 0),
    file_size INTEGER NOT NULL DEFAULT 0 CHECK (file_size >= 0),
    resolution TEXT,
    frame_rate INTEGER CHECK (frame_rate IS NULL OR frame_rate > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recordings_created_at ON recordings (created_at);
CREATE INDEX IF NOT EXISTS idx_recordings_title ON recordings (title);

CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recording_metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recording_id TEXT NOT NULL,
    microphone_name TEXT,
    camera_name TEXT,
    recording_mode TEXT,
    video_codec TEXT,
    audio_codec TEXT,
    FOREIGN KEY (recording_id) REFERENCES recordings (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recording_metadata_recording_id
    ON recording_metadata (recording_id);
