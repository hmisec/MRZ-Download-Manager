/// Verifies ETag and Last-Modified headers before resuming a partial download.
pub fn can_safely_resume(
    previous_etag: Option<&str>,
    current_etag: Option<&str>,
    previous_last_modified: Option<&str>,
    current_last_modified: Option<&str>,
    supports_range: bool,
) -> bool {
    if !supports_range {
        return false;
    }
    if let (Some(a), Some(b)) = (previous_etag, current_etag) {
        return a == b;
    }
    if let (Some(a), Some(b)) = (previous_last_modified, current_last_modified) {
        return a == b;
    }
    true
}
