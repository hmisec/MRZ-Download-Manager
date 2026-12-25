use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256, Sha512};
use std::fs::File;
use std::io::{self, Read};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerificationReport {
    pub path: String,
    pub sha256: String,
    pub sha512: String,
    pub size_bytes: u64,
    pub expected_checksum: Option<String>,
    pub checksum_matched: Option<bool>,
}

pub fn verify_file(path: &str, expected_hex: Option<&str>) -> io::Result<VerificationReport> {
    let mut file = File::open(path)?;
    let mut hasher256 = Sha256::new();
    let mut hasher512 = Sha512::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total = 0u64;

    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher256.update(&buf[..n]);
        hasher512.update(&buf[..n]);
        total += n as u64;
    }

    let digest256 = hex::encode(hasher256.finalize());
    let digest512 = hex::encode(hasher512.finalize());
    let expected_norm = expected_hex.map(|s| s.trim().to_ascii_lowercase());
    let matched = expected_norm.as_deref().map(|e| {
        if e.len() == 128 {
            e == digest512
        } else {
            e == digest256
        }
    });

    Ok(VerificationReport {
        path: path.to_string(),
        sha256: digest256,
        sha512: digest512,
        size_bytes: total,
        expected_checksum: expected_norm,
        checksum_matched: matched,
    })
}
