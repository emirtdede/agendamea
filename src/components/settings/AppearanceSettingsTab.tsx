import {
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
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  AppIconMode,
  ColorThemePresetId,
  GradientSpec,
  ThemeId,
  ThemeMode,
  WindowBackdropKind,
} from '../../types';
import {
  COLOR_THEME_PRESETS,
  getColorPreset,
  gradientToCss,
  normalizeHexColor,
  resolveTheme,
} from '../../utils/themes';
import { BrandMark } from '../BrandMark';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';
import { GradientStudio } from './GradientStudio';
import { SettingsTabHeader } from './SettingsTabHeader';

interface AppearanceSettingsTabProps {
  themeMode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop: WindowBackdropKind;
  customThemeColor: string;
  themeGradient: GradientSpec;
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  appIconGradient: GradientSpec;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeThemeId: (id: ThemeId) => void;
  onChangeWindowBackdrop: (backdrop: WindowBackdropKind) => void;
  onChangeCustomThemeColor: (hex: string) => void;
  onChangeThemeGradient: (spec: GradientSpec, activate?: boolean) => void;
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
  customThemeColor,
  themeGradient,
  appIconMode,
  appIconPresetId,
  customIconColor,
  appIconGradient,
  onChangeThemeMode,
  onChangeThemeId,
  onChangeWindowBackdrop,
  onChangeCustomThemeColor,
  onChangeThemeGradient,
  onResetAppearance,
}: AppearanceSettingsTabProps) {
  const { t, getThemeDisplayName } = useI18n();
  const [themeGradientOpen, setThemeGradientOpen] = useState(themeId === 'gradient');
  const [copiedTheme, setCopiedTheme] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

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
        themeMode,
        windowBackdrop,
        customThemeColor,
        themeGradient,
        appIcon: appIconConfig,
      }),
    [themeId, themeMode, windowBackdrop, customThemeColor, themeGradient, appIconConfig],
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

  const normalizedCustomTheme = normalizeHexColor(customThemeColor) ?? '#1d4ed8';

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
                className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border text-xs font-medium transition-colors ${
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
          className="m-0 grid grid-cols-3 gap-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-1"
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
            const active = windowBackdrop === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                data-testid={testId}
                onClick={() => onChangeWindowBackdrop(id)}
                className={`flex min-h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-center text-[11.5px] leading-tight font-medium transition-colors @[540px]:px-2 @[540px]:text-xs ${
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
    </div>
  );
});
