import type { AboutTabCopy, ShortcutsTabCopy } from '../../src/i18n/core/aboutAndShortcutsCopy';
import type { AiCopyDictionary } from '../../src/i18n/core/aiCopy';
import { EN_ABOUT_COPY, EN_SHORTCUTS_COPY } from '../../src/i18n/core/enAboutAndShortcuts';
import { EN_AI_COPY } from '../../src/i18n/core/enAiCopy';
import { TR_ABOUT_COPY, TR_SHORTCUTS_COPY } from '../../src/i18n/core/trAboutAndShortcuts';
import { TR_AI_COPY } from '../../src/i18n/core/trAiCopy';
import type { LanguageCode } from '../../src/i18n/languages';
import * as loc_af from '../../src/i18n/locales/af';
import * as loc_am from '../../src/i18n/locales/am';
import * as loc_ar from '../../src/i18n/locales/ar';
import * as loc_az from '../../src/i18n/locales/az';
import * as loc_bg from '../../src/i18n/locales/bg';
import * as loc_bn from '../../src/i18n/locales/bn';
import * as loc_bs from '../../src/i18n/locales/bs';
import * as loc_ca from '../../src/i18n/locales/ca';
import * as loc_cs from '../../src/i18n/locales/cs';
import * as loc_cy from '../../src/i18n/locales/cy';
import * as loc_da from '../../src/i18n/locales/da';
import * as loc_de from '../../src/i18n/locales/de';
import * as loc_el from '../../src/i18n/locales/el';
import * as loc_es from '../../src/i18n/locales/es';
import * as loc_et from '../../src/i18n/locales/et';
import * as loc_eu from '../../src/i18n/locales/eu';
import * as loc_fa from '../../src/i18n/locales/fa';
import * as loc_fi from '../../src/i18n/locales/fi';
import * as loc_fr from '../../src/i18n/locales/fr';
import * as loc_gl from '../../src/i18n/locales/gl';
import * as loc_gu from '../../src/i18n/locales/gu';
import * as loc_he from '../../src/i18n/locales/he';
import * as loc_hi from '../../src/i18n/locales/hi';
import * as loc_hr from '../../src/i18n/locales/hr';
import * as loc_hu from '../../src/i18n/locales/hu';
import * as loc_hy from '../../src/i18n/locales/hy';
import * as loc_id from '../../src/i18n/locales/id';
import * as loc_is from '../../src/i18n/locales/is';
import * as loc_it from '../../src/i18n/locales/it';
import * as loc_ja from '../../src/i18n/locales/ja';
import * as loc_ka from '../../src/i18n/locales/ka';
import * as loc_kk from '../../src/i18n/locales/kk';
import * as loc_km from '../../src/i18n/locales/km';
import * as loc_kn from '../../src/i18n/locales/kn';
import * as loc_ko from '../../src/i18n/locales/ko';
import * as loc_ky from '../../src/i18n/locales/ky';
import * as loc_lo from '../../src/i18n/locales/lo';
import * as loc_lt from '../../src/i18n/locales/lt';
import * as loc_lv from '../../src/i18n/locales/lv';
import * as loc_mk from '../../src/i18n/locales/mk';
import * as loc_ml from '../../src/i18n/locales/ml';
import * as loc_mr from '../../src/i18n/locales/mr';
import * as loc_ms from '../../src/i18n/locales/ms';
import * as loc_my from '../../src/i18n/locales/my';
import * as loc_ne from '../../src/i18n/locales/ne';
import * as loc_nl from '../../src/i18n/locales/nl';
import * as loc_no from '../../src/i18n/locales/no';
import * as loc_pa from '../../src/i18n/locales/pa';
import * as loc_pl from '../../src/i18n/locales/pl';
import * as loc_pt from '../../src/i18n/locales/pt';
import * as loc_pt_BR from '../../src/i18n/locales/pt-BR';
import * as loc_ro from '../../src/i18n/locales/ro';
import * as loc_ru from '../../src/i18n/locales/ru';
import * as loc_si from '../../src/i18n/locales/si';
import * as loc_sk from '../../src/i18n/locales/sk';
import * as loc_sl from '../../src/i18n/locales/sl';
import * as loc_sq from '../../src/i18n/locales/sq';
import * as loc_sr from '../../src/i18n/locales/sr';
import * as loc_sv from '../../src/i18n/locales/sv';
import * as loc_sw from '../../src/i18n/locales/sw';
import * as loc_ta from '../../src/i18n/locales/ta';
import * as loc_te from '../../src/i18n/locales/te';
import * as loc_th from '../../src/i18n/locales/th';
import * as loc_tk from '../../src/i18n/locales/tk';
import * as loc_tl from '../../src/i18n/locales/tl';
import * as loc_uk from '../../src/i18n/locales/uk';
import * as loc_ur from '../../src/i18n/locales/ur';
import * as loc_uz from '../../src/i18n/locales/uz';
import * as loc_vi from '../../src/i18n/locales/vi';
import * as loc_zh_CN from '../../src/i18n/locales/zh-CN';
import * as loc_zh_TW from '../../src/i18n/locales/zh-TW';
import {
  EN_DICTIONARY,
  EN_LEGAL_DOCUMENTS,
  type LegalDocId,
  type LegalDocumentContent,
  TR_DICTIONARY,
  TR_LEGAL_DOCUMENTS,
  type UiDictionary,
} from '../../src/i18n/translations';

interface LocaleBundle {
  readonly dict: UiDictionary;
  readonly legal: Record<LegalDocId, LegalDocumentContent>;
  readonly ai?: AiCopyDictionary;
  readonly about?: AboutTabCopy;
  readonly shortcuts?: ShortcutsTabCopy;
}

const WORLD_LOCALES: Record<Exclude<LanguageCode, 'tr' | 'en'>, LocaleBundle> = {
  de: loc_de,
  fr: loc_fr,
  es: loc_es,
  it: loc_it,
  pt: loc_pt,
  'pt-BR': loc_pt_BR,
  ru: loc_ru,
  ja: loc_ja,
  ko: loc_ko,
  'zh-CN': loc_zh_CN,
  'zh-TW': loc_zh_TW,
  ar: loc_ar,
  hi: loc_hi,
  bn: loc_bn,
  pa: loc_pa,
  ur: loc_ur,
  fa: loc_fa,
  he: loc_he,
  nl: loc_nl,
  pl: loc_pl,
  uk: loc_uk,
  cs: loc_cs,
  sk: loc_sk,
  hu: loc_hu,
  ro: loc_ro,
  bg: loc_bg,
  el: loc_el,
  sv: loc_sv,
  da: loc_da,
  no: loc_no,
  fi: loc_fi,
  is: loc_is,
  et: loc_et,
  lv: loc_lv,
  lt: loc_lt,
  hr: loc_hr,
  sr: loc_sr,
  sl: loc_sl,
  bs: loc_bs,
  mk: loc_mk,
  sq: loc_sq,
  az: loc_az,
  kk: loc_kk,
  uz: loc_uz,
  ky: loc_ky,
  tk: loc_tk,
  ka: loc_ka,
  hy: loc_hy,
  id: loc_id,
  ms: loc_ms,
  vi: loc_vi,
  th: loc_th,
  tl: loc_tl,
  km: loc_km,
  lo: loc_lo,
  my: loc_my,
  ta: loc_ta,
  te: loc_te,
  mr: loc_mr,
  gu: loc_gu,
  kn: loc_kn,
  ml: loc_ml,
  si: loc_si,
  ne: loc_ne,
  sw: loc_sw,
  am: loc_am,
  af: loc_af,
  ca: loc_ca,
  eu: loc_eu,
  gl: loc_gl,
  cy: loc_cy,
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

export function getAiCopyForLanguage(lang: LanguageCode): AiCopyDictionary {
  if (lang === 'tr') return TR_AI_COPY;
  if (lang === 'en') return EN_AI_COPY;
  return WORLD_LOCALES[lang]?.ai ?? EN_AI_COPY;
}

export function getAboutCopyForLanguage(lang: LanguageCode): AboutTabCopy {
  if (lang === 'tr') return TR_ABOUT_COPY;
  if (lang === 'en') return EN_ABOUT_COPY;
  return WORLD_LOCALES[lang]?.about ?? EN_ABOUT_COPY;
}

export function getShortcutsCopyForLanguage(lang: LanguageCode): ShortcutsTabCopy {
  if (lang === 'tr') return TR_SHORTCUTS_COPY;
  if (lang === 'en') return EN_SHORTCUTS_COPY;
  return WORLD_LOCALES[lang]?.shortcuts ?? EN_SHORTCUTS_COPY;
}

export const getLegalDocuments = getLegalDocumentsForLanguage;
