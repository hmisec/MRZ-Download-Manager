# Security Policy / Güvenlik Politikası

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

### Uygulanan Güvenlik Önlemleri

- **URL Doğrulama:** Yalnızca `http:` ve `https:` şemalarına (Rust tarafında `ftp:` rezerve) izin verilir. Gömülü kimlik bilgileri (`user:pass@host`) reddedilir.
- **Özel Ağ (SSRF) Engelleme:** Harici indirmeler ve Link Yakalayıcı DNS çözümlemesi yapar; ilk istekte ve her yönlendirme adımında loopback, özel RFC 1918, link-local, metadata (`169.254.169.254`) ve multicast IP aralıklarını engeller.
- **Dosya Adı ve Yol Koruması:** Dosya adları Unicode ve Türkçe karakterler (`ğüşıöçĞÜŞİÖÇ`) korunarak temizlenir; Windows ayrılmış cihaz adları ve dizin geçişi (`../`) girişimleri engellenir.
- **Güvenli Devam Doğrulaması:** Kaldığı yerden devam eden parçaları birleştirmeden önce `ETag` ve `Last-Modified` başlıkları kontrol edilir. Uyuşmazlık durumunda bozulmayı önlemek için aktarım güvenli biçimde durdurulur.
- **Otomatik Çalıştırma Yok:** İndirilen dosyalar asla otomatik olarak çalıştırılmaz.
- **Bütünlük Doğrulama:** Akış tabanlı SHA-256 ve SHA-512 özetleri güvenilir beklenen özetle tutarlılığı doğrular. Özet eşleşmesi tek başına dosyanın zararlı yazılımdan tamamen temiz olduğunu kanıtlamaz.
- **Güvenli Önizleme (Sandbox):** Satır içi önizleme yalnızca PNG/JPEG/WEBP/GIF görselleri, PDF (sandbox içinde) ve düz metin dosyalarına izin verir; katı CSP (`default-src 'none'`) uygular ve HTML, SVG ile çalıştırılabilir dosyaları engeller.
- **Link Yakalayıcı Sınırları:** Yalnızca herkese açık HTTP/HTTPS sayfalarını tarar, `robots.txt` kurallarına uyar ve 401/403 kimlik doğrulama duvarlarını veya DRM korumalarını aşmaz.
- **Yerel Kontrol API:** Varsayılan olarak kapalıdır, yalnızca localhost isteklerini kabul eder, hız sınırlıdır ve tek seferlik Bearer token'ın yalnızca SHA-256 özetini (sabit zamanlı karşılaştırma ile) saklar.
- **Görev Dışa Aktarma:** JSON görev dışa aktarımı gömülü URL kimlik bilgilerini, çerezleri ve token'ları varsayılan olarak temizler.
- **Tarayıcı Native Messaging:** Uzantılar minimum izin ister (`contextMenus`, `downloads`, `nativeMessaging`, `storage`); tarayıcı şifrelerini veya keyfi yerel dosya yollarını okumaz.
- **Güncellemeler:** Doğrulanmamış güncelleme dosyaları otomatik indirilmez veya çalıştırılmaz.

### Güvenlik Açığı Bildirme

Lütfen güvenlik açıklarını bu deponun **GitHub Security Advisories** bölümü üzerinden gizli olarak bildirin.

---

## English

### Safeguards Implemented

- **URL Validation:** Only `http:` and `https:` schemes (plus `ftp:` reserved in Rust) are allowed. Embedded credentials (`user:pass@host`) are rejected.
- **Private Network (SSRF) Blocking:** External downloads and the Link Grabber resolve DNS and block loopback, private RFC 1918, link-local, metadata (`169.254.169.254`), and multicast IP ranges on initial requests and every redirect hop.
- **Filename & Path Protection:** Filenames are sanitized while preserving Unicode and Turkish characters (`ğüşıöçĞÜŞİÖÇ`), blocking Windows reserved device names and path traversal sequences.
- **Safe Resume Verification:** `ETag` and `Last-Modified` headers are checked before appending resumed byte ranges. Mismatches halt unsafe merging immediately.
- **No Automatic Execution:** Downloaded files are never executed automatically.
- **Integrity Verification:** Streaming SHA-256 and SHA-512 checksums verify consistency against trusted expected hashes. A checksum alone does not guarantee safety from malware.
- **Safe Sandboxed Preview:** Inline preview allows only PNG/JPEG/WEBP/GIF images, PDF (sandboxed), and plain text with a strict CSP (`default-src 'none'`); HTML, SVG, and executables are blocked.
- **Link Grabber Boundaries:** Analyzes public HTTP/HTTPS webpages only, respects `robots.txt`, and never bypasses 401/403 authentication walls or DRM.
- **Local Control API:** Disabled by default, localhost-only, rate-limited, and stores only the SHA-256 hash of its one-time Bearer token (checked via `timingSafeEqual`) with instant revocation.
- **Credential-Free Task Export:** JSON task exports strip embedded URL credentials, cookies, and tokens by default.
- **Browser Native Messaging:** Extensions request minimal permissions (`contextMenus`, `downloads`, `nativeMessaging`, `storage`) and never read browser passwords or arbitrary local filesystem paths.
- **Updates:** No unverified update binaries are automatically downloaded or executed.

### Reporting Issues

Please report security issues privately through GitHub Security Advisories for the repository.
