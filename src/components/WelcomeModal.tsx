import { ArrowRight, Check, ChevronLeft, X } from 'lucide-react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { preferencesStore, usePreferencesSelector } from '../store/preferencesStore';
import { useShortcutSelector } from '../store/shortcutStore';
import type { EffectiveThemeMode, SettingsTabId } from '../types';
import { getEffectiveSystemModeSnapshot, subscribeDocumentThemeMode } from '../utils/themes';
import { BrandMark } from './BrandMark';
import { WelcomeFeatureSteps } from './welcome/WelcomeFeatureSteps';
import { WelcomeIconStep } from './welcome/WelcomeIconStep';
import { WelcomeLanguageStep } from './welcome/WelcomeLanguageStep';
import { WelcomeThemeStep } from './welcome/WelcomeThemeStep';

interface WelcomeModalProps {
  onComplete: (openSettingsTarget?: boolean | SettingsTabId) => void;
  isClosing?: boolean;
}

const TOTAL_STEPS = 10;
const STEP_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function WelcomeModal({ onComplete, isClosing = false }: WelcomeModalProps) {
  const { t, meta } = useI18n();
  const {
    themeMode,
    themeId,
    windowBackdrop,
    highContrast,
    customThemeColor,
    themeGradient,
    appIconMode,
    appIconPresetId,
    customIconColor,
  } = usePreferencesSelector((s) => ({
    themeMode: s.themeMode,
    themeId: s.themeId,
    windowBackdrop: s.windowBackdrop,
    highContrast: s.highContrast,
    customThemeColor: s.customThemeColor,
    themeGradient: s.themeGradient,
    appIconMode: s.appIconMode,
    appIconPresetId: s.appIconPresetId,
    customIconColor: s.customIconColor,
  }));
  const systemEffectiveMode = useSyncExternalStore(
    subscribeDocumentThemeMode,
    getEffectiveSystemModeSnapshot,
    () => 'light' as EffectiveThemeMode,
  );
  const customShortcuts = useShortcutSelector((s) => s.customShortcuts);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(
            target.closest(
              '[role="slider"], [role="listbox"], [role="combobox"], [contenteditable="true"]',
            ),
          ));

      if (e.key === 'Escape') {
        e.preventDefault();
        onComplete(false);
        return;
      }
      if (isInput) return;

      const forwardKey = meta.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      const backKey = meta.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';

      if (e.key === forwardKey) {
        e.preventDefault();
        setStep((prev) => (prev < TOTAL_STEPS - 1 ? prev + 1 : prev));
      } else if (e.key === backKey) {
        e.preventDefault();
        setStep((prev) => (prev > 0 ? prev - 1 : prev));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onComplete, meta.dir]);

  const slideCopy = useMemo(
    () =>
      [
        { title: t.languageSectionTitle, desc: t.welcomeLanguageDesc, optional: false },
        { title: t.colorThemeTitle, desc: t.customThemeHexHint, optional: false },
        { title: t.appIconSectionTitle, desc: t.appIconSectionDesc, optional: false },
        { title: t.welcomeStep1Title, desc: t.welcomeStep1Desc, optional: false },
        { title: t.welcomeStep2Title, desc: t.welcomeStep2Desc, optional: false },
        { title: t.welcomeStep3Title, desc: t.welcomeStep3Desc, optional: false },
        { title: t.welcomeFocusTitle, desc: t.welcomeFocusDesc, optional: false },
        { title: t.keyboardShortcutsTitle, desc: t.shortcutsSubtitle, optional: false },
        { title: t.appLockTitle, desc: t.appLockDesc, optional: true },
        { title: t.welcomeStep4Title, desc: t.welcomeStep4Desc, optional: false },
      ][step] ?? { title: t.languageSectionTitle, desc: t.welcomeLanguageDesc, optional: false },
    [
      step,
      t.languageSectionTitle,
      t.welcomeLanguageDesc,
      t.colorThemeTitle,
      t.customThemeHexHint,
      t.appIconSectionTitle,
      t.appIconSectionDesc,
      t.welcomeStep1Title,
      t.welcomeStep1Desc,
      t.welcomeStep2Title,
      t.welcomeStep2Desc,
      t.welcomeStep3Title,
      t.welcomeStep3Desc,
      t.welcomeFocusTitle,
      t.welcomeFocusDesc,
      t.keyboardShortcutsTitle,
      t.shortcutsSubtitle,
      t.appLockTitle,
      t.appLockDesc,
      t.welcomeStep4Title,
      t.welcomeStep4Desc,
    ],
  );

  const isFirst = step === 0;
  const isLast = step === TOTAL_STEPS - 1;
  const effectiveMode: EffectiveThemeMode =
    themeMode === 'system' ? systemEffectiveMode : themeMode;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      data-testid="welcome-modal"
      style={{
        width: 'calc(100vw / var(--app-css-zoom, 1))',
        height: 'calc(100vh / var(--app-css-zoom, 1))',
      }}
      className={`fixed top-0 left-0 z-[65] flex items-center justify-center p-2 sm:p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onComplete(false);
      }}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.closeMenu}
        onClick={() => onComplete(false)}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/55 backdrop-blur-[2px] cursor-default ${
          isClosing ? 'animate-fade-out' : 'animate-fade-in'
        }`}
      />
      <div
        data-modal-surface="true"
        style={{
          height: 'min(560px, calc((100vh / var(--app-css-zoom, 1)) - 20px))',
          maxHeight: 'calc((100vh / var(--app-css-zoom, 1)) - 20px)',
        }}
        className={`relative z-10 flex w-full max-w-[700px] flex-col overflow-hidden rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="h-6 w-6" />
            <span className="font-display text-sm font-semibold tracking-tight text-[var(--app-text)] truncate">
              Vellium Tasks
            </span>
            <span className="rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--app-text-muted)] tabular-nums shrink-0">
              {step + 1} / {TOTAL_STEPS}
            </span>
          </div>

          <button
            type="button"
            aria-label={t.closeMenu}
            onClick={() => onComplete(false)}
            className="flex h-7 w-7 items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="grid h-4 shrink-0 grid-cols-10 items-center gap-1.5 px-6 pb-1"
          role="tablist"
          aria-label="Vellium Tasks"
        >
          {STEP_INDICES.map((idx) => {
            const active = idx === step;
            const completed = idx < step;
            return (
              <button
                key={`step-${idx}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${idx + 1} / ${TOTAL_STEPS}`}
                onClick={() => setStep(idx)}
                className="h-1 w-full rounded-full transition-colors"
                style={{
                  backgroundColor:
                    active || completed ? 'var(--app-accent)' : 'var(--app-border-strong)',
                  opacity: active ? 1 : completed ? 0.55 : 0.45,
                }}
              />
            );
          })}
        </div>

        <div
          key={step}
          className="animate-tab-enter flex flex-1 flex-col overflow-hidden px-6 py-4"
        >
          {step === 0 ? (
            <WelcomeLanguageStep title={slideCopy.title} desc={slideCopy.desc} />
          ) : (
            <>
              <div className="mb-3 min-h-[68px] shrink-0 flex flex-col justify-start pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="welcome-modal-title"
                    className="font-display text-xl font-semibold tracking-tight text-[var(--app-text)]"
                  >
                    {slideCopy.title}
                  </h2>
                  {slideCopy.optional && (
                    <span
                      data-testid="welcome-optional-badge"
                      className="rounded-full border border-[var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--app-accent-text)] shrink-0"
                    >
                      {t.welcomeOptionalBadge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--app-text-muted)]">
                  {slideCopy.desc}
                </p>
              </div>

              <div
                key={`welcome-step-${step}`}
                className="animate-tab-enter flex flex-1 flex-col min-h-0"
              >
                {step === 1 && (
                  <WelcomeThemeStep
                    themeMode={themeMode}
                    effectiveMode={effectiveMode}
                    windowBackdrop={windowBackdrop}
                    highContrast={highContrast}
                    themeId={themeId}
                    themeGradient={themeGradient}
                    customThemeColor={customThemeColor}
                    onChangeMode={preferencesStore.setThemeMode}
                    onChangeWindowBackdrop={preferencesStore.setWindowBackdrop}
                    onChangeTheme={preferencesStore.setThemeId}
                    onChangeCustomThemeColor={preferencesStore.setCustomThemeColor}
                  />
                )}
                {step === 2 && (
                  <WelcomeIconStep
                    appIconMode={appIconMode}
                    appIconPresetId={appIconPresetId}
                    customIconColor={customIconColor}
                    onChangeAppIconMode={preferencesStore.setAppIconMode}
                    onChangeAppIconPresetId={preferencesStore.setAppIconPresetId}
                    onChangeCustomIconColor={preferencesStore.setCustomIconColor}
                  />
                )}
                {step >= 3 && (
                  <WelcomeFeatureSteps
                    step={step}
                    customShortcuts={customShortcuts}
                    onComplete={onComplete}
                  />
                )}
              </div>
            </>
          )}
        </div>

        <div
          data-gradient-transparent="true"
          className="flex h-[58px] shrink-0 items-center justify-between gap-3 border-t border-[var(--app-border)] bg-[var(--app-bg)] px-6"
        >
          <div className="flex items-center gap-2 shrink-0">
            {!isFirst && (
              <button
                type="button"
                data-testid="welcome-step-back"
                onClick={() => setStep((prev) => Math.max(0, prev - 1))}
                className="inline-flex h-9 select-none items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180 shrink-0" />
                <span>{t.welcomeBackButton}</span>
              </button>
            )}
            {!isLast && (
              <button
                type="button"
                data-testid="welcome-step-skip"
                onClick={() => onComplete(false)}
                className="px-2.5 py-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp transition-colors whitespace-nowrap"
              >
                {t.welcomeSkipButton}
              </button>
            )}
          </div>

          <div className="flex items-center shrink-0">
            {isLast ? (
              <button
                type="button"
                data-testid="welcome-step-start"
                onClick={() => onComplete(false)}
                className="app-accent-bg inline-flex h-9 select-none items-center gap-1.5 rounded-lg border border-transparent px-4 font-display text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
              >
                <span>{t.welcomeStartButton}</span>
                <Check className="h-3.5 w-3.5 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="welcome-step-next"
                onClick={() => setStep((prev) => Math.min(TOTAL_STEPS - 1, prev + 1))}
                className="app-accent-bg inline-flex h-9 select-none items-center gap-1.5 rounded-lg border border-transparent px-4 font-display text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
              >
                <span>{t.welcomeNextButton}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
