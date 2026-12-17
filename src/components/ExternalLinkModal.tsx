import { Check, CheckCircle2, Copy, ExternalLink, Heart, Shield, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import { GithubMark } from './TopBar';

export const AGENDAMEA_GITHUB_URL = 'https://github.com/emirtdede/vellium-tasks';
export const AGENDAMEA_SPONSOR_URL = 'https://github.com/sponsors/emirtdede';

interface ExternalLinkModalProps {
  variant: 'github' | 'sponsor' | null;
  onClose: () => void;
}

export function ExternalLinkModal({ variant, onClose }: ExternalLinkModalProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const { shouldRender, isClosing, retainedValue } = useAnimatedPresence(variant, 175);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (variant !== undefined) {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setCopied(false);
    }
  }, [variant]);

  useEffect(() => {
    if (!variant) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [variant, onClose]);

  if (!shouldRender || !retainedValue) return null;

  const isGithub = retainedValue === 'github';
  const targetUrl = isGithub ? AGENDAMEA_GITHUB_URL : AGENDAMEA_SPONSOR_URL;

  const title = isGithub ? t.githubModalTitle : t.sponsorModalTitle;
  const description = isGithub ? t.githubModalDesc : t.sponsorModalDesc;
  const rows = isGithub
    ? [
        {
          id: 'gh-1',
          icon: <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />,
          text: t.githubModalItem1,
        },
        {
          id: 'gh-2',
          icon: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />,
          text: t.githubModalItem2,
        },
        {
          id: 'gh-3',
          icon: <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />,
          text: t.githubModalItem3,
        },
      ]
    : [
        {
          id: 'sp-1',
          icon: <Heart className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />,
          text: t.sponsorModalItem1,
        },
        {
          id: 'sp-2',
          icon: <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />,
          text: t.sponsorModalItem2,
        },
        {
          id: 'sp-3',
          icon: <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />,
          text: t.sponsorModalItem3,
        },
      ];

  const ctaLabel = isGithub ? t.githubModalOpenButton : t.sponsorModalOpenButton;

  const handleCopy = () => {
    const writePromise = navigator.clipboard?.writeText?.(targetUrl);
    if (!writePromise) return;
    void writePromise
      .then(() => {
        if (!isMountedRef.current) return;
        setCopied(true);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          if (isMountedRef.current) setCopied(false);
        }, 1600);
      })
      .catch(() => {
        /* ignore clipboard error */
      });
  };

  const handleOpenExternal = () => {
    if (window.agendameaWindow?.openExternalUrl) {
      void window.agendameaWindow.openExternalUrl(targetUrl);
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="external-link-modal-title"
      data-testid={`external-modal-${retainedValue}`}
      className={`fixed inset-0 z-[80] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.closeMenu}
        onClick={onClose}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/55 backdrop-blur-[2px] ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />

      <div
        data-modal-surface="true"
        className={`relative z-10 w-full max-w-[490px] overflow-hidden rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] text-[var(--app-text)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {isGithub ? (
              <GithubMark className="h-[18px] w-[18px] shrink-0 text-[var(--app-text)]" />
            ) : (
              <Heart className="h-[18px] w-[18px] shrink-0 text-rose-500 dark:text-rose-400" />
            )}
            <h2
              id="external-link-modal-title"
              className="truncate font-display text-[15px] font-semibold text-[var(--app-text)]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            data-testid="external-modal-close-x"
            onClick={onClose}
            aria-label={t.closeMenu}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          <p className="text-[13px] leading-relaxed text-[var(--app-text-muted)]">{description}</p>

          {/* 3 Highlight Rows */}
          <div className="divide-y divide-[var(--app-border)] overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]">
            {rows.map((row) => (
              <div key={row.id} className="flex items-start gap-3 px-4 py-3">
                {row.icon}
                <span className="text-[13px] font-medium leading-snug text-[var(--app-text)]">
                  {row.text}
                </span>
              </div>
            ))}
          </div>

          {/* Target Address Card */}
          <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                {t.externalModalTargetAddressLabel}
              </span>
              <button
                type="button"
                data-testid="external-modal-copy-btn"
                onClick={handleCopy}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-glow"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
                    <span className="text-[var(--app-accent-text)]">{t.docsCopiedLabel}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t.docsCopyButton}</span>
                  </>
                )}
              </button>
            </div>
            <div
              lang="en"
              dir="ltr"
              className="break-all font-mono-tabular text-[13px] font-medium text-[var(--app-accent-text)]"
            >
              {targetUrl}
            </div>
            <p className="text-[11.5px] leading-relaxed text-[var(--app-text-muted)]">
              {t.externalModalBrowserHint}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--app-border)] px-5 py-3.5">
          <button
            type="button"
            data-testid="external-modal-cancel-btn"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-4 text-xs font-medium text-[var(--app-text-muted)] ag-hover-card-glow"
          >
            {t.externalModalCloseButton}
          </button>
          <button
            type="button"
            data-testid="external-modal-open-btn"
            onClick={handleOpenExternal}
            className="app-accent-bg inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-semibold ag-hover-accent-glow"
            style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
          >
            <span>{ctaLabel}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
