use serde::{Deserialize, Serialize};

/// Community plugin manifests are strictly opt-in (disabled by default)
/// and declare explicit read-only permissions with zero arbitrary command execution.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub permissions: Vec<String>,
    pub enabled: bool,
}
