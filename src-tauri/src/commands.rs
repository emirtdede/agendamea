use std::fs;
use std::path::PathBuf;

use serde_json::{Value, json};
use tauri::{AppHandle, Manager, State, Theme};

use crate::AppState;
use crate::ai_core::types::{
    AiCoreSnapshot, AiDailyBriefResult, AiManagementMode, AiParsedTaskDraft, AiRuntimePreferences,
    AiSemanticSearchResult, AiSubtaskSuggestionResult, AiTranscriptionResult, InstallationRecord,
    PackageId, ProviderBinding,
};
use crate::diagnostics::{self, CrashReportInput};
use crate::error::{AppError, AppResult};
use crate::icons;
use crate::models::{
    AppLockActionResponse, AppLockStatus, AppSettings, BootstrapPayload, Category,
    CloudBackupFileEntry, CreateCategoryInput, CreateTodoInput, GradientSpec, OneDriveStatus,
    PendingUiIntent, Subtask, SystemInfoPayload, Todo, TrayLabels, UpdateCategoryInput,
    UpdateCheckResult, UpdateSubtaskInput, UpdateTodoInput,
};
use crate::reminders::FiredReminderEvent;
use crate::security::allowlist::assert_safe_local_sync_folder;
use crate::shell_win;
use crate::shortcuts::{ShortcutAutoResolveResult, ShortcutStatus};
use crate::updater;

fn notify_data_changed(state: &AppState, affects_reminders: bool, affects_trash: bool) {
    state.schedule_cloud_auto_sync();
    if affects_reminders {
        state.reminders.notify_changed();
    }
    if affects_trash {
        state.trash_notify.notify_one();
    }
}

fn patch_affects_reminders(patch: &Value) -> bool {
    const REMINDER_KEYS: &[&str] = &[
        "notificationProfile",
        "notificationLeadMinutes",
        "notificationChannels",
        "quietHoursEnabled",
        "quietHoursStart",
        "quietHoursEnd",
        "notificationSoundEnabled",
        "dailyDigestEnabled",
        "dailyDigestTime",
        "language",
    ];
    patch
        .as_object()
        .is_some_and(|obj| REMINDER_KEYS.iter().any(|k| obj.contains_key(*k)))
}

fn patch_affects_trash(patch: &Value) -> bool {
    patch
        .as_object()
        .is_some_and(|obj| obj.contains_key("trashAutoPurgeDays"))
}

// ============================================================================
// Core Data, Settings, Backup & Diagnostics Commands
// ============================================================================

#[tauri::command]
pub fn cmd_bootstrap(state: State<'_, AppState>) -> AppResult<BootstrapPayload> {
    state.app_lock.ensure_unlocked()?;
    state.db.get_bootstrap()
}

#[tauri::command]
pub fn cmd_get_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    state.app_lock.ensure_unlocked()?;
    state.db.get_settings()
}

#[tauri::command]
pub fn cmd_update_settings(state: State<'_, AppState>, patch: Value) -> AppResult<AppSettings> {
    state.app_lock.ensure_unlocked()?;
    let updated = state.db.update_settings(&patch)?;
    state.sync_cloud_enabled_flag(&updated);
    notify_data_changed(
        &state,
        patch_affects_reminders(&patch),
        patch_affects_trash(&patch),
    );
    Ok(updated)
}

#[tauri::command]
pub fn cmd_reset_settings_only(state: State<'_, AppState>) -> AppResult<BootstrapPayload> {
    state.app_lock.ensure_unlocked()?;
    let fresh = state.db.reset_settings_only()?;
    state.sync_cloud_enabled_flag(&fresh.settings);
    state.sync_window_prefs_from_settings(&fresh.settings, true);
    notify_data_changed(&state, true, true);
    Ok(fresh)
}

#[tauri::command]
pub fn cmd_create_category(
    state: State<'_, AppState>,
    input: CreateCategoryInput,
) -> AppResult<Category> {
    state.app_lock.ensure_unlocked()?;
    let created = state.db.create_category(input)?;
    notify_data_changed(&state, false, false);
    Ok(created)
}

#[tauri::command]
pub fn cmd_update_category(
    state: State<'_, AppState>,
    id: String,
    patch: UpdateCategoryInput,
) -> AppResult<Category> {
    state.app_lock.ensure_unlocked()?;
    let updated = state
        .db
        .update_category(&id, patch)?
        .ok_or_else(|| AppError::NotFound("Kategori bulunamadı.".to_string()))?;
    notify_data_changed(&state, false, false);
    Ok(updated)
}

#[tauri::command]
pub fn cmd_delete_category(state: State<'_, AppState>, id: String) -> AppResult<Category> {
    state.app_lock.ensure_unlocked()?;
    let trashed = state
        .db
        .soft_delete_category(&id)?
        .ok_or_else(|| AppError::NotFound("Kategori bulunamadı.".to_string()))?;
    notify_data_changed(&state, false, true);
    Ok(trashed)
}

#[tauri::command]
pub fn cmd_restore_category(state: State<'_, AppState>, id: String) -> AppResult<Category> {
    state.app_lock.ensure_unlocked()?;
    let restored = state
        .db
        .restore_category(&id)?
        .ok_or_else(|| AppError::NotFound("Kategori çöp kutusunda bulunamadı.".to_string()))?;
    notify_data_changed(&state, false, false);
    Ok(restored)
}

#[tauri::command]
pub fn cmd_permanent_delete_category(state: State<'_, AppState>, id: String) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    if !state.db.permanent_delete_category(&id)? {
        return Err(AppError::NotFound(
            "Kategori çöp kutusunda bulunamadı.".to_string(),
        ));
    }
    notify_data_changed(&state, false, false);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_reorder_categories(
    state: State<'_, AppState>,
    ordered_ids: Vec<String>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.db.reorder_categories(&ordered_ids)?;
    notify_data_changed(&state, false, false);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_create_todo(state: State<'_, AppState>, input: CreateTodoInput) -> AppResult<Todo> {
    state.app_lock.ensure_unlocked()?;
    let created = state.db.create_todo(input)?;
    let has_date = created.due_date.is_some() || created.start_date.is_some();
    notify_data_changed(&state, has_date, false);
    Ok(created)
}

#[tauri::command]
pub fn cmd_update_todo(
    state: State<'_, AppState>,
    id: String,
    patch: UpdateTodoInput,
) -> AppResult<Todo> {
    state.app_lock.ensure_unlocked()?;
    let affects_rem = patch.completed.is_some()
        || patch.due_date.is_some()
        || patch.start_date.is_some()
        || patch.due_time.is_some()
        || patch.title.is_some();
    let updated = state
        .db
        .update_todo(&id, patch)?
        .ok_or_else(|| AppError::NotFound("Görev bulunamadı.".to_string()))?;
    notify_data_changed(&state, affects_rem, false);
    Ok(updated)
}

#[tauri::command]
pub fn cmd_delete_todo(state: State<'_, AppState>, id: String) -> AppResult<Todo> {
    state.app_lock.ensure_unlocked()?;
    let trashed = state
        .db
        .soft_delete_todo(&id)?
        .ok_or_else(|| AppError::NotFound("Görev bulunamadı.".to_string()))?;
    let has_date = trashed.due_date.is_some() || trashed.start_date.is_some();
    notify_data_changed(&state, has_date, true);
    Ok(trashed)
}

#[tauri::command]
pub fn cmd_restore_todo(state: State<'_, AppState>, id: String) -> AppResult<Todo> {
    state.app_lock.ensure_unlocked()?;
    let restored = state
        .db
        .restore_todo(&id)?
        .ok_or_else(|| AppError::NotFound("Görev çöp kutusunda bulunamadı.".to_string()))?;
    let has_date = restored.due_date.is_some() || restored.start_date.is_some();
    notify_data_changed(&state, has_date, false);
    Ok(restored)
}

#[tauri::command]
pub fn cmd_permanent_delete_todo(state: State<'_, AppState>, id: String) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    if !state.db.permanent_delete_todo(&id)? {
        return Err(AppError::NotFound(
            "Görev çöp kutusunda bulunamadı.".to_string(),
        ));
    }
    notify_data_changed(&state, false, false);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_clear_completed(
    state: State<'_, AppState>,
    category_id: Option<String>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let trashed_todos = state.db.clear_completed(category_id.as_deref())?;
    notify_data_changed(&state, false, !trashed_todos.is_empty());
    Ok(json!({ "ok": true, "trashedTodos": trashed_todos }))
}

#[tauri::command]
pub fn cmd_reorder_todos(state: State<'_, AppState>, ordered_ids: Vec<String>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.db.reorder_todos(&ordered_ids)?;
    notify_data_changed(&state, false, false);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_empty_trash(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let (deleted_todos, deleted_categories) = state.db.empty_trash()?;
    notify_data_changed(&state, false, false);
    Ok(json!({
        "ok": true,
        "deletedTodos": deleted_todos,
        "deletedCategories": deleted_categories,
    }))
}

#[tauri::command]
pub fn cmd_restore_all_trash(
    state: State<'_, AppState>,
    scope: Option<String>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let eff_scope = scope.as_deref().unwrap_or("all");
    let (restored_todos, restored_categories, bootstrap) = state.db.restore_all_trash(eff_scope)?;
    notify_data_changed(&state, restored_todos > 0, false);
    Ok(json!({
        "ok": true,
        "restoredTodos": restored_todos,
        "restoredCategories": restored_categories,
        "bootstrap": bootstrap,
    }))
}

#[tauri::command]
pub fn cmd_create_subtask(
    state: State<'_, AppState>,
    todo_id: String,
    title: String,
) -> AppResult<Subtask> {
    state.app_lock.ensure_unlocked()?;
    let created = state
        .db
        .create_subtask(&todo_id, &title)?
        .ok_or_else(|| AppError::NotFound("Üst görev bulunamadı.".to_string()))?;
    notify_data_changed(&state, false, false);
    Ok(created)
}

#[tauri::command]
pub fn cmd_update_subtask(
    state: State<'_, AppState>,
    id: String,
    patch: UpdateSubtaskInput,
) -> AppResult<Subtask> {
    state.app_lock.ensure_unlocked()?;
    let updated = state
        .db
        .update_subtask(&id, patch)?
        .ok_or_else(|| AppError::NotFound("Alt görev bulunamadı.".to_string()))?;
    notify_data_changed(&state, false, false);
    Ok(updated)
}

#[tauri::command]
pub fn cmd_delete_subtask(state: State<'_, AppState>, id: String) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    if !state.db.delete_subtask(&id)? {
        return Err(AppError::NotFound("Alt görev bulunamadı.".to_string()));
    }
    notify_data_changed(&state, false, false);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub async fn cmd_export_backup(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let db = std::sync::Arc::clone(&state.db);
    let (json_text, file_name) = tokio::task::spawn_blocking(move || db.export_backup())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    Ok(json!({ "jsonText": json_text, "fileName": file_name }))
}

#[tauri::command]
pub async fn cmd_import_backup(
    state: State<'_, AppState>,
    payload: Value,
) -> AppResult<BootstrapPayload> {
    state.app_lock.ensure_unlocked()?;
    let db = std::sync::Arc::clone(&state.db);
    let restored = tokio::task::spawn_blocking(move || db.import_backup(&payload))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    state.sync_cloud_enabled_flag(&restored.settings);
    state.sync_window_prefs_from_settings(&restored.settings, true);
    notify_data_changed(&state, true, true);
    Ok(restored)
}

#[tauri::command]
pub fn cmd_reset_all_data(
    state: State<'_, AppState>,
    reset_settings: Option<bool>,
) -> AppResult<BootstrapPayload> {
    state.app_lock.ensure_unlocked()?;
    let reset_flag = reset_settings.unwrap_or(false);
    let fresh = state.db.reset_all_data(reset_flag)?;
    if reset_flag {
        state.app_lock.reset_lock_state();
        state.sync_window_prefs_from_settings(&fresh.settings, true);
    }
    state.sync_cloud_enabled_flag(&fresh.settings);
    state.reminders.clear_sent_keys(&state.db);
    notify_data_changed(&state, true, true);
    Ok(fresh)
}

#[tauri::command]
pub async fn cmd_get_system_info(state: State<'_, AppState>) -> AppResult<SystemInfoPayload> {
    state.app_lock.ensure_unlocked()?;
    let db = std::sync::Arc::clone(&state.db);
    let cloud_sync = std::sync::Arc::clone(&state.cloud_sync);
    let data_dir = state.data_dir.clone();
    let uptime = state.started_at.elapsed().as_secs();

    tokio::task::spawn_blocking(move || {
        let counts = db.get_system_counts()?;
        let cloud = cloud_sync.resolve_status()?;
        let crash_dir = diagnostics::crashes_dir(&data_dir);
        let crash_report_count = fs::read_dir(&crash_dir)
            .map(|entries| {
                entries
                    .flatten()
                    .filter(|e| e.path().extension().and_then(|x| x.to_str()) == Some("json"))
                    .count()
            })
            .unwrap_or(0);

        Ok(SystemInfoPayload {
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            schema_version: db.schema_version()?,
            db_size_bytes: db.db_size_bytes(),
            active_todos: counts.active_todos,
            completed_todos: counts.completed_todos,
            trashed_todos: counts.trashed_todos,
            categories_count: counts.categories_count,
            trashed_categories: counts.trashed_categories,
            runtime_port: 0,
            uptime_seconds: uptime,
            crash_report_count,
            data_dir: data_dir.to_string_lossy().to_string(),
            logs_dir: diagnostics::logs_dir(&data_dir)
                .to_string_lossy()
                .to_string(),
            cloud_connected: cloud.connected,
        })
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub fn cmd_write_crash_report(
    state: State<'_, AppState>,
    report: CrashReportInput,
) -> AppResult<Value> {
    let ok = diagnostics::write_crash_report(&state.data_dir, &report);
    Ok(json!({ "ok": ok }))
}

// ============================================================================
// App Lock & Security Commands (Always callable for unlock/recovery flows)
// ============================================================================

#[tauri::command]
pub fn cmd_app_lock_status(state: State<'_, AppState>) -> AppLockStatus {
    state.app_lock.get_status()
}

#[tauri::command]
pub fn cmd_app_lock_now(state: State<'_, AppState>) -> AppLockStatus {
    state.app_lock.lock_now()
}

#[tauri::command]
pub async fn cmd_app_lock_verify(
    state: State<'_, AppState>,
    secret: String,
) -> AppResult<AppLockActionResponse> {
    let svc = state.app_lock.clone();
    tokio::task::spawn_blocking(move || svc.verify_and_unlock(&secret))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))
}

#[tauri::command]
pub async fn cmd_app_lock_recover(
    state: State<'_, AppState>,
    recovery_code: String,
) -> AppResult<AppLockActionResponse> {
    let svc = state.app_lock.clone();
    tokio::task::spawn_blocking(move || svc.recover_and_disable(&recovery_code))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub async fn cmd_app_lock_setup(
    state: State<'_, AppState>,
    lock_type: String,
    secret: String,
    auto_lock_minutes: Option<i32>,
    lock_on_minimize: Option<bool>,
) -> AppResult<AppLockActionResponse> {
    let svc = state.app_lock.clone();
    tokio::task::spawn_blocking(move || {
        svc.setup_lock(&lock_type, &secret, auto_lock_minutes, lock_on_minimize)
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub async fn cmd_app_lock_change(
    state: State<'_, AppState>,
    current_secret: String,
    lock_type: String,
    new_secret: String,
) -> AppResult<AppLockActionResponse> {
    let svc = state.app_lock.clone();
    tokio::task::spawn_blocking(move || svc.change_lock(&current_secret, &lock_type, &new_secret))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub async fn cmd_app_lock_disable(
    state: State<'_, AppState>,
    current_secret: String,
) -> AppResult<AppLockActionResponse> {
    let svc = state.app_lock.clone();
    tokio::task::spawn_blocking(move || svc.disable_lock(&current_secret))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub fn cmd_app_lock_update_config(
    state: State<'_, AppState>,
    auto_lock_minutes: Option<i32>,
    lock_on_minimize: Option<bool>,
) -> AppResult<AppLockStatus> {
    state
        .app_lock
        .update_config(auto_lock_minutes, lock_on_minimize)
}

// ============================================================================
// Cloud Folder Sync Commands
// ============================================================================

#[tauri::command]
pub async fn cmd_cloud_status(state: State<'_, AppState>) -> AppResult<OneDriveStatus> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    tokio::task::spawn_blocking(move || cloud.resolve_status())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?
}

#[tauri::command]
pub async fn cmd_cloud_connect(
    state: State<'_, AppState>,
    folder_path: Option<String>,
    auto_sync: Option<bool>,
) -> AppResult<OneDriveStatus> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let status =
        tokio::task::spawn_blocking(move || cloud.connect(folder_path.as_deref(), auto_sync))
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;
    state.set_cloud_sync_enabled(status.connected && status.auto_sync);
    Ok(status)
}

#[tauri::command]
pub async fn cmd_cloud_disconnect(state: State<'_, AppState>) -> AppResult<OneDriveStatus> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let status = tokio::task::spawn_blocking(move || cloud.disconnect())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    state.set_cloud_sync_enabled(false);
    Ok(status)
}

#[tauri::command]
pub async fn cmd_cloud_sync_push(state: State<'_, AppState>) -> AppResult<OneDriveStatus> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let status = tokio::task::spawn_blocking(move || cloud.sync_push())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    state.set_cloud_sync_enabled(status.connected && status.auto_sync);
    Ok(status)
}

#[tauri::command]
pub async fn cmd_cloud_sync_pull(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let (status, bootstrap) = tokio::task::spawn_blocking(move || cloud.sync_pull())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    state.set_cloud_sync_enabled(status.connected && status.auto_sync);
    notify_data_changed(&state, true, true);
    Ok(json!({ "status": status, "bootstrap": bootstrap }))
}

#[tauri::command]
pub async fn cmd_cloud_list_backups(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let backups: Vec<CloudBackupFileEntry> =
        tokio::task::spawn_blocking(move || cloud.list_backups())
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;
    Ok(json!({ "backups": backups }))
}

#[tauri::command]
pub async fn cmd_cloud_restore_file(
    state: State<'_, AppState>,
    file_name: String,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    let (status, bootstrap) = tokio::task::spawn_blocking(move || cloud.restore_file(&file_name))
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    state.set_cloud_sync_enabled(status.connected && status.auto_sync);
    notify_data_changed(&state, true, true);
    Ok(json!({ "status": status, "bootstrap": bootstrap }))
}

#[tauri::command]
pub async fn cmd_cloud_pick_folder(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let default_dir = state.cloud_sync.detect_default_folder();
    let picked = tokio::task::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new();
        if default_dir.is_dir() {
            dialog = dialog.set_directory(&default_dir);
        }
        dialog.pick_folder()
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    match picked {
        Some(path) => Ok(json!({
            "ok": true,
            "canceled": false,
            "folderPath": path.to_string_lossy().to_string(),
        })),
        None => Ok(json!({ "ok": false, "canceled": true })),
    }
}

#[tauri::command]
pub async fn cmd_cloud_open_folder(
    state: State<'_, AppState>,
    folder_path: Option<String>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let cloud = std::sync::Arc::clone(&state.cloud_sync);
    tokio::task::spawn_blocking(move || {
        let target: PathBuf = match folder_path
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            Some(raw) => assert_safe_local_sync_folder(raw)?,
            None => {
                let status = cloud.resolve_status()?;
                let raw = status
                    .folder_path
                    .unwrap_or_else(|| cloud.detect_default_folder().to_string_lossy().to_string());
                assert_safe_local_sync_folder(&raw)?
            }
        };
        fs::create_dir_all(&target)?;
        if !target.is_dir() {
            return Err(AppError::Validation(
                "Geçersiz yerel eşitleme klasör yolu.".to_string(),
            ));
        }
        shell_win::open_path_in_explorer(&target)?;
        Ok(json!({ "ok": true, "path": target.to_string_lossy().to_string() }))
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?
}

// ============================================================================
// Native Desktop Window, Shell, Tray, Shortcuts, Notifications & Icons
// ============================================================================

#[tauri::command]
pub fn cmd_window_ready(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    // Reveal lazily-created window on its first painted React frame (zero white/black flash)
    if state.mark_window_revealed()
        && let Some(win) = app.get_webview_window("main")
    {
        shell_win::set_process_eco_qos(false);
        let _ = win.show();
        let _ = win.set_focus();
    }
    Ok(())
}

#[tauri::command]
pub fn cmd_window_minimize(app: AppHandle) -> AppResult<()> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
    Ok(())
}

#[tauri::command]
pub fn cmd_window_toggle_maximize(app: AppHandle) -> AppResult<bool> {
    let Some(win) = app.get_webview_window("main") else {
        return Ok(false);
    };
    if win.is_fullscreen().unwrap_or(false) {
        let _ = win.set_fullscreen(false);
        return Ok(false);
    }
    if win.is_maximized().unwrap_or(false) {
        let _ = win.unmaximize();
        Ok(false)
    } else {
        let _ = win.maximize();
        Ok(true)
    }
}

#[tauri::command]
pub fn cmd_window_is_maximized(app: AppHandle) -> AppResult<bool> {
    let Some(win) = app.get_webview_window("main") else {
        return Ok(false);
    };
    Ok(win.is_maximized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false))
}

#[tauri::command]
pub fn cmd_window_close(app: AppHandle) -> AppResult<()> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.close();
    }
    Ok(())
}

#[tauri::command]
pub fn cmd_set_close_behavior(state: State<'_, AppState>, behavior: String) -> AppResult<Value> {
    let clean = match behavior.as_str() {
        "tray" => "tray",
        "quit" => "quit",
        _ => "ask",
    };
    if let Ok(mut prefs) = state.window_prefs.lock() {
        prefs.close_behavior = clean.to_string();
    }
    state.save_window_prefs();
    Ok(json!({ "ok": true, "closeBehavior": clean }))
}

#[tauri::command]
pub fn cmd_perform_close_action(
    app: AppHandle,
    state: State<'_, AppState>,
    action: String,
) -> AppResult<Value> {
    if action == "tray" {
        shell_win::hide_main_window_to_tray(&app);
        return Ok(json!({ "ok": true, "action": "tray" }));
    }
    if action == "quit" {
        state.prepare_for_shutdown();
        app.exit(0);
        return Ok(json!({ "ok": true, "action": "quit" }));
    }
    Ok(json!({ "ok": false }))
}

#[tauri::command]
pub async fn cmd_set_launch_at_startup(
    state: State<'_, AppState>,
    enabled: bool,
    minimized_to_tray: Option<bool>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let (eff_min, changed) = {
        let prefs = state
            .window_prefs
            .lock()
            .map_err(|_| AppError::Internal("Prefs mutex poisoned".to_string()))?;
        let next_min = minimized_to_tray.unwrap_or(prefs.launch_minimized_to_tray);
        let did_change =
            prefs.launch_at_startup != enabled || prefs.launch_minimized_to_tray != next_min;
        (next_min, did_change)
    };
    if !changed {
        return Ok(json!({ "ok": true, "launchAtStartup": enabled }));
    }
    let applied =
        tokio::task::spawn_blocking(move || shell_win::apply_launch_at_startup(enabled, eff_min))
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?;
    if let Ok(mut prefs) = state.window_prefs.lock() {
        prefs.launch_at_startup = applied;
        prefs.launch_minimized_to_tray = eff_min;
    }
    state.save_window_prefs();
    Ok(json!({ "ok": true, "launchAtStartup": applied }))
}

#[tauri::command]
pub fn cmd_set_global_quick_add(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let st = state
        .shortcuts
        .sync_quick_add(&app, Some(enabled), None, false);
    state.save_window_prefs();
    Ok(json!({
        "ok": true,
        "registered": st.quick_add_registered,
        "globalQuickAddShortcut": st.quick_add_enabled,
    }))
}

#[tauri::command]
pub fn cmd_set_global_quick_add_key(
    app: AppHandle,
    state: State<'_, AppState>,
    shortcut: String,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let trimmed = shortcut.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err(AppError::Validation("Invalid shortcut key.".to_string()));
    }
    let st = state
        .shortcuts
        .sync_quick_add(&app, None, Some(trimmed), false);
    if st.quick_add_registered {
        state.save_window_prefs();
    }
    Ok(json!({
        "ok": st.quick_add_registered,
        "registered": st.quick_add_registered,
        "globalQuickAddShortcutKey": st.quick_add_key,
    }))
}

#[tauri::command]
pub fn cmd_get_shortcut_status(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<ShortcutStatus> {
    Ok(state.shortcuts.get_status(&app))
}

#[tauri::command]
pub fn cmd_auto_resolve_shortcuts(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<ShortcutAutoResolveResult> {
    state.app_lock.ensure_unlocked()?;
    let res = state.shortcuts.auto_resolve(&app);
    if res.resolved_any {
        state.save_window_prefs();
    }
    Ok(res)
}

#[tauri::command]
pub fn cmd_show_desktop_notification(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    body: String,
    todo_id: Option<String>,
    silent: Option<bool>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let safe_title: String = {
        let trimmed = title.trim();
        if trimmed.is_empty() {
            "Agendamea".to_string()
        } else {
            trimmed.chars().take(120).collect()
        }
    };
    let safe_body: String = body.trim().chars().take(260).collect();
    let icon_path = icons::read_saved_active_icon(&state.data_dir)
        .map(|m| PathBuf::from(m.notif_png_path))
        .filter(|p| p.exists());

    let ok = shell_win::show_native_notification(
        &app,
        &safe_title,
        &safe_body,
        todo_id,
        icon_path.as_deref(),
        silent.unwrap_or(false),
    );
    Ok(json!({ "ok": ok, "supported": true }))
}

#[tauri::command]
pub fn cmd_take_pending_reminders(
    state: State<'_, AppState>,
) -> AppResult<Vec<FiredReminderEvent>> {
    state.app_lock.ensure_unlocked()?;
    Ok(state.reminders.take_pending_ui_events())
}

#[tauri::command]
pub fn cmd_clear_sent_reminders(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.reminders.clear_sent_keys(&state.db);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_take_pending_intent(state: State<'_, AppState>) -> AppResult<Option<PendingUiIntent>> {
    state.app_lock.ensure_unlocked()?;
    Ok(state.take_pending_ui_intent())
}

#[tauri::command]
pub fn cmd_get_diagnostics(app: AppHandle, state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let is_store = shell_win::is_windows_store_runtime();
    let channel = if is_store {
        "store"
    } else if cfg!(debug_assertions) {
        "dev"
    } else {
        "setup"
    };
    let shortcut_status = state.shortcuts.get_status(&app);
    let webview_ver = tauri::webview_version().unwrap_or_else(|_| "WebView2".to_string());

    Ok(json!({
        "appVersion": env!("CARGO_PKG_VERSION"),
        "electronVersion": format!("Tauri {}", tauri::VERSION),
        "chromeVersion": format!("WebView2 {webview_ver}"),
        "nodeVersion": "Rust Native Core",
        "platform": if cfg!(windows) { "win32" } else { std::env::consts::OS },
        "arch": std::env::consts::ARCH,
        "osRelease": crate::ai_core::hardware::detect_os_version(),
        "isWindowsStore": is_store,
        "distributionChannel": channel,
        "locale": shell_win::detect_os_locale(),
        "runtimePort": Value::Null,
        "userDataDir": state.data_dir.to_string_lossy().to_string(),
        "logsDir": diagnostics::logs_dir(&state.data_dir).to_string_lossy().to_string(),
        "quickAddRegistered": shortcut_status.quick_add_registered,
    }))
}

#[tauri::command]
pub fn cmd_open_data_folder(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    fs::create_dir_all(&state.data_dir)?;
    shell_win::open_path_in_explorer(&state.data_dir)?;
    Ok(json!({ "ok": true, "path": state.data_dir.to_string_lossy().to_string() }))
}

#[tauri::command]
pub fn cmd_open_logs_folder(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let dir = diagnostics::logs_dir(&state.data_dir);
    fs::create_dir_all(&dir)?;
    shell_win::open_path_in_explorer(&dir)?;
    Ok(json!({ "ok": true, "path": dir.to_string_lossy().to_string() }))
}

#[tauri::command]
pub fn cmd_open_external_url(url: String) -> AppResult<Value> {
    shell_win::open_external_url(&url)?;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub fn cmd_update_tray_labels(
    app: AppHandle,
    state: State<'_, AppState>,
    labels: TrayLabels,
) -> AppResult<Value> {
    state.update_tray_and_jumplist(&app, labels);
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub async fn cmd_apply_app_icon(
    app: AppHandle,
    state: State<'_, AppState>,
    bg: String,
    fg: String,
    border: Option<String>,
    gradient: Option<GradientSpec>,
) -> AppResult<Value> {
    // Clamp gradient stops to max 6 before hashing/rasterizing
    let safe_gradient = gradient.map(|mut g| {
        if let Some(ref mut stops) = g.stops {
            stops.truncate(6);
        }
        g
    });
    // Fast hash pre-check: avoid 32x32 + 64x64 SDF rasterization & disk I/O when icon is unchanged!
    let target_hash = icons::compute_icon_hash(&bg, &fg, border.as_deref(), safe_gradient.as_ref());
    let expected_ico = icons::icon_ico_path_for_hash(&state.data_dir, &target_hash);
    if let Ok(last_hash) = state.last_applied_icon_hash.lock()
        && last_hash.as_deref() == Some(target_hash.as_str())
        && expected_ico.exists()
    {
        return Ok(json!({
            "ok": true,
            "icoPath": expected_ico.to_string_lossy().to_string(),
        }));
    }

    let data_dir = state.data_dir.clone();
    let generated = tokio::task::spawn_blocking(move || {
        icons::ensure_dynamic_icon_files(
            &data_dir,
            &bg,
            &fg,
            border.as_deref(),
            safe_gradient.as_ref(),
        )
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))??;

    let mut needs_apply = generated.changed;
    if let Ok(mut last_hash) = state.last_applied_icon_hash.lock()
        && last_hash.as_deref() != Some(generated.hash.as_str())
    {
        *last_hash = Some(generated.hash.clone());
        needs_apply = true;
    }

    if needs_apply {
        if let Some(win) = app.get_webview_window("main") {
            let win_img = tauri::image::Image::new_owned(
                generated.window_rgba,
                generated.window_size,
                generated.window_size,
            );
            let _ = win.set_icon(win_img);
            let win_for_ui = win.clone();
            let ico_for_ui = generated.ico_path.clone();
            let _ = win.run_on_main_thread(move || {
                shell_win::apply_window_taskbar_icon_and_identity(&win_for_ui, Some(&ico_for_ui));
            });
        }

        if let Some(tray) = app.tray_by_id("main-tray") {
            let tray_img = tauri::image::Image::new_owned(
                generated.tray_rgba,
                generated.tray_size,
                generated.tray_size,
            );
            let _ = tray.set_icon(Some(tray_img));
        }

        let labels = state
            .tray_labels
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default();
        state.sync_windows_jumplist_if_changed(Some(&generated.ico_path), &labels);
    }

    Ok(json!({
        "ok": true,
        "icoPath": generated.ico_path.to_string_lossy().to_string(),
    }))
}

#[tauri::command]
pub fn cmd_set_zoom_factor(
    app: AppHandle,
    state: State<'_, AppState>,
    factor: f64,
) -> AppResult<Value> {
    if !factor.is_finite() {
        return Ok(json!({ "ok": false }));
    }
    let clamped = factor.clamp(0.8, 1.5);
    let zoom_pct = (clamped * 100.0).round() as u16;
    let mut changed = false;
    if let Ok(mut prefs) = state.window_prefs.lock()
        && prefs.zoom_percent != zoom_pct
    {
        prefs.zoom_percent = zoom_pct;
        changed = true;
    }
    if changed {
        state.save_window_prefs();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_zoom(clamped);
    }
    Ok(json!({ "ok": true, "factor": clamped }))
}

#[tauri::command]
pub fn cmd_set_window_theme_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    mode: String,
    bg_hex: Option<String>,
    backdrop: Option<String>,
    effective_dark: Option<bool>,
    high_contrast: Option<bool>,
) -> AppResult<Value> {
    let clean = match mode.as_str() {
        "dark" => "dark",
        "light" => "light",
        _ => "system",
    };
    let clean_bg = bg_hex
        .as_deref()
        .map(str::trim)
        .filter(|s| {
            s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
        })
        .map(str::to_ascii_lowercase);
    let clean_backdrop = match backdrop.as_deref() {
        Some("acrylic") => Some("acrylic".to_string()),
        Some("mica") => Some("mica".to_string()),
        _ => None,
    };
    let hc_active = high_contrast.unwrap_or(false);

    let mut changed = false;
    if let Ok(mut prefs) = state.window_prefs.lock() {
        if prefs.theme_mode != clean {
            prefs.theme_mode = clean.to_string();
            changed = true;
        }
        if let Some(ref bg) = clean_bg
            && prefs.window_bg_hex.as_deref() != Some(bg.as_str())
        {
            prefs.window_bg_hex = Some(bg.clone());
            changed = true;
        }
        if prefs.high_contrast != hc_active {
            prefs.high_contrast = hc_active;
            changed = true;
        }
        // Preserve saved Acrylic/Mica preference while High Contrast temporarily forces opaque
        if !hc_active && prefs.window_backdrop != clean_backdrop {
            prefs.window_backdrop = clean_backdrop.clone();
            changed = true;
        }
    }
    if changed {
        state.save_window_prefs();
    }

    let effective_backdrop = if hc_active {
        "none"
    } else {
        clean_backdrop.as_deref().unwrap_or("none")
    };

    let mut backdrop_applied = false;
    if let Some(win) = app.get_webview_window("main") {
        let target = match clean {
            "dark" => Some(Theme::Dark),
            "light" => Some(Theme::Light),
            _ => None,
        };
        let _ = win.set_theme(target);

        let is_dark = effective_dark.unwrap_or_else(|| match clean {
            "dark" => true,
            "light" => false,
            _ => shell_win::detect_os_dark_mode(),
        });
        let fallback_bg = crate::parse_bg_color(clean_bg.as_deref(), clean);
        backdrop_applied =
            shell_win::apply_window_backdrop(&win, effective_backdrop, is_dark, fallback_bg);
    }
    Ok(json!({ "ok": true, "backdropApplied": backdrop_applied }))
}

#[tauri::command]
pub fn cmd_get_initial_locale(state: State<'_, AppState>) -> AppResult<Value> {
    // Consume one-shot installer_locale so reopening after 30s tray reclaim never reverts user language
    let installer_locale = state
        .installer_locale
        .lock()
        .ok()
        .and_then(|mut g| g.take());
    let os_locale = shell_win::detect_os_locale();
    let preferred = installer_locale
        .clone()
        .unwrap_or_else(|| os_locale.clone());
    Ok(json!({
        "installerLocale": installer_locale,
        "osLocale": os_locale,
        "preferred": preferred,
    }))
}

#[tauri::command]
pub fn cmd_relaunch(app: AppHandle, state: State<'_, AppState>) -> AppResult<Value> {
    // One-shot flag ensures restarting after a language change opens visibly even if the process
    // originally booted at login with `--tray` / `--minimized` or `--jump-*` flags.
    let _ = fs::write(state.data_dir.join("relaunch-show.flag"), b"1");
    state.prepare_for_shutdown();
    app.restart();
}

// ============================================================================
// Channel-Aware Updater Commands
// ============================================================================

#[tauri::command]
pub async fn cmd_updater_check(state: State<'_, AppState>) -> AppResult<UpdateCheckResult> {
    Ok(updater::check_for_updates(env!("CARGO_PKG_VERSION"), &state.updater, &state.db).await)
}

#[tauri::command]
pub async fn cmd_updater_download_and_install(
    app: AppHandle,
    state: State<'_, AppState>,
    url: Option<String>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let target_url = url.unwrap_or_default();
    updater::download_and_verify_update(
        &app,
        &state.data_dir,
        env!("CARGO_PKG_VERSION"),
        &target_url,
        &state.updater,
    )
    .await
}

#[tauri::command]
pub fn cmd_updater_cancel_download(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.updater.cancel_download();
    Ok(json!({ "ok": true, "cancelled": true }))
}

#[tauri::command]
pub async fn cmd_updater_quit_and_install(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    if shell_win::is_windows_store_runtime() {
        return Ok(json!({ "ok": false, "storeManaged": true }));
    }
    if let Some((installer_path, expected_sha512)) = state.updater.take_downloaded_installer()
        && installer_path.exists()
    {
        let path_for_verify = installer_path.clone();
        let sha_for_verify = expected_sha512.clone();
        let verified = tokio::task::spawn_blocking(move || {
            updater::verify_installer_sha512(&path_for_verify, &sha_for_verify)
        })
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
        if !verified {
            let _ = fs::remove_file(&installer_path);
            return Err(AppError::Validation(
                "Downloaded installer failed SHA-512 verification.".to_string(),
            ));
        }
        std::process::Command::new(&installer_path).spawn()?;
        state.prepare_for_shutdown();
        app.exit(0);
        return Ok(json!({ "ok": true }));
    }
    Ok(json!({ "ok": false }))
}

// ============================================================================
// Universal AI Core v3.1.0 Commands (Managed Packs, Mod B Ollama, Inference)
// ============================================================================

#[tauri::command]
pub async fn cmd_ai_get_snapshot(
    state: State<'_, AppState>,
    detect_if_missing: Option<bool>,
) -> AppResult<AiCoreSnapshot> {
    state.app_lock.ensure_unlocked()?;
    let ai = std::sync::Arc::clone(&state.ai_core);
    let detect = detect_if_missing.unwrap_or(true);
    tokio::task::spawn_blocking(move || ai.snapshot(detect))
        .await
        .map_err(|e| AppError::Internal(format!("AI snapshot worker failed: {e}")))
}

#[tauri::command]
pub async fn cmd_ai_redetect_hardware(state: State<'_, AppState>) -> AppResult<AiCoreSnapshot> {
    state.app_lock.ensure_unlocked()?;
    let ai = std::sync::Arc::clone(&state.ai_core);
    tokio::task::spawn_blocking(move || ai.redetect_hardware())
        .await
        .map_err(|e| AppError::Internal(format!("Hardware redetect worker failed: {e}")))
}

#[tauri::command]
pub async fn cmd_ai_install_package(
    app: AppHandle,
    state: State<'_, AppState>,
    package_id: String,
    accept_performance_risk: Option<bool>,
) -> AppResult<InstallationRecord> {
    state.app_lock.ensure_unlocked()?;
    let parsed_id = PackageId::from_code(&package_id)
        .ok_or_else(|| AppError::Validation(format!("Invalid AI package ID: {package_id}")))?;
    state
        .ai_core
        .install_package(
            parsed_id,
            accept_performance_risk.unwrap_or(false),
            Some(&app),
        )
        .await
}

#[tauri::command]
pub fn cmd_ai_pause_install(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.download_control.request_pause();
    Ok(json!({ "ok": true, "paused": true }))
}

#[tauri::command]
pub fn cmd_ai_resume_install(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.download_control.request_resume();
    Ok(json!({ "ok": true, "resumed": true }))
}

#[tauri::command]
pub fn cmd_ai_cancel_install(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.download_control.request_cancel();
    Ok(json!({ "ok": true, "cancelled": true }))
}

#[tauri::command]
pub async fn cmd_ai_repair_package(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<InstallationRecord> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.repair_active_package(Some(&app)).await
}

#[tauri::command]
pub async fn cmd_ai_uninstall_package(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let (removed, freed) = state.ai_core.uninstall_managed_package().await?;
    Ok(json!({ "ok": true, "removedFiles": removed, "freedBytes": freed }))
}

#[tauri::command]
pub async fn cmd_ai_cleanup_storage(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let (removed, freed) = state.ai_core.cleanup_storage().await?;
    Ok(json!({ "ok": true, "removedFiles": removed, "freedBytes": freed }))
}

#[tauri::command]
pub fn cmd_ai_update_preferences(
    state: State<'_, AppState>,
    preferences: AiRuntimePreferences,
) -> AppResult<AiRuntimePreferences> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.update_preferences(preferences)
}

#[tauri::command]
pub fn cmd_ai_switch_mode(
    state: State<'_, AppState>,
    mode: AiManagementMode,
) -> AppResult<AiRuntimePreferences> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.switch_mode(mode)
}

#[tauri::command]
pub async fn cmd_ai_configure_ollama(
    state: State<'_, AppState>,
    base_url: String,
    allow_remote_host: Option<bool>,
    block_cloud_proxy: Option<bool>,
    task_assist_model: Option<String>,
    semantic_search_model: Option<String>,
) -> AppResult<ProviderBinding> {
    state.app_lock.ensure_unlocked()?;
    state
        .ai_core
        .configure_and_probe_ollama(
            base_url,
            allow_remote_host.unwrap_or(false),
            block_cloud_proxy.unwrap_or(true),
            task_assist_model,
            semantic_search_model,
        )
        .await
}

#[tauri::command]
pub async fn cmd_ai_test_ollama_health(
    state: State<'_, AppState>,
    model_name: String,
) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let ms = state.ai_core.test_ollama_health(&model_name).await?;
    Ok(json!({ "ok": true, "latencyMs": ms }))
}

#[tauri::command]
pub async fn cmd_ai_export_diagnostics(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    let ai = std::sync::Arc::clone(&state.ai_core);
    tokio::task::spawn_blocking(move || ai.build_redacted_diagnostics_report())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))
}

#[tauri::command]
pub async fn cmd_ai_unload_models(state: State<'_, AppState>) -> AppResult<Value> {
    state.app_lock.ensure_unlocked()?;
    state.ai_core.router.unload_all().await;
    Ok(json!({ "ok": true }))
}

#[tauri::command]
pub async fn cmd_ai_parse_task(
    state: State<'_, AppState>,
    text: String,
    locale: String,
    today_iso: String,
) -> AppResult<AiParsedTaskDraft> {
    state.app_lock.ensure_unlocked()?;
    let res = state.ai_core.parse_task(&text, &locale, &today_iso).await?;
    schedule_idle_unload(&state);
    Ok(res)
}

#[tauri::command]
pub async fn cmd_ai_suggest_subtasks(
    state: State<'_, AppState>,
    title: String,
    notes: Option<String>,
    locale: String,
) -> AppResult<AiSubtaskSuggestionResult> {
    state.app_lock.ensure_unlocked()?;
    let res = state
        .ai_core
        .suggest_subtasks(&title, notes.as_deref().unwrap_or(""), &locale)
        .await?;
    schedule_idle_unload(&state);
    Ok(res)
}

#[tauri::command]
pub async fn cmd_ai_daily_brief(
    state: State<'_, AppState>,
    locale: String,
    today_iso: String,
) -> AppResult<AiDailyBriefResult> {
    state.app_lock.ensure_unlocked()?;
    let db = std::sync::Arc::clone(&state.db);
    let todos = tokio::task::spawn_blocking(move || db.get_active_todos_light())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    let res = state
        .ai_core
        .daily_brief(&todos, &locale, &today_iso)
        .await?;
    schedule_idle_unload(&state);
    Ok(res)
}

#[tauri::command]
pub async fn cmd_ai_transcribe_wav(
    state: State<'_, AppState>,
    wav_base64: String,
    language: String,
) -> AppResult<AiTranscriptionResult> {
    state.app_lock.ensure_unlocked()?;
    const MAX_WAV_BASE64_LEN: usize = 34_000_000;
    let trimmed = wav_base64.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_WAV_BASE64_LEN {
        return Err(AppError::Validation(
            "WAV audio payload is empty or exceeds size limit.".to_string(),
        ));
    }
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(trimmed)
        .map_err(|_| AppError::Validation("Invalid base64 WAV audio payload.".to_string()))?;
    state.ai_core.transcribe_wav(&bytes, &language).await
}

#[tauri::command]
pub async fn cmd_ai_semantic_search(
    state: State<'_, AppState>,
    query: String,
    top_k: Option<usize>,
) -> AppResult<AiSemanticSearchResult> {
    state.app_lock.ensure_unlocked()?;
    let db = std::sync::Arc::clone(&state.db);
    let todos = tokio::task::spawn_blocking(move || db.get_active_todos_light())
        .await
        .map_err(|e| AppError::Internal(e.to_string()))??;
    let res = state
        .ai_core
        .semantic_search(&query, &todos, top_k.unwrap_or(8))
        .await?;
    schedule_idle_unload(&state);
    Ok(res)
}

fn schedule_idle_unload(state: &AppState) {
    let seq = state
        .ai_idle_unload_seq
        .fetch_add(1, std::sync::atomic::Ordering::SeqCst)
        + 1;
    let seq_ref = std::sync::Arc::clone(&state.ai_idle_unload_seq);
    let ai = std::sync::Arc::clone(&state.ai_core);
    tauri::async_runtime::spawn(async move {
        let ai_prefs = std::sync::Arc::clone(&ai);
        let secs = tokio::task::spawn_blocking(move || {
            ai_prefs.storage.load_preferences().idle_unload_seconds
        })
        .await
        .unwrap_or(120)
        .max(30);
        tokio::time::sleep(std::time::Duration::from_secs(secs + 2)).await;
        if seq_ref.load(std::sync::atomic::Ordering::SeqCst) == seq {
            ai.router.unload_if_idle(secs).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::AppDatabase;
    use crate::security::AppLockService;
    use std::sync::Arc;

    #[test]
    fn ipc_command_serde_contracts_and_double_option_patch_semantics() {
        // Explicit null clears dueDate/categoryId; omitted field leaves existing value untouched
        let patch_clear: UpdateTodoInput = serde_json::from_value(json!({
            "title": "Updated",
            "dueDate": null,
            "categoryId": null
        }))
        .unwrap();
        assert_eq!(patch_clear.title.as_deref(), Some("Updated"));
        assert_eq!(patch_clear.due_date, Some(None));
        assert_eq!(patch_clear.category_id, Some(None));
        assert_eq!(patch_clear.start_date, None);

        // CreateTodoInput camelCase serde boundary
        let create: CreateTodoInput = serde_json::from_value(json!({
            "title": "Boundary Check",
            "priority": "high",
            "dueDate": "2026-12-31",
            "dueTime": "23:59",
            "tags": ["a", "b"],
            "subtasks": [{ "title": "Sub 1", "completed": true }]
        }))
        .unwrap();
        assert_eq!(create.title, "Boundary Check");
        assert_eq!(create.due_time.as_deref(), Some("23:59"));
        assert_eq!(create.subtasks.as_ref().map(Vec::len), Some(1));

        // Invalid type rejected cleanly by serde
        assert!(serde_json::from_value::<CreateTodoInput>(json!({ "title": 12345 })).is_err());
    }

    #[test]
    fn ipc_external_url_command_blocks_disallowed_schemes_and_untrusted_domains() {
        for blocked in [
            "file:///C:/Windows/win.ini",
            "javascript:alert(1)",
            "https://evil.example.com/phish",
            "http://vellium.dev",
            "mailto:attacker@evil.com",
            "https://github.com/other/repo",
        ] {
            let err = cmd_open_external_url(blocked.to_string()).unwrap_err();
            let serialized = serde_json::to_value(&err).unwrap();
            assert_eq!(
                serialized["code"], "FORBIDDEN",
                "Expected FORBIDDEN for {blocked}"
            );
        }
    }

    #[test]
    fn ipc_app_lock_gate_returns_423_equivalent_app_locked_json_error() {
        let db = Arc::new(AppDatabase::open_in_memory().unwrap());
        let lock = AppLockService::new(Arc::clone(&db));
        let setup = lock
            .setup_lock("pin6", "246810", Some(5), Some(true))
            .unwrap();
        assert!(setup.ok);

        lock.lock_now();
        let err = lock.ensure_unlocked().unwrap_err();
        let payload = serde_json::to_value(&err).unwrap();
        assert_eq!(payload["code"], "APP_LOCKED");
        assert_eq!(payload["lock"]["enabled"], true);
        assert_eq!(payload["lock"]["locked"], true);
        assert_eq!(payload["lock"]["type"], "pin6");

        let unlock = lock.verify_and_unlock("246810");
        assert!(unlock.ok);
        assert!(lock.ensure_unlocked().is_ok());
    }
}
