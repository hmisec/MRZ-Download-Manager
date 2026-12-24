use std::time::Duration;

pub fn backoff_delay(attempt: u32, base_seconds: u64) -> Duration {
    let multiplier = 2u64.saturating_pow(attempt.min(5));
    Duration::from_secs((base_seconds.max(1) * multiplier).min(60))
}
