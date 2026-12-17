import { Check, ChevronDown, Search, X } from 'lucide-react';
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import { matchesLocaleQuery } from '../utils/todoLogic';
import { ColorDot } from './ColorDot';

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
  selectClassName?: string;
  chevronClassName?: string;
  children: React.ReactNode;
}

interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
  color?: string;
}

function extractText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseOptions(children: React.ReactNode, group?: string): ParsedOption[] {
  const result: ParsedOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...parseOptions(fragProps.children, group));
      return;
    }
    if (child.type === 'optgroup') {
      const optGroupProps = child.props as { label?: string; children?: React.ReactNode };
      result.push(...parseOptions(optGroupProps.children, optGroupProps.label ?? ''));
      return;
    }
    if (child.type === 'option') {
      const optProps = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
        'data-color'?: string;
      };
      const label = extractText(optProps.children).trim();
      const val = optProps.value !== undefined ? String(optProps.value) : label;
      const color =
        typeof optProps['data-color'] === 'string' && optProps['data-color'].trim()
          ? optProps['data-color'].trim()
          : undefined;
      result.push({
        value: val,
        label: label || val,
        disabled: Boolean(optProps.disabled),
        group,
        color,
      });
    }
  });
  return result;
}

const SEARCH_HEADER_HEIGHT_PX = 40;

/**
 * Unified custom accessible dropdown replacing native OS <select> popups.
 * Uses the monochrome .ag-menu-panel surface, Portal collision positioning,
 * full keyboard navigation with scroll-into-view, and integrated search when > 8 options exist.
 */
export const SelectField = React.forwardRef<HTMLButtonElement, SelectFieldProps>(
  function SelectField(
    {
      wrapperClassName = '',
      selectClassName = '',
      chevronClassName = '',
      className = '',
      children,
      value,
      defaultValue,
      onChange,
      disabled,
      id,
      name,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      title,
      ...rest
    },
    ref,
  ) {
    const { t } = useI18n();
    const restRecord = rest as Record<string, unknown>;
    const testId =
      typeof restRecord['data-testid'] === 'string' ? restRecord['data-testid'] : undefined;

    const options = useMemo(() => parseOptions(children), [children]);
    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState<string>(() =>
      defaultValue !== undefined ? String(defaultValue) : (options[0]?.value ?? ''),
    );
    const currentValue = isControlled ? String(value ?? '') : uncontrolledValue;

    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
    const [panelStyle, setPanelStyle] = useState<{
      left: number;
      top: number;
      minWidth: number;
      maxWidth: number;
      maxHeight: number;
      origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    }>({
      left: 0,
      top: 0,
      minWidth: 196,
      maxWidth: 360,
      maxHeight: 280,
      origin: 'top-left',
    });

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const wasOpenRef = useRef(false);
    const highlightSourceRef = useRef<'keyboard' | 'pointer'>('pointer');
    const listboxId = useId();

    const setMergedRef = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
        }
      },
      [ref],
    );

    const selectedOption = useMemo(
      () => options.find((o) => o.value === currentValue) ?? options[0] ?? null,
      [currentValue, options],
    );

    const showSearch = options.length > 8;
    const filteredOptions = useMemo(() => {
      const q = searchQuery.trim();
      if (!q) return options;
      return options.filter(
        (opt) =>
          matchesLocaleQuery(opt.label, q) ||
          matchesLocaleQuery(opt.value, q) ||
          Boolean(opt.group && matchesLocaleQuery(opt.group, q)),
      );
    }, [options, searchQuery]);

    const groupedRows = useMemo(() => {
      const rows: Array<
        | { kind: 'group'; id: string; label: string }
        | { kind: 'option'; opt: ParsedOption; index: number }
      > = [];
      let lastGroup: string | undefined;
      let groupCount = 0;
      filteredOptions.forEach((opt, index) => {
        if (opt.group && opt.group !== lastGroup) {
          groupCount += 1;
          rows.push({ kind: 'group', id: `g-${groupCount}-${opt.group}`, label: opt.group });
          lastGroup = opt.group;
        }
        rows.push({ kind: 'option', opt, index });
      });
      return rows;
    }, [filteredOptions]);

    const closeMenu = useCallback((restoreFocus = false) => {
      setOpen(false);
      setSearchQuery('');
      setHighlightedIdx(-1);
      if (restoreFocus) {
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    }, []);

    const commitSelection = useCallback(
      (opt: ParsedOption) => {
        if (opt.disabled) return;
        if (!isControlled) {
          setUncontrolledValue(opt.value);
        }
        if (onChange) {
          const synthetic = {
            target: { value: opt.value, name: name ?? '' },
            currentTarget: { value: opt.value, name: name ?? '' },
          } as unknown as React.ChangeEvent<HTMLSelectElement>;
          onChange(synthetic);
        }
        closeMenu(true);
      },
      [closeMenu, isControlled, name, onChange],
    );

    const updatePosition = useCallback(() => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const pad = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const desiredMinWidth = Math.min(Math.max(rect.width, 196), vw - pad * 2);
      // Keep panel right edge aligned with trigger when trigger is already wide (e.g. Detail Panel)
      const desiredMaxWidth = Math.min(
        Math.max(rect.width, 320),
        Math.max(desiredMinWidth, Math.min(360, vw - pad * 2)),
      );
      const panelWidth = Math.min(
        desiredMaxWidth,
        Math.max(desiredMinWidth, panelRef.current?.offsetWidth || desiredMinWidth),
      );
      const searchOverhead = showSearch ? SEARCH_HEADER_HEIGHT_PX : 0;
      const spaceBelow = vh - rect.bottom - pad - 4;
      const spaceAbove = rect.top - pad - 4;
      const openUpward = spaceBelow < 190 + searchOverhead && spaceAbove > spaceBelow;
      const availSpace = (openUpward ? spaceAbove : spaceBelow) - 4;
      const maxListHeight = Math.max(96, Math.min(280, availSpace - searchOverhead));

      const estimatedFullHeight = Math.min(
        maxListHeight + searchOverhead,
        filteredOptions.length * 32 + 16 + searchOverhead,
      );
      const measuredHeight = panelRef.current?.offsetHeight || estimatedFullHeight;

      const isRtl = document.documentElement.dir === 'rtl';
      let left = isRtl ? rect.right - panelWidth : rect.left;
      const alignEnd = isRtl || left + panelWidth > vw - pad;
      if (!isRtl && left + panelWidth > vw - pad) {
        left = rect.right - panelWidth;
      }
      left = Math.min(Math.max(pad, left), Math.max(pad, vw - panelWidth - pad));

      const top = openUpward
        ? Math.max(pad, rect.top - measuredHeight - 4)
        : Math.min(Math.max(pad, vh - measuredHeight - pad), rect.bottom + 4);

      const origin =
        openUpward && alignEnd
          ? 'bottom-right'
          : openUpward
            ? 'bottom-left'
            : alignEnd
              ? 'top-right'
              : 'top-left';

      setPanelStyle({
        left,
        top,
        minWidth: desiredMinWidth,
        maxWidth: desiredMaxWidth,
        maxHeight: maxListHeight,
        origin,
      });
    }, [showSearch, filteredOptions.length]);

    const filteredCount = filteredOptions.length;
    useLayoutEffect(() => {
      if (!open) return;
      void filteredCount;
      updatePosition();
      const raf = window.requestAnimationFrame(updatePosition);
      return () => window.cancelAnimationFrame(raf);
    }, [open, filteredCount, updatePosition]);

    useEffect(() => {
      if (disabled && open) {
        closeMenu(false);
      }
    }, [disabled, open, closeMenu]);

    useEffect(() => {
      if (!open) return;
      setHighlightedIdx((prev) => {
        if (filteredOptions.length === 0) return -1;
        if (prev >= 0 && prev < filteredOptions.length && !filteredOptions[prev]?.disabled) {
          return prev;
        }
        return filteredOptions.findIndex((o) => !o.disabled);
      });
    }, [open, filteredOptions]);

    // Initialize highlight strictly when menu transitions from closed -> open (avoid resetting on parent re-renders)
    useEffect(() => {
      if (open && !wasOpenRef.current) {
        const selIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
        highlightSourceRef.current = 'keyboard';
        setHighlightedIdx(selIdx >= 0 ? selIdx : options.findIndex((o) => !o.disabled));
        if (showSearch) {
          window.requestAnimationFrame(() => searchInputRef.current?.focus());
        }
      }
      wasOpenRef.current = open;
    }, [open, showSearch, options, currentValue]);

    // Keep keyboard-highlighted option visible inside scrollable list
    useEffect(() => {
      if (!open || highlightedIdx < 0 || highlightSourceRef.current !== 'keyboard') return;
      const optEl = listRef.current?.querySelector<HTMLElement>(
        `[data-option-index="${highlightedIdx}"]`,
      );
      optEl?.scrollIntoView?.({ block: 'nearest' });
    }, [open, highlightedIdx]);

    useEffect(() => {
      if (!open) return;
      const handlePointerDown = (e: MouseEvent) => {
        const target = e.target as Node | null;
        if (
          target &&
          !triggerRef.current?.contains(target) &&
          !panelRef.current?.contains(target)
        ) {
          closeMenu(false);
        }
      };
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu(true);
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          highlightSourceRef.current = 'keyboard';
          setHighlightedIdx((prev) => {
            if (filteredOptions.length === 0) return -1;
            let next = prev;
            for (let step = 0; step < filteredOptions.length; step++) {
              next = (next + 1) % filteredOptions.length;
              if (!filteredOptions[next]?.disabled) return next;
            }
            return prev;
          });
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          highlightSourceRef.current = 'keyboard';
          setHighlightedIdx((prev) => {
            if (filteredOptions.length === 0) return -1;
            let next = Math.max(prev, 0);
            for (let step = 0; step < filteredOptions.length; step++) {
              next = (next - 1 + filteredOptions.length) % filteredOptions.length;
              if (!filteredOptions[next]?.disabled) return next;
            }
            return prev;
          });
          return;
        }
        if (e.key === 'Home') {
          if (showSearch && document.activeElement === searchInputRef.current) return;
          e.preventDefault();
          highlightSourceRef.current = 'keyboard';
          const idx = filteredOptions.findIndex((o) => !o.disabled);
          setHighlightedIdx(idx);
          return;
        }
        if (e.key === 'End') {
          if (showSearch && document.activeElement === searchInputRef.current) return;
          e.preventDefault();
          highlightSourceRef.current = 'keyboard';
          for (let i = filteredOptions.length - 1; i >= 0; i--) {
            if (!filteredOptions[i]?.disabled) {
              setHighlightedIdx(i);
              break;
            }
          }
          return;
        }
        if (e.key === 'Enter' || (e.key === ' ' && !showSearch)) {
          if (highlightedIdx >= 0 && filteredOptions[highlightedIdx]) {
            e.preventDefault();
            commitSelection(filteredOptions[highlightedIdx]);
          }
        }
      };
      const handleResize = () => updatePosition();
      const handleScroll = (e: Event) => {
        if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
          return;
        }
        updatePosition();
      };

      window.addEventListener('mousedown', handlePointerDown, true);
      window.addEventListener('keydown', handleKeyDown, true);
      window.addEventListener('resize', handleResize);
      window.addEventListener('scroll', handleScroll, true);
      return () => {
        window.removeEventListener('mousedown', handlePointerDown, true);
        window.removeEventListener('keydown', handleKeyDown, true);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('scroll', handleScroll, true);
      };
    }, [
      closeMenu,
      commitSelection,
      filteredOptions,
      highlightedIdx,
      open,
      showSearch,
      updatePosition,
    ]);

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (
        !open &&
        (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ')
      ) {
        e.preventDefault();
        setOpen(true);
      }
    };

    const searchPlaceholderText = t.searchPlaceholder || 'Search...';
    const noResultsText = t.cmdPaletteNoResults || 'No results found';
    const clearSearchText = t.clearSearch || 'Clear';
    const menuPresence = useAnimatedPresence(open, 140);

    const menuPortal =
      menuPresence.shouldRender && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              data-testid={testId ? `${testId}-menu` : undefined}
              data-menu-origin={panelStyle.origin}
              style={{
                position: 'fixed',
                left: `${panelStyle.left}px`,
                top: `${panelStyle.top}px`,
                minWidth: `${panelStyle.minWidth}px`,
                maxWidth: `${panelStyle.maxWidth}px`,
                zIndex: 110,
              }}
              className={`ag-menu-panel ${
                menuPresence.isClosing
                  ? 'animate-context-menu-out pointer-events-none'
                  : 'animate-context-menu'
              }`}
            >
              {showSearch && (
                <div className="ag-menu-search">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      highlightSourceRef.current = 'keyboard';
                      setHighlightedIdx(0);
                    }}
                    placeholder={searchPlaceholderText}
                    aria-label={searchPlaceholderText}
                    className="w-full min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSearchQuery('');
                        highlightSourceRef.current = 'keyboard';
                        setHighlightedIdx(0);
                        searchInputRef.current?.focus();
                      }}
                      aria-label={clearSearchText}
                      className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}

              <div
                ref={listRef}
                style={{ maxHeight: `${panelStyle.maxHeight}px` }}
                className="overflow-y-auto p-1.5 space-y-0.5"
              >
                {groupedRows.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                    {noResultsText}
                  </div>
                ) : (
                  groupedRows.map((row) => {
                    if (row.kind === 'group') {
                      return (
                        <div key={row.id} className="ag-menu-group-label">
                          {row.label}
                        </div>
                      );
                    }
                    const { opt, index } = row;
                    const isSelected = opt.value === currentValue;
                    const isHighlighted = index === highlightedIdx;
                    return (
                      <button
                        key={`${opt.value}-${index}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        data-value={opt.value}
                        data-option-index={index}
                        data-selected={isSelected ? 'true' : undefined}
                        data-highlighted={isHighlighted ? 'true' : undefined}
                        onMouseEnter={() => {
                          highlightSourceRef.current = 'pointer';
                          setHighlightedIdx(index);
                        }}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => commitSelection(opt)}
                        className="ag-menu-item"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {opt.color && <ColorDot color={opt.color} size="xs" />}
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {isSelected && (
                          <Check className="ms-2 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>,
            document.body,
          )
        : null;

    return (
      <div className={`relative inline-flex items-center ${wrapperClassName}`}>
        <button
          ref={setMergedRef}
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          title={title ?? selectedOption?.label}
          data-testid={testId}
          data-value={currentValue}
          onClick={() => {
            if (!disabled) setOpen((prev) => !prev);
          }}
          onKeyDown={handleTriggerKeyDown}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-[var(--app-bg)] py-1.5 ps-3 pe-8 text-start text-xs text-[var(--app-text)] outline-none transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
            open
              ? 'border-[var(--app-accent)]'
              : 'border-[var(--app-border-strong)] focus:border-[var(--app-accent)]'
          } ${selectClassName} ${className}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selectedOption?.color && <ColorDot color={selectedOption.color} size="xs" />}
            <span className="truncate">{selectedOption?.label ?? ''}</span>
          </span>
        </button>
        <ChevronDown
          aria-hidden="true"
          className={`pointer-events-none absolute end-2.5 h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--text-primary)]' : ''
          } ${chevronClassName}`}
        />
        {menuPortal}
      </div>
    );
  },
);
