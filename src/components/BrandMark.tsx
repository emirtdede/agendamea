import { useId, useSyncExternalStore } from 'react';
import type { GradientSpec } from '../types';
import {
  computeIconBorderColor,
  getContrastingForeground,
  getDocumentAppIcon,
  getGradientStops,
  gradientAngleToSvgCoords,
  pickGradientFgColor,
  resolveBareBrandStroke,
  subscribeDocumentAppIcon,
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

  const hasExplicitVisual = Boolean(bgColor || gradient);
  const activeGradient =
    gradient !== undefined ? gradient : hasExplicitVisual ? null : liveIcon.gradient;
  const stops = activeGradient ? getGradientStops(activeGradient) : null;
  const coords = activeGradient ? gradientAngleToSvgCoords(activeGradient.angle ?? 135) : null;
  const isDarkDoc =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const fillBg = bgColor ?? liveIcon.bg;
  const gradId = `ag-brand-grad-${gradUid}`;
  const hasGradientStroke = Boolean(bare && !fgColor && stops && coords);
  const strokeFg = bare
    ? fgColor
      ? fgColor
      : hasGradientStroke
        ? `url(#${gradId})`
        : resolveBareBrandStroke(fillBg, isDarkDoc)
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
        ? computeIconBorderColor(bgColor ?? stops?.[0] ?? '#000000')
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
      {stops && coords && (!bare || hasGradientStroke) && (
        <defs>
          <linearGradient id={gradId} x1={coords.x1} y1={coords.y1} x2={coords.x2} y2={coords.y2}>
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
        transform={bare ? 'translate(-14.08 -14.08) scale(0.18)' : 'translate(8 8) scale(0.09375)'}
        fill="none"
        stroke={strokeFg}
        strokeWidth={bare ? '42' : '44'}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g transform="translate(-4 3)">
          <path d="M 144 378 L 252 128 L 294 224" />
          <path d="M 332 312 L 360 378" />
          <path d="M 202 288 L 252 336 L 376 198" />
        </g>
      </g>
    </svg>
  );
}
