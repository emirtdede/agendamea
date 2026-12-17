import { ListChecks, Mic, Search, ShieldCheck, Sparkles, Sun, X } from 'lucide-react';
import React from 'react';
import { createPortal } from 'react-dom';
import type { AiCopyDictionary } from '../../../i18n/core/aiCopy';
import type { AiPackageId, AiResolvedPackageManifest } from '../../../types/ai';
import { formatByteSize as formatBytes } from '../../../utils/formatBytes';

interface AiInstallConfirmModalProps {
  shouldRender: boolean;
  isClosing: boolean;
  dialogManifest: AiResolvedPackageManifest | null;
  localizedLimitations: readonly string[];
  riskAccepted: boolean;
  isBusy: boolean;
  copy: AiCopyDictionary;
  packageLabel: (id: AiPackageId) => string;
  onChangeRiskAccepted: (checked: boolean) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const AiInstallConfirmModal = React.memo(function AiInstallConfirmModal({
  shouldRender,
  isClosing,
  dialogManifest,
  localizedLimitations,
  riskAccepted,
  isBusy,
  copy,
  packageLabel,
  onChangeRiskAccepted,
  onClose,
  onConfirm,
}: AiInstallConfirmModalProps) {
  if (!shouldRender || !dialogManifest || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.confirmInstallTitle}
      data-testid="ai-install-confirm-dialog"
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={copy.cancelButton}
        onClick={onClose}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/55 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />
      <div
        data-modal-surface="true"
        className={`relative z-10 w-full max-w-md rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] p-5 shadow-2xl space-y-4 ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
            <h3 className="text-sm font-bold text-[var(--app-text)]">{copy.confirmInstallTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-text-muted)] ag-hover-crisp"
            aria-label={copy.cancelButton}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/80 p-3 text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-[var(--app-text-muted)]">{copy.selectedPackageLabel}</span>
            <span className="font-semibold text-[var(--app-text)]">
              {packageLabel(dialogManifest.packageId)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[var(--app-text-muted)]">{copy.incrementalDownloadLabel}</span>
            <span className="font-mono-tabular font-semibold text-[var(--app-text)]">
              {formatBytes(dialogManifest.incrementalDownloadBytes)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[var(--app-text-muted)]">{copy.reusedAssetsLabel}</span>
            <span className="font-mono-tabular text-[var(--app-text)]">
              {formatBytes(dialogManifest.reusedBytes)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[var(--app-text-muted)]">{copy.totalDiskLabel}</span>
            <span className="font-mono-tabular text-[var(--app-text)]">
              {formatBytes(dialogManifest.totalDiskBytes)}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-[var(--app-text-muted)]">{copy.tempDiskLabel}</span>
            <span className="font-mono-tabular text-[var(--app-text)]">
              {formatBytes(dialogManifest.tempDiskRequiredBytes)}
            </span>
          </div>
        </div>

        {localizedLimitations.length > 0 && (
          <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--app-text-muted)]">
            {localizedLimitations.map((lim) => (
              <li key={lim}>• {lim}</li>
            ))}
          </ul>
        )}

        {dialogManifest.compatibility === 'performance_risk' && (
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
            <input
              type="checkbox"
              checked={riskAccepted}
              onChange={(e) => onChangeRiskAccepted(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-[var(--app-accent)] cursor-pointer"
            />
            <span>{copy.performanceRiskAck}</span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--app-border)]/80 pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-card-glow"
          >
            {copy.cancelButton}
          </button>
          <button
            type="button"
            data-testid="ai-confirm-install-btn"
            disabled={
              isBusy || (dialogManifest.compatibility === 'performance_risk' && !riskAccepted)
            }
            onClick={onConfirm}
            className="app-accent-bg cursor-pointer rounded-lg bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copy.confirmInstallButton}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
});

interface AiCapabilitiesModalProps {
  shouldRender: boolean;
  isClosing: boolean;
  copy: AiCopyDictionary;
  onClose: () => void;
}

export const AiCapabilitiesModal = React.memo(function AiCapabilitiesModal({
  shouldRender,
  isClosing,
  copy,
  onClose,
}: AiCapabilitiesModalProps) {
  if (!shouldRender || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.infoModalTitle}
      data-testid="ai-capabilities-info-dialog"
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={copy.infoGotItButton}
        onClick={onClose}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/55 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />
      <div
        data-modal-surface="true"
        className={`relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] px-5 py-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--app-text)]">{copy.infoModalTitle}</h3>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                {copy.infoModalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.infoGotItButton}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-3.5">
          {[
            {
              key: 'dictation',
              icon: Mic,
              title: copy.infoDictationTitle,
              where: copy.infoDictationWhere,
              desc: copy.infoDictationDesc,
              example: copy.infoDictationExample,
            },
            {
              key: 'smart-parse',
              icon: Sparkles,
              title: copy.infoSmartParseTitle,
              where: copy.infoSmartParseWhere,
              desc: copy.infoSmartParseDesc,
              example: copy.infoSmartParseExample,
            },
            {
              key: 'subtasks',
              icon: ListChecks,
              title: copy.infoSubtasksTitle,
              where: copy.infoSubtasksWhere,
              desc: copy.infoSubtasksDesc,
              example: copy.infoSubtasksExample,
            },
            {
              key: 'daily-brief',
              icon: Sun,
              title: copy.infoDailyBriefTitle,
              where: copy.infoDailyBriefWhere,
              desc: copy.infoDailyBriefDesc,
              example: copy.infoDailyBriefExample,
            },
            {
              key: 'semantic',
              icon: Search,
              title: copy.infoSemanticTitle,
              where: copy.infoSemanticWhere,
              desc: copy.infoSemanticDesc,
              example: copy.infoSemanticExample,
            },
          ].map((feature) => {
            const FeatureIcon = feature.icon;
            return (
              <div
                key={feature.key}
                className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)]/75 px-3 py-2.5 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--app-text)]">
                    <FeatureIcon className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                    <span>{feature.title}</span>
                  </span>
                  <span className="rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-0.5 text-[10.5px] text-[var(--app-text-muted)] whitespace-nowrap">
                    {feature.where}
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-[var(--app-text-muted)]">
                  {feature.desc}
                </p>
                <p className="text-[11px] text-[var(--app-accent-text)]/90">
                  <span className="font-medium text-[var(--app-text-muted)]">
                    {copy.infoExampleLabel}:
                  </span>{' '}
                  {feature.example}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--app-border)] px-5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[11px] leading-snug text-[var(--app-text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            <span>{copy.infoPrivacyNote}</span>
          </div>
          <button
            type="button"
            data-testid="ai-capabilities-info-close-btn"
            onClick={onClose}
            className="app-accent-bg shrink-0 cursor-pointer rounded-lg bg-[var(--app-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow"
          >
            {copy.infoGotItButton}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
});
