import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client';
import { useAppUpdater } from '../../src/hooks/useAppUpdater';
import { TR_DICTIONARY } from '../../src/i18n/translations';
import { updaterStore } from '../../src/store/updaterStore';
import { safeRemoveLocalStorage, safeSetLocalStorage } from '../../src/utils/storage';

describe('Idle efficiency guards (T-003 & FIND-001)', () => {
  beforeEach(() => {
    localStorage.clear();
    updaterStore.patchState({ hydrated: false, autoUpdateCheck: true });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete window.agendameaWindow;
  });

  it('safeSetLocalStorage skips redundant writes when value is unchanged', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem');

    expect(safeSetLocalStorage('agendamea-test-key', 'alpha')).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);

    // Identical write must be a strict no-op (0 Chromium LevelDB disk flushes)
    expect(safeSetLocalStorage('agendamea-test-key', 'alpha')).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);

    // Changed value writes once
    expect(safeSetLocalStorage('agendamea-test-key', 'beta')).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);

    safeRemoveLocalStorage('agendamea-test-key');
    expect(localStorage.getItem('agendamea-test-key')).toBeNull();
  });

  it('useAppUpdater waits for bootstrap hydration so locked startup never leaks outbound calls', async () => {
    vi.useFakeTimers();
    const checkSpy = vi.spyOn(api, 'checkForUpdates');

    const { unmount } = renderHook(() =>
      useAppUpdater({
        tRef: { current: TR_DICTIONARY },
        showInfoToast: vi.fn(),
        formatUiError: () => 'err',
      }),
    );

    // Before hydrateAutoUpdateCheck() (e.g. App Lock locked screen), zero requests may fire
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(checkSpy).not.toHaveBeenCalled();

    // Hydrating with autoUpdateCheck=false must keep requests strictly at 0
    act(() => {
      updaterStore.hydrateAutoUpdateCheck(false);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000);
    });
    expect(checkSpy).not.toHaveBeenCalled();
    unmount();
  });

  it('useAppUpdater backs off 1h on offline failure instead of retrying every 15s (FIND-001)', async () => {
    vi.useFakeTimers();
    updaterStore.hydrateAutoUpdateCheck(true);
    const checkSpy = vi.spyOn(api, 'checkForUpdates').mockResolvedValue({
      ok: false,
      currentVersion: '1.1.0',
      latestVersion: '1.1.0',
      updateAvailable: false,
      releaseName: 'Agendamea v1.1.0',
      releaseNotes: '',
      publishedAt: null,
      releaseUrl: 'https://github.com/emirtdede/agendamea/releases/latest',
      setupUrl: null,
      checkedAt: new Date().toISOString(),
    });

    const { unmount } = renderHook(() =>
      useAppUpdater({
        tRef: { current: TR_DICTIONARY },
        showInfoToast: vi.fn(),
        formatUiError: () => 'err',
      }),
    );

    // Initial attempt fires at 15s and fails offline
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16_000);
    });
    expect(checkSpy).toHaveBeenCalledTimes(1);

    // Over the next 55 minutes, MUST NOT retry every 15s (zero retry storm!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(55 * 60_000);
    });
    expect(checkSpy).toHaveBeenCalledTimes(1);

    // After 1 hour backoff completes, retries once
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6 * 60_000);
    });
    expect(checkSpy).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('useAppUpdater delays cold-start check by 15s and skips automatic checks within 24h', async () => {
    vi.useFakeTimers();
    updaterStore.hydrateAutoUpdateCheck(true);
    const checkSpy = vi.spyOn(api, 'checkForUpdates').mockResolvedValue({
      ok: true,
      currentVersion: '1.1.0',
      latestVersion: '1.1.0',
      updateAvailable: false,
      releaseName: 'Agendamea v1.1.0',
      releaseNotes: '',
      publishedAt: null,
      releaseUrl: 'https://github.com/emirtdede/agendamea/releases/latest',
      setupUrl: null,
      checkedAt: new Date().toISOString(),
    });

    const tRef = { current: TR_DICTIONARY };
    const { unmount } = renderHook(() =>
      useAppUpdater({
        tRef,
        showInfoToast: vi.fn(),
        formatUiError: () => 'err',
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(checkSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(checkSpy).toHaveBeenCalledTimes(1);
    unmount();

    // Relaunching within 24h must NOT make a network call at 15s
    checkSpy.mockClear();
    const second = renderHook(() =>
      useAppUpdater({
        tRef,
        showInfoToast: vi.fn(),
        formatUiError: () => 'err',
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(checkSpy).not.toHaveBeenCalled();
    second.unmount();
  });

  it('useAppUpdater makes zero automatic requests on Microsoft Store builds', async () => {
    vi.useFakeTimers();
    updaterStore.hydrateAutoUpdateCheck(true);
    window.agendameaWindow = { isWindowsStore: true };
    const checkSpy = vi.spyOn(api, 'checkForUpdates');

    const { unmount } = renderHook(() =>
      useAppUpdater({
        tRef: { current: TR_DICTIONARY },
        showInfoToast: vi.fn(),
        formatUiError: () => 'err',
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60_000);
    });
    expect(checkSpy).not.toHaveBeenCalled();
    unmount();
  });
});
