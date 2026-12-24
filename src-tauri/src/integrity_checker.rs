use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{self, Read};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerificationReport {
    pub path: String,
    pub sha256: String,
    pub size_bytes: u64,
    pub expected_sha256: Option<String>,
    pub checksum_matched: Option<bool>,
}

pub fn verify_file(path: &str, expected_hex: Option<&str>) -> io::Result<VerificationReport> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total = 0u64;

    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total += n as u64;
    }

    let digest = hex::encode(hasher.finalize());
    let expected_norm = expected_hex.map(|s| s.trim().to_ascii_lowercase());
    let matched = expected_norm.as_deref().map(|e| e == digest);

    Ok(VerificationReport {
        path: path.to_string(),
        sha256: digest,
        size_bytes: total,
        expected_sha256: expected_norm,
        checksum_matched: matched,
    })
}
