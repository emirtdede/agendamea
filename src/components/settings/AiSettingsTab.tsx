import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Info,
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
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { aiClient } from '../../api/aiClient';
import { getAiCopy } from '../../i18n/core/aiCopy';
import { useI18n } from '../../i18n/I18nContext';
import type {
  AiCapabilityId,
  AiCompatibilityStatus,
  AiComputePreference,
  AiCoreSnapshot,
  AiPackageId,
  AiResolvedPackageManifest,
} from '../../types/ai';

interface AiSettingsTabProps {
  onNotifyInfo?: (message: string) => void;
}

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

export const AiSettingsTab = React.memo(function AiSettingsTab({
  onNotifyInfo,
}: AiSettingsTabProps) {
  const { lang } = useI18n();
  const copy = useMemo(() => getAiCopy(lang), [lang]);

  const [snapshot, setSnapshot] = useState<AiCoreSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<AiPackageId>('P02');
  const [confirmManifest, setConfirmManifest] = useState<AiResolvedPackageManifest | null>(null);
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [isRedetecting, setIsRedetecting] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // Mod B (Ollama) local form state
  const [ollamaUrl, setOllamaUrl] = useState('http://127.0.0.1:11434');
  const [allowRemoteHost, setAllowRemoteHost] = useState(false);
  const [blockCloudProxy, setBlockCloudProxy] = useState(true);
  const [ollamaTaskModel, setOllamaTaskModel] = useState('');
  const [ollamaEmbedModel, setOllamaEmbedModel] = useState('');
  const [ollamaHealthMsg, setOllamaHealthMsg] = useState<string | null>(null);
  const [copiedDiag, setCopiedDiag] = useState(false);

  const loadSnapshot = useCallback(async () => {
    if (!aiClient.isSupported()) {
      setLoading(false);
      return;
    }
    try {
      setErrorMsg(null);
      const snap = await aiClient.getSnapshot(true);
      setSnapshot(snap);
      const preferred =
        snap.activeInstallation?.packageId ?? snap.resolution?.recommendedPackage ?? 'P02';
      setSelectedPkgId(preferred);
      setOllamaUrl(snap.provider.baseUrl || 'http://127.0.0.1:11434');
      setAllowRemoteHost(snap.provider.allowRemoteHost);
      setBlockCloudProxy(snap.provider.blockCloudProxy);
      setOllamaTaskModel(snap.provider.taskAssistModel ?? '');
      setOllamaEmbedModel(snap.provider.semanticSearchModel ?? '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    const unsub = aiClient.onInstallProgress((ev) => {
      setSnapshot((prev) => (prev ? { ...prev, installProgress: ev } : prev));
      if (ev.stage === 'ready' || ev.stage === 'error' || ev.stage === 'cancelled') {
        void loadSnapshot();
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

  const capabilityLabel = useCallback(
    (cap: AiCapabilityId): string => {
      switch (cap) {
        case 'task_assist':
          return copy.capTaskAssist;
        case 'voice_dictation_general':
          return copy.capVoiceGeneral;
        case 'voice_dictation_low_resource':
          return copy.capVoiceSpecialist;
        case 'semantic_search':
          return copy.capSemanticSearch;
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

  const handleRedetectHardware = async () => {
    setIsRedetecting(true);
    setErrorMsg(null);
    try {
      const snap = await aiClient.redetectHardware();
      setSnapshot(snap);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRedetecting(false);
    }
  };

  const handleStartInstallConfirmed = async () => {
    if (!confirmManifest) return;
    const targetId = confirmManifest.packageId;
    const riskOk = confirmManifest.compatibility === 'performance_risk' ? riskAccepted : false;
    setConfirmManifest(null);
    setRiskAccepted(false);
    setErrorMsg(null);
    try {
      await aiClient.installPackage(targetId, riskOk);
      await loadSnapshot();
      onNotifyInfo?.(copy.statusReady);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      await loadSnapshot();
    }
  };

  const handleRepair = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await aiClient.repairPackage();
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCleanupStorage = async () => {
    setIsBusy(true);
    try {
      const res = await aiClient.cleanupStorage();
      await loadSnapshot();
      onNotifyInfo?.(`${res.removedFiles} (${formatBytes(res.freedBytes)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleUninstallManaged = async () => {
    setIsBusy(true);
    try {
      await aiClient.uninstallPackage();
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleComputePreference = async (pref: AiComputePreference) => {
    if (!snapshot) return;
    try {
      await aiClient.updatePreferences({
        ...snapshot.preferences,
        computePreference: pref,
      });
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleProbeOllama = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setOllamaHealthMsg(null);
    try {
      const probed = await aiClient.configureOllama({
        baseUrl: ollamaUrl,
        allowRemoteHost,
        blockCloudProxy,
        taskAssistModel: ollamaTaskModel || null,
        semanticSearchModel: ollamaEmbedModel || null,
      });
      if (probed.connected) {
        await aiClient.switchMode('custom_provider');
      }
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleHealthTestOllama = async () => {
    if (!ollamaTaskModel) return;
    setIsBusy(true);
    setOllamaHealthMsg(null);
    try {
      const res = await aiClient.testOllamaHealth(ollamaTaskModel);
      setOllamaHealthMsg(`${ollamaTaskModel}: OK (${res.latencyMs} ms)`);
    } catch (err) {
      setOllamaHealthMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleReturnToManaged = async () => {
    setIsBusy(true);
    try {
      await aiClient.switchMode('managed_packs');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    try {
      const report = await aiClient.exportDiagnostics();
      const text = JSON.stringify(report, null, 2);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedDiag(true);
      onNotifyInfo?.(copy.copiedDiagnosticsToast);
      window.setTimeout(() => setCopiedDiag(false), 1800);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const canInstallSelected =
    selectedManifest !== null &&
    !isInstallingNow &&
    selectedManifest.compatibility !== 'incompatible' &&
    selectedManifest.compatibility !== 'unverified' &&
    selectedManifest.compatibility !== 'temporary_block';

  const activeMode = snapshot?.preferences.mode ?? 'managed_packs';
  const activePkgId = snapshot?.activeInstallation?.packageId ?? null;
  const repairNeeded = (snapshot?.storage.missingActiveAssets.length ?? 0) > 0;

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="ai-settings-tab">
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
          disabled={isRedetecting || loading}
          onClick={() => void handleRedetectHardware()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-crisp disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRedetecting ? 'animate-spin' : ''}`} />
          <span>{copy.redetectHardwareButton}</span>
        </button>
      </div>

      {/* Status Summary Banner */}
      <section
        id="ai-status"
        data-testid="ai-status-banner"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-2.5"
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

        {repairNeeded && (
          <div className="pt-1">
            <button
              type="button"
              data-testid="ai-repair-btn"
              disabled={isBusy || isInstallingNow}
              onClick={() => void handleRepair()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)]"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>{copy.repairButton}</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs text-rose-400"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Live Installation Progress Card */}
      {isInstallingNow && snapshot && (
        <section
          data-testid="ai-install-progress"
          className="rounded-xl border border-[var(--app-accent)]/40 bg-[var(--app-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--app-text)]">
              {snapshot.installProgress.message || snapshot.installProgress.stage}
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
              {formatBytes(snapshot.installProgress.bytesDownloaded)} /{' '}
              {formatBytes(snapshot.installProgress.bytesTotal)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--app-bg)]">
            <div
              className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-200"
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
            <span>
              {snapshot.installProgress.currentFile ?? ''} ({snapshot.installProgress.fileIndex}/
              {snapshot.installProgress.fileCount})
            </span>
            <div className="flex items-center gap-2">
              {installStage === 'paused' ? (
                <button
                  type="button"
                  onClick={() => void aiClient.resumeInstall()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)]"
                >
                  <Play className="h-3 w-3" />
                  <span>{copy.resumeButton}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void aiClient.pauseInstall()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] px-2.5 py-1 text-xs text-[var(--app-text)]"
                >
                  <Pause className="h-3 w-3" />
                  <span>{copy.pauseButton}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void aiClient.cancelInstall()}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 px-2.5 py-1 text-xs text-rose-400"
              >
                <X className="h-3 w-3" />
                <span>{copy.cancelButton}</span>
              </button>
            </div>
          </div>
        </section>
      )}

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
                onClick={() => setSelectedPkgId(pkgId)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-start transition-colors ${
                  isSelected
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/10'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)]'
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
          className="flex items-start gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/60 p-2.5 text-[11px] text-[var(--app-text-muted)]"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
          <span>{copy.packageSwitchNote}</span>
        </div>
      </section>

      {/* Selected Package Read-Only Resolved Manifest Details */}
      {selectedManifest && (
        <section
          data-testid="ai-models-readonly"
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[var(--app-text)]">
                {packageLabel(selectedManifest.packageId)} · {copy.modelsReadOnlyTitle}
              </h4>
              <p className="text-[11px] text-[var(--app-text-muted)]">{copy.modelsReadOnlyHint}</p>
            </div>
            <button
              type="button"
              data-testid="ai-install-trigger-btn"
              disabled={!canInstallSelected}
              onClick={() => {
                setRiskAccepted(false);
                setConfirmManifest(selectedManifest);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--app-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--app-accent-fg)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {activePkgId
                  ? activePkgId === selectedManifest.packageId
                    ? copy.installButton
                    : copy.switchPackageButton
                  : copy.setupButton}
              </span>
            </button>
          </div>

          {selectedManifest.equivalentToPackage && (
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/70 p-2.5 text-[11px] text-[var(--app-text-muted)]">
              {copy.equivalentNotice}{' '}
              <strong>{packageLabel(selectedManifest.equivalentToPackage)}</strong>.
            </div>
          )}

          {/* Real Read-Only Model List */}
          <div className="space-y-2">
            {selectedManifest.bindings.map((b) => (
              <div
                key={b.capability}
                className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/50 p-3 space-y-1"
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
                  {capabilityLabel(b.capability)}
                </p>
                <p className="text-[10.5px] text-[var(--app-text-muted)]">
                  {b.languageCoverageNote}
                </p>
              </div>
            ))}
          </div>

          {/* Real Disk / RAM Costs */}
          <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-4 text-[11px]">
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/40 p-2.5">
              <div className="text-[var(--app-text-muted)]">{copy.incrementalDownloadLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.incrementalDownloadBytes)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/40 p-2.5">
              <div className="text-[var(--app-text-muted)]">{copy.reusedAssetsLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.reusedBytes)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/40 p-2.5">
              <div className="text-[var(--app-text-muted)]">{copy.totalDiskLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatBytes(selectedManifest.totalDiskBytes)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/40 p-2.5">
              <div className="text-[var(--app-text-muted)]">{copy.peakRamLabel}</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-[var(--app-text)]">
                {formatMb(selectedManifest.peakRamMb)}
              </div>
            </div>
          </div>

          {selectedManifest.compatibilityReasons.length > 0 && (
            <ul className="space-y-1 text-[11px] text-[var(--app-text-muted)]">
              {selectedManifest.compatibilityReasons.map((reason) => (
                <li key={reason}>• {reason}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Collapsible Advanced Settings (CLOSED by default - Section 14.1) */}
      <section
        id="ai-advanced"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] overflow-hidden"
      >
        <button
          type="button"
          data-testid="ai-advanced-toggle"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--app-text)]">
              {copy.advancedSettingsTitle}
            </div>
            <div className="text-[11px] text-[var(--app-text-muted)]">
              {copy.advancedSettingsHint}
            </div>
          </div>
          {advancedOpen ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
          )}
        </button>

        {advancedOpen && snapshot && (
          <div
            data-testid="ai-advanced-panel"
            className="space-y-4 border-t border-[var(--app-border)] p-4"
          >
            {/* Hardware Profile & Read-Only Internal Reference ID */}
            {snapshot.hardware && (
              <div className="space-y-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/50 p-3 text-[11px]">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--app-text)]">
                  <Cpu className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                  <span>{copy.hardwareProfileTitle}</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 @[480px]:grid-cols-2 text-[var(--app-text-muted)]">
                  <div>
                    CPU:{' '}
                    <span className="text-[var(--app-text)]">{snapshot.hardware.cpu.model}</span> (
                    {snapshot.hardware.cpu.physicalCores}C/{snapshot.hardware.cpu.logicalCores}T)
                  </div>
                  <div>
                    RAM:{' '}
                    <span className="font-mono-tabular text-[var(--app-text)]">
                      {formatMb(snapshot.hardware.ram.totalMb)}
                    </span>
                  </div>
                  <div>
                    GPU:{' '}
                    <span className="text-[var(--app-text)]">
                      {snapshot.hardware.gpus.length > 0
                        ? snapshot.hardware.gpus
                            .map((g) => `${g.name} (${formatMb(g.dedicatedVramMb)})`)
                            .join(', ')
                        : 'CPU only'}
                    </span>
                  </div>
                  <div>
                    {copy.hardwareDetectedAtLabel}:{' '}
                    <span className="font-mono-tabular text-[var(--app-text)]">
                      {snapshot.hardware.detectedAt.slice(0, 19).replace('T', ' ')} (
                      {snapshot.hardware.trigger})
                    </span>
                  </div>
                  {selectedManifest && (
                    <div className="@[480px]:col-span-2">
                      {copy.internalProfileReadOnlyLabel}:{' '}
                      <span
                        data-testid="ai-readonly-profile-id"
                        className="font-mono-tabular font-semibold text-[var(--app-text)]"
                      >
                        {selectedManifest.referenceProfileId} ({selectedManifest.dynamicConfigId})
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
                    onClick={() => void handleComputePreference(val)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      snapshot.preferences.computePreference === val
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/12 text-[var(--app-accent-text)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)]/50 text-[var(--app-text-muted)]'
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
              className="space-y-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/50 p-3.5"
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
                    onClick={() => void handleReturnToManaged()}
                    className="rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)]"
                  >
                    {copy.returnToManagedButton}
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[var(--app-text-muted)]">{copy.ollamaNoAsrNotice}</p>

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
                  className="rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] disabled:opacity-50"
                >
                  {copy.ollamaConnectButton}
                </button>
              </div>

              <div className="flex flex-col gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={blockCloudProxy}
                    onChange={(e) => setBlockCloudProxy(e.target.checked)}
                  />
                  <span>{copy.ollamaBlockCloudLabel}</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowRemoteHost}
                    onChange={(e) => setAllowRemoteHost(e.target.checked)}
                  />
                  <span>{copy.ollamaRemoteConsentLabel}</span>
                </label>
              </div>

              {snapshot.provider.connected && (
                <div className="space-y-2 border-t border-[var(--app-border)] pt-2.5">
                  <div className="text-[11px] text-emerald-400">
                    {copy.ollamaConnectedLabel} · Ollama {snapshot.provider.serverVersion ?? ''} (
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
                              {m.name} ({m.verifiedCapabilities.join(', ')})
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
                              {m.name} ({m.verifiedCapabilities.join(', ')})
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>

                  {ollamaTaskModel && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleHealthTestOllama()}
                        className="rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)]"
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

            {/* Storage Management & Redacted Diagnostics */}
            <div className="space-y-2.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/50 p-3.5">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] disabled:opacity-45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {copy.cleanupUnusedButton} ({formatBytes(snapshot.storage.reclaimableBytes)})
                  </span>
                </button>

                {activePkgId && (
                  <button
                    type="button"
                    disabled={isBusy || isInstallingNow}
                    onClick={() => void handleUninstallManaged()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs font-medium text-rose-400 disabled:opacity-45"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{copy.uninstallManagedButton}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="ai-copy-diagnostics-btn"
                  onClick={() => void handleCopyDiagnostics()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)]"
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
      </section>

      {/* Dedicated Install Confirmation Modal (Section 14 Step 6-7) */}
      {confirmManifest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.confirmInstallTitle}
          data-testid="ai-install-confirm-dialog"
          className="fixed inset-0 z-[160] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 shadow-2xl space-y-4">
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
                className="text-[var(--app-text-muted)]"
                aria-label={copy.cancelButton}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/60 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.packagesSectionTitle}</span>
                <span className="font-semibold text-[var(--app-text)]">
                  {packageLabel(confirmManifest.packageId)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">
                  {copy.incrementalDownloadLabel}
                </span>
                <span className="font-mono-tabular font-semibold text-[var(--app-text)]">
                  {formatBytes(confirmManifest.incrementalDownloadBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.reusedAssetsLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(confirmManifest.reusedBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.totalDiskLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(confirmManifest.totalDiskBytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--app-text-muted)]">{copy.tempDiskLabel}</span>
                <span className="font-mono-tabular text-[var(--app-text)]">
                  {formatBytes(confirmManifest.tempDiskRequiredBytes)}
                </span>
              </div>
            </div>

            {confirmManifest.limitations.length > 0 && (
              <ul className="space-y-1 text-[11px] text-[var(--app-text-muted)]">
                {confirmManifest.limitations.slice(0, 3).map((lim) => (
                  <li key={lim}>• {lim}</li>
                ))}
              </ul>
            )}

            {confirmManifest.compatibility === 'performance_risk' && (
              <label className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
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
                className="rounded-lg border border-[var(--app-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--app-text)]"
              >
                {copy.cancelButton}
              </button>
              <button
                type="button"
                data-testid="ai-confirm-install-btn"
                disabled={confirmManifest.compatibility === 'performance_risk' && !riskAccepted}
                onClick={() => void handleStartInstallConfirmed()}
                className="rounded-lg bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] disabled:opacity-45"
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
