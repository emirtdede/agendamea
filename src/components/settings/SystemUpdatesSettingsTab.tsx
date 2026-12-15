import { Monitor, Power, Sparkles } from 'lucide-react';
import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { updaterStore, useUpdaterSelector } from '../../store/updaterStore';
import type { CloseBehavior } from '../../types';
import { APP_VERSION } from '../../utils/appVersion';
import { InfoTooltip } from '../InfoTooltip';
import { ToggleSwitch } from '../ToggleSwitch';
import { UpdateSettingsSection } from '../UpdateSettingsSection';
import { SettingsTabHeader } from './SettingsTabHeader';

interface SystemUpdatesSettingsTabProps {
  closeBehavior: CloseBehavior;
  launchAtStartup: boolean;
  launchMinimizedToTray: boolean;
  onChangeCloseBehavior: (behavior: CloseBehavior) => void;
  onToggleLaunchAtStartup: (enabled: boolean) => void;
  onToggleLaunchMinimizedToTray: (enabled: boolean) => void;
  onCheckForUpdates: () => Promise<void>;
  onDownloadAndInstall: () => Promise<void>;
  onCancelUpdateDownload?: () => Promise<void>;
  onQuitAndInstallUpdate?: () => Promise<void>;
  onOpenWelcomeGuide?: () => void;
}

export const SystemUpdatesSettingsTab = React.memo(function SystemUpdatesSettingsTab({
  closeBehavior,
  launchAtStartup,
  launchMinimizedToTray,
  onChangeCloseBehavior,
  onToggleLaunchAtStartup,
  onToggleLaunchMinimizedToTray,
  onCheckForUpdates,
  onDownloadAndInstall,
  onCancelUpdateDownload,
  onQuitAndInstallUpdate,
  onOpenWelcomeGuide,
}: SystemUpdatesSettingsTabProps) {
  const { t } = useI18n();
  const { autoUpdateCheck, updateState } = useUpdaterSelector((s) => ({
    autoUpdateCheck: s.autoUpdateCheck,
    updateState: s.updateState,
  }));
  const isElectronDesktop =
    typeof window !== 'undefined' && Boolean(window.agendameaWindow?.setCloseBehavior);

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="settings-system-tab">
      <SettingsTabHeader subtitle={t.settingsTabSystemDesc} />

      {/* Card 1: Desktop Close & Windows Startup Behavior */}
      {isElectronDesktop && (
        <section
          aria-label={t.closeBehaviorSectionTitle}
          data-setting-id="general-desktop"
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
        >
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Monitor className="h-4 w-4 text-[var(--app-accent-text)] mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-semibold text-[var(--app-text)]">
                    {t.closeBehaviorSectionTitle}
                  </h3>
                  <InfoTooltip text={t.generalTrayTooltip} testId="general-tray-info" />
                </div>
                <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.closeBehaviorDesc}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
              {(
                [
                  ['ask', t.closeBehaviorAsk],
                  ['tray', t.closeBehaviorTray],
                  ['quit', t.closeBehaviorQuit],
                ] as const
              ).map(([value, label]) => {
                const active = closeBehavior === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onChangeCloseBehavior(value)}
                    aria-pressed={active}
                    className={`h-8 cursor-pointer rounded-md border px-2 text-xs font-medium transition-colors ${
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

          <div className="flex items-center justify-between gap-4 p-4 sm:px-5">
            <div className="flex items-start gap-2.5 min-w-0">
              <Power className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--app-text)]">
                  {t.launchAtStartupTitle}
                </p>
                <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                  {t.launchAtStartupDesc}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={launchAtStartup}
              onChange={onToggleLaunchAtStartup}
              label={t.launchAtStartupTitle}
              testId="general-launch-startup-toggle"
            />
          </div>

          {launchAtStartup && (
            <div className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 ps-10">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--app-text)]">
                  {t.generalStartMinimizedTitle}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
                  {t.generalStartMinimizedDesc}
                </p>
              </div>
              <ToggleSwitch
                checked={launchMinimizedToTray}
                onChange={onToggleLaunchMinimizedToTray}
                label={t.generalStartMinimizedTitle}
                testId="general-start-minimized-toggle"
              />
            </div>
          )}
        </section>
      )}

      {/* Card 2: Software Updates */}
      <UpdateSettingsSection
        currentVersion={APP_VERSION}
        autoUpdateCheck={autoUpdateCheck}
        updateState={updateState}
        onToggleAutoUpdateCheck={updaterStore.toggleAutoUpdateCheck}
        onCheckNow={onCheckForUpdates}
        onDownloadAndInstall={onDownloadAndInstall}
        onCancelDownload={onCancelUpdateDownload}
        onQuitAndInstall={onQuitAndInstallUpdate}
      />

      {/* Card 3: Replay 10-Step Welcome Wizard */}
      {onOpenWelcomeGuide && (
        <section
          aria-label={t.welcomeReplayButton}
          data-setting-id="system-welcome"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Sparkles className="h-4 w-4 text-[var(--app-accent-text)] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--app-text)]">{t.welcomeReplayButton}</p>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.welcomeStep1Desc}</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="system-replay-welcome-btn"
            onClick={onOpenWelcomeGuide}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
            <span>{t.welcomeReplayButton}</span>
          </button>
        </section>
      )}
    </div>
  );
});
