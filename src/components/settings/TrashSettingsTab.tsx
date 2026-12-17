import { Clock, RotateCcw, Search, Trash2, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { Category, Todo, TrashAutoPurgeDays } from '../../types';
import { matchesLocaleQuery } from '../../utils/todoLogic';
import { ColorDot } from '../ColorDot';
import { ConfirmDialog } from '../ConfirmDialog';
import { DatePickerField } from '../DatePickerField';
import { InfoTooltip } from '../InfoTooltip';
import { SelectField } from '../SelectField';

type TrashTypeFilter = 'all' | 'todos' | 'categories';
type TrashSortOrder = 'newest' | 'oldest' | 'az' | 'za';

function extractDeletedDay(iso: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDeletedMs(iso: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export interface TrashSettingsTabProps {
  trashedCategories: Category[];
  trashedTodos: Todo[];
  completedTodoCount?: number;
  trashAutoPurgeDays?: TrashAutoPurgeDays;
  onChangeTrashAutoPurgeDays?: (days: TrashAutoPurgeDays) => void;
  onClearAllCompleted?: () => Promise<void>;
  onRestoreTodo: (id: string) => Promise<void>;
  onPermanentDeleteTodo: (id: string) => Promise<void>;
  onRestoreCategory: (id: string) => Promise<void>;
  onPermanentDeleteCategory: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onRestoreAllTrash?: () => Promise<void>;
  onRestoreAllTrashedTodos?: () => Promise<void>;
  onRestoreAllTrashedCategories?: () => Promise<void>;
  formatTimestamp: (iso: string | null) => string;
}

export const TrashSettingsTab = React.memo(function TrashSettingsTab({
  trashedCategories,
  trashedTodos,
  completedTodoCount = 0,
  trashAutoPurgeDays = 30,
  onChangeTrashAutoPurgeDays,
  onClearAllCompleted,
  onRestoreTodo,
  onPermanentDeleteTodo,
  onRestoreCategory,
  onPermanentDeleteCategory,
  onEmptyTrash,
  onRestoreAllTrash,
  onRestoreAllTrashedTodos,
  onRestoreAllTrashedCategories,
  formatTimestamp,
}: TrashSettingsTabProps) {
  const { t, meta } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TrashTypeFilter>('all');
  const [sortOrder, setSortOrder] = useState<TrashSortOrder>('newest');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmMoveCompleted, setConfirmMoveCompleted] = useState(false);
  const [pendingSingleDelete, setPendingSingleDelete] = useState<{
    kind: 'todo' | 'category';
    id: string;
    name: string;
  } | null>(null);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);
  const [isClearingCompleted, setIsClearingCompleted] = useState(false);
  const [isRestoringAll, setIsRestoringAll] = useState(false);
  const [isRestoringCategories, setIsRestoringCategories] = useState(false);
  const [isRestoringTodos, setIsRestoringTodos] = useState(false);
  const [busyTrashIds, setBusyTrashIds] = useState<Set<string>>(() => new Set());
  const isMountedRef = useRef(true);
  const busyTrashRef = useRef<Set<string>>(new Set());
  const bulkOpInFlightRef = useRef(false);
  const isBulkBusy = isEmptyingTrash || isRestoringAll || isRestoringCategories || isRestoringTodos;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const trashCount = trashedCategories.length + trashedTodos.length;
  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    typeFilter !== 'all' ||
    dateFrom.length > 0 ||
    dateTo.length > 0;

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setTypeFilter('all');
    setDateFrom('');
    setDateTo('');
  }, []);

  const filteredCategories = useMemo(() => {
    if (typeFilter === 'todos') return [];
    const q = searchQuery.trim();
    const list = trashedCategories.filter((cat) => {
      if (q && !matchesLocaleQuery(cat.name, q)) return false;
      if (dateFrom || dateTo) {
        const day = extractDeletedDay(cat.deletedAt);
        if (!day) return false;
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortOrder === 'oldest') return parseDeletedMs(a.deletedAt) - parseDeletedMs(b.deletedAt);
      if (sortOrder === 'az') {
        return a.name.localeCompare(b.name, meta.intlLocale, { sensitivity: 'base' });
      }
      if (sortOrder === 'za') {
        return b.name.localeCompare(a.name, meta.intlLocale, { sensitivity: 'base' });
      }
      return parseDeletedMs(b.deletedAt) - parseDeletedMs(a.deletedAt);
    });
  }, [trashedCategories, typeFilter, searchQuery, dateFrom, dateTo, sortOrder, meta.intlLocale]);

  const filteredTodos = useMemo(() => {
    if (typeFilter === 'categories') return [];
    const q = searchQuery.trim();
    const list = trashedTodos.filter((todo) => {
      if (q) {
        const tagText = (todo.tags ?? []).join(' ');
        if (
          !matchesLocaleQuery(todo.title, q) &&
          !matchesLocaleQuery(todo.notes, q) &&
          !matchesLocaleQuery(tagText, q)
        ) {
          return false;
        }
      }
      if (dateFrom || dateTo) {
        const day = extractDeletedDay(todo.deletedAt);
        if (!day) return false;
        if (dateFrom && day < dateFrom) return false;
        if (dateTo && day > dateTo) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortOrder === 'oldest') return parseDeletedMs(a.deletedAt) - parseDeletedMs(b.deletedAt);
      if (sortOrder === 'az') {
        return a.title.localeCompare(b.title, meta.intlLocale, { sensitivity: 'base' });
      }
      if (sortOrder === 'za') {
        return b.title.localeCompare(a.title, meta.intlLocale, { sensitivity: 'base' });
      }
      return parseDeletedMs(b.deletedAt) - parseDeletedMs(a.deletedAt);
    });
  }, [trashedTodos, typeFilter, searchQuery, dateFrom, dateTo, sortOrder, meta.intlLocale]);

  const filteredTotal = filteredCategories.length + filteredTodos.length;

  const runTrashItemOp = useCallback(async (key: string, op: () => Promise<void>) => {
    if (busyTrashRef.current.has(key) || bulkOpInFlightRef.current) return;
    busyTrashRef.current.add(key);
    setBusyTrashIds(new Set(busyTrashRef.current));
    try {
      await op();
    } catch {
      // Error feedback handled by parent handler
    } finally {
      busyTrashRef.current.delete(key);
      if (isMountedRef.current) {
        setBusyTrashIds(new Set(busyTrashRef.current));
      }
    }
  }, []);

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-setting-id="trash-main">
      {/* Header & Global Trash Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
        <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">{t.trashIntroDesc}</p>

        {trashCount > 0 && (
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            {onRestoreAllTrash && (
              <button
                type="button"
                data-testid="trash-restore-all-btn"
                disabled={isBulkBusy}
                onClick={() => {
                  if (bulkOpInFlightRef.current) return;
                  bulkOpInFlightRef.current = true;
                  void (async () => {
                    setIsRestoringAll(true);
                    try {
                      await onRestoreAllTrash();
                    } catch {
                      // Error feedback handled by parent handler
                    } finally {
                      bulkOpInFlightRef.current = false;
                      if (isMountedRef.current) setIsRestoringAll(false);
                    }
                  })();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.trashRestoreAllButton}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="trash-empty-open-btn"
              disabled={isBulkBusy}
              onClick={() => setConfirmEmptyTrash(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 ag-hover-danger-glow disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.emptyTrashButton}</span>
            </button>
          </div>
        )}
      </div>

      {/* Retention Policy & Clear Completed (Directly Visible) */}
      {(onChangeTrashAutoPurgeDays || onClearAllCompleted) && (
        <section
          aria-label={t.generalTrashAutoPurgeTitle}
          data-setting-id="trash-retention"
          data-testid="trash-retention-card"
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
        >
          {onChangeTrashAutoPurgeDays && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Clock className="h-4 w-4 text-[var(--app-text-muted)] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-[var(--app-text)]">
                      {t.generalTrashAutoPurgeTitle}
                    </p>
                    <InfoTooltip text={t.trashAutoPurgeTooltip} testId="trash-auto-purge-info" />
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                    {t.generalTrashAutoPurgeDesc}
                  </p>
                </div>
              </div>
              <SelectField
                data-testid="general-trash-purge-select"
                value={trashAutoPurgeDays}
                onChange={(e) =>
                  onChangeTrashAutoPurgeDays(Number(e.target.value) as TrashAutoPurgeDays)
                }
                wrapperClassName="w-full @[440px]:w-auto @[440px]:min-w-[12.5rem] shrink-0"
              >
                <option value={0}>{t.generalTrashPurgeNever}</option>
                <option value={7}>{t.generalTrashPurge7}</option>
                <option value={30}>{t.generalTrashPurge30}</option>
                <option value={90}>{t.generalTrashPurge90}</option>
              </SelectField>
            </div>
          )}

          {onClearAllCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[var(--app-text)]">
                  {t.moveCompletedToTrashTitle}
                </p>
                <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">
                  {completedTodoCount > 0
                    ? `${completedTodoCount} ${t.completedCountLabel}`
                    : t.moveCompletedToTrashEmptyDesc}
                </p>
              </div>
              <button
                type="button"
                data-testid="trash-move-completed-btn"
                disabled={completedTodoCount === 0 || isClearingCompleted}
                onClick={() => setConfirmMoveCompleted(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow disabled:opacity-40 transition whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
                <span>{isClearingCompleted ? t.movingButton : t.moveButton}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Clean Deleted Items List */}
      <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-5">
        {trashCount === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <Trash2 className="mb-2.5 h-6 w-6 text-[var(--app-text-muted)]" />
            <p className="font-display text-sm font-semibold text-[var(--app-text)]">
              {t.trashEmptyTitle}
            </p>
            <p className="mt-1 text-xs text-[var(--app-text-muted)]">{t.trashEmptyDesc}</p>
          </div>
        ) : (
          <>
            {/* Search, Sort & Filter Controls */}
            <div
              data-testid="trash-controls-bar"
              className="space-y-2.5 border-b border-[var(--app-border)] pb-4"
            >
              <div className="flex flex-col gap-2 @[460px]:flex-row @[460px]:items-center">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-text-muted)]" />
                  <input
                    type="text"
                    data-testid="trash-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.trashSearchPlaceholder}
                    aria-label={t.trashSearchPlaceholder}
                    className="h-8.5 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] ps-8 pe-7 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:border-[var(--app-accent)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      data-testid="trash-search-clear-btn"
                      onClick={() => setSearchQuery('')}
                      aria-label={t.clearSearch}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 p-1 text-[var(--app-text-muted)] ag-hover-crisp"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <SelectField
                  data-testid="trash-sort-select"
                  aria-label={t.trashSortNewest}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as TrashSortOrder)}
                  wrapperClassName="w-full @[460px]:w-44 shrink-0"
                >
                  <option value="newest">{t.trashSortNewest}</option>
                  <option value="oldest">{t.trashSortOldest}</option>
                  <option value="az">{t.trashSortAZ}</option>
                  <option value="za">{t.trashSortZA}</option>
                </SelectField>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <fieldset className="inline-flex flex-wrap items-center gap-1.5 border-0 p-0 m-0">
                  <legend className="sr-only">{t.trashFilterAll}</legend>
                  {(
                    [
                      { id: 'all' as TrashTypeFilter, label: t.trashFilterAll, count: trashCount },
                      {
                        id: 'todos' as TrashTypeFilter,
                        label: t.trashFilterTodos,
                        count: trashedTodos.length,
                      },
                      {
                        id: 'categories' as TrashTypeFilter,
                        label: t.trashFilterCategories,
                        count: trashedCategories.length,
                      },
                    ] as const
                  ).map((item) => {
                    const active = typeFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`trash-filter-${item.id}`}
                        aria-pressed={active}
                        onClick={() => setTypeFilter(item.id)}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono-tabular text-[10.5px] opacity-80">
                          {item.count}
                        </span>
                      </button>
                    );
                  })}
                </fieldset>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                    <span>{t.trashDateFrom}</span>
                    <DatePickerField
                      compact
                      testId="trash-date-from"
                      value={dateFrom}
                      onChange={setDateFrom}
                      ariaLabel={t.trashDateFrom}
                    />
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                    <span>{t.trashDateTo}</span>
                    <DatePickerField
                      compact
                      testId="trash-date-to"
                      value={dateTo}
                      onChange={setDateTo}
                      ariaLabel={t.trashDateTo}
                    />
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      data-testid="trash-clear-filters-btn"
                      onClick={clearFilters}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-card-glow whitespace-nowrap"
                    >
                      <X className="h-3 w-3" />
                      <span>{t.clearDate}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {filteredTotal === 0 ? (
              <div
                data-testid="trash-no-matches"
                className="flex flex-col items-center justify-center px-6 py-8 text-center space-y-2.5"
              >
                <Search className="h-5 w-5 text-[var(--app-text-muted)] opacity-75" />
                <p className="text-xs font-medium text-[var(--app-text)]">
                  {t.trashNoMatchesTitle}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t.clearDate}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {filteredCategories.length > 0 && (
                  <section aria-label={t.categories} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                          {t.categories}
                        </h3>
                        <span className="font-mono-tabular text-xs text-[var(--app-text-muted)]">
                          (
                          {hasActiveFilter
                            ? `${filteredCategories.length}/${trashedCategories.length}`
                            : trashedCategories.length}
                          )
                        </span>
                      </div>
                      {onRestoreAllTrashedCategories && (
                        <button
                          type="button"
                          data-testid="trash-restore-all-categories-btn"
                          disabled={isBulkBusy}
                          onClick={() => {
                            if (bulkOpInFlightRef.current) return;
                            bulkOpInFlightRef.current = true;
                            void (async () => {
                              setIsRestoringCategories(true);
                              try {
                                await onRestoreAllTrashedCategories();
                              } catch {
                                // Error feedback handled by parent handler
                              } finally {
                                bulkOpInFlightRef.current = false;
                                if (isMountedRef.current) setIsRestoringCategories(false);
                              }
                            })();
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--app-accent-text)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{t.trashRestoreAllCategoriesButton}</span>
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
                      {filteredCategories.map((cat) => (
                        <div
                          key={cat.id}
                          data-testid={`trash-category-row-${cat.id}`}
                          className="flex items-center justify-between gap-3 py-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <ColorDot color={cat.color} size="sm" />
                              <p className="truncate text-sm font-medium text-[var(--app-text)]">
                                {cat.name}
                              </p>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
                              {t.deletedPrefix}: {formatTimestamp(cat.deletedAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              disabled={isBulkBusy || busyTrashIds.has(`cat:${cat.id}`)}
                              onClick={() =>
                                void runTrashItemOp(`cat:${cat.id}`, () =>
                                  onRestoreCategory(cat.id),
                                )
                              }
                              aria-label={`${t.restoreItemButton}: ${cat.name}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 whitespace-nowrap"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>{t.restoreItemButton}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBulkBusy || busyTrashIds.has(`cat:${cat.id}`)}
                              onClick={() =>
                                setPendingSingleDelete({
                                  kind: 'category',
                                  id: cat.id,
                                  name: cat.name,
                                })
                              }
                              aria-label={`${t.permanentDeleteTitle}: ${cat.name}`}
                              title={t.permanentDeleteTitle}
                              className="flex h-7 w-7 items-center justify-center text-red-600 dark:text-red-400 ag-hover-danger-glow disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {filteredTodos.length > 0 && (
                  <section aria-label={t.tasksTitle} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                          {t.tasksTitle}
                        </h3>
                        <span className="font-mono-tabular text-xs text-[var(--app-text-muted)]">
                          (
                          {hasActiveFilter
                            ? `${filteredTodos.length}/${trashedTodos.length}`
                            : trashedTodos.length}
                          )
                        </span>
                      </div>
                      {onRestoreAllTrashedTodos && (
                        <button
                          type="button"
                          data-testid="trash-restore-all-todos-btn"
                          disabled={isBulkBusy}
                          onClick={() => {
                            if (bulkOpInFlightRef.current) return;
                            bulkOpInFlightRef.current = true;
                            void (async () => {
                              setIsRestoringTodos(true);
                              try {
                                await onRestoreAllTrashedTodos();
                              } catch {
                                // Error feedback handled by parent handler
                              } finally {
                                bulkOpInFlightRef.current = false;
                                if (isMountedRef.current) setIsRestoringTodos(false);
                              }
                            })();
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--app-accent-text)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{t.trashRestoreAllTodosButton}</span>
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
                      {filteredTodos.map((todo) => (
                        <div
                          key={todo.id}
                          data-testid={`trash-todo-row-${todo.id}`}
                          className="flex items-center justify-between gap-3 py-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p
                              className={`truncate text-sm font-medium ${
                                todo.completed
                                  ? 'line-through text-[var(--app-text-muted)]'
                                  : 'text-[var(--app-text)]'
                              }`}
                            >
                              {todo.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
                              {t.deletedPrefix}: {formatTimestamp(todo.deletedAt)}
                              {todo.subtasks.length > 0
                                ? ` · ${todo.subtasks.length} ${t.subtaskCountUnit}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              disabled={isBulkBusy || busyTrashIds.has(`todo:${todo.id}`)}
                              onClick={() =>
                                void runTrashItemOp(`todo:${todo.id}`, () => onRestoreTodo(todo.id))
                              }
                              aria-label={`${t.restoreItemButton}: ${todo.title}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 whitespace-nowrap"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>{t.restoreItemButton}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBulkBusy || busyTrashIds.has(`todo:${todo.id}`)}
                              onClick={() =>
                                setPendingSingleDelete({
                                  kind: 'todo',
                                  id: todo.id,
                                  name: todo.title,
                                })
                              }
                              aria-label={`${t.permanentDeleteTitle}: ${todo.title}`}
                              title={t.permanentDeleteTitle}
                              className="flex h-7 w-7 items-center justify-center text-red-600 dark:text-red-400 ag-hover-danger-glow disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmEmptyTrash}
        title={t.emptyTrashButton}
        description={t.confirmPermanentDeleteDesc}
        confirmLabel={t.confirmDeleteAllPermanent}
        busy={isEmptyingTrash}
        busyLabel={t.deletingButton}
        tone="danger"
        icon="trash"
        dialogTestId="trash-empty-confirm-dialog"
        confirmTestId="trash-empty-confirm-btn"
        onConfirm={async () => {
          if (isEmptyingTrash || bulkOpInFlightRef.current) return;
          bulkOpInFlightRef.current = true;
          setIsEmptyingTrash(true);
          try {
            await onEmptyTrash();
            if (isMountedRef.current) setConfirmEmptyTrash(false);
          } catch {
            // Error feedback handled by parent handler
          } finally {
            bulkOpInFlightRef.current = false;
            if (isMountedRef.current) setIsEmptyingTrash(false);
          }
        }}
        onCancel={() => setConfirmEmptyTrash(false)}
      />

      <ConfirmDialog
        open={confirmMoveCompleted}
        title={t.moveCompletedToTrashTitle}
        description={t.confirmMoveCompletedDesc}
        confirmLabel={t.moveButton}
        busy={isClearingCompleted}
        busyLabel={t.movingButton}
        tone="danger"
        icon="trash"
        dialogTestId="trash-move-completed-confirm-dialog"
        confirmTestId="trash-move-completed-confirm-btn"
        onConfirm={async () => {
          if (!onClearAllCompleted || isClearingCompleted || bulkOpInFlightRef.current) return;
          bulkOpInFlightRef.current = true;
          setIsClearingCompleted(true);
          try {
            await onClearAllCompleted();
            if (isMountedRef.current) setConfirmMoveCompleted(false);
          } catch {
            // Error feedback handled by parent handler
          } finally {
            bulkOpInFlightRef.current = false;
            if (isMountedRef.current) setIsClearingCompleted(false);
          }
        }}
        onCancel={() => setConfirmMoveCompleted(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingSingleDelete)}
        title={t.permanentDeleteTitle}
        description={
          pendingSingleDelete
            ? `${pendingSingleDelete.name} - ${t.confirmPermanentDeleteDesc}`
            : t.confirmPermanentDeleteDesc
        }
        confirmLabel={t.permanentDeleteTitle}
        tone="danger"
        icon="trash"
        dialogTestId="trash-single-delete-confirm-dialog"
        confirmTestId="trash-single-delete-confirm-btn"
        onConfirm={async () => {
          if (!pendingSingleDelete) return;
          const target = pendingSingleDelete;
          setPendingSingleDelete(null);
          if (target.kind === 'category') {
            await runTrashItemOp(`cat:${target.id}`, () => onPermanentDeleteCategory(target.id));
          } else {
            await runTrashItemOp(`todo:${target.id}`, () => onPermanentDeleteTodo(target.id));
          }
        }}
        onCancel={() => setPendingSingleDelete(null)}
      />
    </div>
  );
});
