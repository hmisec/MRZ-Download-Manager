pub enum BandwidthProfile {
    Unrestricted,
    Gaming { limit_kbps: u64 },
    Streaming { limit_kbps: u64 },
    Custom { limit_kbps: u64 },
}

impl BandwidthProfile {
    pub fn effective_bps(&self) -> Option<u64> {
        match self {
            Self::Unrestricted => None,
            Self::Gaming { limit_kbps }
            | Self::Streaming { limit_kbps }
            | Self::Custom { limit_kbps } => {
                if *limit_kbps == 0 { None } else { Some(limit_kbps * 1024) }
            }
        }
    }
}
