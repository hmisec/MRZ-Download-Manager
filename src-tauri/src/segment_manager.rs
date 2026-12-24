use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SegmentRange {
    pub index: usize,
    pub start_byte: u64,
    pub end_byte: u64,
    pub downloaded_bytes: u64,
}

pub fn plan_segments(total_bytes: u64, supports_range: bool, max_connections: u8) -> Vec<SegmentRange> {
    if !supports_range || total_bytes < 256 * 1024 || max_connections <= 1 {
        return vec![SegmentRange {
            index: 0,
            start_byte: 0,
            end_byte: total_bytes.saturating_sub(1),
            downloaded_bytes: 0,
        }];
    }

    let count = if total_bytes < 1024 * 1024 {
        max_connections.min(2) as usize
    } else if total_bytes < 3 * 1024 * 1024 {
        max_connections.min(4) as usize
    } else {
        max_connections.clamp(1, 16) as usize
    };

    let chunk = total_bytes / count as u64;
    (0..count)
        .map(|i| {
            let start = i as u64 * chunk;
            let end = if i == count - 1 {
                total_bytes - 1
            } else {
                (i as u64 + 1) * chunk - 1
            };
            SegmentRange {
                index: i,
                start_byte: start,
                end_byte: end,
                downloaded_bytes: 0,
            }
        })
        .collect()
}
