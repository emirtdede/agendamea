import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { EffectiveThemeMode, ThemeId, ThemeMode } from '../../types';
import { COLOR_THEME_PRESETS, getContrastingForeground } from '../../utils/themes';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';

interface WelcomeThemeStepProps {
  themeMode: ThemeMode;
  effectiveMode: EffectiveThemeMode;
  themeId: ThemeId;
  customThemeColor: string;
  onChangeMode: (mode: ThemeMode) => void;
  onChangeTheme: (id: ThemeId) => void;
  onChangeCustomThemeColor: (hex: string) => void;
}

const FEATURED_PRESET_IDS = [
  'black',
  'blue',
  'green',
  'turquoise',
  'navy',
  'purple',
  'pink',
  'red',
  'orange',
  'gold',
] as const;

export function WelcomeThemeStep({
  themeMode,
  effectiveMode,
  themeId,
  customThemeColor,
  onChangeMode,
  onChangeTheme,
  onChangeCustomThemeColor,
}: WelcomeThemeStepProps) {
  const { t, lang } = useI18n();
  const isTr = lang === 'tr';

  const featuredPresets = COLOR_THEME_PRESETS.filter((p) =>
    (FEATURED_PRESET_IDS as readonly string[]).includes(p.id),
  );

  return (
    <div className="flex flex-1 flex-col justify-between" data-testid="welcome-custom-theme-panel">
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs font-medium text-[var(--app-text-muted)] shrink-0">
          {t.appearanceModeTitle}
        </span>
        <div className="inline-flex items-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
          {(
            [
              { id: 'light', label: t.lightMode, Icon: Sun },
              { id: 'dark', label: t.darkMode, Icon: Moon },
              { id: 'system', label: t.systemMode, Icon: Monitor },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = themeMode === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`welcome-mode-${id}`}
                onClick={() => onChangeMode(id)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'app-accent-bg' : 'text-[var(--app-text-muted)] ag-hover-crisp'
                }`}
                style={
                  active
                    ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }
                    : undefined
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--app-text-muted)] shrink-0">
          {t.colorThemeTitle}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {featuredPresets.map((preset) => {
            const presetThemeId: ThemeId = `palette-${preset.id}`;
            const selected = themeId === presetThemeId;
            const swatchHex =
              preset.id === 'black' && effectiveMode === 'dark' ? '#18181b' : preset.hex;
            const label = isTr ? preset.labelTr : preset.labelEn;
            return (
              <button
                key={preset.id}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={selected}
                onClick={() => onChangeTheme(presetThemeId)}
                className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                  selected
                    ? 'scale-110 border-[var(--app-text)] ring-2 ring-[var(--app-accent)]'
                    : 'border-[var(--app-border-strong)] hover:scale-105'
                }`}
                style={{ backgroundColor: swatchHex }}
              >
                {selected && (
                  <Check
                    className="h-3.5 w-3.5"
                    style={{ color: getContrastingForeground(swatchHex) }}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            data-testid="welcome-custom-theme-btn"
            title={t.customThemeHexTitle}
            onClick={() => onChangeTheme('custom')}
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
              themeId === 'custom'
                ? 'scale-110 border-[var(--app-text)] ring-2 ring-[var(--app-accent)]'
                : 'border-dashed border-[var(--app-border-strong)] hover:scale-105'
            }`}
            style={
              themeId === 'custom'
                ? {
                    backgroundColor: customThemeColor,
                    color: getContrastingForeground(customThemeColor),
                  }
                : undefined
            }
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="border-t border-[var(--app-border)] pt-4">
        <ColorSpectrumPicker
          value={customThemeColor}
          onChange={(hex) => {
            if (themeId !== 'custom') onChangeTheme('custom');
            onChangeCustomThemeColor(hex);
          }}
          hexInputLabel={t.customThemeHexTitle}
          hexInputTestId="welcome-custom-theme-hex"
          paletteHeightClass="h-[104px]"
          previewNode={
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--app-border-strong)]"
              style={{
                backgroundColor: customThemeColor,
                color: getContrastingForeground(customThemeColor),
              }}
            >
              <Check className="h-4 w-4" />
            </span>
          }
        />
      </div>
    </div>
  );
}
