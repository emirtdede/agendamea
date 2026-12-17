import { api } from '../api/client';
import { isTauriRuntime } from '../api/tauriBridge';
import type {
  AppSettings,
  NotificationChannelMode,
  NotificationChannelsMap,
  NotificationEventType,
  NotificationProfileId,
} from '../types';
import {
  clampNotificationLeadMinutes,
  DEFAULT_DAILY_DIGEST_TIME,
  DEFAULT_NOTIFICATION_CHANNELS,
  DEFAULT_NOTIFICATION_LEAD_MINUTES,
  DEFAULT_QUIET_HOURS_END,
  DEFAULT_QUIET_HOURS_START,
  detectMatchingNotificationProfile,
  isValidNotificationProfileId,
  NOTIFICATION_PROFILE_PRESETS,
  sanitizeNotificationChannels,
  sanitizeTimeHHMM,
} from '../utils/notifications';
import { safeSetLocalStorage } from '../utils/storage';
import {
  createSelectorStore,
  type EqualityFn,
  type SelectorStore,
  shallowEqual,
  useSelectorStore,
} from './createSelectorStore';
import { reportStoreError } from './storeErrorBus';

export interface NotificationInboxItem {
  id: string;
  title: string;
  body?: string;
  eventType: NotificationEventType | 'test';
  todoId?: string;
  variant: 'info' | 'error';
  createdAt: string;
  read: boolean;
}

export interface NotificationStoreState {
  profile: NotificationProfileId;
  leadMinutes: number;
  channels: NotificationChannelsMap;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  notificationSoundEnabled: boolean;
  dailyDigestEnabled: boolean;
  dailyDigestTime: string;
  inbox: NotificationInboxItem[];
}

export interface NotificationStore extends SelectorStore<NotificationStoreState> {
  hydrate: (settings: AppSettings) => void;
  applyProfile: (profile: Exclude<NotificationProfileId, 'custom'>) => void;
  updateChannel: (eventType: NotificationEventType, mode: NotificationChannelMode) => void;
  updateLeadMinutes: (minutes: number) => void;
  setQuietHoursEnabled: (enabled: boolean) => void;
  setQuietHoursStart: (time: string) => void;
  setQuietHoursEnd: (time: string) => void;
  setNotificationSoundEnabled: (enabled: boolean) => void;
  setDailyDigestEnabled: (enabled: boolean) => void;
  setDailyDigestTime: (time: string) => void;
  resetNotifications: () => void;
  pushInboxItem: (payload: {
    title: string;
    body?: string;
    eventType: NotificationEventType | 'test';
    todoId?: string;
    variant?: 'info' | 'error';
  }) => void;
  removeInboxItemsForTodo: (todoId: string, eventType?: NotificationEventType) => void;
  markInboxRead: (id: string) => void;
  markAllInboxRead: () => void;
  clearInbox: () => void;
}

const NOTIF_INBOX_STORAGE_KEY = 'agendamea-notif-inbox-v1';
const MAX_INBOX_ITEMS = 30;

function getInboxDedupeKey(item: {
  eventType: NotificationEventType | 'test';
  todoId?: string;
  title: string;
  body?: string;
}): string {
  if (item.todoId) {
    return `${item.eventType}:todo:${item.todoId}`;
  }
  return `${item.eventType}:${item.title.trim().toLowerCase()}:${(item.body ?? '').trim().toLowerCase()}`;
}

function deduplicateInboxItems(items: NotificationInboxItem[]): NotificationInboxItem[] {
  const seen = new Set<string>();
  const unique: NotificationInboxItem[] = [];
  for (const item of items) {
    const key = getInboxDedupeKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= MAX_INBOX_ITEMS) break;
  }
  return unique;
}

function loadPersistedInbox(): NotificationInboxItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(NOTIF_INBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is NotificationInboxItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.createdAt === 'string',
    );
    return deduplicateInboxItems(valid);
  } catch {
    return [];
  }
}

function persistInbox(items: NotificationInboxItem[]): void {
  safeSetLocalStorage(NOTIF_INBOX_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_INBOX_ITEMS)));
}

function requestBrowserNotificationPermissionIfNeeded(wantsDesktop: boolean): void {
  if (!wantsDesktop) return;
  if (isTauriRuntime()) return;
  if (typeof window !== 'undefined' && window.agendameaWindow?.showDesktopNotification) return;
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => {
      /* ignore */
    });
  }
}

function getInitialNotificationState(): NotificationStoreState {
  return {
    profile: 'balanced',
    leadMinutes: DEFAULT_NOTIFICATION_LEAD_MINUTES,
    channels: { ...DEFAULT_NOTIFICATION_CHANNELS },
    quietHoursEnabled: false,
    quietHoursStart: DEFAULT_QUIET_HOURS_START,
    quietHoursEnd: DEFAULT_QUIET_HOURS_END,
    notificationSoundEnabled: true,
    dailyDigestEnabled: false,
    dailyDigestTime: DEFAULT_DAILY_DIGEST_TIME,
    inbox: loadPersistedInbox(),
  };
}

export function createNotificationStore(
  persistSettings: (patch: Partial<AppSettings>) => Promise<AppSettings> = (patch) =>
    api.updateSettings(patch),
  onError: (err: unknown) => void = (err) => reportStoreError(err),
): NotificationStore {
  const base = createSelectorStore<NotificationStoreState>(getInitialNotificationState);

  const hydrate = (settings: AppSettings): void => {
    const prev = base.getState();
    const nextChannels = sanitizeNotificationChannels(settings.notificationChannels);
    const detected = isValidNotificationProfileId(settings.notificationProfile)
      ? settings.notificationProfile
      : detectMatchingNotificationProfile(nextChannels);
    const nextLead = clampNotificationLeadMinutes(settings.notificationLeadMinutes);
    base.patchState({
      profile: detected,
      leadMinutes: nextLead,
      channels: shallowEqual(prev.channels, nextChannels) ? prev.channels : nextChannels,
      quietHoursEnabled: Boolean(settings.quietHoursEnabled),
      quietHoursStart: sanitizeTimeHHMM(settings.quietHoursStart, DEFAULT_QUIET_HOURS_START),
      quietHoursEnd: sanitizeTimeHHMM(settings.quietHoursEnd, DEFAULT_QUIET_HOURS_END),
      notificationSoundEnabled: settings.notificationSoundEnabled !== false,
      dailyDigestEnabled: Boolean(settings.dailyDigestEnabled),
      dailyDigestTime: sanitizeTimeHHMM(settings.dailyDigestTime, DEFAULT_DAILY_DIGEST_TIME),
    });
  };

  const applyProfile = (profile: Exclude<NotificationProfileId, 'custom'>): void => {
    const preset: NotificationChannelsMap = { ...NOTIFICATION_PROFILE_PRESETS[profile] };
    const wantsDesktop = Object.values(preset).some((m) => m === 'both' || m === 'desktop');
    requestBrowserNotificationPermissionIfNeeded(wantsDesktop);
    base.patchState({
      profile,
      channels: preset,
    });
    void persistSettings({
      notificationProfile: profile,
      notificationChannels: preset,
    }).catch(onError);
  };

  const updateChannel = (eventType: NotificationEventType, mode: NotificationChannelMode): void => {
    requestBrowserNotificationPermissionIfNeeded(mode === 'both' || mode === 'desktop');
    const next: NotificationChannelsMap = { ...base.getState().channels, [eventType]: mode };
    const matched = detectMatchingNotificationProfile(next);
    base.patchState({
      profile: matched,
      channels: next,
    });
    void persistSettings({
      notificationProfile: matched,
      notificationChannels: next,
    }).catch(onError);
  };

  const updateLeadMinutes = (minutes: number): void => {
    const clamped = clampNotificationLeadMinutes(minutes);
    base.patchState({ leadMinutes: clamped });
    void persistSettings({ notificationLeadMinutes: clamped }).catch(onError);
  };

  const setQuietHoursEnabled = (enabled: boolean): void => {
    base.patchState({ quietHoursEnabled: enabled });
    void persistSettings({ quietHoursEnabled: enabled }).catch(onError);
  };

  const setQuietHoursStart = (time: string): void => {
    const clean = sanitizeTimeHHMM(time, DEFAULT_QUIET_HOURS_START);
    base.patchState({ quietHoursStart: clean });
    void persistSettings({ quietHoursStart: clean }).catch(onError);
  };

  const setQuietHoursEnd = (time: string): void => {
    const clean = sanitizeTimeHHMM(time, DEFAULT_QUIET_HOURS_END);
    base.patchState({ quietHoursEnd: clean });
    void persistSettings({ quietHoursEnd: clean }).catch(onError);
  };

  const setNotificationSoundEnabled = (enabled: boolean): void => {
    base.patchState({ notificationSoundEnabled: enabled });
    void persistSettings({ notificationSoundEnabled: enabled }).catch(onError);
  };

  const setDailyDigestEnabled = (enabled: boolean): void => {
    base.patchState({ dailyDigestEnabled: enabled });
    void persistSettings({ dailyDigestEnabled: enabled }).catch(onError);
  };

  const setDailyDigestTime = (time: string): void => {
    const clean = sanitizeTimeHHMM(time, DEFAULT_DAILY_DIGEST_TIME);
    base.patchState({ dailyDigestTime: clean });
    void persistSettings({ dailyDigestTime: clean }).catch(onError);
  };

  const resetNotifications = (): void => {
    const defaults = getInitialNotificationState();
    base.patchState({ ...defaults, inbox: base.getState().inbox });
    void persistSettings({
      notificationProfile: defaults.profile,
      notificationLeadMinutes: defaults.leadMinutes,
      notificationChannels: defaults.channels,
      quietHoursEnabled: defaults.quietHoursEnabled,
      quietHoursStart: defaults.quietHoursStart,
      quietHoursEnd: defaults.quietHoursEnd,
      notificationSoundEnabled: defaults.notificationSoundEnabled,
      dailyDigestEnabled: defaults.dailyDigestEnabled,
      dailyDigestTime: defaults.dailyDigestTime,
    }).catch(onError);
  };

  const pushInboxItem: NotificationStore['pushInboxItem'] = (payload) => {
    const title = payload.title.trim();
    if (!title) return;
    const cleanBody = payload.body?.trim() || undefined;
    const item: NotificationInboxItem = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      body: cleanBody,
      eventType: payload.eventType,
      todoId: payload.todoId,
      variant: payload.variant ?? 'info',
      createdAt: new Date().toISOString(),
      read: false,
    };
    const nextKey = getInboxDedupeKey(item);
    const filteredPrev = base
      .getState()
      .inbox.filter((existing) => getInboxDedupeKey(existing) !== nextKey);
    const next = [item, ...filteredPrev].slice(0, MAX_INBOX_ITEMS);
    base.patchState({ inbox: next });
    persistInbox(next);
  };

  const removeInboxItemsForTodo: NotificationStore['removeInboxItemsForTodo'] = (
    todoId,
    eventType,
  ) => {
    if (!todoId) return;
    const prev = base.getState().inbox;
    const next = prev.filter((item) => {
      if (item.todoId !== todoId) return true;
      if (eventType && item.eventType !== eventType) return true;
      return false;
    });
    if (next.length !== prev.length) {
      base.patchState({ inbox: next });
      persistInbox(next);
    }
  };

  const markInboxRead = (id: string): void => {
    const prev = base.getState().inbox;
    let changed = false;
    const next = prev.map((item) => {
      if (item.id === id && !item.read) {
        changed = true;
        return { ...item, read: true };
      }
      return item;
    });
    if (changed) {
      base.patchState({ inbox: next });
      persistInbox(next);
    }
  };

  const markAllInboxRead = (): void => {
    const prev = base.getState().inbox;
    if (!prev.some((item) => !item.read)) return;
    const next = prev.map((item) => (item.read ? item : { ...item, read: true }));
    base.patchState({ inbox: next });
    persistInbox(next);
  };

  const clearInbox = (): void => {
    if (base.getState().inbox.length === 0) return;
    base.patchState({ inbox: [] });
    persistInbox([]);
  };

  return {
    ...base,
    hydrate,
    applyProfile,
    updateChannel,
    updateLeadMinutes,
    setQuietHoursEnabled,
    setQuietHoursStart,
    setQuietHoursEnd,
    setNotificationSoundEnabled,
    setDailyDigestEnabled,
    setDailyDigestTime,
    resetNotifications,
    pushInboxItem,
    removeInboxItemsForTodo,
    markInboxRead,
    markAllInboxRead,
    clearInbox,
  };
}

export const notificationStore = createNotificationStore();

export function useNotificationSelector<S>(
  selector: (state: NotificationStoreState) => S,
  isEqual: EqualityFn<S> = shallowEqual,
): S {
  return useSelectorStore(notificationStore, selector, isEqual);
}
