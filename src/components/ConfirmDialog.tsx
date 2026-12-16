import { AlertTriangle, RotateCcw, Trash2, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  icon?: 'danger' | 'trash' | 'reset';
  busy?: boolean;
  busyLabel?: string;
  dialogTestId?: string;
  confirmTestId?: string;
  cancelTestId?: string;
  children?: React.ReactNode;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  icon,
  busy = false,
  busyLabel,
  dialogTestId = 'confirm-dialog',
  confirmTestId = 'confirm-dialog-confirm-btn',
  cancelTestId = 'confirm-dialog-cancel-btn',
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const raf = window.requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, busy, onCancel]);

  const { shouldRender, isClosing } = useAnimatedPresence(open, 175);

  if (!shouldRender || typeof document === 'undefined') return null;

  const resolvedIcon = icon ?? (tone === 'danger' ? 'danger' : 'reset');
  const IconComp =
    resolvedIcon === 'trash' ? Trash2 : resolvedIcon === 'reset' ? RotateCcw : AlertTriangle;

  const content = (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      data-testid={dialogTestId}
      className={`fixed inset-0 z-[115] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={cancelLabel || t.cancelButton || 'Cancel'}
        disabled={busy}
        onClick={() => {
          if (!busy) onCancel();
        }}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/50 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />
      <div
        data-modal-surface="true"
        className={`relative z-10 w-full max-w-[404px] rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] p-5 shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                tone === 'danger'
                  ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
                  : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
              }`}
            >
              <IconComp className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]"
              >
                {title}
              </h2>
              <p
                id={descId}
                className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] break-words"
              >
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label={cancelLabel || t.cancelButton || 'Cancel'}
            onClick={onCancel}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] ag-hover-glow hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children && <div className="mt-4">{children}</div>}

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[var(--border)]/80 pt-3.5">
          <button
            ref={cancelBtnRef}
            type="button"
            data-testid={cancelTestId}
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] ag-hover-card-glow hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors"
          >
            {cancelLabel || t.cancelButton || 'Cancel'}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            data-testid={confirmTestId}
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium disabled:opacity-45 transition-opacity ${
              tone === 'danger'
                ? 'bg-red-600 text-white hover:opacity-90'
                : 'app-accent-bg bg-[var(--app-accent)] text-[var(--app-accent-fg)] hover:opacity-90'
            }`}
          >
            {busy ? (busyLabel ?? confirmLabel) : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
