use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::error::{AppError, AppResult};
use crate::models::{PendingUiIntent, TrayLabels};
use crate::security::allowlist::is_allowed_external_url;

pub const APP_USER_MODEL_ID: &str = "dev.vellium.tasks";

/// Detects whether the current process is running inside a Microsoft Store MSIX package
/// using native Win32 `GetCurrentPackageFullName` (with `VELLIUM_TASKS_WINDOWS_STORE=1` or legacy `AGENDAMEA_WINDOWS_STORE=1` test override).
pub fn is_windows_store_runtime() -> bool {
    if std::env::var("VELLIUM_TASKS_WINDOWS_STORE")
        .or_else(|_| std::env::var("AGENDAMEA_WINDOWS_STORE"))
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

#[cfg(windows)]
fn read_personalize_dword(value_name: windows::core::PCWSTR) -> Option<u32> {
    use windows::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_QUERY_VALUE, REG_DWORD, REG_VALUE_TYPE, RegCloseKey,
        RegOpenKeyExW, RegQueryValueExW,
    };
    use windows::core::w;

    let mut hkey = HKEY::default();
    let open_res = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
            Some(0),
            KEY_QUERY_VALUE,
            &mut hkey,
        )
    };
    if open_res.is_err() {
        return None;
    }

    let mut val_type = REG_VALUE_TYPE::default();
    let mut data: u32 = 0;
    let mut size: u32 = std::mem::size_of::<u32>() as u32;
    let res = unsafe {
        RegQueryValueExW(
            hkey,
            value_name,
            None,
            Some(&mut val_type),
            Some((&mut data as *mut u32).cast::<u8>()),
            Some(&mut size),
        )
    };
    let _ = unsafe { RegCloseKey(hkey) };
    if res.is_ok() && val_type == REG_DWORD {
        Some(data)
    } else {
        None
    }
}

pub fn detect_os_dark_mode() -> bool {
    #[cfg(windows)]
    {
        use windows::core::w;
        // AppsUseLightTheme == 0 -> dark mode, 1 -> light mode
        read_personalize_dword(w!("AppsUseLightTheme"))
            .map(|v| v == 0)
            .unwrap_or(true)
    }

    #[cfg(not(windows))]
    {
        true
    }
}

pub fn is_windows_transparency_enabled() -> bool {
    #[cfg(windows)]
    {
        use windows::core::w;
        read_personalize_dword(w!("EnableTransparency"))
            .map(|v| v != 0)
            .unwrap_or(true)
    }

    #[cfg(not(windows))]
    {
        false
    }
}

#[cfg(windows)]
const FRAMELESS_SUBCLASS_ID: usize = 0x5654_4652; // "VTFR"

#[cfg(windows)]
unsafe extern "system" fn frameless_window_subclass_proc(
    hwnd: windows::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
    _uid_subclass: usize,
    _dw_ref_data: usize,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::Foundation::LRESULT;
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
    };
    use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass};
    use windows::Win32::UI::WindowsAndMessaging::{
        IsZoomed, NCCALCSIZE_PARAMS, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCDESTROY, WM_NCPAINT,
    };

    match msg {
        WM_NCCALCSIZE if wparam.0 != 0 && lparam.0 != 0 => {
            // Allocate 0px native non-client caption area while clamping maximized bounds to the
            // exact monitor work area so neither ghost classic titlebars nor taskbar overflow occur.
            let params = unsafe { &mut *(lparam.0 as *mut NCCALCSIZE_PARAMS) };
            if unsafe { IsZoomed(hwnd).as_bool() } {
                let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
                if !monitor.is_invalid() {
                    let mut info = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        ..Default::default()
                    };
                    if unsafe { GetMonitorInfoW(monitor, &mut info).as_bool() } {
                        let mut work = info.rcWork;
                        // Preserve 1px bottom trigger when Windows auto-hide taskbar covers rcMonitor
                        if work.left == info.rcMonitor.left
                            && work.top == info.rcMonitor.top
                            && work.right == info.rcMonitor.right
                            && work.bottom == info.rcMonitor.bottom
                        {
                            work.bottom -= 1;
                        }
                        params.rgrc[0] = work;
                    }
                }
            }
            LRESULT(0)
        }
        // Prevent legacy Win32 GDI DefWindowProc from ever painting a classic grey caption bar
        // over our DWM Acrylic/Mica/Opaque custom title bar on maximize, focus, or theme change.
        WM_NCACTIVATE => LRESULT(1),
        WM_NCPAINT => LRESULT(0),
        WM_NCDESTROY => unsafe {
            let _ = RemoveWindowSubclass(
                hwnd,
                Some(frameless_window_subclass_proc),
                FRAMELESS_SUBCLASS_ID,
            );
            DefSubclassProc(hwnd, msg, wparam, lparam)
        },
        _ => unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) },
    }
}

/// Installs our idempotent Win32 frameless subclass (`WM_NCCALCSIZE` + `WM_NCACTIVATE` + `WM_NCPAINT`)
/// so the window retains `WS_CAPTION | WS_THICKFRAME | WS_MAXIMIZEBOX` for Windows 11 rounded corners,
/// native shadows, and Snap Layouts without EVER painting a ghost classic Win32 titlebar on maximize.
pub fn install_frameless_window_subclass(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::SetWindowSubclass;
        use windows::Win32::UI::WindowsAndMessaging::{
            GWL_STYLE, GetWindowLongPtrW, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
            SWP_NOZORDER, SetWindowLongPtrW, SetWindowPos, WS_CAPTION,
        };

        let Ok(raw_hwnd) = win.hwnd() else {
            return;
        };
        let hwnd = HWND(raw_hwnd.0);
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let caption_mask = WS_CAPTION.0 as isize;
            if (style & caption_mask) == 0 {
                SetWindowLongPtrW(hwnd, GWL_STYLE, style | caption_mask);
            }
            let _ = SetWindowSubclass(
                hwnd,
                Some(frameless_window_subclass_proc),
                FRAMELESS_SUBCLASS_ID,
                0,
            );
            let _ = SetWindowPos(
                hwnd,
                None,
                0,
                0,
                0,
                0,
                SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }
    }

    #[cfg(not(windows))]
    {
        let _ = win;
    }
}

/// Synchronizes Windows 11 DWM rounded corners with maximized state (square when maximized,
/// rounded when restored/snapped) without mutating `WS_CAPTION`.
pub fn sync_frameless_corners_for_maximized(win: &tauri::WebviewWindow, is_maximized: bool) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::Graphics::Dwm::{
            DWM_WINDOW_CORNER_PREFERENCE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
            DWMWCP_ROUND, DwmSetWindowAttribute,
        };

        let Ok(raw_hwnd) = win.hwnd() else {
            return;
        };
        let hwnd = HWND(raw_hwnd.0);
        let corner_pref: DWM_WINDOW_CORNER_PREFERENCE = if is_maximized {
            DWMWCP_DONOTROUND
        } else {
            DWMWCP_ROUND
        };
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&corner_pref as *const DWM_WINDOW_CORNER_PREFERENCE).cast(),
                std::mem::size_of::<DWM_WINDOW_CORNER_PREFERENCE>() as u32,
            );
        }
    }

    #[cfg(not(windows))]
    {
        let _ = (win, is_maximized);
    }
}

/// Strictly validates that a WebView2 URI belongs to our bundled local application origin
/// (never an external website or lookalike subdomain such as `http://tauri.localhost.evil.com`).
pub(crate) fn is_trusted_webview_origin(uri: &str) -> bool {
    let trimmed = uri.trim();
    let Ok(parsed) = url::Url::parse(trimmed) else {
        return false;
    };
    let scheme = parsed.scheme();
    let host = parsed.host_str().unwrap_or("");
    let is_bundled_origin = ((scheme == "http" || scheme == "https")
        && host.eq_ignore_ascii_case("tauri.localhost"))
        || (scheme == "tauri" && host.eq_ignore_ascii_case("localhost"));
    if is_bundled_origin && parsed.port().is_none() {
        return true;
    }
    if cfg!(debug_assertions)
        && scheme == "http"
        && (host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1")
    {
        return true;
    }
    false
}

/// Hardens WebView2 desktop shell UX so the app behaves 100% as a native Windows desktop product:
/// - Suppresses every raw `http://tauri.localhost wants to...` Edge permission bubble via
///   `ICoreWebView2::add_PermissionRequested` (permits only Clipboard Read on our own app origin;
///   explicitly denies all other permissions including camera/microphone & any untrusted origin,
///   because dictation is handled natively by Windows 11 OS Voice Typing).
/// - Disables Edge status bar, script dialogs (`tauri.localhost says:`), password autosave,
///   general autofill, browser accelerator keys (`F5`/`Ctrl+P`/`Ctrl+S`/`Ctrl+F`/`F12`),
///   DevTools in release builds, pinch-to-zoom viewport shifting, and swipe navigation.
/// - Explicit Accessibility Zoom (`set_zoom`) and standard text editing (`Ctrl+C`/`V`/`X`/`A`/`Z`)
///   continue to work unaffected.
pub fn configure_webview2_desktop_ux(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ,
            COREWEBVIEW2_PERMISSION_STATE_ALLOW, COREWEBVIEW2_PERMISSION_STATE_DENY,
            ICoreWebView2PermissionRequestedEventArgs2, ICoreWebView2Settings3,
            ICoreWebView2Settings4, ICoreWebView2Settings5, ICoreWebView2Settings6,
        };
        use webview2_com::{PermissionRequestedEventHandler, take_pwstr};
        use windows::core::{Interface, PWSTR};

        let _ = win.with_webview(move |webview| unsafe {
            let controller = webview.controller();
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };

            // Intercept ALL WebView2 permission requests so the raw Edge `http://tauri.localhost`
            // browser permission popup can NEVER appear to the end user.
            let mut token: i64 = 0;
            let handler = PermissionRequestedEventHandler::create(Box::new(move |_wv, args| {
                if let Some(args) = args {
                    let mut uri_ptr = PWSTR::null();
                    let uri = if args.Uri(&mut uri_ptr).is_ok() {
                        take_pwstr(uri_ptr)
                    } else {
                        String::new()
                    };
                    let mut kind = COREWEBVIEW2_PERMISSION_KIND(0);
                    let kind_ok = args.PermissionKind(&mut kind).is_ok();

                    let allow = kind_ok
                        && is_trusted_webview_origin(&uri)
                        && kind == COREWEBVIEW2_PERMISSION_KIND_CLIPBOARD_READ;

                    let next_state = if allow {
                        COREWEBVIEW2_PERMISSION_STATE_ALLOW
                    } else {
                        COREWEBVIEW2_PERMISSION_STATE_DENY
                    };
                    let _ = args.SetState(next_state);
                    if let Ok(args2) = args.cast::<ICoreWebView2PermissionRequestedEventArgs2>() {
                        let _ = args2.SetHandled(true);
                    }
                }
                Ok(())
            }));
            let _ = core.add_PermissionRequested(&handler, &mut token);

            let Ok(settings) = core.Settings() else {
                return;
            };
            let _ = settings.SetIsStatusBarEnabled(false);
            let _ = settings.SetAreDefaultScriptDialogsEnabled(false);
            let _ = settings.SetAreDevToolsEnabled(cfg!(debug_assertions));
            let _ = settings.SetIsBuiltInErrorPageEnabled(false);
            if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
            }
            if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
                let _ = s4.SetIsPasswordAutosaveEnabled(false);
                let _ = s4.SetIsGeneralAutofillEnabled(false);
            }
            if let Ok(s5) = settings.cast::<ICoreWebView2Settings5>() {
                let _ = s5.SetIsPinchZoomEnabled(false);
            }
            if let Ok(s6) = settings.cast::<ICoreWebView2Settings6>() {
                let _ = s6.SetIsSwipeNavigationEnabled(false);
            }
        });
    }

    #[cfg(not(windows))]
    {
        let _ = win;
    }
}

/// Applies official Windows 11 DWM backdrop materials (`DWMWA_SYSTEMBACKDROP_TYPE`: Acrylic / Mica)
/// using exclusively MSIX/WACK-approved `dwmapi.dll` APIs and toggles WebView2 alpha transparency
/// dynamically at runtime. Safely falls back to an opaque theme on Windows 10 or when OS
/// transparency effects are disabled.
pub fn apply_window_backdrop(
    win: &tauri::WebviewWindow,
    backdrop: &str,
    effective_dark: bool,
    fallback_bg: tauri::window::Color,
) -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::Graphics::Dwm::{
            DWM_SYSTEMBACKDROP_TYPE, DWM_WINDOW_CORNER_PREFERENCE, DWMSBT_MAINWINDOW, DWMSBT_NONE,
            DWMSBT_TRANSIENTWINDOW, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
            DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND,
            DwmExtendFrameIntoClientArea, DwmSetWindowAttribute,
        };
        use windows::Win32::UI::Controls::MARGINS;

        let is_max = win.is_maximized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false);
        install_frameless_window_subclass(win);

        let Ok(raw_hwnd) = win.hwnd() else {
            return false;
        };
        let hwnd = HWND(raw_hwnd.0);

        let dark_flag: u32 = u32::from(effective_dark);
        let corner_pref: DWM_WINDOW_CORNER_PREFERENCE = if is_max {
            DWMWCP_DONOTROUND
        } else {
            DWMWCP_ROUND
        };

        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&dark_flag as *const u32).cast(),
                std::mem::size_of::<u32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&corner_pref as *const DWM_WINDOW_CORNER_PREFERENCE).cast(),
                std::mem::size_of::<DWM_WINDOW_CORNER_PREFERENCE>() as u32,
            );
        }

        let target_kind: Option<DWM_SYSTEMBACKDROP_TYPE> = match backdrop {
            "acrylic" if is_windows_transparency_enabled() => Some(DWMSBT_TRANSIENTWINDOW),
            "mica" if is_windows_transparency_enabled() => Some(DWMSBT_MAINWINDOW),
            _ => None,
        };

        if let Some(sbt) = target_kind {
            let applied = unsafe {
                DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_SYSTEMBACKDROP_TYPE,
                    (&sbt as *const DWM_SYSTEMBACKDROP_TYPE).cast(),
                    std::mem::size_of::<DWM_SYSTEMBACKDROP_TYPE>() as u32,
                )
                .is_ok()
            };
            if applied {
                let full_glass = MARGINS {
                    cxLeftWidth: -1,
                    cxRightWidth: -1,
                    cyTopHeight: -1,
                    cyBottomHeight: -1,
                };
                unsafe {
                    let _ = DwmExtendFrameIntoClientArea(hwnd, &full_glass);
                }
                let _ = win.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
                return true;
            }
        }

        // Clear backdrop cleanly and restore opaque WebView2 background + native drop shadow
        unsafe {
            let none_sbt: DWM_SYSTEMBACKDROP_TYPE = DWMSBT_NONE;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&none_sbt as *const DWM_SYSTEMBACKDROP_TYPE).cast(),
                std::mem::size_of::<DWM_SYSTEMBACKDROP_TYPE>() as u32,
            );
            let shadow_inset = MARGINS {
                cxLeftWidth: 0,
                cxRightWidth: 0,
                cyTopHeight: 1,
                cyBottomHeight: 0,
            };
            let _ = DwmExtendFrameIntoClientArea(hwnd, &shadow_inset);
        }
        let _ = win.set_background_color(Some(fallback_bg));
        false
    }

    #[cfg(not(windows))]
    {
        let _ = (win, backdrop, effective_dark, fallback_bg);
        false
    }
}

#[cfg(windows)]
static OWNED_WINDOW_HICONS: std::sync::Mutex<(isize, isize)> = std::sync::Mutex::new((0, 0));

/// Sets both `WM_SETICON(ICON_BIG)` and `WM_SETICON(ICON_SMALL)` from the active multi-res `.ico`
/// (falling back to the `.exe`'s embedded icon resource) and configures per-window Windows Taskbar
/// identity (`SHGetPropertyStoreForWindow`) for non-Store builds so Taskbar, Alt+Tab, and Jump List
/// always show the crisp Agendamea icon and name instead of falling back to stale shortcuts.
pub fn apply_window_taskbar_icon_and_identity(win: &tauri::WebviewWindow, ico_path: Option<&Path>) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
        use windows::Win32::Storage::EnhancedStorage::{
            PKEY_AppUserModel_ID, PKEY_AppUserModel_RelaunchCommand,
            PKEY_AppUserModel_RelaunchDisplayNameResource, PKEY_AppUserModel_RelaunchIconResource,
        };
        use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
        use windows::Win32::UI::Shell::ExtractIconExW;
        use windows::Win32::UI::Shell::PropertiesSystem::{
            IPropertyStore, SHGetPropertyStoreForWindow,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            DestroyIcon, GetSystemMetrics, HICON, ICON_BIG, ICON_SMALL, IMAGE_ICON,
            LR_LOADFROMFILE, LoadImageW, SM_CXICON, SM_CXSMICON, SM_CYICON, SM_CYSMICON,
            SendMessageW, WM_SETICON,
        };
        use windows::core::HSTRING;

        let Ok(raw_hwnd) = win.hwnd() else {
            return;
        };
        let hwnd = HWND(raw_hwnd.0);

        let valid_ico = ico_path.filter(|p| p.exists());
        let exe_path = std::env::current_exe().ok();

        unsafe {
            let mut new_big = HICON::default();
            let mut new_small = HICON::default();

            if let Some(ico) = valid_ico {
                let ico_h = HSTRING::from(ico.to_string_lossy().as_ref());
                let big_w = GetSystemMetrics(SM_CXICON).max(32);
                let big_h = GetSystemMetrics(SM_CYICON).max(32);
                let sm_w = GetSystemMetrics(SM_CXSMICON).max(16);
                let sm_h = GetSystemMetrics(SM_CYSMICON).max(16);

                if let Ok(handle) =
                    LoadImageW(None, &ico_h, IMAGE_ICON, big_w, big_h, LR_LOADFROMFILE)
                {
                    new_big = HICON(handle.0);
                }
                if let Ok(handle) =
                    LoadImageW(None, &ico_h, IMAGE_ICON, sm_w, sm_h, LR_LOADFROMFILE)
                {
                    new_small = HICON(handle.0);
                }
            }

            if (new_big.is_invalid() || new_small.is_invalid())
                && let Some(ref exe) = exe_path
            {
                let exe_h = HSTRING::from(exe.to_string_lossy().as_ref());
                let mut ex_big = HICON::default();
                let mut ex_small = HICON::default();
                let count = ExtractIconExW(
                    &exe_h,
                    0,
                    Some(&mut ex_big as *mut HICON),
                    Some(&mut ex_small as *mut HICON),
                    1,
                );
                if count > 0 {
                    if new_big.is_invalid() && !ex_big.is_invalid() {
                        new_big = ex_big;
                    } else if !ex_big.is_invalid() {
                        let _ = DestroyIcon(ex_big);
                    }
                    if new_small.is_invalid() && !ex_small.is_invalid() {
                        new_small = ex_small;
                    } else if !ex_small.is_invalid() {
                        let _ = DestroyIcon(ex_small);
                    }
                }
            }

            if !new_big.is_invalid() {
                let _ = SendMessageW(
                    hwnd,
                    WM_SETICON,
                    Some(WPARAM(ICON_BIG as usize)),
                    Some(LPARAM(new_big.0 as isize)),
                );
            }
            if !new_small.is_invalid() {
                let _ = SendMessageW(
                    hwnd,
                    WM_SETICON,
                    Some(WPARAM(ICON_SMALL as usize)),
                    Some(LPARAM(new_small.0 as isize)),
                );
            }

            if let Ok(mut guard) = OWNED_WINDOW_HICONS.lock() {
                let (old_big, old_small) = *guard;
                if !new_big.is_invalid() {
                    if old_big != 0 && old_big != new_big.0 as isize {
                        let _ = DestroyIcon(HICON(old_big as *mut core::ffi::c_void));
                    }
                    guard.0 = new_big.0 as isize;
                }
                if !new_small.is_invalid() {
                    if old_small != 0 && old_small != new_small.0 as isize {
                        let _ = DestroyIcon(HICON(old_small as *mut core::ffi::c_void));
                    }
                    guard.1 = new_small.0 as isize;
                }
            }

            if !is_windows_store_runtime()
                && let Ok(props) = SHGetPropertyStoreForWindow::<IPropertyStore>(hwnd)
            {
                let pv_id = PROPVARIANT::from(APP_USER_MODEL_ID);
                let _ = props.SetValue(&PKEY_AppUserModel_ID, &pv_id);

                let pv_name = PROPVARIANT::from("Vellium Tasks");
                let _ = props.SetValue(&PKEY_AppUserModel_RelaunchDisplayNameResource, &pv_name);

                if let Some(ref exe) = exe_path {
                    let cmd = format!("\"{}\"", exe.to_string_lossy());
                    let pv_cmd = PROPVARIANT::from(cmd.as_str());
                    let _ = props.SetValue(&PKEY_AppUserModel_RelaunchCommand, &pv_cmd);
                }

                let icon_res = valid_ico
                    .map(|p| format!("{},0", p.to_string_lossy()))
                    .or_else(|| {
                        exe_path
                            .as_ref()
                            .map(|p| format!("{},0", p.to_string_lossy()))
                    });
                if let Some(ref res) = icon_res {
                    let pv_icon = PROPVARIANT::from(res.as_str());
                    let _ = props.SetValue(&PKEY_AppUserModel_RelaunchIconResource, &pv_icon);
                }

                let _ = props.Commit();
            }
        }
    }

    #[cfg(not(windows))]
    {
        let _ = (win, ico_path);
    }
}

/// Clears per-window Taskbar `IPropertyStore` keys before destruction (per MSDN contract)
/// and releases owned Win32 `HICON` handles so repeated tray sleep/wake cycles leak zero handles.
pub fn clear_window_taskbar_properties(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
        use windows::Win32::Storage::EnhancedStorage::{
            PKEY_AppUserModel_ID, PKEY_AppUserModel_RelaunchCommand,
            PKEY_AppUserModel_RelaunchDisplayNameResource, PKEY_AppUserModel_RelaunchIconResource,
        };
        use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
        use windows::Win32::UI::Shell::PropertiesSystem::{
            IPropertyStore, SHGetPropertyStoreForWindow,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            DestroyIcon, HICON, ICON_BIG, ICON_SMALL, SendMessageW, WM_SETICON,
        };

        if let Ok(raw_hwnd) = win.hwnd() {
            let hwnd = HWND(raw_hwnd.0);
            unsafe {
                let _ = SendMessageW(
                    hwnd,
                    WM_SETICON,
                    Some(WPARAM(ICON_BIG as usize)),
                    Some(LPARAM(0)),
                );
                let _ = SendMessageW(
                    hwnd,
                    WM_SETICON,
                    Some(WPARAM(ICON_SMALL as usize)),
                    Some(LPARAM(0)),
                );
                if !is_windows_store_runtime()
                    && let Ok(props) = SHGetPropertyStoreForWindow::<IPropertyStore>(hwnd)
                {
                    let empty = PROPVARIANT::default();
                    let _ = props.SetValue(&PKEY_AppUserModel_ID, &empty);
                    let _ = props.SetValue(&PKEY_AppUserModel_RelaunchCommand, &empty);
                    let _ = props.SetValue(&PKEY_AppUserModel_RelaunchDisplayNameResource, &empty);
                    let _ = props.SetValue(&PKEY_AppUserModel_RelaunchIconResource, &empty);
                    let _ = props.Commit();
                }
            }
        }

        if let Ok(mut guard) = OWNED_WINDOW_HICONS.lock() {
            let (old_big, old_small) = *guard;
            *guard = (0, 0);
            unsafe {
                if old_big != 0 {
                    let _ = DestroyIcon(HICON(old_big as *mut core::ffi::c_void));
                }
                if old_small != 0 {
                    let _ = DestroyIcon(HICON(old_small as *mut core::ffi::c_void));
                }
            }
        }
    }

    #[cfg(not(windows))]
    {
        let _ = win;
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
            return apply_msix_startup_task(enabled);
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
        if open_res.is_err() {
            return false;
        }
        let applied = if enabled {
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
                let _ = unsafe { RegDeleteValueW(hkey, w!("Agendamea")) };
                unsafe { RegSetValueExW(hkey, w!("VelliumTasks"), Some(0), REG_SZ, Some(bytes)) }
                    .is_ok()
            } else {
                false
            }
        } else {
            let _ = unsafe { RegDeleteValueW(hkey, w!("VelliumTasks")) };
            let _ = unsafe { RegDeleteValueW(hkey, w!("Agendamea")) };
            false
        };
        let _ = unsafe { RegCloseKey(hkey) };
        applied
    }

    #[cfg(not(windows))]
    {
        let _ = (enabled, minimized_to_tray);
        false
    }
}

#[cfg(windows)]
fn apply_msix_startup_task(enabled: bool) -> bool {
    use windows::ApplicationModel::{StartupTask, StartupTaskState};
    use windows::core::HSTRING;

    let task_id = HSTRING::from("VelliumTasksStartup");
    if let Ok(op) = StartupTask::GetAsync(&task_id)
        && let Ok(task) = op.join()
    {
        if enabled {
            if let Ok(req) = task.RequestEnableAsync()
                && let Ok(state) = req.join()
            {
                return matches!(
                    state,
                    StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy
                );
            }
            return task.State().is_ok_and(|s| {
                matches!(
                    s,
                    StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy
                )
            });
        }
        let _ = task.Disable();
        return false;
    }
    false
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
            toast = toast.icon(icon, IconCrop::Square, "Vellium Tasks");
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
            // WinRT Toast activation fires on an MTA background thread; dispatch window creation
            // and Win32 STA COM calls strictly onto the Tauri main UI thread.
            let app_for_main = app_handle.clone();
            let _ = app_handle.run_on_main_thread(move || {
                show_main_window_with_intent(&app_for_main, intent);
            });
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

fn tray_destroy_grace_secs() -> u64 {
    std::env::var("AGENDAMEA_TRAY_DESTROY_SECS")
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .map(|v| v.clamp(1, 300))
        .unwrap_or(30)
}

fn suspend_webview_in_tray(
    win: &tauri::WebviewWindow,
    suspended_flag: Arc<AtomicBool>,
    epoch_ref: Arc<std::sync::atomic::AtomicU64>,
    target_epoch: u64,
) {
    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, ICoreWebView2_3, ICoreWebView2_19,
        };
        use webview2_com::TrySuspendCompletedHandler;
        use windows::core::Interface;

        let win_check = win.clone();
        let _ = win.with_webview(move |webview| unsafe {
            // Re-verify epoch AND visibility on UI thread so a rapid restore can NEVER be frozen/blanked!
            if epoch_ref.load(Ordering::SeqCst) != target_epoch
                || win_check.is_visible().unwrap_or(true)
            {
                return;
            }
            let controller = webview.controller();
            let _ = controller.SetIsVisible(false);
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };
            if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                let flag = Arc::clone(&suspended_flag);
                let cb_epoch = Arc::clone(&epoch_ref);
                let cb_win = win_check.clone();
                let core3_cb = core3.clone();
                let ctrl_cb = controller.clone();
                let handler = TrySuspendCompletedHandler::create(Box::new(move |hr, ok| {
                    if hr.is_ok() && ok {
                        let still_hidden = cb_epoch.load(Ordering::SeqCst) == target_epoch
                            && !cb_win.is_visible().unwrap_or(true);
                        if still_hidden {
                            flag.store(true, Ordering::SeqCst);
                        } else {
                            // User restored the window while TrySuspend was asynchronously in flight;
                            // resume WebView2 immediately so the visible window never freezes.
                            flag.store(false, Ordering::SeqCst);
                            let _ = core3_cb.Resume();
                            let _ = ctrl_cb.SetIsVisible(true);
                        }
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
        let _ = (win, suspended_flag, epoch_ref, target_epoch);
    }
}

fn resume_webview_from_tray(
    app: &AppHandle,
    win: &tauri::WebviewWindow,
    suspended_flag: &AtomicBool,
    intent: Option<PendingUiIntent>,
) {
    let was_suspended = suspended_flag.swap(false, Ordering::SeqCst);

    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, ICoreWebView2_3, ICoreWebView2_19,
        };
        use windows::core::{BOOL, Interface};

        let app_clone = app.clone();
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
            // Emit UI intent strictly AFTER Resume() + SetIsVisible(true) run on UI thread!
            if let Some(ref pending) = intent {
                emit_ui_intent(&app_clone, pending);
            }
        });
    }

    #[cfg(not(windows))]
    {
        let _ = (win, was_suspended);
        if let Some(ref pending) = intent {
            emit_ui_intent(app, pending);
        }
    }
}

/// Hides the main window to system tray with two-stage memory reclamation:
/// - Stage 1 (0..30s): immediate `hide()` + EcoQoS + SQLite `shrink_memory`, followed by
///   race-free WebView2 `TrySuspend` at t=3s so accidental closes reopen in <10ms with state intact.
/// - Stage 2 (t=30s): if still hidden in tray, flushes pending cloud sync and cleanly destroys
///   the `WebviewWindow`, terminating all 6 WebView2 processes (~255 MB -> ~3.5 MB Private RAM,
///   0 ms CPU, 0 disk writes, 0 network sockets) while Rust stays resident in tray.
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
    st.db.shrink_memory();

    let target_epoch = st.suspend_epoch.fetch_add(1, Ordering::SeqCst) + 1;
    let epoch_ref = Arc::clone(&st.suspend_epoch);
    let suspended_ref = Arc::clone(&st.webview_suspended);
    let app_clone = app.clone();
    let destroy_secs = tray_destroy_grace_secs();

    tauri::async_runtime::spawn(async move {
        // Stage 1: suspend WebView2 after 3s (if destroy_secs > 3)
        let suspend_delay = destroy_secs.min(3);
        tokio::time::sleep(Duration::from_secs(suspend_delay)).await;
        if epoch_ref.load(Ordering::SeqCst) != target_epoch {
            return;
        }
        if let Some(st) = app_clone.try_state::<crate::AppState>()
            && st.is_quitting()
        {
            return;
        }
        if destroy_secs > 3
            && let Some(win) = app_clone.get_webview_window("main")
            && !win.is_visible().unwrap_or(false)
        {
            suspend_webview_in_tray(
                &win,
                Arc::clone(&suspended_ref),
                Arc::clone(&epoch_ref),
                target_epoch,
            );
        }

        // Stage 2: wait remainder of the 30s grace window, then destroy WebView2 completely
        if destroy_secs > suspend_delay {
            tokio::time::sleep(Duration::from_secs(destroy_secs - suspend_delay)).await;
        }
        if epoch_ref.load(Ordering::SeqCst) != target_epoch {
            return;
        }
        if let Some(st) = app_clone.try_state::<crate::AppState>() {
            if st.is_quitting() {
                return;
            }
            if st.cloud_sync_dirty.swap(false, Ordering::SeqCst) {
                let cloud = Arc::clone(&st.cloud_sync);
                let _ = tokio::task::spawn_blocking(move || {
                    cloud.flush_auto_sync_if_enabled();
                })
                .await;
            }
            if epoch_ref.load(Ordering::SeqCst) != target_epoch {
                return;
            }
            let db_clone = Arc::clone(&st.db);
            let _ = tokio::task::spawn_blocking(move || {
                db_clone.shrink_memory();
            })
            .await;
        }
        // Re-check epoch and visibility atomically on the UI main thread right before destroying
        // the WebView2 window so a concurrent tray reopen can never race into `win.destroy()`.
        let app_for_destroy = app_clone.clone();
        let epoch_for_destroy = Arc::clone(&epoch_ref);
        let suspended_for_destroy = Arc::clone(&suspended_ref);
        let _ = app_clone.run_on_main_thread(move || {
            if epoch_for_destroy.load(Ordering::SeqCst) != target_epoch {
                return;
            }
            if app_for_destroy
                .try_state::<crate::AppState>()
                .is_some_and(|st| st.is_quitting())
            {
                return;
            }
            if let Some(win) = app_for_destroy.get_webview_window("main")
                && !win.is_visible().unwrap_or(true)
            {
                suspended_for_destroy.store(false, Ordering::SeqCst);
                clear_window_taskbar_properties(&win);
                let _ = win.destroy();
            }
        });
    });
}

pub fn show_and_focus_main_window(app: &AppHandle) {
    show_main_window_with_intent(app, None);
}

pub fn show_main_window_with_intent(app: &AppHandle, intent: Option<PendingUiIntent>) {
    // Cancel any pending tray suspend/destroy timer and restore full foreground QoS immediately
    if let Some(st) = app.try_state::<crate::AppState>() {
        st.suspend_epoch.fetch_add(1, Ordering::SeqCst);
    }
    set_process_eco_qos(false);

    if let Some(win) = app.get_webview_window("main") {
        if let Some(st) = app.try_state::<crate::AppState>() {
            resume_webview_from_tray(app, &win, &st.webview_suspended, intent);
        } else if let Some(ref pending) = intent {
            emit_ui_intent(app, pending);
        }
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }

    // Lazy startup or post-30s deep tray reclaim: recreate main WebviewWindow cleanly
    // with matching theme background color and reveal on first painted React frame (zero flash!).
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
        let owned_icon = icon_path.map(Path::to_path_buf);
        let owned_labels = labels.clone();
        // Run Shell COM ICustomDestinationList on a dedicated STA thread so we never block the
        // UI thread or hit RPC_E_CHANGED_MODE on a Tokio MTA worker thread.
        let _ = std::thread::Builder::new()
            .name("agendamea-jumplist".to_string())
            .spawn(move || {
                static JUMPLIST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
                let _guard = JUMPLIST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
                update_windows_jump_list_sta(owned_icon.as_deref(), &owned_labels);
            });
    }

    #[cfg(not(windows))]
    {
        let _ = (icon_path, labels);
    }
}

#[cfg(windows)]
fn update_windows_jump_list_sta(icon_path: Option<&Path>, labels: &TrayLabels) {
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

        struct ComGuard(bool);
        impl Drop for ComGuard {
            fn drop(&mut self) {
                if self.0 {
                    unsafe {
                        windows::Win32::System::Com::CoUninitialize();
                    }
                }
            }
        }

        unsafe {
            let com_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let _com_guard = ComGuard(com_hr.is_ok());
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
                let _ = cdl.AbortList();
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

            if let Ok(arr) = collection.cast::<IObjectArray>()
                && cdl.AddUserTasks(&arr).is_ok()
            {
                let _ = cdl.CommitList();
            } else {
                let _ = cdl.AbortList();
            }
        }
    }
}

pub fn detect_os_version() -> String {
    #[cfg(windows)]
    {
        use windows::Win32::System::Registry::{
            HKEY, HKEY_LOCAL_MACHINE, KEY_READ, REG_SZ, RegCloseKey, RegOpenKeyExW,
            RegQueryValueExW,
        };
        use windows::core::w;

        let mut hkey = HKEY::default();
        let open_res = unsafe {
            RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                w!("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion"),
                Some(0),
                KEY_READ,
                &mut hkey,
            )
        };
        if open_res.is_ok() {
            let read_sz = |name: windows::core::PCWSTR| -> Option<String> {
                let mut buf = [0u16; 128];
                let mut byte_len = (buf.len() * 2) as u32;
                let mut reg_type = REG_SZ;
                let ok = unsafe {
                    RegQueryValueExW(
                        hkey,
                        name,
                        None,
                        Some(&mut reg_type),
                        Some(buf.as_mut_ptr() as *mut u8),
                        Some(&mut byte_len),
                    )
                };
                if ok.is_ok() && byte_len >= 2 {
                    let count = (byte_len as usize / 2).min(buf.len());
                    let slice = &buf[..count];
                    let trimmed = slice
                        .iter()
                        .take_while(|&&c| c != 0)
                        .copied()
                        .collect::<Vec<u16>>();
                    let text = String::from_utf16_lossy(&trimmed).trim().to_string();
                    if !text.is_empty() {
                        return Some(text);
                    }
                }
                None
            };

            let build_str = read_sz(w!("CurrentBuildNumber")).unwrap_or_default();
            let display_ver = read_sz(w!("DisplayVersion")).unwrap_or_default();
            let _ = unsafe { RegCloseKey(hkey) };

            if let Ok(build_num) = build_str.parse::<u32>() {
                let edition = if build_num >= 22000 {
                    "Windows 11"
                } else {
                    "Windows 10"
                };
                if !display_ver.is_empty() {
                    return format!("{edition} {display_ver} (Build {build_num})");
                }
                return format!("{edition} (Build {build_num})");
            }
        }
        "Windows".to_string()
    }

    #[cfg(not(windows))]
    {
        std::env::consts::OS.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::is_trusted_webview_origin;

    #[test]
    fn trusted_webview_origin_allows_exact_app_origin_and_blocks_spoofing() {
        assert!(is_trusted_webview_origin("http://tauri.localhost/"));
        assert!(is_trusted_webview_origin(
            "https://tauri.localhost/index.html"
        ));
        assert!(is_trusted_webview_origin("tauri://localhost/"));
        assert!(!is_trusted_webview_origin(
            "http://tauri.localhost.evil.com/"
        ));
        assert!(!is_trusted_webview_origin("http://tauri.localhost:8080/"));
        assert!(!is_trusted_webview_origin("https://example.com/"));
        assert!(!is_trusted_webview_origin("file:///C:/Windows/win.ini"));
        assert!(!is_trusted_webview_origin(""));
    }
}
