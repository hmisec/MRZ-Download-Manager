# MRZ Download Manager

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

Sonsuza kadar ücretsiz. Açık kaynak. Reklamsız. Gizlilik odaklı. Yalnızca yerel.

**MRZ Download Manager**, Internet Download Manager (IDM), EagleGet, Free Download Manager ve JDownloader'a açık kaynak bir alternatif olarak geliştirilen modern, çok bağlantılı bir indirme yöneticisidir.

### Temel İlkeler

- Reklam, abonelik, ücretli özellik veya yapay sınır olmadan sonsuza kadar %100 ücretsiz
- Zorunlu kayıt veya bulut hesabı yok
- Sıfır telemetri, kullanıcı takibi veya arka planda veri toplama
- Kesilen indirmeler için yerel ve güvenli kurtarma
- Şeffaf güvenlik: katı URL doğrulama, dosya adı temizleme, dizin geçişi (path traversal) koruması, SHA-256 ve SHA-512 doğrulama

### Şu An Canlı Çalışan Özellikler (V3 / `0.3.0` Önizleme Çalışma Zamanı)

Web/Node.js çalışma zamanında (`server.ts` + `server/*`):

- **İndirme Motoru:** Yönlendirme doğrulamalı gerçek HTTP/HTTPS indirmeleri, özel/yerel (SSRF) IP engelleme, uyarlanabilir çok bağlantılı HTTP Range parçalama (varsayılan 8 bağlantı), tek bağlantı yedeği, duraklat/sürdür, otomatik yeniden deneme ve ETag/Last-Modified değişim koruması
- **MRZ Akıllı Motor (Smart Engine):** Dosya boyutu, Range desteği, disk alanı, gecikme ve son hatalara göre kural tabanlı bağlantı ve kuyruk optimizasyonu; *"MRZ neden bu stratejiyi seçti?"* açıklama paneli
- **Akıllı Araçlar (Smart Tools):**
  - **Toplu URL İndirici:** TXT/CSV yükleme veya yapıştırma, doğrulama, yinelenen eleme ve toplu kuyruğa ekleme
  - **Link Yakalayıcı (Link Grabber):** Yalnızca herkese açık HTTP/HTTPS sayfalarını tarar, `robots.txt` kurallarına uyar, 401/403 ve DRM korumalarını asla aşmaz
  - **Yinelenen Dosya Dedektörü:** Gerçek SHA-256 özetine göre aynı dosyaları gruplar (hiçbir dosya otomatik silinmez)
- **Ayna Sunucular (Mirrors) & Zaman Çizelgesi:** Her indirme için alternatif sunucu ekleme, gecikme/Range testi, güvenli geçiş ve kronolojik olay günlüğü
- **Güvenli Dosya Önizleme (Sandbox):** Yalnızca görseller (PNG/JPG/WEBP/GIF), PDF ve düz metin için katı CSP ile önizleme (HTML, SVG ve çalıştırılabilir dosyalar engellenir)
- **Disk Alanı & Ağ Profilleri:** Gerçek dosya sistemi boş alan izleme (`fs.statfsSync`) ve manuel ağ profilleri (Wi-Fi, Ethernet, Mobil Hotspot, Özel)
- **Kişiselleştirme & Modlar:** Dosya adlandırma şablonları (`{original}`, `{date}`, `{category}`, `{prefix}`, `{suffix}`, `{ext}`), indirme sonrası işlemler, JSON görev/ayar içe-dışa aktarma (kimlik bilgileri hariç), **Temel / Gelişmiş / Uzman** modları, sıralama ve klavye kısayolları (`Ctrl+K`, `N`, `Esc`)
- **Yerel Kontrol API:** Varsayılan olarak kapalı, yalnızca localhost erişimli, tek seferlik Bearer token (SHA-256 hash saklanır), hız sınırlamalı ve erişim günlüklemeli
- **Güvenlik Merkezi & Yerleşik Test Paketi:** Akış tabanlı SHA-256/SHA-512 hesaplama, MIME-uzantı uyuşmazlığı tespiti, çalıştırılabilir dosya uyarıları ve çevrimdışı Range/kurtarma simülasyonu
- **Tam Türkçe (`tr`) ve İngilizce (`en`) arayüz** ile Koyu, Açık ve Sistem temaları

### Yerel Windows Masaüstü İskeleti (`src-tauri/` & `extensions/`)

Bu depo ayrıca yerel Tauri 2 + Rust + SQLite masaüstü uygulaması iskeletini ve tarayıcı uzantısı kaynak kodlarını içerir:

- `src-tauri/` — Tauri 2 yapılandırması, `Cargo.toml` ve modüler Rust bileşenleri (`download_engine`, `connection_manager`, `segment_manager`, `resume_manager`, `retry_manager`, `queue_manager`, `scheduler`, `bandwidth_controller`, `file_manager`, `integrity_checker`, `recovery_manager`, `database_manager`, `security_manager`, `update_manager`, `link_analyzer`, `duplicate_detector`, `plugin_manager`)
- `extensions/chromium/` — Google Chrome ve Microsoft Edge için Manifest V3 uzantısı
- `extensions/firefox/` — Mozilla Firefox uyumlu WebExtension
- `extensions/native-messaging/` — Windows Native Messaging ana bilgisayar (host) bildirimleri

> **Dürüst Derleme Notu:** Yerel Windows Tauri/Rust ikili dosyası, yükleyiciler (`NSIS`/`MSI`), Windows dijital imza kontrolü, Defender taraması ve işletim sistemi kapatma işlemleri bu Linux önizleme ortamında derlenmemiş ve çalıştırılmamıştır. Windows derleme komutları için [`BUILD.md`](BUILD.md) dosyasına bakın.

### İlgili Belgeler

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Mimari genel bakış
- [`BUILD.md`](BUILD.md) — Derleme ve çalıştırma talimatları
- [`SECURITY.md`](SECURITY.md) — Güvenlik politikası ve korumalar
- [`PRIVACY.md`](PRIVACY.md) — Gizlilik politikası
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Katkı rehberi ve lisans envanteri
- [`CHANGELOG.md`](CHANGELOG.md) — Sürüm geçmişi

### Lisans

**MIT OR Apache-2.0** çift lisansı altında sunulmaktadır.

---

## English

Free forever. Open source. Advertisement-free. Privacy-first. Local-only.

**MRZ Download Manager** is a modern, multi-connection download manager built as an open-source alternative to Internet Download Manager (IDM), EagleGet, Free Download Manager, and JDownloader.

### Core Principles

- 100% free forever with no ads, subscriptions, or locked features
- No mandatory registration or cloud accounts
- Zero telemetry, tracking, or background data collection
- Local persistent recovery for interrupted transfers
- Transparent security: strict URL validation, filename sanitization, path traversal protection, and SHA-256 / SHA-512 verification

### What Runs Live Right Now (V3 / `0.3.0` Preview Runtime)

Inside the web/Node.js runtime (`server.ts` + `server/*`):

- **Download Engine:** Real HTTP/HTTPS downloads with redirect validation and private/loopback (SSRF) IP blocking, adaptive multi-connection HTTP Range segmentation (default 8 connections), single-connection fallback, byte-offset pause/resume, automatic retry backoff, and ETag/Last-Modified mismatch protection
- **MRZ Smart Engine:** Rule-based connection, retry, timeout, and queue optimization based on file size, Range support, disk space, latency, and recent failures — with a *"Why did MRZ choose this download strategy?"* panel
- **Smart Tools:**
  - **Bulk URL Downloader:** Paste or import TXT/CSV lists, validate, deduplicate, and queue in bulk
  - **Link Grabber:** Public HTTP/HTTPS pages only; respects `robots.txt` and never bypasses 401/403 authentication walls or DRM
  - **Duplicate File Detector:** Groups completed downloads with identical actual SHA-256 digests (never auto-deletes)
- **Mirrors & Timeline:** Add alternative mirror URLs, evaluate latency/Range, switch safely, and inspect chronological event logs per download
- **Safe Sandboxed File Preview:** Images (PNG/JPG/WEBP/GIF), PDF, and plain text only under strict CSP (HTML, SVG, and executables are blocked)
- **Disk Space & Network Profiles:** Real filesystem free-space monitoring (`fs.statfsSync`) and manual profiles (Wi-Fi, Ethernet, Mobile Hotspot, Custom)
- **Customization & Modes:** File naming templates (`{original}`, `{date}`, `{category}`, `{prefix}`, `{suffix}`, `{ext}`), post-download actions, credential-free JSON task/settings export & import, **Basic / Advanced / Expert** modes, sorting, and keyboard shortcuts (`Ctrl+K`, `N`, `Esc`)
- **Local Control API:** Disabled by default, localhost-only, hashed one-time Bearer token (constant-time check), rate-limited, and access-logged
- **Security Center & Local Test Suite:** Streaming SHA-256/SHA-512 verification, MIME-vs-extension mismatch alerts, executable warnings, and deterministic offline Range/recovery scenarios
- **Full Turkish (`tr`) and English (`en`) interface** with Dark, Light, and System themes

### Native Windows Desktop Scaffold (`src-tauri/` & `extensions/`)

This repository also contains the native Tauri 2 + Rust + SQLite desktop scaffold and browser extension sources:

- `src-tauri/` — Tauri 2 configuration, `Cargo.toml`, and modular Rust crates
- `extensions/chromium/` — Manifest V3 extension for Google Chrome and Microsoft Edge
- `extensions/firefox/` — Compatible WebExtension for Mozilla Firefox
- `extensions/native-messaging/` — Windows Native Messaging host manifests

> **Honest Build Note:** The native Windows Tauri/Rust binary, installers (`NSIS`/`MSI`), Windows digital signature inspection, Defender scans, and OS shutdown are not compiled or executed inside this Linux preview environment. See [`BUILD.md`](BUILD.md) for exact Windows build commands.

### Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — Architecture overview
- [`BUILD.md`](BUILD.md) — Build instructions
- [`SECURITY.md`](SECURITY.md) — Security policy & safeguards
- [`PRIVACY.md`](PRIVACY.md) — Privacy policy
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contributing guide & license inventory
- [`CHANGELOG.md`](CHANGELOG.md) — Release history

### License

Dual-licensed under **MIT OR Apache-2.0**.
