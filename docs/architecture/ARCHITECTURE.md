# Agendamea Architecture & Security Reference (`v2.0.0`)

## 1. Process Model

Agendamea runs as a modular, two-layer native desktop architecture (see [ADR-001](ADR-001-tauri-v2-rust-migration.md)):

1. **Sandboxed WebView2 Renderer (`src/`)**: React 19 + TypeScript 7 + Tailwind CSS v4 SPA running inside Windows WebView2 under a strict Tauri v2 CSP and least-privilege capability manifest (`src-tauri/capabilities/default.json`). Uses isolated `useSyncExternalStore` selector stores (`src/store/`: `appLockStore`, `preferencesStore`, `shortcutStore`, `notificationStore`, `updaterStore`, `workspaceSnapshotStore`, `workspaceUiStore`), `VirtualizedTodoList`, Spotlight `CommandPalette` (`Ctrl+K`), lazy-loaded `AppLockScreen`, single-locale startup (`src/i18n/localeLoader.ts`), self-hosted WOFF2 fonts (`public/fonts/`), and typed Tauri v2 IPC/event adapters (`src/api/tauriBridge.ts`, `src/api/client.ts`, `src/api/eventStream.ts`).
2. **Native Rust + Tauri v2 Core (`src-tauri/`)**: Single compiled Rust binary (`Agendamea.exe`) owning SQLite WAL persistence (`rusqlite` bundled), App Lock cryptographic verification (`scrypt`), atomic cloud folder sync (`cloud_sync.rs`), frameless window management with native Windows 11 DWM Acrylic/Mica backdrops (`DWMWA_SYSTEMBACKDROP_TYPE`), native Win32 Taskbar icon/identity (`WM_SETICON` + `SHGetPropertyStoreForWindow`), 30-second deep tray memory reclaim (`~6.7 MB` resident tray footprint via WebView2 teardown + zero-flash recreate), single-instance handoff (`tauri-plugin-single-instance`), localized system tray, Windows COM Jump List, WinRT Toast notifications (`dev.vellium.agendamea`), global shortcut management with conflict auto-resolution (`tauri-plugin-global-shortcut`), pure-Rust SDF icon generation (`icons.rs`), redacted crash diagnostics (`diagnostics.rs`), and channel-aware SHA-512 GitHub updates (`updater.rs`). No local HTTP server or loopback TCP port is opened.
3. **Native Windows Packaging (`installer/Agendamea.Setup` & `scripts/build-msix.mjs`)**: Dedicated .NET 10 WPF 640x420 monochrome Setup and Uninstaller using parallel Brotli `AGM_SFX2`, plus Microsoft Store MSIX packaging (`Vellium.Agendamea`, `CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0`).

## 2. Database Schema (`src-tauri/src/db/`)

Agendamea uses bundled SQLite (`rusqlite`) in `%APPDATA%\agendamea\agendamea.db` (overridable via `AGENDAMEA_DATA_DIR`) with:

- `PRAGMA journal_mode = WAL`
- `PRAGMA synchronous = NORMAL`
- `PRAGMA foreign_keys = ON`
- `PRAGMA busy_timeout = 5000`
- `PRAGMA user_version = 6` (seamlessly upgrades legacy `user_version = 5` databases in place with zero data loss)

### Tables

- `categories`: `id`, `name`, `color`, `pinned`, `sort_order`, `created_at`, `deleted_at`
- `todos`: `id`, `title`, `notes`, `completed`, `important`, `pinned`, `priority`, `start_date`, `due_date`, `due_time`, `tags` (JSON array, max 12), `category_id`, `sort_order`, `created_at`, `updated_at`, `deleted_at`
- `subtasks`: `id`, `todo_id` (`ON DELETE CASCADE`), `title`, `completed`, `sort_order`
- `todos_fts` + sync triggers (`todos_fts_ai`, `todos_fts_ad`, `todos_fts_au`): FTS5 full-text index with automatic self-healing
- `settings`: Key-value preferences decoded via `src-tauri/src/db/settings.rs` (theme, multi-stop gradients, live icon, customizable priority colors, accessibility, 73 global locales, custom shortcuts, notification profiles/channels, App Lock hashes & lockout metadata, cloud sync)

### Self-Healing Startup Recovery

If SQLite encounters confirmed database corruption (`Corrupt` / `NotADatabase`), `AppDatabase::open()` quarantines the broken file to `<db>.corrupt-<timestamp>.bak`, removes stale `-wal`/`-shm` sidecars, and initializes a fresh database cleanly. Non-corruption OS errors (such as a directory path or permission lock) fail safely without deleting user files.

## 3. Typed Tauri v2 Command & Event Surface (`src-tauri/src/commands.rs`)

| Domain                   | Tauri Commands                                                                                                                                                                                                         |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bootstrap & Settings     | `cmd_bootstrap`, `cmd_get_settings`, `cmd_update_settings`, `cmd_reset_settings_only`, `cmd_get_system_info`, `cmd_write_crash_report`, `cmd_list_crash_reports`                                                       |
| Categories               | `cmd_create_category`, `cmd_update_category`, `cmd_delete_category`, `cmd_restore_category`, `cmd_permanent_delete_category`, `cmd_reorder_categories`                                                                 |
| Todos & Subtasks         | `cmd_create_todo`, `cmd_update_todo`, `cmd_delete_todo`, `cmd_restore_todo`, `cmd_permanent_delete_todo`, `cmd_clear_completed`, `cmd_reorder_todos`, `cmd_create_subtask`, `cmd_update_subtask`, `cmd_delete_subtask` |
| Trash & Atomic Backup    | `cmd_empty_trash`, `cmd_restore_all_trash`, `cmd_export_backup`, `cmd_import_backup`, `cmd_reset_all_data`                                                                                                             |
| App Lock & Security      | `cmd_app_lock_status`, `cmd_app_lock_now`, `cmd_app_lock_verify`, `cmd_app_lock_recover`, `cmd_app_lock_setup`, `cmd_app_lock_change`, `cmd_app_lock_disable`, `cmd_app_lock_update_config`                            |
| Cloud Folder Sync        | `cmd_cloud_status`, `cmd_cloud_connect`, `cmd_cloud_disconnect`, `cmd_cloud_sync_push`, `cmd_cloud_sync_pull`, `cmd_cloud_list_backups`, `cmd_cloud_restore_file`, `cmd_cloud_pick_folder`, `cmd_cloud_open_folder`    |
| Desktop Shell & Updating | `cmd_window_*`, `cmd_set_close_behavior`, `cmd_perform_close_action`, `cmd_set_launch_at_startup`, `cmd_set_global_quick_add*`, `cmd_show_desktop_notification`, `cmd_apply_app_icon`, `cmd_updater_*`                 |

Live data sync emits `agendamea://data-changed` directly over Tauri events (replacing legacy SSE `/api/events`).

## 4. Zero-Cost Cloud Folder Sync Protocol (`src-tauri/src/cloud_sync.rs`)

- **Primary snapshot:** `<SyncFolder>\agendamea-onedrive-sync.json`
- **Previous backup & daily rolling history:** `<SyncFolder>\agendamea-onedrive-previous.json` and `agendamea-backup-YYYY-MM-DD.json` (15-day retention)
- **Atomic writes:** Writes to a sibling `.tmp` file before atomic rename, keeping backups consistent even on sudden power loss.
- **Path validation & empty-install protection:** Rejects UNC network shares, drive roots, system directories (`C:\Windows`), and symlinks (`assert_safe_local_sync_folder`). Empty fresh installations never overwrite non-empty cloud backups and restore safely.

## 5. Security Controls

- **Optional App PIN / Password Lock:** Backward-compatible salted `scrypt` (`scrypt$16384$8$1$<salt>$<key>`) verified in constant time (`subtle::ConstantTimeEq`), exponential brute-force cooldown, one-time Recovery Code (`AGDM-XXXX-XXXX-XXXX`), zero-flash startup script injection (`window.__AGENDAMEA_INITIAL_LOCK__`), and Rust-side `APP_LOCKED` gate on every protected data command.
- **Zero-Port Architecture:** Eliminates local loopback HTTP/CSRF/DNS-rebinding attack surfaces completely.
- **Strict CSP & Capabilities:** `src-tauri/tauri.conf.json` enforces `default-src 'self'`, `script-src 'self'`, `connect-src 'self' ipc: http://ipc.localhost`, and `src-tauri/capabilities/default.json` restricts WebView permissions to event listening, window dragging, and title updates.
- **External Navigation Allowlist:** Both `cmd_open_external_url` and WebView `.on_navigation` enforce `is_allowed_external_url` (`vellium.dev`, `github.com/emirtdede`, `mailto:*@vellium.dev`, `ms-settings:notifications`, official Store link, and audited OSS license homepages).
- **Store Channel Compliance:** `is_windows_store_runtime()` checks `GetCurrentPackageFullName` and strictly disables in-app update downloads in Microsoft Store MSIX builds.
- **No Telemetry:** Zero third-party analytics, crash-upload endpoints, or background network beacons.
