import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePreferencesSelector } from '../store/preferencesStore';
import type { Category, Todo } from '../types';
import { TodoItemView } from './TodoItem';

export const TODO_VIRTUALIZATION_THRESHOLD = 60;
const ESTIMATED_ROW_HEIGHT_PX = 68;
const OVERSCAN_ROWS = 10;

interface VirtualizedTodoListProps {
  todos: Todo[];
  categoryMap: Map<string, Category>;
  todayStr: string;
  selectedTodoId: string | null;
  selectedTodoIds?: ReadonlySet<string>;
  cutTodoIds?: ReadonlySet<string>;
  canDrag: boolean;
  draggedTodoId: string | null;
  todoDropTarget: { id: string; position: 'before' | 'after' } | null;
  onSelect: (id: string, event?: React.MouseEvent) => void;
  onToggleComplete: (id: string, completed: boolean) => void;
  onToggleImportant: (id: string, important: boolean) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragLeave: (id: string) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>, targetId: string) => void;
  onDragEnd: () => void;
  onTagClick: (tag: string) => void;
  onContextMenu: (e: React.MouseEvent, todo: Todo) => void;
}

function findScrollParent(el: HTMLElement | null): HTMLElement | null {
  let current = el?.parentElement ?? null;
  while (current) {
    const style = window.getComputedStyle(current);
    if (/(auto|scroll)/i.test(style.overflowY)) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

/** Binary searches cumulative row offsets to find the first row whose bottom exceeds `offsetPx`. */
export function findRowIndexAtOffset(offsets: readonly number[], offsetPx: number): number {
  const count = offsets.length - 1;
  if (count <= 0 || offsetPx <= 0) return 0;
  const totalHeight = offsets[count] ?? 0;
  if (offsetPx >= totalHeight) return Math.max(0, count - 1);

  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((offsets[mid + 1] ?? 0) <= offsetPx) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

interface VirtualRowProps {
  id: string;
  registerRowNode: (id: string, node: HTMLDivElement | null) => void;
  children: React.ReactNode;
}

const VirtualRow = React.memo(function VirtualRow({
  id,
  registerRowNode,
  children,
}: VirtualRowProps) {
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      registerRowNode(id, node);
    },
    [id, registerRowNode],
  );
  return (
    <div data-vrow-id={id} ref={ref}>
      {children}
    </div>
  );
});

export const VirtualizedTodoList = React.memo(function VirtualizedTodoList({
  todos,
  categoryMap,
  todayStr,
  selectedTodoId,
  selectedTodoIds,
  cutTodoIds,
  canDrag,
  draggedTodoId,
  todoDropTarget,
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
}: VirtualizedTodoListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const timeFormat = usePreferencesSelector((s) => s.timeFormat, Object.is);
  const shouldVirtualize = todos.length >= TODO_VIRTUALIZATION_THRESHOLD;
  const [range, setRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 50,
  });

  // Measured per-row pixel heights prevent blank viewports and scroll oscillation when tall rows
  // (notes, tags, multiline titles) exceed the 68px baseline estimate.
  const measuredHeightsRef = useRef<Map<string, number>>(new Map());
  const rowNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const [measureVersion, setMeasureVersion] = useState(0);

  // Prune stale measured heights whenever the visible todo list shrinks or changes membership
  useEffect(() => {
    const activeIds = new Set(todos.map((td) => td.id));
    for (const id of measuredHeightsRef.current.keys()) {
      if (!activeIds.has(id)) {
        measuredHeightsRef.current.delete(id);
      }
    }
  }, [todos]);

  useEffect(() => {
    if (!shouldVirtualize || typeof ResizeObserver === 'undefined') return;
    let rafBump: number | null = null;
    const ro = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const id = el.dataset.vrowId;
        if (!id) continue;
        const nextH = Math.round(entry.contentRect.height);
        if (nextH > 0 && measuredHeightsRef.current.get(id) !== nextH) {
          measuredHeightsRef.current.set(id, nextH);
          changed = true;
        }
      }
      if (changed && rafBump === null) {
        rafBump = window.requestAnimationFrame(() => {
          rafBump = null;
          setMeasureVersion((v) => v + 1);
        });
      }
    });
    resizeObserverRef.current = ro;
    for (const node of rowNodesRef.current.values()) {
      ro.observe(node);
    }
    return () => {
      if (rafBump !== null) window.cancelAnimationFrame(rafBump);
      ro.disconnect();
      resizeObserverRef.current = null;
    };
  }, [shouldVirtualize]);

  const registerRowNode = useCallback((id: string, node: HTMLDivElement | null) => {
    const prev = rowNodesRef.current.get(id);
    if (prev && prev !== node) {
      resizeObserverRef.current?.unobserve(prev);
      rowNodesRef.current.delete(id);
    }
    if (node) {
      rowNodesRef.current.set(id, node);
      resizeObserverRef.current?.observe(node);
      const h = Math.round(node.getBoundingClientRect().height);
      if (h > 0 && measuredHeightsRef.current.get(id) !== h) {
        measuredHeightsRef.current.set(id, h);
      }
    }
  }, []);

  const rowOffsets = useMemo(() => {
    void measureVersion;
    const offsets = new Array<number>(todos.length + 1);
    offsets[0] = 0;
    let acc = 0;
    for (let i = 0; i < todos.length; i += 1) {
      const td = todos[i];
      const h = td
        ? (measuredHeightsRef.current.get(td.id) ?? ESTIMATED_ROW_HEIGHT_PX)
        : ESTIMATED_ROW_HEIGHT_PX;
      acc += h;
      offsets[i + 1] = acc;
    }
    return offsets;
  }, [todos, measureVersion]);

  const rowOffsetsRef = useRef<number[]>(rowOffsets);
  rowOffsetsRef.current = rowOffsets;
  const scheduleRecomputeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!shouldVirtualize) return;
    const container = containerRef.current;
    if (!container) return;
    const scrollParent = findScrollParent(container);
    let rafId: number | null = null;

    const recompute = () => {
      rafId = null;
      const offsets = rowOffsetsRef.current;
      const count = todos.length;
      if (count === 0) return;

      const scrollerHeight = scrollParent
        ? scrollParent.clientHeight
        : typeof window !== 'undefined'
          ? window.innerHeight
          : 720;
      const containerRect = container.getBoundingClientRect();
      const scrollerTop = scrollParent ? scrollParent.getBoundingClientRect().top : 0;
      const visibleTopOffset = Math.max(0, scrollerTop - containerRect.top);
      const visibleBottomOffset = visibleTopOffset + Math.max(scrollerHeight, 200);

      const firstVisible = findRowIndexAtOffset(offsets, visibleTopOffset);
      const lastVisible = findRowIndexAtOffset(offsets, visibleBottomOffset);
      const start = Math.max(0, firstVisible - OVERSCAN_ROWS);
      const end = Math.min(count, Math.max(start + 1, lastVisible + 1 + OVERSCAN_ROWS));

      setRange((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };

    const scheduleRecompute = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(recompute);
    };

    scheduleRecomputeRef.current = scheduleRecompute;
    recompute();
    const target: EventTarget = scrollParent ?? window;
    target.addEventListener('scroll', scheduleRecompute, { passive: true });
    window.addEventListener('resize', scheduleRecompute, { passive: true });

    return () => {
      scheduleRecomputeRef.current = null;
      target.removeEventListener('scroll', scheduleRecompute);
      window.removeEventListener('resize', scheduleRecompute);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [shouldVirtualize, todos.length]);

  useEffect(() => {
    if (!shouldVirtualize || rowOffsets.length <= 1) return;
    scheduleRecomputeRef.current?.();
  }, [shouldVirtualize, rowOffsets]);

  const { slice, topSpacerPx, bottomSpacerPx } = useMemo(() => {
    if (!shouldVirtualize) {
      return { slice: todos, topSpacerPx: 0, bottomSpacerPx: 0 };
    }
    const maxStart = Math.max(0, todos.length - 1);
    const clampedStart = Math.max(0, Math.min(range.start, maxStart));
    const clampedEnd = Math.max(
      clampedStart + (todos.length > 0 ? 1 : 0),
      Math.min(range.end, todos.length),
    );
    const totalHeight = rowOffsets[todos.length] ?? 0;
    const topPx = rowOffsets[clampedStart] ?? 0;
    const endPx = rowOffsets[clampedEnd] ?? totalHeight;
    return {
      slice: todos.slice(clampedStart, clampedEnd),
      topSpacerPx: topPx,
      bottomSpacerPx: Math.max(0, totalHeight - endPx),
    };
  }, [shouldVirtualize, todos, range.start, range.end, rowOffsets]);

  return (
    <div
      ref={containerRef}
      data-testid="todo-list"
      data-virtualized={shouldVirtualize ? 'true' : 'false'}
      className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
    >
      {topSpacerPx > 0 && <div aria-hidden="true" style={{ height: `${topSpacerPx}px` }} />}
      {slice.map((todo) =>
        shouldVirtualize ? (
          <VirtualRow key={todo.id} id={todo.id} registerRowNode={registerRowNode}>
            <TodoItemView
              todo={todo}
              category={todo.categoryId ? categoryMap.get(todo.categoryId) : undefined}
              todayStr={todayStr}
              timeFormat={timeFormat}
              isSelected={selectedTodoId === todo.id}
              isMultiSelected={selectedTodoIds?.has(todo.id) ?? false}
              isCut={cutTodoIds?.has(todo.id) ?? false}
              canDrag={canDrag}
              isDragging={draggedTodoId === todo.id}
              dropIndicator={
                todoDropTarget && todoDropTarget.id === todo.id ? todoDropTarget.position : null
              }
              onSelect={onSelect}
              onToggleComplete={onToggleComplete}
              onToggleImportant={onToggleImportant}
              onTogglePin={onTogglePin}
              onDelete={onDelete}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onDragEnd={onDragEnd}
              onTagClick={onTagClick}
              onContextMenu={onContextMenu}
            />
          </VirtualRow>
        ) : (
          <TodoItemView
            key={todo.id}
            todo={todo}
            category={todo.categoryId ? categoryMap.get(todo.categoryId) : undefined}
            todayStr={todayStr}
            timeFormat={timeFormat}
            isSelected={selectedTodoId === todo.id}
            isMultiSelected={selectedTodoIds?.has(todo.id) ?? false}
            isCut={cutTodoIds?.has(todo.id) ?? false}
            canDrag={canDrag}
            isDragging={draggedTodoId === todo.id}
            dropIndicator={
              todoDropTarget && todoDropTarget.id === todo.id ? todoDropTarget.position : null
            }
            onSelect={onSelect}
            onToggleComplete={onToggleComplete}
            onToggleImportant={onToggleImportant}
            onTogglePin={onTogglePin}
            onDelete={onDelete}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onDragEnd={onDragEnd}
            onTagClick={onTagClick}
            onContextMenu={onContextMenu}
          />
        ),
      )}
      {bottomSpacerPx > 0 && <div aria-hidden="true" style={{ height: `${bottomSpacerPx}px` }} />}
    </div>
  );
});
