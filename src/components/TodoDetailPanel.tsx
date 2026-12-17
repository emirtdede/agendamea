import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  Pin,
  SpellCheck2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type {
  Category,
  SpellcheckTextResult,
  SpellIssue,
  Subtask,
  Todo,
  TodoPatch,
} from '../types';
import { getCachedDateTimeFormatter } from '../utils/intlCache';
import { addDaysToDateString, sanitizeTags } from '../utils/todoLogic';
import { ContextMenu } from './ContextMenu';
import { TodoScheduleSection } from './detail/TodoScheduleSection';
import { TodoSubtaskList } from './detail/TodoSubtaskList';
import { TodoTagsSection } from './detail/TodoTagsSection';

interface TodoDetailPanelProps {
  todo: Todo;
  categories: Category[];
  todayStr: string;
  isClosing?: boolean;
  onClose: () => void;
  onUpdate: (id: string, patch: TodoPatch, options?: { keepalive?: boolean }) => Promise<boolean>;
  onToggleComplete?: (id: string, completed: boolean) => void;
  onDelete: (id: string) => void;
  onAddSubtask: (todoId: string, title: string) => Promise<boolean>;
  onToggleSubtask: (todoId: string, subtaskId: string, completed: boolean) => Promise<void>;
  onRenameSubtask?: (todoId: string, subtaskId: string, title: string) => Promise<void>;
  onDeleteSubtask: (todoId: string, subtaskId: string) => Promise<void>;
}

function getCreatedAtFormatter(intlLocale: string): Intl.DateTimeFormat {
  return getCachedDateTimeFormatter(intlLocale, 'todo-created-at', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCreatedAt(iso: string, intlLocale: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return getCreatedAtFormatter(intlLocale).format(dt);
  } catch {
    return '';
  }
}

export const TodoDetailPanel = React.memo(function TodoDetailPanel({
  todo,
  categories,
  todayStr,
  isClosing = false,
  onClose,
  onUpdate,
  onToggleComplete,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onRenameSubtask,
  onDeleteSubtask,
}: TodoDetailPanelProps) {
  const { t, lang, meta } = useI18n();
  const [title, setTitle] = useState(todo.title);
  const [notes, setNotes] = useState(todo.notes);
  const [spellState, setSpellState] = useState<{
    loading: boolean;
    field: 'title' | 'notes';
    result: SpellcheckTextResult | null;
  }>({ loading: false, field: 'notes', result: null });
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [isAddingSubtask, setIsAddingSubtask] = useState(false);
  const [subtaskCtxMenu, setSubtaskCtxMenu] = useState<{
    x: number;
    y: number;
    subtask: Subtask;
  } | null>(null);

  const timerRef = useRef<number | null>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const notesTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isAddingSubtaskRef = useRef(false);
  const skipFlushTodoIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const lastSavedRef = useRef({ id: todo.id, title: todo.title, notes: todo.notes });
  const draftRef = useRef({ id: todo.id, title: todo.title, notes: todo.notes });

  const flushChangesRef = useRef(
    (targetId: string, nextTitle: string, nextNotes: string, keepalive = false) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (lastSavedRef.current.id !== targetId) return;

      const trimmedTitle = nextTitle.trim();
      const titleChanged = trimmedTitle.length > 0 && trimmedTitle !== lastSavedRef.current.title;
      const notesChanged = nextNotes !== lastSavedRef.current.notes;
      if (!titleChanged && !notesChanged) return;

      const patch: { title?: string; notes?: string } = {};
      if (titleChanged) patch.title = trimmedTitle;
      if (notesChanged) patch.notes = nextNotes;

      const prevSaved = lastSavedRef.current;
      const nextSaved = {
        id: targetId,
        title: titleChanged ? trimmedTitle : prevSaved.title,
        notes: notesChanged ? nextNotes : prevSaved.notes,
      };
      lastSavedRef.current = nextSaved;

      void onUpdateRef
        .current(targetId, patch, keepalive ? { keepalive: true } : undefined)
        .then((ok) => {
          if (!ok && lastSavedRef.current === nextSaved) {
            lastSavedRef.current = prevSaved;
          }
        });
    },
  );

  const flushChangesFor = (
    targetId: string,
    nextTitle: string,
    nextNotes: string,
    keepalive = false,
  ) => {
    flushChangesRef.current(targetId, nextTitle, nextNotes, keepalive);
  };

  useEffect(() => {
    if (lastSavedRef.current.id !== todo.id) {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      flushChangesRef.current(
        lastSavedRef.current.id,
        draftRef.current.title,
        draftRef.current.notes,
      );
      setTitle(todo.title);
      setNotes(todo.notes);
      setNewSubtaskTitle('');
      setEditingSubtaskId(null);
      setEditingSubtaskTitle('');
      setNewTagInput('');
      skipFlushTodoIdRef.current = null;
      lastSavedRef.current = { id: todo.id, title: todo.title, notes: todo.notes };
      draftRef.current = { id: todo.id, title: todo.title, notes: todo.notes };
      return;
    }

    if (timerRef.current === null) {
      if (todo.title !== lastSavedRef.current.title) {
        setTitle(todo.title);
        lastSavedRef.current.title = todo.title;
        draftRef.current.title = todo.title;
      }
      if (todo.notes !== lastSavedRef.current.notes) {
        setNotes(todo.notes);
        lastSavedRef.current.notes = todo.notes;
        draftRef.current.notes = todo.notes;
      }
    }
  }, [todo.id, todo.title, todo.notes]);

  const scheduleAutoSave = (nextTitle: string, nextNotes: string) => {
    if (skipFlushTodoIdRef.current === todo.id) {
      skipFlushTodoIdRef.current = null;
    }
    draftRef.current = { id: todo.id, title: nextTitle, notes: nextNotes };
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const targetId = todo.id;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      flushChangesRef.current(targetId, nextTitle, nextNotes);
    }, 320);
  };

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (skipFlushTodoIdRef.current === lastSavedRef.current.id) return;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      flushChangesRef.current(
        lastSavedRef.current.id,
        draftRef.current.title,
        draftRef.current.notes,
        true,
      );
    };

    isMountedRef.current = true;
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (skipFlushTodoIdRef.current !== lastSavedRef.current.id) {
        flushChangesRef.current(
          lastSavedRef.current.id,
          draftRef.current.title,
          draftRef.current.notes,
        );
      }
    };
  }, []);

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingSubtaskRef.current) return;
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;

    const targetTodoId = todo.id;
    isAddingSubtaskRef.current = true;
    setIsAddingSubtask(true);
    try {
      const ok = await onAddSubtask(targetTodoId, trimmed);
      if (ok && isMountedRef.current && draftRef.current.id === targetTodoId) {
        setNewSubtaskTitle('');
      }
    } finally {
      isAddingSubtaskRef.current = false;
      if (isMountedRef.current) setIsAddingSubtask(false);
    }
  };

  const tomorrowStr = useMemo(() => addDaysToDateString(todayStr, 1), [todayStr]);
  const createdFormatted = useMemo(
    () => formatCreatedAt(todo.createdAt, meta.intlLocale),
    [todo.createdAt, meta.intlLocale],
  );
  const currentTags = todo.tags ?? [];

  useEffect(() => {
    void todo.id;
    setSpellState({ loading: false, field: 'notes', result: null });
  }, [todo.id]);

  const handleCheckSingleSpell = async () => {
    const field: 'title' | 'notes' = notes.trim().length > 0 ? 'notes' : 'title';
    const targetText = field === 'notes' ? notes : title;
    if (!targetText.trim()) return;
    setSpellState({ loading: true, field, result: null });
    try {
      const result = await api.spellcheckText(targetText, lang);
      if (isMountedRef.current) {
        setSpellState({ loading: false, field, result });
      }
    } catch {
      if (isMountedRef.current) {
        setSpellState({ loading: false, field, result: null });
      }
    }
  };

  const handleApplySingleSpellIssue = (issue: SpellIssue, replacement: string) => {
    const isNotes = spellState.field === 'notes';
    const current = isNotes ? notes : title;
    const next =
      issue.action === 'delete'
        ? current.slice(0, issue.startUtf16) + current.slice(issue.endUtf16)
        : current.slice(0, issue.startUtf16) + replacement + current.slice(issue.endUtf16);
    if (isNotes) {
      setNotes(next);
      scheduleAutoSave(title, next);
    } else {
      const cleaned = next.replace(/[\r\n]+/g, ' ');
      setTitle(cleaned);
      scheduleAutoSave(cleaned, notes);
    }
    setSpellState({ loading: false, field: spellState.field, result: null });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newTagInput.trim();
    if (!raw) return;
    const rawTokens = raw.split(/[,;\s]+/).filter(Boolean);
    const merged = sanitizeTags([...currentTags, ...rawTokens]);
    setNewTagInput('');
    if (merged.length !== currentTags.length) {
      void onUpdate(todo.id, { tags: merged });
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    void onUpdate(todo.id, { tags: currentTags.filter((tg) => tg !== tagToRemove) });
  };

  const handleCommitEditSubtask = (sub: Subtask) => {
    const next = editingSubtaskTitle.trim();
    setEditingSubtaskId(null);
    if (next && next !== sub.title) {
      void onRenameSubtask?.(todo.id, sub.id, next);
    }
  };

  useLayoutEffect(() => {
    void title;
    const titleEl = titleTextareaRef.current;
    if (titleEl) {
      titleEl.style.height = '0px';
      titleEl.style.height = `${Math.max(28, titleEl.scrollHeight)}px`;
    }
  }, [title]);

  useLayoutEffect(() => {
    void notes;
    const notesEl = notesTextareaRef.current;
    if (notesEl) {
      notesEl.style.height = '0px';
      const nextHeight = Math.min(180, Math.max(84, notesEl.scrollHeight));
      notesEl.style.height = `${nextHeight}px`;
    }
  }, [notes]);

  useEffect(() => {
    const syncHeights = () => {
      const titleEl = titleTextareaRef.current;
      if (titleEl) {
        titleEl.style.height = '0px';
        titleEl.style.height = `${Math.max(28, titleEl.scrollHeight)}px`;
      }
      const notesEl = notesTextareaRef.current;
      if (notesEl) {
        notesEl.style.height = '0px';
        const nextHeight = Math.min(180, Math.max(84, notesEl.scrollHeight));
        notesEl.style.height = `${nextHeight}px`;
      }
    };
    window.addEventListener('resize', syncHeights);
    return () => window.removeEventListener('resize', syncHeights);
  }, []);

  return (
    <aside
      aria-label={todo.title}
      data-testid="todo-detail-panel"
      data-closing={isClosing ? 'true' : 'false'}
      className={`${
        isClosing ? 'animate-slide-out-right pointer-events-none' : 'animate-slide-in-right'
      } fixed top-10 bottom-0 end-0 z-30 flex w-full max-w-[min(392px,calc(100vw-24px))] flex-col border-s border-[var(--border)] bg-[var(--surface)] shadow-2xl lg:relative lg:top-auto lg:bottom-auto lg:z-auto lg:h-full lg:w-[368px] lg:shadow-none xl:w-[392px] shrink-0`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onToggleComplete
                ? onToggleComplete(todo.id, !todo.completed)
                : void onUpdate(todo.id, { completed: !todo.completed })
            }
            aria-pressed={todo.completed}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] ag-hover-card-glow transition-colors whitespace-nowrap"
          >
            <span
              className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                todo.completed
                  ? 'app-accent-bg ag-accent-auto-fg'
                  : 'border-[var(--app-text-muted)]/60'
              }`}
              style={
                todo.completed
                  ? {
                      backgroundColor: 'var(--app-accent)',
                      borderColor: 'var(--app-accent)',
                      color: 'var(--app-accent-fg-auto)',
                    }
                  : undefined
              }
            >
              {todo.completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
            </span>
            <span>{todo.completed ? t.markCompletedDone : t.markComplete}</span>
          </button>

          <button
            type="button"
            onClick={() => void onUpdate(todo.id, { pinned: !todo.pinned })}
            aria-label={todo.pinned ? t.unpinLabel : t.pinLabel}
            aria-pressed={todo.pinned}
            title={todo.pinned ? t.unpinLabel : t.pinLabel}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              todo.pinned
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]'
                : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Pin className={`h-3.5 w-3.5 ${todo.pinned ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => void onUpdate(todo.id, { important: !todo.important })}
            aria-label={t.important}
            aria-pressed={todo.important}
            title={t.important}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] transition-colors ${
              todo.important
                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                : 'bg-[var(--canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className={`h-4 w-4 ${todo.important ? 'fill-current' : ''}`} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (timerRef.current) {
              window.clearTimeout(timerRef.current);
              timerRef.current = null;
            }
            flushChangesFor(todo.id, title, notes);
            onClose();
          }}
          aria-label={t.closeMenu}
          title={t.closeMenu}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-secondary)] ag-hover-card-glow hover:text-[var(--text-primary)] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-3.5">
        <div className="space-y-2">
          <textarea
            ref={titleTextareaRef}
            rows={1}
            value={title}
            onChange={(e) => {
              const val = e.target.value.replace(/[\r\n]+/g, ' ');
              setTitle(val);
              scheduleAutoSave(val, notes);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              if (!title.trim()) {
                const fallbackTitle = lastSavedRef.current.title;
                setTitle(fallbackTitle);
                draftRef.current.title = fallbackTitle;
                flushChangesFor(todo.id, fallbackTitle, notes);
              } else {
                flushChangesFor(todo.id, title, notes);
              }
            }}
            maxLength={300}
            spellCheck
            lang={meta.intlLocale}
            aria-label={t.taskTitlePlaceholder}
            placeholder={t.taskTitlePlaceholder}
            className={`block w-full resize-none overflow-hidden bg-transparent font-display text-lg font-semibold leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none break-words ${
              todo.completed ? 'line-through text-[var(--text-muted)]' : ''
            }`}
          />

          <textarea
            ref={notesTextareaRef}
            value={notes}
            onChange={(e) => {
              const val = e.target.value;
              setNotes(val);
              setSpellState((prev) => (prev.result ? { ...prev, result: null } : prev));
              scheduleAutoSave(title, val);
            }}
            onBlur={() => flushChangesFor(todo.id, title, notes)}
            rows={3}
            maxLength={10000}
            spellCheck
            lang={meta.intlLocale}
            aria-label={t.notesPlaceholder}
            placeholder={t.notesPlaceholder}
            className="w-full resize-y min-h-[84px] max-h-[280px] rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-strong)] focus:outline-none"
          />

          {(notes.trim().length > 0 || title.trim().length > 0) && (
            <div className="space-y-2">
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  data-testid="detail-spellcheck-btn"
                  disabled={spellState.loading}
                  onClick={() => void handleCheckSingleSpell()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--text-muted)] transition-colors ag-hover-crisp disabled:opacity-50"
                >
                  {spellState.loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--app-accent-text)]" />
                  ) : (
                    <SpellCheck2 className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                  )}
                  <span>{t.spellcheckButtonLabel}</span>
                </button>
              </div>

              {spellState.result && (
                <div
                  data-testid="detail-spellcheck-result"
                  className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-2.5 text-xs"
                >
                  {!spellState.result.available ? (
                    <div className="space-y-1.5">
                      <p className="font-medium text-[var(--text-primary)]">
                        {t.spellcheckPackMissingTitle}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.agendameaWindow?.openExternalUrl) {
                            void window.agendameaWindow.openExternalUrl(
                              'ms-settings:regionlanguage',
                            );
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--app-accent-text)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>{t.spellcheckOpenLanguageSettings}</span>
                      </button>
                    </div>
                  ) : spellState.result.issues.length === 0 ? (
                    <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t.spellcheckNoIssues}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSpellState({ loading: false, field: 'notes', result: null })
                        }
                        aria-label={t.closeMenu}
                        className="cursor-pointer text-[var(--text-muted)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          {t.spellcheckIssuesCount.replace(
                            '{count}',
                            String(spellState.result.issues.length),
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSpellState({ loading: false, field: 'notes', result: null })
                          }
                          aria-label={t.closeMenu}
                          className="cursor-pointer text-[var(--text-muted)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {spellState.result.issues.slice(0, 6).map((issue) => (
                        <div
                          key={`${issue.startUtf16}-${issue.word}`}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <span className="rounded bg-rose-500/12 px-1.5 py-0.5 font-medium text-rose-700 line-through dark:text-rose-300">
                            {issue.word}
                          </span>
                          {issue.suggestions.slice(0, 3).map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => handleApplySingleSpellIssue(issue, sug)}
                              className="cursor-pointer rounded border border-[var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)]"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <TodoSubtaskList
          todoId={todo.id}
          subtasks={todo.subtasks}
          newSubtaskTitle={newSubtaskTitle}
          isAddingSubtask={isAddingSubtask}
          editingSubtaskId={editingSubtaskId}
          editingSubtaskTitle={editingSubtaskTitle}
          onChangeNewSubtaskTitle={setNewSubtaskTitle}
          onAddSubtask={(e) => void handleAddSubtask(e)}
          onToggleSubtask={onToggleSubtask}
          onStartEditSubtask={(sub) => {
            setEditingSubtaskId(sub.id);
            setEditingSubtaskTitle(sub.title);
          }}
          onChangeEditSubtaskTitle={setEditingSubtaskTitle}
          onCancelEditSubtask={() => setEditingSubtaskId(null)}
          onCommitEditSubtask={handleCommitEditSubtask}
          onDeleteSubtask={onDeleteSubtask}
          onOpenContextMenu={(e, subtask) =>
            setSubtaskCtxMenu({ x: e.clientX, y: e.clientY, subtask })
          }
        />

        <TodoTagsSection
          tags={currentTags}
          newTagInput={newTagInput}
          onChangeNewTagInput={setNewTagInput}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
        />

        <div className="h-px bg-[var(--border)]" />

        <TodoScheduleSection
          todo={todo}
          categories={categories}
          todayStr={todayStr}
          tomorrowStr={tomorrowStr}
          onUpdate={onUpdate}
        />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--text-muted)]">
        <span
          className="min-w-0 truncate"
          title={createdFormatted ? `${t.createdPrefix}: ${createdFormatted}` : undefined}
        >
          {createdFormatted ? `${t.createdPrefix}: ${createdFormatted}` : ''}
        </span>
        <button
          type="button"
          onClick={() => {
            skipFlushTodoIdRef.current = todo.id;
            if (timerRef.current) {
              window.clearTimeout(timerRef.current);
              timerRef.current = null;
            }
            onDelete(todo.id);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 ag-hover-danger-glow transition-colors whitespace-nowrap"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t.deleteToTrashButton}</span>
        </button>
      </div>

      {subtaskCtxMenu && (
        <ContextMenu
          testId="subtask-context-menu"
          x={subtaskCtxMenu.x}
          y={subtaskCtxMenu.y}
          onClose={() => setSubtaskCtxMenu(null)}
          items={[
            {
              id: 'toggle',
              label: subtaskCtxMenu.subtask.completed ? t.markCompletedDone : t.markComplete,
              icon: <Check className="h-3.5 w-3.5" />,
              onSelect: () =>
                void onToggleSubtask(
                  todo.id,
                  subtaskCtxMenu.subtask.id,
                  !subtaskCtxMenu.subtask.completed,
                ),
            },
            {
              id: 'rename',
              label: t.ctxRename,
              icon: <Pencil className="h-3.5 w-3.5" />,
              onSelect: () => {
                setEditingSubtaskId(subtaskCtxMenu.subtask.id);
                setEditingSubtaskTitle(subtaskCtxMenu.subtask.title);
              },
            },
            {
              id: 'copy',
              label: t.ctxCopyTitle,
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () => {
                void navigator.clipboard?.writeText?.(subtaskCtxMenu.subtask.title).catch(() => {
                  /* ignore */
                });
              },
            },
            { id: 'div-1', divider: true },
            {
              id: 'delete',
              label: t.ctxDeleteSubtask,
              icon: <Trash2 className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => void onDeleteSubtask(todo.id, subtaskCtxMenu.subtask.id),
            },
          ]}
        />
      )}
    </aside>
  );
});
