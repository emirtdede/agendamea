import type {
  AppIconConfig,
  AppIconMode,
  ButtonTextColorMode,
  ColorThemePresetId,
  EffectiveThemeMode,
  GradientAngle,
  GradientSpec,
  PriorityColors,
  ThemeId,
  ThemeMode,
  WindowBackdropKind,
} from '../types';
import { BRAND_EMBLEM_PATHS_512 } from './brandEmblemPaths';
import { safeSetLocalStorage } from './storage';

export interface ColorThemePreset {
  id: ColorThemePresetId;
  hex: string;
  isMonochrome: boolean;
  labelTr: string;
  labelEn: string;
}

export interface GradientPreset {
  id: string;
  from: string;
  to: string;
  stops: string[];
  angle: GradientAngle;
}

export interface ResolvedTheme {
  id: string;
  mode: EffectiveThemeMode;
  isGradient: boolean;
  bg: string;
  surface: string;
  surfaceMuted: string;
  surfaceHover: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentFg: string;
  accentFgAuto: string;
  accentSoft: string;
  accentRing: string;
  accentText: string;
  accentGradient: string;
  ctaStops?: string[];
  bgGradient: string;
  bgStops?: string[];
  surfaceGradient: string;
  displayHex: string;
  gradientSpec?: GradientSpec;
  backdrop?: WindowBackdropKind;
}

export interface ResolvedAppIcon {
  bg: string;
  fg: string;
  border: string;
  displayHex: string;
  gradient?: GradientSpec | null;
}

export const DEFAULT_PRIORITY_COLORS: Readonly<PriorityColors> = {
  high: '#dc2626',
  normal: '#2563eb',
  low: '#71717a',
};

export const PRIORITY_COLOR_SWATCHES = [
  { hex: '#dc2626', name: 'Red' },
  { hex: '#ea580c', name: 'Orange' },
  { hex: '#d97706', name: 'Yellow' },
  { hex: '#16a34a', name: 'Green' },
  { hex: '#0d9488', name: 'Turquoise' },
  { hex: '#2563eb', name: 'Blue' },
  { hex: '#7c3aed', name: 'Purple' },
  { hex: '#71717a', name: 'Gray' },
] as const;

export function sanitizePriorityColors(raw?: Partial<PriorityColors> | null): PriorityColors {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PRIORITY_COLORS };
  }
  return {
    high: normalizeHexColor(String(raw.high ?? '')) ?? DEFAULT_PRIORITY_COLORS.high,
    normal: normalizeHexColor(String(raw.normal ?? '')) ?? DEFAULT_PRIORITY_COLORS.normal,
    low: normalizeHexColor(String(raw.low ?? '')) ?? DEFAULT_PRIORITY_COLORS.low,
  };
}

export const DEFAULT_GRADIENT: GradientSpec = {
  from: '#3b82f6',
  to: '#14b8a6',
  stops: ['#3b82f6', '#14b8a6'],
  angle: 135,
};

export const MAX_GRADIENT_STOPS = 6;
export const GRADIENT_ANGLES: readonly GradientAngle[] = [45, 90, 135, 180] as const;
export const EXTRA_STOP_PALETTE = [
  '#facc15',
  '#ec4899',
  '#22c55e',
  '#9333ea',
  '#f97316',
  '#14b8a6',
  '#3b82f6',
  '#ef4444',
  '#d4af37',
] as const;

export const COLOR_THEME_PRESETS: readonly ColorThemePreset[] = [
  { id: 'black', hex: '#000000', isMonochrome: true, labelTr: 'Siyah', labelEn: 'Black' },
  { id: 'white', hex: '#ffffff', isMonochrome: true, labelTr: 'Beyaz', labelEn: 'White' },
  { id: 'gray', hex: '#808080', isMonochrome: true, labelTr: 'Gri', labelEn: 'Gray' },
  {
    id: 'anthracite',
    hex: '#293133',
    isMonochrome: false,
    labelTr: 'Antrasit',
    labelEn: 'Anthracite',
  },
  { id: 'red', hex: '#ef4444', isMonochrome: false, labelTr: 'Kırmızı', labelEn: 'Red' },
  { id: 'burgundy', hex: '#800020', isMonochrome: false, labelTr: 'Bordo', labelEn: 'Burgundy' },
  { id: 'orange', hex: '#f97316', isMonochrome: false, labelTr: 'Turuncu', labelEn: 'Orange' },
  { id: 'yellow', hex: '#facc15', isMonochrome: false, labelTr: 'Sarı', labelEn: 'Yellow' },
  { id: 'green', hex: '#22c55e', isMonochrome: false, labelTr: 'Yeşil', labelEn: 'Green' },
  { id: 'khaki', hex: '#78866b', isMonochrome: false, labelTr: 'Haki', labelEn: 'Khaki' },
  { id: 'blue', hex: '#3b82f6', isMonochrome: false, labelTr: 'Mavi', labelEn: 'Blue' },
  { id: 'navy', hex: '#172554', isMonochrome: false, labelTr: 'Lacivert', labelEn: 'Navy' },
  {
    id: 'turquoise',
    hex: '#14b8a6',
    isMonochrome: false,
    labelTr: 'Turkuaz',
    labelEn: 'Turquoise',
  },
  { id: 'purple', hex: '#9333ea', isMonochrome: false, labelTr: 'Mor', labelEn: 'Purple' },
  { id: 'lilac', hex: '#c8a2c8', isMonochrome: false, labelTr: 'Lila', labelEn: 'Lilac' },
  { id: 'pink', hex: '#ec4899', isMonochrome: false, labelTr: 'Pembe', labelEn: 'Pink' },
  { id: 'brown', hex: '#795548', isMonochrome: false, labelTr: 'Kahverengi', labelEn: 'Brown' },
  { id: 'beige', hex: '#d8c3a5', isMonochrome: false, labelTr: 'Bej', labelEn: 'Beige' },
  { id: 'cream', hex: '#fffdd0', isMonochrome: false, labelTr: 'Krem', labelEn: 'Cream' },
  { id: 'gold', hex: '#d4af37', isMonochrome: false, labelTr: 'Altın', labelEn: 'Gold' },
] as const;

export const GRADIENT_PRESETS: readonly GradientPreset[] = [
  // First 12 Core Gradients
  { id: 'ocean', from: '#3b82f6', to: '#14b8a6', stops: ['#3b82f6', '#14b8a6'], angle: 135 },
  { id: 'sunset', from: '#f97316', to: '#ec4899', stops: ['#f97316', '#ec4899'], angle: 135 },
  { id: 'aurora', from: '#22c55e', to: '#3b82f6', stops: ['#22c55e', '#3b82f6'], angle: 135 },
  { id: 'royal-violet', from: '#9333ea', to: '#ec4899', stops: ['#9333ea', '#ec4899'], angle: 135 },
  { id: 'gold-fire', from: '#facc15', to: '#ef4444', stops: ['#facc15', '#ef4444'], angle: 135 },
  { id: 'night-blue', from: '#172554', to: '#3b82f6', stops: ['#172554', '#3b82f6'], angle: 135 },
  {
    id: 'burgundy-gold',
    from: '#800020',
    to: '#d4af37',
    stops: ['#800020', '#d4af37'],
    angle: 135,
  },
  {
    id: 'silver-anthracite',
    from: '#808080',
    to: '#293133',
    stops: ['#808080', '#293133'],
    angle: 135,
  },
  {
    id: 'cobalt-purple',
    from: '#3b82f6',
    to: '#9333ea',
    stops: ['#3b82f6', '#9333ea'],
    angle: 135,
  },
  { id: 'emerald', from: '#14b8a6', to: '#22c55e', stops: ['#14b8a6', '#22c55e'], angle: 135 },
  { id: 'midnight', from: '#172554', to: '#14b8a6', stops: ['#172554', '#14b8a6'], angle: 135 },
  {
    id: 'graphite-gold',
    from: '#293133',
    to: '#d4af37',
    stops: ['#293133', '#d4af37'],
    angle: 135,
  },
  // 12 Extended Palette Gradients
  { id: 'crimson-rose', from: '#800020', to: '#ec4899', stops: ['#800020', '#ec4899'], angle: 135 },
  { id: 'amber-copper', from: '#795548', to: '#f97316', stops: ['#795548', '#f97316'], angle: 135 },
  { id: 'olive-sage', from: '#78866b', to: '#14b8a6', stops: ['#78866b', '#14b8a6'], angle: 135 },
  {
    id: 'lavender-dusk',
    from: '#9333ea',
    to: '#c8a2c8',
    stops: ['#9333ea', '#c8a2c8'],
    angle: 135,
  },
  {
    id: 'champagne-bronze',
    from: '#795548',
    to: '#d8c3a5',
    stops: ['#795548', '#d8c3a5'],
    angle: 135,
  },
  { id: 'ivory-gold', from: '#d4af37', to: '#fffdd0', stops: ['#d4af37', '#fffdd0'], angle: 135 },
  { id: 'forest-moss', from: '#293133', to: '#78866b', stops: ['#293133', '#78866b'], angle: 135 },
  {
    id: 'obsidian-crimson',
    from: '#000000',
    to: '#ef4444',
    stops: ['#000000', '#ef4444'],
    angle: 135,
  },
  { id: 'indigo-lilac', from: '#172554', to: '#c8a2c8', stops: ['#172554', '#c8a2c8'], angle: 135 },
  { id: 'blush-sand', from: '#ec4899', to: '#d8c3a5', stops: ['#ec4899', '#d8c3a5'], angle: 135 },
  { id: 'velvet-noir', from: '#172554', to: '#800020', stops: ['#172554', '#800020'], angle: 135 },
  {
    id: 'citrus-meadow',
    from: '#22c55e',
    to: '#facc15',
    stops: ['#22c55e', '#facc15'],
    angle: 135,
  },
] as const;

export const CATEGORY_COLORS: Array<{ hex: string; name: string }> = [
  { hex: '#dc2626', name: 'Kırmızı' },
  { hex: '#2563eb', name: 'Mavi' },
  { hex: '#eab308', name: 'Sarı' },
  { hex: '#16a34a', name: 'Yeşil' },
  { hex: '#ea580c', name: 'Turuncu' },
  { hex: '#7c3aed', name: 'Mor' },
  { hex: '#db2777', name: 'Pembe' },
  { hex: '#ffffff', name: 'Beyaz' },
];

export const ZOOM_PRESETS = [80, 90, 100, 110, 125, 150] as const;

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  obsidian: 'palette-black',
  slate: 'palette-gray',
  navy: 'palette-navy',
  blue: 'palette-blue',
  cyan: 'palette-turquoise',
  indigo: 'palette-navy',
  purple: 'palette-purple',
  pink: 'palette-pink',
  red: 'palette-red',
  orange: 'palette-orange',
  yellow: 'palette-yellow',
  emerald: 'palette-green',
  grass: 'palette-green',
  lime: 'palette-khaki',
};

const PRESET_BY_ID = new Map<ColorThemePresetId, ColorThemePreset>(
  COLOR_THEME_PRESETS.map((p) => [p.id, p]),
);

export function getColorPreset(id: string | undefined): ColorThemePreset {
  if (id) {
    const clean = (id.startsWith('palette-') ? id.slice(8) : id) as ColorThemePresetId;
    const found = PRESET_BY_ID.get(clean);
    if (found) return found;
  }
  return (
    COLOR_THEME_PRESETS[0] ?? {
      id: 'black',
      hex: '#000000',
      isMonochrome: true,
      labelTr: 'Siyah',
      labelEn: 'Black',
    }
  );
}

export function isValidColorPresetId(id: unknown): id is ColorThemePresetId {
  return typeof id === 'string' && PRESET_BY_ID.has(id as ColorThemePresetId);
}

export function normalizeThemeId(raw: unknown): ThemeId {
  if (typeof raw !== 'string') return 'palette-black';
  const trimmed = raw.trim();
  const mappedLegacy = LEGACY_THEME_MAP[trimmed];
  if (mappedLegacy) return mappedLegacy;
  if (
    trimmed === 'match-icon' ||
    trimmed === 'gradient' ||
    trimmed === 'backdrop-acrylic' ||
    trimmed === 'backdrop-mica' ||
    trimmed === 'custom' ||
    trimmed === 'auto'
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('palette-') && isValidColorPresetId(trimmed.slice(8))) {
    return trimmed as ThemeId;
  }
  if (isValidColorPresetId(trimmed)) {
    return `palette-${trimmed}`;
  }
  return 'palette-black';
}

export function isValidThemeId(id: unknown): id is ThemeId {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (trimmed in LEGACY_THEME_MAP) return true;
  if (
    trimmed === 'match-icon' ||
    trimmed === 'gradient' ||
    trimmed === 'backdrop-acrylic' ||
    trimmed === 'backdrop-mica' ||
    trimmed === 'custom' ||
    trimmed === 'auto'
  ) {
    return true;
  }
  return trimmed.startsWith('palette-') && isValidColorPresetId(trimmed.slice(8));
}

export function isValidAppIconMode(mode: unknown): mode is AppIconMode {
  return mode === 'match-theme' || mode === 'preset' || mode === 'gradient' || mode === 'custom';
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = String(value || '').trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
    return withHash.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function sanitizeGradientSpec(raw?: Partial<GradientSpec> | null): GradientSpec {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_GRADIENT, stops: [...(DEFAULT_GRADIENT.stops ?? ['#3b82f6', '#14b8a6'])] };
  }
  const rawStops = Array.isArray(raw.stops)
    ? raw.stops.map((s) => normalizeHexColor(String(s))).filter((s): s is string => Boolean(s))
    : [];
  const from = normalizeHexColor(String(raw.from ?? '')) ?? rawStops[0] ?? DEFAULT_GRADIENT.from;
  const to =
    normalizeHexColor(String(raw.to ?? '')) ?? rawStops[rawStops.length - 1] ?? DEFAULT_GRADIENT.to;
  const stops = rawStops.length >= 2 ? rawStops.slice(0, MAX_GRADIENT_STOPS) : [from, to];
  const angleNum = Number(raw.angle);
  const angle = (GRADIENT_ANGLES as readonly number[]).includes(angleNum)
    ? (angleNum as GradientAngle)
    : 135;
  return {
    from: stops[0] ?? DEFAULT_GRADIENT.from,
    to: stops[stops.length - 1] ?? DEFAULT_GRADIENT.to,
    stops,
    angle,
  };
}

export function getGradientStops(spec?: GradientSpec | null): string[] {
  const clean = sanitizeGradientSpec(spec);
  return clean.stops && clean.stops.length >= 2 ? clean.stops : [clean.from, clean.to];
}

export function gradientToCss(spec?: GradientSpec | null): string {
  const clean = sanitizeGradientSpec(spec);
  const stops = getGradientStops(clean);
  return `linear-gradient(${clean.angle ?? 135}deg, ${stops.join(', ')})`;
}

export function formatGradientLabel(spec?: GradientSpec | null): string {
  const stops = getGradientStops(spec);
  return stops.map((s) => s.toUpperCase()).join(' -> ');
}

export function getNextZoomPreset(current: number): number {
  for (const preset of ZOOM_PRESETS) {
    if (preset > current) return preset;
  }
  return ZOOM_PRESETS[ZOOM_PRESETS.length - 1] ?? 150;
}

export function getPrevZoomPreset(current: number): number {
  for (let i = ZOOM_PRESETS.length - 1; i >= 0; i -= 1) {
    const preset = ZOOM_PRESETS[i];
    if (preset !== undefined && preset < current) return preset;
  }
  return ZOOM_PRESETS[0];
}

export function clampZoomPercent(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 100;
  let closest: number = ZOOM_PRESETS[2];
  let bestDiff = Infinity;
  for (const preset of ZOOM_PRESETS) {
    const diff = Math.abs(preset - num);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = preset;
    }
  }
  return closest;
}

// ============================================================================
// Color Math & WCAG 2.2 AA Contrast Engine (Spec Section 4)
// ============================================================================

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (normalizeHexColor(hex) ?? '#3b82f6').slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return { h, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function computeContrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const w = Math.max(0, Math.min(1, weightA));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(a.r * w + b.r * (1 - w), a.g * w + b.g * (1 - w), a.b * w + b.b * (1 - w));
}

export function isNeutralHex(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return true;
  // Use channel spread alongside HSV saturation so soft light pastels (e.g. #fef2f2, #e0f2fe)
  // are recognized as colored tints instead of collapsing into pure monochrome white.
  if (max - min >= 8) return false;
  const s = ((max - min) / max) * 100;
  return s < 10;
}

function isNearExtremeMonochrome(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  if (Math.max(r, g, b) - Math.min(r, g, b) > 6) return false;
  const lum = relativeLuminance(hex);
  return lum < 0.015 || lum > 0.985;
}

export function sanitizeButtonTextColorMode(raw: unknown): ButtonTextColorMode {
  return raw === 'white' || raw === 'black' || raw === 'custom' ? raw : 'auto';
}

export function resolveButtonTextColor(
  mode: ButtonTextColorMode | undefined,
  customHex: string | undefined,
  autoFg: string,
): string {
  const cleanMode = sanitizeButtonTextColorMode(mode);
  if (cleanMode === 'white') return '#ffffff';
  if (cleanMode === 'black') return '#000000';
  if (cleanMode === 'custom') {
    return normalizeHexColor(customHex ?? '') ?? autoFg;
  }
  return autoFg;
}

export interface ButtonTextContrastInfo {
  ratio: number;
  isLowContrast: boolean;
  isCritical: boolean;
}

export function computeButtonTextContrastInfo(
  resolved: Pick<ResolvedTheme, 'accent' | 'accentFg' | 'isGradient' | 'ctaStops'>,
): ButtonTextContrastInfo {
  const samples =
    resolved.isGradient && resolved.ctaStops && resolved.ctaStops.length >= 2
      ? [resolved.accent, ...resolved.ctaStops]
      : [resolved.accent];
  let minRatio = Infinity;
  for (const bg of samples) {
    minRatio = Math.min(minRatio, computeContrastRatio(bg, resolved.accentFg));
  }
  const safeRatio = Number.isFinite(minRatio) ? Math.round(minRatio * 10) / 10 : 1;
  return {
    ratio: safeRatio,
    isLowContrast: safeRatio < 4.5,
    isCritical: safeRatio < 3.0,
  };
}

export function computeIconBorderColor(bgHex: string): string {
  const lum = relativeLuminance(bgHex);
  if (lum < 0.06) return '#3f3f46';
  if (lum > 0.72) return '#d4d4d8';
  return 'transparent';
}

function apcaRelativeY(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const f = (c: number) => (c / 255) ** 2.4;
  const y = 0.2126729 * f(r) + 0.7151522 * f(g) + 0.072175 * f(b);
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: exact APCA W3 0.0.98G-4g blkClmp exponent (1.414)
  return y < 0.022 ? y + (0.022 - y) ** 1.414 : y;
}

/**
 * APCA W3 0.0.98G-4g perceptual lightness contrast (Lc).
 * Accurately models human polarity perception on saturated mid-tones (gray, red, blue, orange, pink, khaki)
 * where legacy WCAG 2.1 midpoint luminance incorrectly favors dark ink over crisp white text.
 */
export function computeApcaLc(textHex: string, bgHex: string): number {
  const yTxt = apcaRelativeY(textHex);
  const yBg = apcaRelativeY(bgHex);
  if (Math.abs(yBg - yTxt) < 0.0005) return 0;
  if (yBg > yTxt) {
    const sapc = (yBg ** 0.56 - yTxt ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  const sapc = (yBg ** 0.65 - yTxt ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

export function getContrastingForeground(hex: string): string {
  const lcWhite = Math.abs(computeApcaLc('#ffffff', hex));
  const lcDark = Math.abs(computeApcaLc('#09090b', hex));
  return lcWhite >= lcDark ? '#ffffff' : '#09090b';
}

export function averageHexStops(stops: readonly string[]): string {
  if (stops.length === 0) return DEFAULT_GRADIENT.from;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const s of stops) {
    const rgb = hexToRgb(s);
    r += rgb.r;
    g += rgb.g;
    b += rgb.b;
  }
  return rgbToHex(r / stops.length, g / stops.length, b / stops.length);
}

export function isOceanGradientSpec(spec: GradientSpec): boolean {
  const stops = getGradientStops(spec);
  return (
    stops.length === 2 &&
    ((stops[0] === '#3b82f6' && stops[1] === '#14b8a6') ||
      (stops[0] === '#14b8a6' && stops[1] === '#3b82f6'))
  );
}

export function pickGradientFgColor(spec: GradientSpec): '#ffffff' | '#09090b' {
  if (isOceanGradientSpec(spec)) return '#ffffff';
  const stops = getGradientStops(spec);
  let minWhiteLc = Infinity;
  let minDarkLc = Infinity;
  for (const s of stops) {
    minWhiteLc = Math.min(minWhiteLc, Math.abs(computeApcaLc('#ffffff', s)));
    minDarkLc = Math.min(minDarkLc, Math.abs(computeApcaLc('#09090b', s)));
  }
  return minWhiteLc >= minDarkLc ? '#ffffff' : '#09090b';
}

function adjustColorForFgContrast(
  baseHex: string,
  fgHex: '#ffffff' | '#09090b',
  minFgContrast = 4.55,
  referenceCanvas?: string,
  minCanvasContrast = 2.0,
): string {
  if (
    computeContrastRatio(baseHex, fgHex) >= minFgContrast &&
    (!referenceCanvas || computeContrastRatio(baseHex, referenceCanvas) >= minCanvasContrast)
  ) {
    return baseHex;
  }
  const { r, g, b } = hexToRgb(baseHex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const stepDir = fgHex === '#ffffff' ? -1 : 1;
  // Slightly keep saturation vivid when deepening so reds/blues/oranges stay crisp instead of dulling
  const targetS = s <= 0.02 ? 0 : Math.min(0.92, s);
  let best = baseHex;
  for (let step = 1; step <= 26; step += 1) {
    const nextL = Math.max(0.06, Math.min(0.94, l + stepDir * step * 0.025));
    const candidate = hslToHex(h, targetS, nextL);
    best = candidate;
    if (
      computeContrastRatio(candidate, fgHex) >= minFgContrast &&
      (!referenceCanvas || computeContrastRatio(candidate, referenceCanvas) >= minCanvasContrast)
    ) {
      return candidate;
    }
  }
  return best;
}

export function ensureAccessibleAccent(
  baseHex: string,
  mode: EffectiveThemeMode,
  referenceLightSurface?: string,
): { accent: string; accentFg: string; accentHover: string } {
  const norm = normalizeHexColor(baseHex) ?? '#3b82f6';
  const lum = relativeLuminance(norm);
  const neutral = isNeutralHex(norm);

  if (mode === 'dark' && lum < 0.025 && neutral) {
    return { accent: '#fafafa', accentFg: '#09090b', accentHover: '#ffffff' };
  }
  if (mode === 'light' && lum > 0.9 && neutral) {
    return { accent: '#18181b', accentFg: '#ffffff', accentHover: '#09090b' };
  }

  let accent = norm;
  if (mode === 'dark' && computeContrastRatio(accent, '#0b0a0c') < 2.2) {
    accent = mixHex(norm, '#ffffff', 0.68);
  }
  const lightCanvasRef = referenceLightSurface ?? '#ffffff';
  if (
    mode === 'light' &&
    (computeContrastRatio(accent, '#ffffff') < 1.38 ||
      computeContrastRatio(accent, lightCanvasRef) < 1.35)
  ) {
    // Deepen very pale/pastel or mid-light colors (including #cccccc) along their own hue
    // so light-mode CTA buttons stay clearly distinct from luminance-adaptive pastel canvases
    // without distorting vibrant mid-light presets (yellow, beige, lilac, gold).
    const { r, g, b } = hexToRgb(norm);
    const { h, s, l } = rgbToHsl(r, g, b);
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const boostedS = chroma <= 6 ? 0 : Math.min(0.76, Math.max(s * 0.9, 0.46));
    let targetL = Math.min(l, 0.62);
    for (let step = 0; step < 12; step += 1) {
      const candidate = hslToHex(h, boostedS, targetL);
      if (
        computeContrastRatio(candidate, '#ffffff') >= 2.0 &&
        computeContrastRatio(candidate, lightCanvasRef) >= 1.8 &&
        Math.max(
          computeContrastRatio(candidate, '#ffffff'),
          computeContrastRatio(candidate, '#09090b'),
        ) >= 4.5
      ) {
        accent = candidate;
        break;
      }
      targetL -= 0.035;
    }
  }

  // Pick perceptually optimal button ink via APCA, then gently align button surface
  // along its own hue so it simultaneously passes APCA AND WCAG 2.1 AA >= 4.5:1.
  let accentFg = getContrastingForeground(accent) as '#ffffff' | '#09090b';
  const canvasRef = mode === 'dark' ? '#0b0a0c' : lightCanvasRef;
  if (computeContrastRatio(accent, accentFg) < 4.5) {
    const tuned = adjustColorForFgContrast(accent, accentFg, 4.55, canvasRef, 2.0);
    if (
      computeContrastRatio(tuned, accentFg) >= 4.5 &&
      computeContrastRatio(tuned, canvasRef) >= 1.9
    ) {
      accent = tuned;
    } else {
      // Fallback: if chosen polarity cannot simultaneously separate from canvas (e.g. near-black dark mode),
      // switch to opposite polarity and verify >= 4.5:1.
      accentFg = accentFg === '#ffffff' ? '#09090b' : '#ffffff';
      accent = adjustColorForFgContrast(accent, accentFg, 4.55, canvasRef, 2.0);
    }
  }

  const accentHover =
    mode === 'dark' ? mixHex(accent, '#ffffff', 0.86) : mixHex(accent, '#000000', 0.84);
  return { accent, accentFg, accentHover };
}

export function computeAccessibleAccentText(
  accent: string,
  surfaces: readonly string[],
  mode: EffectiveThemeMode,
  fallbackText: string,
): string {
  const target = mode === 'dark' ? '#ffffff' : '#000000';
  const passesAll = (candidate: string) =>
    surfaces.every((s) => computeContrastRatio(candidate, s) >= 4.6);

  if (passesAll(accent)) return accent;
  for (let step = 1; step <= 12; step += 1) {
    const weightAccent = 1 - step / 13;
    const candidate = mixHex(accent, target, weightAccent);
    if (passesAll(candidate)) return candidate;
  }
  return fallbackText;
}

export function buildTintedPaletteTheme(
  baseHex: string,
  mode: EffectiveThemeMode,
  options?: { isMonochrome?: boolean; id?: string },
): ResolvedTheme {
  const norm = normalizeHexColor(baseHex) ?? '#000000';
  const mono =
    options?.isMonochrome ??
    (mode === 'light' ? isNearExtremeMonochrome(norm) : isNeutralHex(norm));

  let bg: string;
  let surface: string;
  let surfaceMuted: string;
  let surfaceHover: string;
  let border: string;
  let borderStrong: string;
  let accentSoft: string;
  let text: string;
  let textSecondary: string;
  let textMuted: string;

  if (mode === 'dark') {
    if (mono) {
      bg = '#000000';
      surface = '#0a0a0c';
      surfaceMuted = '#141417';
      surfaceHover = '#1c1c21';
      border = '#27272a';
      borderStrong = '#3f3f46';
      accentSoft = '#27272a';
      text = '#fafafa';
      textSecondary = '#d4d4d8';
      textMuted = '#a1a1aa';
    } else {
      // Scale dark surface tint slightly down for high-luminance hues (cream, yellow, pastel pink)
      // so surfaceMuted never lifts too bright and textMuted stays >= 4.5:1 across every color.
      const baseLum = relativeLuminance(norm);
      const tintScale = baseLum > 0.55 ? 0.62 : baseLum > 0.35 ? 0.82 : 1;
      accentSoft = mixHex(norm, '#121012', 0.28 * tintScale);
      bg = mixHex(norm, '#0b0a0c', 0.12 * tintScale);
      surface = mixHex(norm, '#111013', 0.15 * tintScale);
      surfaceMuted = mixHex(norm, '#1a181c', 0.2 * tintScale);
      surfaceHover = mixHex(norm, '#242228', 0.24 * tintScale);
      border = mixHex(norm, '#29262c', 0.28 * tintScale);
      borderStrong = mixHex(norm, '#3c3840', 0.34 * tintScale);
      text = mixHex(norm, '#fafafa', 0.04);
      textSecondary = mixHex(norm, '#d4d4dc', 0.1);
      textMuted = mixHex(norm, '#a1a1aa', 0.16);
      if (computeContrastRatio(textMuted, surfaceMuted) < 4.6) {
        textMuted = computeAccessibleAccentText(
          textMuted,
          [bg, surface, surfaceMuted],
          'dark',
          '#d4d4dc',
        );
      }
    }
  } else if (mono && options?.id !== 'palette-gray') {
    bg = '#ffffff';
    surface = '#f8fafc';
    surfaceMuted = '#f1f5f9';
    surfaceHover = '#e8edf3';
    border = '#e4e4e7';
    borderStrong = '#d4d4d8';
    accentSoft = '#f4f4f5';
    text = '#09090b';
    textSecondary = '#3f3f46';
    textMuted = '#52525b';
  } else {
    // Luminance-adaptive Light Mode surface engine:
    // - Vivid/deep colors produce a refined soft tinted canvas & layered cards (never stark #ffffff)
    // - Custom light/pastel colors (e.g. #fef2f2, #fce7f3, #e0f2fe, #dcfce7, #fffdd0, #e5e5e5)
    //   honor the chosen light hue directly on the canvas while stepping cards/borders smoothly deeper.
    const { r, g, b } = hexToRgb(norm);
    const { h, s, l } = rgbToHsl(r, g, b);
    const isAchromatic = s <= 0.02;

    let bgL: number;
    let bgS: number;
    if (l >= 0.78) {
      bgL = Math.max(0.89, Math.min(0.974, l));
      bgS = isAchromatic ? 0 : Math.min(s, 0.92);
    } else {
      const blend = Math.max(0, Math.min(1, (l - 0.45) / 0.33));
      bgL = 0.968 - blend * 0.022;
      bgS = isAchromatic ? 0 : Math.min(s, 0.78);
    }

    const surfL = Math.max(0.84, bgL - 0.026);
    const mutedL = Math.max(0.8, bgL - 0.054);
    const hoverL = Math.max(0.76, bgL - 0.082);
    const softL = Math.max(0.79, bgL - 0.088);
    const borderL = Math.max(0.72, bgL - 0.135);
    const borderStrongL = Math.max(0.62, bgL - 0.23);

    const surfS = isAchromatic ? 0 : Math.min(1, bgS * 0.96);
    const borderS = isAchromatic ? 0 : Math.min(0.45, Math.max(s * 0.46, 0.06));
    const softS = isAchromatic ? 0 : Math.min(0.82, Math.max(s * 0.72, 0.08));

    bg = hslToHex(h, bgS, bgL);
    surface = hslToHex(h, surfS, surfL);
    surfaceMuted = hslToHex(h, surfS, mutedL);
    surfaceHover = hslToHex(h, surfS, hoverL);
    accentSoft = hslToHex(h, softS, softL);
    border = hslToHex(h, borderS, borderL);
    borderStrong = hslToHex(h, isAchromatic ? 0 : Math.min(0.52, borderS * 1.18), borderStrongL);

    // Harmoniously tinted dark ink that stays >= 12:1 (primary) and >= 5.5:1 (muted) on every pastel canvas
    const inkAnchor = hslToHex(h, isAchromatic ? 0 : Math.min(s, 0.35), 0.16);
    text = mixHex(inkAnchor, '#0f172a', 0.14);
    textSecondary = mixHex(inkAnchor, '#334155', 0.14);
    textMuted = mixHex(inkAnchor, '#475569', 0.14);
  }

  const { accent, accentFg, accentHover } = ensureAccessibleAccent(
    norm,
    mode,
    mode === 'light' ? surface : undefined,
  );
  const accentRgb = hexToRgb(accent);

  const accentText = computeAccessibleAccentText(
    accent,
    [bg, surface, surfaceMuted, accentSoft],
    mode,
    text,
  );
  const accentRing = `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${mode === 'dark' ? '0.32' : '0.26'})`;

  return {
    id: options?.id ?? 'custom',
    mode,
    isGradient: false,
    bg,
    surface,
    surfaceMuted,
    surfaceHover,
    border,
    borderStrong,
    text,
    textSecondary,
    textMuted,
    accent,
    accentHover,
    accentFg,
    accentFgAuto: accentFg,
    accentSoft,
    accentRing,
    accentText,
    accentGradient: `linear-gradient(135deg, ${accent}, ${accentHover})`,
    bgGradient: 'none',
    surfaceGradient: 'none',
    displayHex: norm.toUpperCase(),
  };
}

export function buildGradientTheme(
  rawSpec: GradientSpec,
  mode: EffectiveThemeMode,
  id = 'gradient',
): ResolvedTheme {
  const spec = sanitizeGradientSpec(rawSpec);
  const stops = getGradientStops(spec);
  const angle = spec.angle ?? 135;
  const midHex = averageHexStops(stops);
  const base = buildTintedPaletteTheme(midHex, mode, { isMonochrome: false, id });

  const isOcean = isOceanGradientSpec(spec);
  const accentFg = pickGradientFgColor(spec);
  const contrastTarget = accentFg === '#ffffff' ? '#000000' : '#ffffff';
  const weights = [0.88, 0.84, 0.8, 0.75, 0.72, 0.65, 0.55, 0.45, 0.35, 0.2];

  // Ensure solid accent button background satisfies >= 4.5:1 against APCA-optimal accentFg
  // while remaining clearly visible (>= 2.2:1) against dark canvases (e.g. velvet-noir).
  let accent = isOcean ? midHex : base.accent;
  const gradCanvasRef = mode === 'dark' ? '#0b0a0c' : undefined;
  if (
    computeContrastRatio(accent, accentFg) < 4.5 ||
    (gradCanvasRef && computeContrastRatio(accent, gradCanvasRef) < 2.2)
  ) {
    accent = adjustColorForFgContrast(accent, accentFg, 4.55, gradCanvasRef, 2.2);
    if (computeContrastRatio(accent, accentFg) < 4.5) {
      for (const w of weights) {
        const candidate = mixHex(accent, contrastTarget, w);
        if (computeContrastRatio(candidate, accentFg) >= 4.5) {
          accent = candidate;
          break;
        }
      }
    }
  }
  const accentHover =
    mode === 'dark' ? mixHex(accent, '#ffffff', 0.86) : mixHex(accent, '#000000', 0.84);

  // Canonical Spec 4.4 #2: every CTA stop passes >= 4.5:1 against accentFg while preserving vivid gradient hues
  const ctaStops = stops.map((stop) => {
    if (computeContrastRatio(stop, accentFg) >= 4.5) return stop;
    const tuned = adjustColorForFgContrast(stop, accentFg, 4.55);
    if (computeContrastRatio(tuned, accentFg) >= 4.5) return tuned;
    for (const w of weights) {
      const candidate = mixHex(stop, contrastTarget, w);
      if (computeContrastRatio(candidate, accentFg) >= 4.5) return candidate;
    }
    return accent;
  });

  let bgStops: string[];
  let surfStops: string[];
  let border: string;
  let borderStrong: string;
  let text: string;
  let textSecondary: string;
  let textMuted: string;

  if (mode === 'dark') {
    // Canonical Spec 4.4 #3 immutable weights + Spec 9.3 translucent borders
    const darkWeight = (hex: string) => {
      const lum = relativeLuminance(hex);
      return lum < 0.18 ? 0.44 : lum < 0.45 ? 0.27 : 0.19;
    };
    bgStops = stops.map((s) => mixHex(s, '#07080a', darkWeight(s)));
    surfStops = stops.map((s) => mixHex(s, '#0c0e13', darkWeight(s) * 0.94));
    border = 'rgba(255, 255, 255, 0.11)';
    borderStrong = 'rgba(255, 255, 255, 0.16)';
    text = '#fafafa';
    textSecondary = '#e4e4ec';
    textMuted = '#c8c8d2';
  } else {
    // Canonical Spec 4.4 #4 weights + pastel high-luminance preservation so custom light gradients stay vivid
    const lightWeight = (hex: string) => {
      const lum = relativeLuminance(hex);
      if (lum >= 0.72) return 0.76;
      if (lum >= 0.56) return 0.5;
      return lum < 0.12 ? 0.16 : lum < 0.45 ? 0.24 : 0.32;
    };
    bgStops = stops.map((s) => mixHex(s, '#ffffff', lightWeight(s)));
    surfStops = stops.map((s) => mixHex(s, '#ffffff', lightWeight(s) * 0.88));
    border = 'rgba(0, 0, 0, 0.10)';
    borderStrong = 'rgba(0, 0, 0, 0.16)';
    text = '#0f172a';
    textSecondary = '#1e293b';
    textMuted = '#334155';
  }

  const accentText = computeAccessibleAccentText(
    accent,
    [...bgStops, ...surfStops, base.surfaceMuted, base.accentSoft],
    mode,
    text,
  );

  return {
    ...base,
    id,
    isGradient: true,
    border,
    borderStrong,
    accent,
    accentHover,
    accentFg,
    accentFgAuto: accentFg,
    text,
    textSecondary,
    textMuted,
    accentText,
    accentGradient: `linear-gradient(${angle}deg, ${ctaStops.join(', ')})`,
    ctaStops,
    bgGradient: `linear-gradient(${angle}deg, ${bgStops.join(', ')})`,
    bgStops,
    surfaceGradient: `linear-gradient(${angle}deg, ${surfStops.join(', ')})`,
    displayHex: formatGradientLabel(spec),
    gradientSpec: spec,
  };
}

export function resolveEffectiveThemeMode(mode: ThemeMode): EffectiveThemeMode {
  if (mode === 'dark' || mode === 'light') return mode;
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export function sanitizeWindowBackdrop(raw: unknown): WindowBackdropKind {
  return raw === 'acrylic' || raw === 'mica' ? raw : 'none';
}

export function resolveTheme(params: {
  themeId: ThemeId;
  themeMode: ThemeMode;
  windowBackdrop?: WindowBackdropKind;
  customThemeColor?: string;
  themeGradient?: GradientSpec;
  buttonTextColorMode?: ButtonTextColorMode;
  customButtonTextColor?: string;
  appIcon?: AppIconConfig;
}): ResolvedTheme {
  const mode = resolveEffectiveThemeMode(params.themeMode);
  const tid = normalizeThemeId(params.themeId);
  const explicitBackdrop = sanitizeWindowBackdrop(params.windowBackdrop);

  let resolved: ResolvedTheme;
  let effectiveBackdrop: WindowBackdropKind = explicitBackdrop;

  if (tid === 'backdrop-acrylic' || tid === 'backdrop-mica') {
    effectiveBackdrop =
      explicitBackdrop !== 'none'
        ? explicitBackdrop
        : tid === 'backdrop-acrylic'
          ? 'acrylic'
          : 'mica';
    resolved = buildTintedPaletteTheme('#000000', mode, {
      isMonochrome: true,
      id: 'palette-black',
    });
  } else if (tid === 'gradient') {
    resolved = buildGradientTheme(params.themeGradient ?? DEFAULT_GRADIENT, mode, 'gradient');
  } else if (tid === 'custom') {
    resolved = buildTintedPaletteTheme(params.customThemeColor ?? '#1d4ed8', mode, {
      id: 'custom',
    });
  } else if (tid === 'match-icon' && params.appIcon) {
    const ic = params.appIcon;
    if (ic.mode === 'gradient') {
      resolved = buildGradientTheme(ic.gradient ?? DEFAULT_GRADIENT, mode, 'match-icon');
    } else if (ic.mode === 'custom') {
      resolved = buildTintedPaletteTheme(ic.customHex ?? '#ad4040', mode, { id: 'match-icon' });
    } else if (ic.mode === 'preset') {
      const preset = getColorPreset(ic.presetId);
      resolved = buildTintedPaletteTheme(preset.hex, mode, {
        isMonochrome: preset.isMonochrome,
        id: 'match-icon',
      });
    } else {
      const preset = getColorPreset('black');
      resolved = buildTintedPaletteTheme(preset.hex, mode, {
        isMonochrome: preset.isMonochrome,
        id: `palette-${preset.id}`,
      });
    }
  } else if (tid === 'auto') {
    resolved = buildTintedPaletteTheme('#000000', mode, { isMonochrome: true, id: 'auto' });
  } else {
    const preset = getColorPreset(tid);
    resolved = buildTintedPaletteTheme(preset.hex, mode, {
      isMonochrome: preset.isMonochrome,
      id: `palette-${preset.id}`,
    });
  }

  const autoAccentFg = resolved.accentFgAuto ?? resolved.accentFg;
  const effectiveAccentFg = resolveButtonTextColor(
    params.buttonTextColorMode,
    params.customButtonTextColor,
    autoAccentFg,
  );

  if (effectiveBackdrop === 'none') {
    return {
      ...resolved,
      accentFg: effectiveAccentFg,
      accentFgAuto: autoAccentFg,
      backdrop: 'none',
    };
  }

  // Windows Acrylic / Mica glass mode: keep EVERY structural surface strictly neutral
  // (pure glass with zero theme-color background wash) so the selected color or gradient
  // styles ONLY accents (buttons, active selections, focus rings, toggles, badges, icons).
  // Opaque mode (effectiveBackdrop === 'none') above remains 100% untouched.
  const neutral = buildTintedPaletteTheme('#000000', mode, {
    isMonochrome: true,
    id: 'neutral',
  });
  const isNeutralAccent = resolved.id === 'palette-black' || resolved.id === 'auto';
  const glassAccentSoft = isNeutralAccent
    ? neutral.accentSoft
    : mode === 'dark'
      ? mixHex(resolved.accent, '#14151a', 0.24)
      : mixHex(resolved.accent, '#ffffff', 0.14);
  const glassAccentText = computeAccessibleAccentText(
    resolved.accent,
    [neutral.bg, neutral.surface, glassAccentSoft, mode === 'dark' ? '#1c1e26' : '#f1f5f9'],
    mode,
    neutral.text,
  );

  return {
    ...resolved,
    accentFg: effectiveAccentFg,
    accentFgAuto: autoAccentFg,
    bg: neutral.bg,
    surface: neutral.surface,
    surfaceMuted: neutral.surfaceMuted,
    surfaceHover: neutral.surfaceHover,
    border: neutral.border,
    borderStrong: neutral.borderStrong,
    text: neutral.text,
    textSecondary: neutral.textSecondary,
    textMuted: neutral.textMuted,
    accentSoft: glassAccentSoft,
    accentText: glassAccentText,
    bgGradient: 'none',
    surfaceGradient: 'none',
    backdrop: effectiveBackdrop,
  };
}

// ============================================================================
// App Icon Resolver, SVG Gradient Math & Live Favicon Pub/Sub (Spec 4.6)
// ============================================================================

export function gradientAngleToSvgCoords(angleDeg = 135): {
  x1: string;
  y1: string;
  x2: string;
  y2: string;
} {
  const rad = ((((angleDeg - 90) % 360) + 360) % 360) * (Math.PI / 180);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const fmt = (v: number) => `${Math.round(v * 100) / 100}%`;
  return {
    x1: fmt(50 - cos * 50),
    y1: fmt(50 - sin * 50),
    x2: fmt(50 + cos * 50),
    y2: fmt(50 + sin * 50),
  };
}

export function resolveBareBrandStroke(
  rawHex: string,
  isDark: boolean,
  headerBg?: string | null,
): string {
  const norm = normalizeHexColor(rawHex);
  if (!norm) return 'currentColor';
  if ((isDark && (norm === '#000000' || norm === '#09090b')) || (!isDark && norm === '#ffffff')) {
    return 'currentColor';
  }
  const refSurface =
    (headerBg ? normalizeHexColor(headerBg) : null) ?? (isDark ? '#12161f' : '#f8fafc');
  if (computeContrastRatio(norm, refSurface) >= 3.2) {
    return norm;
  }
  const target = isDark ? '#ffffff' : '#09090b';
  for (let step = 0.15; step <= 0.92; step += 0.08) {
    const candidate = mixHex(target, norm, step);
    if (computeContrastRatio(candidate, refSurface) >= 3.6) {
      return candidate;
    }
  }
  return 'currentColor';
}

export function resolveBareBrandGradientStops(
  stops: readonly string[],
  isDark: boolean,
  headerBg?: string | null,
): string[] {
  const fallback = isDark ? '#fafafa' : '#09090b';
  return stops.map((stop) => {
    const adjusted = resolveBareBrandStroke(stop, isDark, headerBg);
    return adjusted === 'currentColor' ? fallback : adjusted;
  });
}

export function resolveAppIcon(
  appIcon: AppIconConfig,
  activeTheme: ResolvedTheme,
): ResolvedAppIcon {
  if (appIcon.mode === 'gradient') {
    const grad = sanitizeGradientSpec(appIcon.gradient);
    const mid = averageHexStops(getGradientStops(grad));
    return {
      bg: mid,
      fg: pickGradientFgColor(grad),
      border: computeIconBorderColor(mid),
      displayHex: formatGradientLabel(grad),
      gradient: grad,
    };
  }
  if (appIcon.mode === 'preset') {
    const preset = getColorPreset(appIcon.presetId);
    const bg = preset.hex;
    return {
      bg,
      fg: getContrastingForeground(bg),
      border: computeIconBorderColor(bg),
      displayHex: bg.toUpperCase(),
      gradient: null,
    };
  }
  if (appIcon.mode === 'custom') {
    const bg = normalizeHexColor(appIcon.customHex) ?? '#ad4040';
    return {
      bg,
      fg: getContrastingForeground(bg),
      border: computeIconBorderColor(bg),
      displayHex: bg.toUpperCase(),
      gradient: null,
    };
  }
  // mode === 'match-theme'
  if (activeTheme.isGradient && activeTheme.gradientSpec) {
    const grad = sanitizeGradientSpec(activeTheme.gradientSpec);
    const mid = averageHexStops(getGradientStops(grad));
    return {
      bg: mid,
      fg: pickGradientFgColor(grad),
      border: computeIconBorderColor(mid),
      displayHex: formatGradientLabel(grad),
      gradient: grad,
    };
  }
  if (activeTheme.id === 'palette-black' || activeTheme.id === 'auto') {
    if (activeTheme.mode === 'dark') {
      return {
        bg: '#fafafa',
        fg: '#09090b',
        border: 'transparent',
        displayHex: '#FAFAFA',
        gradient: null,
      };
    }
    return {
      bg: '#000000',
      fg: '#ffffff',
      border: 'transparent',
      displayHex: '#000000',
      gradient: null,
    };
  }
  const bg = normalizeHexColor(activeTheme.displayHex) ?? activeTheme.accent;
  return {
    bg,
    fg: getContrastingForeground(bg),
    border: computeIconBorderColor(bg),
    displayHex: bg.toUpperCase(),
    gradient: null,
  };
}

let currentDocumentAppIcon: ResolvedAppIcon = {
  bg: '#000000',
  fg: '#ffffff',
  border: '#3f3f46',
  displayHex: '#000000',
  gradient: null,
};

const iconListeners = new Set<() => void>();

export function getDocumentAppIcon(): ResolvedAppIcon {
  return currentDocumentAppIcon;
}

export function subscribeDocumentAppIcon(listener: () => void): () => void {
  iconListeners.add(listener);
  return () => {
    iconListeners.delete(listener);
  };
}

export function buildAppIconSvgMarkup(icon: ResolvedAppIcon, gradientId = 'ag-fav-grad'): string {
  const stops = icon.gradient ? getGradientStops(icon.gradient) : null;
  const coords = icon.gradient ? gradientAngleToSvgCoords(icon.gradient.angle ?? 135) : null;
  const defs =
    stops && coords
      ? `<defs><linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${coords.x1}" y1="${coords.y1}" x2="${coords.x2}" y2="${coords.y2}">${stops
          .map((color, idx) => {
            const offset = stops.length === 1 ? 0 : Math.round((idx / (stops.length - 1)) * 100);
            return `<stop offset="${offset}%" stop-color="${color}"/>`;
          })
          .join('')}</linearGradient></defs>`
      : '';
  const fillAttr = stops ? `url(#${gradientId})` : icon.bg;
  const strokeAttr =
    icon.border && icon.border !== 'transparent' ? ` stroke="${icon.border}" stroke-width="2"` : '';
  const emblemMarkup = BRAND_EMBLEM_PATHS_512.map((d) => `<path d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}<rect x="4" y="4" width="56" height="56" rx="14" fill="${fillAttr}"${strokeAttr}/><g transform="translate(1.792 1.792) scale(0.118)" fill="${icon.fg}">${emblemMarkup}</g></svg>`;
}

export function applyAppIconToDocument(icon: ResolvedAppIcon): void {
  currentDocumentAppIcon = icon;
  for (const listener of iconListeners) {
    listener();
  }
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--app-icon-bg', icon.bg);
  root.style.setProperty('--app-icon-fg', icon.fg);
  root.style.setProperty('--app-icon-border', icon.border);
  if (icon.gradient) {
    const stops = getGradientStops(icon.gradient);
    root.style.setProperty('--app-icon-grad-from', stops[0] ?? icon.bg);
    root.style.setProperty('--app-icon-grad-to', stops[stops.length - 1] ?? icon.bg);
    root.dataset.appIconGradient = 'true';
  } else {
    root.style.removeProperty('--app-icon-grad-from');
    root.style.removeProperty('--app-icon-grad-to');
    root.dataset.appIconGradient = 'false';
  }

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  const svg = buildAppIconSvgMarkup(icon);
  link.href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ============================================================================
// DOM Theme & Accessibility Application (Spec Section 5 + Legacy Token Bridge)
// ============================================================================

let currentDocumentEffectiveDark =
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
let currentDocumentHeaderBg: string = currentDocumentEffectiveDark ? '#12161f' : '#f8fafc';
const themeModeListeners = new Set<() => void>();
let sharedSystemMql: MediaQueryList | null = null;

function notifyThemeModeListeners(): void {
  for (const listener of themeModeListeners) {
    listener();
  }
}

export function getDocumentEffectiveDark(): boolean {
  return currentDocumentEffectiveDark;
}

export function getDocumentHeaderBg(): string {
  return currentDocumentHeaderBg;
}

export function getEffectiveSystemModeSnapshot(): EffectiveThemeMode {
  return resolveEffectiveThemeMode('system');
}

export function subscribeDocumentThemeMode(listener: () => void): () => void {
  if (
    themeModeListeners.size === 0 &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    sharedSystemMql = window.matchMedia('(prefers-color-scheme: dark)');
    sharedSystemMql.addEventListener?.('change', notifyThemeModeListeners);
  }
  themeModeListeners.add(listener);
  return () => {
    themeModeListeners.delete(listener);
    if (themeModeListeners.size === 0 && sharedSystemMql) {
      sharedSystemMql.removeEventListener?.('change', notifyThemeModeListeners);
      sharedSystemMql = null;
    }
  };
}

let currentDocumentBackdropApplied: boolean | null = null;
const backdropAppliedListeners = new Set<() => void>();

export function getDocumentBackdropApplied(): boolean | null {
  return currentDocumentBackdropApplied;
}

export function setDocumentBackdropApplied(applied: boolean | null): void {
  if (currentDocumentBackdropApplied === applied) return;
  currentDocumentBackdropApplied = applied;
  for (const listener of backdropAppliedListeners) {
    listener();
  }
}

export function subscribeDocumentBackdropApplied(listener: () => void): () => void {
  backdropAppliedListeners.add(listener);
  return () => {
    backdropAppliedListeners.delete(listener);
  };
}

export function applyThemeToDocument(
  resolved: ResolvedTheme,
  rawMode: ThemeMode,
  options?: { persistBackdrop?: boolean },
): void {
  const nextDark = resolved.mode === 'dark';
  const nextHeaderBg =
    resolved.backdrop && resolved.backdrop !== 'none'
      ? nextDark
        ? '#12161f'
        : '#f8fafc'
      : resolved.isGradient && resolved.bgStops && resolved.bgStops.length > 0
        ? (resolved.bgStops[0] ?? resolved.bg)
        : resolved.bg;
  if (currentDocumentEffectiveDark !== nextDark || currentDocumentHeaderBg !== nextHeaderBg) {
    currentDocumentEffectiveDark = nextDark;
    currentDocumentHeaderBg = nextHeaderBg;
    for (const listener of themeModeListeners) {
      listener();
    }
  }
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  root.classList.toggle('dark', nextDark);
  root.style.colorScheme = resolved.mode;
  root.dataset.themeMode = resolved.mode;
  root.dataset.themeId = resolved.id;
  root.dataset.themeGradient = resolved.isGradient ? 'true' : 'false';
  root.dataset.themeBackdrop = resolved.backdrop ?? 'none';

  const vars: Record<string, string> = {
    // Canonical Spec Tokens (--app-*)
    '--app-bg': resolved.bg,
    '--app-surface': resolved.surface,
    '--app-surface-muted': resolved.surfaceMuted,
    '--app-surface-hover': resolved.surfaceHover,
    '--app-border': resolved.border,
    '--app-border-strong': resolved.borderStrong,
    '--app-menu-border': resolved.borderStrong,
    '--app-text': resolved.text,
    '--app-text-secondary': resolved.textSecondary,
    '--app-text-muted': resolved.textMuted,
    '--app-accent': resolved.accent,
    '--app-accent-hover': resolved.accentHover,
    '--app-accent-fg': resolved.accentFg,
    '--app-accent-fg-auto': resolved.accentFgAuto ?? resolved.accentFg,
    '--app-accent-soft': resolved.accentSoft,
    '--app-accent-ring': resolved.accentRing,
    '--app-accent-text': resolved.accentText,
    '--app-accent-gradient': resolved.accentGradient,
    '--app-bg-gradient': resolved.bgGradient,
    '--app-surface-gradient': resolved.surfaceGradient,
    // Legacy Agendamea aliases so every component uses the exact same palette seamlessly
    '--canvas': resolved.bg,
    '--surface': resolved.surface,
    '--surface-subtle': resolved.surfaceMuted,
    '--surface-hover': resolved.surfaceHover,
    '--border': resolved.border,
    '--border-strong': resolved.borderStrong,
    '--text-primary': resolved.text,
    '--text-secondary': resolved.textSecondary,
    '--text-muted': resolved.textMuted,
    '--accent': resolved.accent,
    '--accent-hover': resolved.accentHover,
    '--accent-soft': resolved.accentSoft,
    '--accent-ring': resolved.accentRing,
    '--accent-fg': resolved.accentFg,
  };

  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', resolved.surface);
  }

  safeSetLocalStorage('agendamea-theme-mode', rawMode);
  safeSetLocalStorage('agendamea-theme-id', resolved.id);
  safeSetLocalStorage('agendamea-theme-gradient-active', resolved.isGradient ? 'true' : 'false');
  if (options?.persistBackdrop !== false) {
    safeSetLocalStorage('agendamea-window-backdrop', resolved.backdrop ?? 'none');
    safeSetLocalStorage('agendamea-theme-backdrop', resolved.backdrop ?? 'none');
  }
  safeSetLocalStorage('agendamea-theme-tokens', JSON.stringify(vars));
  safeSetLocalStorage('agendamea-theme-tokens-mode', resolved.mode);
}

export function applyPriorityColorsToDocument(
  colors: PriorityColors,
  resolved: Pick<ResolvedTheme, 'bg' | 'surface' | 'mode' | 'text' | 'backdrop'>,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const clean = sanitizePriorityColors(colors);
  const surfaces =
    resolved.mode === 'dark' && resolved.backdrop && resolved.backdrop !== 'none'
      ? [resolved.bg, resolved.surface, '#273449']
      : [resolved.bg, resolved.surface];

  const entries: Array<readonly ['high' | 'normal' | 'low', string]> = [
    ['high', clean.high],
    ['normal', clean.normal],
    ['low', clean.low],
  ];

  const cachedPriorityVars: Record<string, string> = {};
  for (const [level, hex] of entries) {
    const { r, g, b } = hexToRgb(hex);
    const softAlpha = resolved.mode === 'dark' ? 0.16 : 0.11;
    const borderAlpha = resolved.mode === 'dark' ? 0.42 : 0.34;
    const textHex = computeAccessibleAccentText(hex, surfaces, resolved.mode, resolved.text);
    const softVal = `rgba(${r}, ${g}, ${b}, ${softAlpha})`;
    const borderVal = `rgba(${r}, ${g}, ${b}, ${borderAlpha})`;
    root.style.setProperty(`--app-priority-${level}`, hex);
    root.style.setProperty(`--app-priority-${level}-text`, textHex);
    root.style.setProperty(`--app-priority-${level}-soft`, softVal);
    root.style.setProperty(`--app-priority-${level}-border`, borderVal);
    cachedPriorityVars[`--app-priority-${level}`] = hex;
    cachedPriorityVars[`--app-priority-${level}-text`] = textHex;
    cachedPriorityVars[`--app-priority-${level}-soft`] = softVal;
    cachedPriorityVars[`--app-priority-${level}-border`] = borderVal;
  }

  safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(clean));
  safeSetLocalStorage('agendamea-priority-tokens', JSON.stringify(cachedPriorityVars));
  safeSetLocalStorage('agendamea-priority-tokens-mode', resolved.mode);
}

let lastDesktopZoomFactor = 1;

export function applyAccessibilityToDocument(options: {
  zoomPercent: number;
  highContrast: boolean;
  reducedMotion: boolean;
  strongFocusRing?: boolean;
  listDensity?: string;
}): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const zoom = clampZoomPercent(options.zoomPercent);

  root.classList.toggle('high-contrast', Boolean(options.highContrast));
  root.dataset.highContrast = options.highContrast ? 'true' : 'false';
  root.classList.toggle('reduce-motion', Boolean(options.reducedMotion));
  root.classList.toggle('strong-focus-ring', Boolean(options.strongFocusRing));
  root.dataset.density = options.listDensity || 'comfortable';

  const desktopBridge = window.agendameaWindow;
  if (desktopBridge && typeof desktopBridge.setZoomFactor === 'function') {
    root.style.zoom = '';
    root.style.setProperty('--app-css-zoom', '1');
    const nextFactor = zoom / 100;
    if (lastDesktopZoomFactor !== nextFactor) {
      lastDesktopZoomFactor = nextFactor;
      void Promise.resolve(desktopBridge.setZoomFactor(nextFactor)).catch(() => {
        /* ignore */
      });
    }
  } else {
    root.style.zoom = zoom === 100 ? '' : `${zoom}%`;
    root.style.setProperty('--app-css-zoom', String(zoom / 100));
  }

  safeSetLocalStorage('agendamea-zoom-percent', String(zoom));
  safeSetLocalStorage('agendamea-high-contrast', String(Boolean(options.highContrast)));
  safeSetLocalStorage('agendamea-reduced-motion', String(Boolean(options.reducedMotion)));
  safeSetLocalStorage('agendamea-strong-focus-ring', String(Boolean(options.strongFocusRing)));
  if (options.listDensity) {
    safeSetLocalStorage('agendamea-list-density', options.listDensity);
  }
}
