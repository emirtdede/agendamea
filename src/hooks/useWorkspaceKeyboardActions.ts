import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import type { UiDictionary } from '../i18n/translations';
import { appLockStore } from '../store/appLockStore';
import { confirmDialogStore } from '../store/confirmDialogStore';
import { workspaceUiStore } from '../store/workspaceUiStore';
import type { ActiveView, Priority, Todo, TodoPatch } from '../types';

interface UseWorkspaceKeyboardActionsOptions {
  visibleTodos: Todo[];
  allTodosRef: RefObject<Todo[]>;
  activeView: ActiveView;
  todayStr: string;
  selectedTodoId: string | null;
  selectedTodoIds: string[];
  tRef: RefObject<UiDictionary>;
  hasActiveUndo: boolean;
  onUndoSoftDelete: () => Promise<void>;
  onAddTodo: (payload: {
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
  }) => Promise<Todo>;
  onUpdateTodo: (id: string, patch: TodoPatch) => Promise<boolean>;
  onToggleComplete: (id: string, completed: boolean) => void;
  onDeleteTodo: (id: string) => void;
  onDeleteTodosBulk: (ids: string[]) => Promise<void>;
  onShowInfoToast: (message: string, variant?: 'info' | 'error') => void;
}

const MAX_EXTERNAL_PASTE_LINES = 25;

function parseExternalClipboardLines(raw: string): string[] {
  const cleaned = raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^[-*•]\s+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .replace(/^\[[ xX]\]\s+/, '')
        .trim(),
    )
    .filter((line) => line.length > 0 && line.length <= 240);
  return cleaned.slice(0, MAX_EXTERNAL_PASTE_LINES);
}

function formatTodosForSystemClipboard(todos: Todo[]): string {
  return todos.map((td) => `${td.completed ? '[x]' : '[ ]'} ${td.title}`).join('\n');
}

export function useWorkspaceKeyboardActions({
  visibleTodos,
  allTodosRef,
  activeView,
  todayStr,
  selectedTodoId,
  selectedTodoIds,
  tRef,
  hasActiveUndo,
  onUndoSoftDelete,
  onAddTodo,
  onUpdateTodo,
  onToggleComplete,
  onDeleteTodo,
  onDeleteTodosBulk,
  onShowInfoToast,
}: UseWorkspaceKeyboardActionsOptions) {
  const orderedVisibleIds = useMemo(() => visibleTodos.map((td) => td.id), [visibleTodos]);
  const orderedVisibleIdsRef = useRef<string[]>(orderedVisibleIds);
  orderedVisibleIdsRef.current = orderedVisibleIds;
  const clipboardOpInFlightRef = useRef(false);

  const resolveActiveTargets = useCallback((): Todo[] => {
    const ui = workspaceUiStore.getState();
    const all = allTodosRef.current ?? [];
    if (ui.selectedTodoIds.length > 0) {
      const idSet = new Set(ui.selectedTodoIds);
      return all.filter((td) => idSet.has(td.id));
    }
    if (ui.selectedTodoId) {
      const one = all.find((td) => td.id === ui.selectedTodoId);
      return one ? [one] : [];
    }
    return [];
  }, [allTodosRef]);

  const copyTodos = useCallback(
    (explicitTargets?: Todo[]) => {
      const targets = explicitTargets ?? resolveActiveTargets();
      if (targets.length === 0) return false;
      workspaceUiStore.setClipboard({
        mode: 'copy',
        todoIds: targets.map((td) => td.id),
        snapshots: targets,
        copiedAt: Date.now(),
      });
      void navigator.clipboard?.writeText?.(formatTodosForSystemClipboard(targets)).catch(() => {
        /* ignore clipboard permission errors */
      });
      const dict = tRef.current;
      const msg =
        targets.length === 1
          ? dict.ctxCopiedToast
          : dict.bulkCopiedToast.replace('{n}', String(targets.length));
      onShowInfoToast(msg, 'info');
      return true;
    },
    [onShowInfoToast, resolveActiveTargets, tRef],
  );

  const cutTodos = useCallback(
    (explicitTargets?: Todo[]) => {
      const targets = explicitTargets ?? resolveActiveTargets();
      if (targets.length === 0) return false;
      workspaceUiStore.setClipboard({
        mode: 'cut',
        todoIds: targets.map((td) => td.id),
        snapshots: targets,
        copiedAt: Date.now(),
      });
      void navigator.clipboard?.writeText?.(formatTodosForSystemClipboard(targets)).catch(() => {
        /* ignore clipboard permission errors */
      });
      const dict = tRef.current;
      onShowInfoToast(dict.bulkCutToast.replace('{n}', String(targets.length)), 'info');
      return true;
    },
    [onShowInfoToast, resolveActiveTargets, tRef],
  );

  const duplicateTodos = useCallback(
    async (explicitTargets?: Todo[]) => {
      if (clipboardOpInFlightRef.current) return;
      const targets = explicitTargets ?? resolveActiveTargets();
      if (targets.length === 0) return;
      clipboardOpInFlightRef.current = true;
      try {
        let createdCount = 0;
        let lastCreatedId: string | null = null;
        for (const src of targets) {
          try {
            const created = await onAddTodo({
              title: src.title,
              notes: src.notes,
              priority: src.priority,
              startDate: src.startDate ?? null,
              dueDate: src.dueDate,
              dueTime: src.dueTime ?? null,
              tags: src.tags ? [...src.tags] : undefined,
              categoryId: src.categoryId,
              important: src.important,
              pinned: src.pinned,
              subtasks: src.subtasks.map((s) => ({ title: s.title, completed: s.completed })),
            });
            createdCount += 1;
            lastCreatedId = created.id;
          } catch {
            // Error toast already shown inside onAddTodo
          }
        }
        if (createdCount > 0) {
          if (createdCount === 1 && lastCreatedId) {
            workspaceUiStore.setSelectedTodoId(lastCreatedId);
            onShowInfoToast(tRef.current.ctxDuplicatedToast, 'info');
          } else {
            onShowInfoToast(
              tRef.current.bulkPastedToast.replace('{n}', String(createdCount)),
              'info',
            );
          }
        }
      } finally {
        clipboardOpInFlightRef.current = false;
      }
    },
    [onAddTodo, onShowInfoToast, resolveActiveTargets, tRef],
  );

  const pasteTodos = useCallback(async () => {
    if (clipboardOpInFlightRef.current) return;
    clipboardOpInFlightRef.current = true;
    try {
      const clip = workspaceUiStore.getState().clipboard;
      const targetCategoryId = activeView.type === 'category' ? activeView.id : null;
      const isTodayView = activeView.type === 'smart' && activeView.id === 'today';
      const isImportantView = activeView.type === 'smart' && activeView.id === 'important';
      const isCompletedView = activeView.type === 'smart' && activeView.id === 'completed';

      if (clip && clip.snapshots.length > 0) {
        if (clip.mode === 'cut') {
          const existingSet = new Set((allTodosRef.current ?? []).map((td) => td.id));
          const movableIds = clip.todoIds.filter((id) => existingSet.has(id));
          // Clear cut clipboard immediately before async mutations to prevent duplicate moves on rapid Ctrl+V
          workspaceUiStore.clearClipboard();
          if (movableIds.length > 0) {
            let moved = 0;
            for (const id of movableIds) {
              const patch: TodoPatch = {};
              if (activeView.type === 'category') {
                patch.categoryId = targetCategoryId;
              } else if (isTodayView) {
                patch.dueDate = todayStr;
                patch.startDate = null;
              } else if (isImportantView) {
                patch.important = true;
              } else if (isCompletedView) {
                patch.completed = true;
              } else {
                // Moving to "All Tasks" unassigns category if user cut from a category
                patch.categoryId = null;
              }
              const ok = await onUpdateTodo(id, patch);
              if (ok) moved += 1;
            }
            workspaceUiStore.clearMultiSelection();
            if (moved > 0) {
              onShowInfoToast(tRef.current.bulkMovedToast.replace('{n}', String(moved)), 'info');
            }
            return;
          }
          return;
        }

        // Copy mode: duplicate snapshots cleanly into the current view context
        let pasted = 0;
        for (const src of clip.snapshots) {
          try {
            await onAddTodo({
              title: src.title,
              notes: src.notes,
              completed: isCompletedView,
              priority: src.priority,
              startDate: isTodayView ? null : (src.startDate ?? null),
              dueDate: isTodayView ? todayStr : src.dueDate,
              dueTime: src.dueTime ?? null,
              tags: src.tags ? [...src.tags] : undefined,
              categoryId: activeView.type === 'category' ? targetCategoryId : src.categoryId,
              important: isImportantView ? true : src.important,
              pinned: src.pinned,
              subtasks: src.subtasks.map((s) => ({ title: s.title, completed: s.completed })),
            });
            pasted += 1;
          } catch {
            // Handled inside onAddTodo
          }
        }
        if (pasted > 0) {
          onShowInfoToast(tRef.current.bulkPastedToast.replace('{n}', String(pasted)), 'info');
        }
        return;
      }

      // Fallback: paste external plain-text / bulleted lines from OS clipboard directly as tasks!
      try {
        const text = await navigator.clipboard?.readText?.();
        if (!text?.trim()) return;
        const lines = parseExternalClipboardLines(text);
        if (lines.length === 0) return;
        let created = 0;
        for (const line of lines) {
          try {
            await onAddTodo({
              title: line,
              priority: 'normal',
              startDate: null,
              dueDate: isTodayView ? todayStr : null,
              dueTime: null,
              categoryId: targetCategoryId,
              important: isImportantView,
              completed: isCompletedView,
            });
            created += 1;
          } catch {
            // Handled inside onAddTodo
          }
        }
        if (created > 0) {
          onShowInfoToast(tRef.current.bulkPastedToast.replace('{n}', String(created)), 'info');
        }
      } catch {
        // Clipboard read permission denied or unavailable - silently ignore
      }
    } finally {
      clipboardOpInFlightRef.current = false;
    }
  }, [activeView, allTodosRef, onAddTodo, onShowInfoToast, onUpdateTodo, tRef, todayStr]);

  const deleteSelected = useCallback(async () => {
    const targets = resolveActiveTargets();
    if (targets.length === 0) return;
    if (targets.length === 1 && targets[0]) {
      onDeleteTodo(targets[0].id);
      workspaceUiStore.clearMultiSelection();
      return;
    }
    await onDeleteTodosBulk(targets.map((td) => td.id));
  }, [onDeleteTodo, onDeleteTodosBulk, resolveActiveTargets]);

  const selectAllVisible = useCallback(() => {
    const ids = orderedVisibleIdsRef.current;
    if (ids.length === 0) return;
    workspaceUiStore.setSelectedTodoIds(ids, ids[0] ?? null);
  }, []);

  const toggleCompleteSelected = useCallback(() => {
    const targets = resolveActiveTargets();
    if (targets.length === 0) return;
    const allCompleted = targets.every((td) => td.completed);
    const nextCompleted = !allCompleted;
    for (const td of targets) {
      if (td.completed !== nextCompleted) {
        onToggleComplete(td.id, nextCompleted);
      }
    }
  }, [onToggleComplete, resolveActiveTargets]);

  const togglePinSelected = useCallback(() => {
    const targets = resolveActiveTargets();
    if (targets.length === 0) return;
    const allPinned = targets.every((td) => td.pinned);
    const nextPinned = !allPinned;
    for (const td of targets) {
      if (td.pinned !== nextPinned) {
        void onUpdateTodo(td.id, { pinned: nextPinned });
      }
    }
  }, [onUpdateTodo, resolveActiveTargets]);

  const toggleImportantSelected = useCallback(() => {
    const targets = resolveActiveTargets();
    if (targets.length === 0) return;
    const allImportant = targets.every((td) => td.important);
    const nextImportant = !allImportant;
    for (const td of targets) {
      if (td.important !== nextImportant) {
        void onUpdateTodo(td.id, { important: nextImportant });
      }
    }
  }, [onUpdateTodo, resolveActiveTargets]);

  const moveSelectedToCategory = useCallback(
    (categoryId: string | null) => {
      const targets = resolveActiveTargets();
      if (targets.length === 0) return;
      void (async () => {
        const results = await Promise.all(targets.map((td) => onUpdateTodo(td.id, { categoryId })));
        const movedCount = results.filter(Boolean).length;
        if (movedCount > 0) {
          onShowInfoToast(tRef.current.bulkMovedToast.replace('{n}', String(movedCount)), 'info');
        }
      })();
    },
    [onShowInfoToast, onUpdateTodo, resolveActiveTargets, tRef],
  );

  // Global keyboard handler for Ctrl+A/C/X/V/D/Z, Delete, Space, ArrowUp/Down (+ Shift range)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (appLockStore.getState().locked || confirmDialogStore.isOpen()) return;
      const ui = workspaceUiStore.getState();
      if (
        ui.isSettingsOpen ||
        ui.isCommandPaletteOpen ||
        ui.isWelcomeOpen ||
        ui.isCloseModalOpen ||
        ui.externalLinkModal ||
        ui.isNotificationsOpen ||
        ui.todoContextMenu ||
        ui.dayContextMenu
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTypingField = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if (isTypingField) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Ctrl+A: select all visible tasks
      if (mod && !e.altKey && !e.shiftKey && key === 'a') {
        if (orderedVisibleIdsRef.current.length > 0) {
          e.preventDefault();
          selectAllVisible();
        }
        return;
      }

      // Ctrl+C: copy selected/active task(s) unless user highlighted plain text
      if (mod && !e.altKey && !e.shiftKey && key === 'c') {
        const textSelection = window.getSelection?.()?.toString?.() ?? '';
        if (textSelection.trim().length > 0) return;
        const targets = resolveActiveTargets();
        if (targets.length > 0) {
          e.preventDefault();
          copyTodos(targets);
        }
        return;
      }

      // Ctrl+X: cut selected/active task(s)
      if (mod && !e.altKey && !e.shiftKey && key === 'x') {
        const targets = resolveActiveTargets();
        if (targets.length > 0) {
          e.preventDefault();
          cutTodos(targets);
        }
        return;
      }

      // Ctrl+V: paste or move tasks (or parse plain text lines from OS clipboard)
      if (mod && !e.altKey && !e.shiftKey && key === 'v') {
        e.preventDefault();
        void pasteTodos();
        return;
      }

      // Ctrl+D: duplicate selected/active task(s)
      if (mod && !e.altKey && !e.shiftKey && key === 'd') {
        const targets = resolveActiveTargets();
        if (targets.length > 0) {
          e.preventDefault();
          void duplicateTodos(targets);
        }
        return;
      }

      // Ctrl+Z: undo recent soft-delete(s)
      if (mod && !e.altKey && !e.shiftKey && key === 'z') {
        if (hasActiveUndo) {
          e.preventDefault();
          void onUndoSoftDelete();
        }
        return;
      }

      // Delete (or Ctrl+Backspace): delete selected/active task(s)
      if (
        (e.key === 'Delete' && !mod && !e.altKey) ||
        (e.key === 'Backspace' && mod && !e.altKey)
      ) {
        const targets = resolveActiveTargets();
        if (targets.length > 0) {
          e.preventDefault();
          void deleteSelected();
        }
        return;
      }

      // Space: toggle completion on selected/active task(s) when not focused on a button
      if (e.key === ' ' && !mod && !e.altKey && !e.shiftKey) {
        const isButtonFocused = Boolean(
          target instanceof Element && target.closest('button, a, [role="tab"]'),
        );
        if (!isButtonFocused && resolveActiveTargets().length > 0) {
          e.preventDefault();
          toggleCompleteSelected();
        }
        return;
      }

      // ArrowDown / ArrowUp (and Shift+ArrowDown/Up for range selection) - never collides with Alt+Arrow reorder
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !mod && !e.altKey) {
        const visibleIds = orderedVisibleIdsRef.current;
        if (visibleIds.length === 0) return;
        const isInsideMenuOrTab = Boolean(
          target instanceof Element &&
            target.closest('[role="menu"], [role="listbox"], [role="tablist"], [role="dialog"]'),
        );
        if (isInsideMenuOrTab) return;

        const currentId =
          ui.selectedTodoIds.length > 0
            ? (ui.selectedTodoIds[ui.selectedTodoIds.length - 1] ?? null)
            : ui.selectedTodoId;
        const curIdx = currentId ? visibleIds.indexOf(currentId) : -1;
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? delta > 0
              ? 0
              : visibleIds.length - 1
            : Math.max(0, Math.min(visibleIds.length - 1, curIdx + delta));
        const nextId = visibleIds[nextIdx];
        if (!nextId) return;

        e.preventDefault();
        if (e.shiftKey) {
          workspaceUiStore.selectTodoRange(visibleIds, nextId);
        } else {
          workspaceUiStore.clearMultiSelection();
          workspaceUiStore.setSelectedTodoId(nextId);
          workspaceUiStore.patchState({ selectionAnchorId: nextId });
        }
        const escapedId =
          typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(nextId)
            : nextId.replace(/["\\]/g, '\\$&');
        const rowEl = document.querySelector<HTMLElement>(`[data-todo-id="${escapedId}"]`);
        rowEl?.scrollIntoView?.({ block: 'nearest' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    copyTodos,
    cutTodos,
    deleteSelected,
    duplicateTodos,
    hasActiveUndo,
    onUndoSoftDelete,
    pasteTodos,
    resolveActiveTargets,
    selectAllVisible,
    toggleCompleteSelected,
  ]);

  const activeSelectionCount = selectedTodoIds.length;
  const allSelectedCompleted = useMemo(() => {
    if (selectedTodoIds.length === 0) return false;
    const idSet = new Set(selectedTodoIds);
    const matched = visibleTodos.filter((td) => idSet.has(td.id));
    return matched.length > 0 && matched.every((td) => td.completed);
  }, [selectedTodoIds, visibleTodos]);

  return {
    orderedVisibleIds,
    activeSelectionCount,
    allSelectedCompleted,
    hasSingleActive: Boolean(selectedTodoId),
    copyTodos,
    cutTodos,
    pasteTodos,
    duplicateTodos,
    deleteSelected,
    selectAllVisible,
    toggleCompleteSelected,
    togglePinSelected,
    toggleImportantSelected,
    moveSelectedToCategory,
  };
}
