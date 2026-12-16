import { Check, Globe, RotateCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { getLanguageMeta, type LanguageCode, SUPPORTED_LANGUAGES } from '../../i18n/languages';
import { matchesLocaleQuery } from '../../utils/todoLogic';

interface WelcomeLanguageStepProps {
  title: string;
  desc: string;
}

export function WelcomeLanguageStep({ title, desc }: WelcomeLanguageStepProps) {
  const { lang, pendingLanguage, onChangeLanguage, onRestartApp, t, meta } = useI18n();
  const [langSearch, setLangSearch] = useState('');
  const pendingMeta = useMemo(
    () => (pendingLanguage ? getLanguageMeta(pendingLanguage) : null),
    [pendingLanguage],
  );

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (item) =>
        matchesLocaleQuery(item.nativeName, q) ||
        matchesLocaleQuery(item.englishName, q) ||
        matchesLocaleQuery(item.code, q),
    );
  }, [langSearch]);

  return (
    <div className="flex flex-1 flex-col min-h-0" data-testid="welcome-language-dropdown">
      <div className="flex flex-col items-center text-center shrink-0">
        <Globe className="h-7 w-7 text-[var(--app-accent-text)]" />
        <h2
          id="welcome-modal-title"
          className="mt-2.5 font-display text-lg font-semibold tracking-tight text-[var(--app-text)]"
        >
          {title}
        </h2>
        <p className="mt-1 text-xs text-[var(--app-text-muted)]">{desc}</p>
      </div>

      <div className="mt-4 grid grid-cols-3 items-center gap-2 pe-2 shrink-0">
        <div className="relative col-span-2 flex items-center">
          <Search className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-[var(--app-text-muted)]" />
          <input
            type="text"
            value={langSearch}
            onChange={(e) => setLangSearch(e.target.value)}
            placeholder={t.languageSearchPlaceholder}
            aria-label={t.languageSearchPlaceholder}
            className="h-9 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] ps-9 pe-3 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:border-[var(--app-accent)] focus:outline-none"
          />
        </div>

        <div
          data-testid="welcome-selected-language"
          aria-live="polite"
          className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[var(--app-accent)]/45 bg-[var(--app-accent-soft)] px-3 select-none"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-xs font-semibold text-[var(--app-text)]">
              {meta.nativeName}
            </span>
            <span
              lang="en"
              dir="ltr"
              className="rounded bg-[var(--app-surface)] px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase text-[var(--app-text-muted)] shrink-0"
            >
              {meta.code}
            </span>
          </span>
          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
        </div>
      </div>

      {pendingMeta && pendingLanguage !== lang && (
        <div
          data-testid="welcome-language-pending-banner"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs shrink-0"
        >
          <span className="text-[var(--app-text-muted)] truncate">
            {t.langRestartPendingBanner}{' '}
            <strong className="font-semibold text-[var(--app-text)]">
              {pendingMeta.nativeName}
            </strong>
          </span>
          {onRestartApp && (
            <button
              type="button"
              onClick={() => void onRestartApp()}
              className="app-accent-bg shrink-0 inline-flex items-center gap-1 rounded-md bg-[var(--app-accent)] px-2 py-0.5 text-[11px] font-semibold text-[var(--app-accent-fg)] transition-opacity hover:opacity-90"
            >
              <RotateCw className="h-3 w-3" />
              <span>{t.langRestartNowButton}</span>
            </button>
          )}
        </div>
      )}

      <div
        role="listbox"
        aria-label={t.languageSectionTitle}
        data-testid="welcome-language-listbox"
        className="mt-3 grid flex-1 min-h-0 grid-cols-2 sm:grid-cols-3 content-start gap-2 overflow-y-auto pe-0.5"
      >
        {filteredLanguages.map((item) => {
          const selected = item.code === lang;
          return (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => onChangeLanguage(item.code as LanguageCode)}
              className={`flex h-10 min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg border px-3 text-start transition-colors ${
                selected
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                  : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="truncate text-xs font-medium text-[var(--app-text)]">
                  {item.nativeName}
                </span>
                <span
                  lang="en"
                  dir="ltr"
                  className="rounded bg-[var(--app-surface)] px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase text-[var(--app-text-muted)] shrink-0"
                >
                  {item.code}
                </span>
              </span>
              {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
