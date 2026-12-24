# Contributing

Contributions are welcome under the project's dual license (`MIT OR Apache-2.0`).

1. Keep the app free of ads, tracking, paid APIs, and proprietary SDKs.
2. Follow modular architecture boundaries (`server/`, `src/`, `src-tauri/src/`, `extensions/`).
3. Never use `unwrap()` or `expect()` for ordinary recoverable runtime errors in Rust modules.
4. Run `npm run lint` and `npm run build` before submitting changes.
5. Do not mark tests as passed unless they have actually been executed.

## Dependency License Inventory

Runtime web/Node dependencies:
- `react`, `react-dom` (MIT)
- `lucide-react` (ISC)
- `express` (MIT)
- `dotenv` (BSD-2-Clause)
- `vite` (MIT)
- `tailwindcss` (MIT)

Native Rust crate manifest (`src-tauri/Cargo.toml`):
- `tauri` (MIT / Apache-2.0)
- `tokio`, `reqwest`, `serde`, `serde_json`, `sha2`, `url`, `uuid`, `thiserror`, `futures-util`, `directories` (MIT / Apache-2.0)
- `rusqlite` (MIT)
- `chrono` (MIT / Apache-2.0)
