import { Info } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';

interface InfoTooltipProps {
  text: string;
  label?: string;
  className?: string;
  testId?: string;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  placement: 'top' | 'bottom';
}

const TOOLTIP_MAX_WIDTH = 272;
const VIEWPORT_PADDING = 12;

export function InfoTooltip({ text, label, className = '', testId }: InfoTooltipProps) {
  const { t } = useI18n();
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const el = buttonRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const showBelow = rect.top < 110 && vh - rect.bottom > 110;
    const measuredW =
      tooltipRef.current?.offsetWidth || Math.min(TOOLTIP_MAX_WIDTH, vw - VIEWPORT_PADDING * 2);
    const desiredLeft = rect.left + rect.width / 2 - measuredW / 2;
    const clampedLeft = Math.max(
      VIEWPORT_PADDING,
      Math.min(vw - VIEWPORT_PADDING - measuredW, desiredLeft),
    );
    setCoords(
      showBelow
        ? {
            top: rect.bottom + 8,
            left: clampedLeft,
            placement: 'bottom',
          }
        : {
            bottom: vh - rect.top + 8,
            left: clampedLeft,
            placement: 'top',
          },
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition]);

  const handleOpen = useCallback(() => {
    clearCloseTimer();
    updatePosition();
    setOpen(true);
  }, [clearCloseTimer, updatePosition]);

  const handleDelayedClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 90);
  }, [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => updatePosition();
    const onPointerDown = (e: PointerEvent) => {
      if (buttonRef.current && !buttonRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, updatePosition]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  const accessibleLabel = label || t.moreInfoLabel;
  const tooltipPresence = useAnimatedPresence(open && Boolean(coords), 125);

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        data-testid={testId}
        aria-label={accessibleLabel}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={handleOpen}
        onMouseLeave={handleDelayedClose}
        onFocus={handleOpen}
        onBlur={handleDelayedClose}
        onClick={(e) => {
          e.stopPropagation();
          if (open) {
            setOpen(false);
          } else {
            handleOpen();
          }
        }}
        className="ag-hover-glow inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:text-[var(--text-primary)] focus-visible:text-[var(--text-primary)]"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {tooltipPresence.shouldRender &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              maxWidth: TOOLTIP_MAX_WIDTH,
            }}
            className="pointer-events-none z-[120]"
          >
            <div
              id={tooltipId}
              role="tooltip"
              className={`app-menu-surface rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-3 py-2 text-[11.5px] leading-relaxed font-normal text-[var(--app-text-secondary)] shadow-xl ${
                tooltipPresence.isClosing ? 'animate-tooltip-out' : 'animate-tooltip-pop'
              }`}
            >
              {text}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
