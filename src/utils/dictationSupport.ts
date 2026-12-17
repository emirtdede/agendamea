/**
 * Exact mirror of official Microsoft Windows 11 Voice Typing supported languages
 * mapped to our 73 application locale codes.
 * On unsupported locales, the microphone icon and dictation controls are hidden completely.
 */
const SUPPORTED_WINDOWS_DICTATION_LOCALES = new Set<string>([
  'bg',
  'cs',
  'da',
  'de',
  'en',
  'es',
  'et',
  'fi',
  'fr',
  'gu',
  'hi',
  'hr',
  'hu',
  'it',
  'ja',
  'ko',
  'lt',
  'lv',
  'mr',
  'nl',
  'no',
  'pl',
  'pt',
  'pt-BR',
  'ro',
  'ru',
  'sk',
  'sl',
  'sv',
  'ta',
  'te',
  'th',
  'tr',
  'vi',
  'zh-CN',
  'zh-TW',
]);

export function isWindowsDictationSupported(lang: string): boolean {
  return SUPPORTED_WINDOWS_DICTATION_LOCALES.has(lang.trim());
}
