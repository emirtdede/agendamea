import { useCallback, useEffect, useRef } from 'react';
import { isTauriRuntime } from '../api/tauriBridge';
import type { UiDictionary } from '../i18n/translations';
import { appLockStore } from '../store/appLockStore';
import { notificationStore } from '../store/notificationStore';
import type { AppSettings, FiredReminderPayload, NotificationEventType, Todo } from '../types';
import {
  evaluateTaskReminders,
  isWithinQuietHours,
  shouldDeliverNotification,
} from '../utils/notifications';
import { safeRemoveLocalStorage, safeSetLocalStorage } from '../utils/storage';
import { isTodoScheduledForToday } from '../utils/todoLogic';

const SENT_REMINDERS_STORAGE_ID = 'agendamea-sent-reminders-v1';
const MAX_PERSISTED_REMINDER_KEYS = 300;
const DISPATCH_COOLDOWN_MS: Record<NotificationEventType | 'test', number> = {
  taskCompleted: 15_000,
  taskUpcoming: 15_000,
  taskDue: 15_000,
  cloudSync: 8_000,
  appUpdates: 8_000,
  test: 2_500,
};

function loadPersistedSentReminderKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SENT_REMINDERS_STORAGE_ID);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(
        parsed
          .filter((item): item is string => typeof item === 'string' && item.length > 0)
          .slice(-MAX_PERSISTED_REMINDER_KEYS),
      );
    }
  } catch {
    // Ignore storage read failures
  }
  return new Set();
}

function persistSentReminderKeys(keys: Set<string>): void {
  const trimmed = Array.from(keys).slice(-MAX_PERSISTED_REMINDER_KEYS);
  safeSetLocalStorage(SENT_REMINDERS_STORAGE_ID, JSON.stringify(trimmed));
}

function computeNextWebReminderDelayMs(
  todos: readonly Todo[],
  now: Date,
  leadMinutes: number,
  dailyDigestEnabled: boolean,
  dailyDigestTime: string,
  checkUpcoming: boolean,
  checkDue: boolean,
): number | null {
  const nowMs = now.getTime();
  let minDelayMs: number | null = null;
  let hasFutureDateOnlyTask = false;
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;

  const consider = (targetMs: number) => {
    const delta = targetMs - nowMs;
    if (!Number.isFinite(delta) || delta <= 0) return;
    if (minDelayMs === null || delta < minDelayMs) {
      minDelayMs = delta;
    }
  };

  for (const todo of todos) {
    if (todo.completed || todo.deletedAt) continue;
    const targetDate = todo.dueDate || todo.startDate;
    if (!targetDate) continue;
    if (todo.dueTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(todo.dueTime)) {
      const [yy = 0, mm = 1, dd = 1] = targetDate.split('-').map(Number);
      const [hh = 0, min = 0] = todo.dueTime.split(':').map(Number);
      const dueMs = new Date(yy, mm - 1, dd, hh, min, 0, 0).getTime();
      if (Number.isNaN(dueMs)) continue;
      if (checkUpcoming) consider(dueMs - leadMinutes * 60_000);
      if (checkDue) consider(dueMs);
    } else if (checkDue && targetDate >= todayStr) {
      hasFutureDateOnlyTask = true;
    }
  }

  if (hasFutureDateOnlyTask) {
    const nextMidnight = new Date(y, now.getMonth(), now.getDate() + 1, 0, 0, 2, 0).getTime();
    consider(nextMidnight);
  }

  if (dailyDigestEnabled && checkUpcoming) {
    const [dh = 9, dm = 0] = dailyDigestTime.split(':').map(Number);
    let digestMs = new Date(y, now.getMonth(), now.getDate(), dh, dm, 0, 0).getTime();
    if (digestMs <= nowMs) {
      digestMs = new Date(y, now.getMonth(), now.getDate() + 1, dh, dm, 0, 0).getTime();
    }
    consider(digestMs);
  }

  if (minDelayMs === null) return null;
  return Math.max(1000, Math.min(minDelayMs + 250, 6 * 60 * 60 * 1000));
}

export interface NotificationDispatchPayload {
  title: string;
  body?: string;
  todoId?: string;
  variant?: 'info' | 'error';
}

/**
 * Store-backed notification runtime.
 * Keeps ZERO React state inside App.tsx so changing notification profiles,
 * channels, or lead times triggers 0 App.tsx re-renders.
 */
export function useNotificationCenter({
  todos,
  tRef,
  showInfoToast,
  onFocusTodo,
}: {
  todos: Todo[];
  tRef: React.MutableRefObject<UiDictionary>;
  showInfoToast: (message: string, variant?: 'info' | 'error') => void;
  onFocusTodo?: (todoId: string) => void;
}) {
  const onFocusTodoRef = useRef(onFocusTodo);
  onFocusTodoRef.current = onFocusTodo;
  const sentKeysRef = useRef<Set<string> | null>(null);
  const getSentKeys = useCallback((): Set<string> => {
    if (sentKeysRef.current === null) {
      sentKeysRef.current = loadPersistedSentReminderKeys();
    }
    return sentKeysRef.current;
  }, []);
  const recentDispatchRef = useRef<Map<string, number>>(new Map());

  const consumeDispatchCooldown = useCallback(
    (eventType: NotificationEventType | 'test', key: string): boolean => {
      const now = Date.now();
      const cooldownMs = DISPATCH_COOLDOWN_MS[eventType] ?? 8_000;
      const map = recentDispatchRef.current;
      const last = map.get(key);
      if (last !== undefined && now - last < cooldownMs) {
        return false;
      }
      map.set(key, now);
      if (map.size > 200) {
        for (const [entryKey, ts] of map.entries()) {
          if (now - ts > 60_000) map.delete(entryKey);
        }
      }
      return true;
    },
    [],
  );

  const hydrateNotificationSettings = useCallback((settings: AppSettings) => {
    notificationStore.hydrate(settings);
  }, []);

  const dispatchNotification = useCallback(
    (eventType: NotificationEventType, payload: NotificationDispatchPayload) => {
      const notifState = notificationStore.getState();
      const delivery = shouldDeliverNotification(notifState.channels, eventType);
      const quietNow = isWithinQuietHours(
        new Date(),
        notifState.quietHoursEnabled,
        notifState.quietHoursStart,
        notifState.quietHoursEnd,
      );
      const dispatchKey = payload.todoId
        ? `${eventType}:todo:${payload.todoId}`
        : `${eventType}:${payload.title.trim().toLowerCase()}:${(payload.body ?? '').trim().toLowerCase()}`;
      const allowAlert = consumeDispatchCooldown(eventType, dispatchKey);

      if (delivery.inApp || (delivery.desktop && !quietNow)) {
        notificationStore.pushInboxItem({
          title: payload.title,
          body: payload.body,
          eventType,
          todoId: payload.todoId,
          variant: payload.variant ?? 'info',
        });
      }
      if (!allowAlert) return;

      if (delivery.inApp) {
        const message = payload.body ? `${payload.title}: ${payload.body}` : payload.title;
        showInfoToast(message, payload.variant ?? 'info');
      }
      if (delivery.desktop && !quietNow) {
        if (window.agendameaWindow?.showDesktopNotification) {
          void window.agendameaWindow
            .showDesktopNotification({
              title: payload.title,
              body: payload.body || '',
              todoId: payload.todoId,
              silent: !notifState.notificationSoundEnabled,
            })
            .catch(() => {
              /* ignore */
            });
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const browserNotif = new Notification(payload.title, {
              body: payload.body || '',
              silent: !notifState.notificationSoundEnabled,
            });
            browserNotif.onclick = () => {
              try {
                window.focus();
              } catch {
                // Ignore browser focus errors
              }
              if (payload.todoId) {
                onFocusTodoRef.current?.(payload.todoId);
              }
              browserNotif.close();
            };
          } catch {
            // Ignore browser Notification errors
          }
        }
      }
    },
    [consumeDispatchCooldown, showInfoToast],
  );

  const sendTestNotification = useCallback(() => {
    if (!consumeDispatchCooldown('test', 'test:manual')) {
      return;
    }
    const dict = tRef.current;
    const channels = notificationStore.getState().channels;
    const anyDesktop = Object.values(channels).some((m) => m === 'both' || m === 'desktop');
    const anyInApp = Object.values(channels).some((m) => m === 'both' || m === 'inApp');
    const allSilenced = !anyDesktop && !anyInApp;
    const sendInApp = anyInApp || allSilenced;
    const sendDesktop = anyDesktop || allSilenced;

    notificationStore.pushInboxItem({
      title: dict.notificationsTestTitle,
      body: dict.notificationsTestBody,
      eventType: 'test',
      variant: 'info',
    });

    if (sendInApp) {
      showInfoToast(`${dict.notificationsTestTitle}: ${dict.notificationsTestBody}`, 'info');
    }
    if (sendDesktop) {
      if (window.agendameaWindow?.showDesktopNotification) {
        void window.agendameaWindow
          .showDesktopNotification({
            title: dict.notificationsTestTitle,
            body: dict.notificationsTestBody,
          })
          .catch(() => {
            /* ignore */
          });
      } else if (!isTauriRuntime() && typeof Notification !== 'undefined') {
        const openBrowserTestNotif = () => {
          try {
            const browserNotif = new Notification(dict.notificationsTestTitle, {
              body: dict.notificationsTestBody,
            });
            browserNotif.onclick = () => {
              try {
                window.focus();
              } catch {
                // Ignore
              }
              browserNotif.close();
            };
          } catch {
            // Ignore
          }
        };
        if (Notification.permission === 'granted') {
          openBrowserTestNotif();
        } else if (Notification.permission === 'default') {
          void Notification.requestPermission().then((perm) => {
            if (perm === 'granted') {
              openBrowserTestNotif();
            } else if (!sendInApp) {
              showInfoToast(
                `${dict.notificationsTestTitle}: ${dict.notificationsTestBody}`,
                'info',
              );
            }
          });
        } else if (!sendInApp) {
          showInfoToast(`${dict.notificationsTestTitle}: ${dict.notificationsTestBody}`, 'info');
        }
      } else if (!sendInApp) {
        showInfoToast(`${dict.notificationsTestTitle}: ${dict.notificationsTestBody}`, 'info');
      }
    }
  }, [consumeDispatchCooldown, showInfoToast, tRef]);

  // Event-driven reminder bridge:
  // 1) Tauri desktop runtime: Rust `ReminderScheduler` owns all scheduling & native Toasts
  //    (0 JS timers, 0 idle wakeups, works even while WebView2 is suspended or in `--tray` mode).
  useEffect(() => {
    if (!isTauriRuntime() || !window.agendameaWindow?.onReminderFired) return;
    let disposed = false;

    const applyRustFiredReminder = (payload: FiredReminderPayload) => {
      if (disposed || !payload?.reminderKey) return;
      const sentKeys = getSentKeys();
      if (sentKeys.has(payload.reminderKey)) return;
      sentKeys.add(payload.reminderKey);
      if (sentKeys.size > MAX_PERSISTED_REMINDER_KEYS) {
        sentKeysRef.current = new Set(Array.from(sentKeys).slice(-200));
      }
      // Rust already persists `sentReminderKeys` in SQLite; avoid duplicate Chromium LevelDB flush!

      if (payload.sendInApp || payload.sendDesktop) {
        notificationStore.pushInboxItem({
          title: payload.title,
          body: payload.body || undefined,
          eventType: payload.eventType,
          todoId: payload.todoId,
          variant: 'info',
        });
      }
      if (payload.sendInApp) {
        const message = payload.body ? `${payload.title}: ${payload.body}` : payload.title;
        showInfoToast(message, 'info');
      }
    };

    const drainPending = () => {
      if (appLockStore.getState().locked) return;
      void window.agendameaWindow
        ?.takePendingReminders?.()
        ?.then((items) => {
          if (disposed) return;
          if (Array.isArray(items)) {
            for (const item of items) applyRustFiredReminder(item);
          }
        })
        .catch(() => {
          /* ignore */
        });
    };

    const unsub = window.agendameaWindow.onReminderFired(applyRustFiredReminder);
    drainPending();
    let prevLocked = appLockStore.getState().locked;
    const unsubLock = appLockStore.subscribe(() => {
      const nextLocked = appLockStore.getState().locked;
      if (prevLocked && !nextLocked) {
        drainPending();
      }
      prevLocked = nextLocked;
    });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') drainPending();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      unsub?.();
      unsubLock();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [getSentKeys, showInfoToast]);

  // 2) Web / Vitest fallback: schedules ONE exact `setTimeout` for the next upcoming trigger (zero polling).
  useEffect(() => {
    if (isTauriRuntime() && window.agendameaWindow?.onReminderFired) return;

    let nextTimer: number | null = null;
    let disposed = false;
    let isEvaluating = false;

    const buildConfigKey = () => {
      const s = notificationStore.getState();
      return `${s.leadMinutes}|${s.dailyDigestEnabled}|${s.dailyDigestTime}|${s.channels.taskDue}|${s.channels.taskUpcoming}`;
    };
    let lastConfigKey = buildConfigKey();

    const clearTimer = () => {
      if (nextTimer !== null) {
        window.clearTimeout(nextTimer);
        nextTimer = null;
      }
    };

    const runAndScheduleWebReminders = () => {
      if (isEvaluating) return;
      isEvaluating = true;
      try {
        clearTimer();
        if (disposed) return;

        const notifState = notificationStore.getState();
        const taskDueDelivery = shouldDeliverNotification(notifState.channels, 'taskDue');
        const taskUpcomingDelivery = shouldDeliverNotification(notifState.channels, 'taskUpcoming');
        const checkDue = taskDueDelivery.inApp || taskDueDelivery.desktop;
        const checkUpcoming = taskUpcomingDelivery.inApp || taskUpcomingDelivery.desktop;
        const remindersActive = Boolean(notifState.dailyDigestEnabled) || checkDue || checkUpcoming;
        if (!remindersActive) return;

        const list = todos;
        const now = new Date();
        const leadMinutes = notifState.leadMinutes;
        const sentKeys = getSentKeys();

        if (
          notifState.dailyDigestEnabled ||
          list.some((item) => !item.completed && (item.dueDate || item.startDate))
        ) {
          const hits = evaluateTaskReminders(list, now, leadMinutes);
          const dict = tRef.current;
          let addedAny = false;
          for (const hit of hits) {
            if (sentKeys.has(hit.reminderKey)) continue;
            sentKeys.add(hit.reminderKey);
            addedAny = true;
            const title =
              hit.kind === 'upcoming'
                ? dict.notificationTaskUpcomingTitle
                : dict.notificationTaskDueTitle;
            const body = hit.todo.dueTime
              ? `${hit.todo.title} (${hit.todo.dueTime})`
              : hit.todo.title;
            dispatchNotification(hit.kind === 'upcoming' ? 'taskUpcoming' : 'taskDue', {
              title,
              body,
              todoId: hit.todo.id,
            });
          }

          if (notifState.dailyDigestEnabled) {
            const y = now.getFullYear();
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const d = String(now.getDate()).padStart(2, '0');
            const todayStr = `${y}-${m}-${d}`;
            const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            const digestKey = `digest:${todayStr}:${notifState.dailyDigestTime}`;
            if (hhmm >= notifState.dailyDigestTime && !sentKeys.has(digestKey)) {
              sentKeys.add(digestKey);
              addedAny = true;
              const active = list.filter((item) => !item.completed && !item.deletedAt);
              const todayCount = active.filter((item) =>
                isTodoScheduledForToday(item, todayStr),
              ).length;
              const overdueCount = active.filter(
                (item) => item.dueDate && item.dueDate < todayStr,
              ).length;
              if (todayCount > 0 || overdueCount > 0) {
                dispatchNotification('taskUpcoming', {
                  title: dict.notifDailyDigestLabel,
                  body: `${dict.today}: ${todayCount} · ${dict.overdueSuffix}: ${overdueCount}`,
                });
              }
            }
          }

          if (sentKeys.size > MAX_PERSISTED_REMINDER_KEYS) {
            const entries = Array.from(sentKeys).slice(-200);
            sentKeysRef.current = new Set(entries);
          }
          if (addedAny) {
            persistSentReminderKeys(getSentKeys());
          }
        }

        const nextDelayMs = computeNextWebReminderDelayMs(
          list,
          now,
          leadMinutes,
          Boolean(notifState.dailyDigestEnabled),
          notifState.dailyDigestTime,
          checkUpcoming,
          checkDue,
        );
        if (nextDelayMs !== null && !disposed) {
          nextTimer = window.setTimeout(runAndScheduleWebReminders, nextDelayMs);
        }
      } finally {
        isEvaluating = false;
      }
    };

    nextTimer = window.setTimeout(runAndScheduleWebReminders, 4000);
    const unsubStore = notificationStore.subscribe(() => {
      const nextConfigKey = buildConfigKey();
      if (nextConfigKey === lastConfigKey) return;
      lastConfigKey = nextConfigKey;
      runAndScheduleWebReminders();
    });
    return () => {
      disposed = true;
      clearTimer();
      unsubStore();
    };
  }, [dispatchNotification, getSentKeys, tRef, todos]);

  const clearPersistedSentReminders = useCallback(() => {
    getSentKeys().clear();
    safeRemoveLocalStorage(SENT_REMINDERS_STORAGE_ID);
    void window.agendameaWindow?.clearSentReminders?.()?.catch(() => {
      /* ignore */
    });
  }, [getSentKeys]);

  return {
    hydrateNotificationSettings,
    dispatchNotification,
    sendTestNotification,
    clearPersistedSentReminders,
  };
}
