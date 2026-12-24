# Architecture Overview

MRZ Download Manager separates its interface, runtime orchestration, download engine, persistence, security checks, and browser integration into independent modules.

## Directory Layout

```text
/
├── src/                        # React + TypeScript + Tailwind CSS UI
│   ├── components/             # Modular views & controls
│   ├── utils/format.ts         # Byte, speed, ETA, and URL helpers
│   ├── i18n.ts                 # English & Turkish translations
│   └── App.tsx                 # Main desktop shell (10 sections)
├── server/                     # Live Node.js download engine (preview runtime)
│   ├── download_engine.ts      # Segmentation, recovery, queues, bandwidth
│   ├── security_manager.ts     # SSRF blocking, path confinement, MIME/magic
│   ├── database_manager.ts     # Atomic persistent state + startup recovery
│   ├── file_manager.ts         # Category folders, conflicts, segment merge
│   ├── integrity_checker.ts    # Streaming SHA-256 verification
│   └── test_server.ts          # Deterministic HTTP Range/drop/ETag simulator
├── src-tauri/                  # Native Windows Tauri 2 + Rust + SQLite scaffold
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/                    # Independent Rust engine modules
├── extensions/                 # WebExtensions + Native Messaging manifests
│   ├── chromium/               # Chrome & Edge MV3
│   ├── firefox/                # Mozilla Firefox WebExtension
│   └── native-messaging/       # Host manifests
└── docs/                       # Open-source documentation
```

## Download State Machine

`Pending` → `Connecting` → `Downloading` → `Verifying` → `Completed`

Recoverable & terminal transitions:
- `Downloading` ↔ `Paused`
- `Downloading` → `Interrupted` → `Recovering` → `Downloading`
- Any active/pending state → `Cancelled`
- Unrecoverable HTTP/integrity/ETag drift error → `Failed`

Completion is never reported before segment merging and integrity verification finish successfully.

## Windows-Specific Integration Notes

- **Portable Mode**: In `src-tauri/src/database_manager.rs`, placing an empty `portable.marker` file beside `mrz-download-manager.exe` stores SQLite data and settings in `./data/` with no registry writes.
- **Native Messaging**: Browser extensions communicate strictly over `stdio` with `org.mrz.downloadmanager`, allowing normal browser downloads as fallback whenever the desktop app is closed.
- **Code Signing**: Windows code signing certificates may involve cost; unsigned builds remain auditable via published SHA-256 release hashes.
