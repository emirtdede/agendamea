import type { LanguageCode } from './languages';
import * as loc_af from './locales/af';
import * as loc_am from './locales/am';
import * as loc_ar from './locales/ar';
import * as loc_de from './locales/de';
import * as loc_es from './locales/es';
import * as loc_fr from './locales/fr';
import * as loc_hi from './locales/hi';
import * as loc_id from './locales/id';
import * as loc_it from './locales/it';
import * as loc_ja from './locales/ja';
import * as loc_ko from './locales/ko';
import * as loc_nl from './locales/nl';
import * as loc_pl from './locales/pl';
import * as loc_pt from './locales/pt';
import * as loc_pt_BR from './locales/pt-BR';
import * as loc_ru from './locales/ru';
import * as loc_sw from './locales/sw';
import * as loc_zh_CN from './locales/zh-CN';
import * as loc_zh_TW from './locales/zh-TW';
import {
  EN_DICTIONARY,
  EN_LEGAL_DOCUMENTS,
  type LegalDocId,
  type LegalDocumentContent,
  TR_DICTIONARY,
  TR_LEGAL_DOCUMENTS,
  type UiDictionary,
} from './translations';

interface LocaleBundle {
  readonly dict: UiDictionary;
  readonly legal: Record<LegalDocId, LegalDocumentContent>;
}

const WORLD_LOCALES: Record<Exclude<LanguageCode, 'tr' | 'en'>, LocaleBundle> = {
  de: loc_de,
  fr: loc_fr,
  es: loc_es,
  it: loc_it,
  pt: loc_pt,
  'pt-BR': loc_pt_BR,
  nl: loc_nl,
  pl: loc_pl,
  ru: loc_ru,
  'zh-CN': loc_zh_CN,
  'zh-TW': loc_zh_TW,
  ja: loc_ja,
  ko: loc_ko,
  hi: loc_hi,
  id: loc_id,
  ar: loc_ar,
  sw: loc_sw,
  am: loc_am,
  af: loc_af,
};

export function getDictionary(lang: LanguageCode): UiDictionary {
  if (lang === 'tr') return TR_DICTIONARY;
  if (lang === 'en') return EN_DICTIONARY;
  return WORLD_LOCALES[lang]?.dict ?? EN_DICTIONARY;
}

export function getLegalDocumentsForLanguage(
  lang: LanguageCode,
  _dict?: UiDictionary,
): Record<LegalDocId, LegalDocumentContent> {
  if (lang === 'tr') return TR_LEGAL_DOCUMENTS;
  if (lang === 'en') return EN_LEGAL_DOCUMENTS;
  return WORLD_LOCALES[lang]?.legal ?? EN_LEGAL_DOCUMENTS;
}

export const getLegalDocuments = getLegalDocumentsForLanguage;
