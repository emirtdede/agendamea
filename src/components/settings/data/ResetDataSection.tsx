import { RotateCcw } from 'lucide-react';
import React from 'react';
import { useI18n } from '../../../i18n/I18nContext';
import { ConfirmDialog } from '../../ConfirmDialog';

interface ResetDataSectionProps {
  confirmResetOpen: boolean;
  resetIncludeSettings: boolean;
  isResettingData: boolean;
  isImporting: boolean;
  onOpenConfirm: () => void;
  onCancelConfirm: () => void;
  onToggleIncludeSettings: (checked: boolean) => void;
  onConfirmReset: () => void;
}

export const ResetDataSection = React.memo(function ResetDataSection({
  confirmResetOpen,
  resetIncludeSettings,
  isResettingData,
  isImporting,
  onOpenConfirm,
  onCancelConfirm,
  onToggleIncludeSettings,
  onConfirmReset,
}: ResetDataSectionProps) {
  const { t } = useI18n();

  return (
    <div data-testid="reset-all-data-section" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {t.resetDataSectionTitle}
          </p>
          <p className="text-xs text-[var(--text-muted)]">{t.resetDataSectionDesc}</p>
        </div>
        <button
          type="button"
          data-testid="reset-all-data-open-btn"
          disabled={isResettingData || isImporting}
          onClick={onOpenConfirm}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 ag-hover-danger-glow disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.resetDataButton}</span>
        </button>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title={t.resetDataSectionTitle}
        description={t.resetDataConfirmWarning}
        confirmLabel={t.resetDataConfirmButton}
        busy={isResettingData}
        busyLabel={t.deletingButton}
        tone="danger"
        icon="danger"
        dialogTestId="reset-all-data-confirm-box"
        confirmTestId="reset-all-data-confirm-btn"
        onConfirm={onConfirmReset}
        onCancel={onCancelConfirm}
      >
        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            data-testid="reset-include-settings-checkbox"
            checked={resetIncludeSettings}
            onChange={(e) => onToggleIncludeSettings(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-red-600 cursor-pointer"
          />
          <span>{t.resetDataIncludeSettingsLabel}</span>
        </label>
      </ConfirmDialog>
    </div>
  );
});
