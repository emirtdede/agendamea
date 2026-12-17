import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiClient } from '../../src/api/aiClient';
import { findRowIndexAtOffset } from '../../src/components/VirtualizedTodoList';
import { OPEN_SOURCE_COMPONENTS } from '../../src/data/openSourceLicenses';
import { OFFICIAL_SOCIAL_LINKS } from '../../src/i18n/core/aboutAndShortcutsCopy';
import { localizeCompatibilityReason } from '../../src/i18n/core/aiCopy';
import { EN_AI_COPY } from '../../src/i18n/core/enAiCopy';
import { EN_DICTIONARY } from '../../src/i18n/core/enDictionary';
import { localizeErrorMessage } from '../../src/i18n/core/errorLocalizer';
import { TR_AI_COPY } from '../../src/i18n/core/trAiCopy';
import { TR_DICTIONARY } from '../../src/i18n/core/trDictionary';
import { appLockStore } from '../../src/store/appLockStore';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import type { AppSettings } from '../../src/types';

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    themeMode: 'system',
    themeId: 'gradient',
    windowBackdrop: 'acrylic',
    customThemeColor: '#1d4ed8',
    language: 'en',
    sidebarCollapsed: false,
    zoomPercent: 100,
    highContrast: false,
    reducedMotion: false,
    strongFocusRing: false,
    listDensity: 'comfortable',
    showMenuCounts: true,
    closeBehavior: 'ask',
    launchAtStartup: false,
    launchMinimizedToTray: false,
    weekStartsOn: 'monday',
    timeFormat: '24h',
    defaultStartupView: 'all',
    defaultLayoutMode: 'list',
    defaultPriority: 'normal',
    completedTaskBehavior: 'bottom',
    confirmBeforeDelete: false,
    trashAutoPurgeDays: 30,
    ...overrides,
  };
}

describe('Pre-deployment audit regression suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    appLockStore.resetToDisabled();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('findRowIndexAtOffset handles 80 tall variable-height rows without blank viewport overshoot', () => {
    // 80 rows averaging 120px each (total 9600px >> naive 68px*80=5440px)
    const offsets: number[] = [0];
    for (let i = 0; i < 80; i += 1) {
      const h = i % 2 === 0 ? 116 : 124;
      offsets.push((offsets[i] ?? 0) + h);
    }
    expect(findRowIndexAtOffset(offsets, 0)).toBe(0);
    // Scroll position 6000px would have overshot 80 with fixed 68px math (6000/68 = 88 > 80)
    expect(findRowIndexAtOffset(offsets, 6000)).toBe(50);
    // Scroll past bottom still clamps cleanly to last valid row (79)
    expect(findRowIndexAtOffset(offsets, 9599)).toBe(79);
    expect(findRowIndexAtOffset(offsets, 12000)).toBe(79);
  });

  it('preferencesStore preserves recent non-theme edits across async syncFromBootstrap', async () => {
    const store = createPreferencesStore(
      vi.fn().mockImplementation(async (patch) => makeSettings(patch)),
      vi.fn(),
    );
    store.setZoomPercent(125);
    store.setHighContrast(true);
    store.setTrashAutoPurgeDays(7);
    store.setTimeFormat('12h');
    store.setPriorityColor('high', '#ff1122');

    // Stale bootstrap returns old DB values
    await store.syncFromBootstrap(
      makeSettings({
        zoomPercent: 100,
        highContrast: false,
        trashAutoPurgeDays: 30,
        timeFormat: '24h',
      }),
      { fromExternalSse: false },
    );

    const state = store.getState();
    expect(state.zoomPercent).toBe(125);
    expect(state.highContrast).toBe(true);
    expect(state.trashAutoPurgeDays).toBe(7);
    expect(state.timeFormat).toBe('12h');
    expect(state.priorityColors.high).toBe('#ff1122');
    store.disposeTimers();
  });

  it('errorLocalizer never leaks raw English ApiLocalizedError strings into non-English locales', () => {
    const err = new Error('Downloaded installer failed SHA-512 verification.');
    err.name = 'ApiLocalizedError';
    const trErr = new Error('Görev başlığı boş olamaz.');
    trErr.name = 'ApiLocalizedError';

    // English shows the English backend validation message
    expect(localizeErrorMessage(err, EN_DICTIONARY.operationFailedToast, 'en', EN_DICTIONARY)).toBe(
      'Downloaded installer failed SHA-512 verification.',
    );
    // Non-English locales (de, tr) fall back strictly to localized copy (zero English leakage)
    expect(localizeErrorMessage(err, 'Vorgang fehlgeschlagen.', 'de', EN_DICTIONARY)).toBe(
      'Vorgang fehlgeschlagen.',
    );
    expect(localizeErrorMessage(err, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY)).toBe(
      TR_DICTIONARY.operationFailedToast,
    );
    // Genuine Turkish backend validation messages still display cleanly in Turkish
    expect(
      localizeErrorMessage(trErr, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY),
    ).toBe('Görev başlığı boş olamaz.');
  });

  it('localizeCompatibilityReason strips English words from disk-space details in non-English locales', () => {
    const raw = 'Insufficient free disk space (2.4 GB needed, 1.1 GB free)';
    const trOut = localizeCompatibilityReason(raw, TR_AI_COPY);
    expect(trOut).toContain('2.4 GB / 1.1 GB');
    expect(trOut).not.toMatch(/\bneeded\b|\bfree\b/i);

    const enOut = localizeCompatibilityReason(raw, EN_AI_COPY);
    expect(enOut).toContain('2.4 GB / 1.1 GB');
  });

  it('aiClient transitions appLockStore to locked when Rust returns APP_LOCKED', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: vi.fn().mockRejectedValue({
        code: 'APP_LOCKED',
        message: 'Application is locked.',
        lock: {
          enabled: true,
          locked: true,
          type: 'pin4',
          autoLockMinutes: 5,
          lockOnMinimize: false,
          hasRecoveryCode: true,
          failedAttempts: 0,
          retryAfterSeconds: 0,
        },
      }),
    };

    expect(appLockStore.getState().locked).toBe(false);
    await expect(aiClient.getSnapshot()).rejects.toThrow('APP_LOCKED');
    expect(appLockStore.getState().locked).toBe(true);
    expect(appLockStore.getState().enabled).toBe(true);
  });

  it('every external URL in OPEN_SOURCE_COMPONENTS and OFFICIAL_SOCIAL_LINKS is covered by Rust allowlist.rs', () => {
    const allowlistSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src-tauri/src/security/allowlist.rs'),
      'utf8',
    );
    const allUrls = [
      ...OPEN_SOURCE_COMPONENTS.map((c) => c.url),
      ...OFFICIAL_SOCIAL_LINKS.map((s) => s.url),
    ];
    for (const rawUrl of allUrls) {
      const u = new URL(rawUrl);
      expect(u.protocol).toBe('https:');
      const host = u.hostname.toLowerCase();
      expect(allowlistSrc.toLowerCase()).toContain(`"${host}"`);
      if (host === 'github.com' || host === 'huggingface.co') {
        const cleanPath = u.pathname.replace(/\/+$/, '').toLowerCase();
        expect(allowlistSrc.toLowerCase()).toContain(`"${cleanPath}"`);
      }
    }
  });
});
