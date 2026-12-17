import type { LanguageCode } from '../languages';
import type { UiDictionary } from './types';

export const THEME_COLOR_DICT_KEYS: Record<string, keyof UiDictionary> = {
  black: 'colorBlack',
  white: 'colorWhite',
  gray: 'colorGray',
  anthracite: 'colorAnthracite',
  red: 'colorRed',
  burgundy: 'colorBurgundy',
  orange: 'colorOrange',
  yellow: 'colorPureYellow',
  green: 'colorGrass',
  khaki: 'colorKhaki',
  blue: 'colorBlue',
  navy: 'colorNavy',
  turquoise: 'colorTurquoise',
  purple: 'colorPurple',
  lilac: 'colorLilac',
  pink: 'colorPink',
  brown: 'colorBrown',
  beige: 'colorBeige',
  cream: 'colorCream',
  gold: 'colorGold',
  obsidian: 'colorObsidian',
  slate: 'colorSlate',
  cyan: 'colorCyan',
  indigo: 'colorIndigo',
  emerald: 'colorEmerald',
  grass: 'colorGrass',
  lime: 'colorLime',
};

export const CATEGORY_HEX_DICT_KEYS: Record<string, keyof UiDictionary> = {
  '#dc2626': 'colorRed',
  '#2563eb': 'colorBlue',
  '#16a34a': 'colorGrass',
  '#eab308': 'colorPureYellow',
  '#d97706': 'colorYellow',
  '#ea580c': 'colorOrange',
  '#0d9488': 'colorTurquoise',
  '#7c3aed': 'colorPurple',
  '#db2777': 'colorPink',
  '#71717a': 'colorGray',
  '#ffffff': 'colorWhite',
};

export function resolveThemeColorName(
  themeId: string,
  fallbackName: string,
  dict: UiDictionary,
): string {
  const key = THEME_COLOR_DICT_KEYS[themeId];
  return key ? dict[key] : fallbackName;
}

export function resolveCategoryColorName(
  hex: string,
  fallbackName: string,
  dict: UiDictionary,
): string {
  const key = CATEGORY_HEX_DICT_KEYS[hex.toLowerCase()];
  return key ? dict[key] : fallbackName;
}

export function localizeErrorMessage(
  err: unknown,
  fallback: string,
  lang: LanguageCode,
  dict: UiDictionary,
): string {
  if (!(err instanceof Error) || !err.message) {
    return fallback;
  }
  const msg = err.message.trim().toLowerCase();
  // Catch raw browser/V8 English technical errors and standardized client network codes across all languages
  if (
    msg === 'network_timeout' ||
    msg === 'network_unreachable' ||
    /^(failed to fetch|networkerror|load failed|unexpected token|unexpected end of json|http \d{3})/i.test(
      msg,
    )
  ) {
    return fallback;
  }
  if (msg.includes('5 mb')) {
    return dict.importSizeExceededError;
  }
  if (msg.includes('yedek') || msg.includes('backup') || msg.includes('invalid backup')) {
    return dict.importInvalidBackupError;
  }
  if (err.name === 'ApiLocalizedError') {
    const hasTurkishDiacritics = /[ğüşıöçĞÜŞİÖÇ]/.test(err.message);
    if (lang === 'tr' && hasTurkishDiacritics) return err.message;
    // Only pass raw ASCII/English backend messages directly when the active UI language is English;
    // all other 72 languages strictly receive localized copy so zero English leaks occur.
    if (lang === 'en' && !hasTurkishDiacritics) return err.message;
  }
  // Never leak raw technical exceptions, Turkish, or English messages into other locales
  return fallback;
}
