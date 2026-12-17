import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import { usePreferencesSelector } from '../store/preferencesStore';
import type { WeekStartDay } from '../types';
import { getCachedDateTimeFormatter } from '../utils/intlCache';

type PickerViewMode = 'days' | 'months' | 'years';

interface DatePickerFieldProps {
  id?: string;
  value: string;
  onChange: (nextIsoDate: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  testId?: string;
  className?: string;
  compact?: boolean;
  allowClear?: boolean;
  hideInlineClear?: boolean;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return { year: y, month: m - 1, day: d };
}

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  const dt = new Date(year, monthZeroBased, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildPickerCells(
  year: number,
  monthZeroBased: number,
  todayStr: string,
  weekStartsOn: WeekStartDay,
): Array<{ iso: string; day: number; inMonth: boolean; isToday: boolean }> {
  const firstDay = new Date(year, monthZeroBased, 1);
  const firstDowJs = firstDay.getDay();
  const startOffset = weekStartsOn === 'sunday' ? 0 : weekStartsOn === 'saturday' ? 6 : 1;
  const startDow = (firstDowJs - startOffset + 7) % 7;
  const startCursor = new Date(year, monthZeroBased, 1 - startDow);

  const cells: Array<{ iso: string; day: number; inMonth: boolean; isToday: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(
      startCursor.getFullYear(),
      startCursor.getMonth(),
      startCursor.getDate() + i,
    );
    const iso = toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
    cells.push({
      iso,
      day: dt.getDate(),
      inMonth: dt.getMonth() === monthZeroBased,
      isToday: iso === todayStr,
    });
  }
  return cells;
}

export const DatePickerField = React.memo(function DatePickerField({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder,
  testId,
  className = '',
  compact = false,
  allowClear = true,
  hideInlineClear = false,
}: DatePickerFieldProps) {
  const { t, meta } = useI18n();
  const weekStartsOn = usePreferencesSelector((s) => s.weekStartsOn, Object.is);
  const [todayStr, setTodayStr] = useState<string>(() => getLocalTodayIso());
  const parsedValue = useMemo(() => parseIsoDate(value), [value]);

  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<PickerViewMode>('days');
  const [cursor, setCursor] = useState<{ year: number; month: number }>(() => {
    if (parsedValue) return { year: parsedValue.year, month: parsedValue.month };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }>({ left: 0, top: 0, origin: 'top-left' });

  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);

  const presence = useAnimatedPresence(open, 140);

  const openPicker = useCallback(() => {
    setTodayStr(getLocalTodayIso());
    const target = parseIsoDate(value);
    if (target) {
      setCursor({ year: target.year, month: target.month });
    } else {
      const now = new Date();
      setCursor({ year: now.getFullYear(), month: now.getMonth() });
    }
    setViewMode('days');
    setOpen(true);
  }, [value]);

  const updatePos = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const panelW = portalRef.current?.offsetWidth || 268;
    const panelH = portalRef.current?.offsetHeight || 312;
    const isRtl = document.documentElement.dir === 'rtl';

    let left = isRtl ? rect.right - panelW : rect.left;
    const alignEnd = isRtl || left + panelW > vw - pad;
    if (!isRtl && left + panelW > vw - pad) {
      left = rect.right - panelW;
    }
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
    setPos({ left, top, origin });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    const raf = window.requestAnimationFrame(updatePos);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && !anchorRef.current?.contains(target) && !portalRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    const handleViewport = (e?: Event) => {
      if (e?.target instanceof Node && portalRef.current?.contains(e.target)) return;
      updatePos();
    };
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewport);
    window.addEventListener('scroll', handleViewport, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewport);
      window.removeEventListener('scroll', handleViewport, true);
    };
  }, [open, updatePos]);

  const formattedDisplay = useMemo(() => {
    if (!parsedValue) return '';
    try {
      return getCachedDateTimeFormatter(meta.intlLocale, 'datepicker-display', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(parsedValue.year, parsedValue.month, parsedValue.day));
    } catch {
      return value;
    }
  }, [parsedValue, meta.intlLocale, value]);

  const monthNamesLong = useMemo(() => {
    const out: string[] = [];
    let fmt: Intl.DateTimeFormat | null = null;
    try {
      fmt = getCachedDateTimeFormatter(meta.intlLocale, 'datepicker-month-long', {
        month: 'long',
      });
    } catch {
      fmt = null;
    }
    for (let m = 0; m < 12; m += 1) {
      out.push(fmt ? fmt.format(new Date(2026, m, 1)) : String(m + 1));
    }
    return out;
  }, [meta.intlLocale]);

  const monthNamesShort = useMemo(() => {
    const out: Array<{ monthIndex: number; label: string }> = [];
    let fmt: Intl.DateTimeFormat | null = null;
    try {
      fmt = getCachedDateTimeFormatter(meta.intlLocale, 'datepicker-month-short', {
        month: 'short',
      });
    } catch {
      fmt = null;
    }
    for (let m = 0; m < 12; m += 1) {
      out.push({ monthIndex: m, label: fmt ? fmt.format(new Date(2026, m, 1)) : String(m + 1) });
    }
    return out;
  }, [meta.intlLocale]);

  const weekdayLabels = useMemo(() => {
    const out: string[] = [];
    let fmt: Intl.DateTimeFormat | null = null;
    try {
      fmt = getCachedDateTimeFormatter(meta.intlLocale, 'datepicker-weekday-short', {
        weekday: 'short',
      });
    } catch {
      fmt = null;
    }
    const baseDay = weekStartsOn === 'sunday' ? 4 : weekStartsOn === 'saturday' ? 3 : 5;
    for (let i = 0; i < 7; i += 1) {
      out.push(fmt ? fmt.format(new Date(2026, 0, baseDay + i)) : String(i + 1));
    }
    return out;
  }, [meta.intlLocale, weekStartsOn]);

  const cells = useMemo(
    () => buildPickerCells(cursor.year, cursor.month, todayStr, weekStartsOn),
    [cursor.year, cursor.month, todayStr, weekStartsOn],
  );

  const yearBlockStart = Math.floor(cursor.year / 10) * 10;
  const yearGrid = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearBlockStart + idx),
    [yearBlockStart],
  );

  const stepNav = (delta: number) => {
    setCursor((prev) => {
      if (viewMode === 'years') {
        return { ...prev, year: Math.max(1900, Math.min(2200, prev.year + delta * 10)) };
      }
      if (viewMode === 'months') {
        return { ...prev, year: Math.max(1900, Math.min(2200, prev.year + delta)) };
      }
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const handleSelectIso = (iso: string) => {
    onChange(iso);
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const currentYearNow = new Date().getFullYear();
  const currentMonthNow = new Date().getMonth();

  const showClearBtn = allowClear && !hideInlineClear && Boolean(value);

  return (
    <div ref={anchorRef} className={`relative inline-flex items-center ${compact ? '' : 'w-full'}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
        className={`flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border transition-colors focus:outline-none ${
          open
            ? 'border-[var(--app-accent)] bg-[var(--app-bg)] text-[var(--app-text)]'
            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] hover:border-[var(--app-border-strong)]'
        } ${
          compact
            ? `h-7 min-w-[126px] ps-2 text-[11px] ${showClearBtn ? 'pe-6' : 'pe-2'}`
            : `h-8.5 w-full ps-2.5 text-xs ${showClearBtn ? 'pe-7' : 'pe-2.5'}`
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
          <span
            className={`truncate ${
              formattedDisplay
                ? 'font-medium text-[var(--app-text)]'
                : 'text-[var(--app-text-muted)]'
            }`}
          >
            {formattedDisplay || placeholder || t.dateButton}
          </span>
        </span>

        {!showClearBtn && (
          <ChevronDown
            className={`h-3 w-3 shrink-0 text-[var(--app-text-muted)] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {showClearBtn && (
        <button
          type="button"
          aria-label={t.clearDate}
          title={t.clearDate}
          onClick={() => onChange('')}
          className={`absolute top-1/2 flex h-4 w-4 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--app-text-muted)] ag-hover-crisp ${
            compact ? 'end-1.5' : 'end-2'
          }`}
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {presence.shouldRender &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={portalRef}
            role="dialog"
            aria-label={ariaLabel || t.dateButton}
            data-testid={testId ? `${testId}-popover` : 'datepicker-popover'}
            data-ag-datepicker-portal="true"
            data-menu-origin={pos.origin}
            style={{
              position: 'fixed',
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              zIndex: 130,
            }}
            className={`app-menu-surface ag-menu-panel w-[268px] max-w-[calc(100vw-16px)] select-none p-3 space-y-2.5 ${
              presence.isClosing
                ? 'animate-context-menu-out pointer-events-none'
                : 'animate-context-menu'
            }`}
          >
            {/* Header: Prev | Fast Month & Year Switchers | Next */}
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                data-testid="datepicker-prev-btn"
                onClick={() => stepNav(-1)}
                aria-label={t.calendarPrevMonth}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow hover:text-[var(--app-text)]"
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>

              <div className="flex min-w-0 items-center gap-1">
                {viewMode === 'days' && (
                  <>
                    <button
                      type="button"
                      data-testid="datepicker-month-btn"
                      onClick={() => setViewMode('months')}
                      className="inline-flex h-7 max-w-[110px] cursor-pointer items-center gap-1 rounded-lg border border-transparent px-2 text-xs font-semibold capitalize text-[var(--app-text)] ag-hover-surface transition-colors"
                    >
                      <span className="truncate">{monthNamesLong[cursor.month]}</span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[var(--app-text-muted)]" />
                    </button>
                    <button
                      type="button"
                      data-testid="datepicker-year-btn"
                      onClick={() => setViewMode('years')}
                      className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-transparent px-2 font-mono-tabular text-xs font-semibold text-[var(--app-text)] ag-hover-surface transition-colors"
                    >
                      <span>{cursor.year}</span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[var(--app-text-muted)]" />
                    </button>
                  </>
                )}

                {viewMode === 'months' && (
                  <button
                    type="button"
                    data-testid="datepicker-year-btn"
                    onClick={() => setViewMode('years')}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-accent)]/50 bg-[var(--app-accent-soft)] px-2.5 font-mono-tabular text-xs font-semibold text-[var(--app-text)] transition-colors"
                  >
                    <span>{cursor.year}</span>
                    <ChevronDown className="h-3 w-3 shrink-0 text-[var(--app-accent-text)]" />
                  </button>
                )}

                {viewMode === 'years' && (
                  <button
                    type="button"
                    data-testid="datepicker-decade-btn"
                    onClick={() => setViewMode('days')}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-accent)]/50 bg-[var(--app-accent-soft)] px-2.5 font-mono-tabular text-xs font-semibold text-[var(--app-text)] transition-colors"
                  >
                    <span>
                      {yearBlockStart} - {yearBlockStart + 11}
                    </span>
                  </button>
                )}
              </div>

              <button
                type="button"
                data-testid="datepicker-next-btn"
                onClick={() => stepNav(1)}
                aria-label={t.calendarNextMonth}
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow hover:text-[var(--app-text)]"
              >
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </button>
            </div>

            {/* Body: Day Grid | 12-Month Grid | 12-Year Grid */}
            {viewMode === 'days' && (
              <div className="space-y-1">
                <div className="grid grid-cols-7 gap-0.5">
                  {weekdayLabels.map((lbl) => (
                    <div
                      key={`dp-wd-${lbl}`}
                      className="py-1 text-center font-display text-[10px] font-semibold uppercase text-[var(--app-text-muted)]"
                    >
                      {lbl}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell) => {
                    const isSelected = value === cell.iso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        data-testid={`datepicker-day-${cell.iso}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectIso(cell.iso)}
                        className={`flex h-8 w-full cursor-pointer items-center justify-center rounded-lg font-mono-tabular text-xs transition-colors ${
                          isSelected
                            ? 'app-accent-bg font-semibold'
                            : cell.isToday
                              ? 'border border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent-text)]'
                              : cell.inMonth
                                ? 'text-[var(--app-text)] ag-hover-surface'
                                : 'text-[var(--app-text-muted)]/50 ag-hover-surface'
                        }`}
                        style={
                          isSelected
                            ? {
                                backgroundColor: 'var(--app-accent)',
                                color: 'var(--app-accent-fg)',
                              }
                            : undefined
                        }
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {viewMode === 'months' && (
              <div data-testid="datepicker-months-grid" className="grid grid-cols-3 gap-1.5 py-1">
                {monthNamesShort.map(({ monthIndex, label }) => {
                  const isActive = cursor.month === monthIndex;
                  const isCurrent =
                    cursor.year === currentYearNow && monthIndex === currentMonthNow;
                  return (
                    <button
                      key={`dp-month-${monthIndex}`}
                      type="button"
                      data-testid={`datepicker-month-${monthIndex}`}
                      aria-pressed={isActive}
                      onClick={() => {
                        setCursor((prev) => ({ ...prev, month: monthIndex }));
                        setViewMode('days');
                      }}
                      className={`h-9 cursor-pointer rounded-lg border px-2 text-xs font-medium capitalize transition-colors ${
                        isActive
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                          : isCurrent
                            ? 'border-[var(--app-accent)]/45 bg-[var(--app-bg)] font-semibold text-[var(--app-accent-text)] ag-hover-card-glow'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {viewMode === 'years' && (
              <div data-testid="datepicker-years-grid" className="grid grid-cols-3 gap-1.5 py-1">
                {yearGrid.map((yr) => {
                  const isActive = cursor.year === yr;
                  const isCurrent = yr === currentYearNow;
                  return (
                    <button
                      key={yr}
                      type="button"
                      data-testid={`datepicker-year-${yr}`}
                      aria-pressed={isActive}
                      onClick={() => {
                        setCursor((prev) => ({ ...prev, year: yr }));
                        setViewMode('months');
                      }}
                      className={`h-9 cursor-pointer rounded-lg border px-2 font-mono-tabular text-xs font-medium transition-colors ${
                        isActive
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                          : isCurrent
                            ? 'border-[var(--app-accent)]/45 bg-[var(--app-bg)] font-semibold text-[var(--app-accent-text)] ag-hover-card-glow'
                            : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Footer: Quick Today + Optional Clear */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--app-border)] pt-2">
              <button
                type="button"
                data-testid="datepicker-today-btn"
                onClick={() => handleSelectIso(todayStr)}
                className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors"
              >
                {t.today}
              </button>
              {allowClear && value && (
                <button
                  type="button"
                  data-testid="datepicker-clear-btn"
                  onClick={() => handleSelectIso('')}
                  className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-crisp transition-colors"
                >
                  {t.clearDate}
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
});
