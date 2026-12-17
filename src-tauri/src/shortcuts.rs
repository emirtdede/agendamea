use std::sync::Mutex;

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::models::PendingUiIntent;
use crate::shell_win::show_main_window_with_intent;

pub const DEFAULT_QUICK_ADD_KEY: &str = "CommandOrControl+Alt+N";

pub const QUICK_ADD_FALLBACK_CANDIDATES: &[&str] = &[
    "CommandOrControl+Alt+N",
    "CommandOrControl+Shift+Alt+N",
    "CommandOrControl+Alt+Shift+T",
    "CommandOrControl+Alt+T",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutStatus {
    pub quick_add_enabled: bool,
    pub quick_add_key: String,
    pub quick_add_registered: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutAutoResolveResult {
    pub ok: bool,
    pub resolved_any: bool,
    pub quick_add_enabled: bool,
    pub quick_add_key: String,
    pub quick_add_registered: bool,
}

struct ShortcutInner {
    enabled: bool,
    key: String,
    registered: bool,
    currently_bound: Option<String>,
}

pub struct ShortcutManager {
    inner: Mutex<ShortcutInner>,
}

impl ShortcutManager {
    pub fn new(enabled: bool, key: String) -> Self {
        let clean_key = if key.trim().is_empty() {
            DEFAULT_QUICK_ADD_KEY.to_string()
        } else {
            key.trim().to_string()
        };
        Self {
            inner: Mutex::new(ShortcutInner {
                enabled,
                key: clean_key,
                registered: !enabled,
                currently_bound: None,
            }),
        }
    }

    pub fn sync_quick_add(
        &self,
        app: &AppHandle,
        enabled_opt: Option<bool>,
        key_opt: Option<&str>,
        auto_fallback: bool,
    ) -> ShortcutStatus {
        let mut st = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };

        let desired_enabled = enabled_opt.unwrap_or(st.enabled);
        let desired_key = key_opt
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.len() <= 64)
            .map(ToString::to_string)
            .unwrap_or_else(|| st.key.clone());

        // Fast no-op path: avoid tearing down and re-registering an identical live OS hotkey!
        if st.enabled == desired_enabled
            && st.key == desired_key
            && (!desired_enabled
                || (st.registered && st.currently_bound.as_deref() == Some(desired_key.as_str())))
        {
            return ShortcutStatus {
                quick_add_enabled: st.enabled,
                quick_add_key: st.key.clone(),
                quick_add_registered: st.registered,
            };
        }

        let prev_key = st.key.clone();
        let prev_bound = st.currently_bound.take();
        if let Some(ref prev) = prev_bound {
            let _ = app
                .global_shortcut()
                .unregister(normalize_tauri_shortcut(prev).as_str());
        }

        st.enabled = desired_enabled;
        if !st.enabled {
            st.key = desired_key;
            st.registered = true;
            return ShortcutStatus {
                quick_add_enabled: false,
                quick_add_key: st.key.clone(),
                quick_add_registered: true,
            };
        }

        let mut registered = try_register_quick_add(app, &desired_key);
        if registered {
            st.key = desired_key.clone();
            st.currently_bound = Some(desired_key);
        } else if auto_fallback && desired_key.eq_ignore_ascii_case(DEFAULT_QUICK_ADD_KEY) {
            st.key = desired_key;
            for &candidate in QUICK_ADD_FALLBACK_CANDIDATES {
                if candidate.eq_ignore_ascii_case(&st.key) {
                    continue;
                }
                if try_register_quick_add(app, candidate) {
                    st.key = candidate.to_string();
                    st.currently_bound = Some(candidate.to_string());
                    registered = true;
                    break;
                }
            }
        } else if key_opt.is_some()
            && prev_bound.is_some()
            && try_register_quick_add(app, &prev_key)
        {
            // Roll back to previous working shortcut when an explicit new key fails registration
            st.key = prev_key.clone();
            st.currently_bound = Some(prev_key);
            st.registered = true;
            return ShortcutStatus {
                quick_add_enabled: true,
                quick_add_key: st.key.clone(),
                quick_add_registered: false,
            };
        } else {
            st.key = desired_key;
        }

        st.registered = registered;
        ShortcutStatus {
            quick_add_enabled: st.enabled,
            quick_add_key: st.key.clone(),
            quick_add_registered: st.registered,
        }
    }

    pub fn get_status(&self, app: &AppHandle) -> ShortcutStatus {
        let mut st = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if st.enabled
            && !st.registered
            && !st.key.is_empty()
            && try_register_quick_add(app, &st.key)
        {
            st.currently_bound = Some(st.key.clone());
            st.registered = true;
        }
        ShortcutStatus {
            quick_add_enabled: st.enabled,
            quick_add_key: st.key.clone(),
            quick_add_registered: st.registered,
        }
    }

    pub fn auto_resolve(&self, app: &AppHandle) -> ShortcutAutoResolveResult {
        let mut st = match self.inner.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let mut resolved_any = false;
        if st.enabled && !st.registered {
            if !st.key.is_empty() && try_register_quick_add(app, &st.key) {
                st.currently_bound = Some(st.key.clone());
                st.registered = true;
                resolved_any = true;
            } else {
                for &candidate in QUICK_ADD_FALLBACK_CANDIDATES {
                    if try_register_quick_add(app, candidate) {
                        st.key = candidate.to_string();
                        st.currently_bound = Some(candidate.to_string());
                        st.registered = true;
                        resolved_any = true;
                        break;
                    }
                }
            }
        }
        ShortcutAutoResolveResult {
            ok: st.registered,
            resolved_any,
            quick_add_enabled: st.enabled,
            quick_add_key: st.key.clone(),
            quick_add_registered: st.registered,
        }
    }

    pub fn snapshot(&self) -> (bool, String) {
        match self.inner.lock() {
            Ok(st) => (st.enabled, st.key.clone()),
            Err(_) => (true, DEFAULT_QUICK_ADD_KEY.to_string()),
        }
    }
}

fn normalize_tauri_shortcut(raw: &str) -> String {
    raw.replace("CommandOrControl", "CmdOrCtrl")
}

fn try_register_quick_add(app: &AppHandle, key: &str) -> bool {
    let normalized = normalize_tauri_shortcut(key);
    app.global_shortcut()
        .on_shortcut(normalized.as_str(), |app_handle, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                show_main_window_with_intent(app_handle, Some(PendingUiIntent::FocusQuickAdd));
            }
        })
        .is_ok()
}
