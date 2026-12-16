import {
  Bell,
  BellOff,
  Check,
  Clock,
  ExternalLink,
  MessageSquare,
  Monitor,
  Moon,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  NotificationChannelMode,
  NotificationChannelsMap,
  NotificationEventType,
  NotificationProfileId,
} from '../../types';
import { NOTIFICATION_EVENT_KEYS, NOTIFICATION_LEAD_OPTIONS } from '../../utils/notifications';
import { InfoTooltip } from '../InfoTooltip';
import { SelectField } from '../SelectField';
import { ToggleSwitch } from '../ToggleSwitch';
import { SettingsTabHeader } from './SettingsTabHeader';

function readBrowserPermission(
  isElectronDesktop: boolean,
): 'desktop' | 'unsupported' | NotificationPermission {
  if (isElectronDesktop) return 'desktop';
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

interface NotificationsSettingsTabProps {
  profile: NotificationProfileId;
  leadMinutes: number;
  channels: NotificationChannelsMap;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  notificationSoundEnabled: boolean;
  dailyDigestEnabled: boolean;
  dailyDigestTime: string;
  onApplyProfile: (profile: Exclude<NotificationProfileId, 'custom'>) => void;
  onChangeChannel: (eventType: NotificationEventType, mode: NotificationChannelMode) => void;
  onChangeLeadMinutes: (minutes: number) => void;
  onToggleQuietHours: (enabled: boolean) => void;
  onChangeQuietHoursStart: (time: string) => void;
  onChangeQuietHoursEnd: (time: string) => void;
  onToggleNotificationSound: (enabled: boolean) => void;
  onToggleDailyDigest: (enabled: boolean) => void;
  onChangeDailyDigestTime: (time: string) => void;
  onResetNotifications: () => void;
  onSendTest: () => void;
}

export const NotificationsSettingsTab = React.memo(function NotificationsSettingsTab({
  profile,
  leadMinutes,
  channels,
  quietHoursEnabled,
  quietHoursStart,
  quietHoursEnd,
  notificationSoundEnabled,
  dailyDigestEnabled,
  dailyDigestTime,
  onApplyProfile,
  onChangeChannel,
  onChangeLeadMinutes,
  onToggleQuietHours,
  onChangeQuietHoursStart,
  onChangeQuietHoursEnd,
  onToggleNotificationSound,
  onToggleDailyDigest,
  onChangeDailyDigestTime,
  onResetNotifications,
  onSendTest,
}: NotificationsSettingsTabProps) {
  const { t, meta } = useI18n();
  const minuteFormatter = useMemo(() => {
    try {
      return new Intl.NumberFormat(meta.intlLocale, {
        style: 'unit',
        unit: 'minute',
        unitDisplay: 'short',
      });
    } catch {
      return null;
    }
  }, [meta.intlLocale]);

  const formatLeadOption = (min: number): string =>
    minuteFormatter ? minuteFormatter.format(min) : `${min} ${t.notificationsMinutesUnit}`;
  const isElectronDesktop =
    typeof window !== 'undefined' && Boolean(window.agendameaWindow?.showDesktopNotification);

  const [browserPermission, setBrowserPermission] = useState<
    'desktop' | 'unsupported' | NotificationPermission
  >(() => readBrowserPermission(isElectronDesktop));
  const [selectedEvent, setSelectedEvent] = useState<NotificationEventType>(
    NOTIFICATION_EVENT_KEYS[0] ?? 'taskUpcoming',
  );

  useEffect(() => {
    setBrowserPermission(readBrowserPermission(isElectronDesktop));
    if (isElectronDesktop || typeof Notification === 'undefined') return;
    let permStatus: PermissionStatus | null = null;
    let active = true;
    const syncPermission = () => {
      if (active) setBrowserPermission(Notification.permission);
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      void navigator.permissions
        .query({ name: 'notifications' })
        .then((status) => {
          if (!active) return;
          permStatus = status;
          syncPermission();
          status.onchange = syncPermission;
        })
        .catch(() => {
          /* ignore */
        });
    }
    return () => {
      active = false;
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
      if (permStatus) permStatus.onchange = null;
    };
  }, [isElectronDesktop]);

  const profileCards: Array<{
    id: Exclude<NotificationProfileId, 'custom'>;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'balanced',
      title: t.notificationsProfileBalanced,
      desc: t.notificationsProfileBalancedDesc,
      icon: Bell,
    },
    {
      id: 'all',
      title: t.notificationsProfileAll,
      desc: t.notificationsProfileAllDesc,
      icon: Sparkles,
    },
    {
      id: 'focus',
      title: t.notificationsProfileFocus,
      desc: t.notificationsProfileFocusDesc,
      icon: BellOff,
    },
    {
      id: 'silent_inapp',
      title: t.notificationsProfileSilent,
      desc: t.notificationsProfileSilentDesc,
      icon: VolumeX,
    },
  ];

  const eventMeta: Record<NotificationEventType, { title: string; desc: string }> = {
    taskUpcoming: {
      title: t.notificationsEventUpcoming,
      desc: t.notificationsEventUpcomingDesc,
    },
    taskDue: {
      title: t.notificationsEventDue,
      desc: t.notificationsEventDueDesc,
    },
    taskCompleted: {
      title: t.notificationsEventCompleted,
      desc: t.notificationsEventCompletedDesc,
    },
    cloudSync: {
      title: t.notificationsEventCloud,
      desc: t.notificationsEventCloudDesc,
    },
    appUpdates: {
      title: t.notificationsEventUpdates,
      desc: t.notificationsEventUpdatesDesc,
    },
  };

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="settings-notifications-section">
      <SettingsTabHeader
        subtitle={t.notificationsSubtitle}
        onReset={onResetNotifications}
        resetTestId="notifications-reset-btn"
        actions={
          <button
            type="button"
            data-testid="notifications-test-btn"
            onClick={onSendTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
            <span>{t.notificationsTestButton}</span>
          </button>
        }
      />

      {/* Primary Notifications Card */}
      <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]">
        {/* OS / Browser Permission Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 text-[var(--app-text-muted)] shrink-0" />
            <span className="text-xs font-medium text-[var(--app-text)]">
              {t.notifPermissionLabel}:
            </span>
            <span className="text-xs text-[var(--app-text-muted)]">
              {browserPermission === 'desktop'
                ? t.notifPermissionDesktopNative
                : browserPermission === 'granted'
                  ? t.enabledBadge
                  : browserPermission === 'denied'
                    ? t.disabledBadge
                    : t.notifPermissionPrompt}
            </span>
          </div>
          {isElectronDesktop && (
            <button
              type="button"
              data-testid="notif-open-windows-settings-btn"
              onClick={() => void window.agendameaWindow?.openWindowsNotificationSettings?.()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t.notifOpenWindowsSettingsButton}</span>
            </button>
          )}
        </div>

        {/* Preset Profiles */}
        <section
          aria-label={t.notificationsProfilesTitle}
          data-setting-id="notif-profiles"
          className="p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
              {t.notificationsProfilesTitle}
            </h3>
            {profile === 'custom' && (
              <span className="text-[11px] font-medium text-[var(--app-accent-text)]">
                {t.notificationsProfileCustom}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 @[460px]:grid-cols-2">
            {profileCards.map((card) => {
              const Icon = card.icon;
              const active = profile === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`notification-profile-${card.id}`}
                  aria-pressed={active}
                  onClick={() => onApplyProfile(card.id)}
                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-start transition ${
                    active
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                      : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 mt-0.5 shrink-0 ${
                      active ? 'text-[var(--app-accent-text)]' : 'text-[var(--app-text-muted)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--app-text)]">{card.title}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-text-muted)]">
                      {card.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Upcoming Reminder Lead Time */}
        <section
          aria-label={t.notificationsLeadTimeTitle}
          data-setting-id="notif-lead-time"
          className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Clock className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--app-text)]">
                {t.notificationsLeadTimeTitle}
              </p>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                {t.notificationsLeadTimeDesc}
              </p>
            </div>
          </div>
          <SelectField
            data-testid="notification-lead-select"
            value={leadMinutes}
            onChange={(e) => onChangeLeadMinutes(Number(e.target.value))}
            wrapperClassName="w-36 shrink-0"
          >
            {NOTIFICATION_LEAD_OPTIONS.map((min) => (
              <option key={min} value={min}>
                {formatLeadOption(min)}
              </option>
            ))}
          </SelectField>
        </section>

        {/* Notification Sound */}
        <div className="flex items-center justify-between gap-3 p-4 sm:px-5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Volume2 className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--app-text)]">{t.notifSoundTitle}</p>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.notifSoundDesc}</p>
            </div>
          </div>
          <ToggleSwitch
            checked={notificationSoundEnabled}
            onChange={onToggleNotificationSound}
            label={t.notifSoundTitle}
            testId="notif-sound-toggle"
          />
        </div>
      </div>

      {/* Quiet Hours & Daily Digest (Directly Visible) */}
      <section
        aria-label={t.notifQuietHoursTitle}
        data-setting-id="notif-quiet-digest"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
      >
        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Moon className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium text-[var(--app-text)]">
                    {t.notifQuietHoursTitle}
                  </p>
                  <InfoTooltip text={t.notifQuietHoursTooltip} testId="notif-quiet-info" />
                </div>
                <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                  {t.notifQuietHoursDesc}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={quietHoursEnabled}
              onChange={onToggleQuietHours}
              label={t.notifQuietHoursTitle}
              testId="notif-quiet-hours-toggle"
            />
          </div>

          <div className="app-collapsible" data-open={quietHoursEnabled ? 'true' : 'false'}>
            <div className="app-collapsible-inner">
              <div className="flex flex-wrap items-center gap-3 ps-6 pt-3">
                <label className="flex items-center gap-2 text-xs text-[var(--app-text-muted)]">
                  <span>{t.notifQuietFromLabel}</span>
                  <input
                    type="time"
                    data-testid="notif-quiet-start"
                    value={quietHoursStart}
                    tabIndex={quietHoursEnabled ? 0 : -1}
                    onChange={(e) => onChangeQuietHoursStart(e.target.value)}
                    className="font-mono-tabular rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-xs text-[var(--app-text)] focus:border-[var(--app-accent)]"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--app-text-muted)]">
                  <span>{t.notifQuietToLabel}</span>
                  <input
                    type="time"
                    data-testid="notif-quiet-end"
                    value={quietHoursEnd}
                    tabIndex={quietHoursEnabled ? 0 : -1}
                    onChange={(e) => onChangeQuietHoursEnd(e.target.value)}
                    className="font-mono-tabular rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-xs text-[var(--app-text)] focus:border-[var(--app-accent)]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Sun className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--app-text)]">
                  {t.notifDailyDigestLabel}
                </p>
                <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                  {t.notifDailyDigestDesc}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={dailyDigestEnabled}
              onChange={onToggleDailyDigest}
              label={t.notifDailyDigestLabel}
              testId="notif-daily-digest-toggle"
            />
          </div>
          <div className="app-collapsible" data-open={dailyDigestEnabled ? 'true' : 'false'}>
            <div className="app-collapsible-inner">
              <div className="flex items-center gap-2 ps-6 pt-3">
                <span className="text-xs text-[var(--app-text-muted)]">
                  {t.notifDigestTimeLabel}:
                </span>
                <input
                  type="time"
                  data-testid="notif-daily-digest-time"
                  value={dailyDigestTime}
                  tabIndex={dailyDigestEnabled ? 0 : -1}
                  onChange={(e) => onChangeDailyDigestTime(e.target.value)}
                  className="font-mono-tabular rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-xs text-[var(--app-text)] focus:border-[var(--app-accent)]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Event Types & Delivery Channels (Side-by-Side 2 Boxes, Zero Dropdowns) */}
      <section
        aria-label={t.notificationsChannelsTitle}
        data-setting-id="notif-channels"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center gap-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
            {t.notificationsChannelsTitle}
          </h3>
          <InfoTooltip text={t.notifChannelsTooltip} testId="notif-channels-info" />
        </div>

        {(() => {
          const channelOptions: Array<{
            mode: NotificationChannelMode;
            label: string;
            Icon: React.ComponentType<{ className?: string }>;
          }> = [
            { mode: 'both', label: t.notificationsChannelBoth, Icon: Bell },
            { mode: 'inApp', label: t.notificationsChannelInApp, Icon: MessageSquare },
            { mode: 'desktop', label: t.notificationsChannelDesktop, Icon: Monitor },
            { mode: 'off', label: t.notificationsChannelOff, Icon: BellOff },
          ];
          const channelLabelMap: Record<NotificationChannelMode, string> = {
            both: t.notificationsChannelBoth,
            inApp: t.notificationsChannelInApp,
            desktop: t.notificationsChannelDesktop,
            off: t.notificationsChannelOff,
          };
          const activeChannel = channels[selectedEvent];

          return (
            <div className="grid grid-cols-1 gap-3 @[460px]:grid-cols-2">
              {/* Left Box: Notification Event Types */}
              <div
                data-testid="notif-event-types-box"
                className="flex flex-col rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 space-y-2"
              >
                <p className="px-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                  {t.notifEventTypesBoxTitle}
                </p>
                <div
                  role="listbox"
                  aria-label={t.notifEventTypesBoxTitle}
                  className="flex flex-col gap-1.5"
                >
                  {NOTIFICATION_EVENT_KEYS.map((eventKey) => {
                    const isSelected = selectedEvent === eventKey;
                    const mode = channels[eventKey];
                    return (
                      <button
                        key={eventKey}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-testid={`notification-channel-${eventKey}`}
                        onClick={() => setSelectedEvent(eventKey)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-start transition-colors @[560px]:px-3 ${
                          isSelected
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] ag-hover-card-glow'
                        }`}
                      >
                        <span className="min-w-0 truncate text-xs font-medium">
                          {eventMeta[eventKey].title}
                        </span>
                        <span
                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium whitespace-nowrap ${
                            mode === 'off'
                              ? 'border-[var(--app-border)] bg-transparent text-[var(--app-text-muted)]'
                              : isSelected
                                ? 'border-[var(--app-accent)]/40 bg-[var(--app-bg)] text-[var(--app-accent-text)]'
                                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)]'
                          }`}
                        >
                          {channelLabelMap[mode]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Box: Direct Delivery Channels (Zero Dropdown Menu) */}
              <div
                data-testid="notif-channels-box"
                className="flex flex-col justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 space-y-3"
              >
                <div className="space-y-1 px-1">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                    {t.notifChannelsBoxTitle}
                  </p>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    {eventMeta[selectedEvent].title}
                  </p>
                  <p className="text-[11px] leading-snug text-[var(--app-text-muted)]">
                    {eventMeta[selectedEvent].desc}
                  </p>
                </div>

                <fieldset className="grid grid-cols-1 gap-1.5 border-0 p-0 m-0">
                  <legend className="sr-only">
                    {`${eventMeta[selectedEvent].title} - ${t.notifChannelsBoxTitle}`}
                  </legend>
                  {channelOptions.map(({ mode, label, Icon }) => {
                    const checked = activeChannel === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={checked}
                        data-testid={`notification-channel-option-${mode}`}
                        onClick={() => onChangeChannel(selectedEvent, mode)}
                        className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                          checked
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] ag-hover-card-glow'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              checked
                                ? 'text-[var(--app-accent-text)]'
                                : 'text-[var(--app-text-muted)]'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </span>
                        {checked && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                        )}
                      </button>
                    );
                  })}
                </fieldset>
              </div>
            </div>
          );
        })()}
      </section>
    </div>
  );
});
