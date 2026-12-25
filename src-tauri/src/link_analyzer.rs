use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LinkReport {
    pub url: String,
    pub status_code: Option<u16>,
    pub content_length: Option<u64>,
    pub supports_range: bool,
    pub mime_type: String,
    pub etag: Option<String>,
    pub last_modified: Option<String>,
    pub recommended_connections: u8,
}

pub fn recommend_connections(total_bytes: Option<u64>, supports_range: bool, max_allowed: u8) -> u8 {
    if !supports_range {
        return 1;
    }
    match total_bytes {
        Some(b) if b < 1024 * 1024 => max_allowed.min(2).max(1),
        Some(b) if b < 3 * 1024 * 1024 => max_allowed.min(4).max(1),
        _ => max_allowed.clamp(1, 16),
    }
}
