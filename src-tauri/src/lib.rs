pub mod cloud_sync;
pub mod commands;
pub mod db;
pub mod diagnostics;
pub mod error;
pub mod icons;
pub mod models;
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
use tauri::{
    AppHandle, Emitter, Manager, RunEvent, Theme, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};

use crate::cloud_sync::CloudSyncService;
use crate::db::AppDatabase;
use crate::models::{PendingUiIntent, TrayLabels, WindowPrefs};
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
    pub installer_locale: Option<String>,
    pub window_prefs: Mutex<WindowPrefs>,
    pub last_saved_prefs_json: Mutex<Option<String>>,
    pub tray_labels: Mutex<TrayLabels>,
    pub last_jumplist_sig: Mutex<Option<String>>,
    pub last_applied_icon_hash: Mutex<Option<String>>,
    pub is_quitting: AtomicBool,
    pub webview_suspended: Arc<AtomicBool>,
    pub suspend_epoch: Arc<AtomicU64>,
    pub pending_ui_intent: Mutex<Option<PendingUiIntent>>,
    pub auto_sync_seq: Arc<AtomicU64>,
    pub cloud_sync_dirty: Arc<AtomicBool>,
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

    /// Graceful shutdown sequence: flushes pending cloud backup ONLY if data changed in this session,
    /// then runs SQLite `PRAGMA optimize` and truncates the WAL file.
    pub fn prepare_for_shutdown(&self) {
        self.mark_quitting();
        if self.cloud_sync_dirty.swap(false, Ordering::SeqCst) {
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
            if fs::write(self.data_dir.join("window-prefs.json"), &json).is_ok() {
                *last_saved = Some(json);
            }
        }
    }

    pub fn schedule_cloud_auto_sync(&self) {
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
            *last_sig = Some(sig);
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
    if let Ok(custom) = std::env::var("AGENDAMEA_DATA_DIR") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    // Preserve exact Electron userData path: %APPDATA%\agendamea for zero-migration data continuity!
    if let Ok(appdata) = std::env::var("APPDATA")
        && !appdata.trim().is_empty()
    {
        return PathBuf::from(appdata).join("agendamea");
    }
    if let Ok(home) = std::env::var("HOME")
        && !home.trim().is_empty()
    {
        return PathBuf::from(home).join(".config").join("agendamea");
    }
    PathBuf::from("data")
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

fn build_initialization_script(app_lock: &AppLockService, is_store: bool) -> String {
    let lock_json = serde_json::to_string(&app_lock.get_status()).unwrap_or_else(|_| "null".into());
    format!(
        "window.__AGENDAMEA_INITIAL_LOCK__ = {lock_json}; window.__AGENDAMEA_WINDOWS_STORE__ = {};",
        if is_store { "true" } else { "false" }
    )
}

/// Creates (or returns) the main WebView2 window on demand.
/// In `--tray` silent startup mode this is deferred until the user actually opens the window,
/// keeping background memory strictly limited to the single native Rust process (~8 MB private RAM).
pub fn ensure_main_window(app: &AppHandle, show_immediately: bool) -> tauri::Result<WebviewWindow> {
    if let Some(existing) = app.get_webview_window("main") {
        if show_immediately {
            let _ = existing.unminimize();
            let _ = existing.show();
            let _ = existing.set_focus();
        }
        return Ok(existing);
    }

    let is_store = shell_win::is_windows_store_runtime();
    let (init_script, theme_mode, data_dir) = if let Some(st) = app.try_state::<AppState>() {
        let script = build_initialization_script(&st.app_lock, is_store);
        let theme = st
            .window_prefs
            .lock()
            .map(|p| p.theme_mode.clone())
            .unwrap_or_else(|_| "system".to_string());
        (script, theme, st.data_dir.clone())
    } else {
        (
            format!(
                "window.__AGENDAMEA_INITIAL_LOCK__ = null; window.__AGENDAMEA_WINDOWS_STORE__ = {};",
                if is_store { "true" } else { "false" }
            ),
            "system".to_string(),
            resolve_data_dir(),
        )
    };

    let mut win_builder =
        WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
            .title("Agendamea")
            .inner_size(1280.0, 820.0)
            .min_inner_size(860.0, 580.0)
            .center()
            .resizable(true)
            .maximizable(true)
            .minimizable(true)
            .closable(true)
            .decorations(false)
            .shadow(true)
            .visible(false)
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
        // Preserve Wry default disabled features while stopping Chromium background networking,
        // component updater checks, profile sync, and idle disk writes.
        win_builder = win_builder.additional_browser_args(
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
             --disable-background-networking \
             --disable-component-update \
             --disable-sync \
             --disable-default-apps \
             --no-pings",
        );
    }

    let main_win = win_builder.build()?;

    if let Some(saved_icon) = icons::read_saved_active_icon(&data_dir) {
        let rgba = icons::render_agendamea_rgba(
            64,
            &saved_icon.bg,
            &saved_icon.fg,
            saved_icon.gradient.as_ref(),
        );
        let _ = main_win.set_icon(tauri::image::Image::new_owned(rgba, 64, 64));
    }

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
                let _ = event_app.emit("window:maximized-changed", is_max);
            }
            let is_min = win_handle.is_minimized().unwrap_or(false);
            let was_min = last_minimized.swap(is_min, Ordering::SeqCst);
            if is_min && !was_min {
                let _ = event_app.emit("window:hidden-or-minimized", ());
            }
        }
        _ => {}
    });

    if show_immediately {
        shell_win::set_process_eco_qos(false);
        let _ = main_win.show();
        let _ = main_win.set_focus();
    }

    Ok(main_win)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    shell_win::set_app_user_model_id();

    let data_dir = resolve_data_dir();
    let _ = fs::create_dir_all(&data_dir);
    let installer_locale = consume_installer_language_marker(&data_dir);
    let env_initial_locale = std::env::var("AGENDAMEA_INITIAL_LOCALE").ok();
    let os_locale = shell_win::detect_os_locale();
    let initial_locale_hint = env_initial_locale.as_deref().unwrap_or(os_locale.as_str());

    let db_path = data_dir.join("agendamea.db");
    let db = Arc::new(
        AppDatabase::open(
            db_path,
            Some(initial_locale_hint),
            installer_locale.as_deref(),
        )
        .expect("Failed to initialize Agendamea SQLite database"),
    );

    let app_lock = Arc::new(AppLockService::new(Arc::clone(&db)));
    let cloud_sync = Arc::new(CloudSyncService::new(Arc::clone(&db), data_dir.clone()));
    let reminders = Arc::new(ReminderScheduler::new(&db));
    let (prefs, saved_prefs_json) = read_window_prefs(&data_dir);
    let initial_tray_labels = prefs.tray_labels.clone().unwrap_or_default();
    let saved_icon_hash = icons::read_saved_active_icon(&data_dir).map(|m| m.hash);
    let shortcuts = Arc::new(ShortcutManager::new(
        prefs.global_quick_add,
        prefs.global_quick_add_key.clone(),
    ));
    let updater = Arc::new(UpdaterState::default());

    let start_minimized = std::env::args()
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
        installer_locale,
        window_prefs: Mutex::new(prefs),
        last_saved_prefs_json: Mutex::new(saved_prefs_json),
        tray_labels: Mutex::new(initial_tray_labels.clone()),
        last_jumplist_sig: Mutex::new(None),
        last_applied_icon_hash: Mutex::new(saved_icon_hash),
        is_quitting: AtomicBool::new(false),
        webview_suspended: Arc::new(AtomicBool::new(false)),
        suspend_epoch: Arc::new(AtomicU64::new(0)),
        pending_ui_intent: Mutex::new(None),
        auto_sync_seq: Arc::new(AtomicU64::new(0)),
        cloud_sync_dirty: Arc::new(AtomicBool::new(false)),
        started_at: Instant::now(),
    };

    diagnostics::append_log_line(&data_dir, "info", "Agendamea Tauri v2 Rust core starting");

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
                .tooltip("Agendamea")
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

            if let Some(saved_icon) = icons::read_saved_active_icon(&data_dir) {
                let tray_rgba = icons::render_agendamea_rgba(
                    32,
                    &saved_icon.bg,
                    &saved_icon.fg,
                    saved_icon.gradient.as_ref(),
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

            // Dispatch initial Jump List args if launched via taskbar Jump List
            let cli_args: Vec<String> = std::env::args().skip(1).collect();
            if cli_args
                .iter()
                .any(|a| a == "--jump-quick-add" || a.starts_with("--jump-view="))
            {
                dispatch_cli_args(&handle, &cli_args);
            }

            // Event-driven Rust reminder scheduler (0 CPU wakeups when no reminders/digest active;
            // delivers native Windows Toasts even while WebView2 is suspended or in `--tray` mode).
            Arc::clone(&reminders).spawn_loop(handle.clone(), Arc::clone(&db), data_dir.clone());

            // Periodic trash auto-purge background task (immediately + every 6 hours)
            let db_for_purge = Arc::clone(&db);
            tauri::async_runtime::spawn(async move {
                loop {
                    let db_clone = Arc::clone(&db_for_purge);
                    let _ = tokio::task::spawn_blocking(move || {
                        if let Ok(settings) = db_clone.get_settings()
                            && let Some(days) = settings.trash_auto_purge_days
                            && days > 0
                        {
                            let _ = db_clone.purge_expired_trash(days);
                        }
                    })
                    .await;
                    tokio::time::sleep(Duration::from_secs(6 * 60 * 60)).await;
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
            commands::cmd_list_crash_reports,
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
        ])
        .build(tauri::generate_context!())
        .expect("error while building Agendamea Tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { api, .. } = event
            && let Some(st) = app_handle.try_state::<AppState>()
            && !st.is_quitting()
        {
            // Keep Rust core resident in system tray even when 0 WebView2 windows exist (`--tray` mode)
            api.prevent_exit();
        }
    });
}
