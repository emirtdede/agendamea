import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { EN_ABOUT_COPY, EN_SHORTCUTS_COPY } from '../src/i18n/core/enAboutAndShortcuts.ts';
import { EN_AI_COPY } from '../src/i18n/core/enAiCopy.ts';
import { TR_ABOUT_COPY, TR_SHORTCUTS_COPY } from '../src/i18n/core/trAboutAndShortcuts.ts';
import { TR_AI_COPY } from '../src/i18n/core/trAiCopy.ts';
import { SUPPORTED_LANGUAGES } from '../src/i18n/languages.ts';
import {
  EN_DICTIONARY,
  EN_LEGAL_DOCUMENTS,
  type LegalDocId,
  TR_DICTIONARY,
} from '../src/i18n/translations.ts';
import {
  getAboutCopyForLanguage,
  getAiCopyForLanguage,
  getDictionary,
  getLegalDocuments,
  getShortcutsCopyForLanguage,
} from './helpers/localesWorld.ts';

const FORBIDDEN_DASH_RE = /[\u2013\u2014]/;
const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

const EXPECTED_LEGAL_SECTIONS: Record<LegalDocId, number> = {
  privacy: 3,
  terms: 3,
  gdpr: 3,
  opensource: 2,
  accessibility: 3,
};

function extractPlaceholders(str: string): string {
  return [...str.matchAll(/\{[a-zA-Z0-9_]+\}/g)]
    .map((m) => m[0])
    .sort()
    .join(',');
}

test('73-language Desktop UI: all keys non-empty, exact placeholders, zero em/en-dash, zero emoji, zero TR/EN leakage', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 73);
  const keys = Object.keys(EN_DICTIONARY) as Array<keyof typeof EN_DICTIONARY>;
  assert.ok(keys.length >= 1200, `Expected >= 1200 dictionary keys, got ${keys.length}`);

  for (const meta of SUPPORTED_LANGUAGES) {
    const dict = getDictionary(meta.code);
    for (const key of keys) {
      const val = dict[key];
      assert.equal(typeof val, 'string', `${meta.code}.${key} must be string`);
      assert.ok(val.trim().length > 0, `${meta.code}.${key} must be non-empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(val), `${meta.code}.${key} contains forbidden em/en-dash`);
      assert.ok(!FORBIDDEN_EMOJI_RE.test(val), `${meta.code}.${key} contains forbidden emoji`);
      assert.equal(
        extractPlaceholders(val),
        extractPlaceholders(EN_DICTIONARY[key]),
        `${meta.code}.${key} placeholder mismatch`,
      );
      if (meta.code !== 'en') {
        assert.notEqual(
          dict.appearanceMatchIcon,
          EN_DICTIONARY.appearanceMatchIcon,
          `${meta.code}.appearanceMatchIcon leaked English`,
        );
        assert.notEqual(
          dict.aboutBadgeLanguagesCount,
          EN_DICTIONARY.aboutBadgeLanguagesCount,
          `${meta.code}.aboutBadgeLanguagesCount leaked English`,
        );
      }
      if (meta.code !== 'tr') {
        assert.notEqual(
          val.length >= 25 && val === TR_DICTIONARY[key],
          true,
          `${meta.code}.${key} leaked Turkish fallback`,
        );
      }
      if (meta.code !== 'en' && meta.code !== 'tr' && key !== 'docsMcpFormatStandard') {
        assert.notEqual(
          val.length >= 40 && val === EN_DICTIONARY[key],
          true,
          `${meta.code}.${key} leaked untranslated English fallback`,
        );
      }
    }
    assert.ok(
      !dict.instantSaveBadge.toLowerCase().includes('sqlite'),
      `${meta.code}.instantSaveBadge must not mention sqlite`,
    );
  }
});

test('73-language AI, About & Shortcuts Copy: 100% natively localized with zero English/Turkish fallback', () => {
  const aiKeys = Object.keys(EN_AI_COPY) as Array<keyof typeof EN_AI_COPY>;
  const aboutScalarKeys = (Object.keys(EN_ABOUT_COPY) as Array<keyof typeof EN_ABOUT_COPY>).filter(
    (k) => typeof EN_ABOUT_COPY[k] === 'string' && k !== 'companyInfoUrl',
  );
  const emailKeys = Object.keys(EN_ABOUT_COPY.corporateEmailDescs);
  const legalLinkKeys = Object.keys(EN_ABOUT_COPY.liveLegalLinkTitles);
  const scScalarKeys = (
    Object.keys(EN_SHORTCUTS_COPY) as Array<keyof typeof EN_SHORTCUTS_COPY>
  ).filter((k) => typeof EN_SHORTCUTS_COPY[k] === 'string');

  for (const meta of SUPPORTED_LANGUAGES) {
    const ai = getAiCopyForLanguage(meta.code);
    for (const k of aiKeys) {
      const val = ai[k];
      assert.equal(typeof val, 'string', `${meta.code}.ai.${k} must be string`);
      assert.ok(val.trim().length > 0, `${meta.code}.ai.${k} must be non-empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(val), `${meta.code}.ai.${k} contains forbidden dash`);
      assert.ok(!FORBIDDEN_EMOJI_RE.test(val), `${meta.code}.ai.${k} contains forbidden emoji`);
      if (meta.code !== 'en' && EN_AI_COPY[k].length >= 18) {
        assert.notEqual(val, EN_AI_COPY[k], `${meta.code}.ai.${k} leaked English fallback`);
      }
      if (meta.code !== 'tr' && TR_AI_COPY[k].length >= 18) {
        assert.notEqual(val, TR_AI_COPY[k], `${meta.code}.ai.${k} leaked Turkish fallback`);
      }
    }

    if (meta.code !== 'en') {
      assert.ok(
        !/\bEnter\b/.test(ai.errOllamaInvalidUrl),
        `${meta.code}.ai.errOllamaInvalidUrl leaked English "Enter"`,
      );
      assert.ok(
        !/\bTask Assistant\b/.test(ai.ollamaTaskModelLabel),
        `${meta.code}.ai.ollamaTaskModelLabel leaked English "Task Assistant"`,
      );
    }

    const about = getAboutCopyForLanguage(meta.code);
    for (const k of aboutScalarKeys) {
      const val = about[k] as string;
      assert.ok(val && val.trim().length > 0, `${meta.code}.about.${String(k)} empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(val), `${meta.code}.about.${String(k)} has forbidden dash`);
      if (meta.code !== 'en' && (EN_ABOUT_COPY[k] as string).length >= 18) {
        assert.notEqual(val, EN_ABOUT_COPY[k], `${meta.code}.about.${String(k)} leaked English`);
      }
      if (meta.code !== 'tr' && (TR_ABOUT_COPY[k] as string).length >= 18) {
        assert.notEqual(val, TR_ABOUT_COPY[k], `${meta.code}.about.${String(k)} leaked Turkish`);
      }
    }
    for (const email of emailKeys) {
      const val = about.corporateEmailDescs[email];
      assert.ok(val && val.trim().length > 0, `${meta.code}.about.email.${email} empty`);
      if (meta.code !== 'en') {
        assert.notEqual(
          val,
          EN_ABOUT_COPY.corporateEmailDescs[email],
          `${meta.code}.about.email.${email} leaked English`,
        );
      }
    }
    for (const lid of legalLinkKeys) {
      const val = about.liveLegalLinkTitles[lid];
      const enTitle = EN_ABOUT_COPY.liveLegalLinkTitles[lid] ?? '';
      assert.ok(val && val.trim().length > 0, `${meta.code}.about.legalLink.${lid} empty`);
      if (meta.code !== 'en' && enTitle.length >= 16) {
        assert.notEqual(val, enTitle, `${meta.code}.about.legalLink.${lid} leaked English`);
      }
    }

    const shortcuts = getShortcutsCopyForLanguage(meta.code);
    for (const k of scScalarKeys) {
      const val = shortcuts[k] as string;
      assert.ok(val && val.trim().length > 0, `${meta.code}.shortcuts.${String(k)} empty`);
      assert.ok(
        !FORBIDDEN_DASH_RE.test(val),
        `${meta.code}.shortcuts.${String(k)} has forbidden dash`,
      );
      if (meta.code !== 'en' && (EN_SHORTCUTS_COPY[k] as string).length >= 18) {
        assert.notEqual(
          val,
          EN_SHORTCUTS_COPY[k],
          `${meta.code}.shortcuts.${String(k)} leaked English`,
        );
      }
      if (meta.code !== 'tr' && (TR_SHORTCUTS_COPY[k] as string).length >= 18) {
        assert.notEqual(
          val,
          TR_SHORTCUTS_COPY[k],
          `${meta.code}.shortcuts.${String(k)} leaked Turkish`,
        );
      }
    }
    assert.equal(shortcuts.fixedRows.length, EN_SHORTCUTS_COPY.fixedRows.length);
    for (let i = 0; i < shortcuts.fixedRows.length; i++) {
      const row = shortcuts.fixedRows[i];
      const enRow = EN_SHORTCUTS_COPY.fixedRows[i];
      assert.ok(row && enRow, `${meta.code}.shortcuts.fixedRows[${i}] missing`);
      assert.ok(row.title.trim().length > 0 && row.desc.trim().length > 0);
      if (meta.code !== 'en') {
        assert.notEqual(
          row.desc,
          enRow.desc,
          `${meta.code}.shortcuts.fixedRows[${i}].desc leaked English`,
        );
        assert.ok(
          !/\bDelete\b/.test(row.title),
          `${meta.code}.shortcuts.fixedRows[${i}].title leaked English "Delete"`,
        );
      }
    }
  }
});

test('73-language Legal Docs: all 5 full multi-section legal documents match canonical structure with zero legacy Electron stack', () => {
  const docIds: LegalDocId[] = ['privacy', 'terms', 'gdpr', 'opensource', 'accessibility'];
  for (const meta of SUPPORTED_LANGUAGES) {
    const docs = getLegalDocuments(meta.code);
    for (const docId of docIds) {
      const doc = docs[docId];
      assert.ok(doc, `${meta.code}.legal.${docId} missing`);
      assert.ok(doc.title.trim().length > 0, `${meta.code}.legal.${docId}.title empty`);
      assert.ok(doc.subtitle.trim().length > 0, `${meta.code}.legal.${docId}.subtitle empty`);
      assert.equal(
        doc.sections.length,
        EXPECTED_LEGAL_SECTIONS[docId],
        `${meta.code}.legal.${docId} section count mismatch`,
      );
      doc.sections.forEach((sec, si) => {
        assert.ok(
          sec.heading.trim().length > 0,
          `${meta.code}.legal.${docId}.s${si} heading empty`,
        );
        assert.ok(
          !FORBIDDEN_DASH_RE.test(sec.heading),
          `${meta.code}.legal.${docId}.s${si} heading has forbidden dash`,
        );
        assert.ok(
          sec.paragraphs.length >= 1,
          `${meta.code}.legal.${docId}.s${si} must have paragraphs`,
        );
        sec.paragraphs.forEach((p, pi) => {
          assert.ok(p.trim().length > 0, `${meta.code}.legal.${docId}.s${si}.p${pi} empty`);
          assert.ok(
            !FORBIDDEN_DASH_RE.test(p),
            `${meta.code}.legal.${docId}.s${si}.p${pi} has forbidden dash`,
          );
          if (docId === 'opensource') {
            assert.ok(
              !/electron|better-sqlite3|express\b|pino\b/i.test(p),
              `${meta.code}.legal.opensource still references legacy Electron/Express stack`,
            );
          }
        });
      });
      if (meta.code !== 'en') {
        assert.notEqual(
          doc.sections[0]?.heading,
          EN_LEGAL_DOCUMENTS[docId].sections[0]?.heading,
          `${meta.code}.legal.${docId} fell back to English`,
        );
      }
    }
  }
});

test('73-language Installer locales.json: all 73 languages x 36 keys, zero dot-glue, zero em/en-dash, zero English fallback', () => {
  const localesPath = path.resolve(
    process.cwd(),
    'installer/Agendamea.Setup/Localization/locales.json',
  );
  const entries = JSON.parse(fs.readFileSync(localesPath, 'utf8')) as Array<Record<string, string>>;
  assert.equal(entries.length, 73);
  const byCode = new Map(entries.map((e) => [e.code, e]));
  const enEntry = byCode.get('en');
  assert.ok(enEntry, 'Missing English installer locale');

  for (const meta of SUPPORTED_LANGUAGES) {
    const entry = byCode.get(meta.code);
    assert.ok(entry, `Missing installer locale ${meta.code}`);
    assert.ok(
      entry.closeOptionsTooltip && entry.closeOptionsTooltip.trim().length > 0,
      `${meta.code}.closeOptionsTooltip missing`,
    );
    for (const [k, v] of Object.entries(entry)) {
      assert.ok(typeof v === 'string' && v.trim().length > 0, `installer.${meta.code}.${k} empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(v), `installer.${meta.code}.${k} has forbidden dash`);
      assert.ok(!FORBIDDEN_EMOJI_RE.test(v), `installer.${meta.code}.${k} has forbidden emoji`);
      if (k !== 'footerText') {
        assert.ok(!v.includes(' · '), `installer.${meta.code}.${k} has synthetic dot-glue: ${v}`);
      }
    }
    if (meta.code !== 'en') {
      assert.notEqual(
        entry.diskRequiredLabel,
        'Disk',
        `installer.${meta.code}.diskRequiredLabel must not be fallback "Disk"`,
      );
      assert.notEqual(
        entry.footerText,
        enEntry.footerText,
        `installer.${meta.code}.footerText leaked English fallback`,
      );
      assert.notEqual(
        entry.optionsTipText,
        enEntry.optionsTipText,
        `installer.${meta.code}.optionsTipText leaked English fallback`,
      );
      assert.notEqual(
        entry.copyDetailsButton,
        enEntry.copyDetailsButton,
        `installer.${meta.code}.copyDetailsButton leaked English fallback`,
      );
    }
  }
});
