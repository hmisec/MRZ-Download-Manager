# Changelog

## 0.1.0 — Stage 1 Foundation + Live Preview Engine

- Established MRZ Download Manager branding, open-source documentation, and dual licensing (`MIT OR Apache-2.0`).
- Implemented live Node.js HTTP/HTTPS download engine supporting adaptive HTTP Range segmentation (default 8 connections), pause/resume, mid-stream drop recovery, ETag mismatch protection, retries, multi-queue scheduling, bandwidth profiles, category auto-organization, and streaming SHA-256 verification.
- Built modern React + TypeScript + Tailwind CSS desktop interface with all 10 navigation views, dark/light/system themes, English & Turkish localization, list/compact density toggle, live SVG speed graph, drag-and-drop URLs, and optional clipboard prompt.
- Added built-in offline verification suite simulating Range, interrupted connections, slow networks, single-connection fallback, HTTP 503, HTTP 410, ETag drift, and malformed headers.
- Created native Tauri 2 + Rust + SQLite module scaffold (`src-tauri/`).
- Created Chrome/Edge MV3 and Firefox WebExtension sources with Native Messaging host manifests (`extensions/`).
