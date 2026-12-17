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
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { aiClient } from '../../api/aiClient';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import {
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
import { formatByteSize as formatBytes } from '../../utils/formatBytes';
import { getCachedDateTimeFormatter } from '../../utils/intlCache';
import { ConfirmDialog } from '../ConfirmDialog';
import { SelectField } from '../SelectField';
import { AiCapabilitiesModal, AiInstallConfirmModal } from './ai/AiSettingsModals';
import { SettingsTabHeader } from './SettingsTabHeader';

interface AiSettingsTabProps {
  onNotifyInfo?: (message: string) => void;
}

const REDETECT_COOLDOWN_MS = 3000;
const MIN_SPIN_FEEDBACK_MS = 340;
const ACTION_COOLDOWN_MS = 1000;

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
  const { meta, aiCopy: copy } = useI18n();

  const [snapshot, setSnapshot] = useState<AiCoreSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<AiPackageId>('P02');
  const [confirmManifest, setConfirmManifest] = useState<AiResolvedPackageManifest | null>(null);
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [uninstallConfirmOpen, setUninstallConfirmOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  // Model list and Advanced settings are BOTH closed by default; user expands smoothly on demand.
  const [modelsOpen, setModelsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [isRedetecting, setIsRedetecting] = useState(false);
  const [redetectCooldownActive, setRedetectCooldownActive] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isControlBusy, setIsControlBusy] = useState(false);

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
  const controlInFlightRef = useRef(false);
  const ollamaFormDirtyRef = useRef(false);
  const lastActionAtMapRef = useRef<Map<string, number>>(new Map());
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

  const loadSnapshot = useCallback(async (syncSelected = true, preserveError = false) => {
    if (!aiClient.isSupported()) {
      setLoading(false);
      return;
    }
    try {
      if (!preserveError) setErrorMsg(null);
      const snap = await aiClient.getSnapshot(true);
      if (!isMountedRef.current) return;
      setSnapshot(snap);
      if (syncSelected) {
        const preferred =
          snap.activeInstallation?.packageId ?? snap.resolution?.recommendedPackage ?? 'P02';
        setSelectedPkgId(preferred);
      }
      if (syncSelected || !ollamaFormDirtyRef.current) {
        setOllamaUrl(snap.provider.baseUrl || 'http://127.0.0.1:11434');
        setAllowRemoteHost(snap.provider.allowRemoteHost);
        setBlockCloudProxy(snap.provider.blockCloudProxy);
        setOllamaTaskModel(snap.provider.taskAssistModel ?? '');
        setOllamaEmbedModel(snap.provider.semanticSearchModel ?? '');
      }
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
      if (ev.stage === 'error') {
        if (ev.error) {
          setErrorMsg(localizeAiError(ev.error, copyRef.current).text);
        }
        void loadSnapshot(false, true);
      } else if (ev.stage === 'ready' || ev.stage === 'cancelled') {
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
  const infoPresence = useAnimatedPresence(infoModalOpen, 175);

  // Close top AI modal cleanly on Escape WITHOUT closing SettingsModal underneath
  useEffect(() => {
    if (!confirmManifest && !infoModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (confirmManifest) {
          setConfirmManifest(null);
        } else if (infoModalOpen) {
          setInfoModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirmManifest, infoModalOpen]);

  const runGuardedAction = useCallback(
    async (actionKey: string, fn: () => Promise<void>, cooldownMs = ACTION_COOLDOWN_MS) => {
      const now = Date.now();
      const prevAt = lastActionAtMapRef.current.get(actionKey) ?? 0;
      if (actionInFlightRef.current || (cooldownMs > 0 && now - prevAt < cooldownMs)) {
        return;
      }
      actionInFlightRef.current = true;
      lastActionAtMapRef.current.set(actionKey, now);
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

    await runGuardedAction(
      'install',
      async () => {
        await aiClient.installPackage(targetId, riskOk);
        await loadSnapshot(false);
        if (isMountedRef.current) {
          flashStatusNotice(copyRef.current.statusReady);
        }
      },
      0,
    );
  }, [confirmManifest, riskAccepted, runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handlePauseResumeCancel = useCallback(async (action: 'pause' | 'resume' | 'cancel') => {
    if (controlInFlightRef.current) return;
    controlInFlightRef.current = true;
    setIsControlBusy(true);
    try {
      if (action === 'pause') await aiClient.pauseInstall();
      else if (action === 'resume') await aiClient.resumeInstall();
      else await aiClient.cancelInstall();
    } catch (err) {
      if (isMountedRef.current) {
        setErrorMsg(localizeAiError(err, copyRef.current).text);
      }
    } finally {
      controlInFlightRef.current = false;
      if (isMountedRef.current) setIsControlBusy(false);
    }
  }, []);

  const handleRepair = useCallback(async () => {
    await runGuardedAction(
      'repair',
      async () => {
        await aiClient.repairPackage();
        await loadSnapshot(false);
        if (isMountedRef.current) {
          flashStatusNotice(copyRef.current.statusReady);
        }
      },
      1500,
    );
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleCleanupStorage = useCallback(async () => {
    await runGuardedAction(
      'cleanup',
      async () => {
        const res = await aiClient.cleanupStorage();
        await loadSnapshot(false);
        const msg = `${copyRef.current.cleanupCompletedPrefix} ${res.removedFiles} (${formatBytes(res.freedBytes)})`;
        if (isMountedRef.current) {
          flashStatusNotice(msg);
        }
      },
      1500,
    );
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleUninstallManaged = useCallback(async () => {
    setUninstallConfirmOpen(false);
    await runGuardedAction(
      'uninstall',
      async () => {
        await aiClient.uninstallPackage();
        await loadSnapshot(true);
        if (isMountedRef.current) {
          flashStatusNotice(copyRef.current.uninstalledManagedNotice);
        }
      },
      0,
    );
  }, [runGuardedAction, loadSnapshot, flashStatusNotice]);

  const handleComputePreference = useCallback(
    async (pref: AiComputePreference) => {
      if (!snapshot || snapshot.preferences.computePreference === pref) return;
      await runGuardedAction(
        'compute',
        async () => {
          await aiClient.updatePreferences({
            ...snapshot.preferences,
            computePreference: pref,
          });
          await loadSnapshot(false);
        },
        500,
      );
    },
    [snapshot, runGuardedAction, loadSnapshot],
  );

  const handleProbeOllama = useCallback(async () => {
    setOllamaHealthMsg(null);
    await runGuardedAction(
      'ollama-probe',
      async () => {
        const probed = await aiClient.configureOllama({
          baseUrl: ollamaUrl,
          allowRemoteHost,
          blockCloudProxy,
          taskAssistModel: ollamaTaskModel || null,
          semanticSearchModel: ollamaEmbedModel || null,
        });
        ollamaFormDirtyRef.current = false;
        if (probed.connected) {
          await aiClient.switchMode('custom_provider');
        } else if (probed.lastError) {
          setErrorMsg(localizeAiError(probed.lastError, copyRef.current).text);
        }
        await loadSnapshot(false);
      },
      1500,
    );
  }, [
    ollamaUrl,
    allowRemoteHost,
    blockCloudProxy,
    ollamaTaskModel,
    ollamaEmbedModel,
    runGuardedAction,
    loadSnapshot,
  ]);

  const handleSelectOllamaModels = useCallback(
    async (nextTaskModel: string, nextEmbedModel: string) => {
      setOllamaTaskModel(nextTaskModel);
      setOllamaEmbedModel(nextEmbedModel);
      ollamaFormDirtyRef.current = true;
      await runGuardedAction(
        'ollama-models',
        async () => {
          await aiClient.configureOllama({
            baseUrl: ollamaUrl,
            allowRemoteHost,
            blockCloudProxy,
            taskAssistModel: nextTaskModel || null,
            semanticSearchModel: nextEmbedModel || null,
          });
          ollamaFormDirtyRef.current = false;
          await loadSnapshot(false);
        },
        350,
      );
    },
    [ollamaUrl, allowRemoteHost, blockCloudProxy, runGuardedAction, loadSnapshot],
  );

  const handleHealthTestOllama = useCallback(async () => {
    if (!ollamaTaskModel) return;
    setOllamaHealthMsg(null);
    await runGuardedAction(
      'ollama-health',
      async () => {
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
      },
      1500,
    );
  }, [ollamaTaskModel, runGuardedAction]);

  const handleReturnToManaged = useCallback(async () => {
    await runGuardedAction(
      'return-managed',
      async () => {
        await aiClient.switchMode('managed_packs');
        await loadSnapshot(false);
      },
      800,
    );
  }, [runGuardedAction, loadSnapshot]);

  const handleCopyDiagnostics = useCallback(async () => {
    await runGuardedAction(
      'copy-diagnostics',
      async () => {
        const report = await aiClient.exportDiagnostics();
        const text = JSON.stringify(report, null, 2);
        let copiedOk = false;
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(text);
            copiedOk = true;
          } catch {
            copiedOk = false;
          }
        }
        if (!copiedOk && typeof document !== 'undefined') {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            copiedOk = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch {
            copiedOk = false;
          }
        }
        if (!isMountedRef.current || !copiedOk) return;
        setCopiedDiag(true);
        flashStatusNotice(copyRef.current.copiedDiagnosticsToast);
        onNotifyInfo?.(copyRef.current.copiedDiagnosticsToast);
        if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = window.setTimeout(() => {
          copiedTimerRef.current = null;
          if (isMountedRef.current) setCopiedDiag(false);
        }, 1800);
      },
      1500,
    );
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

  const showSelectedWarnings =
    selectedManifest !== null &&
    selectedManifest.compatibility !== 'compatible' &&
    localizedReasons.length > 0;

  const hasTransientBanner = Boolean(statusNotice || errorMsg || repairNeeded);
  const showInstallProgress = Boolean(isInstallingNow && snapshot);

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="ai-settings-tab">
      {/* Unified Settings Tab Header (pixel-identical to every other Settings tab) */}
      <div>
        <SettingsTabHeader
          subtitle={copy.pageSubtitle}
          actions={
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                data-testid="ai-capabilities-info-btn"
                onClick={() => setInfoModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--app-accent-text)] ag-hover-crisp transition-colors shrink-0 whitespace-nowrap"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.whatCanAiDoButton}</span>
              </button>
              <button
                type="button"
                data-testid="ai-redetect-hardware-btn"
                disabled={isRedetecting || redetectCooldownActive || loading}
                onClick={() => void handleRedetectHardware()}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] ag-hover-crisp hover:text-[var(--text-primary)] transition-colors shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRedetecting ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isRedetecting ? copy.redetectingHardwareButton : copy.redetectHardwareButton}
                </span>
              </button>
            </div>
          }
        />

        {/* Transient Feedback & Progress (0px height & 0px margin when idle -> zero ghost gap!) */}
        <div className="ag-collapse" data-open={hasTransientBanner ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            <div className="space-y-2 pt-4">
              {statusNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="ai-status-feedback"
                  className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-400"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{statusNotice}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStatusNotice(null)}
                    aria-label={copy.cancelButton}
                    className="shrink-0 cursor-pointer text-emerald-700/80 dark:text-emerald-400/80 ag-hover-crisp"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {repairNeeded && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{copy.statusRepairNeeded}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="ai-repair-btn"
                    disabled={isBusy || isInstallingNow}
                    onClick={() => void handleRepair()}
                    className="app-accent-bg inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow disabled:opacity-50"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{copy.repairButton}</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-400"
                >
                  <span className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    aria-label={copy.cancelButton}
                    className="shrink-0 cursor-pointer text-rose-700/80 dark:text-rose-400/80 ag-hover-crisp"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="ag-collapse" data-open={showInstallProgress ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            {showInstallProgress && snapshot && (
              <div className="pt-4">
                <section
                  data-testid="ai-install-progress"
                  className="rounded-xl border border-[var(--app-accent)]/40 bg-[var(--app-surface)] p-4 sm:p-5 space-y-3"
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
                      className="app-accent-bg h-full rounded-full bg-[var(--app-accent)] transition-all duration-300 ease-out"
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
                      {snapshot.installProgress.currentFile ?? ''} (
                      {snapshot.installProgress.fileIndex}/{snapshot.installProgress.fileCount})
                    </span>
                    <div className="flex items-center gap-2">
                      {installStage === 'paused' ? (
                        <button
                          type="button"
                          disabled={isControlBusy}
                          onClick={() => void handlePauseResumeCancel('resume')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:opacity-45"
                        >
                          <Play className="h-3 w-3" />
                          <span>{copy.resumeButton}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isControlBusy}
                          onClick={() => void handlePauseResumeCancel('pause')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:opacity-45"
                        >
                          <Pause className="h-3 w-3" />
                          <span>{copy.pauseButton}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isControlBusy}
                        onClick={() => void handlePauseResumeCancel('cancel')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-500/40 px-2.5 py-1 text-xs text-rose-700 dark:text-rose-400 transition-colors ag-hover-danger-glow disabled:opacity-45"
                      >
                        <X className="h-3 w-3" />
                        <span>{copy.cancelButton}</span>
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Card 1: Packages, Action Summary & Collapsible Verified Models (exact same glass card surface as every other Settings tab) */}
      <section
        id="ai-packages"
        data-setting-id="ai-packages"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
      >
        <div className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                {copy.packagesSectionTitle}
              </h3>
            </div>
            {activeMode === 'custom_provider' && snapshot?.provider.connected ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3 w-3" />
                Ollama
              </span>
            ) : (
              activePkgId &&
              activeMode === 'managed_packs' && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-text)]">
                  <CheckCircle2 className="h-3 w-3 text-[var(--app-accent-text)]" />
                  {copy.activeBadge}: {packageLabel(activePkgId)}
                </span>
              )
            )}
          </div>

          <div
            className="grid grid-cols-1 gap-2 @[520px]:grid-cols-2"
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
                  onClick={() => setSelectedPkgId(pkgId)}
                  className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 text-start transition-colors duration-150 ${
                    isSelected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                      : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[var(--app-text)]">
                        {packageLabel(pkgId)}
                      </span>
                      <div className="flex items-center gap-1">
                        {isRecommended && (
                          <span
                            data-testid={`ai-recommended-badge-${pkgId}`}
                            className="app-accent-bg rounded-md bg-[var(--app-accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent-fg)]"
                          >
                            {copy.recommendedBadge}
                          </span>
                        )}
                        {isActive && (
                          <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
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
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)]">
                      <span>{compatLabel(manifest.compatibility)}</span>
                      <span className="font-mono-tabular font-medium text-[var(--app-text)]">
                        {formatBytes(manifest.totalDiskBytes)}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <p
            data-testid="ai-package-switch-note"
            className="text-[11px] text-[var(--app-text-muted)]"
          >
            {copy.packageSwitchNote}
          </p>
        </div>

        {/* Selected Package Action Row */}
        {selectedManifest && (
          <div className="p-4 sm:px-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--app-text)]">
                  {packageLabel(selectedManifest.packageId)}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-tabular text-xs text-[var(--app-text-muted)]">
                  <span>
                    {copy.incrementalDownloadLabel}:{' '}
                    <strong className="font-medium text-[var(--app-text)]">
                      {formatBytes(selectedManifest.incrementalDownloadBytes)}
                    </strong>
                  </span>
                  {selectedManifest.reusedBytes > 0 && (
                    <span>
                      · {copy.reusedAssetsLabel}: {formatBytes(selectedManifest.reusedBytes)}
                    </span>
                  )}
                  <span>
                    · {copy.peakRamLabel}:{' '}
                    <strong className="font-medium text-[var(--app-text)]">
                      {formatMb(selectedManifest.peakRamMb)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activePkgId && activeMode === 'managed_packs' && (
                  <button
                    type="button"
                    data-testid="ai-uninstall-quick-btn"
                    disabled={isBusy || isInstallingNow}
                    onClick={() => setUninstallConfirmOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 transition-colors ag-hover-danger-glow disabled:cursor-not-allowed disabled:opacity-45 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{copy.uninstallConfirmButton}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="ai-install-trigger-btn"
                  disabled={!canInstallSelected}
                  onClick={() => {
                    if (!canInstallSelected) return;
                    setRiskAccepted(false);
                    setConfirmManifest(selectedManifest);
                  }}
                  className="app-accent-bg inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity duration-150 ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-45 shrink-0"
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
            </div>

            {selectedManifest.equivalentToPackage && (
              <p className="text-[11px] text-[var(--app-text-muted)]">
                {copy.equivalentNotice}{' '}
                <strong className="text-[var(--app-text)]">
                  {packageLabel(selectedManifest.equivalentToPackage)}
                </strong>
                .
              </p>
            )}

            {showSelectedWarnings && (
              <ul className="space-y-0.5 text-[11px] text-amber-800 dark:text-amber-400/90">
                {localizedReasons.map((reason) => (
                  <li key={reason}>• {reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Collapsible Verified Models List (CLOSED by default; smooth open/close, NO hover scale) */}
        {selectedManifest && (
          <div data-testid="ai-models-readonly">
            <button
              type="button"
              data-testid="ai-models-list-toggle"
              aria-expanded={modelsOpen}
              onClick={() => setModelsOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 sm:px-5 py-3.5 text-start transition-colors duration-150 ag-hover-surface"
            >
              <span className="inline-flex items-center gap-2.5 text-xs font-medium text-[var(--app-text)]">
                <Layers className="h-4 w-4 text-[var(--app-text-muted)] shrink-0" />
                <span>{copy.modelsListToggleLabel}</span>
                <span className="rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[var(--app-text-muted)]">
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
                  className="divide-y divide-[var(--app-border)] border-t border-[var(--app-border)]"
                >
                  {selectedManifest.bindings.map((b) => (
                    <div key={b.capability} className="px-4 sm:px-5 py-2.5 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--app-text)]">
                          {b.displayName}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
                          {b.license} · {formatBytes(b.diskBytes)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--app-text-muted)]">
                        {localizeCapabilityLabel(b.capability, copy)} ·{' '}
                        {localizeModelCoverage(b, copy)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Card 2: Collapsible Advanced Settings (exact same glass card + icon anatomy as Security / System tabs) */}
      <section
        id="ai-advanced"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] overflow-hidden"
      >
        <button
          type="button"
          data-testid="ai-advanced-toggle"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 p-4 sm:p-5 text-start transition-colors duration-150 ag-hover-surface"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <SlidersHorizontal className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--app-text)]">
                {copy.advancedSettingsTitle}
              </div>
              <div className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                {copy.advancedSettingsHint}
              </div>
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
                className="divide-y divide-[var(--app-border)] border-t border-[var(--app-border)]"
              >
                {/* Hardware Profile & Read-Only Internal Reference ID */}
                {snapshot.hardware && (
                  <div className="p-4 sm:px-5 space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-[var(--app-text)]">
                      <Cpu className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
                      <span>{copy.hardwareProfileTitle}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 @[480px]:grid-cols-2 text-[11px] text-[var(--app-text-muted)]">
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

                {/* Safe Compute Preference (identical segmented control to SystemUpdatesSettingsTab) */}
                <div className="p-4 sm:px-5 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--app-text)]">
                    {copy.computePrefLabel}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
                    {(
                      [
                        ['auto', copy.computeAuto],
                        ['cpu_only', copy.computeCpuOnly],
                        ['gpu_preferred', copy.computeGpuPreferred],
                      ] as const
                    ).map(([val, label]) => {
                      const active = snapshot.preferences.computePreference === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={isBusy}
                          aria-pressed={active}
                          onClick={() => void handleComputePreference(val)}
                          className={`min-h-8 cursor-pointer rounded-md border px-2 py-1 text-center text-xs font-medium transition-colors disabled:opacity-50 ${
                            active
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                              : 'border-transparent bg-transparent text-[var(--app-text-muted)] ag-hover-surface'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ollama Custom Provider */}
                <div
                  id="ai-ollama"
                  data-testid="ai-ollama-section"
                  className="p-4 sm:px-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--app-text)]">
                      <Server className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
                      <span>{copy.modeCustomTitle}</span>
                    </div>
                    {activeMode === 'custom_provider' && (
                      <button
                        type="button"
                        data-testid="ai-return-managed-btn"
                        disabled={isBusy}
                        onClick={() => void handleReturnToManaged()}
                        className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:opacity-50"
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
                      onChange={(e) => {
                        ollamaFormDirtyRef.current = true;
                        setOllamaUrl(e.target.value);
                      }}
                      className="min-w-[200px] flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--app-text)]"
                    />
                    <button
                      type="button"
                      data-testid="ai-ollama-connect-btn"
                      disabled={isBusy}
                      onClick={() => void handleProbeOllama()}
                      className="app-accent-bg cursor-pointer rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {copy.ollamaConnectButton}
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={blockCloudProxy}
                        onChange={(e) => {
                          ollamaFormDirtyRef.current = true;
                          setBlockCloudProxy(e.target.checked);
                        }}
                        className="h-3.5 w-3.5 accent-[var(--app-accent)] cursor-pointer"
                      />
                      <span>{copy.ollamaBlockCloudLabel}</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={allowRemoteHost}
                        onChange={(e) => {
                          ollamaFormDirtyRef.current = true;
                          setAllowRemoteHost(e.target.checked);
                        }}
                        className="h-3.5 w-3.5 accent-[var(--app-accent)] cursor-pointer"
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
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            {copy.ollamaConnectedLabel} · Ollama{' '}
                            {snapshot.provider.serverVersion ?? ''} (
                            {snapshot.provider.models.length})
                          </div>

                          <div className="grid grid-cols-1 gap-2 @[480px]:grid-cols-2">
                            <div className="space-y-1 text-[11px]">
                              <span className="block text-[var(--app-text-muted)]">
                                {copy.ollamaTaskModelLabel}
                              </span>
                              <SelectField
                                aria-label={copy.ollamaTaskModelLabel}
                                value={ollamaTaskModel}
                                disabled={isBusy}
                                onChange={(e) =>
                                  void handleSelectOllamaModels(e.target.value, ollamaEmbedModel)
                                }
                                selectClassName="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1.5 text-xs text-[var(--app-text)] disabled:opacity-50"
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
                              </SelectField>
                            </div>

                            <div className="space-y-1 text-[11px]">
                              <span className="block text-[var(--app-text-muted)]">
                                {copy.ollamaEmbedModelLabel}
                              </span>
                              <SelectField
                                aria-label={copy.ollamaEmbedModelLabel}
                                value={ollamaEmbedModel}
                                disabled={isBusy}
                                onChange={(e) =>
                                  void handleSelectOllamaModels(ollamaTaskModel, e.target.value)
                                }
                                selectClassName="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1.5 text-xs text-[var(--app-text)] disabled:opacity-50"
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
                              </SelectField>
                            </div>
                          </div>

                          {ollamaTaskModel && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleHealthTestOllama()}
                                className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:opacity-50"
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

                {/* Storage & Diagnostics */}
                <div className="p-4 sm:px-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[var(--app-text)]">
                      <HardDrive className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:cursor-not-allowed disabled:opacity-45"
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
                        data-testid="ai-uninstall-advanced-btn"
                        disabled={isBusy || isInstallingNow}
                        onClick={() => setUninstallConfirmOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 transition-colors ag-hover-danger-glow disabled:cursor-not-allowed disabled:opacity-45"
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-card-glow disabled:opacity-50"
                    >
                      {copiedDiag ? (
                        <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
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

      <AiInstallConfirmModal
        shouldRender={confirmPresence.shouldRender}
        isClosing={confirmPresence.isClosing}
        dialogManifest={dialogManifest}
        localizedLimitations={localizedLimitations}
        riskAccepted={riskAccepted}
        isBusy={isBusy}
        copy={copy}
        packageLabel={packageLabel}
        onChangeRiskAccepted={setRiskAccepted}
        onClose={() => setConfirmManifest(null)}
        onConfirm={() => void handleStartInstallConfirmed()}
      />

      <AiCapabilitiesModal
        shouldRender={infoPresence.shouldRender}
        isClosing={infoPresence.isClosing}
        copy={copy}
        onClose={() => setInfoModalOpen(false)}
      />

      {/* Explicit Confirmation Dialog Before Removing Installed Local AI Package */}
      <ConfirmDialog
        open={uninstallConfirmOpen}
        title={copy.uninstallConfirmTitle}
        description={
          snapshot && snapshot.storage.totalUsedBytes > 0
            ? `${copy.uninstallConfirmDesc} (${formatBytes(snapshot.storage.totalUsedBytes)})`
            : copy.uninstallConfirmDesc
        }
        confirmLabel={copy.uninstallConfirmButton}
        cancelLabel={copy.cancelButton}
        tone="danger"
        icon="trash"
        busy={isBusy}
        dialogTestId="ai-uninstall-confirm-dialog"
        confirmTestId="ai-uninstall-confirm-btn"
        onConfirm={() => void handleUninstallManaged()}
        onCancel={() => setUninstallConfirmOpen(false)}
      />
    </div>
  );
});
