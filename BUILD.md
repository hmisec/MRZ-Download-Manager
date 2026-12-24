# Build Instructions

## Running the Preview Web/Node.js Engine

Requirements: Node.js 20+ (tested on Node 22.24.0).

```bash
npm install
npm run dev
```

For production build + lint check:

```bash
npm run lint
npm run build
npm start
```

## Building the Native Windows Desktop App (Tauri 2 + Rust)

Requirements on Windows 10/11:
1. Rust toolchain (`rustup` stable MSVC)
2. Visual Studio Build Tools (C++ workload + Windows SDK)
3. Node.js 20+
4. WebView2 Runtime (preinstalled on Windows 11)

Build commands:

```bash
npm install
npm install -D @tauri-apps/cli
npx tauri dev
npx tauri build
```

Installers (`NSIS` / `MSI`) are output under `src-tauri/target/release/bundle/`.

## Portable Package

Copy `mrz-download-manager.exe` to a user-writable folder and create an empty file named `portable.marker` in the same directory. The application will store its SQLite database locally in `./data/`.

## Loading Browser Extensions (Development)

- **Chrome / Edge**: Open `chrome://extensions` or `edge://extensions`, enable Developer mode, click **Load unpacked**, select `extensions/chromium/`.
- **Firefox**: Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, select `extensions/firefox/manifest.json`.
