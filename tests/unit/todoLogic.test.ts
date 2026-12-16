import assert from 'node:assert/strict';
import test from 'node:test';
import type { Category, Todo } from '../../src/types';
import {
  CATEGORY_COLORS,
  COLOR_THEME_PRESETS,
  computeContrastRatio,
  GRADIENT_PRESETS,
  isValidThemeId,
  normalizeHexColor,
  resolveAppIcon,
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

test('Windows Acrylic and Mica combine cleanly with any color, custom HEX, gradient, and legacy IDs without forcing blue', () => {
  for (const backdrop of ['acrylic', 'mica'] as const) {
    for (const themeId of [
      'palette-black',
      'palette-purple',
      'palette-green',
      'custom',
      'gradient',
    ] as const) {
      for (const mode of ['dark', 'light'] as const) {
        const resolved = resolveTheme({
          themeMode: mode,
          themeId,
          windowBackdrop: backdrop,
          customThemeColor: '#e11d48',
        });
        assert.equal(resolved.backdrop, backdrop);
        assert.equal(resolved.id, themeId);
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
});
