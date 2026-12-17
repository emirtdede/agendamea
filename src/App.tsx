import type React from 'react';
import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from './api/client';
import { BulkSelectionBar } from './components/BulkSelectionBar';
import { ConfirmDialogHost } from './components/ConfirmDialogHost';
import { ContextMenu } from './components/ContextMenu';
import { ExternalLinkModal } from './components/ExternalLinkModal';
import { Sidebar } from './components/Sidebar';
import type { SettingsRuntimeActions } from './components/settings/SettingsTabOutlet';
import { ToastContainer } from './components/ToastContainer';
import { TodoDetailShell } from './components/TodoDetailShell';
import { TopBar } from './components/TopBar';
import { WorkspaceMainContent } from './components/WorkspaceMainContent';
import { useAnimatedPresence } from './hooks/useAnimatedPresence';
import { useAppUpdater } from './hooks/useAppUpdater';
import { useDelayedFocus } from './hooks/useDelayedFocus';
import { useGlobalHotkeys } from './hooks/useGlobalHotkeys';
import { useNotificationCenter } from './hooks/useNotificationCenter';
import { useServerSseSync } from './hooks/useServerSseSync';
import { useThemeAndPreferences } from './hooks/useThemeAndPreferences';
import { useToast } from './hooks/useToast';
import { useTodayDate } from './hooks/useTodayDate';
import { useTodoDragReorder } from './hooks/useTodoDragReorder';
import { useTodoWorkspaceData } from './hooks/useTodoWorkspaceData';
import { useWorkspaceContextMenus } from './hooks/useWorkspaceContextMenus';
import { useWorkspaceKeyboardActions } from './hooks/useWorkspaceKeyboardActions';
import { localizeErrorMessage } from './i18n/core/errorLocalizer';
import { I18nProvider } from './i18n/I18nContext';
import type { LanguageCode } from './i18n/languages';
import { appLockStore, useAppLockSelector } from './store/appLockStore';
import { notificationStore } from './store/notificationStore';
import { preferencesStore, usePreferencesSelector } from './store/preferencesStore';
import { setStoreErrorReporter } from './store/storeErrorBus';
import { workspaceSnapshotStore } from './store/workspaceSnapshotStore';
import { useWorkspaceUiSelector, workspaceUiStore } from './store/workspaceUiStore';
import type { ActiveView, AppLockStatus, LayoutMode, SettingsTabId, Todo } from './types';
import type { ShortcutActionId } from './utils/shortcuts';
import { safeSetLocalStorage } from './utils/storage';
import { getNextZoomPreset, getPrevZoomPreset, resolveEffectiveThemeMode } from './utils/themes';
import { computeViewCounts, filterAndSortTodos } from './utils/todoLogic';

const AppLockScreen = lazy(() =>
  import('./components/AppLockScreen').then((m) => ({ default: m.AppLockScreen })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);
const WelcomeModal = lazy(() =>
  import('./components/WelcomeModal').then((m) => ({ default: m.WelcomeModal })),
);
const CloseActionModal = lazy(() =>
  import('./components/CloseActionModal').then((m) => ({ default: m.CloseActionModal })),
);
const LanguageRestartModal = lazy(() =>
  import('./components/LanguageRestartModal').then((m) => ({ default: m.LanguageRestartModal })),
);

export default function App() {
  const { language, pendingLanguage, sidebarCollapsed, langMeta, t, langRef, tRef } =
    useThemeAndPreferences();
  const [restartLangTarget, setRestartLangTarget] = useState<LanguageCode | null>(null);
  const [hasOpenedCommandPalette, setHasOpenedCommandPalette] = useState(false);

  const ui = useWorkspaceUiSelector((s) => ({
    activeView: s.activeView,
    layoutMode: s.layoutMode,
    statusFilter: s.statusFilter,
    tagFilter: s.tagFilter,
    sortBy: s.sortBy,
    searchQuery: s.searchQuery,
    searchDateFrom: s.searchDateFrom,
    searchDateTo: s.searchDateTo,
    isDateFilterOpen: s.isDateFilterOpen,
    selectedTodoId: s.selectedTodoId,
    selectedTodoIds: s.selectedTodoIds,
    clipboard: s.clipboard,
    isSettingsOpen: s.isSettingsOpen,
    settingsInitialTab: s.settingsInitialTab,
    isWelcomeOpen: s.isWelcomeOpen,
    isCommandPaletteOpen: s.isCommandPaletteOpen,
    isCloseModalOpen: s.isCloseModalOpen,
    isMobileSidebarOpen: s.isMobileSidebarOpen,
    externalLinkModal: s.externalLinkModal,
    todoContextMenu: s.todoContextMenu,
    dayContextMenu: s.dayContextMenu,
  }));
  const lockState = useAppLockSelector((s) => ({
    enabled: s.enabled,
    locked: s.locked,
    type: s.type,
    autoLockMinutes: s.autoLockMinutes,
    lockOnMinimize: s.lockOnMinimize,
    retryAfterSeconds: s.retryAfterSeconds,
  }));
  const deferredSearchQuery = useDeferredValue(ui.searchQuery);

  useEffect(() => {
    if (ui.isCommandPaletteOpen && !hasOpenedCommandPalette) {
      setHasOpenedCommandPalette(true);
    }
  }, [ui.isCommandPaletteOpen, hasOpenedCommandPalette]);

  const {
    undoToast,
    infoToast,
    showUndoToast,
    clearUndoToast,
    pauseUndoToast,
    resumeUndoToast,
    showInfoToast,
    clearInfoToast,
  } = useToast();
  const { todayStr, todayFormatted } = useTodayDate(langMeta.intlLocale);

  const quickAddRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const keyboardReorderRef = useRef<((direction: 'up' | 'down') => void) | null>(null);
  const launchViewOverriddenRef = useRef(false);
  const scheduleFocus = useDelayedFocus();

  const formatUiError = useCallback(
    (err: unknown, fallback?: string): string => {
      const dict = tRef.current;
      return localizeErrorMessage(
        err,
        fallback ?? dict.operationFailedToast,
        langRef.current,
        dict,
      );
    },
    [langRef, tRef],
  );

  useEffect(() => {
    setStoreErrorReporter((err, fallback) => {
      showInfoToast(formatUiError(err, fallback), 'error');
    });
    return () => {
      setStoreErrorReporter(null);
    };
  }, [formatUiError, showInfoToast]);

  const focusTodoFromNotification = useCallback((todoId: string) => {
    if (typeof todoId === 'string' && todoId.trim()) {
      workspaceUiStore.dismissModals();
      workspaceUiStore.setActiveView({ type: 'smart', id: 'all' });
      workspaceUiStore.setSelectedTodoId(todoId);
    }
  }, []);

  const hydrateNotifRef = useRef<
    (settings: Parameters<typeof hydrateNotificationSettings>[0]) => void
  >(() => {
    /* bound after hook init */
  });
  const clearRemindersRef = useRef<() => void>(() => {
    /* bound after hook init */
  });
  const dispatchCloudSyncRef = useRef<
    (payload: { title: string; body?: string; variant?: 'info' | 'error' }) => void
  >(() => {
    /* bound after hook init */
  });

  const stableHydrateNotif = useCallback(
    (settings: Parameters<typeof hydrateNotificationSettings>[0]) => {
      hydrateNotifRef.current(settings);
    },
    [],
  );
  const stableClearReminders = useCallback(() => {
    clearRemindersRef.current();
  }, []);
  const stableDispatchCloudSync = useCallback(
    (payload: { title: string; body?: string; variant?: 'info' | 'error' }) => {
      dispatchCloudSyncRef.current(payload);
    },
    [],
  );

  const workspace = useTodoWorkspaceData({
    tRef,
    formatUiError,
    showInfoToast,
    showUndoToast,
    clearUndoToast,
    undoToast,
    launchViewOverriddenRef,
    hydrateNotificationSettings: stableHydrateNotif,
    clearPersistedSentReminders: stableClearReminders,
    dispatchCloudSyncNotification: stableDispatchCloudSync,
  });

  const {
    hydrateNotificationSettings,
    dispatchNotification,
    sendTestNotification,
    clearPersistedSentReminders,
  } = useNotificationCenter({
    todos: workspace.todos,
    tRef,
    showInfoToast,
    onFocusTodo: focusTodoFromNotification,
  });
  hydrateNotifRef.current = hydrateNotificationSettings;
  clearRemindersRef.current = clearPersistedSentReminders;

  const dispatchUpdateNotification = useCallback(
    (payload: { title: string; body?: string }) => {
      dispatchNotification('appUpdates', payload);
    },
    [dispatchNotification],
  );
  const dispatchCloudSyncNotification = useCallback(
    (payload: { title: string; body?: string; variant?: 'info' | 'error' }) => {
      dispatchNotification('cloudSync', payload);
    },
    [dispatchNotification],
  );
  dispatchCloudSyncRef.current = dispatchCloudSyncNotification;

  const {
    handleManualCheckForUpdates,
    handleDownloadAndInstallUpdate,
    handleCancelUpdateDownload,
    handleQuitAndInstallUpdate,
  } = useAppUpdater({ tRef, showInfoToast, formatUiError, dispatchUpdateNotification });

  useServerSseSync({
    quickAddRef,
    scheduleFocus,
    launchViewOverriddenRef,
    isAppLocked: lockState.enabled && lockState.locked,
    focusTodoFromNotification,
    loadData: workspace.loadData,
  });

  const focusSidebarSearch = useCallback(() => {
    if (window.innerWidth < 768) {
      workspaceUiStore.setIsMobileSidebarOpen(true);
      scheduleFocus(() => searchInputRef.current?.focus(), 80);
      return;
    }
    if (preferencesStore.expandSidebarIfCollapsed()) {
      scheduleFocus(() => searchInputRef.current?.focus(), 80);
      return;
    }
    searchInputRef.current?.focus();
  }, [scheduleFocus]);

  const handleToggleSidebarFromTopBar = useCallback(() => {
    if (window.innerWidth < 768) {
      workspaceUiStore.setIsMobileSidebarOpen(!workspaceUiStore.getState().isMobileSidebarOpen);
      return;
    }
    preferencesStore.toggleSidebarCollapsed();
  }, []);

  const openCommandPalette = useCallback(() => {
    workspaceUiStore.setIsCommandPaletteOpen((prev) => !prev);
  }, []);

  const closeCommandPalette = useCallback(() => {
    workspaceUiStore.setIsCommandPaletteOpen(false);
  }, []);

  const handleSelectTodoFromPalette = useCallback((todo: Todo) => {
    workspaceUiStore.setIsSettingsOpen(false);
    workspaceUiStore.setActiveView(
      todo.completed ? { type: 'smart', id: 'completed' } : { type: 'smart', id: 'all' },
    );
    workspaceUiStore.setSelectedTodoId(todo.id);
  }, []);

  const handleNewTaskFromPalette = useCallback(() => {
    workspaceUiStore.setIsSettingsOpen(false);
    if (ui.activeView.type === 'smart' && ui.activeView.id === 'completed') {
      workspaceUiStore.setActiveView({ type: 'smart', id: 'all' });
    }
    scheduleFocus(() => quickAddRef.current?.focus(), 60);
  }, [scheduleFocus, ui.activeView]);

  useGlobalHotkeys({ quickAddRef, focusSidebarSearch, openCommandPalette, keyboardReorderRef });

  const categoryMap = useMemo(
    () => new Map(workspace.categories.map((c) => [c.id, c])),
    [workspace.categories],
  );
  const counts = useMemo(
    () => computeViewCounts(workspace.todos, workspace.categories, todayStr),
    [workspace.todos, workspace.categories, todayStr],
  );
  const completedTaskBehavior = usePreferencesSelector((s) => s.completedTaskBehavior, Object.is);
  const visibleTodos = useMemo(
    () =>
      filterAndSortTodos({
        todos: workspace.todos,
        activeView: ui.activeView,
        statusFilter: ui.statusFilter,
        searchQuery: deferredSearchQuery,
        sortBy: ui.sortBy,
        todayStr,
        tagFilter: ui.tagFilter,
        dateFrom: ui.searchDateFrom,
        dateTo: ui.searchDateTo,
        completedBehavior: completedTaskBehavior,
      }),
    [
      workspace.todos,
      ui.activeView,
      ui.statusFilter,
      deferredSearchQuery,
      ui.sortBy,
      todayStr,
      ui.tagFilter,
      ui.searchDateFrom,
      ui.searchDateTo,
      completedTaskBehavior,
    ],
  );

  const hasDateRangeFilter = Boolean(ui.searchDateFrom || ui.searchDateTo);
  const showDateRangeBar =
    ui.searchQuery.trim().length > 0 || ui.isDateFilterOpen || hasDateRangeFilter;

  const { activeCountInView, completedCountInView } = useMemo(() => {
    let completed = 0;
    for (const tItem of visibleTodos) {
      if (tItem.completed) completed += 1;
    }
    return {
      activeCountInView: visibleTodos.length - completed,
      completedCountInView: completed,
    };
  }, [visibleTodos]);

  const selectedTodo = useMemo(
    () => workspace.todos.find((tItem) => tItem.id === ui.selectedTodoId) ?? null,
    [workspace.todos, ui.selectedTodoId],
  );

  const isCompletedView = ui.activeView.type === 'smart' && ui.activeView.id === 'completed';
  const canDragTodos =
    !deferredSearchQuery.trim() && !ui.tagFilter && !hasDateRangeFilter && visibleTodos.length > 1;

  const dragReorder = useTodoDragReorder({
    visibleTodos,
    todosRef: workspace.todosRef,
    setTodos: workspace.setTodos,
    canDragTodos,
    sortBy: ui.sortBy,
    setSortBy: workspaceUiStore.setSortBy,
    showInfoToast,
    formatUiError,
    loadData: workspace.loadData,
  });

  keyboardReorderRef.current = (direction: 'up' | 'down') => {
    if (!canDragTodos || !ui.selectedTodoId) return;
    const idx = visibleTodos.findIndex((tItem) => tItem.id === ui.selectedTodoId);
    if (idx === -1) return;
    const neighbor = visibleTodos[direction === 'up' ? idx - 1 : idx + 1];
    if (!neighbor) return;
    dragReorder.handleDropTodo(
      ui.selectedTodoId,
      neighbor.id,
      direction === 'up' ? 'before' : 'after',
    );
  };

  const {
    loadData: workspaceLoadData,
    clearWorkspaceForLock: workspaceClearForLock,
    todosRef: workspaceTodosRef,
    handleUpdateTodo: workspaceHandleUpdateTodo,
    handleClearCompleted: workspaceHandleClearCompleted,
    handleImportBackup: workspaceHandleImportBackup,
    handleApplyRestoredBootstrap: workspaceHandleApplyRestoredBootstrap,
    handleResetAllData: workspaceHandleResetAllData,
    handleResetSettingsOnly: workspaceHandleResetSettingsOnly,
    handleRestoreTodo: workspaceHandleRestoreTodo,
    handlePermanentDeleteTodo: workspaceHandlePermanentDeleteTodo,
    handleRestoreCategory: workspaceHandleRestoreCategory,
    handlePermanentDeleteCategory: workspaceHandlePermanentDeleteCategory,
    handleEmptyTrash: workspaceHandleEmptyTrash,
    handleRestoreAllTrash: workspaceHandleRestoreAllTrash,
    handleRestoreAllTrashedTodos: workspaceHandleRestoreAllTrashedTodos,
    handleRestoreAllTrashedCategories: workspaceHandleRestoreAllTrashedCategories,
    handleUndoSoftDelete: workspaceHandleUndoSoftDelete,
    setLoadError: workspaceSetLoadError,
    handleRestoreOneDriveFromBanner: workspaceHandleRestoreOneDriveFromBanner,
  } = workspace;

  const handleLockAppNow = useCallback(async () => {
    const cur = appLockStore.getState();
    if (!cur.enabled || cur.locked) return;
    workspaceUiStore.dismissModals();
    workspaceUiStore.setSelectedTodoId(null);
    workspaceUiStore.clearClipboard();
    workspaceClearForLock();
    appLockStore.setLockedLocal(true);
    try {
      const status = await api.lockAppNow();
      appLockStore.applyStatus(status);
    } catch {
      // Already locked locally
    }
  }, [workspaceClearForLock]);

  const handleAppUnlocked = useCallback(
    (status: AppLockStatus) => {
      appLockStore.applyStatus(status);
      void workspaceLoadData(false);
    },
    [workspaceLoadData],
  );

  // Auto-lock on user inactivity (single-shot timer, zero background polling)
  const lastActivityAtRef = useRef<number>(Date.now());
  useEffect(() => {
    if (!lockState.enabled || lockState.locked || lockState.autoLockMinutes <= 0) return;
    const thresholdMs = lockState.autoLockMinutes * 60_000;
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
        void handleLockAppNow();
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
        void handleLockAppNow();
        return true;
      }
      scheduleIdleCheck();
      return false;
    };

    const bumpActivity = () => {
      const now = Date.now();
      if (now - lastActivityAtRef.current >= thresholdMs) {
        clearIdleTimer();
        void handleLockAppNow();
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
        void handleLockAppNow();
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
  }, [lockState.enabled, lockState.locked, lockState.autoLockMinutes, handleLockAppNow]);

  useEffect(() => {
    if (!lockState.enabled || lockState.locked || !lockState.lockOnMinimize) return;
    const unsubscribe = window.agendameaWindow?.onWindowMinimizedOrHidden?.(() => {
      void handleLockAppNow();
    });
    return () => {
      unsubscribe?.();
    };
  }, [lockState.enabled, lockState.locked, lockState.lockOnMinimize, handleLockAppNow]);

  useEffect(() => {
    if (!lockState.enabled || lockState.locked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        void handleLockAppNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lockState.enabled, lockState.locked, handleLockAppNow]);

  const handleToggleTodoComplete = useCallback(
    (id: string, completed: boolean) => {
      const target = workspaceTodosRef.current.find((item) => item.id === id);
      const wasCompleted = Boolean(target?.completed);
      void workspaceHandleUpdateTodo(id, { completed }).then((ok) => {
        if (!ok || !target) return;
        if (completed && !wasCompleted) {
          dispatchNotification('taskCompleted', {
            title: tRef.current.markCompletedDone,
            body: target.title,
            todoId: target.id,
          });
        } else if (!completed) {
          notificationStore.removeInboxItemsForTodo(target.id, 'taskCompleted');
        }
      });
    },
    [dispatchNotification, workspaceTodosRef, workspaceHandleUpdateTodo, tRef],
  );

  const handleSelectTodo = useCallback(
    (id: string, event?: React.MouseEvent) => {
      if (event && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        workspaceUiStore.toggleTodoInSelection(id);
        return;
      }
      if (event?.shiftKey) {
        event.preventDefault();
        workspaceUiStore.selectTodoRange(
          visibleTodos.map((td) => td.id),
          id,
        );
        return;
      }
      workspaceUiStore.clearMultiSelection();
      workspaceUiStore.patchState({ selectionAnchorId: id });
      workspaceUiStore.setSelectedTodoId((prev) => (prev === id ? null : id));
    },
    [visibleTodos],
  );

  const handleToggleTodoImportant = useCallback(
    (id: string, important: boolean) => {
      void workspaceHandleUpdateTodo(id, { important });
    },
    [workspaceHandleUpdateTodo],
  );
  const handleToggleTodoPin = useCallback(
    (id: string, pinned: boolean) => {
      void workspaceHandleUpdateTodo(id, { pinned });
    },
    [workspaceHandleUpdateTodo],
  );
  const handleOpenTodoContextMenu = useCallback((e: React.MouseEvent, todo: Todo) => {
    workspaceUiStore.setDayContextMenu(null);
    workspaceUiStore.setTodoContextMenu({ x: e.clientX, y: e.clientY, todo });
  }, []);
  const handleOpenDayContextMenu = useCallback((e: React.MouseEvent, dateStr: string) => {
    workspaceUiStore.setTodoContextMenu(null);
    workspaceUiStore.setDayContextMenu({ x: e.clientX, y: e.clientY, dateStr });
  }, []);
  const handleSearchChange = useCallback((value: string) => {
    workspaceUiStore.setSearchQuery(value);
  }, []);
  const handleTagClick = useCallback((tag: string) => {
    workspaceUiStore.setTagFilter((prev) =>
      prev && prev.toLowerCase() === tag.toLowerCase() ? null : tag,
    );
  }, []);

  const handleCloseModalSelectAction = useCallback(
    async (action: 'tray' | 'quit', rememberChoice: boolean) => {
      workspaceUiStore.setIsCloseModalOpen(false);
      if (rememberChoice) {
        if (appLockStore.getState().locked) {
          await window.agendameaWindow?.setCloseBehavior?.(action);
        } else {
          await preferencesStore.setCloseBehavior(action);
        }
      }
      await window.agendameaWindow?.performCloseAction?.(action);
    },
    [],
  );

  const handleCompleteWelcome = useCallback(
    (openSettingsTarget?: boolean | SettingsTabId) => {
      workspaceUiStore.setIsWelcomeOpen(false);
      safeSetLocalStorage('agendamea-onboarding-completed', 'true');
      void api.updateSettings({ onboardingCompleted: true }).catch(() => {
        /* ignore offline persist failure */
      });
      if (openSettingsTarget) {
        workspaceUiStore.openSettings(
          typeof openSettingsTarget === 'string' ? openSettingsTarget : 'data',
        );
      } else {
        scheduleFocus(() => quickAddRef.current?.focus(), 60);
      }
    },
    [scheduleFocus],
  );

  const smartViewTitles = useMemo<Record<string, string>>(
    () => ({
      all: t.allTasks,
      today: t.today,
      important: t.important,
      completed: t.completed,
    }),
    [t.allTasks, t.today, t.important, t.completed],
  );
  const activeCategory =
    ui.activeView.type === 'category' ? categoryMap.get(ui.activeView.id) : undefined;
  const viewTitle =
    ui.activeView.type === 'smart'
      ? smartViewTitles[ui.activeView.id]
      : (activeCategory?.name ?? t.categories);

  const selectedTodoIdSet = useMemo(() => new Set(ui.selectedTodoIds), [ui.selectedTodoIds]);
  const cutTodoIdSet = useMemo(
    () => new Set(ui.clipboard?.mode === 'cut' ? ui.clipboard.todoIds : []),
    [ui.clipboard],
  );
  const selectedTodosForContext = useMemo(
    () =>
      ui.selectedTodoIds.length > 0
        ? workspace.todos.filter((td) => selectedTodoIdSet.has(td.id))
        : [],
    [workspace.todos, ui.selectedTodoIds.length, selectedTodoIdSet],
  );

  useEffect(() => {
    if (ui.selectedTodoIds.length === 0) return;
    const visibleIdSet = new Set(visibleTodos.map((td) => td.id));
    const pruned = ui.selectedTodoIds.filter((id) => visibleIdSet.has(id));
    if (pruned.length !== ui.selectedTodoIds.length) {
      workspaceUiStore.setSelectedTodoIds(pruned);
    }
  }, [visibleTodos, ui.selectedTodoIds]);

  const keyboardActions = useWorkspaceKeyboardActions({
    visibleTodos,
    allTodosRef: workspaceTodosRef,
    activeView: ui.activeView,
    todayStr,
    selectedTodoId: ui.selectedTodoId,
    selectedTodoIds: ui.selectedTodoIds,
    tRef,
    hasActiveUndo: Boolean(undoToast),
    onUndoSoftDelete: workspaceHandleUndoSoftDelete,
    onAddTodo: workspace.handleAddTodo,
    onUpdateTodo: workspaceHandleUpdateTodo,
    onToggleComplete: handleToggleTodoComplete,
    onDeleteTodo: workspace.handleDeleteTodo,
    onDeleteTodosBulk: workspace.handleDeleteTodosBulk,
    onShowInfoToast: showInfoToast,
  });

  const { todoContextMenuItems, dayContextMenuItems } = useWorkspaceContextMenus({
    todoContextMenu: ui.todoContextMenu,
    dayContextMenu: ui.dayContextMenu,
    activeView: ui.activeView,
    todayStr,
    intlLocale: langMeta.intlLocale,
    t,
    tRef,
    onSelectTodoId: workspaceUiStore.setSelectedTodoId,
    onToggleTodoComplete: handleToggleTodoComplete,
    onToggleTodoPin: handleToggleTodoPin,
    onToggleTodoImportant: handleToggleTodoImportant,
    onUpdateTodo: workspaceHandleUpdateTodo,
    onDeleteTodo: workspace.handleDeleteTodo,
    onDeleteTodosBulk: workspace.handleDeleteTodosBulk,
    onCopyTodos: keyboardActions.copyTodos,
    onCutTodos: keyboardActions.cutTodos,
    onPasteTodos: keyboardActions.pasteTodos,
    onDuplicateTodos: keyboardActions.duplicateTodos,
    hasClipboard: Boolean(ui.clipboard && ui.clipboard.snapshots.length > 0),
    selectedTodosForContext,
    onAddTodo: workspace.handleAddTodo,
    onShowInfoToast: showInfoToast,
  });

  useEffect(() => {
    workspaceSnapshotStore.syncCounts(workspace.todos.length, counts.smart.completed);
  }, [workspace.todos.length, counts.smart.completed]);

  useEffect(() => {
    workspaceSnapshotStore.syncTrash(workspace.trashedCategories, workspace.trashedTodos);
  }, [workspace.trashedCategories, workspace.trashedTodos]);

  const handleWindowNotify = useCallback(
    (msg: string) => showInfoToast(msg, 'info'),
    [showInfoToast],
  );

  // Real executable shortcut runner for ShortcutsSettingsTab "Çalıştır" button
  const handleExecuteShortcutAction = useCallback(
    (actionId: ShortcutActionId | string) => {
      switch (actionId) {
        case 'commandPalette':
          workspaceUiStore.closeSettings();
          workspaceUiStore.setIsCommandPaletteOpen(true);
          break;
        case 'newTask':
          workspaceUiStore.closeSettings();
          scheduleFocus(() => quickAddRef.current?.focus(), 60);
          break;
        case 'search':
          workspaceUiStore.closeSettings();
          focusSidebarSearch();
          break;
        case 'toggleSidebar':
          handleToggleSidebarFromTopBar();
          break;
        case 'navBack':
          workspaceUiStore.goBack();
          break;
        case 'navForward':
          workspaceUiStore.goForward();
          break;
        case 'openSettings':
          workspaceUiStore.openSettings('appearance');
          break;
        case 'openNotifications':
          workspaceUiStore.closeSettings();
          workspaceUiStore.setIsNotificationsOpen(true);
          break;
        case 'toggleThemeMode': {
          const cur = resolveEffectiveThemeMode(preferencesStore.getState().themeMode);
          preferencesStore.setThemeMode(cur === 'dark' ? 'light' : 'dark');
          break;
        }
        case 'viewList':
          workspaceUiStore.closeSettings();
          workspaceUiStore.setLayoutMode('list');
          break;
        case 'viewKanban':
          workspaceUiStore.closeSettings();
          workspaceUiStore.setLayoutMode('kanban');
          break;
        case 'viewCalendar':
          workspaceUiStore.closeSettings();
          workspaceUiStore.setLayoutMode('calendar');
          break;
        case 'zoomIn':
          preferencesStore.setZoomPercent(
            getNextZoomPreset(preferencesStore.getState().zoomPercent),
          );
          break;
        case 'zoomOut':
          preferencesStore.setZoomPercent(
            getPrevZoomPreset(preferencesStore.getState().zoomPercent),
          );
          break;
        case 'zoomReset':
          preferencesStore.setZoomPercent(100);
          break;
        case 'toggleHighContrast':
          preferencesStore.setHighContrast(!preferencesStore.getState().highContrast);
          break;
        case 'chordAll':
          workspaceUiStore.selectView({ type: 'smart', id: 'all' });
          break;
        case 'chordToday':
          workspaceUiStore.selectView({ type: 'smart', id: 'today' });
          break;
        case 'chordImportant':
          workspaceUiStore.selectView({ type: 'smart', id: 'important' });
          break;
        case 'chordCompleted':
          workspaceUiStore.selectView({ type: 'smart', id: 'completed' });
          break;
        case 'chordSettings':
          workspaceUiStore.openSettings('appearance');
          break;
        case 'chordShortcuts':
          workspaceUiStore.openSettings('shortcuts');
          break;
        case 'chordData':
          workspaceUiStore.openSettings('data');
          break;
        case 'chordTrash':
          workspaceUiStore.openSettings('trash');
          break;
        case 'reorderUp':
          workspaceUiStore.closeSettings();
          keyboardReorderRef.current?.('up');
          break;
        case 'reorderDown':
          workspaceUiStore.closeSettings();
          keyboardReorderRef.current?.('down');
          break;
        default:
          break;
      }
    },
    [focusSidebarSearch, handleToggleSidebarFromTopBar, scheduleFocus],
  );

  const settingsRuntimeActions = useMemo<SettingsRuntimeActions>(
    () => ({
      onLockAppNow: () => {
        void handleLockAppNow();
      },
      onNotifyInfo: handleWindowNotify,
      onSendTestNotification: sendTestNotification,
      onNotifyCloudSync: dispatchCloudSyncNotification,
      onCheckForUpdates: handleManualCheckForUpdates,
      onDownloadAndInstall: handleDownloadAndInstallUpdate,
      onCancelUpdateDownload: handleCancelUpdateDownload,
      onQuitAndInstallUpdate: handleQuitAndInstallUpdate,
      onClearAllCompleted: () => workspaceHandleClearCompleted(null),
      onImportBackup: workspaceHandleImportBackup,
      onApplyRestoredBootstrap: workspaceHandleApplyRestoredBootstrap,
      onResetAllData: workspaceHandleResetAllData,
      onResetSettingsOnly: workspaceHandleResetSettingsOnly,
      onRestoreTodo: workspaceHandleRestoreTodo,
      onPermanentDeleteTodo: workspaceHandlePermanentDeleteTodo,
      onRestoreCategory: workspaceHandleRestoreCategory,
      onPermanentDeleteCategory: workspaceHandlePermanentDeleteCategory,
      onEmptyTrash: workspaceHandleEmptyTrash,
      onRestoreAllTrash: workspaceHandleRestoreAllTrash,
      onRestoreAllTrashedTodos: workspaceHandleRestoreAllTrashedTodos,
      onRestoreAllTrashedCategories: workspaceHandleRestoreAllTrashedCategories,
      onExecuteShortcutAction: handleExecuteShortcutAction,
      onOpenGithubModal: () => workspaceUiStore.setExternalLinkModal('github'),
      onOpenSponsorModal: () => workspaceUiStore.setExternalLinkModal('sponsor'),
    }),
    [
      handleLockAppNow,
      handleWindowNotify,
      sendTestNotification,
      dispatchCloudSyncNotification,
      handleManualCheckForUpdates,
      handleDownloadAndInstallUpdate,
      handleCancelUpdateDownload,
      handleQuitAndInstallUpdate,
      workspaceHandleClearCompleted,
      workspaceHandleImportBackup,
      workspaceHandleApplyRestoredBootstrap,
      workspaceHandleResetAllData,
      workspaceHandleResetSettingsOnly,
      workspaceHandleRestoreTodo,
      workspaceHandlePermanentDeleteTodo,
      workspaceHandleRestoreCategory,
      workspaceHandlePermanentDeleteCategory,
      workspaceHandleEmptyTrash,
      workspaceHandleRestoreAllTrash,
      workspaceHandleRestoreAllTrashedTodos,
      workspaceHandleRestoreAllTrashedCategories,
      handleExecuteShortcutAction,
    ],
  );

  const handleOpenCommandPaletteModal = useCallback(() => {
    workspaceUiStore.setIsCommandPaletteOpen(true);
  }, []);
  const handleNewTaskInView = useCallback(
    (view: ActiveView) => {
      workspaceUiStore.selectView(view);
      scheduleFocus(() => quickAddRef.current?.focus(), 40);
    },
    [scheduleFocus],
  );
  const handleClearAllCompletedGlobal = useCallback(() => {
    void workspaceHandleClearCompleted(null);
  }, [workspaceHandleClearCompleted]);
  const handleSelectLayoutFromPalette = useCallback((mode: LayoutMode) => {
    workspaceUiStore.setIsSettingsOpen(false);
    workspaceUiStore.setLayoutMode(mode);
  }, []);
  const handleOpenSettings = useCallback(() => {
    workspaceUiStore.openSettings('appearance');
  }, []);
  const handleOpenNotificationSettings = useCallback(() => {
    workspaceUiStore.openSettings('notifications');
  }, []);
  const handleOpenGithubModal = useCallback(() => {
    workspaceUiStore.setExternalLinkModal('github');
  }, []);
  const handleOpenSponsorModal = useCallback(() => {
    workspaceUiStore.setExternalLinkModal('sponsor');
  }, []);
  const handleCloseExternalModal = useCallback(() => {
    workspaceUiStore.setExternalLinkModal(null);
  }, []);
  const handleCloseMobileSidebar = useCallback(() => {
    workspaceUiStore.setIsMobileSidebarOpen(false);
  }, []);
  const handleOpenWelcomeGuide = useCallback(() => {
    workspaceUiStore.setIsSettingsOpen(false);
    workspaceUiStore.setIsWelcomeOpen(true);
  }, []);
  const handleRetryLoad = useCallback(() => {
    void workspaceLoadData();
  }, [workspaceLoadData]);
  const handleDismissLoadError = useCallback(() => {
    workspaceSetLoadError(null);
  }, [workspaceSetLoadError]);
  const handleClearCompletedView = useCallback(() => {
    void workspaceHandleClearCompleted();
  }, [workspaceHandleClearCompleted]);
  const handleRestoreOneDriveBanner = useCallback(() => {
    void workspaceHandleRestoreOneDriveFromBanner();
  }, [workspaceHandleRestoreOneDriveFromBanner]);
  const handleCloseDetailPanel = useCallback(() => {
    workspaceUiStore.setSelectedTodoId(null);
  }, []);
  const handleCloseTodoContextMenu = useCallback(() => {
    workspaceUiStore.setTodoContextMenu(null);
  }, []);
  const handleCloseDayContextMenu = useCallback(() => {
    workspaceUiStore.setDayContextMenu(null);
  }, []);
  const handleUndoToastAction = useCallback(() => {
    void workspaceHandleUndoSoftDelete();
  }, [workspaceHandleUndoSoftDelete]);
  const handleCloseModalCancel = useCallback(() => {
    workspaceUiStore.setIsCloseModalOpen(false);
  }, []);
  const handleCloseModalSelectActionSync = useCallback(
    (action: 'tray' | 'quit', remember: boolean) => {
      void handleCloseModalSelectAction(action, remember);
    },
    [handleCloseModalSelectAction],
  );

  const handleRequestLanguageChange = useCallback(
    (nextLang: LanguageCode) => {
      if (nextLang === language) {
        if (pendingLanguage) {
          void preferencesStore.saveLanguageForNextLaunch(language);
        }
        return;
      }
      setRestartLangTarget(nextLang);
    },
    [language, pendingLanguage],
  );

  const triggerAppRestart = useCallback(async () => {
    if (typeof window !== 'undefined' && window.agendameaWindow?.relaunch) {
      await window.agendameaWindow.relaunch();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, []);

  const handleConfirmLanguageRestartNow = useCallback(async () => {
    if (!restartLangTarget) return;
    const target = restartLangTarget;
    const saved = await preferencesStore.saveLanguageForNextLaunch(target);
    if (!saved) return;
    setRestartLangTarget(null);
    await triggerAppRestart();
  }, [restartLangTarget, triggerAppRestart]);

  const handleDeferLanguageRestart = useCallback(async () => {
    if (!restartLangTarget) return;
    const target = restartLangTarget;
    const saved = await preferencesStore.saveLanguageForNextLaunch(target);
    if (!saved) return;
    setRestartLangTarget(null);
  }, [restartLangTarget]);

  const handleCancelLanguageRestart = useCallback(() => {
    setRestartLangTarget(null);
  }, []);

  const handleLockNowSync = useCallback(() => {
    void handleLockAppNow();
  }, [handleLockAppNow]);

  const settingsPresence = useAnimatedPresence(ui.isSettingsOpen, 175);
  const restartLangPresence = useAnimatedPresence(restartLangTarget, 175);
  const welcomeOpen = ui.isWelcomeOpen && !workspace.oneDrivePrompt && !ui.isSettingsOpen;
  const welcomePresence = useAnimatedPresence(welcomeOpen, 175);
  const closeModalPresence = useAnimatedPresence(ui.isCloseModalOpen, 175);

  // Memoized callbacks so BulkSelectionBar's React.memo boundary is never invalidated on render
  const {
    copyTodos: kbCopyTodos,
    cutTodos: kbCutTodos,
    duplicateTodos: kbDuplicateTodos,
    deleteSelected: kbDeleteSelected,
  } = keyboardActions;
  const handleBulkCopy = useCallback(() => {
    kbCopyTodos();
  }, [kbCopyTodos]);
  const handleBulkCut = useCallback(() => {
    kbCutTodos();
  }, [kbCutTodos]);
  const handleBulkDuplicate = useCallback(() => {
    void kbDuplicateTodos();
  }, [kbDuplicateTodos]);
  const handleBulkDelete = useCallback(() => {
    void kbDeleteSelected();
  }, [kbDeleteSelected]);

  return (
    <I18nProvider
      lang={language}
      pendingLanguage={pendingLanguage}
      onChangeLanguage={handleRequestLanguageChange}
      onRestartApp={triggerAppRestart}
    >
      {lockState.enabled && lockState.locked ? (
        <Suspense fallback={null}>
          <AppLockScreen
            lockType={lockState.type}
            initialRetryAfterSeconds={lockState.retryAfterSeconds}
            onUnlocked={handleAppUnlocked}
          />
        </Suspense>
      ) : (
        <div
          data-gradient-canvas="true"
          className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]"
        >
          {/* Unified Full-Width Antigravity-Inspired Top Bar */}
          <TopBar
            viewTitle={viewTitle}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={handleToggleSidebarFromTopBar}
            onOpenSettings={handleOpenSettings}
            onOpenNotificationSettings={handleOpenNotificationSettings}
            onOpenGithubModal={handleOpenGithubModal}
            onOpenSponsorModal={handleOpenSponsorModal}
            onFocusTodo={focusTodoFromNotification}
            appLockEnabled={lockState.enabled}
            onLockAppNow={handleLockNowSync}
            onNotify={handleWindowNotify}
          />

          {/* Straight-Corner Workspace Shell (Left Sidebar + Sharp 90-degree Main Content) */}
          <div
            data-workspace-shell="true"
            className="relative flex min-h-0 flex-1 w-full overflow-hidden"
          >
            <Sidebar
              activeView={ui.activeView}
              onSelectView={workspaceUiStore.selectView}
              categories={workspace.categories}
              counts={counts}
              isCollapsed={sidebarCollapsed}
              onToggleCollapse={preferencesStore.toggleSidebarCollapsed}
              searchQuery={ui.searchQuery}
              onSearchChange={handleSearchChange}
              searchInputRef={searchInputRef}
              onOpenCommandPalette={handleOpenCommandPaletteModal}
              isSettingsOpen={ui.isSettingsOpen}
              onNewTaskInView={handleNewTaskInView}
              onClearAllCompleted={handleClearAllCompletedGlobal}
              onNotifyInfo={handleWindowNotify}
              onCreateCategory={workspace.handleCreateCategory}
              onUpdateCategory={workspace.handleUpdateCategory}
              onTogglePinCategory={workspace.handleTogglePinCategory}
              onDeleteCategory={workspace.handleDeleteCategory}
              onReorderCategories={workspace.handleReorderCategories}
              isOpenMobile={ui.isMobileSidebarOpen}
              onCloseMobile={handleCloseMobileSidebar}
            />

            <div
              data-workspace-main="true"
              className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-none"
            >
              <WorkspaceMainContent
                ui={ui}
                activeCategory={activeCategory}
                categories={workspace.categories}
                categoryMap={categoryMap}
                visibleTodos={visibleTodos}
                viewTitle={viewTitle}
                todayStr={todayStr}
                todayFormatted={todayFormatted}
                activeCountInView={activeCountInView}
                completedCountInView={completedCountInView}
                isCompletedView={isCompletedView}
                hasDateRangeFilter={hasDateRangeFilter}
                showDateRangeBar={showDateRangeBar}
                canDragTodos={canDragTodos}
                isLoading={workspace.isLoading}
                loadError={workspace.loadError}
                oneDrivePrompt={workspace.oneDrivePrompt}
                isRestoringOneDrivePrompt={workspace.isRestoringOneDrivePrompt}
                quickAddRef={quickAddRef}
                draggedTodoId={dragReorder.draggedTodoId}
                todoDropTarget={dragReorder.todoDropTarget}
                onRetryLoad={handleRetryLoad}
                onDismissLoadError={handleDismissLoadError}
                onAddTodo={workspace.handleAddTodo}
                onClearCompleted={handleClearCompletedView}
                onRestoreOneDrive={handleRestoreOneDriveBanner}
                onDismissOneDrive={workspace.handleDismissOneDriveBanner}
                onOpenOneDriveFolder={workspace.handleOpenOneDriveFolderFromBanner}
                onSelectTodo={handleSelectTodo}
                selectedTodoIds={selectedTodoIdSet}
                cutTodoIds={cutTodoIdSet}
                onToggleComplete={handleToggleTodoComplete}
                onToggleImportant={handleToggleTodoImportant}
                onTogglePin={handleToggleTodoPin}
                onUpdateTodo={workspaceHandleUpdateTodo}
                onDeleteTodo={workspace.handleDeleteTodo}
                onTagClick={handleTagClick}
                onTodoContextMenu={handleOpenTodoContextMenu}
                onDayContextMenu={handleOpenDayContextMenu}
                onOpenCommandPalette={handleOpenCommandPaletteModal}
                onOpenSettings={handleOpenSettings}
                onTodoDragStart={dragReorder.handleTodoDragStart}
                onTodoDragOver={dragReorder.handleTodoDragOver}
                onTodoDragLeave={dragReorder.handleTodoDragLeave}
                onTodoDrop={dragReorder.handleTodoDrop}
                onTodoDragEnd={dragReorder.handleTodoDragEnd}
              />
            </div>

            <TodoDetailShell
              todo={selectedTodo}
              hidden={false}
              categories={workspace.categories}
              todayStr={todayStr}
              onClose={handleCloseDetailPanel}
              onUpdate={workspaceHandleUpdateTodo}
              onToggleComplete={handleToggleTodoComplete}
              onDelete={workspace.handleDeleteTodo}
              onAddSubtask={workspace.handleAddSubtask}
              onToggleSubtask={workspace.handleToggleSubtask}
              onRenameSubtask={workspace.handleRenameSubtask}
              onDeleteSubtask={workspace.handleDeleteSubtask}
            />

            <BulkSelectionBar
              selectedCount={keyboardActions.activeSelectionCount}
              totalVisibleCount={visibleTodos.length}
              allSelectedCompleted={keyboardActions.allSelectedCompleted}
              categories={workspace.categories}
              onSelectAll={keyboardActions.selectAllVisible}
              onToggleCompleteAll={keyboardActions.toggleCompleteSelected}
              onTogglePinAll={keyboardActions.togglePinSelected}
              onToggleImportantAll={keyboardActions.toggleImportantSelected}
              onMoveToCategory={keyboardActions.moveSelectedToCategory}
              onCopy={handleBulkCopy}
              onCut={handleBulkCut}
              onDuplicate={handleBulkDuplicate}
              onDelete={handleBulkDelete}
              onClearSelection={workspaceUiStore.clearMultiSelection}
            />

            {ui.todoContextMenu && (
              <ContextMenu
                testId="todo-context-menu"
                x={ui.todoContextMenu.x}
                y={ui.todoContextMenu.y}
                onClose={handleCloseTodoContextMenu}
                items={todoContextMenuItems}
              />
            )}

            {ui.dayContextMenu && (
              <ContextMenu
                testId="calendar-day-context-menu"
                x={ui.dayContextMenu.x}
                y={ui.dayContextMenu.y}
                onClose={handleCloseDayContextMenu}
                items={dayContextMenuItems}
              />
            )}
          </div>

          {/* Settings as Centered Overlay Popup Modal */}
          {settingsPresence.shouldRender && (
            <Suspense fallback={null}>
              <SettingsModal
                onClose={workspaceUiStore.closeSettings}
                initialTab={ui.settingsInitialTab}
                onOpenWelcomeGuide={handleOpenWelcomeGuide}
                actions={settingsRuntimeActions}
                isClosing={settingsPresence.isClosing}
              />
            </Suspense>
          )}

          {/* GitHub & Sponsor Confirmation Popups */}
          <ExternalLinkModal variant={ui.externalLinkModal} onClose={handleCloseExternalModal} />

          {restartLangPresence.shouldRender && restartLangPresence.retainedValue && (
            <Suspense fallback={null}>
              <LanguageRestartModal
                targetLanguage={restartLangPresence.retainedValue}
                isClosing={restartLangPresence.isClosing}
                onRestartNow={handleConfirmLanguageRestartNow}
                onLater={handleDeferLanguageRestart}
                onCancel={handleCancelLanguageRestart}
              />
            </Suspense>
          )}

          {welcomePresence.shouldRender && (
            <Suspense fallback={null}>
              <WelcomeModal
                onComplete={handleCompleteWelcome}
                isClosing={welcomePresence.isClosing}
              />
            </Suspense>
          )}

          {hasOpenedCommandPalette && (
            <Suspense fallback={null}>
              <CommandPalette
                open={ui.isCommandPaletteOpen}
                onClose={closeCommandPalette}
                todos={workspace.todos}
                categories={workspace.categories}
                counts={counts}
                onNewTask={handleNewTaskFromPalette}
                onSelectView={workspaceUiStore.selectView}
                onSelectLayout={handleSelectLayoutFromPalette}
                onSelectTodo={handleSelectTodoFromPalette}
                onOpenSettings={workspaceUiStore.openSettings}
                onOpenWelcomeWizard={handleOpenWelcomeGuide}
                appLockEnabled={lockState.enabled}
                onLockAppNow={handleLockNowSync}
              />
            </Suspense>
          )}

          {/* Render toasts outside data-workspace-shell so modal blur/recession never hides settings toasts */}
          <ToastContainer
            undoToast={undoToast}
            infoToast={infoToast}
            liftForBulkBar={ui.selectedTodoIds.length > 0 && !ui.isSettingsOpen}
            onUndo={handleUndoToastAction}
            onClearUndo={clearUndoToast}
            onPauseUndo={pauseUndoToast}
            onResumeUndo={resumeUndoToast}
            onClearInfo={clearInfoToast}
          />
        </div>
      )}

      {closeModalPresence.shouldRender && (
        <Suspense fallback={null}>
          <CloseActionModal
            isClosing={closeModalPresence.isClosing}
            onSelectAction={handleCloseModalSelectActionSync}
            onCancel={handleCloseModalCancel}
          />
        </Suspense>
      )}
      <ConfirmDialogHost />
    </I18nProvider>
  );
}
