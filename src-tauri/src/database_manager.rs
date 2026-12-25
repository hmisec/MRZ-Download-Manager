use rusqlite::{Connection, Result as SqlResult};
use std::path::{Path, PathBuf};

pub struct DatabaseManager {
    conn: Connection,
}

impl DatabaseManager {
    pub fn open(path: &Path) -> SqlResult<Self> {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let conn = Connection::open(path)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
        let manager = Self { conn };
        manager.run_migrations()?;
        Ok(manager)
    }

    pub fn run_migrations(&self) -> SqlResult<()> {
        self.conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS downloads (
                id TEXT PRIMARY KEY,
                url TEXT NOT NULL,
                filename TEXT NOT NULL,
                destination TEXT,
                total_size INTEGER,
                downloaded_bytes INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                etag TEXT,
                last_modified TEXT,
                segment_metadata TEXT,
                retry_count INTEGER NOT NULL DEFAULT 0,
                expected_sha256 TEXT,
                actual_sha256 TEXT,
                verification_status TEXT NOT NULL DEFAULT 'unverified',
                queue_id TEXT NOT NULL DEFAULT 'default',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS queues (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                max_concurrent INTEGER NOT NULL DEFAULT 3,
                paused INTEGER NOT NULL DEFAULT 0,
                priority_mode TEXT NOT NULL DEFAULT 'fifo',
                schedule_enabled INTEGER NOT NULL DEFAULT 0,
                schedule_start TEXT NOT NULL DEFAULT '02:00',
                schedule_end TEXT NOT NULL DEFAULT '06:00'
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS verification_history (
                id TEXT PRIMARY KEY,
                download_id TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                sha512 TEXT,
                expected_checksum TEXT,
                size_bytes INTEGER NOT NULL,
                mime_mismatch INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                checked_at TEXT NOT NULL,
                FOREIGN KEY (download_id) REFERENCES downloads(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS download_profiles (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                connections INTEGER NOT NULL DEFAULT 8,
                speed_limit_kbps INTEGER NOT NULL DEFAULT 0,
                max_retries INTEGER NOT NULL DEFAULT 3,
                auto_resume INTEGER NOT NULL DEFAULT 1,
                schedule_only INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS custom_categories (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                folder_name TEXT NOT NULL,
                extensions TEXT NOT NULL,
                mime_prefixes TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS statistics_events (
                id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                category TEXT NOT NULL,
                bytes INTEGER NOT NULL DEFAULT 0,
                avg_speed_bps INTEGER NOT NULL DEFAULT 0,
                peak_speed_bps INTEGER NOT NULL DEFAULT 0,
                timestamp TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS plugins (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                version TEXT NOT NULL,
                permissions TEXT NOT NULL,
                signature_status TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 0
            );
            "#,
        )
    }

    pub fn mark_in_flight_interrupted(&self) -> SqlResult<usize> {
        self.conn.execute(
            "UPDATE downloads SET status = 'Interrupted' WHERE status IN ('Downloading', 'Connecting', 'Recovering', 'Verifying')",
            [],
        )
    }
}

pub fn default_db_path() -> PathBuf {
    // Portable mode support: check next to executable for portable.marker
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if dir.join("portable.marker").exists() {
                return dir.join("data").join("mrz_downloads.db");
            }
        }
    }
    directories::ProjectDirs::from("org", "mrz", "MRZ Download Manager")
        .map(|d| d.data_local_dir().join("mrz_downloads.db"))
        .unwrap_or_else(|| PathBuf::from("mrz_downloads.db"))
}
