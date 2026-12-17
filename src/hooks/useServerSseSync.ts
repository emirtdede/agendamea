import { type RefObject, useEffect } from 'react';
import { subscribeServerEvents } from '../api/eventStream';
import { appLockStore } from '../store/appLockStore';
import { workspaceUiStore } from '../store/workspaceUiStore';

interface UseServerSseSyncOptions {
  quickAddRef: RefObject<HTMLInputElement | null>;
  launchViewOverriddenRef?: { current: boolean };
  isAppLocked?: boolean;
  scheduleFocus: (fn: () => void, delayMs: number) => void;
  focusTodoFromNotification: (todoId: string) => void;
  loadData: (silent?: boolean, fromExternalSse?: boolean) => Promise<void>;
}

/**
 * Bridges Electron IPC window events, shared backend SSE change streams,
 * and Windows Jump List launch query parameters.
 */
export function useServerSseSync({
  quickAddRef,
  launchViewOverriddenRef,
  isAppLocked = false,
  scheduleFocus,
  focusTodoFromNotification,
  loadData,
}: UseServerSseSyncOptions): void {
  useEffect(() => {
    const unsubClose = window.agendameaWindow?.onCloseRequested?.(() => {
      workspaceUiStore.setIsCloseModalOpen(true);
    });
    const unsubQuickAdd = window.agendameaWindow?.onFocusQuickAdd?.(() => {
      if (appLockStore.getState().locked) return;
      workspaceUiStore.dismissModals();
      scheduleFocus(() => quickAddRef.current?.focus(), 60);
    });
    const unsubNavView = window.agendameaWindow?.onNavigateSmartView?.((viewId) => {
      if (appLockStore.getState().locked) return;
      if (viewId === 'today' || viewId === 'important' || viewId === 'all') {
        if (launchViewOverriddenRef) launchViewOverriddenRef.current = true;
        workspaceUiStore.dismissModals();
        workspaceUiStore.setActiveView({ type: 'smart', id: viewId });
      }
    });
    const unsubFocusTodo = window.agendameaWindow?.onFocusTodo?.((todoId) => {
      if (appLockStore.getState().locked) return;
      focusTodoFromNotification(todoId);
    });

    return () => {
      if (typeof unsubClose === 'function') unsubClose();
      if (typeof unsubQuickAdd === 'function') unsubQuickAdd();
      if (typeof unsubNavView === 'function') unsubNavView();
      if (typeof unsubFocusTodo === 'function') unsubFocusTodo();
    };
  }, [focusTodoFromNotification, launchViewOverriddenRef, quickAddRef, scheduleFocus]);

  // Drain any queued OS intent (Jump List / Toast / Hotkey) strictly while unlocked so intents
  // arriving before unlock are preserved in Rust and executed cleanly right after unlock.
  useEffect(() => {
    if (isAppLocked || appLockStore.getState().locked) return;
    let cancelled = false;
    void window.agendameaWindow
      ?.takePendingIntent?.()
      ?.then((intent) => {
        if (cancelled || !intent || appLockStore.getState().locked) return;
        if (intent.kind === 'focusQuickAdd') {
          workspaceUiStore.dismissModals();
          scheduleFocus(() => quickAddRef.current?.focus(), 80);
        } else if (
          intent.kind === 'navigateSmartView' &&
          (intent.view === 'today' || intent.view === 'important' || intent.view === 'all')
        ) {
          if (launchViewOverriddenRef) launchViewOverriddenRef.current = true;
          workspaceUiStore.dismissModals();
          workspaceUiStore.setActiveView({ type: 'smart', id: intent.view });
        } else if (intent.kind === 'focusTodo' && intent.todoId) {
          focusTodoFromNotification(intent.todoId);
        }
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, [isAppLocked, focusTodoFromNotification, launchViewOverriddenRef, quickAddRef, scheduleFocus]);

  useEffect(() => {
    if (isAppLocked) return;
    let refreshTimer: number | null = null;
    const unsub = subscribeServerEvents((parsed) => {
      if (appLockStore.getState().locked) return;
      if (parsed?.type && parsed.type !== 'changed') {
        return;
      }
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void loadData(true, true);
      }, 120);
    });
    return () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      unsub();
    };
  }, [isAppLocked, loadData]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const viewParam = params.get('view');
      const actionParam = params.get('action');

      if (
        viewParam === 'today' ||
        viewParam === 'important' ||
        viewParam === 'completed' ||
        viewParam === 'all'
      ) {
        if (launchViewOverriddenRef) launchViewOverriddenRef.current = true;
        workspaceUiStore.setActiveView({ type: 'smart', id: viewParam });
      }
      if (actionParam === 'new') {
        scheduleFocus(() => quickAddRef.current?.focus(), 120);
      }
      if (viewParam || actionParam) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore invalid URL environments
    }
  }, [launchViewOverriddenRef, quickAddRef, scheduleFocus]);
}
