import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { useI18n } from '../../i18n/I18nContext';
import { usePreferencesSelector } from '../../store/preferencesStore';
import type { Todo, WeekStartDay } from '../../types';
import { getCachedDateTimeFormatter } from '../../utils/intlCache';
import {
  addDaysToDateString,
  formatDueTimeDisplay,
  normalizeDateRange,
} from '../../utils/todoLogic';
import { ColorDot } from '../ColorDot';
import type { SharedBoardViewProps } from './CompactBoardCard';

interface CalendarDayCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

function buildCalendarGrid(
  year: number,
  monthZeroBased: number,
  todayStr: string,
  weekStartsOn: WeekStartDay = 'monday',
): CalendarDayCell[] {
  const firstDay = new Date(year, monthZeroBased, 1);
  const firstDowJs = firstDay.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const startOffset = weekStartsOn === 'sunday' ? 0 : weekStartsOn === 'saturday' ? 6 : 1;
  const startDow = (firstDowJs - startOffset + 7) % 7;
  const startCursor = new Date(year, monthZeroBased, 1 - startDow);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(
      startCursor.getFullYear(),
      startCursor.getMonth(),
      startCursor.getDate() + i,
    );
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    cells.push({
      dateStr,
      dayNumber: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthZeroBased,
      isToday: dateStr === todayStr,
    });
  }
  return cells;
}

function getMonthHeadingFormatter(locale: string): Intl.DateTimeFormat {
  return getCachedDateTimeFormatter(locale, 'calendar-month-year', {
    month: 'long',
    year: 'numeric',
  });
}

function getWeekdayFormatter(locale: string): Intl.DateTimeFormat {
  return getCachedDateTimeFormatter(locale, 'calendar-weekday-short', {
    weekday: 'short',
  });
}

export const CalendarPlannerView = React.memo(function CalendarPlannerView({
  todos,
  categoryMap,
  todayStr,
  selectedTodoId,
  selectedTodoIds,
  cutTodoIds,
  dragLocked = false,
  onSelectTodo,
  onToggleComplete,
  onUpdateTodo,
  onTodoContextMenu,
  onDayContextMenu,
}: SharedBoardViewProps) {
  const { t, meta } = useI18n();
  const weekStartsOn = usePreferencesSelector((s) => s.weekStartsOn, Object.is);
  const timeFormat = usePreferencesSelector((s) => s.timeFormat, Object.is);
  const [cursorMonth, setCursorMonth] = useState<{ year: number; month: number }>(() => {
    const [y, m] = todayStr.split('-').map(Number);
    return {
      year: y || new Date().getFullYear(),
      month: m ? m - 1 : new Date().getMonth(),
    };
  });
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [showUnscheduled, setShowUnscheduled] = useState(true);
  const [expandedDates, setExpandedDates] = useState<Set<string>>(() => new Set());
  const [isJumpOpen, setIsJumpOpen] = useState(false);
  const [jumpMode, setJumpMode] = useState<'months' | 'years'>('months');
  const [jumpYear, setJumpYear] = useState(() => cursorMonth.year);
  const [jumpPos, setJumpPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right';
  }>({ left: 0, top: 0, origin: 'top-left' });
  const jumpBtnRef = useRef<HTMLButtonElement>(null);
  const jumpPortalRef = useRef<HTMLDivElement>(null);
  const jumpPresence = useAnimatedPresence(isJumpOpen, 140);

  const updateJumpPos = useCallback(() => {
    const trigger = jumpBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelW = jumpPortalRef.current?.offsetWidth || 256;
    const panelH = jumpPortalRef.current?.offsetHeight || 248;
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.right - panelW : rect.left;
    left = Math.min(Math.max(pad, left), Math.max(pad, vw - panelW - pad));
    const top = Math.min(Math.max(pad, vh - panelH - pad), rect.bottom + 6);
    setJumpPos({ left, top, origin: isRtl ? 'top-right' : 'top-left' });
  }, []);

  useLayoutEffect(() => {
    if (!isJumpOpen) return;
    updateJumpPos();
    const raf = window.requestAnimationFrame(updateJumpPos);
    return () => window.cancelAnimationFrame(raf);
  }, [isJumpOpen, updateJumpPos]);

  useEffect(() => {
    if (!isJumpOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !jumpBtnRef.current?.contains(target) &&
        !jumpPortalRef.current?.contains(target)
      ) {
        setIsJumpOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsJumpOpen(false);
        window.requestAnimationFrame(() => jumpBtnRef.current?.focus());
      }
    };
    window.addEventListener('mousedown', handleOutside, true);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', updateJumpPos);
    window.addEventListener('scroll', updateJumpPos, true);
    return () => {
      window.removeEventListener('mousedown', handleOutside, true);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', updateJumpPos);
      window.removeEventListener('scroll', updateJumpPos, true);
    };
  }, [isJumpOpen, updateJumpPos]);

  const shortMonthNames = useMemo(() => {
    const out: Array<{ monthIndex: number; label: string }> = [];
    let fmt: Intl.DateTimeFormat | null = null;
    try {
      fmt = getCachedDateTimeFormatter(meta.intlLocale, 'calendar-month-short', { month: 'short' });
    } catch {
      fmt = null;
    }
    for (let m = 0; m < 12; m += 1) {
      out.push({ monthIndex: m, label: fmt ? fmt.format(new Date(2026, m, 1)) : String(m + 1) });
    }
    return out;
  }, [meta.intlLocale]);

  const jumpDecadeStart = Math.floor(jumpYear / 10) * 10;
  const jumpYears = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => jumpDecadeStart + idx),
    [jumpDecadeStart],
  );

  const toggleExpandDate = (dateStr: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateStr)) next.delete(dateStr);
      else next.add(dateStr);
      return next;
    });
  };

  const monthHeading = useMemo(() => {
    try {
      return getMonthHeadingFormatter(meta.intlLocale).format(
        new Date(cursorMonth.year, cursorMonth.month, 1),
      );
    } catch {
      return `${cursorMonth.year}-${String(cursorMonth.month + 1).padStart(2, '0')}`;
    }
  }, [cursorMonth, meta.intlLocale]);

  const weekdayLabels = useMemo(() => {
    const labels: string[] = [];
    let fmt: Intl.DateTimeFormat | null = null;
    try {
      fmt = getWeekdayFormatter(meta.intlLocale);
    } catch {
      fmt = null;
    }
    // 2026-01-04 is Sunday, 2026-01-05 is Monday, 2026-01-03 is Saturday
    const baseDay = weekStartsOn === 'sunday' ? 4 : weekStartsOn === 'saturday' ? 3 : 5;
    for (let i = 0; i < 7; i += 1) {
      const dt = new Date(2026, 0, baseDay + i);
      labels.push(fmt ? fmt.format(dt) : String(i + 1));
    }
    return labels;
  }, [meta.intlLocale, weekStartsOn]);

  const gridCells = useMemo(
    () => buildCalendarGrid(cursorMonth.year, cursorMonth.month, todayStr, weekStartsOn),
    [cursorMonth.year, cursorMonth.month, todayStr, weekStartsOn],
  );

  const { scheduledTodos, unscheduledTodos } = useMemo(() => {
    const scheduled: Todo[] = [];
    const unscheduled: Todo[] = [];
    for (const item of todos) {
      if (item.startDate || item.dueDate) {
        scheduled.push(item);
      } else {
        unscheduled.push(item);
      }
    }
    return { scheduledTodos: scheduled, unscheduledTodos: unscheduled };
  }, [todos]);

  const todosByDateMap = useMemo(() => {
    const map = new Map<string, Todo[]>();
    const firstDate = gridCells[0]?.dateStr;
    const lastDate = gridCells[gridCells.length - 1]?.dateStr;
    for (const cell of gridCells) {
      map.set(cell.dateStr, []);
    }
    if (!firstDate || !lastDate) return map;

    for (const item of scheduledTodos) {
      const { startDate, dueDate } = normalizeDateRange(item.startDate, item.dueDate);
      const s = startDate ?? dueDate;
      const e = dueDate ?? startDate;
      if (!s || !e || e < firstDate || s > lastDate) continue;
      if (s === e) {
        map.get(s)?.push(item);
      } else {
        for (const cell of gridCells) {
          if (cell.dateStr >= s && cell.dateStr <= e) {
            map.get(cell.dateStr)?.push(item);
          }
        }
      }
    }

    for (const matching of map.values()) {
      if (matching.length > 1) {
        matching.sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const timeA = a.dueTime || '99:99';
          const timeB = b.dueTime || '99:99';
          if (timeA !== timeB) return timeA < timeB ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        });
      }
    }
    return map;
  }, [gridCells, scheduledTodos]);

  const handleTaskDragStart = (e: React.DragEvent<HTMLElement>, id: string) => {
    if (dragLocked) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/agendamea-cal-todo', id);
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDayDrop = (e: React.DragEvent<HTMLDivElement>, dateStr: string) => {
    e.preventDefault();
    setDragOverDate(null);
    if (dragLocked) return;
    const todoId =
      e.dataTransfer.getData('text/agendamea-cal-todo') || e.dataTransfer.getData('text/plain');
    if (!todoId) return;

    const dragged = todos.find((item) => item.id === todoId);
    if (!dragged) return;
    const normalized = normalizeDateRange(dragged.startDate, dragged.dueDate);
    if (normalized.startDate && normalized.dueDate && normalized.startDate !== normalized.dueDate) {
      if (normalized.startDate === dateStr) return;
      const rawSpan = Math.round(
        (Date.parse(normalized.dueDate) - Date.parse(normalized.startDate)) / 86_400_000,
      );
      const spanDays = Number.isFinite(rawSpan) && rawSpan > 0 ? rawSpan : 0;
      void onUpdateTodo(todoId, {
        startDate: dateStr,
        dueDate: addDaysToDateString(dateStr, spanDays),
      });
    } else {
      if (!normalized.startDate && normalized.dueDate === dateStr) return;
      void onUpdateTodo(todoId, { startDate: null, dueDate: dateStr });
    }
  };

  const stepMonth = (delta: number) => {
    setCursorMonth((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const jumpToToday = () => {
    const [y, m] = todayStr.split('-').map(Number);
    if (y && m) {
      setCursorMonth({ year: y, month: m - 1 });
    }
  };

  return (
    <div data-testid="calendar-view" className="@container space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 @[560px]:px-4 @[560px]:py-3">
        <button
          ref={jumpBtnRef}
          type="button"
          data-testid="calendar-month-year-trigger"
          aria-haspopup="dialog"
          aria-expanded={isJumpOpen}
          onClick={() => {
            if (isJumpOpen) {
              setIsJumpOpen(false);
            } else {
              setJumpYear(cursorMonth.year);
              setJumpMode('months');
              setIsJumpOpen(true);
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2 py-1 -ms-2 transition-colors ag-hover-surface focus:outline-none"
        >
          <CalendarIcon className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
          <h2 className="font-display text-sm font-bold capitalize text-[var(--text-primary)]">
            {monthHeading}
          </h2>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
              isJumpOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {jumpPresence.shouldRender &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={jumpPortalRef}
              role="dialog"
              aria-label={monthHeading}
              data-testid="calendar-month-year-popover"
              data-menu-origin={jumpPos.origin}
              style={{
                position: 'fixed',
                left: `${jumpPos.left}px`,
                top: `${jumpPos.top}px`,
                zIndex: 115,
              }}
              className={`app-menu-surface ag-menu-panel w-[256px] max-w-[calc(100vw-16px)] select-none p-3 space-y-2.5 ${
                jumpPresence.isClosing
                  ? 'animate-context-menu-out pointer-events-none'
                  : 'animate-context-menu'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  data-testid="calendar-jump-prev"
                  onClick={() =>
                    setJumpYear((y) => Math.max(1900, y - (jumpMode === 'years' ? 10 : 1)))
                  }
                  aria-label={t.calendarPrevMonth}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow hover:text-[var(--app-text)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  data-testid="calendar-jump-mode-toggle"
                  onClick={() => setJumpMode((m) => (m === 'months' ? 'years' : 'months'))}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-accent)]/45 bg-[var(--app-accent-soft)] px-2.5 font-mono-tabular text-xs font-semibold text-[var(--app-text)] transition-colors"
                >
                  <span>
                    {jumpMode === 'years'
                      ? `${jumpDecadeStart} - ${jumpDecadeStart + 11}`
                      : jumpYear}
                  </span>
                  <ChevronDown
                    className={`h-3 w-3 text-[var(--app-accent-text)] transition-transform duration-150 ${
                      jumpMode === 'years' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  data-testid="calendar-jump-next"
                  onClick={() =>
                    setJumpYear((y) => Math.min(2200, y + (jumpMode === 'years' ? 10 : 1)))
                  }
                  aria-label={t.calendarNextMonth}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow hover:text-[var(--app-text)]"
                >
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
              </div>

              {jumpMode === 'months' ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {shortMonthNames.map(({ monthIndex, label }) => {
                    const active =
                      cursorMonth.year === jumpYear && cursorMonth.month === monthIndex;
                    return (
                      <button
                        key={`cal-jump-month-${monthIndex}`}
                        type="button"
                        data-testid={`calendar-jump-month-${monthIndex}`}
                        aria-pressed={active}
                        onClick={() => {
                          setCursorMonth({ year: jumpYear, month: monthIndex });
                          setIsJumpOpen(false);
                        }}
                        className={`h-8.5 cursor-pointer rounded-lg border px-2 text-xs font-medium capitalize transition-colors ${
                          active
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {jumpYears.map((yr) => {
                    const active = cursorMonth.year === yr;
                    return (
                      <button
                        key={yr}
                        type="button"
                        data-testid={`calendar-jump-year-${yr}`}
                        aria-pressed={active}
                        onClick={() => {
                          setJumpYear(yr);
                          setJumpMode('months');
                        }}
                        className={`h-8.5 cursor-pointer rounded-lg border px-2 font-mono-tabular text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-end border-t border-[var(--app-border)] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    jumpToToday();
                    setIsJumpOpen(false);
                  }}
                  className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] ag-hover-card-glow"
                >
                  {t.today}
                </button>
              </div>
            </div>,
            document.body,
          )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowUnscheduled((prev) => !prev)}
            aria-pressed={showUnscheduled}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              showUnscheduled
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Inbox className="h-3.5 w-3.5 shrink-0" />
            <span>{t.unscheduledTasksTitle}</span>
            <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono-tabular text-[11px]">
              {unscheduledTodos.length}
            </span>
          </button>

          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-0.5">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label={t.calendarPrevMonth}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] ag-hover-glow hover:text-[var(--text-primary)]"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] ag-hover-glow rounded-md"
            >
              {t.today}
            </button>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label={t.calendarNextMonth}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] ag-hover-glow hover:text-[var(--text-primary)]"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </div>

      {showUnscheduled && unscheduledTodos.length > 0 && (
        <div
          data-testid="calendar-unscheduled-drawer"
          className="animate-accordion rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3 space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-display font-semibold text-[var(--text-secondary)]">
              {t.unscheduledTasksTitle} ({unscheduledTodos.length})
            </span>
            <span className="text-[11px]">{t.optionalDateHint}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unscheduledTodos.map((todo) => {
              const cat = todo.categoryId ? categoryMap.get(todo.categoryId) : undefined;
              const selected =
                selectedTodoId === todo.id || (selectedTodoIds?.has(todo.id) ?? false);
              const isCut = cutTodoIds?.has(todo.id) ?? false;
              return (
                <button
                  key={todo.id}
                  type="button"
                  draggable={!dragLocked}
                  onDragStart={(e) => handleTaskDragStart(e, todo.id)}
                  onClick={(e) => onSelectTodo(todo.id, e)}
                  onContextMenu={(e) => {
                    if (!onTodoContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onTodoContextMenu(e, todo);
                  }}
                  className={`inline-flex max-w-[240px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] ag-hover-surface'
                  } ${isCut ? 'opacity-55 border-dashed' : ''}`}
                >
                  {cat && <ColorDot color={cat.color} size="xs" />}
                  <span
                    className={`truncate ${todo.completed ? 'line-through text-[var(--text-muted)]' : ''}`}
                  >
                    {todo.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="w-full">
          <div
            data-gradient-transparent="true"
            className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-subtle)]"
          >
            {weekdayLabels.map((lbl) => (
              <div
                key={`weekday-${lbl}`}
                className="min-w-0 truncate px-0.5 py-1.5 text-center font-display text-[10px] font-semibold uppercase tracking-normal text-[var(--text-muted)] @[560px]:px-2 @[560px]:py-2 @[560px]:text-[11px] @[560px]:tracking-wider"
              >
                {lbl}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {gridCells.map((cell) => {
              const dayTodos = todosByDateMap.get(cell.dateStr) ?? [];
              const isOver = dragOverDate === cell.dateStr;
              const isDayExpanded = expandedDates.has(cell.dateStr);
              const visibleDayTodos = isDayExpanded ? dayTodos : dayTodos.slice(0, 4);

              return (
                // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 calendar day drop-zone & context-menu container
                <div
                  key={cell.dateStr}
                  data-testid={`calendar-day-${cell.dateStr}`}
                  onDragOver={(e) => {
                    if (dragLocked) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverDate !== cell.dateStr) setDragOverDate(cell.dateStr);
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                    if (dragOverDate === cell.dateStr) setDragOverDate(null);
                  }}
                  onDrop={(e) => handleDayDrop(e, cell.dateStr)}
                  onContextMenu={(e) => {
                    if (!onDayContextMenu) return;
                    e.preventDefault();
                    onDayContextMenu(e, cell.dateStr);
                  }}
                  className={`min-w-0 min-h-[76px] overflow-hidden border-b border-e border-[var(--border)] [&:nth-child(7n)]:border-e-0 [&:nth-last-child(-n+7)]:border-b-0 p-1 transition-colors @[560px]:min-h-[88px] @[560px]:p-1.5 @[700px]:min-h-[96px] ${
                    isOver
                      ? 'bg-[var(--accent-soft)]/45'
                      : !cell.inCurrentMonth
                        ? 'bg-black/[0.04] dark:bg-black/20'
                        : 'bg-transparent'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 font-mono-tabular text-[11px] font-medium ${
                        cell.isToday
                          ? 'app-accent-bg ag-accent-auto-fg bg-[var(--app-accent)] text-[var(--app-accent-fg-auto)] font-bold'
                          : cell.inCurrentMonth
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]/60'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {visibleDayTodos.map((todo) => {
                      const cat = todo.categoryId ? categoryMap.get(todo.categoryId) : undefined;
                      const selected =
                        selectedTodoId === todo.id || (selectedTodoIds?.has(todo.id) ?? false);
                      const isCut = cutTodoIds?.has(todo.id) ?? false;
                      const formattedTime = todo.dueTime
                        ? (formatDueTimeDisplay(todo.dueTime, timeFormat) ?? todo.dueTime)
                        : null;
                      return (
                        // biome-ignore lint/a11y/noStaticElementInteractions: HTML5 draggable calendar pill container; actions exposed via inner buttons
                        <div
                          key={todo.id}
                          draggable={!dragLocked}
                          onDragStart={(e) => handleTaskDragStart(e, todo.id)}
                          onContextMenu={(e) => {
                            if (!onTodoContextMenu) return;
                            e.preventDefault();
                            e.stopPropagation();
                            onTodoContextMenu(e, todo);
                          }}
                          title={formattedTime ? `${formattedTime} ${todo.title}` : todo.title}
                          className={`ag-calendar-pill group flex min-w-0 items-center gap-1 rounded-md border px-1 py-0.5 text-[10.5px] transition-colors @[560px]:px-1.5 @[560px]:text-[11px] ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] ag-hover-surface'
                          } ${isCut ? 'opacity-55 border-dashed' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleComplete(todo.id, !todo.completed);
                            }}
                            aria-label={todo.title}
                            className={`h-2.5 w-2.5 shrink-0 cursor-pointer rounded-full border ${
                              todo.completed ? 'app-accent-bg' : ''
                            }`}
                            style={
                              todo.completed
                                ? {
                                    backgroundColor: 'var(--app-accent)',
                                    borderColor: 'var(--app-accent)',
                                  }
                                : {
                                    borderColor: cat ? cat.color : 'var(--app-text-muted)',
                                  }
                            }
                          />
                          <button
                            type="button"
                            onClick={(e) => onSelectTodo(todo.id, e)}
                            className="flex min-w-0 flex-1 items-center gap-1 text-start focus:outline-none"
                          >
                            {formattedTime && (
                              <span className="hidden shrink-0 font-mono-tabular text-[10px] font-medium text-[var(--app-accent-text)] @[640px]:inline">
                                {formattedTime}
                              </span>
                            )}
                            <span
                              className={`truncate ${
                                todo.completed ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {todo.title}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                    {dayTodos.length > 4 && (
                      <button
                        type="button"
                        onClick={() => toggleExpandDate(cell.dateStr)}
                        aria-expanded={isDayExpanded}
                        className="w-full cursor-pointer rounded px-1 py-0.5 text-start font-mono-tabular text-[10px] font-medium text-[var(--app-accent-text)] ag-hover-glow transition-colors"
                      >
                        {isDayExpanded ? '-' : `+${dayTodos.length - 4}`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
