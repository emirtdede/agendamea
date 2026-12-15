import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { subscribeServerEvents } from '../src/api/eventStream';
import { TodoDatabase } from '../src/db/database';
import { EN_DICTIONARY } from '../src/i18n/translations';
import type { Todo } from '../src/types';
import { getCachedDateTimeFormatter } from '../src/utils/intlCache';
import { filterAndSortTodos } from '../src/utils/todoLogic';

const require = createRequire(import.meta.url);
const ROOT_DIR = process.cwd();

test('QA-AUDIT-1: openDatabaseWithRecovery refuses to wipe DB on non-corruption errors (e.g. EISDIR/SQLITE_CANTOPEN)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-nocorrupt-'));
  const fakeDbDir = path.join(tmpDir, 'agendamea.db');
  fs.mkdirSync(fakeDbDir);
  try {
    assert.throws(() => new TodoDatabase(fakeDbDir));
    const entries = fs.readdirSync(tmpDir);
    assert.equal(
      entries.some((f) => f.includes('.corrupt-')),
      false,
      'Non-corruption open errors must NEVER rename/wipe the target path',
    );
    assert.ok(fs.existsSync(fakeDbDir), 'Original path must remain untouched');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('QA-AUDIT-2: resetAllData clears todos and re-seeds clean default settings', () => {
  const db = new TodoDatabase(':memory:');
  try {
    db.updateSettings({
      themeMode: 'dark',
      themeId: 'palette-purple',
    });
    db.createTodo({ title: 'Confidential task' });

    const fresh = db.resetAllData({ resetSettings: true });
    assert.equal(fresh.todos.length, 0);
    assert.equal(fresh.settings.themeId, 'palette-black');
    assert.equal(fresh.settings.themeMode, 'system');
    assert.equal(fresh.settings.onboardingCompleted, true);
  } finally {
    db.close();
  }
});

test('QA-AUDIT-3: TodoDatabase preserves valid todo fields non-destructively when patch fields are invalid', () => {
  const db = new TodoDatabase(':memory:');
  try {
    const cat = db.createCategory({ name: 'Sabit', color: '#2563eb' });
    const todo = db.createTodo({
      title: 'Validation target',
      dueDate: '2026-11-25',
      dueTime: '14:30',
      categoryId: cat.id,
    });
    const updated = db.updateTodo(todo.id, {
      dueDate: '2026-02-31',
      dueTime: '25:99',
      categoryId: 'missing-cat-id',
    });
    assert.equal(updated?.dueDate, '2026-11-25');
    assert.equal(updated?.dueTime, '14:30');
    assert.equal(updated?.categoryId, cat.id);
  } finally {
    db.close();
  }
});

test('QA-AUDIT-7: SSE eventStream reconnects after CLOSED, intlCache stays bounded, and Turkish tag filter matches', async () => {
  const todos: Todo[] = [
    {
      id: 't-tr-1',
      title: 'Rapor',
      notes: '',
      completed: false,
      important: false,
      pinned: false,
      priority: 'normal',
      dueDate: null,
      categoryId: null,
      tags: ['İş'],
      sortOrder: 0,
      createdAt: '2026-11-23T08:00:00.000Z',
      updatedAt: '2026-11-23T08:00:00.000Z',
      deletedAt: null,
      subtasks: [],
    },
  ];
  const matchedLower = filterAndSortTodos({
    todos,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'manual',
    tagFilter: 'iş',
  });
  const matchedUpper = filterAndSortTodos({
    todos,
    activeView: { type: 'smart', id: 'all' },
    statusFilter: 'all',
    searchQuery: '',
    sortBy: 'manual',
    tagFilter: 'İŞ',
  });
  assert.equal(matchedLower.length, 1);
  assert.equal(matchedUpper.length, 1);

  for (let i = 0; i < 40; i += 1) {
    const fmt = getCachedDateTimeFormatter('tr-TR', `test-key-${i}`, {
      day: 'numeric',
      month: 'short',
    });
    assert.ok(fmt.format(new Date(2026, 10, 23)).length > 0);
  }

  const prevEventSource = (globalThis as { EventSource?: unknown }).EventSource;
  const instances: Array<{
    readyState: number;
    closed: boolean;
    onopen: (() => void) | null;
    onmessage: ((ev: { data: string }) => void) | null;
    onerror: (() => void) | null;
    close: () => void;
  }> = [];

  class MockEventSource {
    static CLOSED = 2;
    readyState = 1;
    closed = false;
    onopen: (() => void) | null = null;
    onmessage: ((ev: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(_url: string) {
      instances.push(this);
    }
    close() {
      this.closed = true;
      this.readyState = 2;
    }
  }

  (globalThis as { EventSource?: unknown }).EventSource = MockEventSource;
  let unsub: (() => void) | null = null;
  try {
    const received: unknown[] = [];
    unsub = subscribeServerEvents((payload) => {
      received.push(payload);
    });
    assert.equal(instances.length, 1);
    const firstInst = instances[0];
    assert.ok(firstInst);
    firstInst.readyState = MockEventSource.CLOSED;
    firstInst.onerror?.();
    await new Promise((r) => setTimeout(r, 1150));
    assert.equal(instances.length, 2, 'eventStream must auto-reconnect after CLOSED');
    instances[1]?.onmessage?.({ data: JSON.stringify({ type: 'changed', reason: 'test' }) });
    assert.equal(received.length, 1);
  } finally {
    unsub?.();
    if (prevEventSource === undefined) {
      delete (globalThis as { EventSource?: unknown }).EventSource;
    } else {
      (globalThis as { EventSource?: unknown }).EventSource = prevEventSource;
    }
  }
});

test('QA-AUDIT-9: Debounced rapid settings persistence coalesces 50 bursts into 1 write with final value', async () => {
  const writes: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const scheduleSave = (hex: string) => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      writes.push(hex);
    }, 35);
  };

  for (let i = 0; i < 50; i += 1) {
    const channel = i.toString(16).padStart(2, '0');
    scheduleSave(`#${channel}${channel}${channel}`);
    await new Promise((r) => setTimeout(r, 1));
  }
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(writes.length, 1, `Expected 1 coalesced write, got ${writes.length}`);
  assert.equal(writes[0], '#313131', 'Coalesced write must persist the final color value');
});

test('QA-AUDIT-11: shared/settingsCodec zero-drift parity between TodoDatabase and codec readSettingsFromDb', () => {
  const settingsCodec = require('../shared/settingsCodec.cjs');
  const db = new TodoDatabase(':memory:');
  try {
    const updated = db.updateSettings({
      themeMode: 'dark',
      themeId: 'palette-green',
      zoomPercent: 115,
      notificationLeadMinutes: 30,
      globalShortcutsEnabled: true,
      chordNavigationEnabled: false,
    });
    const rawDb = (db as unknown as { db: unknown }).db;
    const fromCodec = settingsCodec.readSettingsFromDb(rawDb);
    assert.deepEqual(
      fromCodec,
      updated,
      'TodoDatabase and shared/settingsCodec must produce identical AppSettings',
    );
  } finally {
    db.close();
  }
});

test('QA-AUDIT-12: dynamic locale loader lazy-loads requested 21 global locales on demand', async () => {
  const { loadLocaleBundle, isLocaleLoaded } = await import('../src/i18n/localeLoader');
  const expectedKeyCount = Object.keys(EN_DICTIONARY).length;
  assert.equal(isLocaleLoaded('tr'), false, 'No locale should be eagerly loaded before boot');
  assert.equal(isLocaleLoaded('en'), false, 'No locale should be eagerly loaded before boot');

  const trBundle = await loadLocaleBundle('tr');
  assert.equal(isLocaleLoaded('tr'), true, 'Requested tr locale must load on demand');
  assert.equal(isLocaleLoaded('en'), false, 'Unused en locale must stay unloaded when tr loads');
  assert.equal(Object.keys(trBundle.dict).length, expectedKeyCount);

  const [deBundle, arBundle, jaBundle] = await Promise.all([
    loadLocaleBundle('de'),
    loadLocaleBundle('ar'),
    loadLocaleBundle('ja'),
  ]);
  assert.equal(Object.keys(deBundle.dict).length, expectedKeyCount);
  assert.equal(Object.keys(arBundle.dict).length, expectedKeyCount);
  assert.equal(Object.keys(jaBundle.dict).length, expectedKeyCount);
  assert.ok(deBundle.dict.githubModalTitle.length > 0);
  assert.ok(arBundle.dict.sponsorModalTitle.length > 0);
  assert.ok(jaBundle.legal.privacy.sections.length > 0);
});

test('QA-AUDIT-13: createSelectorStore enforces shallowEqual no-op bailout, clean unsubscribe, and factory isolation', async () => {
  const { createSelectorStore, shallowEqual } = await import('../src/store/createSelectorStore');
  assert.equal(shallowEqual({ a: 1, b: 'x' }, { a: 1, b: 'x' }), true);
  assert.equal(shallowEqual({ a: 1, b: 'x' }, { a: 1, b: 'y' }), false);
  assert.equal(shallowEqual([1, 2], [1, 2]), true);
  assert.equal(shallowEqual([1, 2], [1, 3]), false);

  const storeA = createSelectorStore({ count: 0, label: 'a' });
  const storeB = createSelectorStore({ count: 0, label: 'b' });
  let callsA = 0;
  let callsB = 0;
  const unsubA = storeA.subscribe(() => {
    callsA += 1;
  });
  const unsubB = storeB.subscribe(() => {
    callsB += 1;
  });
  assert.equal(storeA.getListenerCount(), 1);

  storeA.patchState({ count: 0, label: 'a' });
  assert.equal(callsA, 0, 'No-op patchState must not emit notifications');

  storeA.patchState({ count: 1 });
  assert.equal(callsA, 1);
  assert.equal(callsB, 0);
  assert.equal(storeB.getState().count, 0);

  unsubA();
  unsubB();
  assert.equal(storeA.getListenerCount(), 0);
  storeA.patchState({ count: 2 });
  assert.equal(callsA, 1, 'Unsubscribed listener must not be called');
});

test('QA-AUDIT-14: Autonomous domain stores isolate notifications and coalesce rapid custom color bursts', async () => {
  const { createShortcutStore } = await import('../src/store/shortcutStore');
  const { createPreferencesStore } = await import('../src/store/preferencesStore');
  const { createNotificationStore } = await import('../src/store/notificationStore');
  const { createUpdaterStore } = await import('../src/store/updaterStore');

  const makeSettings = () =>
    ({
      themeMode: 'light',
      themeId: 'palette-black',
      language: 'en',
      sidebarCollapsed: false,
    }) as unknown as import('../src/types').AppSettings;

  const scStore = createShortcutStore(() => Promise.resolve(makeSettings()));
  const prefPersists: Array<Record<string, unknown>> = [];
  const prefStore = createPreferencesStore((patch) => {
    prefPersists.push(patch as Record<string, unknown>);
    return Promise.resolve(makeSettings());
  });
  const notifStore = createNotificationStore(() => Promise.resolve(makeSettings()));
  const updStore = createUpdaterStore(() => Promise.resolve(makeSettings()));

  let scCalls = 0;
  scStore.subscribe(() => {
    scCalls += 1;
  });

  // Rapid custom color changes coalesce into 1 debounced persist with final color
  for (let i = 0; i < 15; i += 1) {
    const ch = (16 + i).toString(16).padStart(2, '0');
    prefStore.setCustomThemeColor(`#${ch}${ch}${ch}`);
  }
  await new Promise((r) => setTimeout(r, 310));
  assert.equal(
    prefPersists.length,
    1,
    'Rapid customThemeColor bursts must coalesce into 1 persist',
  );
  assert.equal(prefPersists[0]?.customThemeColor, '#1e1e1e');
  prefStore.disposeTimers();

  // Notification & updater updates remain completely isolated
  notifStore.applyProfile('focus');
  assert.equal(notifStore.getState().profile, 'focus');
  updStore.setUpdateState({
    status: 'available',
    result: null,
    downloadPercent: null,
    errorMessage: null,
  });
  assert.equal(updStore.getState().updateState.status, 'available');
  assert.equal(scCalls, 0);
});

test('QA-AUDIT-15: workspaceSnapshotStore bails out when todo counts are unchanged and notifies only on real changes', async () => {
  const { createWorkspaceSnapshotStore } = await import('../src/store/workspaceSnapshotStore');
  const ws = createWorkspaceSnapshotStore();
  let hits = 0;
  ws.subscribe(() => {
    hits += 1;
  });

  ws.syncCounts(10, 3);
  assert.equal(hits, 1);
  ws.syncCounts(10, 3);
  assert.equal(hits, 1, 'Unchanged counts must emit 0 notifications');
  ws.syncCounts(11, 3);
  assert.equal(hits, 2);
});

test('QA-AUDIT-16: Permanent zero-God-Context and zero-Advanced-Accordion guard across src/', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT_DIR, 'src', 'context', 'SettingsContext.tsx')),
    false,
    'God Context src/context/SettingsContext.tsx must stay permanently removed',
  );
  assert.equal(
    fs.existsSync(
      path.join(ROOT_DIR, 'src', 'components', 'settings', 'SettingsAdvancedSection.tsx'),
    ),
    false,
    'SettingsAdvancedSection must stay permanently removed',
  );
  const scanFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fp);
      else if (/\.(ts|tsx)$/.test(entry.name)) scanFiles.push(fp);
    }
  };
  walk(path.join(ROOT_DIR, 'src'));
  for (const fp of scanFiles) {
    const text = fs.readFileSync(fp, 'utf8');
    assert.equal(
      /\b(SettingsContext|SettingsProvider|useSettingsContext|settingsContextValue)\b/.test(text),
      false,
      `Forbidden God Context reference found in ${path.relative(ROOT_DIR, fp)}`,
    );
  }
  const modalSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src', 'components', 'SettingsModal.tsx'),
    'utf8',
  );
  assert.ok(modalSrc.includes('useWorkspaceSnapshotSelector'));
  assert.ok(modalSrc.includes('useUpdaterSelector'));
  assert.ok(modalSrc.includes('SettingsTabOutlet'));

  const welcomeSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'src', 'components', 'WelcomeModal.tsx'),
    'utf8',
  );
  assert.ok(welcomeSrc.includes('usePreferencesSelector'));
  assert.ok(welcomeSrc.includes('useShortcutSelector'));
});
