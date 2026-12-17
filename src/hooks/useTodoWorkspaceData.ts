import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { AppLockRequiredError, api } from '../api/client';
import type { UiDictionary } from '../i18n/translations';
import { appLockStore } from '../store/appLockStore';
import { confirmDialogStore } from '../store/confirmDialogStore';
import { notificationStore } from '../store/notificationStore';
import { preferencesStore } from '../store/preferencesStore';
import { shortcutStore } from '../store/shortcutStore';
import { updaterStore } from '../store/updaterStore';
import { workspaceUiStore } from '../store/workspaceUiStore';
import type {
  BootstrapPayload,
  Category,
  OneDriveStatus,
  Priority,
  Todo,
  TodoPatch,
} from '../types';
import { safeSetLocalStorage } from '../utils/storage';
import { sortCategoriesWithPin } from '../utils/todoLogic';
import { useCategoryAndSubtaskActions } from './useCategoryAndSubtaskActions';

interface UseTodoWorkspaceDataOptions {
  tRef: RefObject<UiDictionary>;
  launchViewOverriddenRef?: RefObject<boolean>;
  formatUiError: (err: unknown, fallback?: string) => string;
  showInfoToast: (message: string, variant?: 'info' | 'error') => void;
  showUndoToast: (
    kind: 'todo' | 'todos' | 'category',
    id: string,
    message: string,
    ids?: string[],
  ) => void;
  clearUndoToast: () => void;
  undoToast: { kind: 'todo' | 'todos' | 'category'; id: string; ids?: string[] } | null;
  hydrateNotificationSettings: (settings: BootstrapPayload['settings']) => void;
  clearPersistedSentReminders: () => void;
  dispatchCloudSyncNotification: (payload: {
    title: string;
    body?: string;
    variant?: 'info' | 'error';
  }) => void;
}

const CACHED_APPEARANCE_STORAGE_KEYS = [
  'agendamea-theme-mode',
  'agendamea-theme-id',
  'agendamea-window-backdrop',
  'agendamea-theme-backdrop',
  'agendamea-theme-backdrop-active',
  'agendamea-theme-gradient',
  'agendamea-theme-gradient-active',
  'agendamea-theme-tokens',
  'agendamea-app-icon-tokens',
  'agendamea-custom-theme-color',
  'agendamea-priority-colors',
  'agendamea-zoom-percent',
  'agendamea-high-contrast',
  'agendamea-reduced-motion',
  'agendamea-sidebar-collapsed',
] as const;

function clearCachedAppearanceStorage(): void {
  try {
    for (const key of CACHED_APPEARANCE_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Owns workspace todos, categories, trash, bootstrap loading, OneDrive recovery prompt,
 * and optimistic CRUD mutations with monotonic sequence barriers against stale responses.
 */
export function useTodoWorkspaceData({
  tRef,
  launchViewOverriddenRef,
  formatUiError,
  showInfoToast,
  showUndoToast,
  clearUndoToast,
  undoToast,
  hydrateNotificationSettings,
  clearPersistedSentReminders,
  dispatchCloudSyncNotification,
}: UseTodoWorkspaceDataOptions) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [trashedCategories, setTrashedCategories] = useState<Category[]>([]);
  const [trashedTodos, setTrashedTodos] = useState<Todo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [oneDrivePrompt, setOneDrivePrompt] = useState<OneDriveStatus | null>(null);
  const [isRestoringOneDrivePrompt, setIsRestoringOneDrivePrompt] = useState(false);

  const welcomeCheckedRef = useRef(false);
  const startupPrefsAppliedRef = useRef(false);
  const isMountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const mutationSeqCounterRef = useRef(0);
  const todoUpdateSeqRef = useRef<Map<string, number>>(new Map());
  const categoryUpdateSeqRef = useRef<Map<string, number>>(new Map());
  const subtaskUpdateSeqRef = useRef<Map<string, number>>(new Map());
  const reorderCatSeqRef = useRef(0);
  const pendingDeletesRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const pendingSubtaskDeletesRef = useRef<Set<string>>(new Set());
  const isEmptyingTrashRef = useRef(false);
  const isRestoringOneDriveRef = useRef(false);
  const isRestoringTrashRef = useRef(false);
  const pendingTrashOpsRef = useRef<Set<string>>(new Set());
  const todosRef = useRef(todos);
  todosRef.current = todos;
  const trashedCategoriesRef = useRef(trashedCategories);
  trashedCategoriesRef.current = trashedCategories;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const hydrateDomainStores = useCallback(
    (
      settings: BootstrapPayload['settings'],
      options?: { fallbackShortcuts?: boolean; syncDesktop?: boolean },
    ) => {
      updaterStore.hydrateAutoUpdateCheck(
        settings.autoUpdateCheck === undefined ? true : Boolean(settings.autoUpdateCheck),
      );
      appLockStore.hydrateFromSettings(settings);
      shortcutStore.hydrate(settings, {
        fallbackDefaults: options?.fallbackShortcuts,
        syncDesktop: options?.syncDesktop,
      });
      hydrateNotificationSettings(settings);
    },
    [hydrateNotificationSettings],
  );

  const loadData = useCallback(
    async (silent = false, fromExternalSse = false) => {
      const seq = ++loadSeqRef.current;
      if (!silent) {
        setIsLoading(true);
        setLoadError(null);
      }
      try {
        const data = await api.bootstrap();
        if (!isMountedRef.current || seq !== loadSeqRef.current) return;
        setCategories(sortCategoriesWithPin(data.categories));
        setTodos(data.todos);
        setTrashedCategories(data.trashedCategories);
        setTrashedTodos(data.trashedTodos);
        hydrateDomainStores(data.settings, { syncDesktop: true });
        await preferencesStore.syncFromBootstrap(data.settings, { fromExternalSse });
        if (!startupPrefsAppliedRef.current) {
          startupPrefsAppliedRef.current = true;
          const startView = data.settings.defaultStartupView;
          const isLaunchViewOverridden = launchViewOverriddenRef
            ? launchViewOverriddenRef.current
            : false;
          if (
            !isLaunchViewOverridden &&
            (startView === 'today' || startView === 'important' || startView === 'all')
          ) {
            workspaceUiStore.setActiveView({ type: 'smart', id: startView });
          }
          const startLayout = data.settings.defaultLayoutMode;
          if (startLayout === 'list' || startLayout === 'kanban' || startLayout === 'calendar') {
            workspaceUiStore.setLayoutMode(startLayout);
          }
        }
        if (!isMountedRef.current || seq !== loadSeqRef.current) return;
        setLoadError(null);

        const isLocalCompletelyEmpty =
          data.todos.length === 0 &&
          data.categories.length === 0 &&
          data.trashedTodos.length === 0 &&
          data.trashedCategories.length === 0;

        if (!welcomeCheckedRef.current) {
          welcomeCheckedRef.current = true;
          let localOnboardingDone = false;
          try {
            localOnboardingDone = localStorage.getItem('agendamea-onboarding-completed') === 'true';
          } catch {
            // Ignore storage read errors
          }
          if (!data.settings.onboardingCompleted && !localOnboardingDone) {
            if (isLocalCompletelyEmpty) {
              workspaceUiStore.setIsWelcomeOpen(true);
            } else {
              safeSetLocalStorage('agendamea-onboarding-completed', 'true');
              void api.updateSettings({ onboardingCompleted: true }).catch(() => {
                /* ignore */
              });
            }
          }
        }

        if (isLocalCompletelyEmpty) {
          let dismissed = false;
          try {
            dismissed = localStorage.getItem('agendamea-onedrive-prompt-dismissed') === 'true';
          } catch {
            // Ignore storage read errors
          }
          if (!dismissed) {
            void api
              .getOneDriveStatus()
              .then((st) => {
                if (!isMountedRef.current || seq !== loadSeqRef.current) return;
                if (
                  todosRef.current.length === 0 &&
                  st.hasRemoteBackup &&
                  ((st.remoteTodoCount ?? 0) > 0 || (st.remoteCategoryCount ?? 0) > 0)
                ) {
                  setOneDrivePrompt(st);
                }
              })
              .catch(() => {
                /* ignore */
              });
          }
        } else {
          setOneDrivePrompt(null);
        }
      } catch (err) {
        if (!isMountedRef.current || seq !== loadSeqRef.current) return;
        if (err instanceof AppLockRequiredError) {
          appLockStore.applyStatus(err.lock);
          setCategories([]);
          setTodos([]);
          setTrashedCategories([]);
          setTrashedTodos([]);
          setOneDrivePrompt(null);
          setLoadError(null);
          return;
        }
        if (!silent) {
          setLoadError(formatUiError(err, tRef.current.loadFailedError));
        }
      } finally {
        if (isMountedRef.current && seq === loadSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [formatUiError, hydrateDomainStores, launchViewOverriddenRef, tRef],
  );

  useEffect(() => {
    if (appLockStore.getState().locked) {
      setIsLoading(false);
      return;
    }
    void loadData(false);
  }, [loadData]);

  const {
    handleCreateCategory,
    handleUpdateCategory,
    handleTogglePinCategory,
    handleDeleteCategory,
    handleRestoreCategory,
    handlePermanentDeleteCategory,
    handleReorderCategories,
    handleAddSubtask,
    handleToggleSubtask,
    handleRenameSubtask,
    handleDeleteSubtask,
  } = useCategoryAndSubtaskActions({
    tRef,
    formatUiError,
    showInfoToast,
    showUndoToast,
    loadData,
    setCategories,
    setTrashedCategories,
    setTodos,
    setTrashedTodos,
    categoryUpdateSeqRef,
    subtaskUpdateSeqRef,
    reorderCatSeqRef,
    pendingSubtaskDeletesRef,
    pendingTrashOpsRef,
  });

  const handleAddTodo = useCallback(
    async (payload: {
      id?: string;
      title: string;
      notes?: string;
      completed?: boolean;
      priority: Priority;
      startDate?: string | null;
      dueDate: string | null;
      dueTime?: string | null;
      tags?: string[];
      categoryId: string | null;
      important: boolean;
      pinned?: boolean;
      subtasks?: Array<{ title: string; completed?: boolean }>;
    }) => {
      try {
        const created = await api.createTodo(payload);
        setOneDrivePrompt(null);
        setTodos((prev) => [created, ...prev.filter((tItem) => tItem.id !== created.id)]);
        return created;
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        throw err;
      }
    },
    [showInfoToast, formatUiError],
  );

  const handleUpdateTodo = useCallback(
    async (id: string, patch: TodoPatch, options?: { keepalive?: boolean }): Promise<boolean> => {
      if (pendingDeletesRef.current.has(id) || !todosRef.current.some((tItem) => tItem.id === id)) {
        return false;
      }

      const seq = ++mutationSeqCounterRef.current;
      todoUpdateSeqRef.current.set(id, seq);

      setTodos((prev) =>
        prev.map((tItem) =>
          tItem.id === id
            ? {
                ...tItem,
                ...patch,
                updatedAt: new Date().toISOString(),
              }
            : tItem,
        ),
      );
      try {
        const updated = await api.updateTodo(id, patch, options);
        if (todoUpdateSeqRef.current.get(id) === seq) {
          // Preserve current local subtasks so an in-flight blur save can never revert
          // a concurrent optimistic subtask toggle/add/rename/delete.
          setTodos((prev) =>
            prev.map((tItem) =>
              tItem.id === id ? { ...updated, subtasks: tItem.subtasks } : tItem,
            ),
          );
        }
        return true;
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        if (todoUpdateSeqRef.current.get(id) === seq) {
          void loadData(true);
        }
        return false;
      }
    },
    [showInfoToast, loadData, formatUiError],
  );

  const performSoftDeleteTodo = useCallback(
    (target: Todo, suppressToast = false): Promise<boolean> => {
      const id = target.id;
      todoUpdateSeqRef.current.set(id, ++mutationSeqCounterRef.current);
      const deletedAt = new Date().toISOString();
      setTodos((prev) => prev.filter((tItem) => tItem.id !== id));
      setTrashedTodos((prev) => [
        { ...target, deletedAt },
        ...prev.filter((tItem) => tItem.id !== id),
      ]);
      workspaceUiStore.setSelectedTodoId((prev) => (prev === id ? null : prev));

      if (!suppressToast) {
        showUndoToast('todo', id, tRef.current.todoMovedToTrashToast);
      }

      const deletePromise = api
        .deleteTodo(id)
        .then((trashed) => {
          setTrashedTodos((prev) => prev.map((tItem) => (tItem.id === id ? trashed : tItem)));
          return true;
        })
        .catch((err) => {
          if (!suppressToast) clearUndoToast();
          showInfoToast(formatUiError(err), 'error');
          void loadData(true);
          return false;
        })
        .finally(() => {
          pendingDeletesRef.current.delete(id);
        });

      pendingDeletesRef.current.set(id, deletePromise);
      return deletePromise;
    },
    [showUndoToast, clearUndoToast, showInfoToast, loadData, formatUiError, tRef],
  );

  const handleDeleteTodo = useCallback(
    (id: string) => {
      const target = todosRef.current.find((tItem) => tItem.id === id);
      if (!target) return;
      if (preferencesStore.getState().confirmBeforeDelete) {
        void confirmDialogStore
          .confirm({
            title: tRef.current.deleteToTrashButton,
            description: target.title,
            confirmLabel: tRef.current.deleteToTrashButton,
            tone: 'danger',
            icon: 'trash',
          })
          .then((confirmed) => {
            if (!confirmed) return;
            const latest = todosRef.current.find((tItem) => tItem.id === id);
            if (latest) void performSoftDeleteTodo(latest);
          });
        return;
      }

      void performSoftDeleteTodo(target);
    },
    [performSoftDeleteTodo, tRef],
  );

  const handleDeleteTodosBulk = useCallback(
    async (ids: string[]) => {
      const uniqueIds = Array.from(new Set(ids));
      const targets = uniqueIds
        .map((id) => todosRef.current.find((tItem) => tItem.id === id))
        .filter((item): item is Todo => Boolean(item));
      if (targets.length === 0) return;

      if (targets.length > 1 || preferencesStore.getState().confirmBeforeDelete) {
        const previewTitles = targets
          .slice(0, 3)
          .map((item) => item.title)
          .join(', ');
        const description =
          targets.length > 3 ? `${previewTitles} (+${targets.length - 3})` : previewTitles;
        const confirmed = await confirmDialogStore.confirm({
          title: `${tRef.current.deleteToTrashButton} (${targets.length})`,
          description,
          confirmLabel: tRef.current.deleteToTrashButton,
          tone: 'danger',
          icon: 'trash',
        });
        if (!confirmed) return;
      }

      workspaceUiStore.clearMultiSelection();
      const targetIds = targets.map((item) => item.id);
      if (targetIds.length === 1 && targets[0]) {
        void performSoftDeleteTodo(targets[0], false);
        return;
      }

      showUndoToast(
        'todos',
        targetIds[0] ?? '',
        tRef.current.bulkDeletedToast.replace('{n}', String(targetIds.length)),
        targetIds,
      );
      await Promise.allSettled(targets.map((item) => performSoftDeleteTodo(item, true)));
    },
    [performSoftDeleteTodo, showUndoToast, tRef],
  );

  const handleRestoreTodo = useCallback(
    async (id: string) => {
      const opKey = `todo:${id}`;
      if (pendingTrashOpsRef.current.has(opKey)) return;
      pendingTrashOpsRef.current.add(opKey);
      try {
        const inFlightDelete = pendingDeletesRef.current.get(id);
        if (inFlightDelete) {
          const deleteSucceeded = await inFlightDelete;
          if (!deleteSucceeded) return;
        }
        const restored = await api.restoreTodo(id);
        setTrashedTodos((prev) => prev.filter((tItem) => tItem.id !== id));
        setTodos((prev) => [restored, ...prev.filter((tItem) => tItem.id !== id)]);
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        void loadData(true);
      } finally {
        pendingTrashOpsRef.current.delete(opKey);
      }
    },
    [showInfoToast, loadData, formatUiError],
  );

  const handlePermanentDeleteTodo = useCallback(
    async (id: string) => {
      const opKey = `todo:${id}`;
      if (pendingTrashOpsRef.current.has(opKey)) return;
      pendingTrashOpsRef.current.add(opKey);
      try {
        const inFlightDelete = pendingDeletesRef.current.get(id);
        if (inFlightDelete) {
          const deleteSucceeded = await inFlightDelete;
          if (!deleteSucceeded) return;
        }
        await api.permanentDeleteTodo(id);
        todoUpdateSeqRef.current.set(id, ++mutationSeqCounterRef.current);
        setTrashedTodos((prev) => prev.filter((tItem) => tItem.id !== id));
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        void loadData(true);
      } finally {
        pendingTrashOpsRef.current.delete(opKey);
      }
    },
    [showInfoToast, loadData, formatUiError],
  );

  const handleUndoSoftDelete = useCallback(async () => {
    if (!undoToast) return;
    const { kind, id, ids } = undoToast;
    clearUndoToast();
    if (kind === 'todos' && Array.isArray(ids) && ids.length > 0) {
      await Promise.allSettled(ids.map((tid) => handleRestoreTodo(tid)));
      return;
    }
    if (kind === 'todo') {
      await handleRestoreTodo(id);
    } else {
      await handleRestoreCategory(id);
    }
  }, [undoToast, clearUndoToast, handleRestoreTodo, handleRestoreCategory]);

  const handleClearCompleted = useCallback(
    async (scopeCategoryId?: string | null) => {
      const currentView = workspaceUiStore.getState().activeView;
      const scopeCatId =
        scopeCategoryId !== undefined
          ? scopeCategoryId
          : currentView.type === 'category'
            ? currentView.id
            : null;

      try {
        const { trashedTodos: newlyTrashed } = await api.clearCompleted(scopeCatId);
        if (newlyTrashed.length === 0) return;

        const trashedIds = new Set(newlyTrashed.map((tItem) => tItem.id));
        for (const tid of trashedIds) {
          todoUpdateSeqRef.current.delete(tid);
        }
        setTodos((prev) => prev.filter((tItem) => !trashedIds.has(tItem.id)));
        setTrashedTodos((prev) => [
          ...newlyTrashed,
          ...prev.filter((tItem) => !trashedIds.has(tItem.id)),
        ]);
        workspaceUiStore.setSelectedTodoId((prev) => (prev && trashedIds.has(prev) ? null : prev));
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        void loadData(true);
      }
    },
    [showInfoToast, loadData, formatUiError],
  );

  const handleEmptyTrash = useCallback(async () => {
    if (isEmptyingTrashRef.current) return;
    isEmptyingTrashRef.current = true;
    try {
      if (pendingDeletesRef.current.size > 0) {
        await Promise.allSettled(Array.from(pendingDeletesRef.current.values()));
      }
      const removedCatIds = new Set(trashedCategoriesRef.current.map((c) => c.id));
      await api.emptyTrash();
      clearUndoToast();
      setTrashedTodos([]);
      setTrashedCategories([]);
      if (removedCatIds.size > 0) {
        setTodos((prev) =>
          prev.map((tItem) =>
            tItem.categoryId && removedCatIds.has(tItem.categoryId)
              ? { ...tItem, categoryId: null }
              : tItem,
          ),
        );
      }
    } catch (err) {
      showInfoToast(formatUiError(err), 'error');
      void loadData(true);
    } finally {
      isEmptyingTrashRef.current = false;
    }
  }, [clearUndoToast, showInfoToast, loadData, formatUiError]);

  const handleApplyRestoredBootstrap = useCallback(
    (restored: BootstrapPayload) => {
      clearUndoToast();
      clearPersistedSentReminders();
      todoUpdateSeqRef.current.clear();
      categoryUpdateSeqRef.current.clear();
      subtaskUpdateSeqRef.current.clear();
      setCategories(sortCategoriesWithPin(restored.categories));
      setTodos(restored.todos);
      setTrashedCategories(restored.trashedCategories);
      setTrashedTodos(restored.trashedTodos);
      preferencesStore.applyRestored(restored.settings);
      hydrateDomainStores(restored.settings, { fallbackShortcuts: true, syncDesktop: true });
      workspaceUiStore.resetNavigationForRestore();
      setOneDrivePrompt(null);
      showInfoToast(tRef.current.backupRestoredToast);
    },
    [clearUndoToast, clearPersistedSentReminders, hydrateDomainStores, showInfoToast, tRef],
  );

  const handleImportBackup = useCallback(
    async (payload: unknown) => {
      const restored = await api.importBackup(payload);
      handleApplyRestoredBootstrap(restored);
    },
    [handleApplyRestoredBootstrap],
  );

  const handleResetAllData = useCallback(
    async (resetSettings: boolean) => {
      const fresh = await api.resetAllData({ resetSettings });
      workspaceUiStore.resetNavigationForRestore();
      workspaceUiStore.clearClipboard();
      notificationStore.clearInbox();
      setOneDrivePrompt(null);
      clearUndoToast();
      clearPersistedSentReminders();
      todoUpdateSeqRef.current.clear();
      categoryUpdateSeqRef.current.clear();
      subtaskUpdateSeqRef.current.clear();
      setCategories(fresh.categories);
      setTodos(fresh.todos);
      setTrashedCategories(fresh.trashedCategories);
      setTrashedTodos(fresh.trashedTodos);
      if (resetSettings) {
        clearCachedAppearanceStorage();
        preferencesStore.applyRestored(fresh.settings);
        hydrateDomainStores(fresh.settings, { fallbackShortcuts: true, syncDesktop: true });
      }
      showInfoToast(tRef.current.resetDataDoneToast, 'info');
    },
    [clearUndoToast, clearPersistedSentReminders, hydrateDomainStores, showInfoToast, tRef],
  );

  const handleResetSettingsOnly = useCallback(async () => {
    const fresh = await api.resetSettingsOnly();
    clearCachedAppearanceStorage();
    preferencesStore.applyRestored(fresh.settings);
    hydrateDomainStores(fresh.settings, { fallbackShortcuts: true, syncDesktop: true });
    showInfoToast(tRef.current.resetSettingsOnlyDoneToast, 'info');
  }, [hydrateDomainStores, showInfoToast, tRef]);

  const handleRestoreOneDriveFromBanner = useCallback(async () => {
    if (isRestoringOneDriveRef.current) return;
    isRestoringOneDriveRef.current = true;
    setIsRestoringOneDrivePrompt(true);
    try {
      const { bootstrap } = await api.syncOneDrivePull();
      setOneDrivePrompt(null);
      workspaceUiStore.setIsWelcomeOpen(false);
      safeSetLocalStorage('agendamea-onedrive-prompt-dismissed', 'true');
      safeSetLocalStorage('agendamea-onboarding-completed', 'true');
      void api.updateSettings({ onboardingCompleted: true }).catch(() => {
        /* ignore */
      });
      handleApplyRestoredBootstrap(bootstrap);
      dispatchCloudSyncNotification({
        title: tRef.current.onedriveSyncedToast,
      });
    } catch (err) {
      showInfoToast(formatUiError(err), 'error');
    } finally {
      isRestoringOneDriveRef.current = false;
      if (isMountedRef.current) setIsRestoringOneDrivePrompt(false);
    }
  }, [
    dispatchCloudSyncNotification,
    handleApplyRestoredBootstrap,
    showInfoToast,
    formatUiError,
    tRef,
  ]);

  const handleDismissOneDriveBanner = useCallback(() => {
    setOneDrivePrompt(null);
    safeSetLocalStorage('agendamea-onedrive-prompt-dismissed', 'true');
  }, []);

  const handleRestoreAllTrash = useCallback(
    async (scope: 'all' | 'todos' | 'categories' = 'all') => {
      if (isRestoringTrashRef.current) return;
      isRestoringTrashRef.current = true;
      try {
        if (pendingDeletesRef.current.size > 0) {
          await Promise.allSettled(Array.from(pendingDeletesRef.current.values()));
        }
        const res = await api.restoreAllTrash(scope);
        if (res.bootstrap) {
          setCategories(sortCategoriesWithPin(res.bootstrap.categories));
          setTodos(res.bootstrap.todos);
          setTrashedCategories(res.bootstrap.trashedCategories);
          setTrashedTodos(res.bootstrap.trashedTodos);
        }
        const toastMsg =
          scope === 'todos'
            ? tRef.current.trashRestoredAllTodosToast
            : scope === 'categories'
              ? tRef.current.trashRestoredAllCategoriesToast
              : tRef.current.trashRestoredAllToast;
        showInfoToast(toastMsg, 'info');
      } catch (err) {
        showInfoToast(formatUiError(err), 'error');
        void loadData(true);
      } finally {
        isRestoringTrashRef.current = false;
      }
    },
    [formatUiError, loadData, showInfoToast, tRef],
  );

  const handleRestoreAllTrashedTodos = useCallback(
    () => handleRestoreAllTrash('todos'),
    [handleRestoreAllTrash],
  );

  const handleRestoreAllTrashedCategories = useCallback(
    () => handleRestoreAllTrash('categories'),
    [handleRestoreAllTrash],
  );

  const handleOpenOneDriveFolderFromBanner = useCallback(() => {
    void api.openOneDriveFolder(oneDrivePrompt?.folderPath).catch(() => {
      /* ignore */
    });
  }, [oneDrivePrompt]);

  const clearWorkspaceForLock = useCallback(() => {
    clearUndoToast();
    setCategories([]);
    setTodos([]);
    setTrashedCategories([]);
    setTrashedTodos([]);
    setOneDrivePrompt(null);
    setLoadError(null);
  }, [clearUndoToast]);

  return {
    categories,
    todos,
    setTodos,
    todosRef,
    trashedCategories,
    trashedTodos,
    isLoading,
    loadError,
    setLoadError,
    oneDrivePrompt,
    isRestoringOneDrivePrompt,
    loadData,
    clearWorkspaceForLock,
    handleCreateCategory,
    handleUpdateCategory,
    handleTogglePinCategory,
    handleDeleteCategory,
    handleRestoreCategory,
    handlePermanentDeleteCategory,
    handleReorderCategories,
    handleAddTodo,
    handleUpdateTodo,
    handleDeleteTodo,
    handleDeleteTodosBulk,
    handleRestoreTodo,
    handlePermanentDeleteTodo,
    handleUndoSoftDelete,
    handleClearCompleted,
    handleEmptyTrash,
    handleRestoreAllTrash,
    handleRestoreAllTrashedTodos,
    handleRestoreAllTrashedCategories,
    handleApplyRestoredBootstrap,
    handleImportBackup,
    handleResetAllData,
    handleResetSettingsOnly,
    handleAddSubtask,
    handleToggleSubtask,
    handleRenameSubtask,
    handleDeleteSubtask,
    handleRestoreOneDriveFromBanner,
    handleDismissOneDriveBanner,
    handleOpenOneDriveFolderFromBanner,
  };
}
