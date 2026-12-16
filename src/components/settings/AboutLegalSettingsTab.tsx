import { Check, Copy, ExternalLink, Heart, Info, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OPEN_SOURCE_COMPONENTS } from '../../data/openSourceLicenses';
import {
  CORPORATE_EMAILS,
  GITHUB_SPONSORS_URL,
  getAboutTabCopy,
  LIVE_LEGAL_LINKS,
  OFFICIAL_SOCIAL_LINKS,
  VELLIUM_COMPANY_NAME,
  VELLIUM_MSIX_PUBLISHER_ID,
  VELLIUM_MSIX_PUBLISHER_NAME,
  VELLIUM_WEBSITE_URL,
} from '../../i18n/core/aboutAndShortcutsCopy';
import { useI18n } from '../../i18n/I18nContext';
import type { LegalDocId } from '../../i18n/translations';
import { APP_VERSION, GITHUB_REPO_URL } from '../../utils/appVersion';
import { BrandMark } from '../BrandMark';
import { VelliumLogo } from '../VelliumLogo';

interface AboutLegalSettingsTabProps {
  onOpenLegalDoc?: (doc: LegalDocId) => void;
  onOpenWelcomeGuide?: () => void;
  onOpenGithubModal?: () => void;
  onOpenSponsorModal?: () => void;
}

function GitHubIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.09 3.29 9.4 7.86 10.92.58.11.79-.25.79-.55 0-.27-.01-1.18-.02-2.14-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18.92-.26 1.91-.38 2.89-.39.98 0 1.97.13 2.89.39 2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.42.36.79 1.07.79 2.16 0 1.56-.01 2.81-.01 3.19 0 .31.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export const AboutLegalSettingsTab = React.memo(function AboutLegalSettingsTab({
  onOpenWelcomeGuide,
  onOpenGithubModal,
  onOpenSponsorModal,
}: AboutLegalSettingsTabProps) {
  const { t, lang } = useI18n();
  const isTr = lang === 'tr';
  const copy = useMemo(() => getAboutTabCopy(lang), [lang]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const openExternal = useCallback((url: string) => {
    if (window.agendameaWindow?.openExternalUrl) {
      void window.agendameaWindow.openExternalUrl(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }, []);

  const copyValue = useCallback((key: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {
        /* ignore clipboard write error */
      });
    }
    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedKey(null);
    }, 1800);
  }, []);

  return (
    <div className="space-y-6 pb-4 animate-tab-enter" data-testid="about-legal-tab">
      {/* Page Title & Subtitle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--app-text)]">
            {copy.pageTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{copy.pageSubtitle}</p>
        </div>

        {onOpenWelcomeGuide && (
          <button
            type="button"
            data-testid="about-replay-welcome-btn"
            onClick={onOpenWelcomeGuide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
            <span>{t.welcomeReplayButton}</span>
          </button>
        )}
      </div>

      {/* Top 2-Column Hero Grid: Left Corporate Identity Card | Right Privacy & Local Security Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.55fr_1fr]">
        {/* Left Card: Agendamea + Vellium Corporate Metadata */}
        <section
          aria-label="Agendamea"
          className="flex flex-col justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5"
        >
          <div className="space-y-5">
            {/* Brand Header (Zero Hover on Logo) */}
            <div className="flex items-center gap-3.5">
              <BrandMark className="h-11 w-11 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold tracking-tight text-[var(--app-text)]">
                  Agendamea
                </h3>
                <p className="text-xs text-[var(--app-text-muted)]">
                  v{APP_VERSION} · {VELLIUM_COMPANY_NAME}
                </p>
              </div>
            </div>

            {/* 2x3 Corporate Metadata Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.companyNameLabel}
                </p>
                <p className="text-xs font-semibold text-[var(--app-text)]">
                  {VELLIUM_COMPANY_NAME}
                </p>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.officialWebsiteLabel}
                </p>
                <button
                  type="button"
                  onClick={() => openExternal(VELLIUM_WEBSITE_URL)}
                  className="inline-flex items-center gap-1 text-start text-xs font-semibold text-[var(--app-accent-text)] ag-hover-crisp"
                >
                  <span>vellium.dev</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.sourceRepositoryLabel}
                </p>
                <button
                  type="button"
                  data-testid="about-github-link"
                  onClick={() =>
                    onOpenGithubModal ? onOpenGithubModal() : openExternal(GITHUB_REPO_URL)
                  }
                  className="inline-flex items-center gap-1.5 text-start text-xs font-semibold text-[var(--app-accent-text)] ag-hover-crisp"
                >
                  <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>emirtdede/agendamea</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </button>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.supportProjectLabel}
                </p>
                <button
                  type="button"
                  data-testid="about-sponsor-link"
                  onClick={() =>
                    onOpenSponsorModal ? onOpenSponsorModal() : openExternal(GITHUB_SPONSORS_URL)
                  }
                  className="inline-flex max-w-full items-center gap-1.5 text-start text-xs font-semibold text-[var(--app-accent-text)] ag-hover-crisp"
                >
                  <Heart className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">GitHub Sponsors (emirtdede)</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </button>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.msixPublisherLabel}
                </p>
                <p className="text-xs font-semibold text-[var(--app-text)]">
                  {VELLIUM_MSIX_PUBLISHER_NAME}
                </p>
                <p className="font-mono-tabular text-[10px] text-[var(--app-text-muted)] break-all">
                  {VELLIUM_MSIX_PUBLISHER_ID}
                </p>
              </div>

              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  {copy.appVersionLabel}
                </p>
                <p className="font-mono-tabular text-xs font-semibold text-[var(--app-text)]">
                  {APP_VERSION} · © 2026
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Vellium Signature Strip */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border)] pt-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <VelliumLogo className="h-3.5 w-auto text-[var(--app-text)] shrink-0" />
              <span className="text-xs font-medium text-[var(--app-text)] truncate">
                © 2026 {VELLIUM_COMPANY_NAME}
              </span>
            </div>
            <button
              type="button"
              data-testid="about-copy-signature-btn"
              onClick={() =>
                copyValue('signature', `© 2026 ${VELLIUM_COMPANY_NAME} · ${VELLIUM_WEBSITE_URL}`)
              }
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-crisp shrink-0"
            >
              {copiedKey === 'signature' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-500" />
                  <span>{copy.copiedLabel}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>{copy.copyLabel}</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right Card: Privacy & Local Security Architecture */}
        <section
          aria-label={copy.privacyCardAria}
          className="flex flex-col justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 space-y-4"
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
              <h3 className="text-xs font-semibold text-[var(--app-text)]">
                {copy.privacyCardTitle}
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
              {copy.privacyCardBody}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text)]">
              <Info className="h-3.5 w-3.5 text-[var(--app-accent-text)] shrink-0" />
              <span>{copy.storeSourceTitle}</span>
            </div>
            <button
              type="button"
              onClick={() => openExternal(copy.companyInfoUrl)}
              className="inline-flex items-center gap-1 text-start text-xs font-medium text-[var(--app-accent-text)] ag-hover-crisp"
            >
              <span>{copy.storeSourceLinkLabel}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Official Corporate Contact Emails (3x2 / 2x3 Grid) */}
      <section aria-label={copy.emailsSectionTitle} className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[var(--app-text)]">{copy.emailsSectionTitle}</h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {CORPORATE_EMAILS.map((item) => (
            <div
              key={item.email}
              className="min-w-0 overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-1.5">
                <a
                  href={`mailto:${item.email}`}
                  onClick={(e) => {
                    if (window.agendameaWindow?.openExternalUrl) {
                      e.preventDefault();
                      void window.agendameaWindow.openExternalUrl(`mailto:${item.email}`);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-w-0 text-[11.5px] font-semibold text-[var(--app-accent-text)] ag-hover-crisp"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.email}</span>
                </a>
                <button
                  type="button"
                  onClick={() => copyValue(item.email, item.email)}
                  aria-label={`${copy.copyLabel}: ${item.email}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-crisp shrink-0"
                >
                  {copiedKey === item.email ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === item.email ? copy.copiedLabel : copy.copyLabel}</span>
                </button>
              </div>
              <p className="text-[11px] leading-snug text-[var(--app-text-muted)]">
                {isTr ? item.descTr : item.descEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Legal Documents on vellium.dev (3x5 Grid - All 15 Verified URLs) */}
      <section
        aria-label={copy.legalDocsSectionTitle}
        data-setting-id="about-legal"
        className="space-y-2.5"
      >
        <h3 className="text-xs font-semibold text-[var(--app-text)]">
          {copy.legalDocsSectionTitle}
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_LEGAL_LINKS.map((link) => {
            const title = isTr ? link.titleTr : link.titleEn;
            const url = isTr ? link.urlTr : link.urlEn;
            return (
              <button
                key={link.id}
                type="button"
                data-testid={`about-legal-link-${link.id}`}
                onClick={() => openExternal(url)}
                className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5 text-start text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors"
              >
                <span className="truncate">{title}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Official Social Media & Community (4x2 Grid) */}
      <section aria-label={copy.socialSectionTitle} className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[var(--app-text)]">{copy.socialSectionTitle}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OFFICIAL_SOCIAL_LINKS.map((social) => (
            <button
              key={social.id}
              type="button"
              onClick={() => openExternal(social.url)}
              className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2.5 text-start text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors"
            >
              <span className="truncate">{social.label}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
            </button>
          ))}
        </div>
      </section>

      {/* Third-Party Open Source Licenses (Balanced 2-Column Symmetrical Card Grid) */}
      <section aria-label={copy.openSourceTitle} className="space-y-2.5">
        <div>
          <h3 className="text-xs font-semibold text-[var(--app-text)]">{copy.openSourceTitle}</h3>
          <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
            {copy.openSourceSubtitle}
          </p>
        </div>
        <div
          data-testid="about-open-source-grid"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {OPEN_SOURCE_COMPONENTS.map((pkg) => (
            <button
              key={pkg.name}
              type="button"
              onClick={() => openExternal(pkg.url)}
              className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-3 text-start ag-hover-card-glow transition-colors"
            >
              <div className="flex w-full min-w-0 items-center justify-between gap-3">
                <span className="min-w-0 truncate text-xs font-semibold text-[var(--app-text)] leading-snug">
                  {pkg.name}
                </span>
                <span className="max-w-[55%] shrink-0 truncate font-mono-tabular text-[10.5px] font-semibold text-[var(--app-accent-text)]">
                  {pkg.license}
                </span>
              </div>
              <div className="flex w-full min-w-0 items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)]">
                <span className="min-w-0 truncate">{pkg.author}</span>
                <span className="shrink-0 font-mono-tabular text-[10.5px]">v{pkg.version}</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
});
