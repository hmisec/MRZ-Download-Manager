use std::path::{Component, Path, PathBuf};
use thiserror::Error;
use url::Url;

#[derive(Error, Debug)]
pub enum SecurityError {
    #[error("Malformed URL: {0}")]
    InvalidUrl(String),
    #[error("Unsupported URL scheme '{0}'. Only http, https, and ftp are permitted.")]
    UnsupportedScheme(String),
    #[error("Embedded credentials in URLs are rejected for security.")]
    EmbeddedCredentials,
    #[error("Path traversal attempt rejected.")]
    PathTraversal,
}

pub fn validate_download_url(raw: &str) -> Result<String, SecurityError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 4096 {
        return Err(SecurityError::InvalidUrl("URL is empty or exceeds maximum length".into()));
    }
    let parsed = Url::parse(trimmed).map_err(|e| SecurityError::InvalidUrl(e.to_string()))?;
    match parsed.scheme() {
        "http" | "https" | "ftp" => {}
        other => return Err(SecurityError::UnsupportedScheme(other.to_string())),
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(SecurityError::EmbeddedCredentials);
    }
    Ok(parsed.to_string())
}

pub fn sanitize_filename(raw: &str) -> String {
    let base = raw
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("download.bin")
        .trim();

    let mut out = String::with_capacity(base.len());
    for ch in base.chars() {
        if matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || ch.is_control() {
            out.push('_');
        } else {
            out.push(ch);
        }
    }

    let trimmed = out.trim_matches(|c: char| c == ' ' || c == '.');
    if trimmed.is_empty() {
        "download.bin".to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn resolve_inside_directory(base: &Path, relative: &Path) -> Result<PathBuf, SecurityError> {
    for comp in relative.components() {
        if matches!(comp, Component::ParentDir | Component::RootDir | Component::Prefix(_)) {
            return Err(SecurityError::PathTraversal);
        }
    }
    Ok(base.join(relative))
}
