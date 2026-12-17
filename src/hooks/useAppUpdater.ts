import { type MutableRefObject, useCallback, useEffect, useRef } from 'react';
import { api } from '../api/client';
import type { UiDictionary } from '../i18n/translations';
import { updaterStore } from '../store/updaterStore';
import { safeGetLocalStorage, safeRemoveLocalStorage, safeSetLocalStorage } from '../utils/storage';

const LAST_UPDATE_CHECK_STORAGE_KEY = 'agendamea-last-update-check-at';
const LAST_UPDATE_ATTEMPT_STORAGE_KEY = 'agendamea-last-update-attempt-at';
const UPDATE_FAIL_STREAK_STORAGE_KEY = 'agendamea-update-fail-streak';
const AUTO_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const AUTO_UPDATE_STARTUP_DELAY_MS = 15_000;
const FAILURE_BACKOFF_STEPS_MS = [
  60 * 60 * 1000, // 1 hour after 1st failure
  3 * 60 * 60 * 1000, // 3 hours after 2nd failure
  6 * 60 * 60 * 1000, // 6 hours after 3rd failure
  24 * 60 * 60 * 1000, // 24 hours cap
] as const;

function readPositiveTimestamp(key: string): number {
  const raw = safeGetLocalStorage(key);
  const parsed = raw ? Number(raw) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function readFailStreak(): number {
  const raw = safeGetLocalStorage(UPDATE_FAIL_STREAK_STORAGE_KEY);
  const parsed = raw ? Number(raw) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(Math.floor(parsed), 10) : 0;
}

function recordUpdateFailure(): void {
  const nextStreak = Math.min(readFailStreak() + 1, FAILURE_BACKOFF_STEPS_MS.length);
  safeSetLocalStorage(LAST_UPDATE_ATTEMPT_STORAGE_KEY, String(Date.now()));
  safeSetLocalStorage(UPDATE_FAIL_STREAK_STORAGE_KEY, String(nextStreak));
}

function recordUpdateSuccess(): void {
  const nowStr = String(Date.now());
  safeSetLocalStorage(LAST_UPDATE_CHECK_STORAGE_KEY, nowStr);
  safeSetLocalStorage(LAST_UPDATE_ATTEMPT_STORAGE_KEY, nowStr);
  safeRemoveLocalStorage(UPDATE_FAIL_STREAK_STORAGE_KEY);
}

function computeNextAutoUpdateDelayMs(now: number): number {
  const failStreak = readFailStreak();
  if (failStreak > 0) {
    const lastAttempt = readPositiveTimestamp(LAST_UPDATE_ATTEMPT_STORAGE_KEY);
    const backoffMs =
      FAILURE_BACKOFF_STEPS_MS[Math.min(failStreak - 1, FAILURE_BACKOFF_STEPS_MS.length - 1)] ??
      AUTO_UPDATE_INTERVAL_MS;
    const elapsedSinceAttempt = now - lastAttempt;
    if (elapsedSinceAttempt < backoffMs) {
      return Math.max(AUTO_UPDATE_STARTUP_DELAY_MS, backoffMs - elapsedSinceAttempt);
    }
    return AUTO_UPDATE_STARTUP_DELAY_MS;
  }

  const lastSuccess = readPositiveTimestamp(LAST_UPDATE_CHECK_STORAGE_KEY);
  const elapsed = now - lastSuccess;
  if (elapsed >= AUTO_UPDATE_INTERVAL_MS) {
    return AUTO_UPDATE_STARTUP_DELAY_MS;
  }
  return Math.max(AUTO_UPDATE_STARTUP_DELAY_MS, AUTO_UPDATE_INTERVAL_MS - elapsed);
}

interface UseAppUpdaterOptions {
  tRef: MutableRefObject<UiDictionary>;
  showInfoToast: (message: string, tone?: 'info' | 'error') => void;
  formatUiError: (err: unknown, fallback?: string) => string;
  dispatchUpdateNotification?: (payload: { title: string; body?: string }) => void;
}

/**
 * Store-backed app updater lifecycle hook.
 * Keeps ZERO React state inside App.tsx so update checks, download percentage ticks,
 * and toggle switches cause 0 App.tsx re-renders.
 */
export function useAppUpdater({
  tRef,
  showInfoToast,
  formatUiError,
  dispatchUpdateNotification,
}: UseAppUpdaterOptions) {
  const isCheckingRef = useRef(false);
  const isDownloadingRef = useRef(false);

  // Listen to Electron native update progress, downloaded & error events
  useEffect(() => {
    const unsubProgress = window.agendameaWindow?.onUpdateProgress?.((pct) => {
      updaterStore.setUpdateState((prev) =>
        prev.status === 'downloading'
          ? { ...prev, downloadPercent: pct, errorMessage: null }
          : prev,
      );
    });
    const unsubDownloaded = window.agendameaWindow?.onUpdateDownloaded?.((info) => {
      updaterStore.setUpdateState((prev) => ({
        status: 'downloaded',
        result: prev.result
          ? {
              ...prev.result,
              latestVersion: info.version || prev.result.latestVersion,
              downloaded: true,
            }
          : prev.result,
        downloadPercent: 100,
        errorMessage: null,
      }));
      if (dispatchUpdateNotification) {
        dispatchUpdateNotification({ title: tRef.current.updateReadyToInstallLabel });
      } else {
        showInfoToast(tRef.current.updateReadyToInstallLabel, 'info');
      }
    });
    const unsubError = window.agendameaWindow?.onUpdateError?.(() => {
      if (updaterStore.getState().updateState.status !== 'downloading') return;
      const errText = tRef.current.updateErrorOfflineLabel;
      showInfoToast(errText, 'error');
      updaterStore.setUpdateState((prev) => {
        if (prev.status !== 'downloading') return prev;
        return {
          ...prev,
          status: prev.result?.updateAvailable ? 'available' : 'error',
          downloadPercent: null,
          errorMessage: errText,
        };
      });
    });
    return () => {
      if (typeof unsubProgress === 'function') unsubProgress();
      if (typeof unsubDownloaded === 'function') unsubDownloaded();
      if (typeof unsubError === 'function') unsubError();
    };
  }, [dispatchUpdateNotification, showInfoToast, tRef]);

  const runUpdateCheck = useCallback(
    async (isManual: boolean) => {
      if (isCheckingRef.current) return;
      isCheckingRef.current = true;
      updaterStore.setUpdateState((prev) => ({
        ...prev,
        status: 'checking',
        errorMessage: null,
      }));
      try {
        const res = await api.checkForUpdates();
        if (!res.ok) {
          recordUpdateFailure();
          updaterStore.setUpdateState({
            status: isManual ? 'error' : 'idle',
            result: res,
            downloadPercent: null,
            errorMessage: isManual ? tRef.current.updateErrorOfflineLabel : null,
          });
          return;
        }
        recordUpdateSuccess();
        if (res.downloaded) {
          updaterStore.setUpdateState({
            status: 'downloaded',
            result: res,
            downloadPercent: 100,
            errorMessage: null,
          });
        } else if (res.updateAvailable) {
          updaterStore.setUpdateState({
            status: 'available',
            result: res,
            downloadPercent: null,
            errorMessage: null,
          });
          if (!isManual) {
            if (dispatchUpdateNotification) {
              dispatchUpdateNotification({
                title: tRef.current.updateAvailableLabel,
                body: `v${res.latestVersion}`,
              });
            } else {
              showInfoToast(`${tRef.current.updateAvailableLabel}: v${res.latestVersion}`, 'info');
            }
          }
        } else {
          updaterStore.setUpdateState({
            status: 'up-to-date',
            result: res,
            downloadPercent: null,
            errorMessage: null,
          });
        }
      } catch {
        recordUpdateFailure();
        updaterStore.setUpdateState((prev) => ({
          status: isManual ? 'error' : 'idle',
          result: prev.result,
          downloadPercent: null,
          errorMessage: isManual ? tRef.current.updateErrorOfflineLabel : null,
        }));
      } finally {
        isCheckingRef.current = false;
      }
    },
    [dispatchUpdateNotification, showInfoToast, tRef],
  );

  // Automatic background update check: 24h cadence with 15s cold-start delay (zero interval polling, 0 requests on Store)
  useEffect(() => {
    let nextTimer: number | null = null;
    let activeEnabled: boolean | null = null;
    let disposed = false;

    const clearTimer = () => {
      if (nextTimer !== null) {
        window.clearTimeout(nextTimer);
        nextTimer = null;
      }
    };

    const scheduleNextCheck = () => {
      if (disposed || !activeEnabled) return;
      clearTimer();
      const delayMs = computeNextAutoUpdateDelayMs(Date.now());

      nextTimer = window.setTimeout(() => {
        nextTimer = null;
        if (disposed || !activeEnabled) return;
        void runUpdateCheck(false).finally(() => {
          if (!disposed && activeEnabled) {
            scheduleNextCheck();
          }
        });
      }, delayMs);
    };

    const syncScheduler = () => {
      const st = updaterStore.getState();
      // Wait for bootstrap hydration so App Lock screen NEVER ignores a user's `autoUpdateCheck: false` setting!
      const wantsAuto =
        st.hydrated && st.autoUpdateCheck && !window.agendameaWindow?.isWindowsStore;
      if (wantsAuto === activeEnabled) return;
      activeEnabled = wantsAuto;
      clearTimer();
      if (!wantsAuto) return;
      scheduleNextCheck();
    };

    syncScheduler();
    const unsubscribe = updaterStore.subscribe(syncScheduler);
    return () => {
      disposed = true;
      unsubscribe();
      clearTimer();
    };
  }, [runUpdateCheck]);

  const handleManualCheckForUpdates = useCallback(async () => {
    await runUpdateCheck(true);
  }, [runUpdateCheck]);

  const handleDownloadAndInstallUpdate = useCallback(async () => {
    if (isDownloadingRef.current) return;
    const current = updaterStore.getState().updateState;
    const res = current.result;
    if (!res) return;
    const installerUrl = res.setupUrl || null;
    const downloadUrl = installerUrl || res.msixUrl || res.portableUrl || res.releaseUrl;
    if (
      window.agendameaWindow?.downloadAndInstallUpdate &&
      (res.nativeAutoUpdateReady || installerUrl)
    ) {
      isDownloadingRef.current = true;
      updaterStore.setUpdateState((prev) => ({
        ...prev,
        status: 'downloading',
        downloadPercent: 5,
        errorMessage: null,
      }));
      try {
        const outcome = await window.agendameaWindow.downloadAndInstallUpdate(installerUrl || '');
        if (outcome?.cancelled) {
          updaterStore.setUpdateState((prev) => ({
            ...prev,
            status: prev.result?.updateAvailable ? 'available' : 'idle',
            downloadPercent: null,
            errorMessage: null,
          }));
        } else if (outcome?.downloaded) {
          updaterStore.setUpdateState((prev) => ({
            ...prev,
            status: 'downloaded',
            downloadPercent: 100,
            errorMessage: null,
          }));
        } else if (outcome?.ok && (outcome.launchedInstaller || outcome.launchedExternal)) {
          updaterStore.setUpdateState((prev) => ({
            ...prev,
            status: 'available',
            downloadPercent: null,
            errorMessage: null,
          }));
        } else if (updaterStore.getState().updateState.status !== 'downloaded') {
          const errText = tRef.current.updateErrorOfflineLabel;
          if (!updaterStore.getState().updateState.errorMessage) {
            showInfoToast(errText, 'error');
          }
          updaterStore.setUpdateState((prev) => {
            if (prev.status === 'downloaded') return prev;
            return {
              ...prev,
              status: 'available',
              downloadPercent: null,
              errorMessage: prev.errorMessage ?? errText,
            };
          });
        }
      } catch (err) {
        const errText = formatUiError(err, tRef.current.updateErrorOfflineLabel);
        showInfoToast(errText, 'error');
        updaterStore.setUpdateState((prev) => ({
          ...prev,
          status: prev.result?.updateAvailable ? 'available' : 'error',
          downloadPercent: null,
          errorMessage: errText,
        }));
      } finally {
        isDownloadingRef.current = false;
      }
      return;
    }
    if (/^https?:\/\//i.test(downloadUrl)) {
      if (window.agendameaWindow?.openExternalUrl) {
        void window.agendameaWindow.openExternalUrl(downloadUrl);
      } else {
        window.open(downloadUrl, '_blank', 'noopener,noreferrer');
      }
    }
  }, [formatUiError, showInfoToast, tRef]);

  const handleCancelUpdateDownload = useCallback(async () => {
    try {
      await window.agendameaWindow?.cancelUpdateDownload?.();
    } catch {
      // Ignore cancel IPC failure
    }
    updaterStore.setUpdateState((prev) => ({
      ...prev,
      status: prev.result?.updateAvailable ? 'available' : 'idle',
      downloadPercent: null,
      errorMessage: null,
    }));
  }, []);

  const handleQuitAndInstallUpdate = useCallback(async () => {
    try {
      const outcome = await window.agendameaWindow?.quitAndInstallUpdate?.();
      if (outcome && outcome.ok === false) {
        const errText = tRef.current.updateErrorOfflineLabel;
        showInfoToast(errText, 'error');
        updaterStore.setUpdateState((prev) => ({
          ...prev,
          status: prev.result?.updateAvailable ? 'available' : 'error',
          downloadPercent: null,
          errorMessage: errText,
        }));
      }
    } catch (err) {
      const errText = formatUiError(err, tRef.current.updateErrorOfflineLabel);
      showInfoToast(errText, 'error');
      updaterStore.setUpdateState((prev) => ({
        ...prev,
        status: prev.result?.updateAvailable ? 'available' : 'error',
        downloadPercent: null,
        errorMessage: errText,
      }));
    }
  }, [formatUiError, showInfoToast, tRef]);

  return {
    handleManualCheckForUpdates,
    handleDownloadAndInstallUpdate,
    handleCancelUpdateDownload,
    handleQuitAndInstallUpdate,
  };
}
