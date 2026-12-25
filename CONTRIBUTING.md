# Contributing / Katkıda Bulunma

**[Türkçe](#türkçe) | [English](#english)**

---

## Türkçe

Katkılarınız projenin çift lisansı (`MIT OR Apache-2.0`) altında memnuniyetle karşılanır.

1. Uygulamayı reklam, takip, ücretli API ve kapalı kaynak SDK'lardan uzak tutun.
2. Modüler mimari sınırlarına uyun (`server/`, `src/`, `src-tauri/src/`, `extensions/`).
3. Rust modüllerinde olağan ve kurtarılabilir çalışma zamanı hataları için asla `unwrap()` veya `expect()` kullanmayın.
4. Değişiklik göndermeden önce testleri, `npm run lint` ve `npm run build` komutlarını çalıştırın.
5. Gerçekten çalıştırılmamış hiçbir testi başarılı olarak işaretlemeyin.

### Bağımlılık Lisans Envanteri

Web/Node çalışma zamanı bağımlılıkları:
- `react`, `react-dom` (MIT)
- `lucide-react` (ISC)
- `express` (MIT)
- `dotenv` (BSD-2-Clause)
- `vite` (MIT)
- `tailwindcss` (MIT)

Yerel Rust paket bildirimi (`src-tauri/Cargo.toml`):
- `tauri` (MIT / Apache-2.0)
- `tokio`, `reqwest`, `serde`, `serde_json`, `sha2`, `url`, `uuid`, `thiserror`, `futures-util`, `directories` (MIT / Apache-2.0)
- `rusqlite` (MIT)
- `chrono` (MIT / Apache-2.0)

---

## English

Contributions are welcome under the project's dual license (`MIT OR Apache-2.0`).

1. Keep the app free of ads, tracking, paid APIs, and proprietary SDKs.
2. Follow modular architecture boundaries (`server/`, `src/`, `src-tauri/src/`, `extensions/`).
3. Never use `unwrap()` or `expect()` for ordinary recoverable runtime errors in Rust modules.
4. Run the test suite, `npm run lint`, and `npm run build` before submitting changes.
5. Do not mark tests as passed unless they have actually been executed.

### Dependency License Inventory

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
