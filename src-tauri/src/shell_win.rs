use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::error::{AppError, AppResult};
use crate::models::{PendingUiIntent, TrayLabels};
use crate::security::allowlist::is_allowed_external_url;

pub const APP_USER_MODEL_ID: &str = "dev.vellium.agendamea";

/// Detects whether the current process is running inside a Microsoft Store MSIX package
/// using native Win32 `GetCurrentPackageFullName` (with `AGENDAMEA_WINDOWS_STORE=1` test override).
pub fn is_windows_store_runtime() -> bool {
    if std::env::var("AGENDAMEA_WINDOWS_STORE")
        .ok()
        .is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true"))
    {
        return true;
    }

    #[cfg(windows)]
    {
        use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
        use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
        let mut length: u32 = 0;
        let err = unsafe { GetCurrentPackageFullName(&mut length, None) };
        err == ERROR_INSUFFICIENT_BUFFER || (err.0 == 0 && length > 0)
    }

    #[cfg(not(windows))]
    {
        false
    }
}

pub fn set_app_user_model_id() {
    #[cfg(windows)]
    {
        if is_windows_store_runtime() {
            return;
        }
        use windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID;
        use windows::core::HSTRING;
        let aumid = HSTRING::from(APP_USER_MODEL_ID);
        let _ = unsafe { SetCurrentProcessExplicitAppUserModelID(&aumid) };
    }
}

pub fn detect_os_locale() -> String {
    #[cfg(windows)]
    {
        use windows::Win32::Globalization::GetUserDefaultLocaleName;
        let mut buf = [0u16; 85];
        let len = unsafe { GetUserDefaultLocaleName(&mut buf) };
        if len > 1 {
            let s = String::from_utf16_lossy(&buf[..(len as usize - 1)]);
            if !s.trim().is_empty() {
                return s;
            }
        }
    }
    std::env::var("LANG")
        .ok()
        .map(|v| v.split('.').next().unwrap_or("en").replace('_', "-"))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "en".to_string())
}

pub fn apply_launch_at_startup(enabled: bool, minimized_to_tray: bool) -> bool {
    #[cfg(windows)]
    {
        if is_windows_store_runtime() {
            apply_msix_startup_task(enabled);
            return enabled;
        }

        use windows::Win32::System::Registry::{
            HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ, RegCloseKey, RegDeleteValueW,
            RegOpenKeyExW, RegSetValueExW,
        };
        use windows::core::w;

        let mut hkey = HKEY::default();
        let open_res = unsafe {
            RegOpenKeyExW(
                HKEY_CURRENT_USER,
                w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run"),
                Some(0),
                KEY_SET_VALUE,
                &mut hkey,
            )
        };
        if open_res.is_ok() {
            if enabled {
                if let Ok(exe) = std::env::current_exe() {
                    let cmd = if minimized_to_tray {
                        format!("\"{}\" --tray", exe.to_string_lossy())
                    } else {
                        format!("\"{}\"", exe.to_string_lossy())
                    };
                    let wide: Vec<u16> = cmd.encode_utf16().chain(std::iter::once(0)).collect();
                    let bytes = unsafe {
                        std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2)
                    };
                    let _ = unsafe {
                        RegSetValueExW(hkey, w!("Agendamea"), Some(0), REG_SZ, Some(bytes))
                    };
                }
            } else {
                let _ = unsafe { RegDeleteValueW(hkey, w!("Agendamea")) };
            }
            let _ = unsafe { RegCloseKey(hkey) };
        }
        enabled
    }

    #[cfg(not(windows))]
    {
        let _ = (enabled, minimized_to_tray);
        false
    }
}

#[cfg(windows)]
fn apply_msix_startup_task(enabled: bool) {
    use windows::ApplicationModel::StartupTask;
    use windows::core::HSTRING;

    let task_id = HSTRING::from("AgendameaStartup");
    if let Ok(op) = StartupTask::GetAsync(&task_id)
        && let Ok(task) = op.join()
    {
        if enabled {
            if let Ok(req) = task.RequestEnableAsync() {
                let _ = req.join();
            }
        } else {
            let _ = task.Disable();
        }
    }
}

pub fn show_native_notification(
    app: &AppHandle,
    title: &str,
    body: &str,
    todo_id: Option<String>,
    icon_path: Option<&Path>,
    silent: bool,
) -> bool {
    #[cfg(windows)]
    {
        use tauri_winrt_notification::{IconCrop, Sound, Toast};

        let mut toast = Toast::new(APP_USER_MODEL_ID).title(title);
        if !body.is_empty() {
            toast = toast.text1(body);
        }
        if let Some(icon) = icon_path
            && icon.exists()
        {
            toast = toast.icon(icon, IconCrop::Square, "Agendamea");
        }
        if silent {
            toast = toast.sound(None);
        } else {
            toast = toast.sound(Some(Sound::Default));
        }

        let app_handle = app.clone();
        let target_todo_id = todo_id.clone();
        toast = toast.on_activated(move |_action| {
            let intent = target_todo_id
                .clone()
                .map(|id| PendingUiIntent::FocusTodo { todo_id: id });
            show_main_window_with_intent(&app_handle, intent);
            Ok(())
        });

        toast.show().is_ok()
    }

    #[cfg(not(windows))]
    {
        let _ = (app, title, body, todo_id, icon_path, silent);
        false
    }
}

/// Toggles Windows 10/11 EcoQoS (Efficiency Mode) for the host process using standard,
/// MSIX/WACK-supported Win32 `SetProcessInformation(ProcessPowerThrottling)`.
/// Must ALWAYS be turned OFF when returning to the foreground so UI stays crisp.
pub fn set_process_eco_qos(enabled: bool) {
    #[cfg(windows)]
    {
        use windows::Win32::System::Threading::{
            GetCurrentProcess, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
            PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION, PROCESS_POWER_THROTTLING_STATE,
            ProcessPowerThrottling, SetProcessInformation,
        };

        let flags = PROCESS_POWER_THROTTLING_EXECUTION_SPEED
            | PROCESS_POWER_THROTTLING_IGNORE_TIMER_RESOLUTION;
        let state = PROCESS_POWER_THROTTLING_STATE {
            Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            ControlMask: flags,
            StateMask: if enabled { flags } else { 0 },
        };
        unsafe {
            let _ = SetProcessInformation(
                GetCurrentProcess(),
                ProcessPowerThrottling,
                (&state as *const PROCESS_POWER_THROTTLING_STATE).cast(),
                std::mem::size_of::<PROCESS_POWER_THROTTLING_STATE>() as u32,
            );
        }
    }

    #[cfg(not(windows))]
    {
        let _ = enabled;
    }
}

fn suspend_webview_in_tray(win: &tauri::WebviewWindow, suspended_flag: Arc<AtomicBool>) {
    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, ICoreWebView2_3, ICoreWebView2_19,
        };
        use webview2_com::TrySuspendCompletedHandler;
        use windows::core::Interface;

        let _ = win.with_webview(move |webview| unsafe {
            let controller = webview.controller();
            // Microsoft Learn requirement: controller must be invisible before TrySuspend.
            let _ = controller.SetIsVisible(false);
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };
            // Exclusively use TrySuspend (which automatically lowers memory target level) OR fall back
            // to ICoreWebView2_19::SetMemoryUsageTargetLevel(LOW); never mix both on the same workflow.
            if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                let flag = Arc::clone(&suspended_flag);
                let handler = TrySuspendCompletedHandler::create(Box::new(move |hr, ok| {
                    if hr.is_ok() && ok {
                        flag.store(true, Ordering::SeqCst);
                    }
                    Ok(())
                }));
                let _ = core3.TrySuspend(&handler);
            } else if let Ok(core19) = core.cast::<ICoreWebView2_19>() {
                let _ =
                    core19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
            }
        });
    }

    #[cfg(not(windows))]
    {
        let _ = (win, suspended_flag);
    }
}

fn resume_webview_from_tray(win: &tauri::WebviewWindow, suspended_flag: &AtomicBool) {
    let was_suspended = suspended_flag.swap(false, Ordering::SeqCst);

    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, ICoreWebView2_3, ICoreWebView2_19,
        };
        use windows::core::{BOOL, Interface};

        let _ = win.with_webview(move |webview| unsafe {
            let controller = webview.controller();
            if let Ok(core) = controller.CoreWebView2() {
                if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                    let mut is_susp_raw = BOOL::default();
                    let _ = core3.IsSuspended(&mut is_susp_raw);
                    if was_suspended || is_susp_raw.as_bool() {
                        let _ = core3.Resume();
                    }
                } else if let Ok(core19) = core.cast::<ICoreWebView2_19>() {
                    let _ = core19
                        .SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
                }
            }
            let _ = controller.SetIsVisible(true);
        });
    }

    #[cfg(not(windows))]
    {
        let _ = (win, was_suspended);
    }
}

/// Hides the main window to system tray, enables Windows EcoQoS immediately, and schedules
/// WebView2 `TrySuspend` after a 3-second grace window (allowing App Lock `lockOnMinimize`
/// and the 2.5s cloud auto-sync debounce to complete cleanly before freezing JS).
pub fn hide_main_window_to_tray(app: &AppHandle) {
    let _ = app.emit("window:hidden-or-minimized", ());

    let Some(win) = app.get_webview_window("main") else {
        set_process_eco_qos(true);
        return;
    };
    let _ = win.hide();
    set_process_eco_qos(true);

    let Some(st) = app.try_state::<crate::AppState>() else {
        return;
    };
    let target_epoch = st.suspend_epoch.fetch_add(1, Ordering::SeqCst) + 1;
    let epoch_ref = Arc::clone(&st.suspend_epoch);
    let suspended_ref = Arc::clone(&st.webview_suspended);
    let app_clone = app.clone();

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(3)).await;
        if epoch_ref.load(Ordering::SeqCst) != target_epoch {
            return;
        }
        if let Some(st) = app_clone.try_state::<crate::AppState>()
            && st.is_quitting()
        {
            return;
        }
        if let Some(win) = app_clone.get_webview_window("main")
            && !win.is_visible().unwrap_or(false)
        {
            suspend_webview_in_tray(&win, suspended_ref);
        }
    });
}

pub fn show_and_focus_main_window(app: &AppHandle) {
    show_main_window_with_intent(app, None);
}

pub fn show_main_window_with_intent(app: &AppHandle, intent: Option<PendingUiIntent>) {
    // Cancel any pending tray suspend timer and restore full foreground QoS immediately
    if let Some(st) = app.try_state::<crate::AppState>() {
        st.suspend_epoch.fetch_add(1, Ordering::SeqCst);
    }
    set_process_eco_qos(false);

    if let Some(win) = app.get_webview_window("main") {
        if let Some(st) = app.try_state::<crate::AppState>() {
            resume_webview_from_tray(&win, &st.webview_suspended);
        }
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();

        if let Some(intent) = intent {
            emit_ui_intent(app, &intent);
        }
        return;
    }

    // Lazy `--tray` startup path: main WebviewWindow has not been created yet!
    if let Some(intent) = intent
        && let Some(st) = app.try_state::<crate::AppState>()
    {
        st.set_pending_ui_intent(intent);
    }
    let _ = crate::ensure_main_window(app, true);
}

fn emit_ui_intent(app: &AppHandle, intent: &PendingUiIntent) {
    match intent {
        PendingUiIntent::FocusQuickAdd => {
            let _ = app.emit("app:focus-quick-add", ());
        }
        PendingUiIntent::NavigateSmartView { view } => {
            let _ = app.emit("app:navigate-smart-view", view.clone());
        }
        PendingUiIntent::FocusTodo { todo_id } => {
            let _ = app.emit("app:focus-todo", todo_id.clone());
        }
    }
}

pub fn open_external_url(raw_url: &str) -> AppResult<()> {
    if !is_allowed_external_url(raw_url) {
        return Err(AppError::Forbidden(
            "Bu harici bağlantı güvenlik politikası nedeniyle engellendi.".to_string(),
        ));
    }
    shell_open_target(raw_url)
}

pub fn open_path_in_explorer(path: &Path) -> AppResult<()> {
    let target = path.to_string_lossy().to_string();
    shell_open_target(&target)
}

fn shell_open_target(target: &str) -> AppResult<()> {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        use windows::core::{HSTRING, PCWSTR, w};

        let wide_target = HSTRING::from(target);
        let hinst = unsafe {
            ShellExecuteW(
                None,
                w!("open"),
                &wide_target,
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            )
        };
        if (hinst.0 as isize) <= 32 {
            return Err(AppError::Io(format!("Shell open failed for {target}")));
        }
        Ok(())
    }

    #[cfg(not(windows))]
    {
        let _ = target;
        Err(AppError::Io("Unsupported OS for shell open".to_string()))
    }
}

pub fn update_windows_jump_list(icon_path: Option<&Path>, labels: &TrayLabels) {
    #[cfg(windows)]
    {
        use windows::Win32::Storage::EnhancedStorage::PKEY_Title;
        use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
        use windows::Win32::System::Com::{
            CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
        };
        use windows::Win32::UI::Shell::Common::{IObjectArray, IObjectCollection};
        use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
        use windows::Win32::UI::Shell::{
            DestinationList, EnumerableObjectCollection, ICustomDestinationList, IShellLinkW,
            ShellLink,
        };
        use windows::core::{HSTRING, Interface};

        let Ok(exe_path) = std::env::current_exe() else {
            return;
        };
        let exe_str = exe_path.to_string_lossy().to_string();
        let icon_str = icon_path
            .filter(|p| p.exists())
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| exe_str.clone());

        let new_task_label = if labels.new_task_label.trim().is_empty() {
            "New Task"
        } else {
            labels.new_task_label.trim()
        };
        let today_label = labels
            .today_label
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("Today");
        let important_label = labels
            .important_label
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("Important");

        let tasks = [
            ("--jump-quick-add", new_task_label),
            ("--jump-view=today", today_label),
            ("--jump-view=important", important_label),
        ];

        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let Ok(cdl): Result<ICustomDestinationList, _> =
                CoCreateInstance(&DestinationList, None, CLSCTX_INPROC_SERVER)
            else {
                return;
            };
            if !is_windows_store_runtime() {
                let aumid = HSTRING::from(APP_USER_MODEL_ID);
                let _ = cdl.SetAppID(&aumid);
            }
            let mut max_slots: u32 = 0;
            let Ok(_removed): Result<IObjectArray, _> = cdl.BeginList(&mut max_slots) else {
                return;
            };
            let Ok(collection): Result<IObjectCollection, _> =
                CoCreateInstance(&EnumerableObjectCollection, None, CLSCTX_INPROC_SERVER)
            else {
                return;
            };

            let exe_h = HSTRING::from(&exe_str);
            let icon_h = HSTRING::from(&icon_str);

            for (args, title) in tasks {
                let Ok(link): Result<IShellLinkW, _> =
                    CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)
                else {
                    continue;
                };
                let _ = link.SetPath(&exe_h);
                let args_h = HSTRING::from(args);
                let _ = link.SetArguments(&args_h);
                let _ = link.SetIconLocation(&icon_h, 0);
                let desc_h = HSTRING::from(title);
                let _ = link.SetDescription(&desc_h);
                if let Ok(props) = link.cast::<IPropertyStore>() {
                    let pv = PROPVARIANT::from(title);
                    let _ = props.SetValue(&PKEY_Title, &pv);
                    let _ = props.Commit();
                }
                let _ = collection.AddObject(&link);
            }

            if let Ok(arr) = collection.cast::<IObjectArray>() {
                let _ = cdl.AddUserTasks(&arr);
                let _ = cdl.CommitList();
            }
        }
    }

    #[cfg(not(windows))]
    {
        let _ = (icon_path, labels);
    }
}
