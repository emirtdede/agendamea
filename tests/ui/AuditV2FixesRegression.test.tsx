import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextMenu } from '../../src/components/ContextMenu';
import { UpdateSettingsSection } from '../../src/components/UpdateSettingsSection';
import { EN_DICTIONARY } from '../../src/i18n/core/enDictionary';
import { localizeErrorMessage } from '../../src/i18n/core/errorLocalizer';
import { TR_DICTIONARY } from '../../src/i18n/core/trDictionary';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import { createShortcutStore } from '../../src/store/shortcutStore';
import type { AppSettings } from '../../src/types';
import { getCachedDateTimeFormatter } from '../../src/utils/intlCache';

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    themeMode: 'system',
    themeId: 'gradient',
    windowBackdrop: 'acrylic',
    customThemeColor: '#1d4ed8',
    language: 'en',
    sidebarCollapsed: false,
    zoomPercent: 100,
    highContrast: false,
    reducedMotion: false,
    strongFocusRing: false,
    listDensity: 'comfortable',
    showMenuCounts: true,
    closeBehavior: 'ask',
    launchAtStartup: false,
    launchMinimizedToTray: false,
    weekStartsOn: 'monday',
    timeFormat: '24h',
    defaultStartupView: 'all',
    defaultLayoutMode: 'list',
    defaultPriority: 'normal',
    completedTaskBehavior: 'bottom',
    confirmBeforeDelete: false,
    trashAutoPurgeDays: 30,
    ...overrides,
  };
}

describe('Audit v2 regression suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    delete window.agendameaWindow;
  });

  it('B9: UpdateSettingsSection renders inline errorMessage even when status is available', () => {
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <UpdateSettingsSection
          autoUpdateCheck={true}
          updateState={{
            status: 'available',
            result: {
              ok: true,
              currentVersion: '2.0.0',
              latestVersion: '2.1.0',
              updateAvailable: true,
              releaseName: 'v2.1.0',
              releaseNotes: 'Fixes',
              publishedAt: '2026-12-17T00:00:00Z',
              releaseUrl: 'https://github.com/emirtdede/agendamea/releases/tag/v2.1.0',
              setupUrl: 'https://github.com/emirtdede/agendamea/releases/download/v2.1.0/setup.exe',
              checkedAt: '2026-12-17T00:00:00Z',
            },
            downloadPercent: null,
            errorMessage: 'Download interrupted.',
          }}
          onToggleAutoUpdateCheck={vi.fn()}
          onCheckNow={vi.fn().mockResolvedValue(undefined)}
          onDownloadAndInstall={vi.fn().mockResolvedValue(undefined)}
        />
      </I18nProvider>,
    );

    expect(screen.getByText('Download interrupted.')).toBeInTheDocument();
  });

  it('B10: shortcutStore rolls back failed OS hotkey registration and persists the rolled-back key', async () => {
    const persist = vi.fn().mockResolvedValue(makeSettings());
    window.agendameaWindow = {
      setGlobalQuickAddShortcutKey: vi.fn().mockResolvedValue({
        ok: false,
        registered: false,
        globalQuickAddShortcutKey: 'CommandOrControl+Alt+N',
      }),
    };

    const store = createShortcutStore(persist, vi.fn());
    store.setGlobalQuickAddKey('CommandOrControl+Alt+X');

    await waitFor(() => {
      expect(store.getState().globalQuickAddShortcutKey).toBe('CommandOrControl+Alt+N');
      expect(store.getState().quickAddRegistered).toBe(false);
    });
    expect(persist).toHaveBeenCalledWith({ globalQuickAddShortcutKey: 'CommandOrControl+Alt+N' });
  });

  it('B10: preferencesStore reconciles launchAtStartup when MSIX StartupTask rejects enabling', async () => {
    const persist = vi.fn().mockResolvedValue(makeSettings());
    window.agendameaWindow = {
      setLaunchAtStartup: vi.fn().mockResolvedValue({ ok: true, launchAtStartup: false }),
    };

    const store = createPreferencesStore(persist, vi.fn());
    store.setLaunchAtStartup(true);

    await waitFor(() => {
      expect(store.getState().launchAtStartup).toBe(false);
    });
    expect(persist).toHaveBeenCalledWith({ launchAtStartup: false });
    store.disposeTimers();
  });

  it('B13: ContextMenu cancels pending close timer when reopened at new coordinates', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const items = [{ id: 'a', label: 'Edit', onSelect: vi.fn() }];
    const { rerender } = render(<ContextMenu x={100} y={100} items={items} onClose={onClose} />);

    fireEvent.mouseDown(document.body);
    rerender(<ContextMenu x={240} y={180} items={items} onClose={onClose} />);
    vi.advanceTimersByTime(200);
    expect(onClose.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('D4: localizeErrorMessage does not misreport generic JSON errors as invalid backup files', () => {
    const aiJsonErr = new Error('Malformed JSON payload returned by provider');
    expect(
      localizeErrorMessage(aiJsonErr, EN_DICTIONARY.operationFailedToast, 'en', EN_DICTIONARY),
    ).toBe(EN_DICTIONARY.operationFailedToast);
    expect(
      localizeErrorMessage(aiJsonErr, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY),
    ).toBe(TR_DICTIONARY.operationFailedToast);

    const backupErr = new Error('Geçersiz yedek dosyası');
    expect(
      localizeErrorMessage(backupErr, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY),
    ).toBe(TR_DICTIONARY.importInvalidBackupError);
  });

  it('D5: applyRestored syncs priorityColors to localStorage and intlCache defaults fallback to en-US', () => {
    const store = createPreferencesStore(vi.fn().mockResolvedValue(makeSettings()), vi.fn());
    store.applyRestored(
      makeSettings({
        priorityColors: { high: '#dc2626', normal: '#0284c7', low: '#16a34a' },
      }),
    );

    expect(JSON.parse(localStorage.getItem('agendamea-priority-colors') ?? '{}')).toEqual({
      high: '#dc2626',
      normal: '#0284c7',
      low: '#16a34a',
    });
    store.disposeTimers();

    const fmt = getCachedDateTimeFormatter('', 'default-fallback-check', { month: 'short' });
    expect(fmt.resolvedOptions().locale.toLowerCase()).toMatch(/^en/);
  });
});
