import { Flag, LayoutList, Palette, RotateCcw, Sliders, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type {
  CompletedTaskBehavior,
  DefaultStartupView,
  LayoutMode,
  ListDensity,
  Priority,
  PriorityColors,
} from '../../types';
import {
  DEFAULT_PRIORITY_COLORS,
  normalizeHexColor,
  PRIORITY_COLOR_SWATCHES,
} from '../../utils/themes';
import { ColorDot } from '../ColorDot';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';
import { SelectField } from '../SelectField';
import { ToggleSwitch } from '../ToggleSwitch';
import { SettingsTabHeader } from './SettingsTabHeader';

interface GeneralSettingsTabProps {
  listDensity: ListDensity;
  showMenuCounts: boolean;
  defaultStartupView: DefaultStartupView;
  defaultLayoutMode: LayoutMode;
  defaultPriority: Priority;
  priorityColors?: PriorityColors;
  completedTaskBehavior: CompletedTaskBehavior;
  onChangeListDensity: (density: ListDensity) => void;
  onToggleShowMenuCounts: (enabled: boolean) => void;
  onChangeDefaultStartupView: (view: DefaultStartupView) => void;
  onChangeDefaultLayoutMode: (mode: LayoutMode) => void;
  onChangeDefaultPriority: (prio: Priority) => void;
  onChangePriorityColor?: (priority: Priority, hex: string) => void;
  onResetPriorityColors?: () => void;
  onChangeCompletedTaskBehavior: (behavior: CompletedTaskBehavior) => void;
  onResetWorkspace: () => void;
}

const PRIORITY_LEVEL_ORDER: readonly Priority[] = ['high', 'normal', 'low'] as const;

export const GeneralSettingsTab = React.memo(function GeneralSettingsTab({
  listDensity,
  showMenuCounts,
  defaultStartupView,
  defaultLayoutMode,
  defaultPriority,
  priorityColors = DEFAULT_PRIORITY_COLORS,
  completedTaskBehavior,
  onChangeListDensity,
  onToggleShowMenuCounts,
  onChangeDefaultStartupView,
  onChangeDefaultLayoutMode,
  onChangeDefaultPriority,
  onChangePriorityColor,
  onResetPriorityColors,
  onChangeCompletedTaskBehavior,
  onResetWorkspace,
}: GeneralSettingsTabProps) {
  const { t, getCategoryColorDisplayName } = useI18n();
  const [activeSpectrum, setActiveSpectrum] = useState<Priority | null>(null);
  const [hexDrafts, setHexDrafts] = useState<Record<Priority, string>>({
    high: priorityColors.high.toUpperCase(),
    normal: priorityColors.normal.toUpperCase(),
    low: priorityColors.low.toUpperCase(),
  });
  const [editingHex, setEditingHex] = useState<Priority | null>(null);

  useEffect(() => {
    setHexDrafts((prev) => ({
      high: editingHex === 'high' ? prev.high : priorityColors.high.toUpperCase(),
      normal: editingHex === 'normal' ? prev.normal : priorityColors.normal.toUpperCase(),
      low: editingHex === 'low' ? prev.low : priorityColors.low.toUpperCase(),
    }));
  }, [priorityColors.high, priorityColors.normal, priorityColors.low, editingHex]);

  const priorityLabels: Record<Priority, string> = {
    high: t.priorityHigh,
    normal: t.priorityNormal,
    low: t.priorityLow,
  };

  const isCustomized =
    priorityColors.high.toLowerCase() !== DEFAULT_PRIORITY_COLORS.high ||
    priorityColors.normal.toLowerCase() !== DEFAULT_PRIORITY_COLORS.normal ||
    priorityColors.low.toLowerCase() !== DEFAULT_PRIORITY_COLORS.low;

  const handleHexChange = (level: Priority, raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, '').slice(0, 7);
    setHexDrafts((prev) => ({ ...prev, [level]: cleaned.toUpperCase() }));
    const withoutHash = cleaned.startsWith('#') ? cleaned.slice(1) : cleaned;
    if (withoutHash.length === 6) {
      const normalized = normalizeHexColor(cleaned);
      if (normalized) {
        onChangePriorityColor?.(level, normalized);
      }
    }
  };

  const handleHexBlur = (level: Priority) => {
    setEditingHex(null);
    const normalized = normalizeHexColor(hexDrafts[level]);
    if (normalized) {
      onChangePriorityColor?.(level, normalized);
      setHexDrafts((prev) => ({ ...prev, [level]: normalized.toUpperCase() }));
    } else {
      setHexDrafts((prev) => ({ ...prev, [level]: priorityColors[level].toUpperCase() }));
    }
  };

  return (
    <div className="space-y-5 pb-4 animate-tab-enter">
      <SettingsTabHeader
        subtitle={t.settingsTabWorkspaceDesc}
        onReset={onResetWorkspace}
        resetTestId="general-reset-btn"
      />

      {/* Card 1: List Density (Topmost) & Menu Item Counts */}
      <section
        aria-label={t.appearanceDensityLabel}
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]"
      >
        <div data-setting-id="appearance-density" className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <LayoutList className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              {t.appearanceDensityLabel}
            </h3>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1">
            {(
              [
                { id: 'compact' as ListDensity, label: t.appearanceDensityCompact },
                { id: 'comfortable' as ListDensity, label: t.appearanceDensityComfortable },
                { id: 'spacious' as ListDensity, label: t.appearanceDensitySpacious },
              ] as const
            ).map((opt) => {
              const active = listDensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`density-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeListDensity(opt.id)}
                  className={`h-8 cursor-pointer rounded-md border px-2 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                      : 'border-transparent bg-transparent text-[var(--app-text-muted)] ag-hover-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          data-setting-id="appearance-menu-counts"
          className="flex items-center justify-between gap-4 p-4 sm:px-5"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--app-text)]">{t.showMenuCountsTitle}</p>
            <p className="mt-0.5 text-xs text-[var(--app-text-muted)]">{t.showMenuCountsDesc}</p>
          </div>
          <ToggleSwitch
            checked={showMenuCounts}
            onChange={onToggleShowMenuCounts}
            label={t.showMenuCountsTitle}
            testId="appearance-show-menu-counts-toggle"
          />
        </div>
      </section>

      {/* Card 2: Startup & Task Defaults */}
      <section
        aria-label={t.generalWorkspaceDefaultsTitle}
        data-setting-id="general-defaults"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
          <h3 className="text-sm font-semibold text-[var(--app-text)]">
            {t.generalWorkspaceDefaultsTitle}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="general-startup-view"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalStartupViewLabel}
            </label>
            <SelectField
              id="general-startup-view"
              data-testid="general-startup-view-select"
              value={defaultStartupView}
              onChange={(e) => onChangeDefaultStartupView(e.target.value as DefaultStartupView)}
              wrapperClassName="w-full"
            >
              <option value="all">{t.allTasks}</option>
              <option value="today">{t.today}</option>
              <option value="important">{t.important}</option>
            </SelectField>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="general-default-layout"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalDefaultLayoutLabel}
            </label>
            <SelectField
              id="general-default-layout"
              data-testid="general-default-layout-select"
              value={defaultLayoutMode}
              onChange={(e) => onChangeDefaultLayoutMode(e.target.value as LayoutMode)}
              wrapperClassName="w-full"
            >
              <option value="list">{t.viewList}</option>
              <option value="kanban">{t.viewKanban}</option>
              <option value="calendar">{t.viewCalendar}</option>
            </SelectField>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="general-default-priority"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalDefaultPriorityLabel}
            </label>
            <SelectField
              id="general-default-priority"
              data-testid="general-default-priority-select"
              value={defaultPriority}
              onChange={(e) => onChangeDefaultPriority(e.target.value as Priority)}
              wrapperClassName="w-full"
            >
              <option value="low">{t.priorityLow}</option>
              <option value="normal">{t.priorityNormal}</option>
              <option value="high">{t.priorityHigh}</option>
            </SelectField>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="general-completed-behavior"
              className="block text-xs font-medium text-[var(--app-text-muted)]"
            >
              {t.generalCompletedBehaviorLabel}
            </label>
            <SelectField
              id="general-completed-behavior"
              data-testid="general-completed-behavior-select"
              value={completedTaskBehavior}
              onChange={(e) =>
                onChangeCompletedTaskBehavior(e.target.value as CompletedTaskBehavior)
              }
              wrapperClassName="w-full"
            >
              <option value="bottom">{t.generalCompletedBottom}</option>
              <option value="show">{t.generalCompletedShow}</option>
              <option value="hide">{t.generalCompletedHide}</option>
            </SelectField>
          </div>
        </div>
      </section>

      {/* Card 3: Customizable Priority Colors (High / Normal / Low) */}
      <section
        aria-label={t.priorityColorsTitle}
        data-setting-id="general-priority-colors"
        data-testid="priority-colors-card"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-[var(--app-accent-text)] shrink-0" />
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                {t.priorityColorsTitle}
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
              {t.priorityColorsDesc}
            </p>
          </div>

          {onResetPriorityColors && (
            <button
              type="button"
              data-testid="priority-colors-reset-btn"
              disabled={!isCustomized}
              onClick={() => {
                setActiveSpectrum(null);
                onResetPriorityColors();
              }}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-xs font-medium text-[var(--app-text)] transition-colors ag-hover-crisp disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span>{t.resetTabDefaultsButton}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {PRIORITY_LEVEL_ORDER.map((level) => {
            const hex = priorityColors[level];
            const label = priorityLabels[level];
            const isSpectrumOpen = activeSpectrum === level;

            return (
              <div
                key={level}
                data-testid={`priority-color-box-${level}`}
                className={`flex flex-col justify-between rounded-xl border bg-[var(--app-bg)] p-3 space-y-3 transition-colors ${
                  isSpectrumOpen ? 'border-[var(--app-accent)]' : 'border-[var(--app-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    data-testid={`priority-color-preview-${level}`}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold"
                    style={{
                      borderColor: `var(--app-priority-${level}-border)`,
                      backgroundColor: `var(--app-priority-${level}-soft)`,
                      color: `var(--app-priority-${level}-text)`,
                    }}
                  >
                    <ColorDot color={hex} size="xs" />
                    <span>{label}</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] font-medium text-[var(--app-text-muted)]">
                    {hex.toUpperCase()}
                  </span>
                </div>

                <fieldset className="m-0 flex items-center justify-between gap-1 border-0 p-0">
                  <legend className="sr-only">{`${label} - ${t.priorityColorsTitle}`}</legend>
                  {PRIORITY_COLOR_SWATCHES.map((swatch) => {
                    const isSelected = hex.toLowerCase() === swatch.hex.toLowerCase();
                    const colorName = getCategoryColorDisplayName(swatch.hex, swatch.name);
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        data-testid={`priority-swatch-${level}-${swatch.hex.slice(1)}`}
                        aria-pressed={isSelected}
                        aria-label={`${label}: ${colorName}`}
                        title={colorName}
                        onClick={() => onChangePriorityColor?.(level, swatch.hex)}
                        className={`h-[18px] w-[18px] shrink-0 cursor-pointer rounded-full border border-black/20 dark:border-white/25 transition-transform ${
                          isSelected
                            ? 'scale-110 ring-2 ring-offset-1 ring-[var(--app-text)] ring-offset-[var(--app-bg)]'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </fieldset>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid={`priority-spectrum-toggle-${level}`}
                    aria-expanded={isSpectrumOpen}
                    aria-label={`${label} - ${t.customColorTitle}`}
                    title={t.customColorTitle}
                    onClick={() => setActiveSpectrum((prev) => (prev === level ? null : level))}
                    className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors ${
                      isSpectrumOpen
                        ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent-ring)]'
                        : 'border-[var(--app-border-strong)] hover:brightness-110'
                    }`}
                    style={{ backgroundColor: hex }}
                  >
                    <Palette className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]" />
                  </button>
                  <input
                    type="text"
                    data-testid={`priority-hex-input-${level}`}
                    value={hexDrafts[level]}
                    onFocus={() => setEditingHex(level)}
                    onChange={(e) => handleHexChange(level, e.target.value)}
                    onBlur={() => handleHexBlur(level)}
                    placeholder={DEFAULT_PRIORITY_COLORS[level].toUpperCase()}
                    maxLength={7}
                    spellCheck={false}
                    aria-label={`${label} - ${t.customColorHexLabel}`}
                    className="h-7 min-w-0 flex-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 font-mono-tabular text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] transition-colors focus:border-[var(--app-accent)] focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {activeSpectrum && (
          <div
            data-testid="priority-spectrum-panel"
            className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 space-y-2.5 animate-popover-enter"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ColorDot color={priorityColors[activeSpectrum]} size="sm" />
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  {priorityLabels[activeSpectrum]} ({t.customColorTitle})
                </span>
              </div>
              <button
                type="button"
                data-testid="priority-spectrum-close-btn"
                onClick={() => setActiveSpectrum(null)}
                aria-label={t.externalModalCloseButton}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--app-text-muted)] ag-hover-crisp"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <ColorSpectrumPicker
              value={priorityColors[activeSpectrum]}
              onChange={(hex) => onChangePriorityColor?.(activeSpectrum, hex)}
              hexInputLabel={`${priorityLabels[activeSpectrum]} - ${t.customColorHexLabel}`}
              hexInputTestId={`priority-spectrum-hex-${activeSpectrum}`}
              compact
            />
          </div>
        )}
      </section>
    </div>
  );
});
