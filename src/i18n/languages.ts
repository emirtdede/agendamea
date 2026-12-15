export type LanguageCode =
  | 'tr'
  | 'en'
  | 'de'
  | 'fr'
  | 'es'
  | 'it'
  | 'pt'
  | 'pt-BR'
  | 'nl'
  | 'pl'
  | 'ru'
  | 'zh-CN'
  | 'zh-TW'
  | 'ja'
  | 'ko'
  | 'hi'
  | 'id'
  | 'ar'
  | 'sw'
  | 'am'
  | 'af';

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  intlLocale: string;
  dir: 'ltr' | 'rtl';
}

/**
 * 21 global languages spanning every inhabited continent:
 * Europe, the Americas, Asia, Africa, and Oceania (including RTL Arabic).
 */
export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  // Core & Europe / Americas
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', intlLocale: 'tr-TR', dir: 'ltr' },
  { code: 'en', nativeName: 'English', englishName: 'English', intlLocale: 'en-US', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', intlLocale: 'de-DE', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', intlLocale: 'fr-FR', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', intlLocale: 'es-ES', dir: 'ltr' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', intlLocale: 'it-IT', dir: 'ltr' },
  {
    code: 'pt',
    nativeName: 'Português',
    englishName: 'Portuguese',
    intlLocale: 'pt-PT',
    dir: 'ltr',
  },
  {
    code: 'pt-BR',
    nativeName: 'Português (Brasil)',
    englishName: 'Brazilian Portuguese',
    intlLocale: 'pt-BR',
    dir: 'ltr',
  },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', intlLocale: 'nl-NL', dir: 'ltr' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', intlLocale: 'pl-PL', dir: 'ltr' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', intlLocale: 'ru-RU', dir: 'ltr' },
  // Asia & West Asia (RTL)
  {
    code: 'zh-CN',
    nativeName: '简体中文',
    englishName: 'Simplified Chinese',
    intlLocale: 'zh-CN',
    dir: 'ltr',
  },
  {
    code: 'zh-TW',
    nativeName: '繁體中文',
    englishName: 'Traditional Chinese',
    intlLocale: 'zh-TW',
    dir: 'ltr',
  },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', intlLocale: 'ja-JP', dir: 'ltr' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', intlLocale: 'ko-KR', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', intlLocale: 'hi-IN', dir: 'ltr' },
  {
    code: 'id',
    nativeName: 'Bahasa Indonesia',
    englishName: 'Indonesian',
    intlLocale: 'id-ID',
    dir: 'ltr',
  },
  // Africa & Middle East (North, East, Horn, and Southern Africa; RTL Arabic)
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', intlLocale: 'ar-SA', dir: 'rtl' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili', intlLocale: 'sw-KE', dir: 'ltr' },
  { code: 'am', nativeName: 'አማርኛ', englishName: 'Amharic', intlLocale: 'am-ET', dir: 'ltr' },
  {
    code: 'af',
    nativeName: 'Afrikaans',
    englishName: 'Afrikaans',
    intlLocale: 'af-ZA',
    dir: 'ltr',
  },
] as const;

const LANGUAGE_MAP = new Map<string, LanguageMeta>(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));

const LOWER_CODE_MAP = new Map<string, LanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => [l.code.toLowerCase(), l.code]),
);

const INTL_LOCALE_MAP = new Map<string, LanguageCode>(
  SUPPORTED_LANGUAGES.map((l) => [l.intlLocale.toLowerCase(), l.code]),
);

export function isValidLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && LANGUAGE_MAP.has(value);
}

export function getLanguageMeta(code: string | undefined | null): LanguageMeta {
  if (code) {
    const found = LANGUAGE_MAP.get(code);
    if (found) return found;
  }
  const fallback = LANGUAGE_MAP.get('tr') ?? SUPPORTED_LANGUAGES[0];
  if (!fallback) {
    throw new Error('SUPPORTED_LANGUAGES must not be empty');
  }
  return fallback;
}

/**
 * Resolves browser/OS BCP-47 locale tags to the closest supported global LanguageCode.
 * Falls back to 'en' on unrecognized OS locales.
 */
export function resolveSystemLanguage(
  candidates?: readonly string[] | null,
  fallback: LanguageCode = 'en',
): LanguageCode {
  if (!candidates || candidates.length === 0) {
    return fallback;
  }

  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const norm = raw.trim().replace(/_/g, '-').toLowerCase();
    if (!norm) continue;

    const exactCode = LOWER_CODE_MAP.get(norm);
    if (exactCode) return exactCode;

    const exactIntl = INTL_LOCALE_MAP.get(norm);
    if (exactIntl) return exactIntl;

    if (
      norm.startsWith('zh-tw') ||
      norm.startsWith('zh-hk') ||
      norm.startsWith('zh-mo') ||
      norm.includes('hant')
    ) {
      return 'zh-TW';
    }
    if (norm.startsWith('zh')) {
      return 'zh-CN';
    }
    if (norm.startsWith('pt-br')) {
      return 'pt-BR';
    }
    if (norm.startsWith('in') || norm.startsWith('id')) {
      return 'id';
    }

    const base = norm.split('-')[0] ?? '';
    const baseMatch = LOWER_CODE_MAP.get(base);
    if (baseMatch) return baseMatch;
  }

  return fallback;
}
