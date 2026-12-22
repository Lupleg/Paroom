CREATE TABLE IF NOT EXISTS studio_projects (
    recording_id TEXT PRIMARY KEY NOT NULL,
    project_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (recording_id) REFERENCES recordings (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS studio_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recording_id TEXT NOT NULL,
    project_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (recording_id) REFERENCES recordings (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_studio_versions_recording_id
    ON studio_versions (recording_id, created_at);
