import { ArrowLeftRight, Plus, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { GradientAngle, GradientSpec } from '../../types';
import {
  EXTRA_STOP_PALETTE,
  GRADIENT_ANGLES,
  GRADIENT_PRESETS,
  getGradientStops,
  gradientToCss,
  MAX_GRADIENT_STOPS,
  normalizeHexColor,
  sanitizeGradientSpec,
} from '../../utils/themes';
import { ColorSpectrumPicker } from '../ColorSpectrumPicker';

interface GradientStudioProps {
  spec: GradientSpec;
  onChange: (next: GradientSpec) => void;
  title: string;
  hint: string;
  startLabel: string;
  endLabel: string;
  colorIndexLabel: (index: number) => string;
  addColorLabel: string;
  removeColorLabel: string;
  swapColorsLabel: string;
  angleLabel: string;
  previewNode?: React.ReactNode;
  testIdPrefix: string;
}

export const GradientStudio = React.memo(function GradientStudio({
  spec,
  onChange,
  title,
  hint,
  startLabel,
  endLabel,
  colorIndexLabel,
  addColorLabel,
  removeColorLabel,
  swapColorsLabel,
  angleLabel,
  previewNode,
  testIdPrefix,
}: GradientStudioProps) {
  const clean = useMemo(() => sanitizeGradientSpec(spec), [spec]);
  const stops = useMemo(() => getGradientStops(clean), [clean]);
  const angle = (clean.angle ?? 135) as GradientAngle;
  const cssBg = useMemo(() => gradientToCss(clean), [clean]);

  const [drafts, setDrafts] = useState<string[]>(() => stops.map((s) => s.toUpperCase()));
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [activePickerIdx, setActivePickerIdx] = useState<number | null>(null);

  useEffect(() => {
    setDrafts((prev) =>
      stops.map((hex, idx) =>
        editingIdx === idx && prev[idx] !== undefined ? prev[idx] : hex.toUpperCase(),
      ),
    );
    setActivePickerIdx((prev) => (prev !== null && prev >= stops.length ? null : prev));
  }, [stops, editingIdx]);

  const emit = (nextStops: string[], nextAngle: number = angle) => {
    const valid = nextStops.slice(0, MAX_GRADIENT_STOPS);
    const first = valid[0];
    const last = valid[valid.length - 1];
    if (valid.length < 2 || !first || !last) return;
    onChange({
      from: first,
      to: last,
      stops: valid,
      angle: nextAngle,
    });
  };

  const handleStopChange = (index: number, raw: string) => {
    const norm = normalizeHexColor(raw);
    if (!norm) return;
    const next = [...stops];
    next[index] = norm;
    emit(next);
  };

  const handleAddStop = () => {
    if (stops.length >= MAX_GRADIENT_STOPS) return;
    const lowerUsed = new Set(stops.map((s) => s.toLowerCase()));
    const nextColor =
      EXTRA_STOP_PALETTE.find((c) => !lowerUsed.has(c.toLowerCase())) ??
      EXTRA_STOP_PALETTE[stops.length % EXTRA_STOP_PALETTE.length] ??
      '#facc15';
    emit([...stops, nextColor]);
  };

  const handleRemoveStop = (index: number) => {
    if (stops.length <= 2) return;
    const next = stops.filter((_, i) => i !== index);
    if (activePickerIdx === index) {
      setActivePickerIdx(null);
    } else if (activePickerIdx !== null && activePickerIdx > index) {
      setActivePickerIdx(activePickerIdx - 1);
    }
    if (editingIdx === index) {
      setEditingIdx(null);
    }
    emit(next);
  };

  const handleReverse = () => {
    setEditingIdx(null);
    emit([...stops].reverse());
  };

  const activePickerStopHex =
    activePickerIdx !== null && stops[activePickerIdx]
      ? stops[activePickerIdx]
      : (stops[0] ?? '#3b82f6');
  const activePickerStopLabel =
    activePickerIdx === null
      ? startLabel
      : stops.length === 2
        ? activePickerIdx === 0
          ? startLabel
          : endLabel
        : colorIndexLabel(activePickerIdx + 1);

  return (
    <div
      data-testid={`${testIdPrefix}-gradient-studio`}
      className="space-y-3 rounded-lg border bg-[var(--app-bg)] p-3"
      style={{
        borderColor: 'color-mix(in srgb, var(--app-accent) 32%, var(--app-border))',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--app-text)]">{title}</div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-text-muted)]">{hint}</p>
        </div>
        {previewNode && <div className="shrink-0">{previewNode}</div>}
      </div>

      {/* Live preview strip */}
      <div
        aria-hidden="true"
        className="h-8 w-full rounded-lg border border-[var(--app-border)]"
        style={{ backgroundImage: cssBg }}
      />

      {/* 24 Gradient Presets (6x4 on wide, 4x6 on narrow) */}
      <div className="grid grid-cols-4 gap-1.5 @[440px]:grid-cols-6">
        {GRADIENT_PRESETS.map((preset, presetIndex) => {
          const isMatch =
            stops.length === preset.stops.length &&
            stops.every((s, idx) => s.toLowerCase() === preset.stops[idx]?.toLowerCase());
          const presetAriaLabel = `${title} #${presetIndex + 1} (${preset.stops.join(' -> ')})`;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`${testIdPrefix}-gradient-preset-${preset.id}`}
              aria-label={presetAriaLabel}
              aria-pressed={isMatch}
              title={presetAriaLabel}
              onClick={() => {
                setEditingIdx(null);
                onChange({
                  from: preset.from,
                  to: preset.to,
                  stops: [...preset.stops],
                  angle,
                });
              }}
              className={`h-7 w-full cursor-pointer rounded-md border border-[var(--app-border)] transition-colors hover:border-[var(--app-text)] ${
                isMatch
                  ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-[var(--app-bg)]'
                  : ''
              }`}
              style={{ backgroundImage: gradientToCss(preset) }}
            />
          );
        })}
      </div>

      {/* Multi-stop Color Pickers (2..6) */}
      <div className="grid grid-cols-1 gap-2 @[440px]:grid-cols-2">
        {stops.map((stopHex, index) => {
          const stopLabel =
            stops.length === 2 ? (index === 0 ? startLabel : endLabel) : colorIndexLabel(index + 1);
          const slotKey = `${testIdPrefix}-stop-${index}`;
          const isPickerOpen = activePickerIdx === index;
          const draftVal = drafts[index] ?? stopHex.toUpperCase();
          return (
            <div
              key={slotKey}
              className={`flex items-center gap-2 rounded-lg border bg-[var(--app-surface)] px-2 py-1.5 transition-colors ${
                isPickerOpen ? 'border-[var(--app-accent)]' : 'border-[var(--app-border)]'
              }`}
            >
              <button
                type="button"
                data-testid={`${testIdPrefix}-stop-swatch-${index}`}
                aria-label={stopLabel}
                aria-expanded={isPickerOpen}
                title={stopLabel}
                onClick={() => setActivePickerIdx((prev) => (prev === index ? null : index))}
                className={`h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border transition-colors ${
                  isPickerOpen
                    ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent-ring)]'
                    : 'border-[var(--app-border-strong)] hover:border-[var(--app-text)]'
                }`}
                style={{ backgroundColor: stopHex }}
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10.5px] font-medium text-[var(--app-text-muted)]">
                    {stopLabel}
                  </span>
                  {stops.length > 2 && (
                    <button
                      type="button"
                      aria-label={removeColorLabel}
                      title={removeColorLabel}
                      onClick={() => handleRemoveStop(index)}
                      className="cursor-pointer p-0.5 text-[var(--app-text-muted)] ag-hover-danger-glow"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  lang="en"
                  dir="ltr"
                  spellCheck={false}
                  maxLength={7}
                  data-testid={`${testIdPrefix}-stop-hex-${index}`}
                  aria-label={`${stopLabel} HEX`}
                  value={draftVal}
                  onFocus={() => setEditingIdx(index)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDrafts((prev) => {
                      const next = [...prev];
                      next[index] = val;
                      return next;
                    });
                    const trimmed = val.trim();
                    if (/^#?[0-9a-fA-F]{6}$/.test(trimmed)) {
                      const norm = normalizeHexColor(trimmed);
                      if (norm) {
                        handleStopChange(index, norm);
                      }
                    }
                  }}
                  onBlur={() => {
                    setEditingIdx((prev) => (prev === index ? null : prev));
                    const norm = normalizeHexColor(draftVal);
                    if (norm) {
                      handleStopChange(index, norm);
                      setDrafts((prev) => {
                        const next = [...prev];
                        next[index] = norm.toUpperCase();
                        return next;
                      });
                    } else {
                      setDrafts((prev) => {
                        const next = [...prev];
                        next[index] = stopHex.toUpperCase();
                        return next;
                      });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const norm = normalizeHexColor(draftVal);
                      if (norm) {
                        handleStopChange(index, norm);
                        setDrafts((prev) => {
                          const next = [...prev];
                          next[index] = norm.toUpperCase();
                          return next;
                        });
                      } else {
                        setDrafts((prev) => {
                          const next = [...prev];
                          next[index] = stopHex.toUpperCase();
                          return next;
                        });
                      }
                    }
                  }}
                  className="mt-0.5 w-full bg-transparent font-mono-tabular text-xs font-semibold uppercase text-[var(--app-text)] rtl:text-right"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* In-app themed HSV spectrum picker for active gradient stop (replaces unstyled OS <input type="color">) */}
      <div className="app-collapsible" data-open={activePickerIdx !== null ? 'true' : 'false'}>
        <div className="app-collapsible-inner">
          <div
            data-testid={`${testIdPrefix}-gradient-stop-picker`}
            className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--app-text-muted)]">
                {activePickerStopLabel}
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold uppercase text-[var(--app-text)]">
                {activePickerStopHex}
              </span>
            </div>
            <ColorSpectrumPicker
              value={activePickerStopHex}
              onChange={(hex) => {
                if (activePickerIdx !== null) {
                  handleStopChange(activePickerIdx, hex);
                }
              }}
              hexInputLabel={`${activePickerStopLabel} HEX`}
              ariaLabel={activePickerStopLabel}
              compact
              hideFooter
              paletteHeightClass="h-28"
            />
          </div>
        </div>
      </div>

      {/* Bottom toolbar: Add Stop + Swap | Angles */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid={`${testIdPrefix}-gradient-add-stop`}
            disabled={stops.length >= MAX_GRADIENT_STOPS}
            onClick={handleAddStop}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--app-border)] px-2 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-card-glow disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
            <span>
              {addColorLabel} {stops.length}/{MAX_GRADIENT_STOPS}
            </span>
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-gradient-swap`}
            aria-label={swapColorsLabel}
            title={swapColorsLabel}
            onClick={handleReverse}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--app-border)] text-[var(--app-text-muted)] ag-hover-card-glow"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <span className="me-1 text-[11px] text-[var(--app-text-muted)]">{angleLabel}:</span>
          {GRADIENT_ANGLES.map((deg) => {
            const active = angle === deg;
            return (
              <button
                key={deg}
                type="button"
                data-testid={`${testIdPrefix}-gradient-angle-${deg}`}
                aria-pressed={active}
                onClick={() => emit(stops, deg)}
                className={`h-7 cursor-pointer rounded-md border px-2 font-mono-tabular text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                    : 'border-[var(--app-border)] text-[var(--app-text-muted)] ag-hover-card-glow'
                }`}
              >
                {deg}°
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
