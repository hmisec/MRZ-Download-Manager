# Changelog / Değişiklik Günlüğü

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

### 0.3.0 — MRZ Download Manager V3
- **MRZ Akıllı Motor:** Dosya boyutu, Range desteği, disk alanı, gecikme ve son hatalara göre kural tabanlı bağlantı/kuyruk optimizasyonu ve strateji açıklama paneli eklendi.
- **Akıllı Araçlar (Smart Tools):** Toplu URL indirici (TXT/CSV/yapıştırma), `robots.txt` uyumlu ve SSRF korumalı herkese açık Link Yakalayıcı ve gerçek SHA-256 özetine göre yinelenen dosya grupları eklendi.
- **Ayna Sunucular & Zaman Çizelgesi:** Her indirme için alternatif sunucu ekleme, gecikme/Range testi, güvenli geçiş ve kronolojik olay günlüğü eklendi.
- **Güvenli Dosya Önizleme (Sandbox):** Görseller (PNG/JPG/WEBP/GIF), PDF ve düz metin için katı CSP korumalı önizleme eklendi; HTML, SVG ve çalıştırılabilir dosyalar engellendi.
- **Disk Alanı & Ağ Profilleri:** Gerçek boş disk alanı izleme (`fs.statfsSync`), manuel ağ profilleri (Wi-Fi, Ethernet, Mobil Hotspot, Özel), dosya adlandırma şablonları ve indirme sonrası işlemler eklendi.
- **Çalışma Modları & Kısayollar:** Kalıcı **Temel / Gelişmiş / Uzman** modları, indirme sıralama ve klavye kısayolları (`Ctrl+K`, `N`, `Esc`) eklendi.
- **Yerel Kontrol API & Görev İçe/Dışa Aktarma:** Varsayılan kapalı, localhost-only, SHA-256 hash Bearer token doğrulamalı ve hız sınırlamalı API ile kimlik bilgilerini temizleyen JSON görev dışa/içe aktarımı eklendi.
- **Otomatik Testler:** `server/v2.test.ts` ve `server/v3.test.ts` ile toplam 11/11 test geçti.

### 0.2.0 — V2 Gelişmiş Özellikler
- Bağlantı analizi, yinelenen dosya kontrolü, SHA-256 ve SHA-512 doğrulaması, MIME-uzantı uyuşmazlığı uyarıları, zamanlanmış indirmeler, istatistik dışa aktarma (JSON/CSV), özel kategoriler, indirme profilleri, tarayıcı Native Messaging doğrulayıcı ve isteğe bağlı eklenti yönetimi eklendi.

### 0.1.0 — Aşama 1 Temel + Canlı Önizleme Motoru
- MRZ Download Manager markası, açık kaynak belgeleri ve çift lisans (`MIT OR Apache-2.0`) oluşturuldu.
- Uyarlanabilir HTTP Range parçalama, duraklat/sürdür, kopma kurtarma, ETag koruması, kuyruk ve bant genişliği yönetimi içeren canlı Node.js indirme motoru geliştirildi.
- Türkçe ve İngilizce yerelleştirmeli, Koyu/Açık/Sistem temalı modern React + TypeScript + Tailwind CSS arayüzü oluşturuldu.
- Yerel Tauri 2 + Rust + SQLite iskeleti (`src-tauri/`) ile Chrome/Edge/Firefox uzantı kaynakları (`extensions/`) eklendi.

---

## English

### 0.3.0 — MRZ Download Manager V3
- **MRZ Smart Engine:** Added rule-based connection, retry, timeout, and queue optimization with a strategy explanation panel.
- **Smart Tools:** Added Bulk URL Downloader (paste/TXT/CSV), `robots.txt`-respecting SSRF-safe Link Grabber, and SHA-256 duplicate file groups.
- **Mirrors & Timeline:** Added per-download mirror sources, latency/Range evaluation, safe switching, and chronological event timelines.
- **Safe Sandboxed File Preview:** Added strict-CSP preview for PNG/JPEG/WEBP/GIF images, PDF, and plain text; blocks HTML, SVG, and executables.
- **Disk Space & Network Profiles:** Added real filesystem free-space monitoring (`fs.statfsSync`), manual network profiles, file naming templates, and post-download actions.
- **Operating Modes & Shortcuts:** Added persisted **Basic / Advanced / Expert** modes, sorting, and keyboard shortcuts (`Ctrl+K`, `N`, `Esc`).
- **Local Control API & Task Export/Import:** Added disabled-by-default, localhost-only, hashed Bearer-token rate-limited API and credential-free JSON task import/export.
- **Automated Tests:** 11/11 tests passing across `server/v2.test.ts` and `server/v3.test.ts`.

### 0.2.0 — V2 Advanced Features
- Added link analysis, duplicate check, SHA-256 & SHA-512 verification, MIME-vs-extension warnings, scheduled downloads, statistics export (JSON/CSV), custom categories, download profiles, Native Messaging validator, and opt-in plugins.

### 0.1.0 — Stage 1 Foundation + Live Preview Engine
- Established MRZ Download Manager branding, open-source documentation, and dual licensing (`MIT OR Apache-2.0`).
- Implemented live Node.js HTTP/HTTPS download engine with adaptive HTTP Range segmentation, pause/resume, drop recovery, ETag mismatch protection, queues, and bandwidth profiles.
- Built modern React + TypeScript + Tailwind CSS UI with Turkish & English localization and Dark/Light/System themes.
- Added native Tauri 2 + Rust + SQLite scaffold (`src-tauri/`) and Chrome/Edge/Firefox extension sources (`extensions/`).
