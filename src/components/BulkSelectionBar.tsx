import {
  Check,
  CheckSquare,
  Copy,
  CopyPlus,
  Folder,
  Pin,
  Scissors,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/I18nContext';
import type { Category } from '../types';
import { ColorDot } from './ColorDot';

interface BulkSelectionBarProps {
  selectedCount: number;
  totalVisibleCount: number;
  allSelectedCompleted: boolean;
  categories: Category[];
  onSelectAll: () => void;
  onToggleCompleteAll: () => void;
  onTogglePinAll: () => void;
  onToggleImportantAll: () => void;
  onMoveToCategory: (categoryId: string | null) => void;
  onCopy: () => void;
  onCut: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClearSelection: () => void;
}

export const BulkSelectionBar = React.memo(function BulkSelectionBar({
  selectedCount,
  totalVisibleCount,
  allSelectedCompleted,
  categories,
  onSelectAll,
  onToggleCompleteAll,
  onTogglePinAll,
  onToggleImportantAll,
  onMoveToCategory,
  onCopy,
  onCut,
  onDuplicate,
  onDelete,
  onClearSelection,
}: BulkSelectionBarProps) {
  const { t } = useI18n();
  const [catOpen, setCatOpen] = useState(false);
  const [catPos, setCatPos] = useState<{ left: number; top: number; isRtl: boolean }>({
    left: 0,
    top: 0,
    isRtl: false,
  });
  const catBtnRef = useRef<HTMLButtonElement | null>(null);
  const catMenuRef = useRef<HTMLDivElement | null>(null);

  const updateCatPos = useCallback(() => {
    const btn = catBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const pad = 8;
    const panelW = catMenuRef.current?.offsetWidth || 200;
    const panelH = catMenuRef.current?.offsetHeight || 180;
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const rawLeft = isRtl ? rect.right - panelW : rect.left;
    const left = Math.min(Math.max(pad, rawLeft), Math.max(pad, window.innerWidth - panelW - pad));
    const top = Math.max(pad, rect.top - panelH - 8);
    setCatPos({ left, top, isRtl });
  }, []);

  useEffect(() => {
    if (selectedCount === 0) {
      setCatOpen(false);
    }
  }, [selectedCount]);

  useLayoutEffect(() => {
    if (!catOpen || selectedCount === 0) return;
    updateCatPos();
    const raf = window.requestAnimationFrame(updateCatPos);
    return () => window.cancelAnimationFrame(raf);
  }, [catOpen, selectedCount, updateCatPos]);

  useEffect(() => {
    if (!catOpen || selectedCount === 0) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && !catBtnRef.current?.contains(target) && !catMenuRef.current?.contains(target)) {
        setCatOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setCatOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', updateCatPos);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', updateCatPos);
    };
  }, [catOpen, selectedCount, updateCatPos]);

  if (selectedCount === 0) return null;

  const countLabel = t.bulkSelectedCount.replace('{n}', String(selectedCount));
  const allSelected = totalVisibleCount > 0 && selectedCount >= totalVisibleCount;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[85] flex justify-center px-4">
      <div
        role="toolbar"
        aria-label={countLabel}
        data-testid="bulk-selection-bar"
        className="app-menu-surface pointer-events-auto animate-toast-up flex max-w-full items-center gap-1 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs shadow-2xl"
      >
        <span
          data-testid="bulk-selection-count"
          className="px-1.5 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
        >
          {countLabel}
        </span>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)] shrink-0" />

        {!allSelected && totalVisibleCount > 1 && (
          <button
            type="button"
            data-testid="bulk-select-all-btn"
            onClick={onSelectAll}
            title={`${t.bulkSelectAll} (Ctrl+A)`}
            aria-label={t.bulkSelectAll}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] ag-hover-crisp transition-colors whitespace-nowrap"
          >
            <CheckSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.bulkSelectAll}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="bulk-complete-btn"
          onClick={onToggleCompleteAll}
          title={`${allSelectedCompleted ? t.markCompletedDone : t.markComplete} (Space)`}
          aria-label={allSelectedCompleted ? t.markCompletedDone : t.markComplete}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp transition-colors"
        >
          <Check className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="bulk-pin-btn"
          onClick={onTogglePinAll}
          title={t.pinLabel}
          aria-label={t.pinLabel}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp transition-colors"
        >
          <Pin className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="bulk-important-btn"
          onClick={onToggleImportantAll}
          title={t.important}
          aria-label={t.important}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp hover:text-amber-500 transition-colors"
        >
          <Star className="h-3.5 w-3.5" />
        </button>

        {categories.length > 0 && (
          <button
            ref={catBtnRef}
            type="button"
            data-testid="bulk-category-btn"
            aria-expanded={catOpen}
            aria-haspopup="menu"
            onClick={() => setCatOpen((prev) => !prev)}
            title={t.categories}
            aria-label={t.categories}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              catOpen
                ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] ag-hover-crisp'
            }`}
          >
            <Folder className="h-3.5 w-3.5" />
          </button>
        )}

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)] shrink-0" />

        <button
          type="button"
          data-testid="bulk-cut-btn"
          onClick={onCut}
          title={`${t.bulkCutTasks} (Ctrl+X)`}
          aria-label={t.bulkCutTasks}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp transition-colors"
        >
          <Scissors className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="bulk-copy-btn"
          onClick={onCopy}
          title={`${t.bulkCopyTasks} (Ctrl+C)`}
          aria-label={t.bulkCopyTasks}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp transition-colors"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="bulk-duplicate-btn"
          onClick={onDuplicate}
          title={`${t.ctxDuplicateTask} (Ctrl+D)`}
          aria-label={t.ctxDuplicateTask}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] ag-hover-crisp transition-colors"
        >
          <CopyPlus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          data-testid="bulk-delete-btn"
          onClick={onDelete}
          title={`${t.deleteToTrashButton} (Delete)`}
          aria-label={t.deleteToTrashButton}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-600 dark:text-red-400 ag-hover-danger-glow transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)] shrink-0" />

        <button
          type="button"
          data-testid="bulk-clear-selection-btn"
          onClick={onClearSelection}
          title={`${t.bulkClearSelection} (Esc)`}
          aria-label={t.bulkClearSelection}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] ag-hover-crisp transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        {catOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={catMenuRef}
              role="menu"
              aria-label={t.categories}
              data-menu-origin={catPos.isRtl ? 'bottom-right' : 'bottom-left'}
              style={{
                position: 'fixed',
                left: `${catPos.left}px`,
                top: `${catPos.top}px`,
                zIndex: 112,
              }}
              className="ag-menu-panel animate-context-menu min-w-[196px] max-w-[260px] max-h-60 overflow-y-auto p-1.5 space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setCatOpen(false);
                  onMoveToCategory(null);
                }}
                className="ag-menu-item font-medium"
              >
                <span className="truncate">{t.uncategorized}</span>
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCatOpen(false);
                    onMoveToCategory(cat.id);
                  }}
                  className="ag-menu-item font-medium"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ColorDot color={cat.color} size="xs" />
                    <span className="truncate">{cat.name}</span>
                  </span>
                </button>
              ))}
            </div>,
            document.body,
          )}
      </div>
    </div>
  );
});
