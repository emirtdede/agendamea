import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiLocalizedError, AppLockRequiredError, api } from '../../src/api/client';
import { installTauriWindowBridge } from '../../src/api/tauriBridge';

describe('Tauri v2 IPC Adapter & Native Window Bridge', () => {
  afterEach(() => {
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    delete (window as unknown as { __AGENDAMEA_WINDOWS_STORE__?: unknown })
      .__AGENDAMEA_WINDOWS_STORE__;
    delete window.agendameaWindow;
    vi.restoreAllMocks();
  });

  it('routes api CRUD & export calls through Tauri IPC and maps Rust APP_LOCKED errors', async () => {
    const mockInvoke = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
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
      return { ok: true, cmd, args };
    });

    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: mockInvoke,
    };

    const boot = await api.bootstrap();
    expect(boot.settings.language).toBe('tr');
    expect(mockInvoke).toHaveBeenCalledWith('cmd_bootstrap', {}, undefined);

    const exported = await api.exportBackupBlob('tr');
    expect(exported.fileName).toBe('agendamea-backup-2026.json');
    expect(await exported.blob.text()).toContain('"Agendamea"');

    await expect(api.createTodo({ title: 'Blocked' })).rejects.toBeInstanceOf(AppLockRequiredError);
    await expect(api.deleteTodo('missing-id')).rejects.toBeInstanceOf(ApiLocalizedError);
  });

  it('installs window.agendameaWindow bridge with Store channel flag in Tauri runtime', async () => {
    const mockInvoke = vi.fn(async () => ({ ok: true }));
    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = {
      invoke: mockInvoke,
    };
    (window as unknown as { __AGENDAMEA_WINDOWS_STORE__: boolean }).__AGENDAMEA_WINDOWS_STORE__ =
      true;

    installTauriWindowBridge();
    expect(window.agendameaWindow).toBeDefined();
    expect(window.agendameaWindow?.isWindowsStore).toBe(true);

    await window.agendameaWindow?.openExternalUrl?.('https://vellium.dev');
    expect(mockInvoke).toHaveBeenCalledWith(
      'cmd_open_external_url',
      { url: 'https://vellium.dev' },
      undefined,
    );
  });
});
