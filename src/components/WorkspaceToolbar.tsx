import {
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  Columns3,
  Hash,
  List,
  SlidersHorizontal,
  SpellCheck2,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import { workspaceUiStore } from '../store/workspaceUiStore';
import type { LayoutMode, SortOption, StatusFilter } from '../types';
import { DatePickerField } from './DatePickerField';

interface WorkspaceToolbarProps {
  isCompletedView: boolean;
  statusFilter: StatusFilter;
  layoutMode: LayoutMode;
  tagFilter: string | null;
  completedCountInView: number;
  searchQuery: string;
  searchDateFrom: string;
  searchDateTo: string;
  isDateFilterOpen: boolean;
  hasDateRangeFilter: boolean;
  showDateRangeBar: boolean;
  sortBy: SortOption;
  onChangeStatusFilter: (next: StatusFilter) => void;
  onChangeLayoutMode: (next: LayoutMode) => void;
  onClearTagFilter: () => void;
  onClearCompleted: () => void;
  onToggleDateFilter: () => void;
  onChangeDateFrom: (val: string) => void;
  onChangeDateTo: (val: string) => void;
  onClearDateRange: () => void;
  onCloseDateRangeBar: () => void;
  onChangeSortBy: (next: SortOption) => void;
}

export const WorkspaceToolbar = React.memo(function WorkspaceToolbar({
  isCompletedView,
  statusFilter,
  layoutMode,
  tagFilter,
  completedCountInView,
  searchQuery,
  searchDateFrom,
  searchDateTo,
  isDateFilterOpen,
  hasDateRangeFilter,
  showDateRangeBar,
  sortBy,
  onChangeStatusFilter,
  onChangeLayoutMode,
  onClearTagFilter,
  onClearCompleted,
  onToggleDateFilter,
  onChangeDateFrom,
  onChangeDateTo,
  onClearDateRange,
  onCloseDateRangeBar,
  onChangeSortBy,
}: WorkspaceToolbarProps) {
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }>({ left: 0, top: 0, origin: 'top-right' });
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelW = popoverRef.current?.offsetWidth || 284;
    const panelH = popoverRef.current?.offsetHeight || 220;
    const isRtl = document.documentElement.dir === 'rtl';

    let left = isRtl ? rect.left : rect.right - panelW;
    const alignEnd = !isRtl;
    left = Math.min(Math.max(pad, left), Math.max(pad, vw - panelW - pad));

    const spaceBelow = vh - rect.bottom - pad - 6;
    const spaceAbove = rect.top - pad - 6;
    const openUpward = spaceBelow < panelH && spaceAbove > spaceBelow;
    const top = openUpward
      ? Math.max(pad, rect.top - panelH - 6)
      : Math.min(Math.max(pad, vh - panelH - pad), rect.bottom + 6);

    const origin =
      openUpward && alignEnd
        ? 'bottom-right'
        : openUpward
          ? 'bottom-left'
          : alignEnd
            ? 'top-right'
            : 'top-left';

    setPopoverStyle({ left, top, origin });
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updatePopoverPosition();
    const raf = window.requestAnimationFrame(updatePopoverPosition);
    return () => window.cancelAnimationFrame(raf);
  }, [menuOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (
        target &&
        !menuContainerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMenuOpen(false);
        triggerBtnRef.current?.focus();
        return;
      }
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'Home' ||
        event.key === 'End'
      ) {
        const items = Array.from(
          popoverRef.current?.querySelectorAll<HTMLButtonElement>(
            'button[role="menuitemradio"], button[role="menuitem"]',
          ) ?? [],
        );
        if (items.length === 0) return;
        event.preventDefault();
        const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIdx = 0;
        if (event.key === 'ArrowDown') {
          nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % items.length;
        } else if (event.key === 'ArrowUp') {
          nextIdx = currentIdx <= 0 ? items.length - 1 : currentIdx - 1;
        } else if (event.key === 'End') {
          nextIdx = items.length - 1;
        }
        items[nextIdx]?.focus();
      }
    };
    const handleViewportChange = () => updatePopoverPosition();
    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [menuOpen, updatePopoverPosition]);

  const sortOptions: ReadonlyArray<{ id: SortOption; label: string }> = [
    { id: 'manual', label: t.sortCustom },
    { id: 'priority', label: t.sortPriority },
    { id: 'dueDate', label: t.sortDueDate },
    { id: 'newest', label: t.sortNewest },
  ];

  const statusOptions: ReadonlyArray<{ id: StatusFilter; label: string }> = [
    { id: 'all', label: t.filterAll },
    { id: 'active', label: t.filterActive },
    { id: 'completed', label: t.filterCompleted },
  ];

  const activeStatusLabel =
    statusFilter === 'active'
      ? t.filterActive
      : statusFilter === 'completed'
        ? t.filterCompleted
        : t.filterAll;
  const activeSortLabel = sortOptions.find((opt) => opt.id === sortBy)?.label ?? t.sortCustom;
  const hasCustomFilterOrSort = (!isCompletedView && statusFilter !== 'all') || sortBy !== 'manual';

  // Localized compact trigger label: shows active status (or active sort in Completed view / custom sort)
  const triggerLabel = isCompletedView
    ? activeSortLabel
    : statusFilter !== 'all'
      ? activeStatusLabel
      : sortBy !== 'manual'
        ? activeSortLabel
        : t.filterAll;

  const menuPresence = useAnimatedPresence(menuOpen, 140);
  const dateRangePresence = useAnimatedPresence(showDateRangeBar, 170);

  return (
    <>
      <div
        data-gradient-transparent="true"
        className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] pt-0.5"
      >
        {/* Left: Boxless Hairline-Underline 3-Way Layout Switcher */}
        <div
          role="tablist"
          aria-label={t.viewList}
          data-testid="layout-mode-switcher"
          className="flex min-w-0 items-center gap-3 @[540px]:gap-5"
        >
          {(
            [
              { id: 'list', label: t.viewList, Icon: List },
              { id: 'kanban', label: t.viewKanban, Icon: Columns3 },
              { id: 'calendar', label: t.viewCalendar, Icon: CalendarIcon },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = layoutMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                title={label}
                aria-label={label}
                data-testid={`layout-tab-${id}`}
                aria-selected={active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChangeLayoutMode(id)}
                className={`ag-subtab-btn relative inline-flex items-center gap-1.5 pb-2.5 pt-1 text-xs font-medium whitespace-nowrap ${
                  active
                    ? 'text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className={active ? 'inline' : 'hidden sm:inline'}>{label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-px h-[1.5px] bg-[var(--text-primary)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Single-Row Minimal Controls (Optional #tag + Date Range Icon + Unified Filter/Sort Popover) */}
        <div className="flex shrink-0 items-center gap-1.5 pb-1.5">
          {tagFilter && (
            <button
              type="button"
              onClick={onClearTagFilter}
              title={`#${tagFilter}`}
              className="inline-flex h-7 max-w-[116px] items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-2 text-xs font-medium text-[var(--text-primary)] transition-colors"
            >
              <Hash className="h-3 w-3 shrink-0 text-[var(--app-accent-text)]" />
              <span className="truncate">{tagFilter}</span>
              <X className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
            </button>
          )}

          <button
            type="button"
            data-testid="tasks-batch-spellcheck-btn"
            aria-label={t.spellcheckBatchTitle}
            onClick={() => workspaceUiStore.setIsSpellcheckModalOpen(true)}
            title={t.spellcheckBatchTitle}
            className="relative inline-flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] transition-colors ag-hover-crisp"
          >
            <SpellCheck2 className="h-3.5 w-3.5 shrink-0" />
          </button>

          <button
            type="button"
            data-testid="tasks-date-range-toggle"
            aria-pressed={showDateRangeBar}
            aria-label={t.taskDateRangeFilterButton}
            onClick={onToggleDateFilter}
            title={t.taskDateRangeFilterButton}
            className={`relative inline-flex h-7 w-7 cursor-pointer items-center justify-center transition-colors ${
              hasDateRangeFilter || isDateFilterOpen
                ? 'text-[var(--app-accent-text)]'
                : 'text-[var(--app-text-muted)] ag-hover-crisp'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
            {hasDateRangeFilter && (
              <span
                aria-hidden="true"
                className="absolute end-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
              />
            )}
          </button>

          <div ref={menuContainerRef} className="relative">
            <button
              ref={triggerBtnRef}
              type="button"
              data-testid="workspace-display-menu-toggle"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-controls={popoverId}
              title={`${activeStatusLabel} · ${activeSortLabel}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                menuOpen || hasCustomFilterOrSort
                  ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] ag-hover-card-glow hover:text-[var(--app-text)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span className="max-w-[104px] truncate">{triggerLabel}</span>
              {hasCustomFilterOrSort && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                />
              )}
              <ChevronDown
                aria-hidden="true"
                className={`h-3 w-3 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuPresence.shouldRender &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={popoverRef}
                  id={popoverId}
                  role="menu"
                  data-testid="workspace-display-popover"
                  data-menu-origin={popoverStyle.origin}
                  style={{
                    position: 'fixed',
                    left: `${popoverStyle.left}px`,
                    top: `${popoverStyle.top}px`,
                    zIndex: 45,
                  }}
                  className={`app-menu-surface ag-menu-panel min-w-[276px] w-max max-w-[min(344px,calc(100vw-16px))] max-h-[calc(100vh-16px)] overflow-y-auto p-1.5 space-y-1.5 ${
                    menuPresence.isClosing
                      ? 'animate-context-menu-out pointer-events-none'
                      : 'animate-context-menu'
                  }`}
                >
                  {!isCompletedView && (
                    <fieldset
                      aria-label={t.filterAll}
                      className="flex items-center justify-between gap-1 border-0 border-b border-[var(--border)]/80 px-1 pb-1"
                    >
                      {statusOptions.map((tab) => {
                        const active = statusFilter === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="menuitemradio"
                            data-testid={`status-filter-${tab.id}`}
                            aria-checked={active}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onChangeStatusFilter(tab.id)}
                            className={`relative flex-1 cursor-pointer rounded-md px-2.5 py-1.5 text-center text-[11.5px] font-medium whitespace-nowrap transition-colors ${
                              active
                                ? 'text-[var(--app-text)] font-semibold'
                                : 'text-[var(--app-text-muted)] ag-hover-surface'
                            }`}
                          >
                            <span>{tab.label}</span>
                            {active && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-2.5 -bottom-[5px] h-[1.5px] bg-[var(--text-primary)]"
                              />
                            )}
                          </button>
                        );
                      })}
                    </fieldset>
                  )}

                  <div className="space-y-0.5">
                    {sortOptions.map((opt) => {
                      const selected = sortBy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          data-selected={selected ? 'true' : undefined}
                          data-testid={`sort-option-${opt.id}`}
                          onClick={() => {
                            onChangeSortBy(opt.id);
                            setMenuOpen(false);
                          }}
                          className="ag-menu-item"
                        >
                          <span className="truncate">{opt.label}</span>
                          {selected && (
                            <Check className="ms-2 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {completedCountInView > 0 && (
                    <div className="border-t border-[var(--border)]/70 pt-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="toolbar-clear-completed-btn"
                        onClick={() => {
                          setMenuOpen(false);
                          onClearCompleted();
                        }}
                        className="ag-menu-item ag-menu-item-danger font-medium"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {t.clearCompleted} ({completedCountInView})
                          </span>
                        </span>
                      </button>
                    </div>
                  )}
                </div>,
                document.body,
              )}
          </div>
        </div>
      </div>

      {/* Search / All-Tasks Date Range Filter Bar */}
      {dateRangePresence.shouldRender && (
        <div
          data-testid="tasks-date-range-bar"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5 ${
            dateRangePresence.isClosing
              ? 'animate-fade-out pointer-events-none'
              : 'animate-tab-enter'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <CalendarIcon className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
              <span>{t.taskDateRangeFilterButton}</span>
            </span>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>{t.trashDateFrom}</span>
              <DatePickerField
                compact
                testId="tasks-date-from"
                value={searchDateFrom}
                onChange={onChangeDateFrom}
                ariaLabel={t.trashDateFrom}
              />
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>{t.trashDateTo}</span>
              <DatePickerField
                compact
                testId="tasks-date-to"
                value={searchDateTo}
                onChange={onChangeDateTo}
                ariaLabel={t.trashDateTo}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {hasDateRangeFilter && (
              <button
                type="button"
                data-testid="tasks-date-clear"
                onClick={onClearDateRange}
                className="h-7 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] ag-hover-card-glow hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
              >
                {t.clearDate}
              </button>
            )}
            {!searchQuery.trim() && (
              <button
                type="button"
                onClick={onCloseDateRangeBar}
                aria-label={t.closeMenu}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] ag-hover-glow hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
});
