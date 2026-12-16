import { Calendar, Check, Globe, RotateCw, Search } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { getLanguageMeta, type LanguageCode } from '../../i18n/languages';
import type { TimeFormatPreference, WeekStartDay } from '../../types';
import { matchesLocaleQuery } from '../../utils/todoLogic';
import { SelectField } from '../SelectField';
import { SettingsTabHeader } from './SettingsTabHeader';

interface LanguageRegionSettingsTabProps {
  weekStartsOn: WeekStartDay;
  timeFormat: TimeFormatPreference;
  expandLanguageSeq?: number;
  onChangeWeekStartsOn: (day: WeekStartDay) => void;
  onChangeTimeFormat: (fmt: TimeFormatPreference) => void;
  onResetLanguageRegion: () => void;
}

export const LanguageRegionSettingsTab = React.memo(function LanguageRegionSettingsTab({
  weekStartsOn,
  timeFormat,
  expandLanguageSeq,
  onChangeWeekStartsOn,
  onChangeTimeFormat,
  onResetLanguageRegion,
}: LanguageRegionSettingsTabProps) {
  const { t, lang, pendingLanguage, meta, languages, onChangeLanguage, onRestartApp } = useI18n();
  const pendingMeta = useMemo(
    () => (pendingLanguage ? getLanguageMeta(pendingLanguage) : null),
    [pendingLanguage],
  );
  const [langSearch, setLangSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expandLanguageSeq) {
      searchInputRef.current?.focus();
    }
  }, [expandLanguageSeq]);

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim();
    if (!q) return languages;
    return languages.filter(
      (item) =>
        matchesLocaleQuery(item.nativeName, q) ||
        matchesLocaleQuery(item.englishName, q) ||
        matchesLocaleQuery(item.code, q),
    );
  }, [langSearch, languages]);

  return (
    <div className="space-y-5 pb-4 animate-tab-enter">
      <SettingsTabHeader
        subtitle={t.welcomeLanguageDesc}
        onReset={onResetLanguageRegion}
        resetTestId="language-region-reset-btn"
      />

      {/* Card 1: Application Language (21 Global Languages - Directly Visible & Searchable) */}
      <section
        aria-label={t.languageSectionTitle}
        data-setting-id="general-language"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Globe className="h-4 w-4 text-[var(--app-accent-text)] mt-0.5 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                {t.languageSectionTitle}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.welcomeLanguageDesc}</p>
            </div>
          </div>

          <div
            data-testid="general-active-language-pill"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-xs font-medium text-[var(--app-text)] shrink-0"
          >
            <span>{meta.nativeName}</span>
            <span
              lang="en"
              dir="ltr"
              className="font-mono-tabular text-[10.5px] uppercase text-[var(--app-text-muted)]"
            >
              {meta.code}
            </span>
            <Check className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />
          </div>
        </div>

        {pendingMeta && pendingLanguage !== lang && (
          <div
            data-testid="general-language-pending-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 py-2.5 text-xs"
          >
            <div className="flex flex-1 items-center gap-2 min-w-[200px]">
              <RotateCw className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
              <span className="text-[var(--app-text-muted)]">
                {t.langRestartPendingBanner}{' '}
                <strong className="font-semibold text-[var(--app-text)]">
                  {pendingMeta.nativeName}
                </strong>
              </span>
            </div>
            {onRestartApp && (
              <button
                type="button"
                data-testid="general-language-restart-now-btn"
                onClick={() => void onRestartApp()}
                className="app-accent-bg shrink-0 inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--app-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent-fg)] transition-opacity hover:opacity-90"
              >
                <RotateCw className="h-3 w-3" />
                <span>{t.langRestartNowButton}</span>
              </button>
            )}
          </div>
        )}

        <div
          id="general-language-picker-panel"
          className="space-y-3 border-t border-[var(--app-border)] pt-3.5"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              data-testid="general-language-search-input"
              value={langSearch}
              onChange={(e) => setLangSearch(e.target.value)}
              placeholder={t.languageSearchPlaceholder}
              aria-label={t.languageSearchPlaceholder}
              className="h-8.5 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] ps-8 pe-2.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:border-[var(--app-accent)] focus:outline-none"
            />
          </div>

          <div
            role="listbox"
            aria-label={t.languageSectionTitle}
            className="grid max-h-64 grid-cols-2 @[520px]:grid-cols-3 gap-2 overflow-y-auto pe-1"
          >
            {filteredLanguages.map((item) => {
              const selected = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`language-box-${item.code}`}
                  onClick={() => {
                    onChangeLanguage(item.code as LanguageCode);
                    setLangSearch('');
                  }}
                  className={`flex min-h-[42px] min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border px-3 py-2 text-start text-xs transition-colors ${
                    selected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                      : 'border-[var(--app-border)] bg-[var(--app-bg)] font-medium text-[var(--app-text)] ag-hover-card-glow'
                  }`}
                >
                  <span className="truncate">{item.nativeName}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span
                      lang="en"
                      dir="ltr"
                      className="rounded border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] uppercase text-[var(--app-text-muted)]"
                    >
                      {item.code}
                    </span>
                    {selected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Card 2: Calendar & Time Formatting */}
      <section
        aria-label={t.generalCalendarTimeTitle}
        data-setting-id="general-calendar-time"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
          <h3 className="text-sm font-semibold text-[var(--app-text)]">
            {t.generalCalendarTimeTitle}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 @[460px]:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="general-week-start"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalWeekStartsOnLabel}
            </label>
            <SelectField
              id="general-week-start"
              data-testid="general-week-start-select"
              value={weekStartsOn}
              onChange={(e) => onChangeWeekStartsOn(e.target.value as WeekStartDay)}
              wrapperClassName="w-full"
            >
              <option value="monday">{t.generalWeekMonday}</option>
              <option value="sunday">{t.generalWeekSunday}</option>
              <option value="saturday">{t.generalWeekSaturday}</option>
            </SelectField>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="general-time-format"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalTimeFormatLabel}
            </label>
            <SelectField
              id="general-time-format"
              data-testid="general-time-format-select"
              value={timeFormat}
              onChange={(e) => onChangeTimeFormat(e.target.value as TimeFormatPreference)}
              wrapperClassName="w-full"
            >
              <option value="24h">{t.generalTimeFormat24h}</option>
              <option value="12h">{t.generalTimeFormat12h}</option>
            </SelectField>
          </div>
        </div>
      </section>
    </div>
  );
});
