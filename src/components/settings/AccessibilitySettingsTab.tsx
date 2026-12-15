import { Accessibility, Minus, Plus } from 'lucide-react';
import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { getNextZoomPreset, getPrevZoomPreset, ZOOM_PRESETS } from '../../utils/themes';
import { InfoTooltip } from '../InfoTooltip';
import { SelectField } from '../SelectField';
import { ToggleSwitch } from '../ToggleSwitch';
import { SettingsTabHeader } from './SettingsTabHeader';

interface AccessibilitySettingsTabProps {
  zoomPercent: number;
  highContrast: boolean;
  reducedMotion: boolean;
  strongFocusRing: boolean;
  onChangeZoomPercent: (zoom: number) => void;
  onToggleHighContrast: (enabled: boolean) => void;
  onToggleReducedMotion: (enabled: boolean) => void;
  onToggleStrongFocusRing: (enabled: boolean) => void;
  onResetAccessibility: () => void;
}

export const AccessibilitySettingsTab = React.memo(function AccessibilitySettingsTab({
  zoomPercent,
  highContrast,
  reducedMotion,
  strongFocusRing,
  onChangeZoomPercent,
  onToggleHighContrast,
  onToggleReducedMotion,
  onToggleStrongFocusRing,
  onResetAccessibility,
}: AccessibilitySettingsTabProps) {
  const { t } = useI18n();

  const toggleRows = [
    {
      id: 'high-contrast',
      settingId: 'a11y-contrast',
      title: t.highContrastTitle,
      desc: t.highContrastDesc,
      tooltip: t.a11yHighContrastTooltip,
      checked: highContrast,
      onChange: onToggleHighContrast,
    },
    {
      id: 'strong-focus',
      settingId: undefined,
      title: t.accessibilityStrongFocusTitle,
      desc: t.accessibilityStrongFocusDesc,
      tooltip: t.a11yStrongFocusTooltip,
      checked: strongFocusRing,
      onChange: onToggleStrongFocusRing,
    },
    {
      id: 'reduced-motion',
      settingId: undefined,
      title: t.reducedMotionTitle,
      desc: t.reducedMotionDesc,
      tooltip: t.a11yReducedMotionTooltip,
      checked: reducedMotion,
      onChange: onToggleReducedMotion,
    },
  ];

  return (
    <div className="space-y-5 pb-4 animate-tab-enter">
      <SettingsTabHeader
        subtitle={t.accessibilitySectionSubtitle}
        onReset={onResetAccessibility}
        resetTestId="a11y-reset-btn"
      />

      <section
        aria-label={t.a11yCardTitle}
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
      >
        <div className="flex items-center gap-3 p-4">
          <Accessibility className="h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />
          <div className="min-w-0">
            <h4 className="text-[13.5px] font-semibold text-[var(--app-text)]">
              {t.a11yCardTitle}
            </h4>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.a11yCardSubtitle}</p>
          </div>
        </div>

        {/* Interface Zoom Percent (80-150%) */}
        <div
          data-setting-id="a11y-zoom"
          className="flex flex-wrap items-center justify-between gap-4 p-4"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-[13.5px] font-medium text-[var(--app-text)]">{t.zoomLevelTitle}</p>
              <InfoTooltip text={t.a11yZoomTooltip} testId="a11y-zoom-info" />
            </div>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.zoomLevelDesc}</p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeZoomPercent(getPrevZoomPreset(zoomPercent))}
              disabled={zoomPercent <= (ZOOM_PRESETS[0] ?? 80)}
              aria-label={t.accessibilityZoomDecrease}
              title={t.accessibilityZoomDecrease}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow disabled:opacity-35 transition"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <SelectField
              data-testid="a11y-zoom-select"
              aria-label={t.zoomLevelTitle}
              value={zoomPercent}
              onChange={(e) => onChangeZoomPercent(Number(e.target.value))}
              wrapperClassName="w-28"
              selectClassName="h-8 ps-3 pe-7 font-mono-tabular font-semibold"
            >
              {ZOOM_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}%
                </option>
              ))}
            </SelectField>

            <button
              type="button"
              onClick={() => onChangeZoomPercent(getNextZoomPreset(zoomPercent))}
              disabled={zoomPercent >= (ZOOM_PRESETS[ZOOM_PRESETS.length - 1] ?? 150)}
              aria-label={t.accessibilityZoomIncrease}
              title={t.accessibilityZoomIncrease}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow disabled:opacity-35 transition"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              data-testid="a11y-zoom-reset-btn"
              onClick={() => onChangeZoomPercent(100)}
              disabled={zoomPercent === 100}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow disabled:opacity-40 transition"
            >
              {t.zoomResetButton}
            </button>
          </div>
        </div>

        {/* High Contrast, Strong Focus Ring, Reduced Motion */}
        {toggleRows.map((row) => (
          <div
            key={row.id}
            data-setting-id={row.settingId}
            className="flex items-center justify-between gap-4 p-4"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-[13.5px] font-medium text-[var(--app-text)]">{row.title}</p>
                <InfoTooltip text={row.tooltip} testId={`a11y-info-${row.id}`} />
              </div>
              <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{row.desc}</p>
            </div>
            <ToggleSwitch
              checked={row.checked}
              onChange={row.onChange}
              label={row.title}
              testId={`a11y-toggle-${row.id}`}
            />
          </div>
        ))}
      </section>
    </div>
  );
});
