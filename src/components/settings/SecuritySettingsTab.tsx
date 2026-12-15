import { Shield } from 'lucide-react';
import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { ToggleSwitch } from '../ToggleSwitch';
import { AppLockSettingsCard } from './AppLockSettingsCard';
import { SettingsTabHeader } from './SettingsTabHeader';

interface SecuritySettingsTabProps {
  confirmBeforeDelete: boolean;
  onToggleConfirmBeforeDelete: (enabled: boolean) => void;
  onLockAppNow?: () => void;
  onNotifyInfo?: (message: string) => void;
}

export const SecuritySettingsTab = React.memo(function SecuritySettingsTab({
  confirmBeforeDelete,
  onToggleConfirmBeforeDelete,
  onLockAppNow,
  onNotifyInfo,
}: SecuritySettingsTabProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="settings-security-tab">
      <SettingsTabHeader subtitle={t.settingsTabSecurityDesc} />

      {/* Card 1: Application PIN / Password Lock */}
      <AppLockSettingsCard onLockNow={onLockAppNow} onNotifyInfo={onNotifyInfo} />

      {/* Card 2: Delete Confirmation Guard */}
      <section
        aria-label={t.generalSafetyTitle}
        data-setting-id="general-safety"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 flex items-center justify-between gap-4"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Shield className="h-4 w-4 text-[var(--app-accent-text)] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--app-text)]">
              {t.generalConfirmDeleteTitle}
            </p>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
              {t.generalConfirmDeleteDesc}
            </p>
          </div>
        </div>
        <ToggleSwitch
          checked={confirmBeforeDelete}
          onChange={onToggleConfirmBeforeDelete}
          label={t.generalConfirmDeleteTitle}
          testId="general-confirm-delete-toggle"
        />
      </section>
    </div>
  );
});
