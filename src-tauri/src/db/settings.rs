use std::collections::{BTreeMap, HashMap};

use rusqlite::{Connection, params};
use serde_json::Value;

use crate::error::AppResult;
use crate::models::{AppSettings, GradientSpec, PriorityColors};

pub const VALID_LANGUAGES: &[&str] = &[
    "tr", "en", "de", "fr", "es", "it", "pt", "pt-BR", "ru", "ja", "ko", "zh-CN", "zh-TW", "ar",
    "hi", "bn", "pa", "ur", "fa", "he", "nl", "pl", "uk", "cs", "sk", "hu", "ro", "bg", "el", "sv",
    "da", "no", "fi", "is", "et", "lv", "lt", "hr", "sr", "sl", "bs", "mk", "sq", "az", "kk", "uz",
    "ky", "tk", "ka", "hy", "id", "ms", "vi", "th", "tl", "km", "lo", "my", "ta", "te", "mr", "gu",
    "kn", "ml", "si", "ne", "sw", "am", "af", "ca", "eu", "gl", "cy",
];

pub const VALID_COLOR_PRESETS: &[&str] = &[
    "black",
    "white",
    "gray",
    "anthracite",
    "red",
    "burgundy",
    "orange",
    "yellow",
    "green",
    "khaki",
    "blue",
    "navy",
    "turquoise",
    "purple",
    "lilac",
    "pink",
    "brown",
    "beige",
    "cream",
    "gold",
];

pub const VALID_NOTIFICATION_EVENTS: &[&str] = &[
    "taskUpcoming",
    "taskDue",
    "taskCompleted",
    "cloudSync",
    "appUpdates",
];

pub const VALID_NOTIFICATION_MODES: &[&str] = &["both", "inApp", "desktop", "off"];

pub const SETTING_KEYS: &[&str] = &[
    "themeMode",
    "themeId",
    "windowBackdrop",
    "customThemeColor",
    "themeGradient",
    "buttonTextColorMode",
    "customButtonTextColor",
    "appIconId",
    "appIconMode",
    "appIconPresetId",
    "customIconColor",
    "appIconGradient",
    "zoomPercent",
    "highContrast",
    "reducedMotion",
    "strongFocusRing",
    "listDensity",
    "showMenuCounts",
    "closeBehavior",
    "launchAtStartup",
    "launchMinimizedToTray",
    "globalQuickAddShortcut",
    "globalQuickAddShortcutKey",
    "globalShortcutsEnabled",
    "chordNavigationEnabled",
    "customShortcuts",
    "notificationProfile",
    "notificationLeadMinutes",
    "notificationChannels",
    "quietHoursEnabled",
    "quietHoursStart",
    "quietHoursEnd",
    "notificationSoundEnabled",
    "dailyDigestEnabled",
    "dailyDigestTime",
    "sidebarCollapsed",
    "language",
    "autoUpdateCheck",
    "themeCustomized",
    "onboardingCompleted",
    "onedriveAutoSync",
    "onedriveCustomPath",
    "weekStartsOn",
    "timeFormat",
    "defaultStartupView",
    "defaultLayoutMode",
    "defaultPriority",
    "priorityColors",
    "completedTaskBehavior",
    "confirmBeforeDelete",
    "trashAutoPurgeDays",
    "appLockEnabled",
    "appLockType",
    "appLockAutoLockMinutes",
    "appLockOnMinimize",
];

pub fn normalize_hex_color(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let hex = trimmed.strip_prefix('#').unwrap_or(trimmed);
    if hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Some(format!("#{}", hex.to_ascii_lowercase()));
    }
    if hex.len() == 3 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        let b = hex.as_bytes();
        let r = b[0] as char;
        let g = b[1] as char;
        let bl = b[2] as char;
        return Some(format!("#{r}{r}{g}{g}{bl}{bl}").to_ascii_lowercase());
    }
    None
}

pub fn default_priority_colors() -> PriorityColors {
    PriorityColors {
        high: "#dc2626".to_string(),
        normal: "#2563eb".to_string(),
        low: "#71717a".to_string(),
    }
}

pub fn sanitize_priority_colors_value(val: &Value) -> PriorityColors {
    let def = default_priority_colors();
    let Some(obj) = val.as_object() else {
        return def;
    };
    PriorityColors {
        high: obj
            .get("high")
            .and_then(|v| v.as_str())
            .and_then(normalize_hex_color)
            .unwrap_or(def.high),
        normal: obj
            .get("normal")
            .and_then(|v| v.as_str())
            .and_then(normalize_hex_color)
            .unwrap_or(def.normal),
        low: obj
            .get("low")
            .and_then(|v| v.as_str())
            .and_then(normalize_hex_color)
            .unwrap_or(def.low),
    }
}

pub fn sanitize_gradient_spec(val: &Value) -> Option<GradientSpec> {
    let obj = val.as_object()?;
    let raw_stops: Vec<String> = obj
        .get("stops")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str())
                .filter_map(normalize_hex_color)
                .take(6)
                .collect()
        })
        .unwrap_or_default();

    let from = obj
        .get("from")
        .and_then(|v| v.as_str())
        .and_then(normalize_hex_color)
        .or_else(|| raw_stops.first().cloned())
        .unwrap_or_else(|| "#3b82f6".to_string());
    let to = obj
        .get("to")
        .and_then(|v| v.as_str())
        .and_then(normalize_hex_color)
        .or_else(|| raw_stops.last().cloned())
        .unwrap_or_else(|| "#14b8a6".to_string());

    let stops = if raw_stops.len() >= 2 {
        raw_stops
    } else {
        vec![from.clone(), to.clone()]
    };
    let angle_num = obj.get("angle").and_then(|v| v.as_i64()).unwrap_or(135) as i32;
    let angle = if matches!(angle_num, 45 | 90 | 135 | 180) {
        angle_num
    } else {
        135
    };
    Some(GradientSpec {
        from: stops.first().cloned().unwrap_or(from),
        to: stops.last().cloned().unwrap_or(to),
        stops: Some(stops),
        angle: Some(angle),
    })
}

pub fn is_valid_language_code(code: &str) -> bool {
    VALID_LANGUAGES.contains(&code)
}

pub fn resolve_system_language(raw: &str, fallback: &str) -> String {
    let cleaned = raw.trim().replace('_', "-");
    if cleaned.is_empty() {
        return fallback.to_string();
    }
    if let Some(&exact) = VALID_LANGUAGES
        .iter()
        .find(|&&c| c.eq_ignore_ascii_case(&cleaned))
    {
        return exact.to_string();
    }
    let lower = cleaned.to_ascii_lowercase();
    if lower.starts_with("pt-br") {
        return "pt-BR".to_string();
    }
    if lower.starts_with("zh-tw")
        || lower.starts_with("zh-hk")
        || lower.starts_with("zh-mo")
        || lower.starts_with("zh-hant")
    {
        return "zh-TW".to_string();
    }
    if lower.starts_with("zh") {
        return "zh-CN".to_string();
    }
    if lower.starts_with("nb") || lower.starts_with("nn") || lower.starts_with("no") {
        return "no".to_string();
    }
    if lower.starts_with("fil") || lower.starts_with("tl") {
        return "tl".to_string();
    }
    if lower.starts_with("iw") || lower.starts_with("he") {
        return "he".to_string();
    }
    if lower.starts_with("in") || lower.starts_with("id") {
        return "id".to_string();
    }
    let primary = lower.split('-').next().unwrap_or("");
    if let Some(&matched) = VALID_LANGUAGES
        .iter()
        .find(|&&c| c.eq_ignore_ascii_case(primary))
    {
        return matched.to_string();
    }
    fallback.to_string()
}

fn map_legacy_theme_id(raw: &str) -> Option<&'static str> {
    match raw {
        "obsidian" => Some("palette-black"),
        "slate" => Some("palette-gray"),
        "navy" | "indigo" => Some("palette-navy"),
        "blue" => Some("palette-blue"),
        "cyan" => Some("palette-turquoise"),
        "purple" => Some("palette-purple"),
        "pink" => Some("palette-pink"),
        "red" => Some("palette-red"),
        "orange" => Some("palette-orange"),
        "yellow" => Some("palette-yellow"),
        "emerald" | "grass" => Some("palette-green"),
        "lime" => Some("palette-khaki"),
        _ => None,
    }
}

fn map_legacy_icon_preset(raw: &str) -> Option<&'static str> {
    match raw {
        "obsidian" => Some("black"),
        "obsidian-light" => Some("white"),
        "slate" => Some("gray"),
        "navy" | "indigo" => Some("navy"),
        "blue" => Some("blue"),
        "cyan" => Some("turquoise"),
        "purple" => Some("purple"),
        "pink" => Some("pink"),
        "red" => Some("red"),
        "orange" => Some("orange"),
        "yellow" => Some("yellow"),
        "emerald" | "grass" => Some("green"),
        "lime" => Some("khaki"),
        _ => None,
    }
}

pub fn is_valid_theme_id(raw: &str) -> bool {
    let trimmed = raw.trim();
    if map_legacy_theme_id(trimmed).is_some() {
        return true;
    }
    if matches!(
        trimmed,
        "match-icon" | "gradient" | "custom" | "auto" | "backdrop-acrylic" | "backdrop-mica"
    ) {
        return true;
    }
    if let Some(preset) = trimmed.strip_prefix("palette-") {
        return VALID_COLOR_PRESETS.contains(&preset);
    }
    false
}

pub fn normalize_theme_id(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(mapped) = map_legacy_theme_id(trimmed) {
        return mapped.to_string();
    }
    if is_valid_theme_id(trimmed) {
        return trimmed.to_string();
    }
    if VALID_COLOR_PRESETS.contains(&trimmed) {
        return format!("palette-{trimmed}");
    }
    "palette-black".to_string()
}

pub fn is_valid_hhmm(raw: &str) -> bool {
    let b = raw.as_bytes();
    if b.len() != 5 || b[2] != b':' {
        return false;
    }
    let hh = raw[0..2].parse::<u32>().ok();
    let mm = raw[3..5].parse::<u32>().ok();
    matches!((hh, mm), (Some(h), Some(m)) if h < 24 && m < 60)
}

pub fn clamp_zoom(raw: i64) -> i32 {
    raw.clamp(80, 150) as i32
}

pub fn clamp_lead_minutes(raw: i64) -> i32 {
    raw.clamp(1, 180) as i32
}

const MAX_CUSTOM_SHORTCUTS: usize = 64;

pub fn sanitize_custom_shortcuts(val: &Value) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    if let Some(obj) = val.as_object() {
        for (k, v) in obj {
            if out.len() >= MAX_CUSTOM_SHORTCUTS {
                break;
            }
            let key = k.trim();
            if key.is_empty() || key.len() > 64 {
                continue;
            }
            if let Some(binding) = v.as_str() {
                let clean = binding.trim();
                if clean.len() <= 64 {
                    out.insert(key.to_string(), clean.to_string());
                }
            }
        }
    }
    out
}

pub fn sanitize_notification_channels(val: &Value) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    if let Some(obj) = val.as_object() {
        for &event in VALID_NOTIFICATION_EVENTS {
            if let Some(mode) = obj.get(event).and_then(|v| v.as_str())
                && VALID_NOTIFICATION_MODES.contains(&mode)
            {
                out.insert(event.to_string(), mode.to_string());
            }
        }
    }
    out
}

fn parse_bool(raw: Option<&String>) -> bool {
    matches!(raw.map(String::as_str), Some("1" | "true"))
}

pub fn read_settings_from_db(conn: &Connection) -> AppResult<AppSettings> {
    let mut map: HashMap<String, String> = HashMap::new();
    let mut stmt = conn.prepare(
        "SELECT key, value FROM settings WHERE key NOT IN \
         ('sentReminderKeys', 'updaterEtagCache', 'appLockSecretHash', 'appLockRecoveryHash')",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    for row in rows {
        let (k, v) = row?;
        if SETTING_KEYS.contains(&k.as_str()) {
            map.insert(k, v);
        }
    }

    let theme_mode = match map.get("themeMode").map(String::as_str) {
        Some("light") => "light".to_string(),
        Some("dark") => "dark".to_string(),
        _ => "system".to_string(),
    };

    let raw_theme_id = map.get("themeId").map(String::as_str).unwrap_or("gradient");
    let explicit_backdrop = map.get("windowBackdrop").and_then(|v| match v.as_str() {
        "none" => Some("none".to_string()),
        "acrylic" => Some("acrylic".to_string()),
        "mica" => Some("mica".to_string()),
        _ => None,
    });
    let (theme_id, window_backdrop) = match raw_theme_id.trim() {
        "backdrop-acrylic" => (
            "palette-black".to_string(),
            Some(explicit_backdrop.unwrap_or_else(|| "acrylic".to_string())),
        ),
        "backdrop-mica" => (
            "palette-black".to_string(),
            Some(explicit_backdrop.unwrap_or_else(|| "mica".to_string())),
        ),
        other => (normalize_theme_id(other), explicit_backdrop),
    };

    let language = map
        .get("language")
        .filter(|l| is_valid_language_code(l))
        .cloned()
        .unwrap_or_else(|| "en".to_string());

    let auto_update_check = match map.get("autoUpdateCheck") {
        None => true,
        Some(v) => v == "1" || v == "true",
    };

    let mut settings = AppSettings {
        theme_mode,
        theme_id,
        window_backdrop,
        sidebar_collapsed: parse_bool(map.get("sidebarCollapsed")),
        theme_customized: parse_bool(map.get("themeCustomized")),
        language,
        auto_update_check,
        ..AppSettings::default()
    };

    if let Some(raw) = map.get("customThemeColor")
        && let Some(hex) = normalize_hex_color(raw)
    {
        settings.custom_theme_color = Some(hex);
    }

    if let Some(raw) = map.get("themeGradient")
        && let Ok(parsed) = serde_json::from_str::<Value>(raw)
    {
        settings.theme_gradient = sanitize_gradient_spec(&parsed);
    }

    if let Some(mode) = map.get("buttonTextColorMode")
        && matches!(mode.as_str(), "auto" | "white" | "black" | "custom")
    {
        settings.button_text_color_mode = Some(mode.clone());
    }

    if let Some(raw) = map.get("customButtonTextColor")
        && let Some(hex) = normalize_hex_color(raw)
    {
        settings.custom_button_text_color = Some(hex);
    }

    if let Some(mode) = map.get("appIconMode")
        && matches!(
            mode.as_str(),
            "match-theme" | "preset" | "gradient" | "custom"
        )
    {
        settings.app_icon_mode = Some(mode.clone());
    } else if let Some(legacy_id) = map.get("appIconId")
        && legacy_id != "match-theme"
    {
        match legacy_id.as_str() {
            "custom" => settings.app_icon_mode = Some("custom".to_string()),
            "gradient" => settings.app_icon_mode = Some("gradient".to_string()),
            other => {
                settings.app_icon_mode = Some("preset".to_string());
                let mapped = map_legacy_icon_preset(other).unwrap_or(other);
                settings.app_icon_preset_id = Some(mapped.to_string());
            }
        }
    }

    if let Some(preset_raw) = map.get("appIconPresetId") {
        let mapped = map_legacy_icon_preset(preset_raw).unwrap_or(preset_raw);
        if VALID_COLOR_PRESETS.contains(&mapped) {
            settings.app_icon_preset_id = Some(mapped.to_string());
        }
    }

    if let Some(raw) = map.get("customIconColor")
        && let Some(hex) = normalize_hex_color(raw)
    {
        settings.custom_icon_color = Some(hex);
    }

    if let Some(raw) = map.get("appIconGradient")
        && let Ok(parsed) = serde_json::from_str::<Value>(raw)
    {
        settings.app_icon_gradient = sanitize_gradient_spec(&parsed);
    }

    if let Some(raw) = map.get("zoomPercent")
        && let Ok(n) = raw.parse::<i64>()
    {
        settings.zoom_percent = Some(clamp_zoom(n));
    }

    if let Some(raw) = map.get("highContrast") {
        settings.high_contrast = Some(raw == "1" || raw == "true");
    }
    if let Some(raw) = map.get("reducedMotion") {
        settings.reduced_motion = Some(raw == "1" || raw == "true");
    }
    if let Some(raw) = map.get("strongFocusRing") {
        settings.strong_focus_ring = Some(raw == "1" || raw == "true");
    }

    if let Some(cb) = map.get("closeBehavior")
        && matches!(cb.as_str(), "tray" | "quit")
    {
        settings.close_behavior = Some(cb.clone());
    }
    if parse_bool(map.get("launchAtStartup")) {
        settings.launch_at_startup = Some(true);
    }
    if parse_bool(map.get("launchMinimizedToTray")) {
        settings.launch_minimized_to_tray = Some(true);
    }
    if let Some(raw) = map.get("globalQuickAddShortcut") {
        settings.global_quick_add_shortcut = Some(raw == "1" || raw == "true");
    }
    if let Some(raw) = map.get("globalQuickAddShortcutKey")
        && !raw.is_empty()
    {
        settings.global_quick_add_shortcut_key = Some(raw.clone());
    }
    if let Some(raw) = map.get("globalShortcutsEnabled") {
        settings.global_shortcuts_enabled = Some(raw == "1" || raw == "true");
    }
    if let Some(raw) = map.get("chordNavigationEnabled") {
        settings.chord_navigation_enabled = Some(raw == "1" || raw == "true");
    }
    if let Some(raw) = map.get("customShortcuts")
        && let Ok(parsed) = serde_json::from_str::<Value>(raw)
    {
        let sanitized = sanitize_custom_shortcuts(&parsed);
        if !sanitized.is_empty() {
            settings.custom_shortcuts = Some(sanitized);
        }
    }

    if parse_bool(map.get("onedriveAutoSync")) {
        settings.onedrive_auto_sync = Some(true);
    }
    if let Some(path) = map.get("onedriveCustomPath") {
        let trimmed = path.trim();
        if !trimmed.is_empty() {
            settings.onedrive_custom_path = Some(trimmed.to_string());
        }
    }
    if parse_bool(map.get("onboardingCompleted")) {
        settings.onboarding_completed = Some(true);
    }

    if let Some(profile) = map.get("notificationProfile")
        && matches!(
            profile.as_str(),
            "balanced" | "all" | "focus" | "silent_inapp" | "custom"
        )
    {
        settings.notification_profile = Some(profile.clone());
    }
    if let Some(raw) = map.get("notificationLeadMinutes")
        && let Ok(n) = raw.parse::<i64>()
    {
        settings.notification_lead_minutes = Some(clamp_lead_minutes(n));
    }
    if let Some(raw) = map.get("notificationChannels")
        && let Ok(parsed) = serde_json::from_str::<Value>(raw)
    {
        let sanitized = sanitize_notification_channels(&parsed);
        if !sanitized.is_empty() {
            settings.notification_channels = Some(sanitized);
        }
    }

    if let Some(d) = map.get("listDensity")
        && matches!(d.as_str(), "compact" | "comfortable" | "spacious")
    {
        settings.list_density = Some(d.clone());
    }
    if let Some(raw) = map.get("showMenuCounts") {
        if raw == "0" || raw == "false" {
            settings.show_menu_counts = Some(false);
        } else if raw == "1" || raw == "true" {
            settings.show_menu_counts = Some(true);
        }
    }
    if let Some(v) = map.get("weekStartsOn")
        && matches!(v.as_str(), "monday" | "sunday" | "saturday")
    {
        settings.week_starts_on = Some(v.clone());
    }
    if let Some(v) = map.get("timeFormat")
        && matches!(v.as_str(), "24h" | "12h")
    {
        settings.time_format = Some(v.clone());
    }
    if let Some(v) = map.get("defaultStartupView")
        && matches!(v.as_str(), "all" | "today" | "important")
    {
        settings.default_startup_view = Some(v.clone());
    }
    if let Some(v) = map.get("defaultLayoutMode")
        && matches!(v.as_str(), "list" | "kanban" | "calendar")
    {
        settings.default_layout_mode = Some(v.clone());
    }
    if let Some(v) = map.get("defaultPriority")
        && matches!(v.as_str(), "low" | "normal" | "high")
    {
        settings.default_priority = Some(v.clone());
    }
    if let Some(raw) = map.get("priorityColors")
        && let Ok(parsed) = serde_json::from_str::<Value>(raw)
        && parsed.is_object()
    {
        settings.priority_colors = Some(sanitize_priority_colors_value(&parsed));
    }
    if let Some(v) = map.get("completedTaskBehavior")
        && matches!(v.as_str(), "show" | "bottom" | "hide")
    {
        settings.completed_task_behavior = Some(v.clone());
    }
    if let Some(raw) = map.get("confirmBeforeDelete") {
        if raw == "1" || raw == "true" {
            settings.confirm_before_delete = Some(true);
        } else if raw == "0" || raw == "false" {
            settings.confirm_before_delete = Some(false);
        }
    }
    if let Some(raw) = map.get("trashAutoPurgeDays")
        && let Ok(n) = raw.parse::<i32>()
        && matches!(n, 0 | 7 | 30 | 90)
    {
        settings.trash_auto_purge_days = Some(n);
    }

    if parse_bool(map.get("quietHoursEnabled")) {
        settings.quiet_hours_enabled = Some(true);
    }
    if let Some(v) = map.get("quietHoursStart")
        && is_valid_hhmm(v)
    {
        settings.quiet_hours_start = Some(v.clone());
    }
    if let Some(v) = map.get("quietHoursEnd")
        && is_valid_hhmm(v)
    {
        settings.quiet_hours_end = Some(v.clone());
    }
    if let Some(raw) = map.get("notificationSoundEnabled") {
        if raw == "0" || raw == "false" {
            settings.notification_sound_enabled = Some(false);
        } else if raw == "1" || raw == "true" {
            settings.notification_sound_enabled = Some(true);
        }
    }
    if parse_bool(map.get("dailyDigestEnabled")) {
        settings.daily_digest_enabled = Some(true);
    }
    if let Some(v) = map.get("dailyDigestTime")
        && is_valid_hhmm(v)
    {
        settings.daily_digest_time = Some(v.clone());
    }

    if parse_bool(map.get("appLockEnabled")) {
        settings.app_lock_enabled = Some(true);
    }
    if let Some(v) = map.get("appLockType")
        && matches!(v.as_str(), "pin4" | "pin6" | "pin8" | "password")
    {
        settings.app_lock_type = Some(v.clone());
    }
    if let Some(raw) = map.get("appLockAutoLockMinutes")
        && let Ok(n) = raw.parse::<i32>()
        && matches!(n, 0 | 1 | 5 | 15 | 30 | 60)
    {
        settings.app_lock_auto_lock_minutes = Some(n);
    }
    if parse_bool(map.get("appLockOnMinimize")) {
        settings.app_lock_on_minimize = Some(true);
    }

    Ok(settings)
}

pub fn apply_settings_patch_to_db(conn: &Connection, patch: &Value) -> AppResult<()> {
    let Some(obj) = patch.as_object() else {
        return Ok(());
    };
    let mut stmt = conn.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)")?;

    if let Some(mode) = obj.get("themeMode").and_then(|v| v.as_str())
        && matches!(mode, "light" | "dark" | "system")
    {
        stmt.execute(params!["themeMode", mode])?;
    }

    if let Some(theme_id) = obj.get("themeId").and_then(|v| v.as_str())
        && is_valid_theme_id(theme_id)
    {
        match theme_id.trim() {
            "backdrop-acrylic" => {
                stmt.execute(params!["themeId", "palette-black"])?;
                if obj.get("windowBackdrop").is_none() {
                    stmt.execute(params!["windowBackdrop", "acrylic"])?;
                }
            }
            "backdrop-mica" => {
                stmt.execute(params!["themeId", "palette-black"])?;
                if obj.get("windowBackdrop").is_none() {
                    stmt.execute(params!["windowBackdrop", "mica"])?;
                }
            }
            other => {
                let normalized = normalize_theme_id(other);
                stmt.execute(params!["themeId", normalized])?;
            }
        }
    }

    if let Some(backdrop) = obj.get("windowBackdrop").and_then(|v| v.as_str())
        && matches!(backdrop, "none" | "acrylic" | "mica")
    {
        stmt.execute(params!["windowBackdrop", backdrop])?;
    }

    if let Some(hex_raw) = obj.get("customThemeColor").and_then(|v| v.as_str())
        && let Some(hex) = normalize_hex_color(hex_raw)
    {
        stmt.execute(params!["customThemeColor", hex])?;
    }

    if let Some(grad_val) = obj.get("themeGradient")
        && let Some(spec) = sanitize_gradient_spec(grad_val)
    {
        let json = serde_json::to_string(&spec).unwrap_or_default();
        stmt.execute(params!["themeGradient", json])?;
    }

    if let Some(mode) = obj.get("buttonTextColorMode").and_then(|v| v.as_str())
        && matches!(mode, "auto" | "white" | "black" | "custom")
    {
        stmt.execute(params!["buttonTextColorMode", mode])?;
    }

    if let Some(hex_raw) = obj.get("customButtonTextColor").and_then(|v| v.as_str())
        && let Some(hex) = normalize_hex_color(hex_raw)
    {
        stmt.execute(params!["customButtonTextColor", hex])?;
    }

    if let Some(mode) = obj.get("appIconMode").and_then(|v| v.as_str())
        && matches!(mode, "match-theme" | "preset" | "gradient" | "custom")
    {
        stmt.execute(params!["appIconMode", mode])?;
    }

    if let Some(preset) = obj.get("appIconPresetId").and_then(|v| v.as_str()) {
        let mapped = map_legacy_icon_preset(preset).unwrap_or(preset);
        if VALID_COLOR_PRESETS.contains(&mapped) {
            stmt.execute(params!["appIconPresetId", mapped])?;
        }
    }

    if let Some(hex_raw) = obj.get("customIconColor").and_then(|v| v.as_str())
        && let Some(hex) = normalize_hex_color(hex_raw)
    {
        stmt.execute(params!["customIconColor", hex])?;
    }

    if let Some(grad_val) = obj.get("appIconGradient")
        && let Some(spec) = sanitize_gradient_spec(grad_val)
    {
        let json = serde_json::to_string(&spec).unwrap_or_default();
        stmt.execute(params!["appIconGradient", json])?;
    }

    if let Some(zoom) = obj.get("zoomPercent").and_then(|v| v.as_f64())
        && zoom.is_finite()
    {
        let clamped = clamp_zoom(zoom.round() as i64);
        stmt.execute(params!["zoomPercent", clamped.to_string()])?;
    }

    // Security note: appLock* keys are intentionally excluded from regular settings patches
    let bool_fields = [
        "sidebarCollapsed",
        "themeCustomized",
        "autoUpdateCheck",
        "onedriveAutoSync",
        "onboardingCompleted",
        "highContrast",
        "reducedMotion",
        "strongFocusRing",
        "showMenuCounts",
        "launchAtStartup",
        "launchMinimizedToTray",
        "globalQuickAddShortcut",
        "globalShortcutsEnabled",
        "chordNavigationEnabled",
        "confirmBeforeDelete",
        "quietHoursEnabled",
        "notificationSoundEnabled",
        "dailyDigestEnabled",
    ];
    for field in bool_fields {
        if let Some(flag) = obj.get(field).and_then(|v| v.as_bool()) {
            stmt.execute(params![field, if flag { "1" } else { "0" }])?;
        }
    }

    if let Some(cb) = obj.get("closeBehavior").and_then(|v| v.as_str())
        && matches!(cb, "ask" | "tray" | "quit")
    {
        stmt.execute(params!["closeBehavior", cb])?;
    }

    if let Some(lang) = obj.get("language").and_then(|v| v.as_str()) {
        let canonical = resolve_system_language(lang, "");
        if is_valid_language_code(&canonical) {
            stmt.execute(params!["language", canonical])?;
        }
    }

    if let Some(path) = obj.get("onedriveCustomPath").and_then(|v| v.as_str()) {
        let trimmed: String = path.trim().chars().take(500).collect();
        if trimmed.is_empty() {
            stmt.execute(params!["onedriveCustomPath", ""])?;
        } else if let Ok(safe) = crate::security::allowlist::assert_safe_local_sync_folder(&trimmed)
        {
            stmt.execute(params![
                "onedriveCustomPath",
                safe.to_string_lossy().as_ref()
            ])?;
        }
    }

    if let Some(key) = obj
        .get("globalQuickAddShortcutKey")
        .and_then(|v| v.as_str())
    {
        let trimmed: String = key.trim().chars().take(64).collect();
        if !trimmed.is_empty() {
            stmt.execute(params!["globalQuickAddShortcutKey", trimmed])?;
        }
    }

    if let Some(shortcuts_val) = obj.get("customShortcuts")
        && shortcuts_val.is_object()
    {
        let sanitized = sanitize_custom_shortcuts(shortcuts_val);
        let json = serde_json::to_string(&sanitized).unwrap_or_else(|_| "{}".to_string());
        stmt.execute(params!["customShortcuts", json])?;
    }

    if let Some(profile) = obj.get("notificationProfile").and_then(|v| v.as_str())
        && matches!(
            profile,
            "balanced" | "all" | "focus" | "silent_inapp" | "custom"
        )
    {
        stmt.execute(params!["notificationProfile", profile])?;
    }

    if let Some(lead) = obj.get("notificationLeadMinutes").and_then(|v| v.as_f64())
        && lead.is_finite()
    {
        let clamped = clamp_lead_minutes(lead.round() as i64);
        stmt.execute(params!["notificationLeadMinutes", clamped.to_string()])?;
    }

    if let Some(channels_val) = obj.get("notificationChannels")
        && channels_val.is_object()
    {
        let sanitized = sanitize_notification_channels(channels_val);
        let json = serde_json::to_string(&sanitized).unwrap_or_else(|_| "{}".to_string());
        stmt.execute(params!["notificationChannels", json])?;
    }

    if let Some(d) = obj.get("listDensity").and_then(|v| v.as_str())
        && matches!(d, "compact" | "comfortable" | "spacious")
    {
        stmt.execute(params!["listDensity", d])?;
    }

    if let Some(v) = obj.get("weekStartsOn").and_then(|v| v.as_str())
        && matches!(v, "monday" | "sunday" | "saturday")
    {
        stmt.execute(params!["weekStartsOn", v])?;
    }

    if let Some(v) = obj.get("timeFormat").and_then(|v| v.as_str())
        && matches!(v, "24h" | "12h")
    {
        stmt.execute(params!["timeFormat", v])?;
    }

    if let Some(v) = obj.get("defaultStartupView").and_then(|v| v.as_str())
        && matches!(v, "all" | "today" | "important")
    {
        stmt.execute(params!["defaultStartupView", v])?;
    }

    if let Some(v) = obj.get("defaultLayoutMode").and_then(|v| v.as_str())
        && matches!(v, "list" | "kanban" | "calendar")
    {
        stmt.execute(params!["defaultLayoutMode", v])?;
    }

    if let Some(v) = obj.get("defaultPriority").and_then(|v| v.as_str())
        && matches!(v, "low" | "normal" | "high")
    {
        stmt.execute(params!["defaultPriority", v])?;
    }

    if let Some(colors_val) = obj.get("priorityColors")
        && colors_val.is_object()
    {
        let sanitized = sanitize_priority_colors_value(colors_val);
        let json = serde_json::to_string(&sanitized).unwrap_or_default();
        stmt.execute(params!["priorityColors", json])?;
    }

    if let Some(v) = obj.get("completedTaskBehavior").and_then(|v| v.as_str())
        && matches!(v, "show" | "bottom" | "hide")
    {
        stmt.execute(params!["completedTaskBehavior", v])?;
    }

    if let Some(days) = obj.get("trashAutoPurgeDays").and_then(|v| v.as_i64())
        && matches!(days, 0 | 7 | 30 | 90)
    {
        stmt.execute(params!["trashAutoPurgeDays", days.to_string()])?;
    }

    if let Some(v) = obj.get("quietHoursStart").and_then(|v| v.as_str()) {
        let trimmed = v.trim();
        if is_valid_hhmm(trimmed) {
            stmt.execute(params!["quietHoursStart", trimmed])?;
        }
    }

    if let Some(v) = obj.get("quietHoursEnd").and_then(|v| v.as_str()) {
        let trimmed = v.trim();
        if is_valid_hhmm(trimmed) {
            stmt.execute(params!["quietHoursEnd", trimmed])?;
        }
    }

    if let Some(v) = obj.get("dailyDigestTime").and_then(|v| v.as_str()) {
        let trimmed = v.trim();
        if is_valid_hhmm(trimmed) {
            stmt.execute(params!["dailyDigestTime", trimmed])?;
        }
    }

    Ok(())
}
