import { useId, useSyncExternalStore } from 'react';
import type { GradientSpec } from '../types';
import { BRAND_EMBLEM_PATHS_512 } from '../utils/brandEmblemPaths';
import {
  averageHexStops,
  computeIconBorderColor,
  getContrastingForeground,
  getDocumentAppIcon,
  getDocumentEffectiveDark,
  getDocumentHeaderBg,
  getGradientStops,
  gradientAngleToSvgCoords,
  pickGradientFgColor,
  resolveBareBrandGradientStops,
  resolveBareBrandStroke,
  subscribeDocumentAppIcon,
  subscribeDocumentThemeMode,
} from '../utils/themes';

interface BrandMarkProps {
  className?: string;
  size?: number;
  bgColor?: string;
  fgColor?: string;
  borderColor?: string;
  gradient?: GradientSpec | null;
  /** Renders only the bare vector emblem with no rounded square box behind it. */
  bare?: boolean;
}

/**
 * Live-synced Agendamea vector brand emblem (64x64 viewBox).
 * Intentionally carries ZERO hover animations or highlight boxes per user spec.
 */
export function BrandMark({
  className = '',
  size,
  bgColor,
  fgColor,
  borderColor,
  gradient,
  bare = false,
}: BrandMarkProps) {
  const gradUid = useId().replace(/:/g, '');
  const liveIcon = useSyncExternalStore(
    subscribeDocumentAppIcon,
    getDocumentAppIcon,
    getDocumentAppIcon,
  );
  const isDarkDoc = useSyncExternalStore(
    subscribeDocumentThemeMode,
    getDocumentEffectiveDark,
    getDocumentEffectiveDark,
  );
  const headerBgDoc = useSyncExternalStore(
    subscribeDocumentThemeMode,
    getDocumentHeaderBg,
    getDocumentHeaderBg,
  );

  const hasExplicitVisual = Boolean(bgColor || gradient);
  const activeGradient =
    gradient !== undefined ? gradient : hasExplicitVisual ? null : liveIcon.gradient;
  const rawStops = activeGradient ? getGradientStops(activeGradient) : null;
  const coords = activeGradient ? gradientAngleToSvgCoords(activeGradient.angle ?? 135) : null;

  const fillBg = bgColor ?? liveIcon.bg;
  const gradId = `ag-brand-grad-${gradUid}`;
  const hasGradientGlyph = Boolean(bare && !fgColor && rawStops && coords);
  const stops =
    rawStops && hasGradientGlyph
      ? resolveBareBrandGradientStops(rawStops, isDarkDoc, headerBgDoc)
      : rawStops;
  const glyphFill = bare
    ? fgColor
      ? fgColor
      : hasGradientGlyph
        ? `url(#${gradId})`
        : resolveBareBrandStroke(fillBg, isDarkDoc, headerBgDoc)
    : (fgColor ??
      (activeGradient
        ? pickGradientFgColor(activeGradient)
        : bgColor
          ? getContrastingForeground(bgColor)
          : liveIcon.fg));
  const border =
    borderColor !== undefined
      ? borderColor
      : hasExplicitVisual
        ? computeIconBorderColor(bgColor ?? (rawStops ? averageHexStops(rawStops) : '#000000'))
        : liveIcon.border;

  const sizeStyle = size ? { width: `${size}px`, height: `${size}px` } : undefined;
  const sizeClass = size ? '' : className || 'h-7 w-7';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      style={sizeStyle}
      className={`inline-block shrink-0 select-none ${sizeClass} ${size ? className : ''}`}
    >
      {stops && coords && (!bare || hasGradientGlyph) && (
        <defs>
          <linearGradient
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1={coords.x1}
            y1={coords.y1}
            x2={coords.x2}
            y2={coords.y2}
          >
            {stops.map((color, idx) => {
              const offset = stops.length === 1 ? 0 : Math.round((idx / (stops.length - 1)) * 100);
              return <stop key={`${offset}-${color}`} offset={`${offset}%`} stopColor={color} />;
            })}
          </linearGradient>
        </defs>
      )}
      {!bare && (
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
          fill={stops ? `url(#${gradId})` : fillBg}
          stroke={border && border !== 'transparent' ? border : undefined}
          strokeWidth={border && border !== 'transparent' ? 2 : undefined}
        />
      )}
      <g
        transform={
          bare ? 'translate(-10.67 -10.67) scale(0.1667)' : 'translate(1.792 1.792) scale(0.118)'
        }
        fill={glyphFill}
      >
        {BRAND_EMBLEM_PATHS_512.map((d) => (
          <path key={d.slice(0, 20)} d={d} />
        ))}
      </g>
    </svg>
  );
}
