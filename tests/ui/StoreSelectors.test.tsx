import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  createSelectorStore,
  type SelectorStore,
  shallowEqual,
  useSelectorStore,
} from '../../src/store/createSelectorStore';
import { createNotificationStore } from '../../src/store/notificationStore';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import { createShortcutStore } from '../../src/store/shortcutStore';
import { reportStoreError, setStoreErrorReporter } from '../../src/store/storeErrorBus';
import { createUpdaterStore } from '../../src/store/updaterStore';
import { createWorkspaceSnapshotStore } from '../../src/store/workspaceSnapshotStore';
import { createWorkspaceUiStore } from '../../src/store/workspaceUiStore';
import type { AppSettings } from '../../src/types';
import { DEFAULT_NOTIFICATION_CHANNELS } from '../../src/utils/notifications';

const BASE_SETTINGS: AppSettings = {
  themeMode: 'dark',
  themeId: 'palette-black',
  themeCustomized: true,
  customThemeColor: '#2563eb',
  appIconMode: 'match-theme',
  appIconPresetId: 'black',
  customIconColor: '#2563eb',
  language: 'en',
  sidebarCollapsed: false,
  onedriveAutoSync: false,
  onedriveCustomPath: '',
  onboardingCompleted: true,
  closeBehavior: 'ask',
  launchAtStartup: false,
  globalQuickAddShortcut: true,
  globalQuickAddShortcutKey: 'CommandOrControl+Alt+N',
  globalShortcutsEnabled: true,
  chordNavigationEnabled: true,
  autoUpdateCheck: true,
  zoomPercent: 100,
  highContrast: false,
  reducedMotion: false,
  strongFocusRing: false,
  customShortcuts: {},
  notificationProfile: 'balanced',
  notificationLeadMinutes: 15,
  notificationChannels: { ...DEFAULT_NOTIFICATION_CHANNELS },
};

interface DemoState {
  alpha: number;
  beta: string;
}

function AlphaReader({
  store,
  renderCount,
}: {
  store: SelectorStore<DemoState>;
  renderCount: { alpha: number; beta: number };
}) {
  renderCount.alpha += 1;
  const alpha = useSelectorStore(store, (s) => s.alpha);
  return <span data-testid="alpha">{alpha}</span>;
}

function BetaReader({
  store,
  renderCount,
}: {
  store: SelectorStore<DemoState>;
  renderCount: { alpha: number; beta: number };
}) {
  renderCount.beta += 1;
  const view = useSelectorStore(store, (s) => ({ beta: s.beta }), shallowEqual);
  const seenRef = useRef(0);
  seenRef.current += 1;
  return <span data-testid="beta">{view.beta}</span>;
}

describe('Selector Store Isolation (React 19 useSyncExternalStore)', () => {
  it('prevents re-renders when unrelated store keys change', () => {
    const store = createSelectorStore<DemoState>({ alpha: 1, beta: 'initial' });
    const renderCount = { alpha: 0, beta: 0 };

    render(
      <>
        <AlphaReader store={store} renderCount={renderCount} />
        <BetaReader store={store} renderCount={renderCount} />
      </>,
    );

    expect(renderCount.alpha).toBe(1);
    expect(renderCount.beta).toBe(1);

    act(() => {
      store.patchState({ alpha: 2 });
    });

    expect(screen.getByTestId('alpha')).toHaveTextContent('2');
    expect(renderCount.alpha).toBe(2);
    expect(renderCount.beta).toBe(1);
  });

  it('manages workspace UI, snapshot, error bus, notification, updater, shortcut, and preferences stores cleanly', async () => {
    const reported: unknown[] = [];
    setStoreErrorReporter((err) => reported.push(err));
    reportStoreError(new Error('disk full'), 'fallback');
    expect(reported).toHaveLength(1);
    setStoreErrorReporter(null);

    const ui = createWorkspaceUiStore();
    ui.setActiveView({ type: 'smart', id: 'today' });
    ui.setLayoutMode('kanban');
    expect(ui.goBack()).toBe(true);
    expect(ui.goForward()).toBe(true);
    ui.setStatusFilter('active');
    ui.setTagFilter('urgent');
    ui.setSortBy('priority');
    ui.setSearchQuery('deploy');
    ui.setSelectedTodoId('todo-1');
    ui.openSettings('notifications');
    expect(ui.getState().isSettingsOpen).toBe(true);
    ui.closeSettings();
    expect(ui.getState().isSettingsOpen).toBe(false);
    ui.setExternalLinkModal('github');
    expect(ui.getState().externalLinkModal).toBe('github');
    ui.dismissModals();
    expect(ui.getState().externalLinkModal).toBeNull();
    ui.resetNavigationForRestore();
    expect(ui.getState().activeView).toEqual({ type: 'smart', id: 'all' });

    const snap = createWorkspaceSnapshotStore();
    snap.syncCounts(12, 4);
    snap.syncTrash([], []);
    expect(snap.getState().totalTodoCount).toBe(12);
    expect(snap.getState().completedTodoCount).toBe(4);

    const persist = vi.fn().mockResolvedValue(BASE_SETTINGS);
    const notif = createNotificationStore(persist);
    notif.hydrate(BASE_SETTINGS);
    notif.applyProfile('silent_inapp');
    expect(notif.getState().profile).toBe('silent_inapp');
    notif.updateChannel('taskUpcoming', 'inApp');
    notif.updateLeadMinutes(30);
    expect(notif.getState().leadMinutes).toBe(30);
    expect(persist).toHaveBeenCalled();

    const onErr = vi.fn();
    const updater = createUpdaterStore(persist, onErr);
    updater.hydrateAutoUpdateCheck(false);
    expect(updater.getState().autoUpdateCheck).toBe(false);
    updater.toggleAutoUpdateCheck(true);
    updater.setUpdateState({
      status: 'checking',
      result: null,
      downloadPercent: null,
      errorMessage: null,
    });
    expect(updater.getState().updateState.status).toBe('checking');

    const shortcuts = createShortcutStore(persist, onErr);
    shortcuts.hydrate(BASE_SETTINGS, { fallbackDefaults: true, syncElectron: true });
    shortcuts.setGlobalQuickAddEnabled(false);
    shortcuts.setGlobalQuickAddKey('CommandOrControl+Shift+A');
    shortcuts.setGlobalShortcutsEnabled(false);
    shortcuts.setChordNavigationEnabled(false);
    shortcuts.setCustomShortcut('newTask', 'Ctrl+K');
    expect(shortcuts.getState().globalShortcutsEnabled).toBe(false);
    expect(shortcuts.getState().chordNavigationEnabled).toBe(false);
    shortcuts.resetAll();
    expect(shortcuts.getState().globalShortcutsEnabled).toBe(true);

    const prefs = createPreferencesStore(persist, onErr);
    prefs.setThemeMode('dark');
    prefs.setThemeId('palette-green');
    prefs.setCustomThemeColor('#ff5500');
    prefs.setThemeGradient({
      from: '#3b82f6',
      to: '#14b8a6',
      stops: ['#3b82f6', '#14b8a6'],
      angle: 90,
    });
    prefs.setAppIconMode('custom');
    prefs.setCustomIconColor('#00aa88');
    expect(prefs.getState().appIconMode).toBe('custom');
    expect(prefs.getState().customIconColor).toBe('#00aa88');
    prefs.setZoomPercent(110);
    prefs.setHighContrast(true);
    prefs.setReducedMotion(true);
    prefs.setStrongFocusRing(true);
    await prefs.setCloseBehavior('tray');
    await prefs.setCloseBehavior('quit', { persist: false });
    prefs.setLaunchAtStartup(true);
    prefs.setLanguage('tr');
    prefs.toggleSidebarCollapsed();
    expect(prefs.getState().sidebarCollapsed).toBe(true);
    expect(prefs.expandSidebarIfCollapsed()).toBe(true);
    expect(prefs.expandSidebarIfCollapsed()).toBe(false);
    await prefs.syncFromBootstrap(BASE_SETTINGS, { fromExternalSse: true });
    await prefs.syncFromBootstrap(BASE_SETTINGS, { fromExternalSse: false });
    prefs.applyRestored(BASE_SETTINGS);
    expect(prefs.getState().themeMode).toBe('dark');
    prefs.disposeTimers();
    prefs.reset();
  });
});
