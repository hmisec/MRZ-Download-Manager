mod bandwidth_controller;
mod connection_manager;
mod database_manager;
mod download_engine;
mod duplicate_detector;
mod file_manager;
mod integrity_checker;
mod link_analyzer;
mod plugin_manager;
mod queue_manager;
mod recovery_manager;
mod resume_manager;
mod retry_manager;
mod scheduler;
mod security_manager;
mod segment_manager;
mod update_manager;

use std::sync::Arc;
use tokio::sync::Mutex;

pub struct AppState {
    pub db: Arc<Mutex<database_manager::DatabaseManager>>,
}

#[tauri::command]
fn get_app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "MRZ Download Manager",
        "version": env!("CARGO_PKG_VERSION"),
        "license": "MIT OR Apache-2.0",
        "telemetry": false,
        "platform": std::env::consts::OS
    })
}

#[tauri::command]
fn validate_url(url: String) -> Result<String, String> {
    security_manager::validate_download_url(&url).map_err(|e| e.to_string())
}

#[tauri::command]
fn verify_file_sha256(path: String, expected_hex: Option<String>) -> Result<integrity_checker::VerificationReport, String> {
    integrity_checker::verify_file(&path, expected_hex.as_deref()).map_err(|e| e.to_string())
}

fn main() {
    let db_path = database_manager::default_db_path();
    let db_manager = database_manager::DatabaseManager::open(&db_path)
        .expect("Failed to initialize local SQLite database");

    let state = AppState {
        db: Arc::new(Mutex::new(db_manager)),
    };

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            validate_url,
            verify_file_sha256
        ])
        .run(tauri::generate_context!())
        .expect("Error while running MRZ Download Manager");
}
