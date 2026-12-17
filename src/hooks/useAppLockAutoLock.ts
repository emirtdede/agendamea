import { useEffect, useRef } from 'react';

interface UseAppLockAutoLockOptions {
  enabled: boolean;
  locked: boolean;
  autoLockMinutes: number;
  lockOnMinimize: boolean;
  onLockNow: () => Promise<void> | void;
}

/**
 * Manages inactivity auto-lock (single-shot timer with zero background polling),
 * minimize/hide lock events from the native window shell, and the Ctrl+Shift+L lock hotkey.
 */
export function useAppLockAutoLock({
  enabled,
  locked,
  autoLockMinutes,
  lockOnMinimize,
  onLockNow,
}: UseAppLockAutoLockOptions): void {
  const lastActivityAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!enabled || locked || autoLockMinutes <= 0) return;
    const thresholdMs = autoLockMinutes * 60_000;
    lastActivityAtRef.current = Date.now();
    let idleTimer: number | null = null;
    let lastRearmAt = 0;

    const clearIdleTimer = () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
    };

    const scheduleIdleCheck = () => {
      clearIdleTimer();
      const elapsed = Date.now() - lastActivityAtRef.current;
      const remaining = thresholdMs - elapsed;
      if (remaining <= 0) {
        void onLockNow();
        return;
      }
      // Cap single setTimeout delay to 24 days (32-bit signed ms limit)
      idleTimer = window.setTimeout(
        () => {
          idleTimer = null;
          checkIdleNow();
        },
        Math.min(remaining + 50, 2_000_000_000),
      );
    };

    const checkIdleNow = () => {
      if (Date.now() - lastActivityAtRef.current >= thresholdMs) {
        clearIdleTimer();
        void onLockNow();
        return true;
      }
      scheduleIdleCheck();
      return false;
    };

    const bumpActivity = () => {
      const now = Date.now();
      if (now - lastActivityAtRef.current >= thresholdMs) {
        clearIdleTimer();
        void onLockNow();
        return;
      }
      lastActivityAtRef.current = now;
      if (now - lastRearmAt >= 5000) {
        lastRearmAt = now;
        scheduleIdleCheck();
      }
    };

    const bumpPointerMove = () => {
      const now = Date.now();
      if (now - lastActivityAtRef.current >= thresholdMs) {
        clearIdleTimer();
        void onLockNow();
        return;
      }
      if (now - lastActivityAtRef.current >= 5000) {
        lastActivityAtRef.current = now;
        lastRearmAt = now;
        scheduleIdleCheck();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkIdleNow();
      }
    };

    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener('pointerdown', bumpActivity, opts);
    window.addEventListener('keydown', bumpActivity, opts);
    window.addEventListener('wheel', bumpActivity, opts);
    window.addEventListener('touchstart', bumpActivity, opts);
    window.addEventListener('pointermove', bumpPointerMove, opts);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    scheduleIdleCheck();
    return () => {
      clearIdleTimer();
      window.removeEventListener('pointerdown', bumpActivity, opts);
      window.removeEventListener('keydown', bumpActivity, opts);
      window.removeEventListener('wheel', bumpActivity, opts);
      window.removeEventListener('touchstart', bumpActivity, opts);
      window.removeEventListener('pointermove', bumpPointerMove, opts);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [enabled, locked, autoLockMinutes, onLockNow]);

  useEffect(() => {
    if (!enabled || locked || !lockOnMinimize) return;
    const unsubscribe = window.agendameaWindow?.onWindowMinimizedOrHidden?.(() => {
      void onLockNow();
    });
    return () => {
      unsubscribe?.();
    };
  }, [enabled, locked, lockOnMinimize, onLockNow]);

  useEffect(() => {
    if (!enabled || locked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        void onLockNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, locked, onLockNow]);
}
