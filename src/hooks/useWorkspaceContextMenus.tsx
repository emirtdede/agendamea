import {
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  Flag,
  Pin,
  Scissors,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';
import type { UiDictionary } from '../i18n/translations';
import type { ActiveView, Priority, Todo, TodoPatch } from '../types';
import { addDaysToDateString, formatTodoDateSchedule } from '../utils/todoLogic';

interface UseWorkspaceContextMenusOptions {
  todoContextMenu: { x: number; y: number; todo: Todo } | null;
  dayContextMenu: { x: number; y: number; dateStr: string } | null;
  activeView: ActiveView;
  todayStr: string;
  intlLocale: string;
  t: UiDictionary;
  tRef: React.MutableRefObject<UiDictionary>;
  onSelectTodoId: (id: string) => void;
  onToggleTodoComplete: (id: string, completed: boolean) => void;
  onToggleTodoPin: (id: string, pinned: boolean) => void;
  onToggleTodoImportant: (id: string, important: boolean) => void;
  onUpdateTodo: (id: string, patch: TodoPatch) => Promise<boolean>;
  onDeleteTodo: (id: string) => void;
  onDeleteTodosBulk?: (ids: string[]) => Promise<void>;
  onCopyTodos?: (todos: Todo[]) => void;
  onCutTodos?: (todos: Todo[]) => void;
  onPasteTodos?: () => Promise<void>;
  onDuplicateTodos?: (todos: Todo[]) => Promise<void>;
  hasClipboard?: boolean;
  selectedTodosForContext?: Todo[];
  onAddTodo: (payload: {
    title: string;
    priority: Priority;
    startDate?: string | null;
    dueDate: string | null;
    dueTime?: string | null;
    categoryId: string | null;
    important: boolean;
  }) => Promise<Todo>;
  onShowInfoToast: (message: string, variant?: 'info' | 'error') => void;
}

export function useWorkspaceContextMenus({
  todoContextMenu,
  dayContextMenu,
  activeView,
  todayStr,
  intlLocale,
  t,
  tRef,
  onSelectTodoId,
  onToggleTodoComplete,
  onToggleTodoPin,
  onToggleTodoImportant,
  onUpdateTodo,
  onDeleteTodo,
  onDeleteTodosBulk,
  onCopyTodos,
  onCutTodos,
  onPasteTodos,
  onDuplicateTodos,
  hasClipboard = false,
  selectedTodosForContext = [],
  onAddTodo,
  onShowInfoToast,
}: UseWorkspaceContextMenusOptions) {
  const todoContextMenuItems = useMemo(() => {
    if (!todoContextMenu) return [];
    const targetTodo = todoContextMenu.todo;
    const isMultiTarget =
      selectedTodosForContext.length > 1 &&
      selectedTodosForContext.some((item) => item.id === targetTodo.id);
    const activeBatch = isMultiTarget ? selectedTodosForContext : [targetTodo];
    const batchSuffix = isMultiTarget ? ` (${activeBatch.length})` : '';
    return [
      ...(!isMultiTarget
        ? [
            {
              id: 'open-details',
              label: t.ctxOpenDetails,
              icon: <Eye className="h-3.5 w-3.5" />,
              onSelect: () => onSelectTodoId(targetTodo.id),
            },
          ]
        : []),
      {
        id: 'toggle-complete',
        label: `${targetTodo.completed ? t.markCompletedDone : t.markComplete}${batchSuffix}`,
        icon: <Check className="h-3.5 w-3.5" />,
        onSelect: () => {
          const next = !targetTodo.completed;
          for (const td of activeBatch) {
            onToggleTodoComplete(td.id, next);
          }
        },
      },
      {
        id: 'toggle-pin',
        label: `${targetTodo.pinned ? t.unpinLabel : t.pinLabel}${batchSuffix}`,
        icon: <Pin className="h-3.5 w-3.5" />,
        onSelect: () => {
          const next = !targetTodo.pinned;
          for (const td of activeBatch) {
            onToggleTodoPin(td.id, next);
          }
        },
      },
      {
        id: 'toggle-important',
        label: `${targetTodo.important ? t.ctxRemoveImportant : t.ctxMarkImportant}${batchSuffix}`,
        icon: <Star className="h-3.5 w-3.5" />,
        onSelect: () => {
          const next = !targetTodo.important;
          for (const td of activeBatch) {
            onToggleTodoImportant(td.id, next);
          }
        },
      },
      { id: 'div-schedule', divider: true },
      {
        id: 'schedule-today',
        label: t.ctxSetToday,
        icon: <Sun className="h-3.5 w-3.5" />,
        onSelect: () => {
          for (const td of activeBatch) {
            void onUpdateTodo(td.id, {
              startDate: null,
              dueDate: todayStr,
            });
          }
        },
      },
      {
        id: 'schedule-tomorrow',
        label: t.ctxSetTomorrow,
        icon: <CalendarIcon className="h-3.5 w-3.5" />,
        onSelect: () => {
          const tmrw = addDaysToDateString(todayStr, 1);
          for (const td of activeBatch) {
            void onUpdateTodo(td.id, {
              startDate: null,
              dueDate: tmrw,
            });
          }
        },
      },
      ...(activeBatch.some((td) => td.dueDate || td.startDate)
        ? [
            {
              id: 'schedule-clear',
              label: t.ctxClearSchedule,
              icon: <X className="h-3.5 w-3.5" />,
              onSelect: () => {
                for (const td of activeBatch) {
                  void onUpdateTodo(td.id, {
                    startDate: null,
                    dueDate: null,
                    dueTime: null,
                  });
                }
              },
            },
          ]
        : []),
      { id: 'div-priority', divider: true },
      ...(
        [
          { id: 'high' as Priority, label: t.priorityHigh },
          { id: 'normal' as Priority, label: t.priorityNormal },
          { id: 'low' as Priority, label: t.priorityLow },
        ] as const
      )
        .filter((p) => isMultiTarget || p.id !== targetTodo.priority)
        .map((p) => ({
          id: `priority-${p.id}`,
          label: `${t.ctxPriorityPrefix}: ${p.label}`,
          icon: <Flag className="h-3.5 w-3.5" />,
          onSelect: () => {
            for (const td of activeBatch) {
              void onUpdateTodo(td.id, { priority: p.id });
            }
          },
        })),
      { id: 'div-clipboard', divider: true },
      ...(onCutTodos
        ? [
            {
              id: 'cut-todo',
              label: `${t.bulkCutTasks}${batchSuffix}`,
              icon: <Scissors className="h-3.5 w-3.5" />,
              onSelect: () => onCutTodos(activeBatch),
            },
          ]
        : []),
      ...(onCopyTodos
        ? [
            {
              id: 'copy-todo',
              label: `${t.bulkCopyTasks}${batchSuffix}`,
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () => onCopyTodos(activeBatch),
            },
          ]
        : []),
      ...(hasClipboard && onPasteTodos
        ? [
            {
              id: 'paste-todo',
              label: t.bulkPasteTasks,
              icon: <ClipboardPaste className="h-3.5 w-3.5" />,
              onSelect: () => void onPasteTodos(),
            },
          ]
        : []),
      { id: 'div-actions', divider: true },
      {
        id: 'duplicate-todo',
        label: `${t.ctxDuplicateTask}${batchSuffix}`,
        icon: <CopyPlus className="h-3.5 w-3.5" />,
        onSelect: () => {
          if (onDuplicateTodos) {
            void onDuplicateTodos(activeBatch);
            return;
          }
          void (async () => {
            let lastId: string | null = null;
            for (const td of activeBatch) {
              try {
                const created = await onAddTodo({
                  title: td.title,
                  priority: td.priority,
                  startDate: td.startDate ?? null,
                  dueDate: td.dueDate,
                  dueTime: td.dueTime ?? null,
                  categoryId: td.categoryId,
                  important: td.important,
                });
                if (created) lastId = created.id;
              } catch {
                // Error toast handled inside onAddTodo
              }
            }
            if (lastId) {
              if (!isMultiTarget) onSelectTodoId(lastId);
              onShowInfoToast(
                isMultiTarget
                  ? tRef.current.bulkPastedToast.replace('{n}', String(activeBatch.length))
                  : tRef.current.ctxDuplicatedToast,
                'info',
              );
            }
          })();
        },
      },
      ...(!isMultiTarget
        ? [
            {
              id: 'copy-title',
              label: t.ctxCopyTitle,
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () => {
                void navigator.clipboard
                  ?.writeText?.(targetTodo.title)
                  .then(() => onShowInfoToast(tRef.current.ctxCopiedToast, 'info'))
                  .catch(() => {
                    /* ignore */
                  });
              },
            },
          ]
        : []),
      {
        id: 'delete-todo',
        label: `${t.deleteToTrashButton}${batchSuffix}`,
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => {
          if (isMultiTarget && onDeleteTodosBulk) {
            void onDeleteTodosBulk(activeBatch.map((td) => td.id));
          } else {
            onDeleteTodo(targetTodo.id);
          }
        },
      },
    ];
  }, [
    todoContextMenu,
    selectedTodosForContext,
    t,
    todayStr,
    onSelectTodoId,
    onToggleTodoComplete,
    onToggleTodoPin,
    onToggleTodoImportant,
    onUpdateTodo,
    onAddTodo,
    onShowInfoToast,
    tRef,
    onDeleteTodo,
    onDeleteTodosBulk,
    onCopyTodos,
    onCutTodos,
    onPasteTodos,
    onDuplicateTodos,
    hasClipboard,
  ]);

  const dayContextMenuItems = useMemo(() => {
    if (!dayContextMenu) return [];
    const targetDateStr = dayContextMenu.dateStr;
    const formattedDateLabel =
      formatTodoDateSchedule(null, targetDateStr, todayStr, intlLocale, {
        today: t.today,
        tomorrow: t.tomorrow,
        yesterday: t.yesterday,
      })?.label ?? targetDateStr;
    return [
      {
        id: 'add-task-on-day',
        label: `${t.ctxAddTaskHere} (${formattedDateLabel})`,
        icon: <CalendarPlus className="h-3.5 w-3.5" />,
        onSelect: () => {
          const categoryId = activeView.type === 'category' ? activeView.id : null;
          void onAddTodo({
            title: t.addFirstTaskButton,
            priority: 'normal',
            startDate: null,
            dueDate: targetDateStr,
            dueTime: null,
            categoryId,
            important: false,
          })
            .then((created) => {
              if (created) onSelectTodoId(created.id);
            })
            .catch(() => {
              // Error toast already handled inside onAddTodo
            });
        },
      },
    ];
  }, [
    dayContextMenu,
    todayStr,
    intlLocale,
    t.today,
    t.tomorrow,
    t.yesterday,
    t.ctxAddTaskHere,
    t.addFirstTaskButton,
    activeView,
    onAddTodo,
    onSelectTodoId,
  ]);

  return { todoContextMenuItems, dayContextMenuItems };
}
