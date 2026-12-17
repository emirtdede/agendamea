import { useI18n } from '../../i18n/I18nContext';
import type { AppIconMode, ColorThemePresetId } from '../../types';
import { COLOR_THEME_PRESETS, getContrastingForeground } from '../../utils/themes';
import { BrandMark } from '../BrandMark';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';

interface WelcomeIconStepProps {
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  onChangeAppIconMode: (mode: AppIconMode) => void;
  onChangeAppIconPresetId: (presetId: ColorThemePresetId) => void;
  onChangeCustomIconColor: (hex: string) => void;
}

const FEATURED_ICON_PRESETS: readonly ColorThemePresetId[] = [
  'black',
  'white',
  'blue',
  'green',
  'turquoise',
  'purple',
  'burgundy',
  'orange',
  'gold',
];

export function WelcomeIconStep({
  appIconMode,
  appIconPresetId,
  customIconColor,
  onChangeAppIconMode,
  onChangeAppIconPresetId,
  onChangeCustomIconColor,
}: WelcomeIconStepProps) {
  const { t, getThemeDisplayName } = useI18n();

  const presets = COLOR_THEME_PRESETS.filter((p) => FEATURED_ICON_PRESETS.includes(p.id));

  return (
    <div className="flex flex-1 flex-col justify-between" data-testid="welcome-icon-step">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark className="h-12 w-12 shrink-0" />
          <span className="font-display text-sm font-semibold text-[var(--app-text)] truncate">
            Vellium Tasks
          </span>
        </div>
        <div className="inline-flex max-w-full flex-wrap items-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
          {(
            [
              { id: 'match-theme' as const, label: t.appIconMatchTheme },
              { id: 'gradient' as const, label: t.appearanceGradientLabel },
              { id: 'preset' as const, label: t.colorThemeTitle },
              { id: 'custom' as const, label: t.appIconCustom },
            ] as const
          ).map((modeOpt) => {
            const active = appIconMode === modeOpt.id;
            return (
              <button
                key={modeOpt.id}
                type="button"
                data-testid={`welcome-app-icon-${modeOpt.id}`}
                aria-pressed={active}
                onClick={() => onChangeAppIconMode(modeOpt.id)}
                className={`h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'app-accent-bg' : 'text-[var(--app-text-muted)] ag-hover-crisp'
                }`}
                style={
                  active
                    ? { backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }
                    : undefined
                }
              >
                {modeOpt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {presets.map((preset) => {
          const selected = appIconMode === 'preset' && appIconPresetId === preset.id;
          const label = getThemeDisplayName(preset.id, preset.labelEn);
          return (
            <button
              key={preset.id}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={selected}
              onClick={() => onChangeAppIconPresetId(preset.id)}
              className={`cursor-pointer rounded-xl p-0.5 transition-opacity ${
                selected
                  ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-[var(--app-surface)]'
                  : 'opacity-85 hover:opacity-100'
              }`}
            >
              <BrandMark
                className="h-9 w-9"
                bgColor={preset.hex}
                fgColor={getContrastingForeground(preset.hex)}
              />
            </button>
          );
        })}
      </div>

      <div className="border-t border-[var(--app-border)] pt-4">
        <ColorSpectrumPicker
          value={customIconColor}
          onChange={onChangeCustomIconColor}
          hexInputLabel={`${t.appIconCustom} (HEX)`}
          hexInputTestId="welcome-custom-icon-hex"
          paletteHeightClass="h-[92px]"
          previewNode={<BrandMark className="h-8 w-8 shrink-0" />}
        />
      </div>
    </div>
  );
}
