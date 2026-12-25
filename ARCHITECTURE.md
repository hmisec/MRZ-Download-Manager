# Architecture Overview / Mimari Genel Bakış

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

MRZ Download Manager; kullanıcı arayüzünü, çalışma zamanı yönetimini, indirme motorunu, veri kalıcılığını, güvenlik kontrollerini ve tarayıcı entegrasyonunu birbirinden bağımsız modüller halinde ayırır.

### Dizin Yapısı

```text
/
├── src/                        # React + TypeScript + Tailwind CSS arayüzü
│   ├── components/             # Modüler görünümler, Akıllı Araçlar, Detay Çekmecesi
│   ├── utils/format.ts         # Bayt, hız, ETA ve URL yardımcıları
│   ├── i18n.ts                 # Türkçe ve İngilizce çeviriler
│   └── App.tsx                 # Ana masaüstü kabuğu (Temel / Gelişmiş / Uzman modları)
├── server/                     # Canlı Node.js V3 indirme motoru (önizleme çalışma zamanı)
│   ├── download_engine.ts      # Parçalama, kurtarma, kuyruk, ayna, zaman çizelgesi
│   ├── smart_engine.ts         # Kural tabanlı bağlantı ve disk stratejisi motoru
│   ├── disk_monitor.ts         # Gerçek dosya sistemi boş alan izleme (fs.statfsSync)
│   ├── link_grabber.ts         # SSRF korumalı, robots.txt uyumlu bağlantı yakalayıcı
│   ├── local_api.ts            # Localhost-only, token hash doğrulamalı kontrol API'si
│   ├── security_manager.ts     # SSRF engelleme, yol sınırlama, MIME/sihirli bayt
│   ├── database_manager.ts     # Atomik kalıcı durum (şema v3) + başlangıç kurtarma
│   ├── file_manager.ts         # Kategori klasörleri, çakışma yönetimi, parça birleştirme
│   ├── integrity_checker.ts    # Akış tabanlı SHA-256 ve SHA-512 doğrulama
│   └── test_server.ts          # Belirleyici HTTP Range/kopma/ETag simülatörü
├── src-tauri/                  # Yerel Windows Tauri 2 + Rust + SQLite iskeleti
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/                    # Bağımsız Rust motor modülleri
└── extensions/                 # WebExtensions + Native Messaging bildirimleri
    ├── chromium/               # Chrome ve Edge MV3
    ├── firefox/                # Mozilla Firefox WebExtension
    └── native-messaging/       # Host bildirimleri
```

### İndirme Durum Makinesi

`Pending` → `Connecting` → `Downloading` → `Verifying` → `Completed`

Kurtarılabilir ve sonlandırıcı geçişler:
- `Downloading` ↔ `Paused`
- `Downloading` → `Interrupted` → `Recovering` → `Downloading`
- Herhangi bir aktif/bekleyen durum → `Cancelled`
- Kurtarılamayan HTTP, bütünlük veya ETag uyuşmazlığı hatası → `Failed`

Parça birleştirme ve bütünlük doğrulaması başarıyla tamamlanmadan hiçbir indirme "Tamamlandı" olarak işaretlenmez.

### Windows'a Özel Entegrasyon Notları

- **Taşınabilir Mod (Portable Mode):** `src-tauri/src/database_manager.rs` içinde `mrz-download-manager.exe` dosyasının yanına boş bir `portable.marker` dosyası bırakıldığında SQLite verileri ve ayarlar kayıt defterine (registry) yazılmadan `./data/` klasöründe saklanır.
- **Native Messaging:** Tarayıcı uzantıları `org.mrz.downloadmanager` ile yalnızca `stdio` üzerinden iletişim kurar; masaüstü uygulaması kapalıyken normal tarayıcı indirmeleri yedek olarak devam eder.
- **Kod İmzalama:** Windows kod imzalama sertifikaları maliyet gerektirebilir; imzasız sürümler yayınlanan SHA-256 özetleriyle doğrulanabilir.

---

## English

MRZ Download Manager separates its interface, runtime orchestration, download engine, persistence, security checks, and browser integration into independent modules.

### Directory Layout

```text
/
├── src/                        # React + TypeScript + Tailwind CSS UI
│   ├── components/             # Modular views, Smart Tools, Details Drawer
│   ├── utils/format.ts         # Byte, speed, ETA, and URL helpers
│   ├── i18n.ts                 # Turkish & English translations
│   └── App.tsx                 # Main desktop shell (Basic / Advanced / Expert modes)
├── server/                     # Live Node.js V3 download engine (preview runtime)
│   ├── download_engine.ts      # Segmentation, recovery, queues, mirrors, timeline
│   ├── smart_engine.ts         # Rule-based connection & disk strategy optimizer
│   ├── disk_monitor.ts         # Real filesystem free-space monitor (fs.statfsSync)
│   ├── link_grabber.ts         # SSRF-safe, robots.txt-respecting link grabber
│   ├── local_api.ts            # Localhost-only, hashed-token Local Control API
│   ├── security_manager.ts     # SSRF blocking, path confinement, MIME/magic
│   ├── database_manager.ts     # Atomic persistent state (schema v3) + recovery
│   ├── file_manager.ts         # Category folders, conflicts, segment merge
│   ├── integrity_checker.ts    # Streaming SHA-256 & SHA-512 verification
│   └── test_server.ts          # Deterministic HTTP Range/drop/ETag simulator
├── src-tauri/                  # Native Windows Tauri 2 + Rust + SQLite scaffold
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/                    # Independent Rust engine modules
└── extensions/                 # WebExtensions + Native Messaging manifests
    ├── chromium/               # Chrome & Edge MV3
    ├── firefox/                # Mozilla Firefox WebExtension
    └── native-messaging/       # Host manifests
```

### Download State Machine

`Pending` → `Connecting` → `Downloading` → `Verifying` → `Completed`

Recoverable & terminal transitions:
- `Downloading` ↔ `Paused`
- `Downloading` → `Interrupted` → `Recovering` → `Downloading`
- Any active/pending state → `Cancelled`
- Unrecoverable HTTP/integrity/ETag drift error → `Failed`

Completion is never reported before segment merging and integrity verification finish successfully.

### Windows-Specific Integration Notes

- **Portable Mode:** In `src-tauri/src/database_manager.rs`, placing an empty `portable.marker` file beside `mrz-download-manager.exe` stores SQLite data and settings in `./data/` with no registry writes.
- **Native Messaging:** Browser extensions communicate strictly over `stdio` with `org.mrz.downloadmanager`, allowing normal browser downloads as fallback whenever the desktop app is closed.
- **Code Signing:** Windows code signing certificates may involve cost; unsigned builds remain auditable via published SHA-256 release hashes.
