'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let _iconGenMod = null;
let _loggerMod = null;

function getIconGen() {
  if (!_iconGenMod) _iconGenMod = require('../iconGenerator.cjs');
  return _iconGenMod;
}

const ipcLog = () => {
  if (!_loggerMod) _loggerMod = require('../../shared/logger.cjs');
  return _loggerMod.getAppLogger('main');
};

function detectDefaultBackupFolder(app) {
  const candidates = [
    process.env.OneDriveConsumer,
    process.env.OneDrive,
    process.env.OneDriveCommercial,
    path.join(os.homedir(), 'OneDrive'),
  ].filter((p) => typeof p === 'string' && p.trim().length > 0);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        return path.join(candidate, 'Agendamea');
      }
    } catch {
      // Ignore inaccessible path
    }
  }
  return path.join(app.getPath('userData'), 'Backups');
}

function registerCoreIpcHandlers(ctx) {
  const {
    app,
    dialog,
    ipcMain,
    nativeImage,
    Notification,
    shell,
    pkgVersion,
    resolveSenderWindow,
    assertTrustedIpcSender,
    getMainWindow,
    getActivePort,
    getRuntimeRoot,
    getTray,
    ensureTray,
    buildTrayImage,
    resolveStartupIcons,
    showAndFocusMainWindow,
    performFullQuit,
    performAppRelaunch,
    setCloseBehavior,
    setWindowThemeMode,
    applyLoginItemSetting,
    syncGlobalQuickAddShortcut,
    getShortcutRegistrationStatus,
    autoResolveBlockedShortcuts,
    saveWindowPrefs,
    updateTrayLabels,
    rebuildWindowsJumpList,
    invalidateIconCache,
    consumeInitialLocaleInfo,
  } = ctx;

  const activeNotifications = new Set();
  let lastAppliedIconSig = '';

  ipcMain.handle('window:minimize', (event) => {
    resolveSenderWindow(event)?.minimize();
  });

  ipcMain.handle('window:toggle-maximize', (event) => {
    const win = resolveSenderWindow(event);
    if (!win) return false;
    if (win.isFullScreen()) {
      win.setFullScreen(false);
      return false;
    }
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  });

  ipcMain.handle('window:is-maximized', (event) => {
    const win = resolveSenderWindow(event);
    if (!win) return false;
    return win.isMaximized() || win.isFullScreen();
  });

  ipcMain.handle('window:close', (event) => {
    resolveSenderWindow(event)?.close();
  });

  ipcMain.handle('window:set-close-behavior', (event, behavior) => {
    assertTrustedIpcSender(event);
    return setCloseBehavior(behavior);
  });

  ipcMain.handle('startup:set-login-item', (event, enabled, minimizedToTray) => {
    assertTrustedIpcSender(event);
    const val = applyLoginItemSetting(
      Boolean(enabled),
      typeof minimizedToTray === 'boolean' ? minimizedToTray : undefined,
    );
    saveWindowPrefs(app.getPath('userData'));
    return { ok: true, launchAtStartup: val };
  });

  ipcMain.handle('shortcut:set-global-quick-add', (event, enabled) => {
    assertTrustedIpcSender(event);
    const state = syncGlobalQuickAddShortcut(Boolean(enabled));
    saveWindowPrefs(app.getPath('userData'));
    return {
      ok: true,
      registered: state.registered,
      globalQuickAddShortcut: state.enabled,
    };
  });

  ipcMain.handle('shortcut:set-global-quick-add-key', (event, shortcutKey) => {
    assertTrustedIpcSender(event);
    const state = syncGlobalQuickAddShortcut(undefined, shortcutKey);
    saveWindowPrefs(app.getPath('userData'));
    return {
      ok: state.registered,
      registered: state.registered,
      globalQuickAddShortcutKey: state.key,
    };
  });

  ipcMain.handle('shortcut:get-status', (event) => {
    assertTrustedIpcSender(event);
    return typeof getShortcutRegistrationStatus === 'function'
      ? getShortcutRegistrationStatus()
      : {
          quickAddEnabled: true,
          quickAddRegistered: true,
        };
  });

  ipcMain.handle('shortcut:auto-resolve', (event) => {
    assertTrustedIpcSender(event);
    if (typeof autoResolveBlockedShortcuts !== 'function') {
      return { ok: true, resolvedAny: false };
    }
    const res = autoResolveBlockedShortcuts();
    if (res?.resolvedAny) {
      saveWindowPrefs(app.getPath('userData'));
    }
    return res;
  });

  ipcMain.handle('notification:show', (event, payload) => {
    assertTrustedIpcSender(event);
    try {
      if (
        !Notification ||
        typeof Notification.isSupported !== 'function' ||
        !Notification.isSupported()
      ) {
        return { ok: false, supported: false };
      }
      const title =
        typeof payload?.title === 'string' && payload.title.trim()
          ? payload.title.trim().slice(0, 120)
          : 'Agendamea';
      const body = typeof payload?.body === 'string' ? payload.body.trim().slice(0, 260) : '';
      const todoId = typeof payload?.todoId === 'string' ? payload.todoId : null;
      const { icoPath, notifPngPath } = resolveStartupIcons(getRuntimeRoot());
      const notifIconPath =
        notifPngPath && fs.existsSync(notifPngPath)
          ? notifPngPath
          : icoPath && fs.existsSync(icoPath)
            ? icoPath
            : undefined;
      const notif = new Notification({
        title,
        body,
        icon: notifIconPath,
        silent: Boolean(payload?.silent),
      });
      activeNotifications.add(notif);
      let released = false;
      const releaseNotif = () => {
        if (released) return;
        released = true;
        activeNotifications.delete(notif);
        clearTimeout(cleanupTimer);
      };
      const cleanupTimer = setTimeout(releaseNotif, 60_000);
      cleanupTimer.unref?.();

      notif.on('click', () => {
        releaseNotif();
        showAndFocusMainWindow();
        const win = getMainWindow();
        if (todoId && win && !win.isDestroyed()) {
          win.webContents.send('app:focus-todo', todoId);
        }
      });
      notif.on('close', releaseNotif);
      notif.on('failed', releaseNotif);
      notif.show();
      return { ok: true, supported: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('app:get-diagnostics', (event) => {
    assertTrustedIpcSender(event);
    const userDataDir = app.getPath('userData');
    const logsDir = path.join(userDataDir, 'logs');
    const distributionChannel = process.windowsStore ? 'store' : app.isPackaged ? 'setup' : 'dev';
    const shortcutStatus =
      typeof getShortcutRegistrationStatus === 'function' ? getShortcutRegistrationStatus() : null;
    return {
      appVersion: app.getVersion() || pkgVersion,
      electronVersion: process.versions.electron || '',
      chromeVersion: process.versions.chrome || '',
      nodeVersion: process.versions.node || '',
      platform: process.platform,
      arch: process.arch,
      osRelease: typeof os.release === 'function' ? os.release() : '',
      isWindowsStore: Boolean(process.windowsStore),
      distributionChannel,
      locale: typeof app.getLocale === 'function' ? app.getLocale() : 'en',
      runtimePort: getActivePort(),
      userDataDir,
      logsDir,
      quickAddRegistered: shortcutStatus ? Boolean(shortcutStatus.quickAddRegistered) : true,
    };
  });

  ipcMain.handle('app:open-data-folder', async (event) => {
    assertTrustedIpcSender(event);
    try {
      const target = app.getPath('userData');
      fs.mkdirSync(target, { recursive: true });
      const errMsg = await shell.openPath(target);
      return { ok: !errMsg, path: target };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('app:open-logs-folder', async (event) => {
    assertTrustedIpcSender(event);
    try {
      const target = path.join(app.getPath('userData'), 'logs');
      fs.mkdirSync(target, { recursive: true });
      const errMsg = await shell.openPath(target);
      return { ok: !errMsg, path: target };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('app:open-windows-notifications', async (event) => {
    assertTrustedIpcSender(event);
    try {
      await shell.openExternal('ms-settings:notifications');
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('app:open-microsoft-store', async (event) => {
    assertTrustedIpcSender(event);
    try {
      await shell.openExternal('ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZ');
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('window:perform-close-action', (event, action) => {
    if (action === 'tray') {
      const win = resolveSenderWindow(event);
      ensureTray(getRuntimeRoot());
      win?.hide();
      return { ok: true, action: 'tray' };
    }
    if (action === 'quit') {
      performFullQuit();
      return { ok: true, action: 'quit' };
    }
    return { ok: false };
  });

  ipcMain.handle('tray:update-labels', (event, labels) => {
    assertTrustedIpcSender(event);
    updateTrayLabels(labels);
    return { ok: true };
  });

  ipcMain.handle('window:set-zoom', (event, factor) => {
    assertTrustedIpcSender(event);
    const win = resolveSenderWindow(event);
    const num = Number(factor);
    if (!win || !Number.isFinite(num)) return { ok: false };
    const clamped = Math.max(0.8, Math.min(1.5, num));
    if (
      typeof win.webContents.getZoomFactor === 'function' &&
      Math.abs(win.webContents.getZoomFactor() - clamped) < 0.001
    ) {
      return { ok: true, factor: clamped };
    }
    win.webContents.setZoomFactor(clamped);
    return { ok: true, factor: clamped };
  });

  ipcMain.handle('window:set-theme-mode', (event, mode) => {
    assertTrustedIpcSender(event);
    if (typeof setWindowThemeMode === 'function') {
      return setWindowThemeMode(mode);
    }
    return { ok: false };
  });

  ipcMain.handle('app:get-initial-locale', (event) => {
    assertTrustedIpcSender(event);
    return consumeInitialLocaleInfo();
  });

  ipcMain.handle('app:relaunch', (event) => {
    assertTrustedIpcSender(event);
    if (typeof performAppRelaunch === 'function') {
      setTimeout(() => {
        performAppRelaunch();
      }, 30);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('icon:apply', (event, payload) => {
    assertTrustedIpcSender(event);
    try {
      const bg =
        payload && typeof payload.bg === 'string' ? payload.bg.trim().toLowerCase() : '#000000';
      const fg =
        payload && typeof payload.fg === 'string' ? payload.fg.trim().toLowerCase() : '#ffffff';
      const gradient =
        payload?.gradient && Array.isArray(payload.gradient.stops)
          ? {
              stops: payload.gradient.stops.filter((s) => typeof s === 'string').slice(0, 6),
              angle: Number(payload.gradient.angle) || 135,
            }
          : null;
      const userDataDir = app.getPath('userData');
      const iconGen = getIconGen();
      const gradSig = gradient ? `${gradient.angle}:${gradient.stops.join(',')}` : '';
      const iconSig = `${bg}|${fg}|${gradSig}`;

      if (lastAppliedIconSig === iconSig) {
        const saved = iconGen.readSavedActiveIcon(userDataDir);
        if (saved?.icoPath) {
          return { ok: true, icoPath: saved.icoPath, cached: true };
        }
      }

      const generated = iconGen.ensureDynamicIconFiles(userDataDir, bg, fg, gradient);
      lastAppliedIconSig = iconSig;
      if (typeof invalidateIconCache === 'function') {
        invalidateIconCache();
      }

      const win = resolveSenderWindow(event);
      if (win && !win.isDestroyed() && typeof win.setIcon === 'function') {
        const winImg = nativeImage.createFromPath(generated.icoPath);
        win.setIcon(!winImg.isEmpty() ? winImg : generated.icoPath);
      }

      const activeTray = getTray();
      if (activeTray) {
        const trayImg = buildTrayImage(generated.trayPngPath);
        if (!trayImg.isEmpty()) {
          activeTray.setImage(trayImg);
        }
      }
      rebuildWindowsJumpList();

      return { ok: true, icoPath: generated.icoPath };
    } catch (err) {
      ipcLog().error({ err }, 'Icon update error');
      return { ok: false, error: 'Icon update failed' };
    }
  });

  ipcMain.handle('onedrive:pick-folder', async (event) => {
    assertTrustedIpcSender(event);
    try {
      const win = resolveSenderWindow(event);
      const defaultFolder = detectDefaultBackupFolder(app);
      const res = await dialog.showOpenDialog(win ?? undefined, {
        defaultPath: fs.existsSync(defaultFolder) ? defaultFolder : os.homedir(),
        properties: ['openDirectory', 'createDirectory'],
      });
      if (res.canceled || !Array.isArray(res.filePaths) || !res.filePaths[0]) {
        return { ok: false, canceled: true };
      }
      return { ok: true, canceled: false, folderPath: path.resolve(res.filePaths[0]) };
    } catch {
      return { ok: false, canceled: true };
    }
  });

  ipcMain.handle('onedrive:open-folder', async (event, customFolderPath) => {
    assertTrustedIpcSender(event);
    try {
      const defaultFolder = detectDefaultBackupFolder(app);
      let targetFolder = defaultFolder;
      if (typeof customFolderPath === 'string' && customFolderPath.trim().length > 0) {
        const raw = customFolderPath.trim();
        if (!raw.startsWith('\\\\') && !raw.startsWith('//') && !raw.includes('\0')) {
          const candidate = path.resolve(raw);
          if (candidate.startsWith('\\\\')) {
            return { ok: false };
          }
          const root = path.parse(candidate).root.toLowerCase();
          const winDir = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
          const lower = candidate.toLowerCase();
          const isSafe =
            lower !== root && lower !== winDir && !lower.startsWith(`${winDir}${path.sep}`);
          const parentDir = path.dirname(candidate);
          if (
            isSafe &&
            (candidate === defaultFolder ||
              (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) ||
              (fs.existsSync(parentDir) && fs.statSync(parentDir).isDirectory()))
          ) {
            targetFolder = candidate;
          }
        }
      }
      fs.mkdirSync(targetFolder, { recursive: true });
      const errMsg = await shell.openPath(targetFolder);
      return { ok: !errMsg, path: targetFolder };
    } catch {
      return { ok: false };
    }
  });
}

module.exports = {
  registerCoreIpcHandlers,
};
