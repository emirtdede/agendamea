import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Info,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { aiClient } from '../../api/aiClient';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import {
  getAiCopy,
  localizeAiError,
  localizeCapabilityLabel,
  localizeCompatibilityReason,
  localizeHardwareTrigger,
  localizeInstallStageMessage,
  localizeModelCoverage,
  localizeModelLimitation,
  localizeOllamaCapability,
} from '../../i18n/core/aiCopy';
import { useI18n } from '../../i18n/I18nContext';
import type {
  AiCompatibilityStatus,
  AiComputePreference,
  AiCoreSnapshot,
  AiPackageId,
  AiResolvedPackageManifest,
} from '../../types/ai';
import { getCachedDateTimeFormatter } from '../../utils/intlCache';

interface AiSettingsTabProps {
  onNotifyInfo?: (message: string) => void;
}

const REDETECT_COOLDOWN_MS = 3000;
const MIN_SPIN_FEEDBACK_MS = 340;
const ACTION_COOLDOWN_MS = 1000;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = bytes / 1_073_741_824;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.max(1, Math.round(mb))} MB`;
}

function formatMb(mb: number): string {
  if (!Number.isFinite(mb) || mb <= 0) return '0 MB';
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${Math.round(mb)} MB`;
}

function formatDetectedAt(iso: string, intlLocale: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso.slice(0, 19).replace('T', ' ');
    return getCachedDateTimeFormatter(intlLocale, 'ai-hw-detected', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(dt);
  } catch {
    return iso.slice(0, 19).replace('T', ' ');
  }
}

export const AiSettingsTab = React.memo(function AiSettingsTab({
  onNotifyInfo,
}: AiSettingsTabProps) {
  const { lang, meta } = useI18n();
  const copy = useMemo(() => getAiCopy(lang), [lang]);

  const [snapshot, setSnapshot] = useState<AiCoreSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<AiPackageId>('P02');
  const [confirmManifest, setConfirmManifest] = useState<AiResolvedPackageManifest | null>(null);
  const [riskAccepted, setRiskAccepted] = useState(false);
  // Model list and Advanced settings are BOTH closed by default; user expands smoothly on demand.
  const [modelsOpen, setModelsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [isRedetecting, setIsRedetecting] = useState(false);
  const [redetectCooldownActive, setRedetectCooldownActive] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // Mod B (Ollama) local form state
  const [ollamaUrl, setOllamaUrl] = useState('http://127.0.0.1:11434');
  const [allowRemoteHost, setAllowRemoteHost] = useState(false);
  const [blockCloudProxy, setBlockCloudProxy] = useState(true);
  const [ollamaTaskModel, setOllamaTaskModel] = useState('');
  const [ollamaEmbedModel, setOllamaEmbedModel] = useState('');
  const [ollamaHealthMsg, setOllamaHealthMsg] = useState<string | null>(null);
  const [copiedDiag, setCopiedDiag] = useState(false);

  // Synchronous anti-spam single-flight locks & timers (prevents rapid double/spam clicks within 16ms)
  const isMountedRef = useRef(true);
  const redetectInFlightRef = useRef(false);
  const redetectCooldownUntilRef = useRef(0);
  const actionInFlightRef = useRef(false);
  const lastActionAtRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const copyRef = useRef(copy);
  copyRef.current = copy;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const flashStatusNotice = useCallback((msg: string, durationMs = 4200) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setStatusNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      if (isMountedRef.current) setStatusNotice(null);
    }, durationMs);
  }, []);

  const loadSnapshot = useCallback(async (syncSelected = true) => {
    if (!aiClient.isSupported()) {
      setLoading(false);
      return;
    }
    try {
      setErrorMsg(null);
      const snap = await aiClient.getSnapshot(true);
      if (!isMountedRef.current) return;
      setSnapshot(snap);
      if (syncSelected) {
        const preferred =
          snap.activeInstallation?.packageId ?? snap.resolution?.recommendedPackage ?? 'P02';
        setSelectedPkgId(preferred);
      }
      setOllamaUrl(snap.provider.baseUrl || 'http://127.0.0.1:11434');
      setAllowRemoteHost(snap.provider.allowRemoteHost);
      setBlockCloudProxy(snap.provider.blockCloudProxy);
      setOllamaTaskModel(snap.provider.taskAssistModel ?? '');
      setOllamaEmbedModel(snap.provider.semanticSearchModel ?? '');
    } catch (err) {
      if (!isMountedRef.current) return;
      setErrorMsg(localizeAiError(err, copyRef.current).text);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot(true);
    const unsub = aiClient.onInstallProgress((ev) => {
      setSnapshot((prev) => (prev ? { ...prev, installProgress: ev } : prev));
      if (ev.stage === 'ready' || ev.stage === 'error' || ev.stage === 'cancelled') {
        void loadSnapshot(false);
      }
    });
    return unsub;
  }, [loadSnapshot]);

  const packageLabel = useCallback(
    (id: AiPackageId): string => {
      switch (id) {
        case 'P01':
          return copy.packageP01Name;
        case 'P02':
          return copy.packageP02Name;
        case 'P03':
          return copy.packageP03Name;
        case 'P04':
          return copy.packageP04Name;
      }
    },
    [copy],
  );

  const packageDesc = useCallback(
    (id: AiPackageId): string => {
      switch (id) {
        case 'P01':
          return copy.packageP01Desc;
        case 'P02':
          return copy.packageP02Desc;
        case 'P03':
          return copy.packageP03Desc;
        case 'P04':
          return copy.packageP04Desc;
      }
    },
    [copy],
  );

  const compatLabel = useCallback(
    (status: AiCompatibilityStatus): string => {
      switch (status) {
        case 'compatible':
          return copy.compatCompatible;
        case 'performance_risk':
          return copy.compatPerformanceRisk;
        case 'temporary_block':
          return copy.compatTemporaryBlock;
        case 'limited_feature':
          return copy.compatLimitedFeature;
        case 'unverified':
          return copy.compatUnverified;
        case 'incompatible':
          return copy.compatIncompatible;
      }
    },
    [copy],
  );

  const selectedManifest = useMemo(() => {
    return (
      snapshot?.resolution?.packages.find((p) => p.packageId === selectedPkgId) ??
      snapshot?.resolution?.packages[0] ??
      null
    );
  }, [snapshot, selectedPkgId]);

  const installStage = snapshot?.installProgress.stage ?? 'idle';
  const isInstallingNow =
    installStage === 'downloading' ||
    installStage === 'paused' ||
    installStage === 'verifying' ||
    installStage === 'installing' ||
    installStage === 'testing';

  const confirmPresence = useAnimatedPresence(confirmManifest, 175);
  const dialogManifest = confirmPresence.retainedValue;

  // Close install confirm modal cleanly on Escape
  useEffect(() => {
    if (!confirmManifest) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setConfirmManifest(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirmManifest]);

  const runGuardedAction = useCallback(
    async (fn: () => Promise<void>, cooldownMs = ACTION_COOLDOWN_MS) => {
      const now = Date.now();
      if (actionInFlightRef.current || now - lastActionAtRef.current < cooldownMs) {
        return;
      }
      actionInFlightRef.current = true;
      lastActionAtRef.current = now;
      setIsBusy(true);
      setErrorMsg(null);
      try {
        await fn();
      } catch (err) {
        if (isMountedRef.current) {
          setErrorMsg(localizeAiError(err, copyRef.current).text);
        }
      } finally {
        actionInFlightRef.current = false;
        if (isMountedRef.current) setIsBusy(false);
      }
    },
    [],
  );

  const handleRedetectHardware = useCallback(async () => {
    const now = Date.now();
    if (redetectInFlightRef.current || now < redetectCooldownUntilRef.current) {
      return;
    }
    if (!aiClient.isSupported()) {
      setErrorMsg(copy.errDesktopOnly);
      return;
    }

    redetectInFlightRef.current = true;
    redetectCooldownUntilRef.current = now + REDETECT_COOLDOWN_MS;
    setIsRedetecting(true);
    setRedetectCooldownActive(true);
    setErrorMsg(null);

    const startedAt = Date.now();
    try {
      const snap = await aiClient.redetectHardware();
      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_SPIN_FEEDBACK_MS) {
        await new Promise((resolve) => window.setTimeout(resolve, MIN_SPIN_FEEDBACK_MS - elapsed));
      }
      if (!isMountedRef.current) return;

      setSnapshot(snap);
      if (!snap.activeInstallation && snap.resolution?.recommendedPackage) {
        setSelectedPkgId(snap.resolution.recommendedPackage);
      }

      const gpuSummary = snap.hardware?.gpus?.[0]?.name || copy.hardwareCpuOnlyValue;
      const ramSummary = snap.hardware ? formatMb(snap.hardware.ram.totalMb) : '';
      const summary = ramSummary
        ? `${copy.hardwareRedetectedNotice}: ${gpuSummary} · ${ramSummary}`
        : copy.hardwareRedetectedNotice;
      flashStatusNotice(summary);
    } catch (err) {
      if (isMountedRef.current) {
        setErrorMsg(localizeAiError(err, copyRef.current).text);
      }
    } finally {
      redetectInFlightRef.current = false;
      if (isMountedRef.current) {
        setIsRedetecting(false);
        const remaining = Math.max(0, redetectCooldownUntilRef.current - Date.now());
        if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = window.setTimeout(() => {
          cooldownTimerRef.current = null;
          if (isMountedRef.current) setRedetectCooldownActive(false);
        }, remaining);
      }
    }
  }, [
    copy.errDesktopOnly,
    copy.hardwareCpuOnlyValue,
    copy.hardwareRedetectedNotice,
    flashStatusNotice,
  ]);

  const handleStartInstallConfirmed = useCallback(async () => {
    if (!confirmManifest || actionInFlightRef.current) return;
    const targetId = confirmManifest.packageId;
    const riskOk = confirmManifest.compatibility === 'performance_risk' ? riskAccepted : false;
    setConfirmManifest(null);
    setRiskAccepted(false);

    await runGuardedAction(async () => {
      await aiClient.installPackage(targetId, riskOk);
      await loadSnapshot(false);
      if (isMountedRef.current) {
        flashStatusNotice(copyRef.current.statusReady);
      }
    }, 1200);
  }, [confirmManifest, riskAccepted, runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handlePauseResumeCancel = useCallback(
    async (action: 'pause' | 'resume' | 'cancel') => {
      await runGuardedAction(async () => {
        if (action === 'pause') await aiClient.pauseInstall();
        else if (action === 'resume') await aiClient.resumeInstall();
        else await aiClient.cancelInstall();
      }, 400);
    },
    [runGuardedAction],
  );

  const handleRepair = useCallback(async () => {
    await runGuardedAction(async () => {
      await aiClient.repairPackage();
      await loadSnapshot(false);
      if (isMountedRef.current) {
        flashStatusNotice(copyRef.current.statusReady);
      }
    }, 1500);
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleCleanupStorage = useCallback(async () => {
    await runGuardedAction(async () => {
      const res = await aiClient.cleanupStorage();
      await loadSnapshot(false);
      const msg = `${copyRef.current.cleanupCompletedPrefix} ${res.removedFiles} (${formatBytes(res.freedBytes)})`;
      if (isMountedRef.current) {
        flashStatusNotice(msg);
      }
    }, 1500);
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleUninstallManaged = useCallback(async () => {
    await runGuardedAction(async () => {
      await aiClient.uninstallPackage();
      await loadSnapshot(true);
      if (isMountedRef.current) {
        flashStatusNotice(copyRef.current.uninstalledManagedNotice);
      }
    }, 1500);
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleComputePreference = useCallback(
    async (pref: AiComputePreference) => {
      if (!snapshot || snapshot.preferences.computePreference === pref) return;
      await runGuardedAction(async () => {
        await aiClient.updatePreferences({
          ...snapshot.preferences,
          computePreference: pref,
        });
        await loadSnapshot(false);
      }, 500);
    },
    [snapshot, runGuardedAction, loadSnapshot],
  );

  const handleProbeOllama = useCallback(async () => {
    setOllamaHealthMsg(null);
    await runGuardedAction(async () => {
      const probed = await aiClient.configureOllama({
        baseUrl: ollamaUrl,
        allowRemoteHost,
        blockCloudProxy,
        taskAssistModel: ollamaTaskModel || null,
        semanticSearchModel: ollamaEmbedModel || null,
      });
      if (probed.connected) {
        await aiClient.switchMode('custom_provider');
      } else if (probed.lastError) {
        setErrorMsg(localizeAiError(probed.lastError, copyRef.current).text);
      }
      await loadSnapshot(false);
    }, 1500);
  }, [
    ollamaUrl,
    allowRemoteHost,
    blockCloudProxy,
    ollamaTaskModel,
    ollamaEmbedModel,
    runGuardedAction,
    loadSnapshot,
  ]);

  const handleHealthTestOllama = useCallback(async () => {
    if (!ollamaTaskModel) return;
    setOllamaHealthMsg(null);
    await runGuardedAction(async () => {
      try {
        const res = await aiClient.testOllamaHealth(ollamaTaskModel);
        if (isMountedRef.current) {
          setOllamaHealthMsg(
            `${ollamaTaskModel}: ${copyRef.current.ollamaHealthOkLabel} (${res.latencyMs} ms)`,
          );
        }
      } catch (err) {
        if (isMountedRef.current) {
          setOllamaHealthMsg(localizeAiError(err, copyRef.current).text);
        }
      }
    }, 1500);
  }, [ollamaTaskModel, runGuardedAction]);

  const handleReturnToManaged = useCallback(async () => {
    await runGuardedAction(async () => {
      await aiClient.switchMode('managed_packs');
      await loadSnapshot(false);
    }, 800);
  }, [runGuardedAction, loadSnapshot]);

  const handleCopyDiagnostics = useCallback(async () => {
    await runGuardedAction(async () => {
      const report = await aiClient.exportDiagnostics();
      const text = JSON.stringify(report, null, 2);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      if (!isMountedRef.current) return;
      setCopiedDiag(true);
      flashStatusNotice(copyRef.current.copiedDiagnosticsToast);
      onNotifyInfo?.(copyRef.current.copiedDiagnosticsToast);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        if (isMountedRef.current) setCopiedDiag(false);
      }, 1800);
    }, 1500);
  }, [runGuardedAction, flashStatusNotice, onNotifyInfo]);

  const canInstallSelected =
    selectedManifest !== null &&
    !isInstallingNow &&
    !isBusy &&
    selectedManifest.compatibility !== 'incompatible' &&
    selectedManifest.compatibility !== 'unverified' &&
    selectedManifest.compatibility !== 'temporary_block';

  const activeMode = snapshot?.preferences.mode ?? 'managed_packs';
  const activePkgId = snapshot?.activeInstallation?.packageId ?? null;
  const repairNeeded = (snapshot?.storage.missingActiveAssets.length ?? 0) > 0;
  const isSelectedAlreadyActive =
    selectedManifest !== null &&
    activeMode === 'managed_packs' &&
    activePkgId === selectedManifest.packageId &&
    !repairNeeded;

  const localizedReasons = useMemo(() => {
    if (!selectedManifest) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of selectedManifest.compatibilityReasons) {
      const tr = localizeCompatibilityReason(raw, copy);
      if (!seen.has(tr)) {
        seen.add(tr);
        out.push(tr);
      }
    }
    return out;
  }, [selectedManifest, copy]);

  const localizedLimitations = useMemo(() => {
    if (!dialogManifest) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of dialogManifest.limitations) {
      const tr = localizeModelLimitation(raw, copy);
      if (!seen.has(tr)) {
        seen.add(tr);
        out.push(tr);
      }
    }
    return out.slice(0, 3);
  }, [dialogManifest, copy]);

  return (
    <div className="space-y-4 pb-4 animate-tab-enter" data-testid="ai-settings-tab">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--app-text)]">
            {copy.pageTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{copy.pageSubtitle}</p>
        </div>
        <button
          type="button"
          data-testid="ai-redetect-hardware-btn"
          disabled={isRedetecting || redetectCooldownActive || loading}
          onClick={() => void handleRedetectHardware()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors duration-150 ag-hover-crisp disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 transition-transform duration-300 ${isRedetecting ? 'animate-spin' : ''}`}
          />
          <span>
            {isRedetecting ? copy.redetectingHardwareButton : copy.redetectHardwareButton}
          </span>
        </button>
      </div>

      {/* Status Summary Banner */}
      <section
        id="ai-status"
        data-testid="ai-status-banner"
        data-gradient-transparent="true"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-2.5 transition-colors duration-200"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />
            <p className="text-xs font-semibold text-[var(--app-text)]">
              {activeMode === 'custom_provider' && snapshot?.provider.connected
                ? copy.statusCustomProvider
                : repairNeeded
                  ? copy.statusRepairNeeded
                  : activePkgId
                    ? copy.statusReady
                    : copy.statusNotInstalled}
            </p>
          </div>
          {activePkgId && activeMode === 'managed_packs' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--app-accent)]/40 bg-[var(--app-accent)]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--app-accent-text)]">
              <CheckCircle2 className="h-3 w-3" />
              {copy.activeBadge}: {packageLabel(activePkgId)}
            </span>
          )}
        </div>

        <p className="text-[11px] text-[var(--app-text-muted)]">{copy.offlineReadyNote}</p>

        {/* Smooth inline feedback for Hardware Re-detect / Cleanup / Actions */}
        <div className="ag-collapse" data-open={statusNotice ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            {statusNotice && (
              <div
                role="status"
                aria-live="polite"
                data-testid="ai-status-feedback"
                data-gradient-transparent="true"
                className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-[11px] text-emerald-400"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{statusNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  aria-label={copy.cancelButton}
                  className="shrink-0 cursor-pointer text-emerald-400/80 ag-hover-crisp"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {repairNeeded && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="ai-repair-btn"
              disabled={isBusy || isInstallingNow}
              onClick={() => void handleRepair()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity duration-150 disabled:opacity-50"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{copy.repairButton}</span>
            </button>
          </div>
        )}

        <div className="ag-collapse" data-open={errorMsg ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            {errorMsg && (
              <div
                role="alert"
                className="mt-1 flex items-start justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs text-rose-400"
              >
                <span className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  aria-label={copy.cancelButton}
                  className="shrink-0 cursor-pointer text-rose-400/80 ag-hover-crisp"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Live Installation Progress Card (smoothly animated open/close) */}
      <div className="ag-collapse" data-open={isInstallingNow && snapshot ? 'true' : 'false'}>
        <div className="ag-collapse-inner">
          {isInstallingNow && snapshot && (
            <section
              data-testid="ai-install-progress"
              data-gradient-transparent="true"
              className="rounded-xl border border-[var(--app-accent)]/40 bg-[var(--app-surface)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--app-text)]">
                  {localizeInstallStageMessage(snapshot.installProgress, copy)}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
                  {formatBytes(snapshot.installProgress.bytesDownloaded)} /{' '}
                  {formatBytes(snapshot.installProgress.bytesTotal)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-300 ease-out"
                  style={{
                    width: `${
                      snapshot.installProgress.bytesTotal > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (snapshot.installProgress.bytesDownloaded /
                                snapshot.installProgress.bytesTotal) *
                                100,
                            ),
                          )
                        : 15
                    }%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)]">
                <span className="truncate">
                  {snapshot.installProgress.currentFile ?? ''} ({snapshot.installProgress.fileIndex}
                  /{snapshot.installProgress.fileCount})
                </span>
                <div className="flex items-center gap-2">
                  {installStage === 'paused' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePauseResumeCancel('resume')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)] transition-colors ag-hover-crisp disabled:opacity-45"
                    >
                      <Play className="h-3 w-3" />
                      <span>{copy.resumeButton}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePauseResumeCancel('pause')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)] transition-colors ag-hover-crisp disabled:opacity-45"
                    >
                      <Pause className="h-3 w-3" />
                      <span>{copy.pauseButton}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handlePauseResumeCancel('cancel')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-500/40 px-2.5 py-1 text-xs text-rose-400 transition-colors ag-hover-crisp disabled:opacity-45"
                  >
                    <X className="h-3 w-3" />
                    <span>{copy.cancelButton}</span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Four Fixed Main Packages (Section 6 & Section 14) */}
      <section id="ai-packages" data-setting-id="ai-packages" className="space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-[var(--app-text)]">
            {copy.packagesSectionTitle}
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
            {copy.packagesSectionDesc}
          </p>
        </div>

        <div
          className="grid grid-cols-1 gap-2.5 @[520px]:grid-cols-2"
          data-testid="ai-four-packages-grid"
        >
          {(['P01', 'P02', 'P03', 'P04'] as AiPackageId[]).map((pkgId) => {
            const manifest = snapshot?.resolution?.packages.find((p) => p.packageId === pkgId);
            const isSelected = selectedPkgId === pkgId;
            const isRecommended = manifest?.isRecommended ?? false;
            const isActive = activePkgId === pkgId && activeMode === 'managed_packs';

            return (
              <button
                key={pkgId}
                type="button"
                aria-pressed={isSelected}
                data-testid={`ai-package-card-${pkgId}`}
                data-gradient-transparent="true"
                onClick={() => setSelectedPkgId(pkgId)}
                className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 text-start transition-all duration-200 ${
                  isSelected
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/10'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)] ag-hover-card-glow'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[var(--app-text)]">
                      {packageLabel(pkgId)}
                    </span>
                    <div className="flex items-center gap-1">
                      {isRecommended && (
                        <span
                          data-testid={`ai-recommended-badge-${pkgId}`}
                          className="rounded-md bg-[var(--app-accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent-fg)]"
                        >
                          {copy.recommendedBadge}
                        </span>
                      )}
                      {isActive && (
                        <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                          {copy.activeBadge}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--app-text-muted)]">
                    {packageDesc(pkgId)}
                  </p>
                </div>

                {manifest && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--app-border)]/70 pt-2 text-[10.5px] text-[var(--app-text-muted)]">
                    <span>{compatLabel(manifest.compatibility)}</span>
                    <span className="font-mono-tabular">
                      {formatBytes(manifest.totalDiskBytes)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Mandatory Persistent Note (Section 14) */}
        <div
          data-testid="ai-package-switch-note"
          data-gradient-transparent="true"
          className="flex items-start gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/45 p-2.5 text-[11px] text-[var(--app-text-muted)]"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
          <span>{copy.packageSwitchNote}</span>
        </div>
      </section>

      {/* Selected Package Summary & Collapsible Read-Only Model List (CLOSED by default) */}
      {selectedManifest && (
        <section
          data-testid="ai-models-readonly"
          data-gradient-transparent="true"
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3.5 transition-colors duration-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[var(--app-text)]">
                {packageLabel(selectedManifest.packageId)}
              </h4>
              <p className="text-[11px] text-[var(--app-text-muted)]">{copy.modelsReadOnlyHint}</p>
            </div>
            <button
              type="button"
              data-testid="ai-install-trigger-btn"
              disabled={!canInstallSelected}
              onClick={() => {
                if (!canInstallSelected) return;
                setRiskAccepted(false);
                setConfirmManifest(selectedManifest);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity duration-150 ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {isSelectedAlreadyActive
                  ? copy.reverifyButton
                  : activePkgId
                    ? activePkgId === selectedManifest.packageId
                      ? copy.installButton
                      : copy.switchPackageButton
                    : copy.setupButton}
              </span>
            </button>
          </div>

          {selectedManifest.equivalentToPackage && (
            <div
              data-gradient-transparent="true"
              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/45 p-2.5 text-[11px] text-[var(--app-text-muted)]"
            >
              {copy.equivalentNotice}{' '}
              <strong className="text-[var(--app-text)]">
                {packageLabel(selectedManifest.equivalentToPackage)}
              </strong>
              .
            </div>
          )}

          {/* Real Disk / RAM Costs (always visible at a glance) */}
          <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-4 text-[11px]">
            <div
              data-gradient-transparent="true"
              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-2.5"
            >
              <div className="text-[var(--app-text-muted)]">{copy.incrementalDownloadLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.incrementalDownloadBytes)}
              </div>
            </div>
            <div
              data-gradient-transparent="true"
              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-2.5"
            >
              <div className="text-[var(--app-text-muted)]">{copy.reusedAssetsLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.reusedBytes)}
              </div>
            </div>
            <div
              data-gradient-transparent="true"
              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-2.5"
            >
              <div className="text-[var(--app-text-muted)]">{copy.totalDiskLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.totalDiskBytes)}
              </div>
            </div>
            <div
              data-gradient-transparent="true"
              className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-2.5"
            >
              <div className="text-[var(--app-text-muted)]">{copy.peakRamLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatMb(selectedManifest.peakRamMb)}
              </div>
            </div>
          </div>

          {localizedReasons.length > 0 && (
            <ul className="space-y-1 text-[11px] text-[var(--app-text-muted)]">
              {localizedReasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          )}

          {/* Collapsible Verified Model List (CLOSED by default; silky smooth expand/collapse) */}
          <div
            data-gradient-transparent="true"
            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/30 overflow-hidden"
          >
            <button
              type="button"
              data-testid="ai-models-list-toggle"
              aria-expanded={modelsOpen}
              onClick={() => setModelsOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-start transition-colors duration-150 ag-hover-crisp"
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--app-text)]">
                <Layers className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                <span>{copy.modelsListToggleLabel}</span>
                <span className="rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[var(--app-text-muted)]">
                  {selectedManifest.bindings.length} {copy.modelsCountUnit}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--app-text-muted)] transition-transform duration-200 ease-out ${
                  modelsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="ag-collapse" data-open={modelsOpen ? 'true' : 'false'}>
              <div className="ag-collapse-inner">
                <div
                  data-testid="ai-models-list-panel"
                  className="space-y-2 border-t border-[var(--app-border)] p-3"
                >
                  {selectedManifest.bindings.map((b) => (
                    <div
                      key={b.capability}
                      data-gradient-transparent="true"
                      className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/80 p-3 space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--app-text)]">
                          {b.displayName}
                        </span>
                        <span className="font-mono-tabular text-[10.5px] text-[var(--app-text-muted)]">
                          {b.license} · {formatBytes(b.diskBytes)}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[var(--app-accent-text)]">
                        {localizeCapabilityLabel(b.capability, copy)}
                      </p>
                      <p className="text-[10.5px] text-[var(--app-text-muted)]">
                        {localizeModelCoverage(b, copy)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Collapsible Advanced Settings (CLOSED by default - Section 14.1, smooth transition) */}
      <section
        id="ai-advanced"
        data-gradient-transparent="true"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] overflow-hidden"
      >
        <button
          type="button"
          data-testid="ai-advanced-toggle"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-start transition-colors duration-150 ag-hover-crisp"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--app-text)]">
              {copy.advancedSettingsTitle}
            </div>
            <div className="text-[11px] text-[var(--app-text-muted)]">
              {copy.advancedSettingsHint}
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--app-text-muted)] transition-transform duration-200 ease-out ${
              advancedOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="ag-collapse" data-open={advancedOpen && snapshot ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            {snapshot && (
              <div
                data-testid="ai-advanced-panel"
                className="space-y-4 border-t border-[var(--app-border)] p-4"
              >
                {/* Hardware Profile & Read-Only Internal Reference ID */}
                {snapshot.hardware && (
                  <div
                    data-gradient-transparent="true"
                    className="space-y-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-3 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--app-text)]">
                      <Cpu className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                      <span>{copy.hardwareProfileTitle}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 @[480px]:grid-cols-2 text-[var(--app-text-muted)]">
                      <div>
                        {copy.hardwareCpuLabel}:{' '}
                        <span className="text-[var(--app-text)]">
                          {snapshot.hardware.cpu.model === 'unknown'
                            ? copy.hardwareUnknown
                            : snapshot.hardware.cpu.model}
                        </span>{' '}
                        ({snapshot.hardware.cpu.physicalCores} {copy.hardwareCoresShort} /{' '}
                        {snapshot.hardware.cpu.logicalCores} {copy.hardwareThreadsShort})
                      </div>
                      <div>
                        {copy.hardwareRamLabel}:{' '}
                        <span className="font-mono-tabular text-[var(--app-text)]">
                          {formatMb(snapshot.hardware.ram.totalMb)}
                        </span>
                      </div>
                      <div>
                        {copy.hardwareGpuLabel}:{' '}
                        <span className="text-[var(--app-text)]">
                          {snapshot.hardware.gpus.length > 0
                            ? snapshot.hardware.gpus
                                .map((g) => `${g.name} (${formatMb(g.dedicatedVramMb)})`)
                                .join(', ')
                            : copy.hardwareCpuOnlyValue}
                        </span>
                      </div>
                      <div>
                        {copy.hardwareDetectedAtLabel}:{' '}
                        <span className="font-mono-tabular text-[var(--app-text)]">
                          {formatDetectedAt(snapshot.hardware.detectedAt, meta.intlLocale)} (
                          {localizeHardwareTrigger(snapshot.hardware.trigger, copy)})
                        </span>
                      </div>
                      {selectedManifest && (
                        <div className="@[480px]:col-span-2">
                          {copy.internalProfileReadOnlyLabel}:{' '}
                          <span
                            data-testid="ai-readonly-profile-id"
                            className="font-mono-tabular font-semibold text-[var(--app-text)]"
                          >
                            {selectedManifest.referenceProfileId} (
                            {selectedManifest.dynamicConfigId})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Safe Compute Preference */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--app-text)]">
                    {copy.computePrefLabel}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['auto', copy.computeAuto],
                        ['cpu_only', copy.computeCpuOnly],
                        ['gpu_preferred', copy.computeGpuPreferred],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleComputePreference(val)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
                          snapshot.preferences.computePreference === val
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/12 text-[var(--app-accent-text)]'
                            : 'border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 text-[var(--app-text-muted)] ag-hover-crisp'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mod B: User's Own Local Models (Ollama) - Section 13 */}
                <div
                  id="ai-ollama"
                  data-testid="ai-ollama-section"
                  data-gradient-transparent="true"
                  className="space-y-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text)]">
                      <Server className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                      <span>{copy.modeCustomTitle}</span>
                    </div>
                    {activeMode === 'custom_provider' && (
                      <button
                        type="button"
                        data-testid="ai-return-managed-btn"
                        disabled={isBusy}
                        onClick={() => void handleReturnToManaged()}
                        className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] transition-colors ag-hover-crisp disabled:opacity-50"
                      >
                        {copy.returnToManagedButton}
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    {copy.ollamaNoAsrNotice}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      aria-label={copy.ollamaUrlLabel}
                      value={ollamaUrl}
                      onChange={(e) => setOllamaUrl(e.target.value)}
                      className="min-w-[200px] flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--app-text)]"
                    />
                    <button
                      type="button"
                      data-testid="ai-ollama-connect-btn"
                      disabled={isBusy}
                      onClick={() => void handleProbeOllama()}
                      className="cursor-pointer rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {copy.ollamaConnectButton}
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={blockCloudProxy}
                        onChange={(e) => setBlockCloudProxy(e.target.checked)}
                      />
                      <span>{copy.ollamaBlockCloudLabel}</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={allowRemoteHost}
                        onChange={(e) => setAllowRemoteHost(e.target.checked)}
                      />
                      <span>{copy.ollamaRemoteConsentLabel}</span>
                    </label>
                  </div>

                  <div
                    className="ag-collapse"
                    data-open={snapshot.provider.connected ? 'true' : 'false'}
                  >
                    <div className="ag-collapse-inner">
                      {snapshot.provider.connected && (
                        <div className="space-y-2 border-t border-[var(--app-border)] pt-2.5">
                          <div className="text-[11px] text-emerald-400">
                            {copy.ollamaConnectedLabel} · Ollama{' '}
                            {snapshot.provider.serverVersion ?? ''} (
                            {snapshot.provider.models.length})
                          </div>

                          <div className="grid grid-cols-1 gap-2 @[480px]:grid-cols-2">
                            <label className="space-y-1 text-[11px]">
                              <span className="text-[var(--app-text-muted)]">
                                {copy.ollamaTaskModelLabel}
                              </span>
                              <select
                                value={ollamaTaskModel}
                                onChange={(e) => setOllamaTaskModel(e.target.value)}
                                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1.5 text-xs text-[var(--app-text)]"
                              >
                                <option value="">--</option>
                                {snapshot.provider.models
                                  .filter((m) => m.supportsChat)
                                  .map((m) => (
                                    <option key={m.name} value={m.name}>
                                      {m.name} (
                                      {m.verifiedCapabilities
                                        .map((c) => localizeOllamaCapability(c, copy))
                                        .join(', ')}
                                      )
                                    </option>
                                  ))}
                              </select>
                            </label>

                            <label className="space-y-1 text-[11px]">
                              <span className="text-[var(--app-text-muted)]">
                                {copy.ollamaEmbedModelLabel}
                              </span>
                              <select
                                value={ollamaEmbedModel}
                                onChange={(e) => setOllamaEmbedModel(e.target.value)}
                                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1.5 text-xs text-[var(--app-text)]"
                              >
                                <option value="">--</option>
                                {snapshot.provider.models
                                  .filter((m) => m.supportsEmbedding)
                                  .map((m) => (
                                    <option key={m.name} value={m.name}>
                                      {m.name} (
                                      {m.verifiedCapabilities
                                        .map((c) => localizeOllamaCapability(c, copy))
                                        .join(', ')}
                                      )
                                    </option>
                                  ))}
                              </select>
                            </label>
                          </div>

                          {ollamaTaskModel && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleHealthTestOllama()}
                                className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] transition-colors ag-hover-crisp disabled:opacity-50"
                              >
                                {copy.ollamaHealthTestButton}
                              </button>
                              {ollamaHealthMsg && (
                                <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
                                  {ollamaHealthMsg}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Storage Management & Redacted Diagnostics */}
                <div
                  data-gradient-transparent="true"
                  className="space-y-2.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)]/40 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-text)]">
                      <HardDrive className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                      {copy.storageTitle}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
                      {formatBytes(snapshot.storage.totalUsedBytes)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy || snapshot.storage.reclaimableBytes === 0}
                      onClick={() => void handleCleanupStorage()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-crisp disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {copy.cleanupUnusedButton} ({formatBytes(snapshot.storage.reclaimableBytes)}
                        )
                      </span>
                    </button>

                    {activePkgId && (
                      <button
                        type="button"
                        disabled={isBusy || isInstallingNow}
                        onClick={() => void handleUninstallManaged()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs font-medium text-rose-400 transition-colors ag-hover-crisp disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{copy.uninstallManagedButton}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="ai-copy-diagnostics-btn"
                      disabled={isBusy}
                      onClick={() => void handleCopyDiagnostics()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-crisp disabled:opacity-50"
                    >
                      {copiedDiag ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copy.exportDiagnosticsButton}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Dedicated Install Confirmation Modal (Smooth Animated Entrance & Exit) */}
      {confirmPresence.shouldRender && dialogManifest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.confirmInstallTitle}
          data-testid="ai-install-confirm-dialog"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmManifest(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setConfirmManifest(null);
          }}
          className={`fixed inset-0 z-[160] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm ${
            confirmPresence.isClosing ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
          }`}
        >
          <div
            className={`app-menu-surface w-full max-w-md rounded-2xl border border-[var(--app-border)] p-5 shadow-2xl space-y-4 ${
              confirmPresence.isClosing ? 'animate-modal-out' : 'animate-modal-pop'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--app-accent-text)]" />
                <h3 className="text-sm font-bold text-[var(--app-text)]">
                  {copy.confirmInstallTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmManifest(null)}
                className="cursor-pointer text-[var(--app-text-muted)] ag-hover-crisp"
                aria-label={copy.cancelButton}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              data-gradient-transparent="true"
              className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-muted)]/45 p-3 text-xs"
            >
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.packagesSectionTitle}</span>
                <span className="font-semibold text-[var(--app-text)]">
                  {packageLabel(dialogManifest.packageId)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">
                  {copy.incrementalDownloadLabel}
                </span>
                <span className="font-mono-tabular font-semibold text-[var(--app-text)]">
                  {formatBytes(dialogManifest.incrementalDownloadBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.reusedAssetsLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(dialogManifest.reusedBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.totalDiskLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(dialogManifest.totalDiskBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.tempDiskLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(dialogManifest.tempDiskRequiredBytes)}
                </span>
              </div>
            </div>

            {localizedLimitations.length > 0 && (
              <ul className="space-y-1 text-[11px] text-[var(--app-text-muted)]">
                {localizedLimitations.map((lim) => (
                  <li key={lim}>• {lim}</li>
                ))}
              </ul>
            )}

            {dialogManifest.compatibility === 'performance_risk' && (
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                <input
                  type="checkbox"
                  checked={riskAccepted}
                  onChange={(e) => setRiskAccepted(e.target.checked)}
                />
                <span>{copy.performanceRiskAck}</span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmManifest(null)}
                className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-crisp"
              >
                {copy.cancelButton}
              </button>
              <button
                type="button"
                data-testid="ai-confirm-install-btn"
                disabled={
                  isBusy || (dialogManifest.compatibility === 'performance_risk' && !riskAccepted)
                }
                onClick={() => void handleStartInstallConfirmed()}
                className="cursor-pointer rounded-lg bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copy.confirmInstallButton}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
