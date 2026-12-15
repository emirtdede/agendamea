import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiLocalizedError, AppLockRequiredError, api } from '../../src/api/client';
import { installTauriWindowBridge } from '../../src/api/tauriBridge';
import { AppLockScreen } from '../../src/components/AppLockScreen';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { createAppLockStore } from '../../src/store/appLockStore';

describe('Tauri v2 IPC Adapter & Native Window Bridge (@tauri-apps/api/mocks)', () => {
  afterEach(() => {
    clearMocks();
    delete (window as unknown as { __AGENDAMEA_WINDOWS_STORE__?: unknown })
      .__AGENDAMEA_WINDOWS_STORE__;
    delete (window as unknown as { __AGENDAMEA_INITIAL_LOCK__?: unknown })
      .__AGENDAMEA_INITIAL_LOCK__;
    delete window.agendameaWindow;
    vi.restoreAllMocks();
  });

  it('routes api CRUD, export, relaunch, and lock errors via official Tauri mockIPC + mockWindows', async () => {
    mockWindows('main');
    const calls: Array<{ cmd: string; args: unknown }> = [];

    mockIPC((cmd, args) => {
      calls.push({ cmd, args });
      if (cmd === 'cmd_bootstrap') {
        return {
          categories: [],
          todos: [],
          trashedCategories: [],
          trashedTodos: [],
          settings: { themeMode: 'system', themeId: 'palette-black', language: 'tr' },
        };
      }
      if (cmd === 'cmd_export_backup') {
        return {
          jsonText: JSON.stringify({ app: 'Agendamea', todos: [] }),
          fileName: 'agendamea-backup-2026.json',
        };
      }
      if (cmd === 'cmd_create_todo') {
        throw {
          code: 'APP_LOCKED',
          message: 'APP_LOCKED',
          lock: {
            enabled: true,
            locked: true,
            type: 'pin6',
            autoLockMinutes: 5,
            lockOnMinimize: false,
            failedAttempts: 0,
            retryAfterSeconds: 0,
          },
        };
      }
      if (cmd === 'cmd_delete_todo') {
        throw { code: 'NOT_FOUND', message: 'Görev bulunamadı.' };
      }
      return { ok: true };
    });

    const boot = await api.bootstrap();
    expect(boot.settings.language).toBe('tr');
    expect(calls[0]?.cmd).toBe('cmd_bootstrap');

    const exported = await api.exportBackupBlob('tr');
    expect(exported.fileName).toBe('agendamea-backup-2026.json');
    expect(await exported.blob.text()).toContain('"Agendamea"');

    await expect(api.createTodo({ title: 'Blocked' })).rejects.toBeInstanceOf(AppLockRequiredError);
    await expect(api.deleteTodo('missing-id')).rejects.toBeInstanceOf(ApiLocalizedError);

    installTauriWindowBridge();
    await window.agendameaWindow?.relaunch?.();
    expect(calls.some((c) => c.cmd === 'cmd_relaunch')).toBe(true);
  });

  it('installs window.agendameaWindow bridge with Store channel flag and allowlisted external links', async () => {
    mockWindows('main');
    const calls: Array<{ cmd: string; args: unknown }> = [];
    mockIPC((cmd, args) => {
      calls.push({ cmd, args });
      return { ok: true };
    });
    (window as unknown as { __AGENDAMEA_WINDOWS_STORE__: boolean }).__AGENDAMEA_WINDOWS_STORE__ =
      true;

    installTauriWindowBridge();
    expect(window.agendameaWindow).toBeDefined();
    expect(window.agendameaWindow?.isWindowsStore).toBe(true);

    await window.agendameaWindow?.openExternalUrl?.('https://vellium.dev');
    expect(calls).toContainEqual({
      cmd: 'cmd_open_external_url',
      args: { url: 'https://vellium.dev' },
    });

    await window.agendameaWindow?.openWindowsNotificationSettings?.();
    expect(calls).toContainEqual({
      cmd: 'cmd_open_external_url',
      args: { url: 'ms-settings:notifications' },
    });
  });

  it('hydrates zero-flash initial App Lock synchronously before first paint and unlocks via Tauri IPC', async () => {
    mockWindows('main');
    mockIPC((cmd, args) => {
      if (cmd === 'cmd_app_lock_verify') {
        const secret = (args as { secret?: string })?.secret;
        if (secret === '246810') {
          return {
            ok: true,
            status: {
              enabled: true,
              locked: false,
              type: 'pin6',
              autoLockMinutes: 5,
              lockOnMinimize: true,
              hasRecoveryCode: true,
              failedAttempts: 0,
              retryAfterSeconds: 0,
            },
          };
        }
        return {
          ok: false,
          code: 'WRONG_CREDENTIAL',
          status: {
            enabled: true,
            locked: true,
            type: 'pin6',
            autoLockMinutes: 5,
            lockOnMinimize: true,
            hasRecoveryCode: true,
            failedAttempts: 1,
            retryAfterSeconds: 0,
          },
        };
      }
      return { ok: true };
    });

    (window as unknown as { __AGENDAMEA_INITIAL_LOCK__: unknown }).__AGENDAMEA_INITIAL_LOCK__ = {
      enabled: true,
      locked: true,
      type: 'pin6',
      autoLockMinutes: 5,
      lockOnMinimize: true,
      hasRecoveryCode: true,
      failedAttempts: 0,
      retryAfterSeconds: 0,
    };

    // Synchronous zero-flash check: store is ALREADY locked on first tick before any async call
    const bootLockStore = createAppLockStore();
    expect(bootLockStore.getState().enabled).toBe(true);
    expect(bootLockStore.getState().locked).toBe(true);
    expect(bootLockStore.getState().type).toBe('pin6');

    const onUnlocked = vi.fn();
    const user = userEvent.setup();
    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <AppLockScreen lockType="pin6" onUnlocked={onUnlocked} />
      </I18nProvider>,
    );

    expect(screen.getByTestId('app-lock-screen')).toBeInTheDocument();
    const pinInput = screen.getByTestId('app-lock-pin-input');
    await user.type(pinInput, '246810');
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });
});
