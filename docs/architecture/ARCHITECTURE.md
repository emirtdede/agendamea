# Vellium Tasks Architecture & Security Reference (`v2.0.0`)

## 1. Process Model

Vellium Tasks runs as a modular, two-layer native desktop architecture (see [ADR-001](ADR-001-tauri-v2-rust-migration.md)):

1. **Sandboxed WebView2 Renderer (`src/`)**: React 19 + TypeScript 7 + Tailwind CSS v4 SPA running inside Windows WebView2 under a strict Tauri v2 CSP and least-privilege capability manifest (`src-tauri/capabilities/default.json`). Uses isolated `useSyncExternalStore` selector stores (`src/store/`), `VirtualizedTodoList`, Spotlight `CommandPalette` (`Ctrl+K`), lazy-loaded `AppLockScreen`, single-locale startup (`src/i18n/localeLoader.ts`), self-hosted WOFF2 fonts (`public/fonts/`), and typed Tauri v2 IPC/event adapters (`src/api/tauriBridge.ts`, `src/api/client.ts`, `src/api/eventStream.ts`).
2. **Native Rust + Tauri v2 Core (`src-tauri/`)**: Single compiled Rust binary (`VelliumTasks.exe`) owning:
   - Bundled SQLite WAL persistence (`rusqlite`) with automatic atomic one-time migration from legacy `%APPDATA%\agendamea\agendamea.db` to `%APPDATA%\vellium-tasks\vellium-tasks.db`
   - **Pure-Rust Task Intelligence (`src-tauri/src/nlp/`)**: `< 1 ms` deterministic 73-language natural-language date/time/priority/tag parser (`parser.rs`, `lexicon.rs`, `normalize.rs`), 3-layer adaptive category classifier combining exact mention + live SQLite Multinomial Naive Bayes with character 3-grams + multilingual domain seed lexicon (`classifier.rs`), and offline Windows COM `ISpellChecker` single/batch note proofreader (`spellcheck.rs`)
   - **Windows 11 Voice Typing Bridge (`src-tauri/src/dictation.rs`)**: Official Microsoft Windows 11 Voice Typing locale matrix, Registry Online Speech Privacy status reader, and UI-thread WinRT/Win32 launcher
   - **Frameless Win32 Window & Glass Engine (`shell_win.rs`)**: Win32 `SetWindowSubclass` (`WM_NCCALCSIZE`, `WM_NCACTIVATE`, `WM_NCPAINT`) eliminating maximized ghost titlebars, native Windows 11 DWM Acrylic/Mica backdrops (`DWMWA_SYSTEMBACKDROP_TYPE`), native Taskbar icon/identity, 30-second deep tray memory reclaim, single-instance handoff, localized tray + Windows COM Jump List, WinRT Toast notifications (`dev.vellium.tasks`), global shortcut management, pure-Rust SDF icon generation (`icons.rs`), App Lock `scrypt` verification, atomic folder sync (`cloud_sync.rs`), redacted crash diagnostics (`diagnostics.rs`), and channel-aware SHA-512 GitHub updates (`updater.rs`). No local HTTP server or loopback TCP port is opened.
3. **Native Windows Packaging (`installer/Agendamea.Setup` & `scripts/build-msix.mjs`)**: Dedicated .NET 10 WPF 640x420 monochrome Setup and Uninstaller using parallel Brotli `AGM_SFX2`, plus Microsoft Store MSIX packaging (preserving `Vellium.Agendamea` Package Identity for live Store ID `9MT5X1NGZJXZ` continuity while displaying `Vellium Tasks`).

## 2. Database Schema (`src-tauri/src/db/`)

Vellium Tasks uses bundled SQLite (`rusqlite`) in `%APPDATA%\vellium-tasks\vellium-tasks.db` (overridable via `VELLIUM_TASKS_DATA_DIR`) with:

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
- `settings`: Key-value preferences decoded via `src-tauri/src/db/settings.rs`

### Self-Healing Startup Recovery

If SQLite encounters confirmed database corruption (`Corrupt` / `NotADatabase`), `AppDatabase::open()` quarantines the broken file to `<db>.corrupt-<timestamp>.bak`, removes stale `-wal`/`-shm` sidecars, and initializes a fresh database cleanly. Non-corruption OS errors fail safely without deleting user files.

## 3. Typed Tauri v2 Command & Event Surface (`src-tauri/src/commands.rs`)

| Domain                           | Tauri Commands                                                                                                                                                                                                         |
| :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bootstrap & Settings             | `cmd_bootstrap`, `cmd_get_settings`, `cmd_update_settings`, `cmd_reset_settings_only`, `cmd_get_system_info`, `cmd_write_crash_report`                                                                                 |
| Categories                       | `cmd_create_category`, `cmd_update_category`, `cmd_delete_category`, `cmd_restore_category`, `cmd_permanent_delete_category`, `cmd_reorder_categories`                                                                 |
| Todos & Subtasks                 | `cmd_create_todo`, `cmd_update_todo`, `cmd_delete_todo`, `cmd_restore_todo`, `cmd_permanent_delete_todo`, `cmd_clear_completed`, `cmd_reorder_todos`, `cmd_create_subtask`, `cmd_update_subtask`, `cmd_delete_subtask` |
| Rust NLP, Spellcheck & Dictation | `cmd_nlp_parse_task`, `cmd_nlp_spellcheck_text`, `cmd_nlp_spellcheck_batch`, `cmd_dictation_status`, `cmd_dictation_launch`                                                                                            |
| Trash & Atomic Backup            | `cmd_empty_trash`, `cmd_restore_all_trash`, `cmd_export_backup`, `cmd_import_backup`, `cmd_reset_all_data`                                                                                                             |
| App Lock & Security              | `cmd_app_lock_status`, `cmd_app_lock_now`, `cmd_app_lock_verify`, `cmd_app_lock_recover`, `cmd_app_lock_setup`, `cmd_app_lock_change`, `cmd_app_lock_disable`, `cmd_app_lock_update_config`                            |
| Cloud Folder Sync                | `cmd_cloud_status`, `cmd_cloud_connect`, `cmd_cloud_disconnect`, `cmd_cloud_sync_push`, `cmd_cloud_sync_pull`, `cmd_cloud_list_backups`, `cmd_cloud_restore_file`, `cmd_cloud_pick_folder`, `cmd_cloud_open_folder`    |
| Desktop Shell & Updating         | `cmd_window_*`, `cmd_set_close_behavior`, `cmd_perform_close_action`, `cmd_set_launch_at_startup`, `cmd_set_global_quick_add*`, `cmd_show_desktop_notification`, `cmd_apply_app_icon`, `cmd_updater_*`                 |

## 4. Zero-Cost Cloud Folder Sync Protocol (`src-tauri/src/cloud_sync.rs`)

- **Primary snapshot:** `<SyncFolder>\vellium-tasks-sync.json` (with full backward-compatible read support for legacy `agendamea-onedrive-sync.json`)
- **Previous backup & daily rolling history:** `<SyncFolder>\vellium-tasks-previous.json` and `vellium-tasks-backup-YYYY-MM-DD.json` (15-day retention)
- **Atomic writes:** Writes to a sibling `.tmp` file before atomic rename.
- **Path validation & empty-install protection:** Rejects UNC shares, drive roots, system directories (`C:\Windows`), and symlinks (`assert_safe_local_sync_folder`).

## 5. Security Controls

- **Optional App PIN / Password Lock:** Backward-compatible salted `scrypt` (`scrypt$16384$8$1$<salt>$<key>`) verified in constant time (`subtle::ConstantTimeEq`), exponential brute-force cooldown, one-time Recovery Code, zero-flash startup lock, and Rust-side `APP_LOCKED` gate on every protected data command.
- **Zero-Port Architecture:** Eliminates local loopback HTTP/CSRF/DNS-rebinding attack surfaces completely.
- **Strict CSP & Capabilities:** `src-tauri/tauri.conf.json` enforces strict `'self'` CSP and minimal window capabilities.
- **External Navigation Allowlist:** Enforces `is_allowed_external_url` (`vellium.dev`, `github.com/emirtdede`, `mailto:*@vellium.dev`, `ms-settings:notifications`, `ms-settings:privacy-speech`, `ms-settings:regionlanguage`, official Store link, and audited OSS license homepages).
- **Build & Test Commands:**
  - `npm run check:biome` / `npm run lint` / `npm run check:licenses`
  - `npm test` (73-language i18n, dash policy, packaging & theme tests)
  - `npm run test:ui` (React 19 + Vitest UI contract tests)
  - `npm run test:rust` (Rust unit/integration tests for DB, NLP, classifier, COM spellcheck, dictation, security, reminders, migration)
  - `npm run test:setup` (.NET 10 WPF 640x420 Setup/Uninstall E2E tests)
  - `npm run dist:win:setup` & `npm run dist:win:msix`
