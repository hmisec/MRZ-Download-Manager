# Security Policy

## Safeguards Implemented

- **URL Validation**: Only `http:` and `https:` schemes (plus `ftp:` reserved in Rust) are allowed. Embedded credentials (`user:pass@host`) are rejected.
- **Private Network Blocking**: External downloads resolve DNS and block loopback, private RFC 1918, link-local, metadata (`169.254.169.254`), and multicast IP ranges on initial requests and every redirect hop.
- **Filename & Path Protection**: Filenames are sanitized while preserving Unicode and Turkish characters (`ğüşıöçĞÜŞİÖÇ`), blocking Windows reserved device names and path traversal sequences.
- **Safe Resume Verification**: `ETag` and `Last-Modified` headers are checked before appending resumed byte ranges. Mismatches halt unsafe merging immediately.
- **No Automatic Execution**: Downloaded files are never executed automatically.
- **Integrity Verification**: Streaming SHA-256 checksums verify consistency against trusted expected hashes. A checksum alone does not guarantee safety from malware.
- **Browser Native Messaging**: Extensions request minimal permissions (`contextMenus`, `downloads`, `nativeMessaging`, `storage`) and never read browser passwords or arbitrary local filesystem paths.
- **Updates**: No unverified update binaries are automatically downloaded or executed.

## Reporting Issues

Please report security issues privately through GitHub Security Advisories for the repository.
