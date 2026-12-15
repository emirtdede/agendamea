import { RotateCcw, X } from 'lucide-react';
import React from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import type { InfoToastState, UndoToastState } from '../hooks/useToast';
import { useI18n } from '../i18n/I18nContext';

interface ToastContainerProps {
  undoToast: UndoToastState | null;
  infoToast: InfoToastState | null;
  liftForBulkBar?: boolean;
  onUndo: () => void;
  onClearUndo: () => void;
  onPauseUndo?: () => void;
  onResumeUndo?: () => void;
  onClearInfo: () => void;
}

export const ToastContainer = React.memo(function ToastContainer({
  undoToast,
  infoToast,
  liftForBulkBar = false,
  onUndo,
  onClearUndo,
  onPauseUndo,
  onResumeUndo,
  onClearInfo,
}: ToastContainerProps) {
  const { t } = useI18n();
  const infoPresence = useAnimatedPresence(infoToast, 180);
  const undoPresence = useAnimatedPresence(undoToast, 180);

  if (!infoPresence.shouldRender && !undoPresence.shouldRender) {
    return null;
  }

  const activeInfo = infoPresence.retainedValue;
  const activeUndo = undoPresence.retainedValue;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-[90] flex flex-col items-center gap-2 px-4 transition-[bottom] duration-200 ${
        liftForBulkBar ? 'bottom-[4.75rem]' : 'bottom-5'
      }`}
    >
      {infoPresence.shouldRender && activeInfo && (
        <div
          role={activeInfo.tone === 'error' ? 'alert' : 'status'}
          aria-live={activeInfo.tone === 'error' ? 'assertive' : 'polite'}
          data-testid={activeInfo.tone === 'error' ? 'error-toast' : 'info-toast'}
          className={`app-menu-surface pointer-events-auto flex max-w-[min(460px,calc(100vw-2rem))] items-center gap-3 rounded-xl border bg-[var(--app-surface)] px-4 py-2.5 text-xs shadow-lg ${
            infoPresence.isClosing ? 'animate-fade-out pointer-events-none' : 'animate-toast-up'
          } ${
            activeInfo.tone === 'error'
              ? 'border-red-500/40 text-red-600 dark:text-red-400'
              : 'border-[var(--app-border-strong)] text-[var(--app-text)]'
          }`}
        >
          <span className="min-w-0 break-words leading-snug">{activeInfo.message}</span>
          <button
            type="button"
            onClick={onClearInfo}
            aria-label={t.closeMenu}
            className="shrink-0 text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {undoPresence.shouldRender && activeUndo && (
        <div
          role="status"
          aria-live="polite"
          data-testid="undo-toast"
          onMouseEnter={onPauseUndo}
          onMouseLeave={onResumeUndo}
          onFocus={onPauseUndo}
          onBlur={onResumeUndo}
          className={`app-menu-surface pointer-events-auto flex max-w-[min(460px,calc(100vw-2rem))] items-center gap-3.5 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-4 py-2.5 text-sm shadow-lg ${
            undoPresence.isClosing ? 'animate-fade-out pointer-events-none' : 'animate-toast-up'
          }`}
        >
          <span
            className="min-w-0 break-words leading-snug line-clamp-2 text-[var(--app-text)]"
            title={activeUndo.label}
          >
            {activeUndo.label}
          </span>
          <button
            type="button"
            data-testid="undo-toast-button"
            onClick={onUndo}
            className="inline-flex shrink-0 items-center gap-1.5 font-medium text-[var(--app-accent-text)] hover:underline whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.undoButton}</span>
          </button>
          <button
            type="button"
            onClick={onClearUndo}
            aria-label={t.closeMenu}
            className="shrink-0 text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
});
