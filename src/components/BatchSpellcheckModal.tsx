import {
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RotateCcw,
  SpellCheck2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { BatchSpellcheckItem, BatchSpellcheckResult, TodoPatch } from '../types';

interface BatchSpellcheckModalProps {
  isClosing?: boolean;
  onClose: () => void;
  onUpdateTodo: (id: string, patch: TodoPatch) => Promise<unknown>;
  onNotifyInfo?: (message: string) => void;
}

interface AppliedSnapshot {
  todoId: string;
  field: 'title' | 'notes';
  previousText: string;
}

function itemKey(item: BatchSpellcheckItem): string {
  return `${item.todoId}::${item.field}`;
}

export function BatchSpellcheckModal({
  isClosing = false,
  onClose,
  onUpdateTodo,
  onNotifyInfo,
}: BatchSpellcheckModalProps) {
  const { t, lang } = useI18n();
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<BatchSpellcheckResult | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [isApplying, setIsApplying] = useState(false);
  const [appliedUndo, setAppliedUndo] = useState<AppliedSnapshot[] | null>(null);

  const runScan = useCallback(async () => {
    setLoading(true);
    setAppliedUndo(null);
    try {
      const res = await api.spellcheckBatch(lang, 250);
      setResult(res);
      setSelectedKeys(new Set(res.items.map(itemKey)));
    } catch {
      setResult({
        available: false,
        localeUsed: '',
        requestedLocale: lang,
        scannedTodos: 0,
        items: [],
        latencyUs: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApplying) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isApplying, onClose]);

  const items = result?.items ?? [];
  const selectedItems = useMemo(
    () => items.filter((item) => selectedKeys.has(itemKey(item))),
    [items, selectedKeys],
  );

  const toggleItem = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleApplySelected = async () => {
    if (selectedItems.length === 0 || isApplying) return;
    setIsApplying(true);
    const snapshots: AppliedSnapshot[] = [];
    try {
      for (const item of selectedItems) {
        snapshots.push({
          todoId: item.todoId,
          field: item.field,
          previousText: item.originalText,
        });
        await onUpdateTodo(
          item.todoId,
          item.field === 'title' ? { title: item.proposedText } : { notes: item.proposedText },
        );
      }
      setAppliedUndo(snapshots);
      const remaining = items.filter((item) => !selectedKeys.has(itemKey(item)));
      setResult((prev) => (prev ? { ...prev, items: remaining } : prev));
      setSelectedKeys(new Set());
      onNotifyInfo?.(t.spellcheckAppliedToast.replace('{count}', String(snapshots.length)));
    } finally {
      setIsApplying(false);
    }
  };

  const handleUndoApplied = async () => {
    if (!appliedUndo || appliedUndo.length === 0 || isApplying) return;
    setIsApplying(true);
    try {
      for (const snap of appliedUndo) {
        await onUpdateTodo(
          snap.todoId,
          snap.field === 'title' ? { title: snap.previousText } : { notes: snap.previousText },
        );
      }
      setAppliedUndo(null);
      await runScan();
    } finally {
      setIsApplying(false);
    }
  };

  const openLanguageSettings = () => {
    if (window.agendameaWindow?.openExternalUrl) {
      void window.agendameaWindow.openExternalUrl('ms-settings:regionlanguage');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-spellcheck-title"
      data-testid="batch-spellcheck-modal"
      style={{
        width: 'calc(100vw / var(--app-css-zoom, 1))',
        height: 'calc(100vh / var(--app-css-zoom, 1))',
      }}
      className={`fixed top-0 left-0 z-[85] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      <button
        type="button"
        aria-label={t.closeMenu}
        onClick={() => {
          if (!isApplying) onClose();
        }}
        className={`ag-modal-scrim fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />

      <section
        data-modal-surface="true"
        className={`relative z-10 flex max-h-[min(640px,calc((100vh/var(--app-css-zoom,1))-32px))] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-accent-text)]">
              <SpellCheck2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="batch-spellcheck-title"
                className="truncate font-display text-[15px] font-bold tracking-tight text-[var(--app-text)]"
              >
                {t.spellcheckBatchTitle}
              </h2>
              <p className="truncate text-[11.5px] text-[var(--app-text-muted)]">
                {t.spellcheckBatchDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="batch-spellcheck-close-btn"
            disabled={isApplying}
            onClick={onClose}
            aria-label={t.closeMenu}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2.5 py-12 text-xs text-[var(--app-text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--app-accent-text)]" />
              <span>{t.spellcheckScanning}</span>
            </div>
          ) : !result?.available ? (
            <div
              data-testid="spellcheck-pack-missing"
              className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4"
            >
              <p className="text-sm font-semibold text-[var(--app-text)]">
                {t.spellcheckPackMissingTitle}
              </p>
              <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
                {t.spellcheckPackMissingDesc}
              </p>
              <button
                type="button"
                data-testid="spellcheck-open-language-settings-btn"
                onClick={openLanguageSettings}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)] ag-hover-crisp"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t.spellcheckOpenLanguageSettings}</span>
              </button>
            </div>
          ) : items.length === 0 ? (
            <div
              data-testid="spellcheck-no-issues"
              className="flex flex-col items-center justify-center gap-2.5 py-10 text-center"
            >
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <p className="text-sm font-medium text-[var(--app-text)]">{t.spellcheckNoIssues}</p>
              {appliedUndo && appliedUndo.length > 0 && (
                <button
                  type="button"
                  data-testid="batch-spellcheck-undo-btn"
                  disabled={isApplying}
                  onClick={() => void handleUndoApplied()}
                  className="mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)] ag-hover-crisp"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.spellcheckUndoButton}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--app-text-muted)]">
                  {t.spellcheckIssuesCount.replace('{count}', String(items.length))}
                  {result.localeUsed ? ` · ${result.localeUsed}` : ''}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(new Set(items.map(itemKey)))}
                    className="cursor-pointer text-[var(--app-accent-text)] hover:underline"
                  >
                    {t.spellcheckSelectAll}
                  </button>
                  <span className="text-[var(--app-border-strong)]">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(new Set())}
                    className="cursor-pointer text-[var(--app-text-muted)] hover:underline"
                  >
                    {t.spellcheckClearSelection}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {items.map((item) => {
                  const key = itemKey(item);
                  const checked = selectedKeys.has(key);
                  return (
                    <label
                      key={key}
                      data-testid={`spellcheck-item-${item.todoId}-${item.field}`}
                      className={`block cursor-pointer rounded-xl border p-3 transition-colors ${
                        checked
                          ? 'border-[var(--app-accent)]/50 bg-[var(--app-surface)]'
                          : 'border-[var(--app-border)] bg-[var(--app-surface)]/55 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'app-accent-bg border-[var(--app-accent)]'
                              : 'border-[var(--app-border-strong)] bg-[var(--app-bg)]'
                          }`}
                          style={
                            checked
                              ? {
                                  backgroundColor: 'var(--app-accent)',
                                  color: 'var(--app-accent-fg)',
                                }
                              : undefined
                          }
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(key)}
                            className="sr-only"
                          />
                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-[var(--app-text)]">
                              {item.todoTitle}
                            </span>
                            <span className="shrink-0 rounded border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--app-text-muted)]">
                              {item.field === 'title'
                                ? t.spellcheckFieldTitle
                                : t.spellcheckFieldNotes}
                            </span>
                          </div>
                          <p className="break-words text-xs line-through text-[var(--app-text-muted)]">
                            {item.originalText}
                          </p>
                          <p className="break-words text-xs font-medium text-[var(--app-text)]">
                            {item.proposedText}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface)]/55 px-5 py-3 shrink-0">
          {appliedUndo && appliedUndo.length > 0 && items.length > 0 && (
            <button
              type="button"
              data-testid="batch-spellcheck-undo-btn"
              disabled={isApplying}
              onClick={() => void handleUndoApplied()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.spellcheckUndoButton}</span>
            </button>
          )}
          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp"
            >
              {t.externalModalCloseButton}
            </button>
            {items.length > 0 && (
              <button
                type="button"
                data-testid="batch-spellcheck-apply-btn"
                disabled={selectedItems.length === 0 || isApplying}
                onClick={() => void handleApplySelected()}
                className="app-accent-bg inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-45"
                style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
              >
                {isApplying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {t.spellcheckApplySelected.replace('{count}', String(selectedItems.length))}
                </span>
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
