import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { SUPPORTED_LANGUAGES } from '../src/i18n/languages.ts';
import { getDictionary, getLegalDocuments } from '../src/i18n/localesWorld.ts';
import {
  EN_DICTIONARY,
  EN_LEGAL_DOCUMENTS,
  type LegalDocId,
  TR_DICTIONARY,
} from '../src/i18n/translations.ts';

const require = createRequire(import.meta.url);
const serverMessages = require('../shared/serverMessages.cjs');

const FORBIDDEN_DASH_RE = /[\u2013\u2014]/;
const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

const EXPECTED_LEGAL_SECTIONS: Record<LegalDocId, number> = {
  privacy: 3,
  terms: 3,
  gdpr: 3,
  opensource: 2,
  accessibility: 3,
};

test('21-language Desktop UI: all keys non-empty, zero em/en-dash, zero emoji, zero TR/EN leakage', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 21);
  const keys = Object.keys(EN_DICTIONARY) as Array<keyof typeof EN_DICTIONARY>;
  assert.ok(keys.length >= 1150, `Expected >= 1150 dictionary keys, got ${keys.length}`);

  for (const meta of SUPPORTED_LANGUAGES) {
    const dict = getDictionary(meta.code);
    for (const key of keys) {
      const val = dict[key];
      assert.equal(typeof val, 'string', `${meta.code}.${key} must be string`);
      assert.ok(val.trim().length > 0, `${meta.code}.${key} must be non-empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(val), `${meta.code}.${key} contains forbidden em/en-dash`);
      assert.ok(!FORBIDDEN_EMOJI_RE.test(val), `${meta.code}.${key} contains forbidden emoji`);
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

test('21-language Legal Docs: all 5 full multi-section legal documents match canonical structure', () => {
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

test('21-language Installer locales.json: all 21 global languages x 36 keys, zero dot-glue, zero em/en-dash', () => {
  const localesPath = path.resolve(
    process.cwd(),
    'installer/Agendamea.Setup/Localization/locales.json',
  );
  const entries = JSON.parse(fs.readFileSync(localesPath, 'utf8')) as Array<Record<string, string>>;
  assert.equal(entries.length, 21);
  const byCode = new Map(entries.map((e) => [e.code, e]));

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
    }
  }
});

test('21-language Server locales: all 21 global languages load cleanly with zero forbidden dashes', () => {
  for (const meta of SUPPORTED_LANGUAGES) {
    const srv = serverMessages.getServerMessages(meta.code) as Record<string, string>;
    assert.ok(Object.keys(srv).length >= 100, `Server messages count for ${meta.code}`);
    for (const [k, v] of Object.entries(srv)) {
      assert.ok(typeof v === 'string' && v.trim().length > 0, `server.${meta.code}.${k} empty`);
      assert.ok(!FORBIDDEN_DASH_RE.test(v), `server.${meta.code}.${k} has forbidden dash`);
    }
    if (meta.code !== 'tr') {
      assert.notEqual(
        serverMessages.getServerMessage(meta.code, 'invalidHostHeader'),
        serverMessages.getServerMessage('tr', 'invalidHostHeader'),
        `server.${meta.code} leaked Turkish error`,
      );
      assert.notEqual(
        serverMessages.getServerMessage(meta.code, 'startupErrorHeading'),
        serverMessages.getServerMessage('tr', 'startupErrorHeading'),
        `server.${meta.code} leaked Turkish startup error`,
      );
    }
  }
});
