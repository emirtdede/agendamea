use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradientSpec {
    pub from: String,
    pub to: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stops: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub angle: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PriorityColors {
    pub high: String,
    pub normal: String,
    pub low: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub color: String,
    pub pinned: bool,
    pub sort_order: i64,
    pub created_at: String,
    pub deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subtask {
    pub id: String,
    pub todo_id: String,
    pub title: String,
    pub completed: bool,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Todo {
    pub id: String,
    pub title: String,
    pub notes: String,
    pub completed: bool,
    pub important: bool,
    pub pinned: bool,
    pub priority: String,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub tags: Vec<String>,
    pub category_id: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
    pub deleted_at: Option<String>,
    pub subtasks: Vec<Subtask>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLockStatus {
    pub enabled: bool,
    pub locked: bool,
    #[serde(rename = "type")]
    pub lock_type: String,
    pub auto_lock_minutes: i32,
    pub lock_on_minimize: bool,
    pub has_recovery_code: bool,
    pub failed_attempts: u32,
    pub retry_after_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLockActionResponse {
    pub ok: bool,
    pub status: AppLockStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recovery_code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry_after_seconds: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme_mode: String,
    pub theme_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub window_backdrop: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_theme_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme_gradient: Option<GradientSpec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub button_text_color_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_button_text_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_icon_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_icon_preset_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_icon_color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_icon_gradient: Option<GradientSpec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zoom_percent: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub high_contrast: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reduced_motion: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub strong_focus_ring: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub list_density: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub show_menu_counts: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub close_behavior: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub launch_at_startup: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub launch_minimized_to_tray: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_quick_add_shortcut: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_quick_add_shortcut_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub global_shortcuts_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chord_navigation_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_shortcuts: Option<BTreeMap<String, String>>,
    pub sidebar_collapsed: bool,
    pub theme_customized: bool,
    pub language: String,
    pub auto_update_check: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub onedrive_auto_sync: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub onedrive_custom_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub onboarding_completed: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notification_profile: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notification_lead_minutes: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notification_channels: Option<BTreeMap<String, String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet_hours_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet_hours_start: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quiet_hours_end: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notification_sound_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub daily_digest_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub daily_digest_time: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub week_starts_on: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_format: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default_startup_view: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default_layout_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub default_priority: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub priority_colors: Option<PriorityColors>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub completed_task_behavior: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub confirm_before_delete: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub trash_auto_purge_days: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_lock_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_lock_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_lock_auto_lock_minutes: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app_lock_on_minimize: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapPayload {
    pub categories: Vec<Category>,
    pub todos: Vec<Todo>,
    pub trashed_categories: Vec<Category>,
    pub trashed_todos: Vec<Todo>,
    pub settings: AppSettings,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfoPayload {
    pub app_version: String,
    pub schema_version: i32,
    pub db_size_bytes: u64,
    pub active_todos: i64,
    pub completed_todos: i64,
    pub trashed_todos: i64,
    pub categories_count: i64,
    pub trashed_categories: i64,
    pub runtime_port: i32,
    pub uptime_seconds: u64,
    pub crash_report_count: usize,
    pub data_dir: String,
    pub logs_dir: String,
    pub cloud_connected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudBackupFileEntry {
    pub file_name: String,
    pub kind: String,
    pub mtime_iso: String,
    pub size_bytes: u64,
    pub todo_count: usize,
    pub category_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OneDriveStatus {
    pub available: bool,
    pub connected: bool,
    pub mode: String,
    pub folder_path: Option<String>,
    pub sync_file_path: Option<String>,
    pub account_email: Option<String>,
    pub last_synced_at: Option<String>,
    pub auto_sync: bool,
    pub has_remote_backup: bool,
    pub remote_todo_count: usize,
    pub remote_category_count: usize,
    pub backup_files_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub restored_bootstrap: Option<BootstrapPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub store_managed: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub native_auto_update_ready: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub downloaded: Option<bool>,
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: Option<String>,
    pub release_url: String,
    pub setup_url: Option<String>,
    pub portable_url: Option<String>,
    pub msix_url: Option<String>,
    pub checked_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn default_zoom_percent() -> u16 {
    100
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPrefs {
    pub close_behavior: String,
    pub theme_mode: String,
    pub launch_at_startup: bool,
    pub launch_minimized_to_tray: bool,
    pub global_quick_add: bool,
    pub global_quick_add_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tray_labels: Option<TrayLabels>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_jumplist_sig: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_bg_hex: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub window_backdrop: Option<String>,
    #[serde(default)]
    pub high_contrast: bool,
    #[serde(default = "default_zoom_percent")]
    pub zoom_percent: u16,
}

impl Default for WindowPrefs {
    fn default() -> Self {
        Self {
            close_behavior: "ask".to_string(),
            theme_mode: "system".to_string(),
            launch_at_startup: false,
            launch_minimized_to_tray: false,
            global_quick_add: true,
            global_quick_add_key: "CommandOrControl+Alt+N".to_string(),
            tray_labels: None,
            last_jumplist_sig: None,
            window_bg_hex: None,
            window_backdrop: Some("acrylic".to_string()),
            high_contrast: false,
            zoom_percent: 100,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    pub open_label: String,
    pub new_task_label: String,
    #[serde(default)]
    pub today_label: Option<String>,
    #[serde(default)]
    pub important_label: Option<String>,
    pub quit_label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub upcoming_title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub due_title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub digest_title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub overdue_suffix: Option<String>,
}

impl Default for TrayLabels {
    fn default() -> Self {
        Self {
            open_label: "Open Vellium Tasks".to_string(),
            new_task_label: "New Task".to_string(),
            today_label: Some("Today".to_string()),
            important_label: Some("Important".to_string()),
            quit_label: "Quit".to_string(),
            upcoming_title: None,
            due_title: None,
            digest_title: None,
            overdue_suffix: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PendingUiIntent {
    FocusQuickAdd,
    NavigateSmartView {
        view: String,
    },
    FocusTodo {
        #[serde(rename = "todoId")]
        todo_id: String,
    },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateCategoryInput {
    pub id: Option<String>,
    pub name: String,
    pub color: Option<String>,
    pub pinned: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCategoryInput {
    pub name: Option<String>,
    pub color: Option<String>,
    pub pinned: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubtaskSeedInput {
    pub title: String,
    pub completed: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTodoInput {
    pub id: Option<String>,
    pub title: String,
    pub notes: Option<String>,
    pub completed: Option<bool>,
    pub important: Option<bool>,
    pub pinned: Option<bool>,
    pub priority: Option<String>,
    pub start_date: Option<String>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub tags: Option<Vec<String>>,
    pub category_id: Option<String>,
    pub subtasks: Option<Vec<SubtaskSeedInput>>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTodoInput {
    pub title: Option<String>,
    pub notes: Option<String>,
    pub completed: Option<bool>,
    pub important: Option<bool>,
    pub pinned: Option<bool>,
    pub priority: Option<String>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub start_date: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub due_date: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub due_time: Option<Option<String>>,
    pub tags: Option<Vec<String>>,
    #[serde(default, deserialize_with = "deserialize_double_option")]
    pub category_id: Option<Option<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSubtaskInput {
    pub title: Option<String>,
    pub completed: Option<bool>,
}

fn deserialize_double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Deserialize::deserialize(deserializer).map(Some)
}
