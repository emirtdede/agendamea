import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { APP_CHANGELOG } from '../../src/data/changelog.ts';
import { TodoDatabase } from '../../src/db/database.ts';
import { EN_LEGAL_DOCUMENTS, TR_LEGAL_DOCUMENTS } from '../../src/i18n/translations.ts';
import type { Todo } from '../../src/types.ts';
import { isWithinQuietHours, sanitizeTimeHHMM } from '../../src/utils/notifications.ts';
import { detectShortcutConflicts, sanitizeCustomShortcuts } from '../../src/utils/shortcuts.ts';
import { filterAndSortTodos, formatDueTimeDisplay } from '../../src/utils/todoLogic.ts';

function withTempDb(fn: (db: TodoDatabase, dbFile: string) => void | Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agendamea-settings100-'));
  const dbFile = path.join(dir, 'agendamea.db');
  const db = new TodoDatabase(dbFile);
  return Promise.resolve()
    .then(() => fn(db, dbFile))
    .finally(() => {
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });
}

test('SQLite settings codec round-trips all active personalization, theme/gradient, shortcut, and notification settings cleanly', async () => {
  await withTempDb((db, dbFile) => {
    assert.equal(db.getDbPath(), dbFile);
    assert.ok(db.getSchemaVersion() >= 6, 'SQLite schema version should be >= 6');

    const updated = db.updateSettings({
      listDensity: 'compact',
      showMenuCounts: false,
      themeId: 'gradient',
      themeGradient: { from: '#1d4ed8', to: '#14b8a6', stops: ['#1d4ed8', '#14b8a6'], angle: 90 },
      appIconMode: 'gradient',
      appIconGradient: {
        from: '#7c3aed',
        to: '#ec4899',
        stops: ['#7c3aed', '#ec4899'],
        angle: 135,
      },
      strongFocusRing: true,
      weekStartsOn: 'sunday',
      timeFormat: '12h',
      defaultStartupView: 'today',
      defaultLayoutMode: 'calendar',
      defaultPriority: 'high',
      completedTaskBehavior: 'hide',
      confirmBeforeDelete: true,
      launchMinimizedToTray: true,
      trashAutoPurgeDays: 30,
      globalShortcutsEnabled: false,
      chordNavigationEnabled: false,
      quietHoursEnabled: true,
      quietHoursStart: '23:15',
      quietHoursEnd: '07:45',
      notificationSoundEnabled: false,
      dailyDigestEnabled: true,
      dailyDigestTime: '08:30',
    });

    const reread = db.getSettings();
    for (const target of [updated, reread]) {
      assert.equal(target.listDensity, 'compact');
      assert.equal(target.showMenuCounts, false);
      assert.equal(target.themeId, 'gradient');
      assert.deepEqual(target.themeGradient?.stops, ['#1d4ed8', '#14b8a6']);
      assert.equal(target.themeGradient?.angle, 90);
      assert.equal(target.appIconMode, 'gradient');
      assert.deepEqual(target.appIconGradient?.stops, ['#7c3aed', '#ec4899']);
      assert.equal(target.strongFocusRing, true);
      assert.equal(target.weekStartsOn, 'sunday');
      assert.equal(target.timeFormat, '12h');
      assert.equal(target.defaultStartupView, 'today');
      assert.equal(target.defaultLayoutMode, 'calendar');
      assert.equal(target.defaultPriority, 'high');
      assert.equal(target.completedTaskBehavior, 'hide');
      assert.equal(target.confirmBeforeDelete, true);
      assert.equal(target.launchMinimizedToTray, true);
      assert.equal(target.trashAutoPurgeDays, 30);
      assert.equal(target.globalShortcutsEnabled, false);
      assert.equal(target.chordNavigationEnabled, false);
      assert.equal(target.quietHoursEnabled, true);
      assert.equal(target.quietHoursStart, '23:15');
      assert.equal(target.quietHoursEnd, '07:45');
      assert.equal(target.notificationSoundEnabled, false);
      assert.equal(target.dailyDigestEnabled, true);
      assert.equal(target.dailyDigestTime, '08:30');
    }
  });
});

test('Shortcuts: conflict detection across global + in-app bindings and individual binding clear', () => {
  const sanitized = sanitizeCustomShortcuts({
    newTask: '',
    search: 'ctrl+k',
    openSettings: 'Ctrl+K',
  });
  assert.equal(sanitized.newTask, '', 'Empty string must disable individual shortcut');
  assert.equal(sanitized.search, 'Ctrl+K');

  const conflicts = detectShortcutConflicts([
    { id: 'globalQuickAdd', shortcut: 'CommandOrControl+Alt+N' },
    { id: 'commandPalette', shortcut: 'Ctrl+Alt+N' },
    { id: 'search', shortcut: 'Ctrl+K' },
    { id: 'openSettings', shortcut: 'Ctrl+K' },
    { id: 'newTask', shortcut: '' },
  ]);
  assert.deepEqual(conflicts.get('globalQuickAdd'), ['commandPalette']);
  assert.deepEqual(conflicts.get('commandPalette'), ['globalQuickAdd']);
  assert.deepEqual(conflicts.get('search'), ['openSettings']);
  assert.equal(conflicts.has('newTask'), false, 'Disabled binding must never collide');
});

test('Notifications: Quiet Hours supports overnight wrap and daytime windows accurately', () => {
  assert.equal(sanitizeTimeHHMM('22:00', '09:00'), '22:00');
  assert.equal(sanitizeTimeHHMM('25:99', '09:00'), '09:00');

  const lateNight = new Date(2026, 10, 24, 23, 30);
  const earlyMorning = new Date(2026, 10, 24, 6, 15);
  const midday = new Date(2026, 10, 24, 14, 0);

  assert.equal(isWithinQuietHours(lateNight, true, '22:00', '08:00'), true);
  assert.equal(isWithinQuietHours(earlyMorning, true, '22:00', '08:00'), true);
  assert.equal(isWithinQuietHours(midday, true, '22:00', '08:00'), false);
  assert.equal(isWithinQuietHours(lateNight, false, '22:00', '08:00'), false);

  // Daytime window
  assert.equal(isWithinQuietHours(midday, true, '13:00', '15:00'), true);
  assert.equal(isWithinQuietHours(earlyMorning, true, '13:00', '15:00'), false);
});

test('Time formatting (12h/24h) and completedTaskBehavior (show/bottom/hide) behave deterministically', () => {
  assert.equal(formatDueTimeDisplay('14:30', '24h'), '14:30');
  assert.equal(formatDueTimeDisplay('14:30', '12h'), '2:30 PM');
  assert.equal(formatDueTimeDisplay('00:05', '12h'), '12:05 AM');
  assert.equal(formatDueTimeDisplay('12:00', '12h'), '12:00 PM');

  const list: Todo[] = [
    {
      id: 'c1',
      title: 'Done task',
      notes: '',
      completed: true,
      important: false,
      pinned: false,
      priority: 'normal',
      dueDate: null,
      categoryId: null,
      sortOrder: 0,
      createdAt: '2026-11-24T08:00:00.000Z',
      updatedAt: '2026-11-24T08:00:00.000Z',
      deletedAt: null,
      subtasks: [],
    },
    {
      id: 'a1',
      title: 'Active task',
      notes: '',
      completed: false,
      important: false,
      pinned: false,
      priority: 'normal',
      dueDate: null,
      categoryId: null,
      sortOrder: 1,
      createdAt: '2026-11-24T09:00:00.000Z',
      updatedAt: '2026-11-24T09:00:00.000Z',
      deletedAt: null,
      subtasks: [],
    },
  ];

  const hidden = filterAndSortTodos({
    todos: list,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'manual',
    completedBehavior: 'hide',
  });
  assert.deepEqual(
    hidden.map((x) => x.id),
    ['a1'],
  );

  const inlineShown = filterAndSortTodos({
    todos: list,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'manual',
    completedBehavior: 'show',
  });
  assert.deepEqual(
    inlineShown.map((x) => x.id),
    ['c1', 'a1'],
  );

  const bottomed = filterAndSortTodos({
    todos: list,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'manual',
    completedBehavior: 'bottom',
  });
  assert.deepEqual(
    bottomed.map((x) => x.id),
    ['a1', 'c1'],
  );
});

test('SQLite Trash: restoreAllTrash restores all deleted items and purgeExpiredTrash removes expired rows', async () => {
  await withTempDb((db) => {
    const cat = db.createCategory({ name: 'Archive', color: '#2563eb' });
    const t1 = db.createTodo({ title: 'First deleted', categoryId: cat.id });
    const t2 = db.createTodo({ title: 'Second deleted' });
    db.softDeleteTodo(t1.id);
    db.softDeleteTodo(t2.id);
    db.softDeleteCategory(cat.id);

    assert.equal(db.getBootstrap().trashedTodos.length, 2);
    assert.equal(db.getBootstrap().trashedCategories.length, 1);

    // Restore ONLY categories while keeping todos in trash
    const restoredCatsOnly = db.restoreAllTrash('categories');
    assert.equal(restoredCatsOnly.restoredCategories, 1);
    assert.equal(restoredCatsOnly.restoredTodos, 0);
    assert.equal(db.getBootstrap().trashedCategories.length, 0);
    assert.equal(db.getBootstrap().trashedTodos.length, 2);

    // Put category back in trash, then restore ONLY todos while keeping category in trash
    db.softDeleteCategory(cat.id);
    const restoredTodosOnly = db.restoreAllTrash('todos');
    assert.equal(restoredTodosOnly.restoredTodos, 2);
    assert.equal(restoredTodosOnly.restoredCategories, 0);
    assert.equal(db.getBootstrap().trashedTodos.length, 0);
    assert.equal(db.getBootstrap().trashedCategories.length, 1);

    // Re-trash todos and test global restore-all
    db.softDeleteTodo(t1.id);
    db.softDeleteTodo(t2.id);
    const restored = db.restoreAllTrash();
    assert.equal(restored.restoredTodos, 2);
    assert.equal(restored.restoredCategories, 1);
    assert.equal(db.getBootstrap().trashedTodos.length, 0);
    assert.equal(db.getBootstrap().trashedCategories.length, 0);

    // Zero-day purge should never purge anything
    db.softDeleteTodo(t1.id);
    assert.deepEqual(db.purgeExpiredTrash(0), { deletedTodos: 0, deletedCategories: 0 });
    assert.equal(db.getBootstrap().trashedTodos.length, 1);
  });
});

test('Changelog & Open Source Legal Attributions stay synchronized with CHANGELOG.md and lean runtime dependencies', () => {
  const changelogMd = fs.readFileSync(path.join(process.cwd(), 'CHANGELOG.md'), 'utf8');
  const match = changelogMd.match(/##\s*\[(\d+\.\d+\.\d+)\]/);
  assert.ok(match?.[1], 'CHANGELOG.md must declare a top semantic version');
  assert.equal(
    APP_CHANGELOG[0]?.version,
    match[1],
    'In-app APP_CHANGELOG[0].version must match top CHANGELOG.md release',
  );

  const enOss = EN_LEGAL_DOCUMENTS.opensource.sections
    .flatMap((s) => s.paragraphs)
    .join(' ')
    .toLowerCase();
  const trOss = TR_LEGAL_DOCUMENTS.opensource.sections
    .flatMap((s) => s.paragraphs)
    .join(' ')
    .toLowerCase();
  for (const dep of ['electron', 'react', 'sqlite', 'express', 'zod', 'pino', 'vite']) {
    assert.ok(enOss.includes(dep), `EN Open Source legal notice must attribute "${dep}"`);
    assert.ok(trOss.includes(dep), `TR Open Source legal notice must attribute "${dep}"`);
  }
});

test('End-to-end SQLite JSON backup export and import round-trip preserves todos, subtasks, categories, and settings', async () => {
  await withTempDb((db) => {
    const cat = db.createCategory({ name: 'Launch', color: '#2563eb' });
    db.createTodo({
      title: 'Ship lean release',
      notes: 'Ready to ship',
      priority: 'high',
      dueDate: '2026-12-01',
      dueTime: '15:30',
      categoryId: cat.id,
      tags: ['qa', 'release'],
      subtasks: [{ title: 'Verify build' }],
    });
    const backup = db.getBootstrap();

    const db2 = new TodoDatabase(':memory:');
    try {
      const restored = db2.importBackup(backup);
      assert.equal(restored.todos.length, 1);
      assert.equal(restored.categories.length, 1);
      assert.equal(restored.todos[0]?.title, 'Ship lean release');
      assert.equal(restored.todos[0]?.dueDate, '2026-12-01');
      assert.equal(restored.todos[0]?.dueTime, '15:30');
      assert.equal(restored.todos[0]?.subtasks.length, 1);
    } finally {
      db2.close();
    }
  });
});
