//! Windows 11 Voice Typing (Dictation) support matrix, registry privacy probe,
//! and WinRT / Win32 launcher.
//!
//! 100% zero-bundled-model, zero-AI: delegates voice recognition to the built-in
//! Windows 11 Voice Typing shell (`Win + H` / `CoreInputViewKind::Dictation`),
//! only on languages officially supported by Microsoft Windows 11 Voice Typing.

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

/// Official Microsoft Windows 11 Voice Typing supported language codes mapped onto
/// our 73 app locales. Any locale NOT in this list hides the Mic button completely.
pub const SUPPORTED_WINDOWS_DICTATION_LOCALES: &[&str] = &[
    "bg", "cs", "da", "de", "en", "es", "et", "fi", "fr", "gu", "hi", "hr", "hu", "it", "ja", "ko",
    "lt", "lv", "mr", "nl", "no", "pl", "pt", "pt-BR", "ro", "ru", "sk", "sl", "sv", "ta", "te",
    "th", "tr", "vi", "zh-CN", "zh-TW",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DictationStatus {
    pub supported_for_locale: bool,
    pub is_windows: bool,
    pub online_speech_enabled: Option<bool>,
    pub privacy_settings_uri: String,
    pub language_settings_uri: String,
    pub shortcut_hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DictationLaunchResult {
    pub launched: bool,
    pub method: String,
    pub online_speech_enabled: Option<bool>,
}

pub fn is_locale_supported_for_windows_dictation(lang: &str) -> bool {
    let trimmed = lang.trim();
    SUPPORTED_WINDOWS_DICTATION_LOCALES
        .iter()
        .any(|&code| code.eq_ignore_ascii_case(trimmed))
}

/// Reads `HKCU\Software\Microsoft\Speech_OneCore\Settings\OnlineSpeechPrivacy\HasAccepted`.
/// Returns `Some(true)` if accepted, `Some(false)` if explicitly disabled/unset (`0`),
/// or `None` if unavailable on non-Windows or missing registry key.
pub fn read_windows_online_speech_privacy() -> Option<bool> {
    #[cfg(windows)]
    {
        use windows::Win32::System::Registry::{
            HKEY, HKEY_CURRENT_USER, KEY_READ, REG_DWORD, RegCloseKey, RegOpenKeyExW,
            RegQueryValueExW,
        };
        use windows::core::w;

        let mut hkey = HKEY::default();
        let open_res = unsafe {
            RegOpenKeyExW(
                HKEY_CURRENT_USER,
                w!("Software\\Microsoft\\Speech_OneCore\\Settings\\OnlineSpeechPrivacy"),
                Some(0),
                KEY_READ,
                &mut hkey,
            )
        };
        if open_res.is_err() {
            return Some(false);
        }

        let mut val: u32 = 0;
        let mut byte_len = std::mem::size_of::<u32>() as u32;
        let mut reg_type = REG_DWORD;
        let query_res = unsafe {
            RegQueryValueExW(
                hkey,
                w!("HasAccepted"),
                None,
                Some(&mut reg_type),
                Some((&mut val as *mut u32) as *mut u8),
                Some(&mut byte_len),
            )
        };
        let _ = unsafe { RegCloseKey(hkey) };
        if query_res.is_ok() {
            Some(val != 0)
        } else {
            Some(false)
        }
    }

    #[cfg(not(windows))]
    {
        None
    }
}

pub fn get_dictation_status(lang: &str) -> DictationStatus {
    DictationStatus {
        supported_for_locale: is_locale_supported_for_windows_dictation(lang),
        is_windows: cfg!(windows),
        online_speech_enabled: read_windows_online_speech_privacy(),
        privacy_settings_uri: "ms-settings:privacy-speech".to_string(),
        language_settings_uri: "ms-settings:regionlanguage".to_string(),
        shortcut_hint: "Win + H".to_string(),
    }
}

/// Launches Windows 11 Voice Typing on the main UI thread while our window is focused.
/// Stage 1: Official WinRT `CoreInputView::GetForCurrentView()?.TryShowWithKind(Dictation)`.
/// Stage 2: If Win32 HWND has no UWP CoreWindow, verifies foreground HWND belongs to our
///          own process PID and dispatches the native `Win + H` shell trigger via `SendInput`.
pub fn launch_windows_dictation(app: &AppHandle, lang: &str) -> DictationLaunchResult {
    let online_speech = read_windows_online_speech_privacy();
    if !cfg!(windows) || !is_locale_supported_for_windows_dictation(lang) {
        return DictationLaunchResult {
            launched: false,
            method: "unsupported".to_string(),
            online_speech_enabled: online_speech,
        };
    }

    #[cfg(windows)]
    {
        let (tx, rx) = std::sync::mpsc::channel::<(bool, &'static str)>();
        let schedule_ok = app.run_on_main_thread(move || {
            let outcome = trigger_dictation_on_ui_thread();
            let _ = tx.send(outcome);
        });
        if schedule_ok.is_ok()
            && let Ok((launched, method)) = rx.recv_timeout(std::time::Duration::from_millis(800))
        {
            return DictationLaunchResult {
                launched,
                method: method.to_string(),
                online_speech_enabled: online_speech,
            };
        }
        DictationLaunchResult {
            launched: false,
            method: "timeout".to_string(),
            online_speech_enabled: online_speech,
        }
    }

    #[cfg(not(windows))]
    {
        let _ = app;
        DictationLaunchResult {
            launched: false,
            method: "unsupported".to_string(),
            online_speech_enabled: online_speech,
        }
    }
}

#[cfg(windows)]
fn trigger_dictation_on_ui_thread() -> (bool, &'static str) {
    use windows::UI::ViewManagement::Core::{CoreInputView, CoreInputViewKind};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput,
        VIRTUAL_KEY, VK_H, VK_LWIN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};

    // Stage 1: Official WinRT CoreInputViewKind::Dictation
    if let Ok(view) = CoreInputView::GetForCurrentView()
        && let Ok(true) = view.TryShowWithKind(CoreInputViewKind::Dictation)
    {
        return (true, "core_input_view");
    }

    // Stage 2: Strictly verify OUR process owns the active foreground window before sending Win+H
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return (false, "not_foreground");
        }
        let mut fg_pid: u32 = 0;
        GetWindowThreadProcessId(fg, Some(&mut fg_pid));
        if fg_pid != std::process::id() {
            return (false, "not_foreground");
        }

        let make_key = |vk: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };

        let inputs = [
            make_key(VK_LWIN, KEYBD_EVENT_FLAGS(0)),
            make_key(VK_H, KEYBD_EVENT_FLAGS(0)),
            make_key(VK_H, KEYEVENTF_KEYUP),
            make_key(VK_LWIN, KEYEVENTF_KEYUP),
        ];

        let sent = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        if sent == inputs.len() as u32 {
            (true, "win_h_shell")
        } else {
            (false, "send_input_failed")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_dictation_locale_matrix_matches_microsoft_support_and_hides_unsupported() {
        for supported in [
            "tr", "en", "de", "fr", "es", "ja", "ko", "zh-CN", "pt-BR", "hi", "vi",
        ] {
            assert!(
                is_locale_supported_for_windows_dictation(supported),
                "Expected Windows 11 dictation support for {supported}"
            );
        }
        for unsupported in [
            "ar", "fa", "he", "uk", "sw", "am", "af", "uz", "kk", "az", "ka", "bn",
        ] {
            assert!(
                !is_locale_supported_for_windows_dictation(unsupported),
                "Expected Windows 11 dictation hidden for unsupported locale {unsupported}"
            );
        }
    }
}
