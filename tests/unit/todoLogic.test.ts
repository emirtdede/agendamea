import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ApiLocalizedError } from '../../src/api/client';
import { localizeErrorMessage } from '../../src/i18n/core/errorLocalizer';
import { TR_DICTIONARY } from '../../src/i18n/translations';
import type { Category, Todo } from '../../src/types';
import { evaluateTaskReminders } from '../../src/utils/notifications';
import { normalizeShortcutString } from '../../src/utils/shortcuts';
import {
  CATEGORY_COLORS,
  COLOR_THEME_PRESETS,
  computeButtonTextContrastInfo,
  computeContrastRatio,
  GRADIENT_PRESETS,
  isValidThemeId,
  normalizeHexColor,
  resolveAppIcon,
  resolveBareBrandGradientStops,
  resolveTheme,
} from '../../src/utils/themes';
import {
  addDaysToDateString,
  computeViewCounts,
  filterAndSortTodos,
  formatDueDateLabel,
  isValidIsoDateString,
} from '../../src/utils/todoLogic';

const sampleCategories: Category[] = [
  {
    id: 'c1',
    name: 'İş',
    color: '#059669',
    pinned: false,
    sortOrder: 0,
    createdAt: '2026-11-19T08:00:00.000Z',
    deletedAt: null,
  },
  {
    id: 'c2',
    name: 'Kişisel',
    color: '#2563eb',
    pinned: false,
    sortOrder: 1,
    createdAt: '2026-11-19T08:00:00.000Z',
    deletedAt: null,
  },
];

const sampleTodos: Todo[] = [
  {
    id: 't1',
    title: 'İstanbul sunumunu hazırla',
    notes: 'Grafikleri ekle',
    completed: false,
    important: true,
    pinned: false,
    priority: 'high',
    dueDate: '2026-11-19',
    categoryId: 'c1',
    sortOrder: 1,
    createdAt: '2026-11-19T08:00:00.000Z',
    updatedAt: '2026-11-19T08:00:00.000Z',
    deletedAt: null,
    subtasks: [{ id: 's1', todoId: 't1', title: 'Kapak sayfası', completed: false, sortOrder: 0 }],
  },
  {
    id: 't2',
    title: 'Spor çantasını hazırla',
    notes: '',
    completed: false,
    important: false,
    pinned: false,
    priority: 'low',
    dueDate: '2026-11-20',
    categoryId: 'c2',
    sortOrder: 0,
    createdAt: '2026-11-19T09:00:00.000Z',
    updatedAt: '2026-11-19T09:00:00.000Z',
    deletedAt: null,
    subtasks: [],
  },
  {
    id: 't3',
    title: 'Fatura öde',
    notes: 'Elektrik',
    completed: true,
    important: false,
    pinned: false,
    priority: 'normal',
    dueDate: '2026-11-18',
    categoryId: 'c2',
    sortOrder: 2,
    createdAt: '2026-11-18T10:00:00.000Z',
    updatedAt: '2026-11-18T10:00:00.000Z',
    deletedAt: null,
    subtasks: [],
  },
];

test('filterAndSortTodos handles Turkish case-insensitive search and subtasks', () => {
  const res = filterAndSortTodos({
    todos: sampleTodos,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: 'istanbul',
    sortBy: 'manual',
    todayStr: '2026-11-19',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0]?.id, 't1');

  const subRes = filterAndSortTodos({
    todos: sampleTodos,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: 'kapak',
    sortBy: 'manual',
    todayStr: '2026-11-19',
  });
  assert.equal(subRes.length, 1);
  assert.equal(subRes[0]?.id, 't1');
});

test('filterAndSortTodos sorts by priority while keeping completed at the bottom', () => {
  const res = filterAndSortTodos({
    todos: sampleTodos,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'priority',
    todayStr: '2026-11-19',
  });
  assert.deepEqual(
    res.map((t) => t.id),
    ['t1', 't2', 't3'],
  );
});

test('computeViewCounts tallies smart views and categories accurately', () => {
  const counts = computeViewCounts(sampleTodos, sampleCategories, '2026-11-19');
  assert.equal(counts.smart.all, 2);
  assert.equal(counts.smart.today, 1);
  assert.equal(counts.smart.important, 1);
  assert.equal(counts.smart.completed, 1);
  assert.equal(counts.categories.c1, 1);
  assert.equal(counts.categories.c2, 1);
});

test('formatDueDateLabel identifies Bugün, Yarın, Dün, and overdue state', () => {
  assert.deepEqual(formatDueDateLabel('2026-11-19', '2026-11-19'), {
    label: 'Bugün',
    isOverdue: false,
    isToday: true,
  });
  assert.deepEqual(formatDueDateLabel(addDaysToDateString('2026-11-19', 1), '2026-11-19'), {
    label: 'Yarın',
    isOverdue: false,
    isToday: false,
  });
  assert.deepEqual(formatDueDateLabel('2026-11-18', '2026-11-19'), {
    label: 'Dün',
    isOverdue: true,
    isToday: false,
  });
});

test('formatDueDateLabel handles invalid dates safely without throwing RangeError', () => {
  assert.equal(isValidIsoDateString('2026-11-19'), true);
  assert.equal(isValidIsoDateString('2026-02-31'), false);
  assert.equal(isValidIsoDateString('not-a-date'), false);
  assert.equal(formatDueDateLabel('2026-99-99', '2026-11-19'), null);
  assert.equal(formatDueDateLabel('invalid', '2026-11-19'), null);
});

test('20 solid color presets + 24 gradient presets enforce WCAG 2.2 AA contrast and match-icon/match-theme cycle guard', () => {
  assert.equal(COLOR_THEME_PRESETS.length, 20, 'Must expose all 20 solid color presets');
  assert.equal(GRADIENT_PRESETS.length, 24, 'Must expose all 24 gradient presets');

  for (const preset of COLOR_THEME_PRESETS) {
    assert.equal(
      isValidThemeId(`palette-${preset.id}`),
      true,
      `Missing theme palette-${preset.id}`,
    );
    for (const mode of ['light', 'dark'] as const) {
      const resolved = resolveTheme({
        themeMode: mode,
        themeId: `palette-${preset.id}`,
      });
      assert.ok(resolved.bg.startsWith('#') && resolved.accent.startsWith('#'));
      assert.ok(
        computeContrastRatio(resolved.text, resolved.bg) >= 4.5,
        `Text contrast below 4.5 for palette-${preset.id} (${mode})`,
      );
      assert.ok(
        computeContrastRatio(resolved.accentFg, resolved.accent) >= 4.5,
        `Accent button contrast below 4.5 for palette-${preset.id} (${mode})`,
      );
    }
  }

  for (const grad of GRADIENT_PRESETS) {
    assert.equal(isValidThemeId('gradient'), true);
    for (const mode of ['light', 'dark'] as const) {
      const resolved = resolveTheme({
        themeMode: mode,
        themeId: 'gradient',
        themeGradient: { from: grad.from, to: grad.to, stops: grad.stops, angle: grad.angle },
      });
      assert.equal(resolved.isGradient, true);
      assert.ok(resolved.bgGradient.includes('linear-gradient'));
      assert.ok(computeContrastRatio(resolved.text, resolved.bg) >= 4.5);
      assert.ok(
        computeContrastRatio(resolved.accentFg, resolved.accent) >= 4.5,
        `Gradient CTA contrast below 4.5 for ${grad.id} (${mode})`,
      );
      if (grad.id === 'ocean') {
        assert.equal(
          resolved.accentFg,
          '#ffffff',
          `Ocean theme buttons must use pure white foreground (${mode})`,
        );
      }
    }
  }

  // Cycle guard: match-icon <-> match-theme never infinite-loops and resolves cleanly
  const cycleIcon = {
    mode: 'match-theme' as const,
    presetId: 'black' as const,
    customHex: '#3b82f6',
    gradient: {
      from: '#3b82f6',
      to: '#14b8a6',
      stops: ['#3b82f6', '#14b8a6'],
      angle: 135 as const,
    },
  };
  const safeTheme = resolveTheme({
    themeMode: 'dark',
    themeId: 'match-icon',
    appIcon: cycleIcon,
  });
  assert.ok(safeTheme.bg.startsWith('#'));
  const safeIcon = resolveAppIcon(cycleIcon, safeTheme);
  assert.ok(safeIcon.bg.startsWith('#'));
});

test('CATEGORY_COLORS has 8 primary/secondary colors including white, and normalizeHexColor validates HEX codes', () => {
  assert.equal(CATEGORY_COLORS.length, 8);
  const hexes = CATEGORY_COLORS.map((c) => c.hex.toLowerCase());
  assert.equal(new Set(hexes).size, 8);
  assert.ok(hexes.includes('#ffffff'), 'White must be included in CATEGORY_COLORS');
  assert.ok(hexes.includes('#dc2626'), 'Red primary must be included');
  assert.ok(hexes.includes('#2563eb'), 'Blue primary must be included');
  assert.ok(hexes.includes('#eab308'), 'Yellow primary must be included');

  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor('ff00aa'), '#ff00aa');
  assert.equal(normalizeHexColor('#00C2A8'), '#00c2a8');
  assert.equal(normalizeHexColor('zzz'), null);
  assert.equal(normalizeHexColor('#12'), null);
  assert.equal(normalizeHexColor(''), null);
});

test('Windows Acrylic and Mica keep all surfaces strictly neutral glass while coloring only accents, leaving Opaque mode untouched', () => {
  for (const mode of ['dark', 'light'] as const) {
    const neutralRef = resolveTheme({
      themeMode: mode,
      themeId: 'palette-black',
      windowBackdrop: 'none',
    });

    for (const backdrop of ['acrylic', 'mica'] as const) {
      for (const themeId of [
        'palette-black',
        'palette-purple',
        'palette-green',
        'custom',
        'gradient',
      ] as const) {
        const resolved = resolveTheme({
          themeMode: mode,
          themeId,
          windowBackdrop: backdrop,
          customThemeColor: '#e11d48',
          themeGradient: { from: '#9333ea', to: '#c8a2c8', angle: 135 },
        });
        assert.equal(resolved.backdrop, backdrop);
        assert.equal(resolved.id, themeId);
        // Every structural surface MUST stay pure neutral glass (zero theme-color background tint)
        assert.equal(resolved.bg, neutralRef.bg);
        assert.equal(resolved.surface, neutralRef.surface);
        assert.equal(resolved.surfaceMuted, neutralRef.surfaceMuted);
        assert.equal(resolved.surfaceHover, neutralRef.surfaceHover);
        assert.equal(resolved.border, neutralRef.border);
        assert.equal(resolved.borderStrong, neutralRef.borderStrong);
        assert.equal(resolved.text, neutralRef.text);
        assert.equal(resolved.bgGradient, 'none');
        assert.equal(resolved.surfaceGradient, 'none');

        if (themeId !== 'palette-black') {
          assert.notEqual(
            resolved.accent.toLowerCase(),
            neutralRef.accent.toLowerCase(),
            `Accent must reflect chosen color ${themeId} in ${backdrop} (${mode})`,
          );
        }
        if (themeId === 'gradient') {
          assert.equal(resolved.isGradient, true);
          assert.ok(resolved.accentGradient.startsWith('linear-gradient('));
        }
        assert.ok(
          computeContrastRatio(resolved.text, resolved.bg) >= 4.5,
          `Backdrop fallback text contrast < 4.5 for ${themeId}+${backdrop} (${mode})`,
        );
        assert.ok(
          computeContrastRatio(resolved.accentFg, resolved.accent) >= 4.5,
          `Backdrop accent contrast < 4.5 for ${themeId}+${backdrop} (${mode})`,
        );
      }
    }

    // Opaque mode (windowBackdrop: 'none') MUST remain untouched with full tinted surfaces & gradients
    const opaquePurple = resolveTheme({
      themeMode: mode,
      themeId: 'palette-purple',
      windowBackdrop: 'none',
    });
    assert.equal(opaquePurple.backdrop, 'none');
    assert.notEqual(opaquePurple.surface, neutralRef.surface);

    const opaqueGradient = resolveTheme({
      themeMode: mode,
      themeId: 'gradient',
      windowBackdrop: 'none',
      themeGradient: { from: '#9333ea', to: '#c8a2c8', angle: 135 },
    });
    assert.equal(opaqueGradient.backdrop, 'none');
    assert.ok(opaqueGradient.bgGradient.startsWith('linear-gradient('));
    assert.ok(opaqueGradient.surfaceGradient.startsWith('linear-gradient('));
  }

  // Legacy backdrop-acrylic / backdrop-mica IDs gracefully migrate to neutral monochrome (not blue)
  const legacyAcrylic = resolveTheme({ themeMode: 'dark', themeId: 'backdrop-acrylic' });
  assert.equal(legacyAcrylic.backdrop, 'acrylic');
  assert.equal(legacyAcrylic.id, 'palette-black');
  assert.notEqual(legacyAcrylic.accent.toLowerCase(), '#0067c0');

  const legacyMica = resolveTheme({ themeMode: 'light', themeId: 'backdrop-mica' });
  assert.equal(legacyMica.backdrop, 'mica');
  assert.equal(legacyMica.id, 'palette-black');
  assert.notEqual(legacyMica.accent.toLowerCase(), '#005fb8');

  // Verify left sidebar glass parity, non-destructive modal scrim blur (zero workspace fade-out), frosted popovers, and toast layering
  const appSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8');
  assert.ok(appSrc.includes('data-workspace-shell="true"'));
  assert.ok(appSrc.includes('data-workspace-main="true"'));
  // ToastContainer must render AFTER SettingsModal (outside data-workspace-shell) so modal scrim never covers toasts
  assert.ok(
    appSrc.indexOf('<ToastContainer') > appSrc.indexOf('<SettingsModal'),
    'ToastContainer must render outside data-workspace-shell so settings toasts stay crisp and visible',
  );
  assert.ok(cssSrc.includes('.ag-modal-scrim'));
  assert.ok(cssSrc.includes('backdrop-filter: blur(2px) !important;'));
  assert.equal(
    cssSrc.includes('opacity: 0.14'),
    false,
    'Glass modal overlay must never fade [data-workspace-shell] to pale washed-out fog',
  );
  assert.equal(
    cssSrc.includes('saturate('),
    false,
    'Glass overlays must not apply saturate() brightness/glow boost',
  );
  assert.equal(
    cssSrc.includes('inset 0 1px 0'),
    false,
    'Glass overlays must not apply glossy inset white top shine',
  );
  assert.ok(cssSrc.includes('rgba(18, 19, 24, 0.9)'));
  assert.ok(cssSrc.includes('rgba(22, 23, 28, 0.92)'));
  assert.equal(
    /\[data-modal-surface="true"\]\s+\[data-gradient-feathered="left"\][^}]*rgba\(0,\s*0,\s*0,\s*0\.16\)/.test(
      cssSrc,
    ),
    false,
    'Settings left rail must not stack an opaque dark slab over glass modals',
  );
});

test('QA regression: trailing + shortcut, TR error sanitization, and multi-day overdue reminder', () => {
  // 1. Trailing '+' shortcut normalization must preserve the '+' key as '='
  assert.equal(normalizeShortcutString('Ctrl++'), 'Ctrl+=');
  assert.equal(normalizeShortcutString('Ctrl+Shift++'), 'Ctrl+Shift+=');
  assert.equal(normalizeShortcutString('+'), '=');

  // 2. Raw non-localized technical errors must NEVER leak directly in Turkish locale
  assert.equal(
    localizeErrorMessage(
      new Error('SQLITE_BUSY: database is locked at src-tauri/src/db/mod.rs:42'),
      'İşlem başarısız',
      'tr',
      TR_DICTIONARY,
    ),
    'İşlem başarısız',
  );
  // Explicit user-safe ApiLocalizedError messages still display
  assert.equal(
    localizeErrorMessage(
      new ApiLocalizedError('Başlık boş olamaz'),
      'İşlem başarısız',
      'tr',
      TR_DICTIONARY,
    ),
    'Başlık boş olamaz',
  );

  // 3. Timed tasks overdue by more than 24 hours must still produce an overdue reminder
  const now = new Date(2026, 11, 20, 12, 0, 0);
  const oldOverdueTodo: Todo = {
    id: 'old-overdue-1',
    title: 'Multi-day overdue task',
    notes: '',
    completed: false,
    important: false,
    pinned: false,
    priority: 'high',
    startDate: null,
    dueDate: '2026-12-17',
    dueTime: '09:00',
    tags: [],
    categoryId: null,
    sortOrder: 0,
    subtasks: [],
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    deletedAt: null,
  };
  const candidates = evaluateTaskReminders([oldOverdueTodo], now, 15);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0]?.kind, 'due');
  assert.equal(candidates[0]?.reminderKey, 'overdue:old-overdue-1:2026-12-20');
});

test('Light Mode Opaque genuinely tints backgrounds for vivid & custom light/pastel colors while keeping high contrast', () => {
  const vividPresets = [
    'palette-red',
    'palette-blue',
    'palette-purple',
    'palette-green',
    'palette-beige',
    'palette-cream',
    'palette-lilac',
    'palette-gray',
  ] as const;

  for (const themeId of vividPresets) {
    const resolved = resolveTheme({
      themeMode: 'light',
      themeId,
      windowBackdrop: 'none',
    });
    assert.notEqual(
      resolved.bg.toLowerCase(),
      '#ffffff',
      `${themeId} in Light Opaque mode must tint bg instead of pure #ffffff`,
    );
    assert.notEqual(resolved.surface.toLowerCase(), resolved.bg.toLowerCase());
    assert.notEqual(resolved.border.toLowerCase(), resolved.bg.toLowerCase());
    assert.ok(
      computeContrastRatio(resolved.text, resolved.bg) >= 7.0,
      `${themeId} text/bg contrast < 7.0`,
    );
    assert.ok(
      computeContrastRatio(resolved.text, resolved.surface) >= 7.0,
      `${themeId} text/surface contrast < 7.0`,
    );
    assert.ok(
      computeContrastRatio(resolved.accentFg, resolved.accent) >= 4.5,
      `${themeId} auto accentFg contrast < 4.5`,
    );
  }

  // Custom light/pastel colors (including soft tints & neutral light grays) must apply directly to bg
  const customPastels = [
    '#fef2f2',
    '#fce7f3',
    '#e0f2fe',
    '#dcfce7',
    '#ffedd5',
    '#ede9fe',
    '#e8dfd5',
    '#e5e5e5',
  ];
  for (const hex of customPastels) {
    const resolved = resolveTheme({
      themeMode: 'light',
      themeId: 'custom',
      customThemeColor: hex,
      windowBackdrop: 'none',
    });
    assert.notEqual(
      resolved.bg.toLowerCase(),
      '#ffffff',
      `Custom light color ${hex} must not collapse into pure #ffffff`,
    );
    assert.notEqual(resolved.surface.toLowerCase(), resolved.bg.toLowerCase());
    assert.notEqual(resolved.surfaceMuted.toLowerCase(), resolved.surface.toLowerCase());
    assert.ok(
      computeContrastRatio(resolved.text, resolved.bg) >= 7.0,
      `Custom light ${hex} text/bg contrast < 7.0`,
    );
    assert.ok(
      computeContrastRatio(resolved.accentFg, resolved.accent) >= 4.5,
      `Custom light ${hex} accent button contrast < 4.5`,
    );
    assert.ok(
      computeContrastRatio(resolved.accent, resolved.bg) >= 1.5,
      `Custom light ${hex} accent button must remain clearly distinguishable from bg`,
    );
  }

  // Monochrome Black & White presets stay crisp pure white canvas in Light Mode
  const monoBlack = resolveTheme({
    themeMode: 'light',
    themeId: 'palette-black',
    windowBackdrop: 'none',
  });
  assert.equal(monoBlack.bg, '#ffffff');
});

test('Button Text Color mode overrides accentFg across Opaque, Acrylic, Mica, Solid, Custom, and Gradient themes', () => {
  for (const backdrop of ['none', 'acrylic', 'mica'] as const) {
    const whiteBtn = resolveTheme({
      themeMode: 'light',
      themeId: 'palette-red',
      windowBackdrop: backdrop,
      buttonTextColorMode: 'white',
    });
    assert.equal(whiteBtn.accentFg, '#ffffff');

    const blackBtn = resolveTheme({
      themeMode: 'dark',
      themeId: 'gradient',
      windowBackdrop: backdrop,
      themeGradient: { from: '#3b82f6', to: '#14b8a6', stops: ['#3b82f6', '#14b8a6'], angle: 135 },
      buttonTextColorMode: 'black',
    });
    assert.equal(blackBtn.accentFg, '#000000');

    const customBtn = resolveTheme({
      themeMode: 'light',
      themeId: 'custom',
      customThemeColor: '#1d4ed8',
      windowBackdrop: backdrop,
      buttonTextColorMode: 'custom',
      customButtonTextColor: '#FACC15',
    });
    assert.equal(customBtn.accentFg, '#facc15');
  }

  // Invalid custom HEX falls back safely to auto WCAG foreground
  const autoRef = resolveTheme({
    themeMode: 'dark',
    themeId: 'palette-blue',
    buttonTextColorMode: 'auto',
  });
  const fallbackCustom = resolveTheme({
    themeMode: 'dark',
    themeId: 'palette-blue',
    buttonTextColorMode: 'custom',
    customButtonTextColor: 'not-a-hex',
  });
  assert.equal(fallbackCustom.accentFg, autoRef.accentFg);
});

test('AP-01/AP-06: button text contrast diagnostics & bare gradient brand mark contrast guards', () => {
  const blackOnBlack = resolveTheme({
    themeMode: 'light',
    themeId: 'palette-black',
    windowBackdrop: 'none',
    buttonTextColorMode: 'black',
  });
  const blackInfo = computeButtonTextContrastInfo(blackOnBlack);
  assert.equal(blackInfo.isLowContrast, true);
  assert.equal(blackInfo.isCritical, true);
  assert.ok(blackInfo.ratio <= 1.2);
  assert.equal(blackOnBlack.accentFgAuto, '#ffffff');

  const autoBlack = resolveTheme({
    themeMode: 'light',
    themeId: 'palette-black',
    windowBackdrop: 'none',
    buttonTextColorMode: 'auto',
  });
  const autoInfo = computeButtonTextContrastInfo(autoBlack);
  assert.equal(autoInfo.isLowContrast, false);
  assert.ok(autoInfo.ratio >= 4.5);

  const ivoryGold = GRADIENT_PRESETS.find((g) => g.id === 'ivory-gold');
  const obsidianCrimson = GRADIENT_PRESETS.find((g) => g.id === 'obsidian-crimson');
  assert.ok(ivoryGold && obsidianCrimson);

  const bareLightStops = resolveBareBrandGradientStops([...ivoryGold.stops], false);
  for (const stop of bareLightStops) {
    assert.ok(
      computeContrastRatio(stop, '#ffffff') >= 3.2,
      `Ivory Gold bare light stop ${stop} contrast against #ffffff < 3.2`,
    );
  }

  const bareDarkStops = resolveBareBrandGradientStops([...obsidianCrimson.stops], true);
  for (const stop of bareDarkStops) {
    assert.ok(
      computeContrastRatio(stop, '#0c0d10') >= 3.2,
      `Obsidian Crimson bare dark stop ${stop} contrast against #0c0d10 < 3.2`,
    );
  }
});

test('AP-05/AP-08/AP-11: CSS collapsible keyboard visibility, reduced-motion selector, and zero hover zoom', () => {
  const root = path.resolve(process.cwd());
  const css = fs.readFileSync(path.join(root, 'src', 'index.css'), 'utf8');

  assert.match(css, /\.app-collapsible\s*\{[\s\S]*?visibility:\s*hidden;/);
  assert.match(
    css,
    /\.app-collapsible\[data-open=["']true["']\]\s*\{[\s\S]*?visibility:\s*visible;/,
  );

  assert.equal(css.includes('html.reduced-motion'), false);
  assert.match(css, /html\.reduce-motion\s+\.ag-collapse/);
  assert.match(css, /transition-delay:\s*0ms\s*!important/);

  const checkedFiles = [
    'src/components/settings/GradientStudio.tsx',
    'src/components/settings/GeneralSettingsTab.tsx',
    'src/components/sidebar/SidebarCategoryList.tsx',
    'src/components/welcome/WelcomeThemeStep.tsx',
    'src/components/welcome/WelcomeIconStep.tsx',
  ];
  for (const rel of checkedFiles) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.equal(
      /\b(?:hover:|group-hover:|active:)?scale-(?:105|110|115|125|\[1\.04\])\b/.test(src),
      false,
      `${rel} must not contain hover/active scale zoom classes`,
    );
  }
});

test('VA-07/VA-08 & APCA: optimal button text readability and zero WCAG contrast regressions across all themes', () => {
  // Perceptually crisp white button ink on medium/saturated themes (including Light Gray!)
  for (const id of [
    'palette-gray',
    'palette-red',
    'palette-blue',
    'palette-orange',
    'palette-pink',
    'palette-khaki',
  ] as const) {
    for (const mode of ['light', 'dark'] as const) {
      const t = resolveTheme({ themeId: id, themeMode: mode, windowBackdrop: 'none' });
      assert.equal(
        t.accentFg,
        '#ffffff',
        `${id} (${mode}) must default to crisp white button text`,
      );
      assert.ok(
        computeContrastRatio(t.accent, t.accentFg) >= 4.5,
        `${id} (${mode}) white button text must satisfy WCAG AA >= 4.5`,
      );
    }
  }

  // Bright/light hues keep vibrant hue + crisp dark ink
  for (const id of ['palette-yellow', 'palette-beige', 'palette-gold', 'palette-lilac'] as const) {
    const t = resolveTheme({ themeId: id, themeMode: 'light', windowBackdrop: 'none' });
    assert.equal(t.accentFg, '#09090b', `${id} (light) must keep crisp dark button ink`);
    assert.ok(computeContrastRatio(t.accent, t.accentFg) >= 4.5);
  }

  // VA-07: Dark mode cream/navy surfaceMuted contrast & Light custom #cccccc separation
  const darkCream = resolveTheme({
    themeId: 'palette-cream',
    themeMode: 'dark',
    windowBackdrop: 'none',
  });
  assert.ok(computeContrastRatio(darkCream.textMuted, darkCream.surfaceMuted) >= 4.5);
  const darkNavy = resolveTheme({
    themeId: 'palette-navy',
    themeMode: 'dark',
    windowBackdrop: 'none',
  });
  assert.ok(computeContrastRatio(darkNavy.accentText, darkNavy.surfaceMuted) >= 4.5);
  const lightMidGray = resolveTheme({
    themeId: 'custom',
    themeMode: 'light',
    customThemeColor: '#cccccc',
    windowBackdrop: 'none',
  });
  assert.ok(computeContrastRatio(lightMidGray.accent, lightMidGray.bg) >= 2.0);
  assert.ok(computeContrastRatio(lightMidGray.accent, lightMidGray.accentFg) >= 4.5);

  // VA-08: All 24 gradients bare brand mark passes >= 3.0 against actual header bgStops[0]
  for (const mode of ['light', 'dark'] as const) {
    for (const g of GRADIENT_PRESETS) {
      const t = resolveTheme({
        themeId: 'gradient',
        themeMode: mode,
        themeGradient: g,
        windowBackdrop: 'none',
      });
      const bg0 = t.bgStops?.[0] ?? t.bg;
      const adjusted = resolveBareBrandGradientStops(g.stops, mode === 'dark', bg0);
      for (const s of adjusted) {
        assert.ok(
          computeContrastRatio(s, bg0) >= 3.0,
          `${g.id} (${mode}) bare brand stop ${s} on ${bg0} < 3.0`,
        );
      }
      assert.ok(computeContrastRatio(t.accent, t.accentFg) >= 4.5);
    }
  }
});

test('Active Windows Glass/Mica CSS overrides inline documentElement tokens with !important', () => {
  const css = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
  const darkBlock = css.match(
    /html\.dark\[data-theme-backdrop-active="true"\]:not\(\.high-contrast\)\s*\{([^}]+)\}/,
  )?.[1];
  const lightBlock = css.match(
    /html\[data-theme-mode="light"\]\[data-theme-backdrop-active="true"\]:not\(\.high-contrast\)\s*\{([^}]+)\}/,
  )?.[1];
  assert.ok(darkBlock, 'Dark backdrop token block must exist in src/index.css');
  assert.ok(lightBlock, 'Light backdrop token block must exist in src/index.css');

  for (const token of [
    '--app-border',
    '--app-border-strong',
    '--app-text-muted',
    '--app-accent-soft',
  ]) {
    assert.match(
      darkBlock,
      new RegExp(`${token}:[^;]+!important;`),
      `Dark glass ${token} must use !important to beat inline style tokens on <html>`,
    );
    assert.match(
      lightBlock,
      new RegExp(`${token}:[^;]+!important;`),
      `Light glass ${token} must use !important to beat inline style tokens on <html>`,
    );
  }
});
