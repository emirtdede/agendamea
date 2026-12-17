import { Check, ChevronDown, Copy, Palette } from 'lucide-react';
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
  getColorPreset,
  getEffectiveSystemModeSnapshot,
  normalizeHexColor,
  resolveAppIcon,
  resolveTheme,
  subscribeDocumentThemeMode,
} from '../../utils/themes';
import { BrandMark } from '../BrandMark';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';
import { GradientStudio } from './GradientStudio';
import { SettingsTabHeader } from './SettingsTabHeader';

interface AppIconSettingsTabProps {
  themeMode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop?: WindowBackdropKind;
  highContrast?: boolean;
  customThemeColor: string;
  themeGradient: GradientSpec;
  buttonTextColorMode?: ButtonTextColorMode;
  customButtonTextColor?: string;
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  appIconGradient: GradientSpec;
  onChangeAppIconMode: (mode: AppIconMode) => void;
  onChangeAppIconPresetId: (presetId: ColorThemePresetId) => void;
  onChangeCustomIconColor: (hex: string) => void;
  onChangeAppIconGradient: (spec: GradientSpec, activate?: boolean) => void;
  onResetAppIcon: () => void;
}

const ACTIVE_BTN_CLS =
  'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]';
const PASSIVE_BTN_CLS =
  'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow';
const STD_TILE_CLS =
  'flex h-9 min-w-0 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 text-left text-xs font-medium transition-colors';

export const AppIconSettingsTab = React.memo(function AppIconSettingsTab({
  themeMode,
  themeId,
  windowBackdrop = 'none',
  highContrast = false,
  customThemeColor,
  themeGradient,
  buttonTextColorMode = 'auto',
  customButtonTextColor = '#000000',
  appIconMode,
  appIconPresetId,
  customIconColor,
  appIconGradient,
  onChangeAppIconMode,
  onChangeAppIconPresetId,
  onChangeCustomIconColor,
  onChangeAppIconGradient,
  onResetAppIcon,
}: AppIconSettingsTabProps) {
  const { t, getThemeDisplayName } = useI18n();
  const [iconGradientOpen, setIconGradientOpen] = useState(appIconMode === 'gradient');
  const [copied, setCopied] = useState(false);

  // VA-12: Resync local collapsible state when icon mode changes externally (reset/restore)
  useEffect(() => {
    if (appIconMode !== 'gradient') {
      setIconGradientOpen(false);
    }
  }, [appIconMode]);
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const systemEffectiveMode = useSyncExternalStore(
    subscribeDocumentThemeMode,
    getEffectiveSystemModeSnapshot,
    () => 'light' as EffectiveThemeMode,
  );
  const effectiveThemeMode: EffectiveThemeMode =
    themeMode === 'system' ? systemEffectiveMode : themeMode;
  const effectiveBackdrop: WindowBackdropKind = highContrast ? 'none' : windowBackdrop;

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
        themeMode: effectiveThemeMode,
        windowBackdrop: effectiveBackdrop,
        customThemeColor,
        themeGradient,
        buttonTextColorMode,
        customButtonTextColor,
        appIcon: appIconConfig,
      }),
    [
      themeId,
      effectiveThemeMode,
      effectiveBackdrop,
      customThemeColor,
      themeGradient,
      buttonTextColorMode,
      customButtonTextColor,
      appIconConfig,
    ],
  );

  const resolvedIcon = useMemo(
    () => resolveAppIcon(appIconConfig, resolvedTheme),
    [appIconConfig, resolvedTheme],
  );

  const themeMatchPreviewIcon = useMemo(
    () =>
      resolveAppIcon(
        {
          mode: 'match-theme',
          presetId: appIconPresetId,
          customHex: customIconColor,
          gradient: appIconGradient,
        },
        resolvedTheme,
      ),
    [appIconPresetId, customIconColor, appIconGradient, resolvedTheme],
  );

  const isGradientIcon = appIconMode === 'gradient';
  const isCustomIcon = appIconMode === 'custom';
  const isMatchThemeIcon = appIconMode === 'match-theme';

  const getColorLabel = (presetId: ColorThemePresetId): string => {
    const preset = getColorPreset(presetId);
    return getThemeDisplayName(preset.id, preset.labelEn);
  };

  const activeIconModeLabel = useMemo(() => {
    if (appIconMode === 'match-theme') return t.appIconMatchTheme;
    if (appIconMode === 'gradient') return t.appearanceGradientLabel;
    if (appIconMode === 'custom') return `${t.appIconCustom} (${customIconColor.toUpperCase()})`;
    const preset = getColorPreset(appIconPresetId);
    return getThemeDisplayName(preset.id, preset.labelEn);
  }, [appIconMode, appIconPresetId, customIconColor, getThemeDisplayName, t]);

  const copyValue = (text: string) => {
    const writePromise = navigator.clipboard?.writeText?.(text);
    if (!writePromise) return;
    void writePromise
      .then(() => {
        if (!isMountedRef.current) return;
        setCopied(true);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          if (isMountedRef.current) setCopied(false);
        }, 1400);
      })
      .catch(() => {
        /* ignore clipboard error */
      });
  };

  const normalizedCustomIcon = normalizeHexColor(customIconColor) ?? '#ad4040';

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-setting-id="appearance-icon">
      <SettingsTabHeader
        subtitle={t.appIconSectionDesc}
        onReset={onResetAppIcon}
        resetLabel={t.resetTabDefaultsButton}
        resetTestId="app-icon-reset-btn"
      />

      {/* Live Preview Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <BrandMark size={44} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--app-text)] truncate">
              {activeIconModeLabel}
            </p>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.appIconSectionTitle}</p>
          </div>
        </div>

        <button
          type="button"
          data-testid="copy-icon-hex-btn"
          onClick={() => copyValue(resolvedIcon.displayHex)}
          className="inline-flex cursor-pointer items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--app-text-muted)] ag-hover-crisp"
          title={t.docsCopyButton}
        >
          <span className="max-w-[220px] truncate">{resolvedIcon.displayHex}</span>
          {copied ? (
            <Check className="h-3 w-3 shrink-0 text-[var(--app-accent-text)]" />
          ) : (
            <Copy className="h-3 w-3 shrink-0" />
          )}
        </button>
      </div>

      {/* Icon Style Grid (Match Theme + Gradient + 20 Presets + Custom HSV) */}
      <section
        aria-label={t.appIconSectionTitle}
        className="space-y-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4"
      >
        <div className="grid grid-cols-1 gap-2 @[440px]:grid-cols-2">
          <button
            type="button"
            data-testid="app-icon-match-theme"
            aria-pressed={isMatchThemeIcon}
            onClick={() => {
              onChangeAppIconMode('match-theme');
              setIconGradientOpen(false);
            }}
            className={`${STD_TILE_CLS} ${isMatchThemeIcon ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <BrandMark
                size={18}
                bgColor={themeMatchPreviewIcon.bg}
                fgColor={themeMatchPreviewIcon.fg}
                borderColor={themeMatchPreviewIcon.border}
                gradient={themeMatchPreviewIcon.gradient}
              />
              <span className="truncate">{t.appIconMatchTheme}</span>
            </span>
            {isMatchThemeIcon && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>

          <button
            type="button"
            data-testid="app-icon-gradient-btn"
            aria-pressed={isGradientIcon}
            aria-expanded={isGradientIcon && iconGradientOpen}
            onClick={() => {
              if (isGradientIcon) {
                setIconGradientOpen((prev) => !prev);
              } else {
                onChangeAppIconMode('gradient');
                setIconGradientOpen(true);
              }
            }}
            className={`${STD_TILE_CLS} ${isGradientIcon ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <BrandMark size={18} gradient={appIconGradient} />
              <span className="truncate">{t.appearanceGradientLabel}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {isGradientIcon && <Check className="h-3.5 w-3.5 text-[var(--app-accent-text)]" />}
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--app-text-muted)] transition-transform duration-200 ${
                  isGradientIcon && iconGradientOpen ? 'rotate-180' : ''
                }`}
              />
            </span>
          </button>
        </div>

        {/* Collapsible Icon Gradient Studio */}
        <div
          className="app-collapsible"
          data-open={isGradientIcon && iconGradientOpen ? 'true' : 'false'}
        >
          <div className="app-collapsible-inner">
            <div className="pt-0.5">
              <GradientStudio
                spec={appIconGradient}
                onChange={(next) => onChangeAppIconGradient(next, true)}
                title={t.appearanceIconGradientTitle}
                hint={t.appearanceGradientHint}
                startLabel={t.appearanceGradientStart}
                endLabel={t.appearanceGradientEnd}
                colorIndexLabel={(n) => t.appearanceGradientColorIndex.replace('{n}', String(n))}
                addColorLabel={t.appearanceGradientAddColor}
                removeColorLabel={t.appearanceGradientRemoveColor}
                swapColorsLabel={t.appearanceGradientSwap}
                angleLabel={t.appearanceGradientAngle}
                previewNode={<BrandMark size={28} gradient={appIconGradient} />}
                testIdPrefix="icon"
              />
            </div>
          </div>
        </div>

        {/* 21-Slot Icon Grid (20 presets + 21st Custom Icon slot) */}
        <div className="grid grid-cols-2 gap-2 @[520px]:grid-cols-3">
          {COLOR_THEME_PRESETS.map((preset) => {
            const active = appIconMode === 'preset' && appIconPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`app-icon-preset-${preset.id}`}
                aria-pressed={active}
                onClick={() => {
                  onChangeAppIconPresetId(preset.id);
                  setIconGradientOpen(false);
                }}
                className={`${STD_TILE_CLS} ${active ? ACTIVE_BTN_CLS : PASSIVE_BTN_CLS}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <BrandMark size={18} bgColor={preset.hex} />
                  <span className="truncate">{getColorLabel(preset.id)}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />}
              </button>
            );
          })}

          {/* 21st Slot: Custom Icon */}
          <button
            type="button"
            data-testid="app-icon-custom"
            aria-pressed={isCustomIcon}
            onClick={() => {
              onChangeAppIconMode('custom');
              setIconGradientOpen(false);
            }}
            className={`${STD_TILE_CLS} ${
              isCustomIcon
                ? ACTIVE_BTN_CLS
                : 'border-dashed border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {isCustomIcon ? (
                <>
                  <BrandMark size={18} bgColor={normalizedCustomIcon} />
                  <span className="truncate font-mono-tabular uppercase">
                    {normalizedCustomIcon}
                  </span>
                </>
              ) : (
                <>
                  <Palette className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                  <span className="truncate">{t.appIconCustom}</span>
                </>
              )}
            </span>
            {isCustomIcon && (
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
            )}
          </button>
        </div>

        {/* Collapsible Icon 2D HSV Color Picker */}
        <div className="app-collapsible" data-open={isCustomIcon ? 'true' : 'false'}>
          <div className="app-collapsible-inner">
            <div className="mt-2 border-t border-[var(--app-border)] pt-3">
              <ColorSpectrumPicker
                value={normalizedCustomIcon}
                onChange={onChangeCustomIconColor}
                hexInputLabel={t.customColorHexLabel}
                hexInputTestId="custom-icon-hex-input"
                paletteHeightClass="h-32"
                previewNode={<BrandMark size={28} bgColor={normalizedCustomIcon} />}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
});
