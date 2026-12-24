# MRZ Download Manager

Free forever. Open source. Advertisement-free. Privacy-first. Local-only.

**MRZ Download Manager** is a modern, multi-connection download manager built as an open-source alternative to Internet Download Manager (IDM).

## Core Principles

- 100% free forever with no ads, subscriptions, or locked features
- No mandatory registration or cloud accounts
- Zero telemetry, tracking, or background data collection
- Local persistent recovery for interrupted transfers
- Transparent security: strict URL validation, filename sanitization, path traversal protection, and SHA-256 verification

## What Runs Live Right Now (Preview Runtime)

Inside the web/Node.js runtime (`server.ts` + `server/*`):

- Real HTTP/HTTPS downloads with redirect validation and private/loopback IP blocking
- Adaptive multi-connection HTTP Range segmentation (default 8 connections) with single-connection fallback
- Byte-offset pause/resume, automatic retry backoff, and ETag mismatch protection
- Crash-safe local persistence and startup recovery (`data/mrz-state.json`)
- Multi-queue management, priority modes, and scheduling windows
- Bandwidth profiles (Unrestricted, Gaming, Video Streaming, Custom)
- Smart category organization with Unicode/Turkish filename preservation
- Security Center with streaming SHA-256 verification, binary magic-byte detection, and executable warnings
- Built-in local Range & Recovery Verification Suite for deterministic testing
- Full English (`en`) and Turkish (`tr`) interface with Dark, Light, and System themes

## Native Windows Desktop Scaffold (`src-tauri/` & `extensions/`)

This repository also contains the native Tauri 2 + Rust + SQLite desktop scaffold and browser extension sources:

- `src-tauri/` — Tauri 2 configuration, `Cargo.toml`, and modular Rust crates (`download_engine`, `connection_manager`, `segment_manager`, `resume_manager`, `retry_manager`, `queue_manager`, `scheduler`, `bandwidth_controller`, `file_manager`, `integrity_checker`, `recovery_manager`, `database_manager`, `security_manager`, `update_manager`)
- `extensions/chromium/` — Manifest V3 extension for Google Chrome and Microsoft Edge
- `extensions/firefox/` — Compatible WebExtension for Mozilla Firefox
- `extensions/native-messaging/` — Windows Native Messaging host manifests

> **Honest Build Note:** The native Windows Tauri/Rust binary and installers (`NSIS`/`MSI`) have not been compiled or executed inside this Linux preview environment. See `BUILD.md` for exact Windows build commands.

## License

Dual-licensed under **MIT OR Apache-2.0**.
