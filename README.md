<div align="center">

<a href="https://vellium.dev" target="_blank" rel="noopener noreferrer">
  <img src="assets/vellium-banner.svg" alt="Vellium - Intelligent · Reliable · Enduring" width="100%" />
</a>

<br /><br />

# <img src="assets/icons/spark.svg" width="20" height="20" align="absmiddle" alt="" /> Agendamea - Fast, Local-First Daily Task Manager for Windows

</div>

---

<div align="center">

[![](https://img.shields.io/badge/Language-English-000000?style=for-the-badge&logo=googletranslate&logoColor=white)](#english-version)
&nbsp;&nbsp;&nbsp;&nbsp;
[![](https://img.shields.io/badge/Dil-T%C3%BCrk%C3%A7e-000000?style=for-the-badge&logo=googletranslate&logoColor=white)](#turkish-version)

</div>

---

<div align="center">

![Tauri](https://img.shields.io/badge/Tauri-2.13-000000?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-Native_Core-000000?style=flat-square&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-19.0-000000?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-000000?style=flat-square&logo=typescript&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.3-000000?style=flat-square&logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL_v6-000000?style=flat-square&logo=sqlite&logoColor=white)
![Languages](https://img.shields.io/badge/Languages-21_Global-000000?style=flat-square&logo=googletranslate&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-000000?style=flat-square&logo=opensourceinitiative&logoColor=white)
[![Sponsor](https://img.shields.io/badge/Sponsor-Vellium-000000?style=flat-square&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/emirtdede)

<p>
  <a href="https://github.com/emirtdede/agendamea">github.com/emirtdede/agendamea</a>
  &nbsp;&middot;&nbsp;
  <a href="https://vellium.dev">vellium.dev</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/emirtdede/agendamea/issues">Report Issue</a>
  &nbsp;&middot;&nbsp;
  <a href="https://vellium.dev/en/legal/privacy">Privacy Policy</a>
  &nbsp;&middot;&nbsp;
  <a href="https://vellium.dev/en/legal/terms">Terms of Service</a>
</p>

</div>

---

<a id="english-version"></a>

# English Version

<div align="center">
  <img src="assets/agendamea-logo.svg" alt="Agendamea Logo" width="108" height="108" />
  <h3>Agendamea - Fast, Local-First Daily Task Manager for Windows</h3>
  <p><em>Tauri v2 + Rust Core + Optional Local AI (Universal AI Core v3.1.0) + List / Kanban / Calendar + 73 Languages + Windows Acrylic / Mica</em></p>
  <p><strong>Windows Desktop &amp; Microsoft Store &bull; Engineered &amp; Published by <a href="https://vellium.dev">Vellium</a></strong></p>
</div>

<br>

## <img src="assets/icons/overview.svg" width="20" height="20" align="absmiddle" alt="" /> Project Overview

**Agendamea** is a fast, local-first daily task manager built for Windows desktop workflows. Powered by a native **Tauri v2 + Rust** backend with bundled SQLite WAL (`rusqlite`), direct typed IPC commands (no local HTTP server or open loopback port), and a frameless Windows WebView2 shell rendering React 19, it launches rapidly with low memory overhead while keeping every task, category, subtask, and preference strictly on your device.

There are no mandatory accounts, no telemetry beacons, no ads, and no cloud lock-in. Optional JSON backup export/import and user-chosen backup folder sync with atomic writes and 15-day rolling snapshots keep data portable under your direct control.

Every surface follows strict accessibility, localization, and security boundaries: 73 UI and installer locales spanning Europe, the Americas, Asia, Africa, and Oceania with automatic RTL layout switching (Arabic, Persian, Hebrew, Urdu), WCAG 2.2 AA contrast enforcement across 20 solid palettes and 24 multi-stop gradients, optional salted `scrypt` PIN/password app locking, and a dedicated native .NET 10 WPF 640x420 monochrome Setup and Uninstaller.

---

## <img src="assets/icons/features.svg" width="20" height="20" align="absmiddle" alt="" /> Key Features

### <img src="assets/icons/bolt.svg" width="18" height="18" align="absmiddle" alt="" /> Focused Workspace Views & Instant Capture

- **Three Task Layouts:** Switch seamlessly between **List**, **Kanban** (grouped by priority or status), and **Calendar** planner views with drag-and-drop reordering and inline quick add.
- **Smart Filters & Multi-Select:** Organize with All Tasks, Today, Important, Completed, custom color-coded categories, `#tags`, customizable High/Normal/Low priority colors, priority/status/date-range filters, bulk selection actions, and clipboard copy/cut/paste.
- **Command Palette & Navigation History:** Jump across views, tasks, and settings via `Ctrl+K`, step back and forward through workspace history from the top bar, or use G-chord quick navigation (`G A`, `G T`, `G I`, `G S`).

### <img src="assets/icons/palette.svg" width="18" height="18" align="absmiddle" alt="" /> Appearance, Multi-Stop Gradient Studio & Live App Icon

- **20 Solid Palettes, 24 Curated Gradients & Windows 11 Acrylic / Mica:** Full Light, Dark, and System modes paired with native Windows 11 DWM Acrylic and Mica glass backdrops (`DWMWA_SYSTEMBACKDROP_TYPE` with automatic opaque fallback on Windows 10, disabled OS transparency, or High Contrast), Zero-Seam frosted glass surfaces, and WCAG 2.2 AA contrast enforcement.
- **Multi-Stop Gradient Studio & 2D HSV Picker:** Build custom 2-to-6 stop gradients (`45° / 90° / 135° / 180°`) or pick exact HEX colors for both the workspace theme and the pure-Rust SDF live app icon (`match-theme`, preset, gradient, or custom HEX).
- **Accessibility & Ergonomics:** Interface zoom (`80%` to `150%`), High Contrast mode, Strong Focus Ring, Reduced Motion, menu count badge toggle, and List Density controls.

### <img src="assets/icons/templates.svg" width="18" height="18" align="absmiddle" alt="" /> Notifications, Keyboard Shortcuts & 73 Languages

- **Notification Matrix:** Five preset profiles (Balanced, All, Focus, Silent In-App, Custom), side-by-side event and channel controls (Desktop, In-App, Both, Off), reminder lead time, Quiet Hours, Daily Digest, and an in-app Notification Center backed by native Windows WinRT Toast notifications.
- **Interactive Shortcuts & Live Key Tester:** Rebind in-app shortcuts and Windows-wide Quick Add (`Ctrl+Alt+N` with conflict auto-resolution), inspect live key combinations in the built-in Key Tester, execute commands directly, or export bindings to JSON.
- **73 Languages & 10-Step Welcome Wizard:** Complete native zero-leak localization across 73 world languages (Europe, the Americas, Asia, Africa, and Oceania, including 4 RTL scripts: Arabic, Persian, Hebrew, and Urdu) covering the desktop UI, Local AI, About & Legal, Keyboard Shortcuts, Legal Documents, and Windows Setup/Uninstaller, paired with a replayable 10-step first-run wizard.

### <img src="assets/icons/ai.svg" width="18" height="18" align="absmiddle" alt="" /> Optional Local-First AI (Universal AI Core v3.1.0)

- **4 Simple User Packages, 24 Internal Profiles:** Automatic Win32 DXGI/CPUID/RAM hardware profiling recommends **Light**, **Balanced**, **Powerful**, or **Maximum** without exposing VRAM or quantization jargon. Zero models are loaded at startup; lazy loading and idle unload keep idle RAM minimal.
- **2026 Commercial-Safe Multilingual Models (All 73 Languages):** Uses Apache 2.0 / MIT local models (**Qwen3.5** `0.8B/2B/4B/9B` and **Gemma 4** `E2B/E4B/12B` via `llama.cpp`, **Whisper Large-v3-Turbo** via `whisper.cpp`, specialist **Meta Omnilingual ASR 300M INT8** via `sherpa-onnx` for low-resource and non-Whisper languages, and **Qwen3-Embedding 0.6B** for optional hybrid semantic search in `Ctrl+K`), plus Mode B **Ollama** loopback support.
- **Zero Cloud Cost & Safe Previews:** Resumable SHA-256 verified downloads with atomic package rollback; natural-language task parsing, subtask suggestions, and offline daily focus briefs always preview before applying.

### <img src="assets/icons/shield.svg" width="18" height="18" align="absmiddle" alt="" /> Local Privacy, App Lock & Safe Backups

- **Optional App Lock:** Protect your workspace with a 4/6/8-digit PIN or password (`scrypt` with `N=16384, r=8, p=1` and constant-time verification), brute-force cooldown, auto-lock idle timeout, lock-on-minimize, zero-flash startup lock, and one-time recovery code.
- **JSON Backup & User-Chosen Folder Sync:** Export/import atomic JSON backups, reset settings without deleting tasks, or link any local/cloud-synced folder (OneDrive, Google Drive, Dropbox, iCloud Drive) for atomic `.tmp` writes and 15-day snapshot history.
- **Soft-Delete Trash & Scoped Restore:** Search, filter, and sort Trash items, restore categories or tasks independently or together, and configure auto-purge retention (`Never`, `7`, `30`, or `90` days).

---

## <img src="assets/icons/layers.svg" width="20" height="20" align="absmiddle" alt="" /> Tech Stack

<div align="center">

![Tauri](https://img.shields.io/badge/Tauri-2.13-000000?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-2024_Edition-000000?style=flat-square&logo=rust&logoColor=white)
![SQLite](https://img.shields.io/badge/Rusqlite-SQLite_WAL_v6-000000?style=flat-square&logo=sqlite&logoColor=white)
![React](https://img.shields.io/badge/React-19.0.1-000000?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3.0-000000?style=flat-square&logo=vite&logoColor=white)
![DotNet](https://img.shields.io/badge/.NET_WPF-10.0-000000?style=flat-square&logo=dotnet&logoColor=white)
![Biome](https://img.shields.io/badge/Biome-2.6.8-000000?style=flat-square&logo=biome&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-5.1.1-000000?style=flat-square&logo=vitest&logoColor=white)

</div>

### Desktop Core & Native Windows Shell

- **Tauri v2 + Rust Core (`src-tauri/`):** Frameless WebView2 desktop shell, single-instance handoff, native system tray, Win32 COM Jump List, WinRT Toast notifications (`dev.vellium.agendamea`), global shortcut conflict resolver, pure-Rust SDF icon generator, and channel-aware SHA-512 updater (strictly disabled in Microsoft Store MSIX).
- **React 19 + TypeScript 7 + Tailwind CSS v4 (`src/`):** Selector-based modular stores, code-split settings popup tabs, single-locale dynamic loading, and Zero-Seam CSS custom properties.

### Local Persistence & Security

- **SQLite WAL (`rusqlite` bundled):** Compatible with legacy `user_version = 5` and current `user_version = 6` (with FTS5 full-text index), transactional migrations, automatic corrupt-DB quarantine (`.corrupt-*.bak`), and soft-delete retention.
- **Zero-Port Typed IPC & Scrypt App Lock:** All data mutations execute directly in Rust via Tauri v2 capability-scoped IPC commands with `APP_LOCKED` enforcement and strict external URL allowlists.

### Installer & Quality Assurance

- **Native .NET 10 WPF Setup (`installer/Agendamea.Setup`):** 640x420 monochrome dark frameless installer/uninstaller with parallel Brotli `AGM_SFX2` payload extraction and 73 embedded locales.
- **Automated Verification:** `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, TypeScript strict checks (`tsc --noEmit`), Biome lint/format, Vitest + Testing Library UI suites, and .NET Setup tests.

---

## <img src="assets/icons/folder.svg" width="20" height="20" align="absmiddle" alt="" /> Project Structure

```tree
Agendamea/
├── assets/                          # Canonical Vellium banner, 19 README icons, black logo, Store AppX PNGs
├── docs/architecture/               # Architecture reference & ADR-001 (Tauri v2 + Rust migration)
├── installer/
│   ├── Agendamea.Setup/             # .NET 10 WPF 640x420 frameless Setup & Uninstaller (73 locales)
│   └── Agendamea.Setup.Tests/       # .NET SFX, Zip-Slip, AUMID, and locale verification tests
├── scripts/                         # Icon generators, WPF Setup builder, Store MSIX builder, budget checks
├── src-tauri/                       # Native Rust + Tauri v2 desktop core
│   ├── capabilities/                # Strict least-privilege Tauri v2 capability manifests
│   ├── icons/                       # Desktop EXE/window icons
│   └── src/
│       ├── db/                      # SQLite WAL engine, settings codec, categories, todos, atomic backup
│       ├── security/                # Salted scrypt App Lock, cooldown/recovery, strict URL & path allowlists
│       ├── cloud_sync.rs            # Atomic .tmp local/cloud folder sync & 15-day rolling snapshots
│       ├── commands.rs              # Typed Tauri v2 IPC command surface
│       ├── diagnostics.rs           # Redacted crash reports & rotating NDJSON logs
│       ├── icons.rs                 # Pure-Rust SDF anti-aliased RGBA/PNG/ICO dynamic icon renderer
│       ├── lib.rs                   # Window lifecycle, tray, single-instance, zero-flash lock bootstrap
│       ├── shell_win.rs             # Win32/WinRT Store detection, AUMID, StartupTask, Jump List, Toasts
│       ├── shortcuts.rs             # Global Quick Add hotkey manager & conflict auto-resolver
│       └── updater.rs               # Channel-aware GitHub release checker & SHA-512 installer verifier
├── src/
│   ├── api/                         # Tauri v2 IPC & event adapter with test/browser fallback
│   ├── components/                  # TopBar, Sidebar, Boards (List/Kanban/Calendar), 12-tab Settings Popup
│   │   ├── boards/                  # Kanban & Calendar board views
│   │   ├── settings/                # 12 organized Settings tabs (Appearance, Accessibility, General, Security, ...)
│   │   └── welcome/                 # 10-step Welcome Wizard slides
│   ├── hooks/                       # Workspace data, live event sync, theme/icon application, hotkeys
│   ├── i18n/                        # 73-language localization core & lazy per-language bundles
│   ├── store/                       # External selector stores (preferences, shortcuts, notifications, UI)
│   └── utils/                       # Theme/gradient/WCAG engine, shortcuts, notifications, todo logic
└── tests/                           # Unit, i18n, and Vitest UI regression tests
```

---

## <img src="assets/icons/lock.svg" width="20" height="20" align="absmiddle" alt="" /> Architecture & Security Boundaries

```mermaid
flowchart TD
    UI["React 19 Renderer (WebView2, Strict CSP)"] -->|"Typed Tauri v2 IPC & Events"| CORE["Rust Core (src-tauri/src/commands.rs)"]
    CORE --> GATE["App Lock Gate (Salted scrypt, Cooldown, Zero-Flash Boot)"]
    CORE --> SHELL["Windows Native Shell (Tray, Jump List, WinRT Toasts, Hotkeys)"]
    GATE --> DB[("Local SQLite WAL Database via rusqlite")]
    GATE --> SYNC["Optional User-Chosen Backup Folder Sync (Atomic .tmp + 15-Day Snapshots)"]
```

**Security model.** The WebView2 renderer runs under a strict Tauri v2 Content-Security-Policy and least-privilege capabilities with zero local HTTP ports exposed. External links are validated in Rust against an explicit allowlist (`vellium.dev`, `github.com/emirtdede`, `mailto:*@vellium.dev`, `ms-settings:notifications`, and official Microsoft Store URI). App Lock credentials use per-install salted `scrypt` (`N=16384, r=8, p=1`, constant-time comparison) with exponential cooldown and one-time recovery codes. No user data leaves the local machine unless the user explicitly exports JSON or links a backup folder.

---

## <img src="assets/icons/database.svg" width="20" height="20" align="absmiddle" alt="" /> Storage & Security Schema

| Boundary / Domain         | Protection Mechanism                                                                        | Contents & Guarantees                                                  |
| :------------------------ | :------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------- |
| **SQLite Local Database** | Local OS profile isolation (`%APPDATA%\agendamea`), WAL journal mode, parameterized queries | Todos, subtasks, categories, soft-deleted trash items, app preferences |
| **App Lock Credentials**  | Per-install random salt + `scrypt` (`N=16384`), constant-time verify, lockout backoff       | Optional 4/6/8-digit PIN or password hash; plaintext never stored      |
| **Tauri v2 IPC Boundary** | Capability-scoped typed Rust commands, zero loopback HTTP port, strict URL allowlist        | Local CRUD mutations, live change events, diagnostics & backup actions |
| **User Backup Folder**    | User-selected local path only, atomic `.tmp` rename, schema validation on restore           | Latest JSON snapshot + rolling 15-day history inside chosen directory  |

---

## <img src="assets/icons/sliders.svg" width="20" height="20" align="absmiddle" alt="" /> Installation & Usage

### Prerequisites

- **Windows 10 / 11 (x64)** with Microsoft Edge WebView2 Runtime (built into Windows 11)
- **Rust toolchain** (`rustup` / `cargo` stable)
- **Node.js 22+** and **npm**
- **.NET 10 SDK** _(optional; required for building/testing the native WPF Setup & Uninstaller)_
- **Windows 10/11 SDK** _(optional; required for `makeappx.exe` Store MSIX packaging)_

### Local Development Setup

```powershell
git clone https://github.com/emirtdede/agendamea.git
cd agendamea
npm install
```

Run the native Tauri v2 + Rust desktop app in development mode:

```powershell
npm run tauri:dev
```

### Verification, Tests & Production Build

```powershell
# Rust formatting, Clippy strict lint, and Rust unit tests
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
npm run test:rust

# TypeScript strict checks & Biome lint/format gate
npm run lint
npm run check:biome

# Unit, i18n (73 locales), and React UI tests (Vitest)
npm test
npm run test:ui

# .NET 10 WPF Setup/Uninstaller tests (73 installer locales, SFX, Zip-Slip, AUMID)
npm run test:setup

# Production frontend & Tauri release binary build + bundle budget check
npm run build
npm run tauri:build
npm run check:budget
```

---

## <img src="assets/icons/package.svg" width="20" height="20" align="absmiddle" alt="" /> Deployment & Distribution

- **Windows Desktop Setup (`AGM_SFX2`):** Builds the release Tauri binary (`Agendamea.exe`), publishes the native .NET 10 WPF 640x420 Setup stub, packs the payload with parallel Brotli compression, and generates `release/latest.yml`:

  ```powershell
  npm run dist:win:setup
  ```
- **Microsoft Store (`MSIX`):** Stages `Agendamea.exe`, Store visual assets (`assets/store/appx/`), `AppxManifest.xml` (`Vellium.Agendamea`, `Publisher: CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0`), `resources.pri`, and packs an MSIX via Windows SDK `makeappx.exe`:

  ```powershell
  npm run dist:win:msix
  ```

---

## <img src="assets/icons/scale.svg" width="20" height="20" align="absmiddle" alt="" /> License & Publisher

Licensed under the **MIT License**. See [LICENSE](LICENSE) for details.

**© 2026 Vellium Teknoloji Anonim Şirketi** - [https://vellium.dev](https://vellium.dev)

- **Official Emails:** `contact@vellium.dev` · `support@vellium.dev` · `privacy@vellium.dev` · `legal@vellium.dev` · `security@vellium.dev` · `billing@vellium.dev`
- **Live Legal Hub:** [Legal Center](https://vellium.dev/en/legal) · [Company Information](https://vellium.dev/en/legal/company-information) · [Privacy Policy](https://vellium.dev/en/legal/privacy) · [Terms of Service](https://vellium.dev/en/legal/terms) · [Support Policy](https://vellium.dev/en/legal/support) · [Security Disclosure](https://vellium.dev/en/legal/security-disclosure)
- **Community & Social:** [GitHub](https://github.com/VelliumHQ) · [LinkedIn](https://www.linkedin.com/company/vellium/) · [X (Twitter)](https://x.com/VelliumDev) · [Product Hunt](https://www.producthunt.com/@vellium) · [Instagram](https://www.instagram.com/velliumdev/) · [Threads](https://www.threads.com/@velliumdev) · [Reddit](https://www.reddit.com/user/VelliumDev/) · [Discord](https://discord.gg/ur9KBZBEdj)

---

<br>

---

<a id="turkish-version"></a>

# Türkçe Versiyon

<div align="center">
  <img src="assets/agendamea-logo.svg" alt="Agendamea Logo" width="108" height="108" />
  <h3>Agendamea - Windows İçin Hızlı, Yerel Öncelikli Günlük Görev Yöneticisi</h3>
  <p><em>Tauri v2 + Rust Çekirdek + İsteğe Bağlı Yerel Yapay Zekâ (Universal AI Core v3.1.0) + Liste / Kanban / Takvim + 73 Dil + Windows Cam / Mica</em></p>
  <p><strong>Windows Masaüstü &amp; Microsoft Store &bull; Geliştiren ve Yayınlayan: <a href="https://vellium.dev">Vellium</a></strong></p>
</div>

<br>

## <img src="assets/icons/overview.svg" width="20" height="20" align="absmiddle" alt="" /> Proje Genel Bakışı

**Agendamea**, Windows masaüstü iş akışları için geliştirilmiş hızlı ve yerel öncelikli bir günlük görev yöneticisidir. Gömülü SQLite WAL veritabanı (`rusqlite`), yerel HTTP sunucusu veya açık port olmadan doğrudan tipli IPC ile çalışan **Tauri v2 + Rust** çekirdeği ve React 19 arayüzünü sunan çerçevesiz WebView2 kabuğu sayesinde düşük RAM kullanımıyla hızla açılır; tüm görev, kategori, alt görev ve tercihleriniz yalnızca cihazınızda tutulur.

Zorunlu hesap, telemetri, reklam veya zorla bulut bağımlılığı bulunmaz. İsteğe bağlı JSON yedekleme/geri yükleme ve kullanıcının kendi seçtiği klasöre 15 günlük anlık görüntü (snapshot) geçmişiyle atomik eşitleme sayesinde verileriniz her zaman tam kontrolünüzde kalır.

Uygulama genelinde Avrupa, Amerika, Asya, Afrika ve Okyanusya kıtalarını kapsayan 73 dil desteği (Arapça, Farsça, İbranice ve Urduca için otomatik RTL yönü dahil), 20 sabit renk ve 24 çok duraklı gradyan için WCAG 2.2 AA kontrast koruması, isteğe bağlı tuzlu `scrypt` PIN/parola kilidi ve yerel .NET 10 WPF 640x420 monokrom kurulum/kaldırma aracı yer alır.

---

## <img src="assets/icons/features.svg" width="20" height="20" align="absmiddle" alt="" /> Öne Çıkan Özellikler

### <img src="assets/icons/bolt.svg" width="18" height="18" align="absmiddle" alt="" /> Odaklı Çalışma Alanı ve Hızlı Görev Yönetimi

- **Üç Görev Görünümü:** **Liste**, **Kanban** (önceliğe veya duruma göre gruplama) ve **Takvim** görünümleri arasında anında geçiş yapın; sürükle-bırak sıralama ve hızlı görev ekleme ile planınızı düzenleyin.
- **Akıllı Filtreler ve Özelleştirilebilir Öncelik Renkleri:** Tüm Görevler, Bugün, Önemli, Tamamlananlar, renkli kategoriler, `#etiketler`, özelleştirilebilir Yüksek/Normal/Düşük öncelik renkleri, tarih aralığı filtreleri, çoklu seçim ve pano kopyala/kes/yapıştır desteği.
- **Komut Paleti ve Gezinti Geçmişi:** `Ctrl+K` ile her şeye anında ulaşın; üst çubuktaki Geri/İleri düğmeleriyle görünümler arasında gezinin veya G-akoru kısayollarını (`G A`, `G T`, `G I`, `G S`) kullanın.

### <img src="assets/icons/palette.svg" width="18" height="18" align="absmiddle" alt="" /> Görünüm, Çok Duraklı Gradyan Stüdyosu ve Canlı Uygulama İkonu

- **20 Sabit Renk, 24 Hazır Gradyan & Windows 11 Cam (Acrylic / Mica):** Aydınlık, Karanlık ve Sistem modlarında yerel Windows 11 DWM Acrylic ve Mica şeffaflık temaları (Windows 10, kapalı şeffaflık efekti veya Yüksek Kontrast modunda otomatik opak geri dönüş), sıfır sızıntı (Zero-Seam) cam yüzeyler ve WCAG 2.2 AA kontrast garantisi.
- **Gradyan Stüdyosu & 2D HSV Renk Seçici:** 2 ila 6 duraklı özel gradyanlar (`45° / 90° / 135° / 180°`) oluşturun veya hem tema hem saf Rust SDF canlı uygulama ikonu için özel HEX renk belirleyin.
- **Erişilebilirlik:** `%80` - `%150` arayüz ölçeği, Yüksek Kontrast, Güçlü Odak Halkası, Azaltılmış Hareket, menü sayaçlarını açıp kapatma ve Liste Yoğunluğu seçenekleri.

### <img src="assets/icons/templates.svg" width="18" height="18" align="absmiddle" alt="" /> Bildirim Matrisi, Klavye Kısayolları ve 73 Dil

- **Esnek Bildirim Matrisi:** 5 hazır profil, yan yana Bildirim Türleri ve Kanallar kontrolü (Masaüstü, Uygulama İçi, Her İkisi, Kapalı), ön hatırlatma süresi, Sessiz Saatler, Günlük Özet ve yerel Windows WinRT Toast bildirimleri.
- **Etkileşimli Kısayollar & Canlı Tuş Testi:** Uygulama içi ve Windows geneli hızlı ekleme (`Ctrl+Alt+N`, otomatik çakışma çözücülü) kısayollarını özelleştirin, Canlı Tuş Test Alanı ile tuşları anında doğrulayın veya JSON olarak dışa aktarın.
- **73 Dil ve 10 Adımlı Hoş Geldiniz Sihirbazı:** Tüm yerleşik kıtaları kapsayan 73 dilde (4 RTL dil dahil: Arapça, Farsça, İbranice, Urduca) masaüstü arayüzü, Yerel Yapay Zekâ, Hakkında & Yasal, Klavye Kısayolları ve Windows kurulum sihirbazı için sıfır dil sızıntılı tam yerelleştirme.

### <img src="assets/icons/ai.svg" width="18" height="18" align="absmiddle" alt="" /> İsteğe Bağlı Yerel Yapay Zekâ (Universal AI Core v3.1.0)

- **4 Sade Ana Paket, 24 Dahili Referans Profili:** Yerel Win32 DXGI/CPUID/RAM donanım tespiti cihazınız için **Hafif**, **Dengeli**, **Güçlü** veya **Maksimum** paketlerinden en uygununu otomatik önerir. Açılışta hiçbir model belleğe yüklenmez; isteğe bağlı yükleme ve boşta boşaltma ile RAM tüketimi minimumda kalır.
- **73 Dil İçin 2026 Güncel Modeller (Apache 2.0 / MIT):** **Qwen3.5** (`0.8B/2B/4B/9B`) ve **Gemma 4** (`E2B/E4B/12B`) görev planlama, **Whisper Large-v3-Turbo** sesli dikte, düşük kaynaklı diller için uzman **Meta Omnilingual ASR 300M INT8** (`sherpa-onnx`), `Ctrl+K` anlamsal arama için **Qwen3-Embedding 0.6B** ve Mod B yerel **Ollama** desteği.
- **Sıfır Bulut Ücreti ve Güvenli Önizleme:** Kesintiye dayanıklı SHA-256 doğrulamalı kurulum, atomik geri alma ve tüm AI görev/alt görev önerilerinde kaydetmeden önce kullanıcı önizlemesi.

### <img src="assets/icons/shield.svg" width="18" height="18" align="absmiddle" alt="" /> Yerel Gizlilik, Uygulama Kilidi ve Güvenli Yedekleme

- **Uygulama Kilidi:** 4/6/8 haneli PIN veya parola (`scrypt`, sabit zamanlı doğrulama), kaba kuvvet bekleme süresi, otomatik kilit zaman aşımı, simge durumuna küçültünce kilitleme, ilk karede sıfır parıltı kilit ve kurtarma kodu.
- **JSON Yedekleme, Ayar Sıfırlama ve Klasör Eşitleme:** Verileri silmeden ayarları varsayılana döndürün, tek tıkla JSON yedek indirin veya seçtiğiniz yerel/senkronize klasörle (OneDrive, Google Drive, Dropbox vb.) atomik `.tmp` eşitleme ve 15 günlük anlık görüntü geçmişini kullanın.
- **Çöp Kutusu Arama, Sıralama ve Ayrı Geri Yükleme:** Çöp kutusunda arama/sıralama/filtreleme yapın, yalnızca kategorileri veya yalnızca görevleri topluca geri yükleyin ve otomatik temizleme süresini (`Asla`, `7`, `30`, `90` gün) belirleyin.

---

## <img src="assets/icons/sliders.svg" width="20" height="20" align="absmiddle" alt="" /> Kurulum ve Kullanım

### Gereksinimler

- **Windows 10 / 11 (x64)** ve Microsoft Edge WebView2 Runtime
- **Rust araç zinciri** (`rustup` / `cargo` kararlı sürüm)
- **Node.js 22+** ve **npm**
- **.NET 10 SDK** _(opsiyonel; yerel WPF 640x420 kurulum/kaldırma projesini derlemek ve test etmek için)_

### Yerel Geliştirme ve Doğrulama

```powershell
git clone https://github.com/emirtdede/agendamea.git
cd agendamea
npm install

# Yerel Tauri v2 + Rust masaüstü uygulamasını geliştirme modunda başlat
npm run tauri:dev

# Rust biçimlendirme, Clippy ve birim testleri
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
npm run test:rust

# TypeScript, Biome, UI ve WPF kurulum testleri + üretim derlemesi
npm run lint
npm run check:biome
npm test
npm run test:ui
npm run test:setup
npm run build
npm run tauri:build
npm run check:budget
```

---

## <img src="assets/icons/scale.svg" width="20" height="20" align="absmiddle" alt="" /> Lisans ve Yayıncı

**MIT Lisansı** ile lisanslanmıştır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

**© 2026 Vellium Teknoloji Anonim Şirketi** - [https://vellium.dev](https://vellium.dev)

- **Resmi E-posta Adresleri:** `contact@vellium.dev` · `support@vellium.dev` · `privacy@vellium.dev` · `legal@vellium.dev` · `security@vellium.dev` · `billing@vellium.dev`
- **Canlı Yasal Belgeler:** [Yasal Merkez](https://vellium.dev/tr/yasal) · [Şirket Bilgileri](https://vellium.dev/tr/yasal/sirket-bilgileri) · [Gizlilik Politikası](https://vellium.dev/tr/yasal/gizlilik-politikasi) · [Hizmet Koşulları](https://vellium.dev/tr/yasal/hizmet-kosullari) · [Destek Politikası](https://vellium.dev/tr/yasal/destek-politikasi) · [KVKK Aydınlatma Metni](https://vellium.dev/tr/yasal/kvkk-aydinlatma-metni)
- **Sosyal Medya ve Topluluk:** [GitHub](https://github.com/VelliumHQ) · [LinkedIn](https://www.linkedin.com/company/vellium/) · [X (Twitter)](https://x.com/VelliumDev) · [Product Hunt](https://www.producthunt.com/@vellium) · [Instagram](https://www.instagram.com/velliumdev/) · [Threads](https://www.threads.com/@velliumdev) · [Reddit](https://www.reddit.com/user/VelliumDev/) · [Discord](https://discord.gg/ur9KBZBEdj)
