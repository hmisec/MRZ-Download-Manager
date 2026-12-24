pub const GITHUB_RELEASES_API: &str = "https://api.github.com/repos/mrz-download-manager/mrz/releases/latest";

/// Manual user-controlled release metadata only. Never downloads or executes unverified binaries.
pub fn current_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
