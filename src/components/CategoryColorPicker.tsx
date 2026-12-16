import { Check, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import {
  CATEGORY_COLORS,
  getContrastingForeground,
  isValidHexColor,
  normalizeHexColor,
} from '../utils/themes';
import { ColorSpectrumPicker } from './ColorSpectrumPicker';

interface CategoryColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel: string;
}

export function CategoryColorPicker({ value, onChange, ariaLabel }: CategoryColorPickerProps) {
  const { t, getCategoryColorDisplayName } = useI18n();
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());
  const [isEditingHex, setIsEditingHex] = useState(false);
  const [showSpectrum, setShowSpectrum] = useState(false);
  const spectrumPresence = useAnimatedPresence(showSpectrum, 220);

  useEffect(() => {
    if (!isEditingHex) {
      setHexDraft(value.toUpperCase());
    }
  }, [value, isEditingHex]);

  const safePickerValue = isValidHexColor(value) ? value : '#2563eb';

  const handleHexInputChange = (raw: string) => {
    const cleaned = raw.replace(/[^#0-9a-fA-F]/g, '').slice(0, 7);
    setHexDraft(cleaned.toUpperCase());
    const withoutHash = cleaned.startsWith('#') ? cleaned.slice(1) : cleaned;
    if (withoutHash.length === 6) {
      const normalized = normalizeHexColor(cleaned);
      if (normalized) {
        onChange(normalized);
      }
    }
  };

  const handleHexBlur = () => {
    setIsEditingHex(false);
    const normalized = normalizeHexColor(hexDraft);
    if (normalized) {
      onChange(normalized);
      setHexDraft(normalized.toUpperCase());
    } else {
      setHexDraft(safePickerValue.toUpperCase());
    }
  };

  const handleDirectSelect = (hex: string) => {
    const lower = hex.toLowerCase();
    onChange(lower);
    setHexDraft(lower.toUpperCase());
  };

  const paletteFg = getContrastingForeground(safePickerValue);

  return (
    <div className="space-y-2.5">
      {/* 8 Most-Used Primary, Secondary & White Swatches */}
      <fieldset
        className="m-0 flex items-center justify-between gap-1 border-0 py-0.5 px-0"
        aria-label={ariaLabel}
      >
        {CATEGORY_COLORS.map(({ hex, name }) => {
          const isSelected = value.toLowerCase() === hex.toLowerCase();
          const localizedColorName = getCategoryColorDisplayName(hex, name);
          const checkFg = getContrastingForeground(hex);
          return (
            <button
              key={hex}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${t.selectColorLabel}: ${localizedColorName}`}
              title={localizedColorName}
              onClick={() => handleDirectSelect(hex)}
              className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/20 dark:border-white/25 transition-opacity duration-150 ${
                isSelected
                  ? 'ring-2 ring-[var(--app-text)]/85 shadow-xs'
                  : 'opacity-85 hover:opacity-100'
              }`}
              style={{ backgroundColor: hex }}
            >
              {isSelected && (
                <Check
                  className="h-2.5 w-2.5 stroke-[3]"
                  style={{ color: checkFg }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </fieldset>

      {/* Custom In-App Visual Spectrum Toggle + Balanced Hex Input (Replaces misaligned native OS color popup) */}
      <div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSpectrum((prev) => !prev)}
            aria-expanded={showSpectrum}
            aria-label={t.customColorTitle}
            title={t.customColorTitle}
            data-testid="category-color-spectrum-toggle"
            className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors ${
              showSpectrum
                ? 'border-[var(--accent)] ring-2 ring-[var(--accent-ring)]'
                : 'border-black/20 dark:border-white/25 hover:brightness-110'
            }`}
            style={{ backgroundColor: safePickerValue }}
          >
            <Palette className="h-3.5 w-3.5" style={{ color: paletteFg }} />
          </button>
          <input
            type="text"
            value={hexDraft}
            onFocus={() => setIsEditingHex(true)}
            onChange={(e) => handleHexInputChange(e.target.value)}
            onBlur={handleHexBlur}
            placeholder="#2563EB"
            maxLength={7}
            spellCheck={false}
            lang="en"
            dir="ltr"
            aria-label={t.customColorHexLabel}
            className="h-7 flex-1 min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 font-mono-tabular text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        <div
          className="app-collapsible"
          data-open={showSpectrum && !spectrumPresence.isClosing ? 'true' : 'false'}
        >
          <div className="app-collapsible-inner">
            {spectrumPresence.shouldRender && (
              <div className="pt-2.5">
                <div
                  className="ag-menu-panel p-2.5"
                  data-testid={showSpectrum ? 'category-color-spectrum-panel' : undefined}
                >
                  <ColorSpectrumPicker
                    value={safePickerValue}
                    onChange={handleDirectSelect}
                    hexInputLabel={t.customColorHexLabel}
                    compact
                    hideFooter
                    paletteHeightClass="h-[88px]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
