pub mod cloud_sync;
pub mod commands;
pub mod db;
pub mod diagnostics;
pub mod dictation;
pub mod error;
pub mod fs_util;
pub mod icons;
pub mod models;
pub mod nlp;
pub mod reminders;
pub mod security;
pub mod shell_win;
pub mod shortcuts;
pub mod time_util;
pub mod updater;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::Color;
use tauri::{
    AppHandle, Emitter, Manager, RunEvent, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tokio::sync::Notify;

use crate::cloud_sync::CloudSyncService;
use crate::db::AppDatabase;
use crate::models::{AppSettings, PendingUiIntent, TrayLabels, WindowPrefs};
use crate::reminders::ReminderScheduler;
use crate::security::AppLockService;
use crate::shortcuts::ShortcutManager;
use crate::updater::UpdaterState;

pub struct AppState {
    pub db: Arc<AppDatabase>,
    pub app_lock: Arc<AppLockService>,
    pub cloud_sync: Arc<CloudSyncService>,
    pub reminders: Arc<ReminderScheduler>,
    pub shortcuts: Arc<ShortcutManager>,
    pub updater: Arc<UpdaterState>,
    pub data_dir: PathBuf,
    pub installer_locale: Mutex<Option<String>>,
    pub window_prefs: Mutex<WindowPrefs>,
    pub last_saved_prefs_json: Mutex<Option<String>>,
    pub tray_labels: Mutex<TrayLabels>,
    pub last_jumplist_sig: Mutex<Option<String>>,
    pub last_applied_icon_hash: Mutex<Option<String>>,
    pub is_quitting: AtomicBool,
    pub shutdown_completed: AtomicBool,
    pub webview_suspended: Arc<AtomicBool>,
    pub window_revealed: AtomicBool,
    pub suspend_epoch: Arc<AtomicU64>,
    pub pending_ui_intent: Mutex<Option<PendingUiIntent>>,
    pub auto_sync_seq: Arc<AtomicU64>,
    pub cloud_sync_dirty: Arc<AtomicBool>,
    pub cloud_sync_enabled: AtomicBool,
    pub trash_notify: Arc<Notify>,
    pub started_at: Instant,
}

impl AppState {
    pub fn mark_quitting(&self) {
        self.is_quitting.store(true, Ordering::SeqCst);
    }

    pub fn is_quitting(&self) -> bool {
        self.is_quitting.load(Ordering::SeqCst)
    }

    pub fn is_webview_suspended(&self) -> bool {
        self.webview_suspended.load(Ordering::SeqCst)
    }

    pub fn reset_window_revealed(&self) {
        self.window_revealed.store(false, Ordering::SeqCst);
    }

    /// Returns true strictly on the first reveal transition for the current window lifecycle.
    pub fn mark_window_revealed(&self) -> bool {
        !self.window_revealed.swap(true, Ordering::SeqCst)
    }

    pub fn set_cloud_sync_enabled(&self, enabled: bool) {
        self.cloud_sync_enabled.store(enabled, Ordering::SeqCst);
    }

    pub fn sync_cloud_enabled_flag(&self, settings: &AppSettings) {
        let enabled = settings.onedrive_auto_sync.unwrap_or(false)
            && settings
                .onedrive_custom_path
                .as_deref()
                .is_some_and(|p| !p.trim().is_empty());
        self.set_cloud_sync_enabled(enabled);
    }

    pub fn sync_window_prefs_from_settings(&self, settings: &AppSettings, clear_bg_cache: bool) {
        let next_mode = match settings.theme_mode.as_str() {
            "dark" => "dark",
            "light" => "light",
            _ => "system",
        };
        let next_backdrop = match settings.window_backdrop.as_deref() {
            Some("acrylic") => Some("acrylic".to_string()),
            Some("mica") => Some("mica".to_string()),
            Some("none") => None,
            _ => Some("acrylic".to_string()),
        };
        let next_hc = settings.high_contrast.unwrap_or(false);
        let next_zoom = settings
            .zoom_percent
            .map(|z| z.clamp(80, 150) as u16)
            .unwrap_or(100);
        let next_close = match settings.close_behavior.as_deref() {
            Some("tray") => "tray",
            Some("quit") => "quit",
            _ => "ask",
        };

        let mut changed = false;
        if let Ok(mut prefs) = self.window_prefs.lock() {
            if prefs.theme_mode != next_mode {
                prefs.theme_mode = next_mode.to_string();
                changed = true;
            }
            if prefs.window_backdrop != next_backdrop {
                prefs.window_backdrop = next_backdrop;
                changed = true;
            }
            if prefs.high_contrast != next_hc {
                prefs.high_contrast = next_hc;
                changed = true;
            }
            if prefs.zoom_percent != next_zoom {
                prefs.zoom_percent = next_zoom;
                changed = true;
            }
            if prefs.close_behavior != next_close {
                prefs.close_behavior = next_close.to_string();
                changed = true;
            }
            if clear_bg_cache && prefs.window_bg_hex.is_some() {
                prefs.window_bg_hex = None;
                changed = true;
            }
        }
        if changed {
            self.save_window_prefs();
        }
    }

    pub fn set_pending_ui_intent(&self, intent: PendingUiIntent) {
        if let Ok(mut guard) = self.pending_ui_intent.lock() {
            *guard = Some(intent);
        }
    }

    pub fn take_pending_ui_intent(&self) -> Option<PendingUiIntent> {
        self.pending_ui_intent
            .lock()
            .ok()
            .and_then(|mut g| g.take())
    }

    /// Graceful shutdown sequence (idempotent): flushes pending cloud backup ONLY if data changed
    /// AND cloud sync is enabled, then runs SQLite `PRAGMA optimize` and truncates the WAL file.
    pub fn prepare_for_shutdown(&self) {
        self.mark_quitting();
        self.reminders.notify_changed();
        self.trash_notify.notify_one();
        if self.shutdown_completed.swap(true, Ordering::SeqCst) {
            return;
        }
        if self.cloud_sync_enabled.load(Ordering::SeqCst)
            && self.cloud_sync_dirty.swap(false, Ordering::SeqCst)
        {
            self.cloud_sync.flush_auto_sync_if_enabled();
        }
        self.db.optimize_and_checkpoint_on_shutdown();
    }

    pub fn save_window_prefs(&self) {
        let Ok(mut prefs) = self.window_prefs.lock() else {
            return;
        };
        let (quick_enabled, quick_key) = self.shortcuts.snapshot();
        prefs.global_quick_add = quick_enabled;
        prefs.global_quick_add_key = quick_key;
        let Ok(json) = serde_json::to_string(&*prefs) else {
            return;
        };
        drop(prefs);

        if let Ok(mut last_saved) = self.last_saved_prefs_json.lock() {
            if last_saved.as_deref() == Some(json.as_str()) {
                return;
            }
            let _ = fs::create_dir_all(&self.data_dir);
            if crate::fs_util::atomic_write_str(&self.data_dir.join("window-prefs.json"), &json)
                .is_ok()
            {
                *last_saved = Some(json);
            }
        }
    }

    pub fn schedule_cloud_auto_sync(&self) {
        if !self.cloud_sync_enabled.load(Ordering::SeqCst) {
            return;
        }
        self.cloud_sync_dirty.store(true, Ordering::SeqCst);
        let seq = self.auto_sync_seq.fetch_add(1, Ordering::SeqCst) + 1;
        let seq_ref = Arc::clone(&self.auto_sync_seq);
        let dirty_ref = Arc::clone(&self.cloud_sync_dirty);
        let cloud = Arc::clone(&self.cloud_sync);
        tauri::async_runtime::spawn(async move {
            // Coalesce burst edits for 2.5s to minimize SSD/OneDrive write amplification;
            // graceful shutdown still flushes immediately if dirty.
            tokio::time::sleep(Duration::from_millis(2500)).await;
            if seq_ref.load(Ordering::SeqCst) == seq && dirty_ref.swap(false, Ordering::SeqCst) {
                let _ = tokio::task::spawn_blocking(move || {
                    cloud.flush_auto_sync_if_enabled();
                })
                .await;
            }
        });
    }

    pub fn sync_windows_jumplist_if_changed(&self, icon_path: Option<&Path>, labels: &TrayLabels) {
        let icon_str = icon_path
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let sig = format!(
            "{icon_str}|{}|{}|{}",
            labels.new_task_label,
            labels.today_label.as_deref().unwrap_or(""),
            labels.important_label.as_deref().unwrap_or("")
        );
        if let Ok(mut last_sig) = self.last_jumplist_sig.lock() {
            if last_sig.as_deref() == Some(sig.as_str()) {
                return;
            }
            *last_sig = Some(sig.clone());
        }
        if let Ok(mut prefs) = self.window_prefs.lock()
            && prefs.last_jumplist_sig.as_deref() != Some(sig.as_str())
        {
            prefs.last_jumplist_sig = Some(sig);
            drop(prefs);
            self.save_window_prefs();
        }
        shell_win::update_windows_jump_list(icon_path, labels);
    }

    pub fn update_tray_and_jumplist(&self, app: &AppHandle, labels: TrayLabels) {
        let mut labels_changed = true;
        if let Ok(mut guard) = self.tray_labels.lock() {
            if *guard == labels {
                labels_changed = false;
            } else {
                *guard = labels.clone();
            }
        }
        if let Ok(mut prefs) = self.window_prefs.lock()
            && prefs.tray_labels.as_ref() != Some(&labels)
        {
            prefs.tray_labels = Some(labels.clone());
            drop(prefs);
            self.save_window_prefs();
        }
        if labels_changed
            && let Some(tray) = app.tray_by_id("main-tray")
            && let Ok(menu) = build_tray_menu(app, &labels)
        {
            let _ = tray.set_menu(Some(menu));
        }
        let icon_path = icons::read_saved_active_icon(&self.data_dir)
            .map(|m| PathBuf::from(m.ico_path))
            .filter(|p| p.exists());
        self.sync_windows_jumplist_if_changed(icon_path.as_deref(), &labels);
    }
}

fn resolve_data_dir() -> PathBuf {
    if let Ok(custom) =
        std::env::var("VELLIUM_TASKS_DATA_DIR").or_else(|_| std::env::var("AGENDAMEA_DATA_DIR"))
    {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(appdata) = std::env::var("APPDATA")
        && !appdata.trim().is_empty()
    {
        return PathBuf::from(appdata).join("vellium-tasks");
    }
    if let Ok(home) = std::env::var("HOME")
        && !home.trim().is_empty()
    {
        return PathBuf::from(home).join(".config").join("vellium-tasks");
    }
    PathBuf::from("data")
}

fn resolve_legacy_data_dir() -> Option<PathBuf> {
    if std::env::var("VELLIUM_TASKS_DATA_DIR").is_ok()
        || std::env::var("AGENDAMEA_DATA_DIR").is_ok()
    {
        return None;
    }
    if let Ok(appdata) = std::env::var("APPDATA")
        && !appdata.trim().is_empty()
    {
        return Some(PathBuf::from(appdata).join("agendamea"));
    }
    if let Ok(home) = std::env::var("HOME")
        && !home.trim().is_empty()
    {
        return Some(PathBuf::from(home).join(".config").join("agendamea"));
    }
    None
}

/// Safe atomic one-time migration from legacy `%APPDATA%\agendamea` to `%APPDATA%\vellium-tasks`.
/// Copies SQLite DB (+ WAL/SHM if present), verifies `PRAGMA quick_check == "ok"`, atomically
/// promotes `vellium-tasks.db`, copies `window-prefs.json`, and NEVER deletes the legacy folder.
pub fn migrate_legacy_data_dir_if_needed(legacy_dir: &Path, target_dir: &Path) {
    let marker = target_dir.join("migration-v2-complete.marker");
    let target_db = target_dir.join("vellium-tasks.db");
    if marker.exists() || target_db.exists() {
        return;
    }
    let legacy_db = legacy_dir.join("agendamea.db");
    if !legacy_db.is_file() {
        return;
    }
    if fs::create_dir_all(target_dir).is_err() {
        return;
    }

    let tmp_db = target_dir.join("vellium-tasks.db.migrating");
    let _ = fs::remove_file(&tmp_db);
    let _ = fs::remove_file(target_dir.join("vellium-tasks.db.migrating-wal"));
    let _ = fs::remove_file(target_dir.join("vellium-tasks.db.migrating-shm"));

    if fs::copy(&legacy_db, &tmp_db).is_err() {
        return;
    }
    for suffix in ["-wal", "-shm"] {
        let src_sidecar = legacy_dir.join(format!("agendamea.db{suffix}"));
        if src_sidecar.is_file() {
            let _ = fs::copy(
                &src_sidecar,
                target_dir.join(format!("vellium-tasks.db.migrating{suffix}")),
            );
        }
    }

    // Fold any WAL frames into the copied SQLite file and verify integrity before atomic promote
    let integrity_ok = (|| -> bool {
        let Ok(conn) = rusqlite::Connection::open(&tmp_db) else {
            return false;
        };
        let _ =
            conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE;");
        conn.query_row("PRAGMA quick_check;", [], |r| r.get::<_, String>(0))
            .is_ok_and(|res| res.eq_ignore_ascii_case("ok"))
    })();

    let _ = fs::remove_file(target_dir.join("vellium-tasks.db.migrating-wal"));
    let _ = fs::remove_file(target_dir.join("vellium-tasks.db.migrating-shm"));

    if !integrity_ok {
        let _ = fs::remove_file(&tmp_db);
        return;
    }

    if fs::rename(&tmp_db, &target_db).is_err() {
        let _ = fs::remove_file(&tmp_db);
        return;
    }

    let legacy_prefs = legacy_dir.join("window-prefs.json");
    let target_prefs = target_dir.join("window-prefs.json");
    if legacy_prefs.is_file() && !target_prefs.exists() {
        let _ = fs::copy(&legacy_prefs, &target_prefs);
    }
    let _ = fs::write(&marker, "migrated-from-agendamea\n");
}

fn read_window_prefs(data_dir: &Path) -> (WindowPrefs, Option<String>) {
    let path = data_dir.join("window-prefs.json");
    let Ok(raw) = fs::read_to_string(path) else {
        return (WindowPrefs::default(), None);
    };
    let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return (WindowPrefs::default(), None);
    };
    let close_behavior = match val.get("closeBehavior").and_then(|v| v.as_str()) {
        Some("tray") => "tray",
        Some("quit") => "quit",
        _ => "ask",
    };
    let theme_mode = match val.get("themeMode").and_then(|v| v.as_str()) {
        Some("dark") => "dark",
        Some("light") => "light",
        _ => "system",
    };
    let quick_key = val
        .get("globalQuickAddKey")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(shortcuts::DEFAULT_QUICK_ADD_KEY);
    let tray_labels = val
        .get("trayLabels")
        .cloned()
        .and_then(|v| serde_json::from_value::<TrayLabels>(v).ok());
    let last_jumplist_sig = val
        .get("lastJumplistSig")
        .and_then(|v| v.as_str())
        .map(ToString::to_string);
    let window_bg_hex = val
        .get("windowBgHex")
        .and_then(|v| v.as_str())
        .filter(|s| {
            s.len() == 7
                && s.starts_with('#')
                && s.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
        })
        .map(ToString::to_string);
    let window_backdrop = match val.get("windowBackdrop").and_then(|v| v.as_str()) {
        Some("acrylic") => Some("acrylic".to_string()),
        Some("mica") => Some("mica".to_string()),
        _ => None,
    };

    let parsed = WindowPrefs {
        close_behavior: close_behavior.to_string(),
        theme_mode: theme_mode.to_string(),
        launch_at_startup: val
            .get("launchAtStartup")
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        launch_minimized_to_tray: val
            .get("launchMinimizedToTray")
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        global_quick_add: val
            .get("globalQuickAdd")
            .and_then(|v| v.as_bool())
            .unwrap_or(true),
        global_quick_add_key: quick_key.to_string(),
        tray_labels,
        last_jumplist_sig,
        window_bg_hex,
        window_backdrop,
        high_contrast: val
            .get("highContrast")
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
        zoom_percent: val
            .get("zoomPercent")
            .and_then(|v| v.as_u64())
            .map(|z| (z as u16).clamp(80, 150))
            .unwrap_or(100),
    };
    let canonical = serde_json::to_string(&parsed).ok();
    let saved_match = if canonical.as_deref() == Some(raw.trim()) {
        canonical
    } else {
        Some(raw)
    };
    (parsed, saved_match)
}

fn consume_installer_language_marker(data_dir: &Path) -> Option<String> {
    let marker = data_dir.join("installer-language.txt");
    if !marker.exists() {
        return None;
    }
    let content = fs::read_to_string(&marker).ok()?;
    let _ = fs::remove_file(&marker);
    let cleaned = content.trim_start_matches('\u{FEFF}').trim().to_string();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn build_tray_menu(
    app: &AppHandle,
    labels: &TrayLabels,
) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let open = MenuItemBuilder::with_id("tray-open", &labels.open_label).build(app)?;
    let new_task = MenuItemBuilder::with_id("tray-new-task", &labels.new_task_label).build(app)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItemBuilder::with_id("tray-quit", &labels.quit_label).build(app)?;
    MenuBuilder::new(app)
        .items(&[&open, &new_task, &sep, &quit])
        .build()
}

fn dispatch_cli_args(app: &AppHandle, args: &[String]) {
    let mut handled = false;
    for arg in args {
        if arg == "--jump-quick-add" {
            shell_win::show_main_window_with_intent(app, Some(PendingUiIntent::FocusQuickAdd));
            handled = true;
        } else if let Some(view) = arg.strip_prefix("--jump-view=")
            && matches!(view, "all" | "today" | "important" | "completed")
        {
            shell_win::show_main_window_with_intent(
                app,
                Some(PendingUiIntent::NavigateSmartView {
                    view: view.to_string(),
                }),
            );
            handled = true;
        }
    }
    if !handled {
        shell_win::show_and_focus_main_window(app);
    }
}

fn build_initialization_script(
    db: &AppDatabase,
    app_lock: &AppLockService,
    is_store: bool,
) -> String {
    let lock_json = serde_json::to_string(&app_lock.get_status()).unwrap_or_else(|_| "null".into());
    let initial_lang = db
        .read_raw_setting("language")
        .ok()
        .flatten()
        .filter(|l| crate::db::settings::is_valid_language_code(l));
    let lang_json = serde_json::to_string(&initial_lang).unwrap_or_else(|_| "null".into());
    format!(
        "window.__AGENDAMEA_INITIAL_LOCK__ = {lock_json}; \
         window.__AGENDAMEA_INITIAL_LANG__ = {lang_json}; \
         window.__AGENDAMEA_WINDOWS_STORE__ = {};",
        if is_store { "true" } else { "false" }
    )
}

pub fn parse_bg_color(bg_hex: Option<&str>, theme_mode: &str) -> Color {
    if let Some(hex) = bg_hex {
        let clean = hex.trim().trim_start_matches('#');
        if clean.len() == 6
            && clean.bytes().all(|b| b.is_ascii_hexdigit())
            && let (Ok(r), Ok(g), Ok(b)) = (
                u8::from_str_radix(&clean[0..2], 16),
                u8::from_str_radix(&clean[2..4], 16),
                u8::from_str_radix(&clean[4..6], 16),
            )
        {
            return Color(r, g, b, 255);
        }
    }
    let is_light = match theme_mode {
        "light" => true,
        "dark" => false,
        _ => !shell_win::detect_os_dark_mode(),
    };
    if is_light {
        Color(255, 255, 255, 255)
    } else {
        Color(0, 0, 0, 255)
    }
}

/// Creates (or returns) the main WebView2 window on demand.
/// In `--tray` startup or after 30s deep tray reclamation this is deferred until the user reopens
/// the app, keeping tray RAM at ~3.5 MB private (~16 MB WS). Reopening matches the active theme
/// background color and reveals on the first painted React frame (zero white/black flash).
pub fn ensure_main_window(app: &AppHandle, show_immediately: bool) -> tauri::Result<WebviewWindow> {
    if let Some(existing) = app.get_webview_window("main") {
        if show_immediately {
            shell_win::show_and_focus_main_window(app);
        }
        return Ok(existing);
    }

    let is_store = shell_win::is_windows_store_runtime();
    let (
        init_script,
        theme_mode,
        bg_hex,
        window_backdrop,
        high_contrast,
        zoom_percent,
        data_dir,
        initial_epoch,
    ) = if let Some(st) = app.try_state::<AppState>() {
        st.reset_window_revealed();
        let script = build_initialization_script(&st.db, &st.app_lock, is_store);
        let epoch = st.suspend_epoch.load(Ordering::SeqCst);
        let (theme, bg, backdrop, hc, zoom) = st
            .window_prefs
            .lock()
            .map(|p| {
                (
                    p.theme_mode.clone(),
                    p.window_bg_hex.clone(),
                    p.window_backdrop.clone(),
                    p.high_contrast,
                    p.zoom_percent.clamp(80, 150),
                )
            })
            .unwrap_or_else(|_| ("system".to_string(), None, None, false, 100));
        (
            script,
            theme,
            bg,
            backdrop,
            hc,
            zoom,
            st.data_dir.clone(),
            epoch,
        )
    } else {
        (
            format!(
                "window.__AGENDAMEA_INITIAL_LOCK__ = null; window.__AGENDAMEA_INITIAL_LANG__ = null; window.__AGENDAMEA_WINDOWS_STORE__ = {};",
                if is_store { "true" } else { "false" }
            ),
            "system".to_string(),
            None,
            None,
            false,
            100,
            resolve_data_dir(),
            0,
        )
    };

    let fallback_bg_color = parse_bg_color(bg_hex.as_deref(), &theme_mode);
    let wants_backdrop = !high_contrast
        && matches!(window_backdrop.as_deref(), Some("acrylic" | "mica"))
        && shell_win::is_windows_transparency_enabled();
    let initial_bg_color = if wants_backdrop {
        Color(0, 0, 0, 0)
    } else {
        fallback_bg_color
    };

    let mut win_builder =
        WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
            .title("Vellium Tasks")
            .inner_size(1280.0, 820.0)
            .min_inner_size(640.0, 520.0)
            .center()
            .resizable(true)
            .maximizable(true)
            .minimizable(true)
            .closable(true)
            .decorations(false)
            .shadow(true)
            .visible(false)
            .background_color(initial_bg_color)
            .initialization_script(&init_script)
            .on_navigation(|url| {
                let scheme = url.scheme();
                if scheme == "tauri"
                    || scheme == "about"
                    || (url.host_str() == Some("tauri.localhost"))
                    || (cfg!(debug_assertions)
                        && matches!(url.host_str(), Some("127.0.0.1" | "localhost")))
                {
                    return true;
                }
                let raw = url.as_str();
                if security::allowlist::is_allowed_external_url(raw) {
                    let _ = shell_win::open_external_url(raw);
                }
                false
            });

    if theme_mode == "dark" {
        win_builder = win_builder.theme(Some(Theme::Dark));
    } else if theme_mode == "light" {
        win_builder = win_builder.theme(Some(Theme::Light));
    }

    #[cfg(windows)]
    {
        // Preserve Wry default disabled features while suppressing Edge/Chromium telemetry,
        // crashpad uploads, extensions CRX cache, variations networking, and idle disk writes.
        win_builder = win_builder.additional_browser_args(
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,ElasticOverscroll,OverscrollHistoryNavigation,msEdgeOverscroll \
             --disable-background-networking \
             --disable-component-update \
             --disable-sync \
             --disable-default-apps \
             --disable-extensions \
             --disable-metrics \
             --disable-metrics-reporting \
             --disable-crash-reporter \
             --disable-domain-reliability \
             --disable-client-side-phishing-detection \
             --no-pings",
        );
    }

    let main_win = win_builder.build()?;
    shell_win::install_frameless_window_subclass(&main_win);
    shell_win::configure_webview2_desktop_ux(&main_win);
    if zoom_percent != 100 {
        let _ = main_win.set_zoom((zoom_percent as f64) / 100.0);
    }

    let effective_dark = match theme_mode.as_str() {
        "dark" => true,
        "light" => false,
        _ => shell_win::detect_os_dark_mode(),
    };
    // VA-04: Always run apply_window_backdrop on startup (including Opaque & High Contrast)
    // so Windows 11 rounded corners, immersive dark frame, and frameless drop shadow apply from frame 0.
    let effective_backdrop = if high_contrast {
        "none"
    } else {
        window_backdrop.as_deref().unwrap_or("none")
    };
    let _ = shell_win::apply_window_backdrop(
        &main_win,
        effective_backdrop,
        effective_dark,
        fallback_bg_color,
    );

    let saved_icon = icons::read_saved_active_icon(&data_dir);
    if let Some(ref meta) = saved_icon {
        let rgba = icons::render_agendamea_rgba(
            64,
            &meta.bg,
            &meta.fg,
            meta.gradient.as_ref(),
            meta.border.as_deref(),
        );
        let _ = main_win.set_icon(tauri::image::Image::new_owned(rgba, 64, 64));
    } else if let Some(default_icon) = app.default_window_icon() {
        let _ = main_win.set_icon(default_icon.clone());
    }
    let saved_ico_path = saved_icon
        .as_ref()
        .map(|m| PathBuf::from(&m.ico_path))
        .filter(|p| p.exists());
    shell_win::apply_window_taskbar_icon_and_identity(&main_win, saved_ico_path.as_deref());

    let win_handle = main_win.clone();
    let event_app = app.clone();
    let last_maximized = Arc::new(AtomicBool::new(false));
    let last_minimized = Arc::new(AtomicBool::new(false));
    main_win.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            let Some(st) = event_app.try_state::<AppState>() else {
                return;
            };
            if st.is_quitting() {
                st.prepare_for_shutdown();
                return;
            }
            let close_behavior = st
                .window_prefs
                .lock()
                .map(|p| p.close_behavior.clone())
                .unwrap_or_else(|_| "ask".to_string());
            if close_behavior == "quit" {
                st.prepare_for_shutdown();
                return;
            }
            api.prevent_close();
            if close_behavior == "tray" {
                shell_win::hide_main_window_to_tray(&event_app);
            } else {
                shell_win::show_and_focus_main_window(&event_app);
                let _ = event_app.emit("window:close-requested", ());
            }
        }
        WindowEvent::Focused(true) => {
            // Ensure foreground interaction NEVER runs under EcoQoS throttling
            shell_win::set_process_eco_qos(false);
        }
        WindowEvent::Resized(_) => {
            let is_max = win_handle.is_maximized().unwrap_or(false)
                || win_handle.is_fullscreen().unwrap_or(false);
            if last_maximized.swap(is_max, Ordering::SeqCst) != is_max {
                shell_win::sync_frameless_corners_for_maximized(&win_handle, is_max);
                let _ = event_app.emit("window:maximized-changed", is_max);
            }
            let is_min = win_handle.is_minimized().unwrap_or(false);
            let was_min = last_minimized.swap(is_min, Ordering::SeqCst);
            if is_min && !was_min {
                let _ = event_app.emit("window:hidden-or-minimized", ());
            }
        }
        WindowEvent::Destroyed => {
            shell_win::clear_window_taskbar_properties(&win_handle);
        }
        _ => {}
    });

    if show_immediately {
        shell_win::set_process_eco_qos(false);
        // Zero-flash reveal: wait for frontend `cmd_window_ready` (first painted React frame,
        // typically ~150-250ms), with a guaranteed 450ms safety fallback so the window always shows.
        let app_for_reveal = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(450)).await;
            if let Some(st) = app_for_reveal.try_state::<AppState>()
                && !st.is_quitting()
                && st.suspend_epoch.load(Ordering::SeqCst) == initial_epoch
                && st.mark_window_revealed()
                && let Some(win) = app_for_reveal.get_webview_window("main")
            {
                let _ = win.show();
                let _ = win.set_focus();
            }
        });
    }

    Ok(main_win)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    shell_win::set_app_user_model_id();

    let data_dir = resolve_data_dir();
    if let Some(legacy_dir) = resolve_legacy_data_dir() {
        migrate_legacy_data_dir_if_needed(&legacy_dir, &data_dir);
    }
    let _ = fs::create_dir_all(&data_dir);
    let installer_locale = consume_installer_language_marker(&data_dir);
    let env_initial_locale = std::env::var("VELLIUM_TASKS_INITIAL_LOCALE")
        .or_else(|_| std::env::var("AGENDAMEA_INITIAL_LOCALE"))
        .ok();
    let os_locale = shell_win::detect_os_locale();
    let initial_locale_hint = env_initial_locale.as_deref().unwrap_or(os_locale.as_str());

    let db_path = data_dir.join("vellium-tasks.db");
    let db = Arc::new(
        AppDatabase::open(
            db_path,
            Some(initial_locale_hint),
            installer_locale.as_deref(),
        )
        .expect("Failed to initialize Vellium Tasks SQLite database"),
    );

    let app_lock = Arc::new(AppLockService::new(Arc::clone(&db)));
    let cloud_sync = Arc::new(CloudSyncService::new(Arc::clone(&db), data_dir.clone()));
    let reminders = Arc::new(ReminderScheduler::new(&db));
    let (prefs, saved_prefs_json) = read_window_prefs(&data_dir);
    let initial_tray_labels = prefs.tray_labels.clone().unwrap_or_default();
    let initial_jumplist_sig = prefs.last_jumplist_sig.clone();
    let saved_active_icon = icons::read_saved_active_icon(&data_dir);
    let saved_icon_hash = saved_active_icon.as_ref().map(|m| m.hash.clone());
    let initial_cloud_enabled = db
        .read_raw_setting("onedriveAutoSync")
        .ok()
        .flatten()
        .is_some_and(|v| matches!(v.as_str(), "1" | "true"))
        && db
            .read_raw_setting("onedriveCustomPath")
            .ok()
            .flatten()
            .is_some_and(|p| !p.trim().is_empty());
    let trash_notify = Arc::new(Notify::new());
    let shortcuts = Arc::new(ShortcutManager::new(
        prefs.global_quick_add,
        prefs.global_quick_add_key.clone(),
    ));
    let updater = Arc::new(UpdaterState::default());

    let relaunch_flag = data_dir.join("relaunch-show.flag");
    let force_show_after_relaunch = relaunch_flag.exists();
    if force_show_after_relaunch {
        let _ = fs::remove_file(&relaunch_flag);
    }
    let start_minimized = !force_show_after_relaunch
        && std::env::args()
            .skip(1)
            .any(|a| a == "--minimized" || a == "--tray" || a == "--hidden");

    let state = AppState {
        db: Arc::clone(&db),
        app_lock: Arc::clone(&app_lock),
        cloud_sync: Arc::clone(&cloud_sync),
        reminders: Arc::clone(&reminders),
        shortcuts: Arc::clone(&shortcuts),
        updater: Arc::clone(&updater),
        data_dir: data_dir.clone(),
        installer_locale: Mutex::new(installer_locale),
        window_prefs: Mutex::new(prefs),
        last_saved_prefs_json: Mutex::new(saved_prefs_json),
        tray_labels: Mutex::new(initial_tray_labels.clone()),
        last_jumplist_sig: Mutex::new(initial_jumplist_sig),
        last_applied_icon_hash: Mutex::new(saved_icon_hash),
        is_quitting: AtomicBool::new(false),
        shutdown_completed: AtomicBool::new(false),
        webview_suspended: Arc::new(AtomicBool::new(false)),
        window_revealed: AtomicBool::new(false),
        suspend_epoch: Arc::new(AtomicU64::new(0)),
        pending_ui_intent: Mutex::new(None),
        auto_sync_seq: Arc::new(AtomicU64::new(0)),
        cloud_sync_dirty: Arc::new(AtomicBool::new(false)),
        cloud_sync_enabled: AtomicBool::new(initial_cloud_enabled),
        trash_notify: Arc::clone(&trash_notify),
        started_at: Instant::now(),
    };

    let app = tauri::Builder::default()
        .manage(state)
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            dispatch_cli_args(app, &args);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(move |app| {
            let handle = app.handle().clone();

            // Build system tray icon + cached localized menu (always active, even in lazy `--tray` mode)
            let tray_menu = build_tray_menu(&handle, &initial_tray_labels)?;
            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .tooltip("Vellium Tasks")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app_handle, event| match event.id().as_ref() {
                    "tray-open" => shell_win::show_and_focus_main_window(app_handle),
                    "tray-new-task" => {
                        shell_win::show_main_window_with_intent(
                            app_handle,
                            Some(PendingUiIntent::FocusQuickAdd),
                        );
                    }
                    "tray-quit" => {
                        if let Some(st) = app_handle.try_state::<AppState>() {
                            st.prepare_for_shutdown();
                        }
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        shell_win::show_and_focus_main_window(tray.app_handle());
                    }
                });

            if let Some(ref saved_icon) = saved_active_icon {
                let tray_rgba = icons::render_agendamea_rgba(
                    32,
                    &saved_icon.bg,
                    &saved_icon.fg,
                    saved_icon.gradient.as_ref(),
                    saved_icon.border.as_deref(),
                );
                tray_builder = tray_builder.icon(tauri::image::Image::new_owned(tray_rgba, 32, 32));
            } else if let Some(default_icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(default_icon);
            }
            let _tray = tray_builder.build(app)?;

            // Register initial global Quick Add shortcut with startup auto-fallback
            if let Some(st) = handle.try_state::<AppState>() {
                st.shortcuts.sync_quick_add(&handle, None, None, true);
            }

            // Lazy First-Window Creation on `--tray`: skip WebView2 entirely until user opens the app!
            if start_minimized {
                shell_win::set_process_eco_qos(true);
            } else {
                ensure_main_window(&handle, true)?;
            }

            // Dispatch initial Jump List args if launched via taskbar Jump List (skip on relaunch)
            if !force_show_after_relaunch {
                let cli_args: Vec<String> = std::env::args().skip(1).collect();
                if cli_args
                    .iter()
                    .any(|a| a == "--jump-quick-add" || a.starts_with("--jump-view="))
                {
                    dispatch_cli_args(&handle, &cli_args);
                }
            }

            // Event-driven Rust reminder scheduler (0 CPU wakeups when no reminders/digest active;
            // delivers native Windows Toasts even while WebView2 is suspended or in `--tray` mode).
            Arc::clone(&reminders).spawn_loop(handle.clone(), Arc::clone(&db), data_dir.clone());

            // Event-driven trash auto-purge: sleeps indefinitely with 0 CPU wakeups whenever
            // `trashAutoPurgeDays == 0` OR trash is empty; exits promptly on app shutdown.
            let db_for_purge = Arc::clone(&db);
            let trash_wake = Arc::clone(&trash_notify);
            let purge_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    if purge_handle
                        .try_state::<AppState>()
                        .is_some_and(|st| st.is_quitting())
                    {
                        break;
                    }
                    let db_clone = Arc::clone(&db_for_purge);
                    let (should_poll_6h, purged_count) = tokio::task::spawn_blocking(move || {
                        let days = db_clone
                            .read_raw_setting("trashAutoPurgeDays")
                            .ok()
                            .flatten()
                            .and_then(|v| v.parse::<i32>().ok())
                            .unwrap_or(0);
                        if days <= 0 || !db_clone.has_trashed_items() {
                            return (false, 0usize);
                        }
                        let (purged_todos, purged_cats) =
                            db_clone.purge_expired_trash(days).unwrap_or((0, 0));
                        (db_clone.has_trashed_items(), purged_todos + purged_cats)
                    })
                    .await
                    .unwrap_or((false, 0));

                    if purged_count > 0 {
                        let _ = purge_handle.emit(
                            "agendamea://data-changed",
                            serde_json::json!({
                                "type": "trash-purged",
                                "count": purged_count,
                            }),
                        );
                    }

                    if purge_handle
                        .try_state::<AppState>()
                        .is_some_and(|st| st.is_quitting())
                    {
                        break;
                    }
                    if should_poll_6h {
                        let _ = tokio::time::timeout(
                            Duration::from_secs(6 * 60 * 60),
                            trash_wake.notified(),
                        )
                        .await;
                    } else {
                        trash_wake.notified().await;
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::cmd_bootstrap,
            commands::cmd_get_settings,
            commands::cmd_update_settings,
            commands::cmd_reset_settings_only,
            commands::cmd_create_category,
            commands::cmd_update_category,
            commands::cmd_delete_category,
            commands::cmd_restore_category,
            commands::cmd_permanent_delete_category,
            commands::cmd_reorder_categories,
            commands::cmd_create_todo,
            commands::cmd_update_todo,
            commands::cmd_delete_todo,
            commands::cmd_restore_todo,
            commands::cmd_permanent_delete_todo,
            commands::cmd_clear_completed,
            commands::cmd_reorder_todos,
            commands::cmd_empty_trash,
            commands::cmd_restore_all_trash,
            commands::cmd_create_subtask,
            commands::cmd_update_subtask,
            commands::cmd_delete_subtask,
            commands::cmd_export_backup,
            commands::cmd_import_backup,
            commands::cmd_reset_all_data,
            commands::cmd_get_system_info,
            commands::cmd_write_crash_report,
            commands::cmd_app_lock_status,
            commands::cmd_app_lock_now,
            commands::cmd_app_lock_verify,
            commands::cmd_app_lock_recover,
            commands::cmd_app_lock_setup,
            commands::cmd_app_lock_change,
            commands::cmd_app_lock_disable,
            commands::cmd_app_lock_update_config,
            commands::cmd_cloud_status,
            commands::cmd_cloud_connect,
            commands::cmd_cloud_disconnect,
            commands::cmd_cloud_sync_push,
            commands::cmd_cloud_sync_pull,
            commands::cmd_cloud_list_backups,
            commands::cmd_cloud_restore_file,
            commands::cmd_cloud_pick_folder,
            commands::cmd_cloud_open_folder,
            commands::cmd_window_ready,
            commands::cmd_window_minimize,
            commands::cmd_window_toggle_maximize,
            commands::cmd_window_is_maximized,
            commands::cmd_window_close,
            commands::cmd_set_close_behavior,
            commands::cmd_perform_close_action,
            commands::cmd_set_launch_at_startup,
            commands::cmd_set_global_quick_add,
            commands::cmd_set_global_quick_add_key,
            commands::cmd_get_shortcut_status,
            commands::cmd_auto_resolve_shortcuts,
            commands::cmd_show_desktop_notification,
            commands::cmd_take_pending_reminders,
            commands::cmd_clear_sent_reminders,
            commands::cmd_take_pending_intent,
            commands::cmd_get_diagnostics,
            commands::cmd_open_data_folder,
            commands::cmd_open_logs_folder,
            commands::cmd_open_external_url,
            commands::cmd_update_tray_labels,
            commands::cmd_apply_app_icon,
            commands::cmd_set_zoom_factor,
            commands::cmd_set_window_theme_mode,
            commands::cmd_get_initial_locale,
            commands::cmd_relaunch,
            commands::cmd_updater_check,
            commands::cmd_updater_download_and_install,
            commands::cmd_updater_cancel_download,
            commands::cmd_updater_quit_and_install,
            commands::cmd_nlp_parse_task,
            commands::cmd_nlp_spellcheck_text,
            commands::cmd_nlp_spellcheck_batch,
            commands::cmd_dictation_status,
            commands::cmd_dictation_launch,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Vellium Tasks Tauri application");

    app.run(|app_handle, event| match event {
        RunEvent::ExitRequested { api, .. } => {
            if let Some(st) = app_handle.try_state::<AppState>()
                && !st.is_quitting()
            {
                // Keep Rust core resident in system tray even when 0 WebView2 windows exist
                // (`--tray` silent startup OR post-30s deep tray memory reclamation).
                api.prevent_exit();
            }
        }
        RunEvent::Exit => {
            if let Some(st) = app_handle.try_state::<AppState>() {
                st.prepare_for_shutdown();
            }
        }
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_bg_color_rejects_non_ascii_7_byte_utf8_without_panicking() {
        // "#ğğğ" is 7 bytes (1 + 2 + 2 + 2) where byte index 3 falls inside a multi-byte char!
        let c = parse_bg_color(Some("#ğğğ"), "dark");
        assert_eq!(c, tauri::webview::Color(0, 0, 0, 255));

        let c_light = parse_bg_color(Some("#ğğğ"), "light");
        assert_eq!(c_light, tauri::webview::Color(255, 255, 255, 255));

        let valid = parse_bg_color(Some("#1a2b3c"), "dark");
        assert_eq!(valid, tauri::webview::Color(0x1a, 0x2b, 0x3c, 255));
    }

    #[test]
    fn migrates_legacy_agendamea_data_dir_atomically_without_data_loss() {
        let tmp = tempfile::tempdir().unwrap();
        let legacy = tmp.path().join("agendamea");
        let target = tmp.path().join("vellium-tasks");
        fs::create_dir_all(&legacy).unwrap();

        // Populate legacy DB with a real task & preferences file
        let legacy_db_path = legacy.join("agendamea.db");
        {
            let legacy_db = AppDatabase::open(legacy_db_path.clone(), Some("tr"), None).unwrap();
            let _ = legacy_db
                .create_todo(crate::models::CreateTodoInput {
                    id: Some("legacy-1".to_string()),
                    title: "Legacy preserved task".to_string(),
                    notes: Some("Must survive migration".to_string()),
                    completed: None,
                    important: Some(true),
                    pinned: None,
                    priority: Some("high".to_string()),
                    start_date: None,
                    due_date: Some("2026-12-25".to_string()),
                    due_time: Some("14:30".to_string()),
                    tags: Some(vec!["legacy".to_string()]),
                    category_id: None,
                    subtasks: None,
                })
                .unwrap();
        }
        fs::write(legacy.join("window-prefs.json"), "{\"themeMode\":\"dark\"}").unwrap();

        migrate_legacy_data_dir_if_needed(&legacy, &target);

        assert!(target.join("vellium-tasks.db").is_file());
        assert!(target.join("migration-v2-complete.marker").is_file());
        assert!(target.join("window-prefs.json").is_file());
        // Legacy directory MUST remain intact for safe rollback
        assert!(legacy_db_path.is_file());

        let migrated_db =
            AppDatabase::open(target.join("vellium-tasks.db"), Some("en"), None).unwrap();
        let boot = migrated_db.get_bootstrap().unwrap();
        assert_eq!(boot.todos.len(), 1);
        assert_eq!(boot.todos[0].title, "Legacy preserved task");
        assert_eq!(boot.todos[0].due_time.as_deref(), Some("14:30"));
        assert_eq!(boot.settings.language, "tr");
    }
}
