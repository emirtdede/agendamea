import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { EN_LEGAL_DOCUMENTS, TR_LEGAL_DOCUMENTS } from '../../src/i18n/core/legalDocs';

const require = createRequire(import.meta.url);
const { createShortcutAndStartupManager } = require('../../electron/modules/shortcutManager.cjs');

test('Shortcut manager: safe Ctrl+Alt+N Quick Add default, startup autoFallback on OS conflict, live re-probe, and 1-click auto-resolve', () => {
  const blocked = new Set(['CommandOrControl+Alt+N']);
  const registered = new Map<string, () => void>();
  const mockGlobalShortcut = {
    register: (key: string, fn: () => void) => {
      if (blocked.has(key) || registered.has(key)) return false;
      registered.set(key, fn);
      return true;
    },
    unregister: (key: string) => {
      registered.delete(key);
    },
  };

  const mgr = createShortcutAndStartupManager({
    app: {},
    globalShortcut: mockGlobalShortcut,
    getMainWindow: () => null,
    showAndFocusMainWindow: () => {
      // No-op stub for unit test
    },
  });

  // Startup autoFallback when default Ctrl+Alt+N is blocked -> auto-picks CommandOrControl+Shift+Alt+N
  const res = mgr.syncGlobalQuickAddShortcut(true, 'CommandOrControl+Alt+N', {
    autoFallback: true,
  });
  assert.equal(res.registered, true);
  assert.equal(res.key, 'CommandOrControl+Shift+Alt+N');

  // Manual user choice of a blocked hotkey reports blocked (does NOT silently override)
  const manualBlocked = mgr.syncGlobalQuickAddShortcut(true, 'CommandOrControl+Alt+N');
  assert.equal(manualBlocked.registered, false);
  assert.equal(manualBlocked.key, 'CommandOrControl+Alt+N');

  // 1-click autoResolveBlockedShortcuts picks the next free OS candidate
  const resolved = mgr.autoResolveBlockedShortcuts();
  assert.equal(resolved.ok, true);
  assert.equal(resolved.resolvedAny, true);
  assert.equal(resolved.quickAddRegistered, true);
  assert.equal(resolved.quickAddKey, 'CommandOrControl+Shift+Alt+N');

  // Live re-probe recovers automatically once the external app releases the hotkey
  const blockedAgain = mgr.syncGlobalQuickAddShortcut(true, 'CommandOrControl+Alt+N');
  assert.equal(blockedAgain.registered, false);
  blocked.delete('CommandOrControl+Alt+N');
  const recovered = mgr.getRegistrationStatus();
  assert.equal(recovered.quickAddRegistered, true);
  assert.equal(recovered.quickAddKey, 'CommandOrControl+Alt+N');
});

test('Legal documents (TR & EN): accurate local-first privacy, KVKK/GDPR rights, 21-language RTL support, and clean OSS notices', () => {
  for (const docs of [TR_LEGAL_DOCUMENTS, EN_LEGAL_DOCUMENTS]) {
    const privacyText = docs.privacy.sections.flatMap((s) => s.paragraphs).join(' ');
    assert.ok(privacyText.includes('vellium.dev'), 'Privacy policy must reference vellium.dev');
    assert.ok(privacyText.includes('JSON'), 'Privacy policy must reference JSON backups');
    assert.equal(
      privacyText.includes('Hugging Face'),
      false,
      'Lean privacy policy must not reference removed AI downloads',
    );
    assert.equal(
      privacyText.includes('Webhook'),
      false,
      'Lean privacy policy must not reference removed webhooks',
    );

    const gdprText = docs.gdpr.sections.flatMap((s) => s.paragraphs).join(' ');
    assert.ok(gdprText.includes('127.0.0.1'), 'GDPR/KVKK notice must mention loopback isolation');
    assert.ok(gdprText.includes('6698'), 'GDPR/KVKK notice must cite KVKK Law 6698');

    const ossText = docs.opensource.sections.flatMap((s) => s.paragraphs).join(' ');
    assert.ok(ossText.includes('Electron'), 'OSS notice must attribute Electron');
    assert.ok(ossText.includes('SQLite'), 'OSS notice must attribute SQLite');
    assert.equal(
      ossText.includes('Qwen3'),
      false,
      'Lean OSS notice must not reference removed AI models',
    );

    const a11yText = docs.accessibility.sections.flatMap((s) => s.paragraphs).join(' ');
    assert.ok(a11yText.includes('21'), 'Accessibility notice must reflect 21 global languages');
  }
});
