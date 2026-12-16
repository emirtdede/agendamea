import { Check, Pin, Star, Trash2 } from 'lucide-react';
import React, { useMemo } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { usePreferencesSelector } from '../store/preferencesStore';
import type { Category, TimeFormatPreference, Todo } from '../types';
import { formatTodoDateSchedule } from '../utils/todoLogic';
import { ColorDot } from './ColorDot';

interface TodoItemProps {
  todo: Todo;
  category?: Category;
  todayStr: string;
  isSelected: boolean;
  isMultiSelected?: boolean;
  isCut?: boolean;
  canDrag: boolean;
  isDragging: boolean;
  dropIndicator: 'before' | 'after' | null;
  onSelect: (id: string, event?: React.MouseEvent) => void;
  onToggleComplete: (id: string, next: boolean) => void;
  onToggleImportant: (id: string, next: boolean) => void;
  onTogglePin: (id: string, next: boolean) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragLeave: (id: string) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void;
  onTagClick?: (tag: string) => void;
  onContextMenu?: (e: React.MouseEvent, todo: Todo) => void;
}

interface TodoItemViewProps extends TodoItemProps {
  timeFormat: TimeFormatPreference;
}

export const TodoItemView = React.memo(function TodoItemView({
  todo,
  category,
  todayStr,
  timeFormat,
  isSelected,
  isMultiSelected = false,
  isCut = false,
  canDrag,
  isDragging,
  dropIndicator,
  onSelect,
  onToggleComplete,
  onToggleImportant,
  onTogglePin,
  onDelete,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onTagClick,
  onContextMenu,
}: TodoItemViewProps) {
  const { t, meta } = useI18n();
  const dueInfo = useMemo(
    () =>
      formatTodoDateSchedule(
        todo.startDate,
        todo.dueDate,
        todayStr,
        meta.intlLocale,
        {
          today: t.today,
          tomorrow: t.tomorrow,
          yesterday: t.yesterday,
        },
        todo.dueTime,
        timeFormat,
      ),
    [
      todo.startDate,
      todo.dueDate,
      todo.dueTime,
      todayStr,
      meta.intlLocale,
      t.today,
      t.tomorrow,
      t.yesterday,
      timeFormat,
    ],
  );
  let completedSubtasks = 0;
  for (const sub of todo.subtasks) {
    if (sub.completed) completedSubtasks += 1;
  }
  const totalSubtasks = todo.subtasks.length;

  const metadataParts: Array<{ key: string; content: React.ReactNode }> = [];

  if (category) {
    metadataParts.push({
      key: 'category',
      content: (
        <span className="inline-flex items-center gap-1.5">
          <ColorDot color={category.color} size="xs" />
          <span>{category.name}</span>
        </span>
      ),
    });
  }

  if (dueInfo) {
    const overdue = dueInfo.isOverdue && !todo.completed;
    metadataParts.push({
      key: 'due',
      content: (
        <span
          className={
            overdue
              ? 'text-red-600 dark:text-red-400 font-medium'
              : dueInfo.isToday && !todo.completed
                ? 'text-[var(--app-accent-text)] font-medium'
                : ''
          }
        >
          {dueInfo.label}
          {overdue ? ` (${t.overdueSuffix})` : ''}
        </span>
      ),
    });
  }

  if (todo.priority !== 'normal') {
    const prioText = todo.priority === 'high' ? t.priorityHigh : t.priorityLow;
    metadataParts.push({
      key: 'priority',
      content: (
        <span
          data-testid={`todo-priority-badge-${todo.priority}`}
          className={`inline-flex items-center gap-1.5 ${!todo.completed ? 'font-medium' : ''}`}
          style={
            !todo.completed ? { color: `var(--app-priority-${todo.priority}-text)` } : undefined
          }
        >
          {!todo.completed && (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: `var(--app-priority-${todo.priority})` }}
            />
          )}
          <span>
            {prioText} {t.prioritySuffix}
          </span>
        </span>
      ),
    });
  }

  if (totalSubtasks > 0) {
    metadataParts.push({
      key: 'subtasks',
      content: (
        <span className="font-mono-tabular">
          {completedSubtasks}/{totalSubtasks} {t.subtaskCountUnit}
        </span>
      ),
    });
  }

  const tags = todo.tags ?? [];
  const trimmedNotes = todo.notes.trim();

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 drag-drop & context-menu row container; actions exposed via inner buttons
    <div
      data-testid="todo-item"
      data-todo-id={todo.id}
      data-pinned={todo.pinned ? 'true' : 'false'}
      data-multi-selected={isMultiSelected ? 'true' : undefined}
      data-cut={isCut ? 'true' : undefined}
      draggable={canDrag}
      onDragStart={(e) => {
        if (!canDrag) return;
        onDragStart(e, todo.id);
      }}
      onDragOver={(e) => {
        if (!canDrag) return;
        onDragOver(e, todo.id);
      }}
      onDragLeave={(e) => {
        if (!canDrag) return;
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        onDragLeave(todo.id);
      }}
      onDrop={(e) => {
        if (!canDrag) return;
        onDrop(e, todo.id);
      }}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.preventDefault();
        onContextMenu(e, todo);
      }}
      className={`ag-todo-row group relative flex items-start gap-3 px-4 py-3 border-b border-[var(--border)] last:border-b-0 transition-colors duration-150 ${
        isMultiSelected
          ? 'bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent)]/40'
          : isSelected
            ? 'bg-[var(--accent-soft)]'
            : 'ag-row-luminous'
      } ${isDragging ? 'opacity-45' : ''} ${isCut ? 'opacity-50 outline-1 outline-dashed outline-[var(--border-strong)] -outline-offset-2' : ''}`}
    >
      {isMultiSelected && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 start-0.5 w-0.5 rounded-full bg-[var(--accent)]"
        />
      )}
      {/* Subtle insertion indicator during drag-over (no static icons) */}
      {dropIndicator === 'before' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 h-0.5 rounded-full bg-[var(--accent)]"
        />
      )}
      {dropIndicator === 'after' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[var(--accent)]"
        />
      )}

      {/* Check Button */}
      <button
        type="button"
        onClick={() => onToggleComplete(todo.id, !todo.completed)}
        aria-label={
          todo.completed
            ? `${t.markCompletedDone}: ${todo.title}`
            : `${t.markComplete}: ${todo.title}`
        }
        aria-pressed={todo.completed}
        className={`mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 ${
          todo.completed
            ? 'app-accent-bg'
            : 'border-[var(--app-text-muted)]/60 hover:border-[var(--app-accent-text)]'
        }`}
        style={
          todo.completed
            ? {
                backgroundColor: 'var(--app-accent)',
                borderColor: 'var(--app-accent)',
                color: 'var(--app-accent-fg)',
              }
            : { backgroundColor: 'transparent' }
        }
      >
        {todo.completed && <Check className="h-3 w-3 stroke-[3] animate-check-pop" />}
      </button>

      {/* Main Clickable Task Area */}
      <div className="flex-1 min-w-0">
        <button
          type="button"
          onClick={(e) => onSelect(todo.id, e)}
          aria-label={todo.title}
          className="block w-full text-start focus:outline-none"
        >
          <p
            className={`text-[15px] leading-snug break-words transition-colors ${
              todo.completed
                ? 'line-through text-[var(--text-muted)]'
                : 'text-[var(--text-primary)] font-medium'
            }`}
          >
            {todo.title}
          </p>

          {metadataParts.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--text-muted)]">
              {metadataParts.map((part) => (
                <span key={part.key} className="inline-flex min-w-0 items-center whitespace-nowrap">
                  {part.content}
                </span>
              ))}
            </div>
          )}

          {trimmedNotes.length > 0 && (
            <p className="mt-1 truncate text-[12.5px] text-[var(--text-muted)]/85">
              {trimmedNotes}
            </p>
          )}
        </button>

        {tags.length > 0 && (
          <div data-testid="todo-item-tags" className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {tags.map((tg) =>
              onTagClick ? (
                <button
                  key={tg}
                  type="button"
                  title={`#${tg}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTagClick(tg);
                  }}
                  className="inline-flex max-w-[160px] cursor-pointer items-center truncate rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium leading-tight text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--app-accent-text)] transition-colors"
                >
                  <span className="truncate">#{tg}</span>
                </button>
              ) : (
                <span
                  key={tg}
                  title={`#${tg}`}
                  className="inline-flex max-w-[160px] items-center truncate rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium leading-tight text-[var(--text-secondary)]"
                >
                  <span className="truncate">#{tg}</span>
                </span>
              ),
            )}
          </div>
        )}
      </div>

      {/* Right Action Controls */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onTogglePin(todo.id, !todo.pinned)}
          aria-label={`${todo.pinned ? t.unpinLabel : t.pinLabel}: ${todo.title}`}
          aria-pressed={todo.pinned}
          title={todo.pinned ? t.unpinLabel : t.pinLabel}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
            todo.pinned
              ? 'text-[var(--app-accent-text)] ag-hover-glow'
              : 'text-[var(--text-muted)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 ag-hover-glow hover:text-[var(--text-primary)]'
          }`}
        >
          <Pin className={`h-3.5 w-3.5 ${todo.pinned ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onToggleImportant(todo.id, !todo.important)}
          aria-label={`${t.important}: ${todo.title}`}
          aria-pressed={todo.important}
          title={t.important}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
            todo.important
              ? 'text-amber-500'
              : 'text-[var(--text-muted)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 ag-hover-glow hover:text-[var(--text-primary)]'
          }`}
        >
          <Star className={`h-4 w-4 ${todo.important ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => onDelete(todo.id)}
          aria-label={`${t.deleteToTrashButton}: ${todo.title}`}
          title={t.deleteToTrashButton}
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 ag-hover-danger-glow hover:text-red-500 transition-colors"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
});

export const TodoItem = React.memo(function TodoItem(props: TodoItemProps) {
  const timeFormat = usePreferencesSelector((s) => s.timeFormat, Object.is);
  return <TodoItemView {...props} timeFormat={timeFormat} />;
});
