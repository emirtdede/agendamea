import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { shouldSkipTransitionAnimation } from '../hooks/useAnimatedPresence';

export interface ContextMenuItem {
  id: string;
  label?: string;
  icon?: React.ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
}

export interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  testId?: string;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  items,
  onClose,
  testId = 'context-menu',
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [isClosing, setIsClosing] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    if (shouldSkipTransitionAnimation()) {
      onCloseRef.current();
      return;
    }
    closingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 135);
  }, []);

  useEffect(() => {
    void x;
    void y;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (closingRef.current) {
      closingRef.current = false;
      setIsClosing(false);
    }
  }, [x, y]);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    [],
  );
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }>({ left: x, top: y, origin: 'top-left' });
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightSourceRef = useRef<'keyboard' | 'pointer'>('pointer');

  const actionableItems = useMemo(
    () => items.filter((item) => !item.divider && !item.disabled),
    [items],
  );

  const itemCount = items.length;
  useLayoutEffect(() => {
    void itemCount;
    const el = menuRef.current;
    if (!el) return;
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Measure unscaled layout dimensions (offsetWidth/offsetHeight) instead of transform-scaled getBoundingClientRect
    const measuredW = el.offsetWidth || 208;
    const measuredH = Math.min(el.offsetHeight || 240, vh - pad * 2);

    const clampLeft = x + measuredW > vw - pad;
    const clampTop = y + measuredH > vh - pad;
    const maxLeft = Math.max(pad, vw - measuredW - pad);
    const maxTop = Math.max(pad, vh - measuredH - pad);

    const nextLeft = Math.min(Math.max(pad, clampLeft ? x - measuredW : x), maxLeft);
    const nextTop = Math.min(Math.max(pad, y), maxTop);
    const origin =
      clampTop && clampLeft
        ? 'bottom-right'
        : clampTop
          ? 'bottom-left'
          : clampLeft
            ? 'top-right'
            : 'top-left';

    setPos({
      left: nextLeft,
      top: nextTop,
      origin,
    });
  }, [x, y, itemCount]);

  useEffect(() => {
    if (!highlightedId || highlightSourceRef.current !== 'keyboard') return;
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(highlightedId)
        : highlightedId.replace(/["\\]/g, '\\$&');
    const targetEl = menuRef.current?.querySelector<HTMLElement>(
      `[data-testid="ctx-item-${escapedId}"]`,
    );
    targetEl?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedId]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        requestClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
        return;
      }
      if (actionableItems.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlightSourceRef.current = 'keyboard';
        setHighlightedId((prev) => {
          const curIdx = actionableItems.findIndex((item) => item.id === prev);
          const next = actionableItems[(curIdx + 1) % actionableItems.length];
          return next ? next.id : null;
        });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlightSourceRef.current = 'keyboard';
        setHighlightedId((prev) => {
          const curIdx = actionableItems.findIndex((item) => item.id === prev);
          const nextIdx = curIdx <= 0 ? actionableItems.length - 1 : curIdx - 1;
          const next = actionableItems[nextIdx];
          return next ? next.id : null;
        });
      } else if (e.key === 'Home') {
        e.preventDefault();
        highlightSourceRef.current = 'keyboard';
        setHighlightedId(actionableItems[0]?.id ?? null);
      } else if (e.key === 'End') {
        e.preventDefault();
        highlightSourceRef.current = 'keyboard';
        setHighlightedId(actionableItems[actionableItems.length - 1]?.id ?? null);
      } else if (e.key === 'Enter' && highlightedId) {
        const target = actionableItems.find((item) => item.id === highlightedId);
        if (target) {
          e.preventDefault();
          requestClose();
          target.onSelect?.();
        }
      }
    };
    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      requestClose();
    };
    const handleResize = () => requestClose();

    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [actionableItems, highlightedId, requestClose]);

  const content = (
    <div
      ref={menuRef}
      role="menu"
      data-testid={testId}
      data-menu-origin={pos.origin}
      style={{ left: `${pos.left}px`, top: `${pos.top}px`, position: 'fixed', zIndex: 100 }}
      onContextMenu={(e) => e.preventDefault()}
      onMouseLeave={() => setHighlightedId(null)}
      className={`ag-menu-panel min-w-[200px] max-w-[264px] max-h-[calc(100vh-16px)] overflow-y-auto p-1.5 space-y-0.5 ${
        isClosing ? 'animate-context-menu-out pointer-events-none' : 'animate-context-menu'
      }`}
    >
      {items.map((item) => {
        if (item.divider) {
          return <hr key={item.id} className="ag-menu-divider" />;
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            data-testid={`ctx-item-${item.id}`}
            data-highlighted={highlightedId === item.id ? 'true' : undefined}
            disabled={item.disabled}
            onMouseEnter={() => {
              if (!item.disabled) {
                highlightSourceRef.current = 'pointer';
                setHighlightedId(item.id);
              }
            }}
            onClick={() => {
              requestClose();
              item.onSelect?.();
            }}
            className={`ag-menu-item font-medium ${item.danger ? 'ag-menu-item-danger' : ''}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {item.icon && (
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center opacity-80">
                  {item.icon}
                </span>
              )}
              <span className="truncate">{item.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};
