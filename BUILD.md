# Build Instructions / Derleme Talimatları

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

### Önizleme Web / Node.js Motorunu Çalıştırma

Gereksinimler: Node.js 20+ (Node 22.24.0 üzerinde test edilmiştir).

```bash
npm install
npm run dev
```

Otomatik testler, tip kontrolü ve üretim derlemesi için:

```bash
npx tsx --test --test-concurrency=1 server/v2.test.ts server/v3.test.ts
npm run lint
npm run build
npm start
```

### Docker ile Çalıştırma

```bash
docker compose up -d --build
```

Tarayıcıda `http://localhost:3000` adresini açın. İndirilen dosyalar ve uygulama durumu `./data` klasöründe kalıcı olarak saklanır. Docker Compose olmadan:

```bash
docker build -t mrz-download-manager .
docker run -d --name mrz-download-manager -p 3000:3000 -v "$(pwd)/data:/app/data" --restart unless-stopped mrz-download-manager
```

### Yerel Windows Masaüstü Uygulamasını Derleme (Tauri 2 + Rust)

Windows 10/11 gereksinimleri:
1. Rust araç zinciri (`rustup` stable MSVC)
2. Visual Studio Build Tools (C++ iş yükü + Windows SDK)
3. Node.js 20+
4. WebView2 Runtime (Windows 11'de önceden kuruludur)

Derleme komutları:

```bash
npm install
npm install -D @tauri-apps/cli
npx tauri dev
npx tauri build
```

Yükleyiciler (`NSIS` / `MSI`) `src-tauri/target/release/bundle/` klasörüne oluşturulur.

### Taşınabilir Paket (Portable Package)

`mrz-download-manager.exe` dosyasını yazılabilir bir klasöre kopyalayın ve aynı dizine `portable.marker` adlı boş bir dosya oluşturun. Uygulama SQLite veritabanını yerel olarak `./data/` klasöründe saklar.

### Tarayıcı Uzantılarını Yükleme (Geliştirme Modu)

- **Chrome / Edge:** `chrome://extensions` veya `edge://extensions` adresini açın, Geliştirici modunu etkinleştirin, **Paketlenmemiş öğe yükle** seçeneğine tıklayın ve `extensions/chromium/` klasörünü seçin.
- **Firefox:** `about:debugging#/runtime/this-firefox` adresini açın, **Geçici Eklenti Yükle** seçeneğine tıklayın ve `extensions/firefox/manifest.json` dosyasını seçin.

---

## English

### Running the Preview Web/Node.js Engine

Requirements: Node.js 20+ (tested on Node 22.24.0).

```bash
npm install
npm run dev
```

For automated tests, lint check, and production build:

```bash
npx tsx --test --test-concurrency=1 server/v2.test.ts server/v3.test.ts
npm run lint
npm run build
npm start
```

### Running with Docker

```bash
docker compose up -d --build
```

Open `http://localhost:3000`. Downloads and application state persist in `./data`. Without Docker Compose:

```bash
docker build -t mrz-download-manager .
docker run -d --name mrz-download-manager -p 3000:3000 -v "$(pwd)/data:/app/data" --restart unless-stopped mrz-download-manager
```

### Building the Native Windows Desktop App (Tauri 2 + Rust)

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

### Portable Package

Copy `mrz-download-manager.exe` to a user-writable folder and create an empty file named `portable.marker` in the same directory. The application will store its SQLite database locally in `./data/`.

### Loading Browser Extensions (Development)

- **Chrome / Edge:** Open `chrome://extensions` or `edge://extensions`, enable Developer mode, click **Load unpacked**, select `extensions/chromium/`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, select `extensions/firefox/manifest.json`.
