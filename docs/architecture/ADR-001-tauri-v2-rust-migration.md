# ADR-001: Electron + Node/Express to Full Rust Desktop (Tauri v2 + Rust Core) Migration

- **Status:** Approved and Active
- **Date:** 2026-12-16
- **Decision Makers:** Project Owner (explicit approval for V-01/V-02 Rust migration and V-03 standard SQLite WAL exception)
- **Scope:** Desktop runtime, database core, App Lock security, cloud folder sync, Windows shell, WPF 640x420 Setup, and Microsoft Store MSIX pipeline.

## 1. Context & Problem Statement

Agendamea previously ran on a four-layer Node/Electron stack:

1. Electron 45 Chromium shell (`electron/main.cjs` + `electron/modules/*` + `electron/preload.cjs`)
2. Local loopback Express 4 server (`server.ts` + `server/*` -> `dist-server/server.mjs`)
3. Native Node addon `better-sqlite3` (`src/db/*` + `shared/sqliteCore.cjs`, `shared/todoRepository.cjs`, `shared/settingsCodec.cjs`)
4. React 19 + TypeScript 7 + Tailwind CSS v4 frontend (`src/`)

### Measured Pre-Migration Baseline (2026-12-16, Windows x64)

| Metric                                                                | Electron 45 + Node/Express Baseline                              |
| :-------------------------------------------------------------------- | :--------------------------------------------------------------- |
| Cold startup to first interactive TopBar (`AGENDAMEA_DATA_DIR` fresh) | `1466 ms`                                                        |
| Idle Working Set RAM (process tree: 6 processes)                      | `464.59 MB`                                                      |
| Modern 640x420 Setup installer (`Agendamea-Setup-1.1.0-win-x64.exe`)  | `231.69 MB`                                                      |
| Microsoft Store package (`Agendamea-Store-1.1.0-win-x64.appx`)        | `215.40 MB`                                                      |
| Loopback HTTP server surface                                          | Local Express port (`127.0.0.1:38721/47821`) + SSE `/api/events` |

Shipping Chromium + Node.js + `better-sqlite3` duplicates a full browser engine and runtime already present via Windows WebView2, inflates installer and Store bundles above 215 MB, requires managing a child Node server process over TCP loopback, and consumes ~465 MB RAM at idle.

## 2. Decision

Migrate the desktop runtime and backend core to **Tauri v2 + Rust** (`src-tauri/`) while keeping the existing **React 19 + TypeScript 7 + Tailwind CSS v4** UI 100% pixel-identical and behavior-identical:

1. **Runtime (`src-tauri/`):** Single compiled Rust executable using Tauri v2 (`tauri 2.x`), native Windows WebView2, zero embedded Node.js runtime, zero loopback HTTP server, and strict least-privilege Tauri v2 capabilities (`src-tauri/capabilities/default.json`) + strict CSP (`default-src 'self'`).
2. **Database (Approved V-03 Exception):** Standard SQLite WAL via `rusqlite` (`features = ["bundled", "modern_sqlite"]`) without SQLCipher. Preserves exact compatibility with existing `%APPDATA%\agendamea\agendamea.db` (`user_version = 5` and live `user_version = 6` with FTS5 `todos_fts` + triggers), `window-prefs.json`, `installer-language.txt`, and cloud/JSON backups with zero data loss and zero schema corruption.
3. **App Lock Cryptographic Compatibility:** Rust `scrypt` + `subtle::ConstantTimeEq` verifies and generates the exact `scrypt$16384$8$1$<32-hex-salt>$<64-hex-key>` format produced by Node's `shared/appLockCrypto.cjs`, plus `AGDM-XXXX-XXXX-XXXX` recovery codes and identical exponential brute-force cooldowns (`5s / 15s / 30s / 60s`). Protected Tauri commands enforce a Rust-side `APP_LOCKED` (`423` equivalent) gate whenever locked.
4. **Frontend Strangler/Adapter Layer:** `src/api/tauriBridge.ts` binds `window.agendameaWindow` to Tauri v2 `invoke` / `listen` primitives before React mounts; `src/api/client.ts` and `src/api/eventStream.ts` automatically dispatch to Tauri IPC in desktop mode while preserving clean HTTP/mock behavior for Vitest UI tests.
5. **Removed Legacy Scope Remains Removed:** AI/Voice, CLI, MCP, Webhook, Portable SFX2, and PWA are not reintroduced.

## 3. Complete REST / Electron IPC -> Tauri v2 Command & Event Mapping

### 3.1 Core Data, Settings, Backup & Diagnostics Commands

| Legacy Endpoint / Bridge               | Tauri v2 Rust Command           | Notes                                                                                      |
| :------------------------------------- | :------------------------------ | :----------------------------------------------------------------------------------------- |
| `GET /api/bootstrap`                   | `cmd_bootstrap`                 | Lock-gated (`APP_LOCKED`)                                                                  |
| `GET /api/settings`                    | `cmd_get_settings`              | Lock-gated                                                                                 |
| `PATCH /api/settings`                  | `cmd_update_settings`           | Lock-gated; triggers debounced cloud auto-sync & `agendamea://data-changed`                |
| `POST /api/settings/reset`             | `cmd_reset_settings_only`       | Lock-gated; preserves todos, subtasks, categories, trash, language, onboarding, `appLock*` |
| `POST /api/categories`                 | `cmd_create_category`           | Lock-gated; idempotent ID reuse                                                            |
| `PATCH /api/categories/:id`            | `cmd_update_category`           | Lock-gated                                                                                 |
| `DELETE /api/categories/:id`           | `cmd_delete_category`           | Lock-gated; soft-delete                                                                    |
| `POST /api/categories/:id/restore`     | `cmd_restore_category`          | Lock-gated                                                                                 |
| `DELETE /api/categories/:id/permanent` | `cmd_permanent_delete_category` | Lock-gated                                                                                 |
| `PATCH /api/categories/reorder`        | `cmd_reorder_categories`        | Lock-gated                                                                                 |
| `POST /api/todos`                      | `cmd_create_todo`               | Lock-gated; idempotent ID reuse + subtasks + tags + date normalization                     |
| `PATCH /api/todos/:id`                 | `cmd_update_todo`               | Lock-gated                                                                                 |
| `DELETE /api/todos/:id`                | `cmd_delete_todo`               | Lock-gated; soft-delete                                                                    |
| `POST /api/todos/:id/restore`          | `cmd_restore_todo`              | Lock-gated                                                                                 |
| `DELETE /api/todos/:id/permanent`      | `cmd_permanent_delete_todo`     | Lock-gated                                                                                 |
| `DELETE /api/todos/completed`          | `cmd_clear_completed`           | Lock-gated                                                                                 |
| `PATCH /api/todos/reorder`             | `cmd_reorder_todos`             | Lock-gated                                                                                 |
| `POST /api/todos/:id/subtasks`         | `cmd_create_subtask`            | Lock-gated                                                                                 |
| `PATCH /api/subtasks/:id`              | `cmd_update_subtask`            | Lock-gated                                                                                 |
| `DELETE /api/subtasks/:id`             | `cmd_delete_subtask`            | Lock-gated                                                                                 |
| `DELETE /api/trash`                    | `cmd_empty_trash`               | Lock-gated                                                                                 |
| `POST /api/trash/restore-all`          | `cmd_restore_all_trash`         | Lock-gated (`all` / `todos` / `categories`)                                                |
| `GET /api/export`                      | `cmd_export_backup`             | Lock-gated; returns `{ jsonText, fileName }`                                               |
| `POST /api/import`                     | `cmd_import_backup`             | Lock-gated; atomic SQLite tx with caps                                                     |
| `POST /api/reset`                      | `cmd_reset_all_data`            | Lock-gated; optional `resetSettings` also clears lock state                                |
| `GET /api/system/info`                 | `cmd_get_system_info`           | Lock-gated                                                                                 |
| `POST /api/diagnostics/crash`          | `cmd_write_crash_report`        | Always allowed (redacted JSON, 10-file cap)                                                |
| `GET /api/diagnostics/crashes`         | `cmd_list_crash_reports`        | Always allowed                                                                             |

### 3.2 App Lock & Security Commands

| Legacy Endpoint                   | Tauri v2 Rust Command        | Notes                                                                           |
| :-------------------------------- | :--------------------------- | :------------------------------------------------------------------------------ |
| `GET /api/security/lock/status`   | `cmd_app_lock_status`        | Always allowed; also injected pre-paint via `window.__AGENDAMEA_INITIAL_LOCK__` |
| `POST /api/security/lock/lock`    | `cmd_app_lock_now`           | Always allowed                                                                  |
| `POST /api/security/lock/verify`  | `cmd_app_lock_verify`        | Salted scrypt + constant-time eq + brute-force cooldown                         |
| `POST /api/security/lock/recover` | `cmd_app_lock_recover`       | Normalized recovery code verify + disables lock                                 |
| `POST /api/security/lock/setup`   | `cmd_app_lock_setup`         | Generates `AGDM-XXXX-XXXX-XXXX`, stores scrypt hashes                           |
| `POST /api/security/lock/change`  | `cmd_app_lock_change`        | Requires unlocked session + current secret                                      |
| `POST /api/security/lock/disable` | `cmd_app_lock_disable`       | Requires unlocked session + current secret                                      |
| `PATCH /api/security/lock/config` | `cmd_app_lock_update_config` | Updates `autoLockMinutes` / `lockOnMinimize`                                    |

### 3.3 Cloud Folder Sync Commands

| Legacy Endpoint / IPC             | Tauri v2 Rust Command    | Notes                                                       |
| :-------------------------------- | :----------------------- | :---------------------------------------------------------- |
| `GET /api/onedrive/status`        | `cmd_cloud_status`       | Lock-gated                                                  |
| `POST /api/onedrive/connect`      | `cmd_cloud_connect`      | Lock-gated; path safety check + empty-install restore       |
| `POST /api/onedrive/disconnect`   | `cmd_cloud_disconnect`   | Lock-gated                                                  |
| `POST /api/onedrive/sync-push`    | `cmd_cloud_sync_push`    | Lock-gated; atomic `.tmp` + rename + 15-day rolling backups |
| `POST /api/onedrive/sync-pull`    | `cmd_cloud_sync_pull`    | Lock-gated                                                  |
| `GET /api/onedrive/backups`       | `cmd_cloud_list_backups` | Lock-gated                                                  |
| `POST /api/onedrive/restore-file` | `cmd_cloud_restore_file` | Lock-gated                                                  |
| `onedrive:pick-folder`            | `cmd_cloud_pick_folder`  | Native Windows folder dialog via `rfd` / Tauri dialog       |
| `onedrive:open-folder`            | `cmd_cloud_open_folder`  | Safe local path check + Explorer launch                     |

### 3.4 Native Windows Shell, Tray, Shortcuts, Notifications, Icons & Updater

| Legacy Electron IPC                                                                                                                                                                           | Tauri v2 Rust Command / Event                                                                                                                                                                                                                               | Notes                                                                                                                                                        |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `window:minimize` / `toggle-maximize` / `is-maximized` / `close`                                                                                                                              | `cmd_window_minimize`, `cmd_window_toggle_maximize`, `cmd_window_is_maximized`, `cmd_window_close`                                                                                                                                                          | Frameless window controls                                                                                                                                    |
| `window:set-close-behavior` / `window:perform-close-action`                                                                                                                                   | `cmd_set_close_behavior`, `cmd_perform_close_action`                                                                                                                                                                                                        | `ask` / `tray` / `quit`, persisted to `window-prefs.json`                                                                                                    |
| `window:set-zoom` / `window:set-theme-mode`                                                                                                                                                   | `cmd_set_zoom_factor`, `cmd_set_window_theme_mode`                                                                                                                                                                                                          | Native WebView2 `set_zoom` + dark/light theme sync                                                                                                           |
| `startup:set-login-item`                                                                                                                                                                      | `cmd_set_launch_at_startup`                                                                                                                                                                                                                                 | `HKCU\...\Run` for Setup, WinRT `StartupTask` for MSIX Store                                                                                                 |
| `shortcut:set-global-quick-add*`, `get-status`, `auto-resolve`                                                                                                                                | `cmd_set_global_quick_add`, `cmd_set_global_quick_add_key`, `cmd_get_shortcut_status`, `cmd_auto_resolve_shortcuts`                                                                                                                                         | `tauri-plugin-global-shortcut` with conflict detection + fallback candidates                                                                                 |
| `notification:show`                                                                                                                                                                           | `cmd_show_desktop_notification`                                                                                                                                                                                                                             | Windows native Toast (`dev.vellium.agendamea` AUMID) + click callback emitting `app:focus-todo`                                                              |
| `tray:update-labels`                                                                                                                                                                          | `cmd_update_tray_labels`                                                                                                                                                                                                                                    | Localized tray menu + Windows Jump List (`ICustomDestinationList`)                                                                                           |
| `icon:apply`                                                                                                                                                                                  | `cmd_apply_app_icon`                                                                                                                                                                                                                                        | Pure Rust SDF anti-aliased RGBA/PNG/ICO generator; updates window/tray/notif icons with zero PowerShell/`.lnk` patching                                      |
| `app:get-diagnostics`, `app:open-data-folder`, `app:open-logs-folder`, `app:open-windows-notifications`, `app:open-microsoft-store`, `app:get-initial-locale`, `app:relaunch`, external links | `cmd_get_diagnostics`, `cmd_open_data_folder`, `cmd_open_logs_folder`, `cmd_open_external_url`, `cmd_get_initial_locale`, `cmd_relaunch`                                                                                                                    | Strict external URL allowlist (`vellium.dev`, `github.com/emirtdede`, `mailto:*@vellium.dev`, `ms-settings:notifications`, Store PDP, official social links) |
| `updater:check`, `download-and-install`, `cancel-download`, `quit-and-install`                                                                                                                | `cmd_updater_check`, `cmd_updater_download_and_install`, `cmd_updater_cancel_download`, `cmd_updater_quit_and_install`                                                                                                                                      | Strictly disabled (`storeManaged: true`) in Microsoft Store MSIX runtime; SHA-512 verified GitHub release download for Setup channel                         |
| SSE `/api/events` & Electron window events                                                                                                                                                    | Tauri events: `agendamea://data-changed`, `window:maximized-changed`, `window:close-requested`, `window:hidden-or-minimized`, `app:focus-quick-add`, `app:navigate-smart-view`, `app:focus-todo`, `updater:progress`, `updater:downloaded`, `updater:error` | Zero network sockets                                                                                                                                         |

## 4. Data Compatibility, Risks & Rollback Plan

### Data Compatibility Guarantees

- **Data directory:** Resolves `AGENDAMEA_DATA_DIR` override first, otherwise `%APPDATA%\agendamea` (identical to Electron's `app.getPath('userData')` for `package.json` `name: "agendamea"`).
- **Schema parity:** Rust opens existing `user_version = 5` or `user_version = 6` SQLite WAL files seamlessly, applying idempotent additive migrations up to `user_version = 6` and self-healing FTS5 index counts when mismatched. Genuine SQLite corruption (`SQLITE_CORRUPT` / `SQLITE_NOTADB`) quarantines the file to `<db>.corrupt-<timestamp>.bak` while non-corruption OS errors fail safely without touching user files.
- **Window & Installer parity:** Reads/writes existing `window-prefs.json` and consumes `installer-language.txt` written by `Agendamea.Setup`.

### Key Risks & Mitigations

1. **Frameless window resizing / snap layouts on Windows:** Use Tauri v2 `decorations: false` with native Windows thick-frame / shadow support and verified minimize/maximize/restore/close IPC events.
2. **Microsoft Store MSIX detection & StartupTask:** Detect MSIX packaged identity natively in Rust via Win32 `GetCurrentPackageFullName` (`ERROR_SUCCESS` => Store channel, `APPMODEL_ERROR_NO_PACKAGE` => Setup/Dev channel), removing brittle environment-variable heuristics while keeping an `AGENDAMEA_WINDOWS_STORE=1` test override.
3. **Zero-flash App Lock boot:** Inject `window.__AGENDAMEA_INITIAL_LOCK__` via WebView `initialization_script` before page scripts run, mirroring the prior Express HTML injection.
4. **Rollback Plan:** Pre-migration verified Electron baseline is checkpointed as an immutable local Git commit before cutover. Legacy `electron/`, `server/`, and `src/db/` remain untouched until all Rust, UI, setup, and live Tauri smoke tests pass (Phase 3), and are only removed in Phase 4. Rollback is a single `git revert` or checkout of the pre-cutover commit with zero SQLite schema breakage because both runtimes share the exact SQLite WAL schema and scrypt hash format.
