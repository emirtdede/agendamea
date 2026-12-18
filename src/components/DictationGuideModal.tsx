import { CheckCircle2, ExternalLink, HelpCircle, Mic, ShieldAlert, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../i18n/I18nContext';
import type { DictationStatus } from '../types';

interface DictationGuideModalProps {
  isClosing?: boolean;
  onClose: () => void;
  onStartDictation: () => void;
}

export function DictationGuideModal({
  isClosing = false,
  onClose,
  onStartDictation,
}: DictationGuideModalProps) {
  const { t, lang } = useI18n();
  const isOnline = useOnlineStatus();
  const [status, setStatus] = useState<DictationStatus | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .getDictationStatus(lang)
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      active = false;
    };
  }, [lang]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onClose]);

  const openSpeechSettings = () => {
    const uri = status?.privacySettingsUri || 'ms-settings:privacy-speech';
    if (window.agendameaWindow?.openExternalUrl) {
      void window.agendameaWindow.openExternalUrl(uri);
    }
  };

  const privacyOff = status?.onlineSpeechEnabled === false;
  const privacyOn = status?.onlineSpeechEnabled === true;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dictation-guide-title"
      data-testid="dictation-guide-modal"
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
        onClick={onClose}
        className={`ag-modal-scrim fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />

      <section
        data-modal-surface="true"
        className={`relative z-10 w-full max-w-[460px] overflow-hidden rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-accent-text)]">
              <Mic className="h-4 w-4" />
            </span>
            <h2
              id="dictation-guide-title"
              className="truncate font-display text-[15px] font-bold tracking-tight text-[var(--app-text)]"
            >
              {t.dictationGuideTitle}
            </h2>
          </div>
          <button
            type="button"
            data-testid="dictation-guide-close-btn"
            onClick={onClose}
            aria-label={t.closeMenu}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4 text-xs leading-relaxed text-[var(--app-text-muted)]">
          <p className="text-[13px] text-[var(--app-text)]">{t.dictationGuideDesc}</p>

          {!isOnline && (
            <div
              data-testid="dictation-offline-banner"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300"
            >
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-snug">{t.dictationGuideOffline}</p>
            </div>
          )}

          {privacyOff && (
            <div
              data-testid="dictation-privacy-off-banner"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-2 min-w-0 flex-1">
                <p className="leading-snug">{t.dictationGuidePrivacyOff}</p>
                <button
                  type="button"
                  data-testid="dictation-open-privacy-settings-btn"
                  onClick={openSpeechSettings}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11.5px] font-semibold transition-colors hover:bg-amber-500/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t.dictationOpenSpeechSettings}</span>
                </button>
              </div>
            </div>
          )}

          {privacyOn && (
            <div
              data-testid="dictation-privacy-on-banner"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-800 dark:text-emerald-300"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="leading-snug">{t.dictationGuidePrivacyOn}</p>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5">
            <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            <p className="text-[11.5px] leading-snug text-[var(--app-text-muted)]">
              {t.dictationReopenHint}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface)]/55 px-5 py-3">
          {!privacyOff && (
            <button
              type="button"
              data-testid="dictation-open-privacy-settings-btn"
              onClick={openSpeechSettings}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t.dictationOpenSpeechSettings}</span>
            </button>
          )}
          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp"
            >
              {t.externalModalCloseButton}
            </button>
            <button
              type="button"
              data-testid="dictation-guide-start-btn"
              onClick={() => {
                onClose();
                onStartDictation();
              }}
              className="app-accent-bg inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ag-hover-accent-glow"
              style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
            >
              <Mic className="h-3.5 w-3.5" />
              <span>{t.dictationStartNow}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
