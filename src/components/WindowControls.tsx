import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface WindowControlsProps {
  onNotify?: (message: string) => void;
}

/**
 * Compact 3-button Windows window management cluster (used on the AppLock screen).
 * Main workspace uses TopBar.tsx which integrates these controls on the far right.
 */
export function WindowControls({ onNotify }: WindowControlsProps) {
  const { t } = useI18n();
  const [isFullscreenOrMaximized, setIsFullscreenOrMaximized] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const bridge = typeof window !== 'undefined' ? window.agendameaWindow : undefined;
    let unsubNative: (() => void) | undefined;

    if (bridge?.isMaximized) {
      Promise.resolve(bridge.isMaximized())
        .then((val) => {
          if (active) setIsFullscreenOrMaximized(Boolean(val));
        })
        .catch(() => {
          /* ignore maximize query error */
        });
    }
    if (bridge?.onMaximizedChange) {
      unsubNative = bridge.onMaximizedChange((val) => {
        if (active) setIsFullscreenOrMaximized(Boolean(val));
      });
    }
    return () => {
      active = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, []);

  const handleMinimize = useCallback(async () => {
    if (window.agendameaWindow?.minimize) {
      await window.agendameaWindow.minimize();
      return;
    }
    window.blur();
    onNotify?.(t.windowMinimizedToast);
  }, [onNotify, t.windowMinimizedToast]);

  const handleToggleFullscreen = useCallback(async () => {
    if (window.agendameaWindow?.toggleMaximize) {
      const result = await window.agendameaWindow.toggleMaximize();
      if (typeof result === 'boolean') setIsFullscreenOrMaximized(result);
      else setIsFullscreenOrMaximized((prev) => !prev);
    }
  }, []);

  const handleClose = useCallback(async () => {
    if (window.agendameaWindow?.close) {
      await window.agendameaWindow.close();
      return;
    }
    window.close();
  }, []);

  const maximizeTitle = isFullscreenOrMaximized ? t.windowRestore : t.windowMaximize;

  return (
    <fieldset
      aria-label={t.windowControlsLabel}
      className="app-no-drag m-0 flex items-center gap-0.5 border-0 p-0"
    >
      <button
        type="button"
        onClick={() => void handleMinimize()}
        aria-label={t.windowMinimize}
        title={t.windowMinimize}
        className="app-no-drag flex h-7 w-8 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M2 6.5H10" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => void handleToggleFullscreen()}
        aria-label={maximizeTitle}
        title={maximizeTitle}
        aria-pressed={isFullscreenOrMaximized}
        className="app-no-drag flex h-7 w-8 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
      >
        {isFullscreenOrMaximized ? (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="M3.75 3.75V2.5C3.75 2.08579 4.08579 1.75 4.5 1.75H9.5C9.91421 1.75 10.25 2.08579 10.25 2.5V7.5C10.25 7.91421 9.91421 8.25 9.5 8.25H8.25"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <rect
              x="1.75"
              y="3.75"
              width="6.5"
              height="6.5"
              rx="1"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          </svg>
        ) : (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={() => void handleClose()}
        aria-label={t.windowClose}
        title={t.windowClose}
        className="app-no-drag flex h-7 w-8 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-danger-glow"
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </fieldset>
  );
}
