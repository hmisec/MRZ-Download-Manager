// Companion module stubs defining clean architectural boundaries for Stage 2–10 native Rust compilation.
// Full live runtime equivalents operate in /server/*.ts for preview verification.
pub fn build_http_client() -> Result<reqwest::Client, reqwest::Error> {
    reqwest::Client::builder()
        .user_agent("MRZ-Download-Manager/0.1.0")
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
}
