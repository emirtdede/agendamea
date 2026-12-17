import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type {
  AppLockStatus,
  FiredReminderPayload,
  NativeWindowBridge,
  PendingUiIntent,
  SmartView,
  UpdateCheckResult,
} from '../types';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

interface RustCommandErrorShape {
  code?: string;
  message?: string;
  lock?: AppLockStatus;
}

export function extractRustErrorShape(err: unknown): RustCommandErrorShape | null {
  if (!err) return null;
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.code === 'string' || typeof obj.message === 'string') {
      return {
        code: typeof obj.code === 'string' ? obj.code : undefined,
        message: typeof obj.message === 'string' ? obj.message : undefined,
        lock: obj.lock as AppLockStatus | undefined,
      };
    }
  }
  if (typeof err === 'string') {
    try {
      const parsed = JSON.parse(err) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        return {
          code: typeof parsed.code === 'string' ? parsed.code : undefined,
          message: typeof parsed.message === 'string' ? parsed.message : undefined,
          lock: parsed.lock as AppLockStatus | undefined,
        };
      }
    } catch {
      return { message: err };
    }
  }
  return null;
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

export function subscribeTauriEvent<T>(
  eventName: string,
  callback: (payload: T) => void,
): () => void {
  let disposed = false;
  let unlisten: UnlistenFn | null = null;

  void listen<T>(eventName, (event) => {
    if (!disposed) {
      callback(event.payload);
    }
  })
    .then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    })
    .catch(() => {
      // Ignore event subscription error outside Tauri
    });

  return () => {
    disposed = true;
    if (unlisten) {
      unlisten();
      unlisten = null;
    }
  };
}

/**
 * Installs the native `window.agendameaWindow` adapter backed by Tauri v2 IPC
 * before React mounts so every UI component works identically with zero visual changes.
 */
export function installTauriWindowBridge(): void {
  if (!isTauriRuntime() || typeof window === 'undefined') return;
  if (window.agendameaWindow) return;

  const isWindowsStore = Boolean(
    (window as unknown as { __AGENDAMEA_WINDOWS_STORE__?: boolean }).__AGENDAMEA_WINDOWS_STORE__,
  );

  const bridge: NativeWindowBridge = {
    isWindowsStore,
    startDragging: () => getCurrentWindow().startDragging(),
    minimize: () => tauriInvoke<void>('cmd_window_minimize'),
    toggleMaximize: () => tauriInvoke<boolean>('cmd_window_toggle_maximize'),
    isMaximized: () => tauriInvoke<boolean>('cmd_window_is_maximized'),
    close: () => tauriInvoke<void>('cmd_window_close'),
    onMaximizedChange: (cb) => subscribeTauriEvent<boolean>('window:maximized-changed', cb),
    onCloseRequested: (cb) => subscribeTauriEvent<unknown>('window:close-requested', () => cb()),
    onWindowMinimizedOrHidden: (cb) =>
      subscribeTauriEvent<unknown>('window:hidden-or-minimized', () => cb()),
    onFocusQuickAdd: (cb) => subscribeTauriEvent<unknown>('app:focus-quick-add', () => cb()),
    onNavigateSmartView: (cb) =>
      subscribeTauriEvent<string>('app:navigate-smart-view', (viewId) => cb(viewId as SmartView)),
    setCloseBehavior: (behavior) => tauriInvoke('cmd_set_close_behavior', { behavior }),
    performCloseAction: (action) => tauriInvoke('cmd_perform_close_action', { action }),
    setLaunchAtStartup: (enabled, minimizedToTray) =>
      tauriInvoke('cmd_set_launch_at_startup', {
        enabled: Boolean(enabled),
        minimizedToTray: typeof minimizedToTray === 'boolean' ? minimizedToTray : null,
      }),
    setGlobalQuickAddShortcut: (enabled) =>
      tauriInvoke('cmd_set_global_quick_add', { enabled: Boolean(enabled) }),
    setGlobalQuickAddShortcutKey: (shortcut) =>
      tauriInvoke('cmd_set_global_quick_add_key', { shortcut: String(shortcut || '') }),
    getShortcutStatus: () => tauriInvoke('cmd_get_shortcut_status'),
    autoResolveShortcuts: () => tauriInvoke('cmd_auto_resolve_shortcuts'),
    showDesktopNotification: (payload) =>
      tauriInvoke('cmd_show_desktop_notification', {
        title: payload.title,
        body: payload.body,
        todoId: payload.todoId ?? null,
        silent: Boolean(payload.silent),
      }),
    onReminderFired: (cb) => subscribeTauriEvent<FiredReminderPayload>('app:reminder-fired', cb),
    takePendingReminders: () => tauriInvoke<FiredReminderPayload[]>('cmd_take_pending_reminders'),
    clearSentReminders: () => tauriInvoke<{ ok: boolean }>('cmd_clear_sent_reminders'),
    takePendingIntent: () => tauriInvoke<PendingUiIntent | null>('cmd_take_pending_intent'),
    onFocusTodo: (cb) =>
      subscribeTauriEvent<string>('app:focus-todo', (id) => cb(String(id || ''))),
    getDiagnostics: () => tauriInvoke('cmd_get_diagnostics'),
    openDataFolder: () => tauriInvoke('cmd_open_data_folder'),
    openLogsFolder: () => tauriInvoke('cmd_open_logs_folder'),
    openExternalUrl: (url) => tauriInvoke('cmd_open_external_url', { url }),
    openWindowsNotificationSettings: () =>
      tauriInvoke('cmd_open_external_url', { url: 'ms-settings:notifications' }),
    openMicrosoftStorePage: () =>
      tauriInvoke('cmd_open_external_url', {
        url: 'ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZ',
      }),
    updateTrayLabels: (labels) => tauriInvoke('cmd_update_tray_labels', { labels }),
    applyAppIcon: (payload) =>
      tauriInvoke('cmd_apply_app_icon', {
        bg: payload.bg,
        fg: payload.fg,
        border: payload.border ?? null,
        gradient: payload.gradient ?? null,
      }),
    setZoomFactor: (factor) => tauriInvoke('cmd_set_zoom_factor', { factor }),
    setWindowThemeMode: (mode, bgHex, backdrop, effectiveDark, highContrast) =>
      tauriInvoke('cmd_set_window_theme_mode', {
        mode: String(mode || 'system'),
        bgHex: typeof bgHex === 'string' ? bgHex : null,
        backdrop: typeof backdrop === 'string' ? backdrop : 'none',
        effectiveDark: typeof effectiveDark === 'boolean' ? effectiveDark : null,
        highContrast: typeof highContrast === 'boolean' ? highContrast : false,
      }),
    windowReady: () => tauriInvoke<void>('cmd_window_ready'),
    getInitialLocale: () => tauriInvoke('cmd_get_initial_locale'),
    relaunch: () => tauriInvoke('cmd_relaunch'),
    checkForUpdates: () => tauriInvoke<UpdateCheckResult>('cmd_updater_check'),
    downloadAndInstallUpdate: (url) =>
      tauriInvoke('cmd_updater_download_and_install', { url: url ?? null }),
    cancelUpdateDownload: () => tauriInvoke('cmd_updater_cancel_download'),
    quitAndInstallUpdate: () => tauriInvoke('cmd_updater_quit_and_install'),
    pickCloudSyncFolder: () => tauriInvoke('cmd_cloud_pick_folder'),
    openOneDriveFolder: (folderPath) =>
      tauriInvoke('cmd_cloud_open_folder', { folderPath: folderPath ?? null }),
    onUpdateProgress: (cb) =>
      subscribeTauriEvent<number>('updater:progress', (pct) => cb(Number(pct) || 0)),
    onUpdateDownloaded: (cb) =>
      subscribeTauriEvent<{ version?: string }>('updater:downloaded', (info) =>
        cb({ version: String(info?.version || '') }),
      ),
    onUpdateError: (cb) =>
      subscribeTauriEvent<string>('updater:error', (msg) => cb(String(msg || ''))),
  };

  window.agendameaWindow = bridge;

  // Enable native frameless window dragging & double-click maximize on all `.app-drag-region` bars
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (!target.closest('.app-drag-region')) return;
    if (
      target.closest(
        'button, a, input, select, textarea, [role="button"], [role="menuitem"], .app-no-drag',
      )
    ) {
      return;
    }
    if (e.detail === 2) {
      void bridge.toggleMaximize?.();
      return;
    }
    void bridge.startDragging?.();
  });
}
