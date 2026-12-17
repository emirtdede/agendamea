import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Droplets,
  Layers,
  Monitor,
  Moon,
  Palette,
  Square,
  Sun,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  AppIconMode,
  ButtonTextColorMode,
  ColorThemePresetId,
  EffectiveThemeMode,
  GradientSpec,
  ThemeId,
  ThemeMode,
  WindowBackdropKind,
} from '../../types';
import {
  COLOR_THEME_PRESETS,
  computeButtonTextContrastInfo,
  getColorPreset,
  getDocumentBackdropApplied,
  getEffectiveSystemModeSnapshot,
  gradientToCss,
  normalizeHexColor,
  resolveTheme,
  subscribeDocumentBackdropApplied,
  subscribeDocumentThemeMode,
} from '../../utils/themes';
import { BrandMark } from '../BrandMark';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';
import { GradientStudio } from './GradientStudio';
import { SettingsTabHeader } from './SettingsTabHeader';

interface AppearanceSettingsTabProps {
  themeMode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop: WindowBackdropKind;
  highContrast?: boolean;
  customThemeColor: string;
  themeGradient: GradientSpec;
  buttonTextColorMode?: ButtonTextColorMode;
  customButtonTextColor?: string;
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  appIconGradient: GradientSpec;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeThemeId: (id: ThemeId) => void;
  onChangeWindowBackdrop: (backdrop: WindowBackdropKind) => void;
  onChangeCustomThemeColor: (hex: string) => void;
  onChangeThemeGradient: (spec: GradientSpec, activate?: boolean) => void;
  onChangeButtonTextColorMode?: (mode: ButtonTextColorMode) => void;
  onChangeCustomButtonTextColor?: (hex: string) => void;
  onResetAppearance: () => void;
}

const ACTIVE_BTN_CLS =
  'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]';
const PASSIVE_BTN_CLS =
  'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow';
const STD_TILE_CLS =
  'flex h-9 min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 text-left text-xs font-medium transition-colors';

export const AppearanceSettingsTab = React.memo(function AppearanceSettingsTab({
  themeMode,
  themeId,
  windowBackdrop,
  highContrast = false,
  customThemeColor,
  themeGradient,
  buttonTextColorMode = 'auto',
  customButtonTextColor = '#000000',
  appIconMode,
  appIconPresetId,
  customIconColor,
  appIconGradient,
  onChangeThemeMode,
  onChangeThemeId,
  onChangeWindowBackdrop,
  onChangeCustomThemeColor,
  onChangeThemeGradient,
  onChangeButtonTextColorMode,
  onChangeCustomButtonTextColor,
  onResetAppearance,
}: AppearanceSettingsTabProps) {
  const { t, getThemeDisplayName } = useI18n();
  const [themeGradientOpen, setThemeGradientOpen] = useState(themeId === 'gradient');
  const [copiedTheme, setCopiedTheme] = useState(false);

  // VA-12: Resync local collapsible state when theme changes externally (resetAppearance, CommandPalette, restore)
  useEffect(() => {
    if (themeId !== 'gradient') {
      setThemeGradientOpen(false);
    }
  }, [themeId]);
  const [copiedButtonText, setCopiedButtonText] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const copyButtonTextTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const systemEffectiveMode = useSyncExternalStore(
    subscribeDocumentThemeMode,
    getEffectiveSystemModeSnapshot,
    () => 'light' as EffectiveThemeMode,
  );
  const backdropApplied = useSyncExternalStore(
    subscribeDocumentBackdropApplied,
    getDocumentBackdropApplied,
    () => null,
  );
  const effectiveThemeMode: EffectiveThemeMode =
    themeMode === 'system' ? systemEffectiveMode : themeMode;
  const effectiveWindowBackdrop: WindowBackdropKind = highContrast ? 'none' : windowBackdrop;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (copyButtonTextTimerRef.current !== null) {
        window.clearTimeout(copyButtonTextTimerRef.current);
        copyButtonTextTimerRef.current = null;
      }
    };
  }, []);

  const appIconConfig = useMemo(
    () => ({
      mode: appIconMode,
      presetId: appIconPresetId,
      customHex: customIconColor,
      gradient: appIconGradient,
    }),
    [appIconMode, appIconPresetId, customIconColor, appIconGradient],
  );

  const resolvedTheme = useMemo(
    () =>
      resolveTheme({
        themeId,
        themeMode: effectiveThemeMode,
        windowBackdrop: effectiveWindowBackdrop,
        customThemeColor,
        themeGradient,
        buttonTextColorMode,
        customButtonTextColor,
        appIcon: appIconConfig,
      }),
    [
      themeId,
      effectiveThemeMode,
      effectiveWindowBackdrop,
      customThemeColor,
      themeGradient,
      buttonTextColorMode,
      customButtonTextColor,
      appIconConfig,
    ],
  );

  const buttonTextContrast = useMemo(
    () => computeButtonTextContrastInfo(resolvedTheme),
    [resolvedTheme],
  );

  const isGradientTheme = themeId === 'gradient';
  const isCustomTheme = themeId === 'custom';
  const isMatchIconTheme = themeId === 'match-icon';

  const getColorLabel = (presetId: ColorThemePresetId): string => {
    const preset = getColorPreset(presetId);
    return getThemeDisplayName(preset.id, preset.labelEn);
  };

  const copyThemeHex = (text: string) => {
    const writePromise = navigator.clipboard?.writeText?.(text);
    if (!writePromise) return;
    void writePromise
      .then(() => {
        if (!isMountedRef.current) return;
        setCopiedTheme(true);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          if (isMountedRef.current) setCopiedTheme(false);
        }, 1400);
      })
      .catch(() => {
        /* ignore clipboard error */
      });
  };

  const copyButtonTextHex = (text: string) => {
    const writePromise = navigator.clipboard?.writeText?.(text);
    if (!writePromise) return;
    void writePromise
      .then(() => {
        if (!isMountedRef.current) return;
        setCopiedButtonText(true);
        if (copyButtonTextTimerRef.current !== null) {
          window.clearTimeout(copyButtonTextTimerRef.current);
        }
        copyButtonTextTimerRef.current = window.setTimeout(() => {
          copyButtonTextTimerRef.current = null;
          if (isMountedRef.current) setCopiedButtonText(false);
        }, 1400);
      })
      .catch(() => {
        /* ignore clipboard error */
      });
  };

  const normalizedCustomTheme = normalizeHexColor(customThemeColor) ?? '#1d4ed8';
  const normalizedCustomButtonText = normalizeHexColor(customButtonTextColor) ?? '#000000';
  const resolvedButtonTextHex = resolvedTheme.accentFg.toUpperCase();
  const isCustomButtonText = buttonTextColorMode === 'custom';

  return (
    <div className="space-y-5 pb-4 animate-tab-enter">
      <SettingsTabHeader
        subtitle={t.settingsSubtitle}
        onReset={onResetAppearance}
        resetLabel={t.resetTabDefaultsButton}
        resetTestId="appearance-reset-btn"
      />

      {/* Section 1: Appearance Mode (Light / Dark / System, Spec Section 6 anatomy) */}
      <section aria-label={t.appearanceModeTitle} data-setting-id="appearance-mode">
        <h3 className="mb-2 text-xs font-medium text-[var(--app-text-muted)]">
          {t.appearanceModeTitle}
        </h3>
        <fieldset
          aria-label={t.appearanceModeTitle}
          className="m-0 grid grid-cols-3 gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-1"
        >
          {(
            [
              { id: 'light' as ThemeMode, label: t.lightMode, Icon: Sun },
              { id: 'dark' as ThemeMode, label: t.darkMode, Icon: Moon },
              { id: 'system' as ThemeMode, label: t.systemMode, Icon: Monitor },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = themeMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                data-testid={`theme-mode-${id}`}
                onClick={() => onChangeThemeMode(id)}
                className={`flex h-9 cursor-pointer items-center justify-center gap-1 @[340px]:gap-2 rounded-lg border px-1 @[340px]:px-2 text-xs font-medium transition-colors ${
                  active
                    ? ACTIVE_BTN_CLS
                    : 'border-transparent bg-transparent text-[var(--app-text-muted)] ag-hover-surface'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </fieldset>
      </section>

      {/* Section 2: Window Surface Material (Opaque / Windows Acrylic / Windows Mica - works with EVERY color below!) */}
      <section aria-label={t.appearanceWindowSurfaceTitle} data-setting-id="appearance-surface">
        <h3 className="mb-2 text-xs font-medium text-[var(--app-text-muted)]">
          {t.appearanceWindowSurfaceTitle}
        </h3>
        <fieldset
          aria-label={t.appearanceWindowSurfaceTitle}
          className="m-0 grid grid-cols-1 gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-1 @[340px]:grid-cols-3"
        >
          {(
            [
              {
                id: 'none' as WindowBackdropKind,
                label: t.appearanceBackdropOpaqueLabel,
                Icon: Square,
                testId: 'window-backdrop-none',
              },
              {
                id: 'acrylic' as WindowBackdropKind,
                label: t.appearanceBackdropAcrylicLabel,
                Icon: Droplets,
                testId: 'window-backdrop-acrylic',
              },
              {
                id: 'mica' as WindowBackdropKind,
                label: t.appearanceBackdropMicaLabel,
                Icon: Layers,
                testId: 'window-backdrop-mica',
              },
            ] as const
          ).map(({ id, label, Icon, testId }) => {
            const disabled = highContrast && id !== 'none';
            const active = highContrast ? id === 'none' : windowBackdrop === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                data-testid={testId}
                onClick={() => onChangeWindowBackdrop(id)}
                className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-center text-[11.5px] leading-tight font-medium transition-colors @[540px]:px-2 @[540px]:text-xs disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? ACTIVE_BTN_CLS
                    : 'border-transparent bg-transparent text-[var(--app-text-muted)] ag-hover-surface'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </fieldset>
        {highContrast ? (
          <p
            data-testid="backdrop-high-contrast-hint"
            className="mt-1.5 text-[11px] leading-snug text-[var(--app-text-muted)]"
          >
            {t.appearanceBackdropHighContrastHint}
          </p>
        ) : windowBackdrop !== 'none' &&
          backdropApplied === false &&
          typeof window !== 'undefined' &&
          window.agendameaWindow?.setWindowThemeMode ? (
          <p
            data-testid="backdrop-os-disabled-hint"
            className="mt-1.5 text-[11px] leading-snug text-[var(--app-text-muted)]"
          >
            {t.appearanceBackdropOsDisabledHint}
          </p>
        ) : windowBackdrop !== 'none' ? (
          <p
            data-testid="backdrop-accent-only-hint"
            className="mt-1.5 text-[11px] leading-snug text-[var(--app-text-muted)]"
          >
            {t.appearanceBackdropAccentOnlyHint}
          </p>
        ) : null}
      </section>

      {/* Card 3: Color Theme (Match Icon + Gradient Studio + 20 Solid Colors + Custom 2D HSV) */}
      <section
        aria-label={t.colorThemeTitle}
        data-setting-id="appearance-theme"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--app-text-muted)]">
            {t.colorThemeTitle}
          </h3>
          <button
            type="button"
            data-testid="copy-theme-hex-btn"
            onClick={() => copyThemeHex(resolvedTheme.displayHex)}
            className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--app-text-muted)] ag-hover-crisp"
            title={t.docsCopyButton}
          >
            <span className="max-w-[220px] truncate">{resolvedTheme.displayHex}</span>
            {copiedTheme ? (
              <Check className="h-3 w-3 shrink-0 text-[var(--app-accent-text)]" />
            ) : (
              <Copy className="h-3 w-3 shrink-0" />
            )}
          </button>
        </div>

        {/* Top 2-col row: Match Icon + Gradient */}
        <div className="grid grid-cols-1 gap-2 @[440px]:grid-cols-2">
          <button
            type="button"
            data-testid="theme-match-icon-btn"
            aria-pressed={isMatchIconTheme}
            onClick={() => {
              onChangeThemeId('match-icon');
              setThemeGradientOpen(false);
            }}
            className={`${STD_TILE_CLS} ${isMatchIconTheme ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <BrandMark size={18} />
              <span className="truncate">{t.appearanceMatchIcon}</span>
            </span>
            {isMatchIconTheme && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>

          <button
            type="button"
            data-testid="theme-gradient-btn"
            aria-pressed={isGradientTheme}
            aria-expanded={isGradientTheme && themeGradientOpen}
            onClick={() => {
              if (isGradientTheme) {
                setThemeGradientOpen((prev) => !prev);
              } else {
                onChangeThemeId('gradient');
                setThemeGradientOpen(true);
              }
            }}
            className={`${STD_TILE_CLS} ${isGradientTheme ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/25"
                style={{ backgroundImage: gradientToCss(themeGradient) }}
              />
              <span className="truncate">{t.appearanceGradientLabel}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {isGradientTheme && <Check className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />}
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--app-text-muted)] transition-transform duration-200 ${
                  isGradientTheme && themeGradientOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>
        </div>

        {/* Collapsible Theme Gradient Studio */}
        <div
          className="app-collapsible"
          data-open={isGradientTheme && themeGradientOpen ? 'true' : 'false'}
        >
          <div className="app-collapsible-inner">
            <div className="pt-0.5">
              <GradientStudio
                spec={themeGradient}
                onChange={(next) => onChangeThemeGradient(next, true)}
                title={t.appearanceThemeGradientTitle}
                hint={t.appearanceGradientHint}
                startLabel={t.appearanceGradientStart}
                endLabel={t.appearanceGradientEnd}
                colorIndexLabel={(n) => t.appearanceGradientColorIndex.replace('{n}', String(n))}
                addColorLabel={t.appearanceGradientAddColor}
                removeColorLabel={t.appearanceGradientRemoveColor}
                swapColorsLabel={t.appearanceGradientSwap}
                angleLabel={t.appearanceGradientAngle}
                testIdPrefix="theme"
              />
            </div>
          </div>
        </div>

        {/* 21-Slot Solid Color Grid (20 presets + 21st Custom Color slot) */}
        <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-3">
          {COLOR_THEME_PRESETS.map((preset) => {
            const tid = `palette-${preset.id}` as ThemeId;
            const active = themeId === tid;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`theme-preset-${preset.id}`}
                aria-pressed={active}
                onClick={() => {
                  onChangeThemeId(tid);
                  setThemeGradientOpen(false);
                }}
                className={`${STD_TILE_CLS} ${active ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/25"
                    style={{ backgroundColor: preset.hex }}
                  />
                  <span className="truncate">{getColorLabel(preset.id)}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />}
              </button>
            );
          })}

          {/* 21st Slot: Custom Color */}
          <button
            type="button"
            data-testid="theme-custom-btn"
            aria-pressed={isCustomTheme}
            onClick={() => {
              onChangeThemeId('custom');
              setThemeGradientOpen(false);
            }}
            className={`${STD_TILE_CLS} ${
              isCustomTheme
                ? ACTIVE_BTN_CLS
                : 'border-dashed border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {isCustomTheme ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/25"
                    style={{ backgroundColor: normalizedCustomTheme }}
                  />
                  <span className="truncate font-mono-tabular uppercase">
                    {normalizedCustomTheme}
                  </span>
                </>
              ) : (
                <>
                  <Palette className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                  <span className="truncate">{t.customThemeButton}</span>
                </>
              )}
            </span>
            {isCustomTheme && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>
        </div>

        {/* Collapsible 2D HSV Custom Theme Picker */}
        <div className="app-collapsible" data-open={isCustomTheme ? 'true' : 'false'}>
          <div className="app-collapsible-inner">
            <div className="mt-2 border-t border-[var(--app-border)] pt-3">
              <ColorSpectrumPicker
                value={normalizedCustomTheme}
                onChange={onChangeCustomThemeColor}
                hexInputLabel={t.customThemeHexTitle}
                hexInputTestId="custom-theme-hex-input"
                paletteHeightClass="h-32"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Card 4: Button Text Color (Auto / White / Black / Custom HEX + Live Sample Preview) */}
      <section
        aria-label={t.buttonTextColorTitle}
        data-setting-id="appearance-button-text-color"
        data-testid="button-text-color-card"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              {t.buttonTextColorTitle}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.buttonTextColorDesc}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              data-testid="button-text-color-sample"
              className="inline-flex h-8 items-center justify-center rounded-lg px-3.5 text-xs font-semibold shadow-2xs select-none"
              style={{
                backgroundColor: resolvedTheme.accent,
                backgroundImage: resolvedTheme.isGradient ? resolvedTheme.accentGradient : 'none',
                color: resolvedTheme.accentFg,
              }}
            >
              {t.buttonTextColorSample}
            </span>
            <button
              type="button"
              data-testid="copy-button-text-hex-btn"
              onClick={() => copyButtonTextHex(resolvedButtonTextHex)}
              title={t.docsCopyButton}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 font-mono-tabular text-xs font-medium text-[var(--app-text-secondary)] transition-colors ag-hover-card-glow"
            >
              <span lang="en" dir="ltr">
                {resolvedButtonTextHex}
              </span>
              {copiedButtonText ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
              )}
            </button>
          </div>
        </div>

        {/* 4-option horizontal selector: Auto / White / Black / Custom HEX */}
        <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-4">
          <button
            type="button"
            data-testid="button-text-mode-auto"
            aria-pressed={buttonTextColorMode === 'auto'}
            onClick={() => onChangeButtonTextColorMode?.('auto')}
            className={`${STD_TILE_CLS} ${
              buttonTextColorMode === 'auto' ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/25 dark:ring-white/30"
              >
                <circle cx="8" cy="8" r="8" fill="#ffffff" />
                <path d="M13.66 2.34A8 8 0 0 1 2.34 13.66Z" fill="#000000" />
              </svg>
              <span className="truncate">{t.buttonTextColorAuto}</span>
            </span>
            {buttonTextColorMode === 'auto' && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>

          <button
            type="button"
            data-testid="button-text-mode-white"
            aria-pressed={buttonTextColorMode === 'white'}
            onClick={() => onChangeButtonTextColorMode?.('white')}
            className={`${STD_TILE_CLS} ${
              buttonTextColorMode === 'white' ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/25 dark:ring-white/30"
                style={{ backgroundColor: '#ffffff' }}
              />
              <span className="truncate">{t.colorWhite}</span>
            </span>
            {buttonTextColorMode === 'white' && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>

          <button
            type="button"
            data-testid="button-text-mode-black"
            aria-pressed={buttonTextColorMode === 'black'}
            onClick={() => onChangeButtonTextColorMode?.('black')}
            className={`${STD_TILE_CLS} ${
              buttonTextColorMode === 'black' ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/25 dark:ring-white/30"
                style={{ backgroundColor: '#000000' }}
              />
              <span className="truncate">{t.colorBlack}</span>
            </span>
            {buttonTextColorMode === 'black' && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>

          <button
            type="button"
            data-testid="button-text-mode-custom"
            aria-pressed={isCustomButtonText}
            onClick={() => onChangeButtonTextColorMode?.('custom')}
            className={`${STD_TILE_CLS} ${isCustomButtonText ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {isCustomButtonText ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/25 dark:ring-white/30"
                    style={{ backgroundColor: normalizedCustomButtonText }}
                  />
                  <span lang="en" dir="ltr" className="truncate font-mono-tabular uppercase">
                    {normalizedCustomButtonText}
                  </span>
                </>
              ) : (
                <>
                  <Palette className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                  <span className="truncate">{t.customThemeButton}</span>
                </>
              )}
            </span>
            {isCustomButtonText && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>
        </div>

        {/* Low-contrast legibility warning with one-click Auto contrast recovery */}
        {buttonTextColorMode !== 'auto' && buttonTextContrast.isLowContrast && (
          <div
            role="status"
            data-testid="button-text-contrast-warning"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/45 bg-amber-500/10 px-3 py-2 text-xs text-[var(--app-text)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
              <span className="leading-snug">
                {t.buttonTextContrastWarning.replace('{ratio}', String(buttonTextContrast.ratio))}
              </span>
            </span>
            {onChangeButtonTextColorMode && (
              <button
                type="button"
                data-testid="button-text-contrast-auto-btn"
                onClick={() => onChangeButtonTextColorMode('auto')}
                className="shrink-0 cursor-pointer rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-text)] transition-colors ag-hover-card-glow"
              >
                {t.buttonTextColorAuto}
              </button>
            )}
          </div>
        )}

        {/* Collapsible Custom Button Text Color (HEX) Picker */}
        <div className="app-collapsible" data-open={isCustomButtonText ? 'true' : 'false'}>
          <div className="app-collapsible-inner">
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 space-y-3">
              <div>
                <div className="text-xs font-semibold text-[var(--app-text)]">
                  {t.buttonTextColorCustomHexTitle}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-text-muted)]">
                  {t.buttonTextColorCustomHexDesc}
                </p>
              </div>
              <ColorSpectrumPicker
                value={normalizedCustomButtonText}
                onChange={(hex) => onChangeCustomButtonTextColor?.(hex)}
                hexInputLabel="HEX"
                ariaLabel={t.buttonTextColorCustomHexTitle}
                hexInputTestId="custom-button-text-hex-input"
                paletteHeightClass="h-36"
                previewNode={
                  <span
                    aria-hidden="true"
                    data-testid="button-text-color-aa-preview"
                    className="inline-flex h-7 min-w-8 shrink-0 items-center justify-center rounded-lg px-2 text-xs font-bold shadow-2xs"
                    style={{
                      backgroundColor: resolvedTheme.accent,
                      backgroundImage: resolvedTheme.isGradient
                        ? resolvedTheme.accentGradient
                        : 'none',
                      color: normalizedCustomButtonText,
                    }}
                  >
                    Aa
                  </span>
                }
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
