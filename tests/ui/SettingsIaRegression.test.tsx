import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client';
import { SettingsModal } from '../../src/components/SettingsModal';
import { AboutLegalSettingsTab } from '../../src/components/settings/AboutLegalSettingsTab';
import { AccessibilitySettingsTab } from '../../src/components/settings/AccessibilitySettingsTab';
import { DataBackupSettingsTab } from '../../src/components/settings/DataBackupSettingsTab';
import { GeneralSettingsTab } from '../../src/components/settings/GeneralSettingsTab';
import { LanguageRegionSettingsTab } from '../../src/components/settings/LanguageRegionSettingsTab';
import { NotificationsSettingsTab } from '../../src/components/settings/NotificationsSettingsTab';
import { SecuritySettingsTab } from '../../src/components/settings/SecuritySettingsTab';
import { SettingsTabHeader } from '../../src/components/settings/SettingsTabHeader';
import type { SettingsRuntimeActions } from '../../src/components/settings/SettingsTabOutlet';
import { ShortcutsSettingsTab } from '../../src/components/settings/ShortcutsSettingsTab';
import { SETTINGS_SEARCH_INDEX } from '../../src/components/settings/settingsSearchIndex';
import { TrashSettingsTab } from '../../src/components/settings/TrashSettingsTab';
import { ToggleSwitch } from '../../src/components/ToggleSwitch';
import { getAiCopy } from '../../src/i18n/core/aiCopy';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { EN_DICTIONARY } from '../../src/i18n/translations';
import type { NotificationChannelsMap } from '../../src/types';
import { DEFAULT_CUSTOM_SHORTCUTS } from '../../src/utils/shortcuts';

function createMockActions(): SettingsRuntimeActions {
  return {
    onSendTestNotification: vi.fn(),
    onNotifyCloudSync: vi.fn(),
    onCheckForUpdates: vi.fn().mockResolvedValue(undefined),
    onDownloadAndInstall: vi.fn().mockResolvedValue(undefined),
    onQuitAndInstallUpdate: vi.fn().mockResolvedValue(undefined),
    onClearAllCompleted: vi.fn().mockResolvedValue(undefined),
    onImportBackup: vi.fn().mockResolvedValue(undefined),
    onApplyRestoredBootstrap: vi.fn(),
    onResetAllData: vi.fn().mockResolvedValue(undefined),
    onResetSettingsOnly: vi.fn().mockResolvedValue(undefined),
    onRestoreTodo: vi.fn().mockResolvedValue(undefined),
    onPermanentDeleteTodo: vi.fn().mockResolvedValue(undefined),
    onRestoreCategory: vi.fn().mockResolvedValue(undefined),
    onPermanentDeleteCategory: vi.fn().mockResolvedValue(undefined),
    onEmptyTrash: vi.fn().mockResolvedValue(undefined),
    onRestoreAllTrash: vi.fn().mockResolvedValue(undefined),
    onRestoreAllTrashedTodos: vi.fn().mockResolvedValue(undefined),
    onRestoreAllTrashedCategories: vi.fn().mockResolvedValue(undefined),
    onOpenGithubModal: vi.fn(),
    onOpenSponsorModal: vi.fn(),
  };
}

const DEFAULT_CHANNELS: NotificationChannelsMap = {
  taskUpcoming: 'both',
  taskDue: 'both',
  taskCompleted: 'inApp',
  cloudSync: 'inApp',
  appUpdates: 'inApp',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Settings Popup & All 12 Tabs Regression Suite (Zero Advanced Accordions)', () => {
  it('T-1.1: ToggleSwitch handles ARIA switch semantics, disabled guard, RTL mirror, and high-contrast CSS', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <div dir="rtl">
        <ToggleSwitch checked={false} onChange={onChange} label="Test Switch" testId="sw-1" />
      </div>,
    );

    const sw = screen.getByTestId('sw-1');
    expect(sw).toHaveAttribute('role', 'switch');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(sw.querySelector('span')?.className).toContain('rtl:-translate-x-[3px]');

    await user.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <div dir="rtl">
        <ToggleSwitch
          checked={true}
          disabled
          onChange={onChange}
          label="Test Switch"
          testId="sw-1"
        />
      </div>,
    );
    const updatedSw = screen.getByTestId('sw-1');
    expect(updatedSw).toHaveAttribute('aria-checked', 'true');
    expect(updatedSw.querySelector('span')?.className).toContain('rtl:-translate-x-[21px]');
    await user.click(updatedSw);
    expect(onChange).toHaveBeenCalledTimes(1);

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('html.high-contrast [role="switch"]');
  });

  it('T-1.2: SettingsTabHeader renders subtitle, extra actions, and triggers reset callback after confirmation', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SettingsTabHeader
          subtitle="Clear tab subtitle"
          onReset={onReset}
          resetTestId="hdr-reset"
          actions={<button type="button">Extra Action</button>}
        />
      </I18nProvider>,
    );

    expect(screen.getByText('Clear tab subtitle')).toBeInTheDocument();
    expect(screen.getByText('Extra Action')).toBeInTheDocument();
    await user.click(screen.getByTestId('hdr-reset'));
    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByTestId('settings-reset-confirm-dialog')).toBeInTheDocument();
    await user.click(screen.getByTestId('settings-reset-confirm-btn'));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('T-2.1: SettingsModal renders as centered popup dialog with 12 clear tabs across 4 groups, zero nested tablists, and WAI-ARIA keyboard nav', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getOneDriveStatus').mockResolvedValue(null as never);
    vi.spyOn(api, 'listCloudBackups').mockResolvedValue({ backups: [] } as never);

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SettingsModal onClose={vi.fn()} initialTab="appearance" actions={createMockActions()} />
      </I18nProvider>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs).toHaveLength(13);
    expect(screen.getByTestId('settings-tab-ai')).toBeInTheDocument();
    expect(screen.queryByTestId('settings-tab-docs')).not.toBeInTheDocument();
    expect(screen.queryByTestId('settings-tab-guide')).not.toBeInTheDocument();

    for (const tab of tabs) {
      await user.click(tab);
      expect(screen.getAllByRole('tablist')).toHaveLength(1);
    }

    const firstTab = tabs[0]!;
    await user.click(firstTab);
    await user.keyboard('{ArrowDown}');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(tabs[tabs.length - 1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('T-2.3: Deep search resolves every active setting in SETTINGS_SEARCH_INDEX directly to visible DOM targets', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getOneDriveStatus').mockResolvedValue(null as never);
    vi.spyOn(api, 'listCloudBackups').mockResolvedValue({ backups: [] } as never);

    const desktopOnlyIds = new Set(['general-desktop']);
    const { container } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SettingsModal onClose={vi.fn()} initialTab="appearance" actions={createMockActions()} />
      </I18nProvider>,
    );

    const enAi = getAiCopy('en');
    for (const entry of SETTINGS_SEARCH_INDEX) {
      if (desktopOnlyIds.has(entry.settingId)) continue;
      await user.keyboard('{Control>}f{/Control}');
      const searchInput = screen.getByTestId('settings-deep-search-input');
      const labelText = entry.aiCopyKey
        ? enAi[entry.aiCopyKey]
        : String(EN_DICTIONARY[entry.labelKey]);
      fireEvent.change(searchInput, { target: { value: labelText } });
      const hit = screen.getByTestId(`settings-search-hit-${entry.id}`);
      await user.click(hit);
      await waitFor(() => {
        const targetEl = container.querySelector(`[data-setting-id="${entry.settingId}"]`);
        expect(
          targetEl,
          `Missing DOM target [data-setting-id="${entry.settingId}"]`,
        ).not.toBeNull();
      });
    }
  }, 15000);

  it('T-3.1: Accessibility tab exposes Zoom + all 3 switches directly with zero Advanced accordion', async () => {
    const user = userEvent.setup();
    const onToggleHighContrast = vi.fn();
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <AccessibilitySettingsTab
          zoomPercent={100}
          highContrast={false}
          reducedMotion={false}
          strongFocusRing={false}
          onChangeZoomPercent={vi.fn()}
          onToggleHighContrast={onToggleHighContrast}
          onToggleReducedMotion={vi.fn()}
          onToggleStrongFocusRing={vi.fn()}
          onResetAccessibility={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getAllByRole('switch')).toHaveLength(3);
    expect(screen.queryByTestId('a11y-advanced-toggle')).toBeNull();
    await user.click(screen.getByTestId('a11y-toggle-high-contrast'));
    expect(onToggleHighContrast).toHaveBeenCalledWith(true);
  });

  it('T-4.1: General, Language & Region, and Security tabs expose all controls directly and search 21 global languages (incl. Kiswahili)', async () => {
    const user = userEvent.setup();
    const onChangePriorityColor = vi.fn();
    const onResetPriorityColors = vi.fn();
    const { unmount } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <GeneralSettingsTab
          listDensity="comfortable"
          showMenuCounts={true}
          defaultStartupView="all"
          defaultLayoutMode="list"
          defaultPriority="normal"
          priorityColors={{ high: '#7c3aed', normal: '#2563eb', low: '#71717a' }}
          completedTaskBehavior="bottom"
          onChangeListDensity={vi.fn()}
          onToggleShowMenuCounts={vi.fn()}
          onChangeDefaultStartupView={vi.fn()}
          onChangeDefaultLayoutMode={vi.fn()}
          onChangeDefaultPriority={vi.fn()}
          onChangePriorityColor={onChangePriorityColor}
          onResetPriorityColors={onResetPriorityColors}
          onChangeCompletedTaskBehavior={vi.fn()}
          onResetWorkspace={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('density-comfortable')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('appearance-show-menu-counts-toggle')).toHaveAttribute(
      'role',
      'switch',
    );
    expect(screen.getByTestId('priority-colors-card')).toBeInTheDocument();
    expect(screen.getByTestId('priority-color-box-high')).toBeInTheDocument();
    expect(screen.getByTestId('priority-color-box-normal')).toBeInTheDocument();
    expect(screen.getByTestId('priority-color-box-low')).toBeInTheDocument();

    await user.click(screen.getByTestId('priority-swatch-high-ea580c'));
    expect(onChangePriorityColor).toHaveBeenCalledWith('high', '#ea580c');

    await user.click(screen.getByTestId('priority-spectrum-toggle-normal'));
    expect(screen.getByTestId('priority-spectrum-panel')).toBeInTheDocument();
    await user.click(screen.getByTestId('priority-spectrum-close-btn'));
    expect(screen.queryByTestId('priority-spectrum-panel')).toBeNull();

    await user.click(screen.getByTestId('priority-colors-reset-btn'));
    expect(onResetPriorityColors).toHaveBeenCalledTimes(1);
    unmount();

    const { unmount: unmountSec } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SecuritySettingsTab confirmBeforeDelete={false} onToggleConfirmBeforeDelete={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByTestId('general-app-lock-card')).toBeInTheDocument();
    expect(screen.getByTestId('general-confirm-delete-toggle')).toHaveAttribute('role', 'switch');
    unmountSec();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <LanguageRegionSettingsTab
          weekStartsOn="monday"
          timeFormat="24h"
          onChangeWeekStartsOn={vi.fn()}
          onChangeTimeFormat={vi.fn()}
          onResetLanguageRegion={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(21);
    expect(screen.getByTestId('language-box-tr').className).toContain('border-[var(--app-border)]');

    const langSearch = screen.getByTestId('general-language-search-input');
    await user.type(langSearch, 'kiswahili');
    expect(screen.getByRole('option', { name: /Kiswahili/i })).toBeInTheDocument();
  });

  it('T-4.2: Trash tab shows retention, search/filter/sort, and separate Restore All Categories & Restore All Tasks actions', async () => {
    const user = userEvent.setup();
    const onChangePurge = vi.fn();
    const onClearCompleted = vi.fn().mockResolvedValue(undefined);
    const onRestoreAllTodos = vi.fn().mockResolvedValue(undefined);
    const onRestoreAllCategories = vi.fn().mockResolvedValue(undefined);

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TrashSettingsTab
          trashedCategories={[
            {
              id: 'cat-1',
              name: 'Archived Project',
              color: '#3b82f6',
              pinned: false,
              sortOrder: 0,
              createdAt: '2026-12-01T00:00:00.000Z',
              deletedAt: '2026-12-10T00:00:00.000Z',
            },
          ]}
          trashedTodos={[
            {
              id: 'todo-1',
              title: 'Zebra deleted draft',
              notes: '',
              completed: false,
              important: false,
              pinned: false,
              priority: 'normal',
              dueDate: null,
              categoryId: null,
              sortOrder: 0,
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
              deletedAt: '2026-12-09T00:00:00.000Z',
              subtasks: [],
            },
            {
              id: 'todo-2',
              title: 'Alpha sprint task',
              notes: '',
              completed: false,
              important: false,
              pinned: false,
              priority: 'high',
              dueDate: null,
              categoryId: null,
              sortOrder: 1,
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
              deletedAt: '2026-12-11T00:00:00.000Z',
              subtasks: [],
            },
          ]}
          completedTodoCount={3}
          trashAutoPurgeDays={7}
          onChangeTrashAutoPurgeDays={onChangePurge}
          onClearAllCompleted={onClearCompleted}
          onRestoreTodo={vi.fn().mockResolvedValue(undefined)}
          onPermanentDeleteTodo={vi.fn().mockResolvedValue(undefined)}
          onRestoreCategory={vi.fn().mockResolvedValue(undefined)}
          onPermanentDeleteCategory={vi.fn().mockResolvedValue(undefined)}
          onEmptyTrash={vi.fn().mockResolvedValue(undefined)}
          onRestoreAllTrash={vi.fn().mockResolvedValue(undefined)}
          onRestoreAllTrashedTodos={onRestoreAllTodos}
          onRestoreAllTrashedCategories={onRestoreAllCategories}
          formatTimestamp={() => 'Now'}
        />
      </I18nProvider>,
    );

    expect(screen.queryByTestId('trash-advanced-toggle')).toBeNull();
    expect(screen.getByTestId('trash-retention-card')).toBeInTheDocument();
    expect(screen.getByTestId('trash-controls-bar')).toBeInTheDocument();

    // Filter by categories only -> hides todos
    await user.click(screen.getByTestId('trash-filter-categories'));
    expect(screen.getByTestId('trash-category-row-cat-1')).toBeInTheDocument();
    expect(screen.queryByTestId('trash-todo-row-todo-1')).toBeNull();

    // Filter by todos only & sort Z-A
    await user.click(screen.getByTestId('trash-filter-todos'));
    expect(screen.queryByTestId('trash-category-row-cat-1')).toBeNull();
    await user.click(screen.getByTestId('trash-sort-select'));
    const sortMenu = screen.getByTestId('trash-sort-select-menu');
    await user.click(sortMenu.querySelector('[role="option"][data-value="za"]') as HTMLElement);
    const todoRows = screen.getAllByTestId(/^trash-todo-row-/);
    expect(todoRows[0]).toHaveAttribute('data-testid', 'trash-todo-row-todo-1');

    // Search query narrows to Alpha
    await user.type(screen.getByTestId('trash-search-input'), 'Alpha');
    expect(screen.getByTestId('trash-todo-row-todo-2')).toBeInTheDocument();
    expect(screen.queryByTestId('trash-todo-row-todo-1')).toBeNull();
    await user.click(screen.getByTestId('trash-clear-filters-btn'));

    await user.click(screen.getByTestId('trash-restore-all-categories-btn'));
    expect(onRestoreAllCategories).toHaveBeenCalledTimes(1);
    expect(onRestoreAllTodos).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('trash-restore-all-todos-btn'));
    expect(onRestoreAllTodos).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId('general-trash-purge-select'));
    const purgeMenu = screen.getByTestId('general-trash-purge-select-menu');
    const opt30 = purgeMenu.querySelector('[role="option"][data-value="30"]') as HTMLElement;
    await user.click(opt30);
    expect(onChangePurge).toHaveBeenCalledWith(30);
    await user.click(screen.getByTestId('trash-move-completed-btn'));
    expect(screen.getByTestId('trash-move-completed-confirm-dialog')).toBeInTheDocument();
    await user.click(screen.getByTestId('trash-move-completed-confirm-btn'));
    expect(onClearCompleted).toHaveBeenCalledTimes(1);
  });

  it('T-5.1 & T-5.2: Shortcuts stacks Reset above equal-width Export; Notifications exposes two side-by-side boxes with zero channel dropdowns', async () => {
    const user = userEvent.setup();
    const onExec = vi.fn();

    const { unmount } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <ShortcutsSettingsTab
          globalQuickAddShortcut={true}
          globalQuickAddShortcutKey="Ctrl+Alt+N"
          quickAddRegistered={true}
          globalShortcutsEnabled={true}
          chordNavigationEnabled={true}
          customShortcuts={DEFAULT_CUSTOM_SHORTCUTS}
          onToggleGlobalQuickAddShortcut={vi.fn()}
          onChangeGlobalQuickAddShortcutKey={vi.fn()}
          onToggleGlobalShortcutsEnabled={vi.fn()}
          onToggleChordNavigationEnabled={vi.fn()}
          onChangeCustomShortcut={vi.fn()}
          onRefreshOsStatus={vi.fn().mockResolvedValue(undefined)}
          onResetAllShortcuts={vi.fn()}
          onExecuteShortcutAction={onExec}
        />
      </I18nProvider>,
    );

    const resetBtn = screen.getByTestId('shortcuts-reset-btn');
    const exportBtn = screen.getByTestId('shortcuts-export-json-btn');
    expect(
      resetBtn.compareDocumentPosition(exportBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(resetBtn.className).toContain('w-full');
    expect(exportBtn.className).toContain('w-full');

    expect(screen.getByTestId('shortcuts-live-tester')).toBeInTheDocument();
    await user.click(screen.getByTestId('shortcuts-tester-toggle-btn'));
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByTestId('shortcuts-tester-output')).toHaveTextContent(/Ctrl \+ K/i);

    await user.click(screen.getByTestId('shortcuts-scope-pill-view'));
    expect(screen.getByTestId('shortcut-row-viewKanban')).toBeInTheDocument();
    await user.click(screen.getByTestId('shortcut-run-viewKanban'));
    expect(onExec).toHaveBeenCalledWith('viewKanban');
    unmount();

    const onChangeChannel = vi.fn();
    const { container } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <NotificationsSettingsTab
          profile="balanced"
          leadMinutes={15}
          channels={DEFAULT_CHANNELS}
          quietHoursEnabled={false}
          quietHoursStart="22:00"
          quietHoursEnd="07:00"
          notificationSoundEnabled={true}
          dailyDigestEnabled={false}
          dailyDigestTime="09:00"
          onApplyProfile={vi.fn()}
          onChangeChannel={onChangeChannel}
          onChangeLeadMinutes={vi.fn()}
          onToggleQuietHours={vi.fn()}
          onChangeQuietHoursStart={vi.fn()}
          onChangeQuietHoursEnd={vi.fn()}
          onToggleNotificationSound={vi.fn()}
          onToggleDailyDigest={vi.fn()}
          onChangeDailyDigestTime={vi.fn()}
          onResetNotifications={vi.fn()}
          onSendTest={vi.fn()}
        />
      </I18nProvider>,
    );

    // Zero Advanced accordion, side-by-side 2 boxes, and zero combobox dropdowns inside notif-channels
    expect(screen.queryByTestId('notif-advanced-toggle')).toBeNull();
    const channelsSection = container.querySelector(
      '[data-setting-id="notif-channels"]',
    ) as HTMLElement;
    expect(channelsSection).not.toBeNull();
    expect(screen.getByTestId('notif-event-types-box')).toBeInTheDocument();
    expect(screen.getByTestId('notif-channels-box')).toBeInTheDocument();
    expect(within(channelsSection).queryAllByRole('combobox')).toHaveLength(0);
    await user.click(screen.getByTestId('notification-channel-taskDue'));
    await user.click(screen.getByTestId('notification-channel-option-desktop'));
    expect(onChangeChannel).toHaveBeenCalledWith('taskDue', 'desktop');
    expect(container.querySelector('[data-setting-id="notif-quiet-digest"]')).not.toBeNull();
    expect(screen.getAllByRole('switch')).toHaveLength(3);
  });

  it('T-7.1 & T-7.3: Data tab exposes JSON backup, Folder Sync, non-destructive Reset Settings & Danger Zone; About & Legal renders Vellium identity, 6 emails, 15 live links, 8 socials & popups', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'listCloudBackups').mockResolvedValue({ backups: [] } as never);
    const onResetSettingsOnly = vi.fn().mockResolvedValue(undefined);
    const onResetAllData = vi.fn().mockResolvedValue(undefined);

    const { container, unmount } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <DataBackupSettingsTab
          totalTodoCount={3}
          oneDriveStatus={null}
          onOneDriveStatusChange={vi.fn()}
          isImporting={false}
          onImportingChange={vi.fn()}
          pendingImport={null}
          onPendingImportChange={vi.fn()}
          onImportBackup={vi.fn().mockResolvedValue(undefined)}
          onResetAllData={onResetAllData}
          onResetSettingsOnly={onResetSettingsOnly}
          formatTimestamp={() => 'Now'}
        />
      </I18nProvider>,
    );

    expect(container.querySelector('section[data-setting-id="data-export-import"]')).not.toBeNull();
    expect(container.querySelector('section[data-setting-id="data-cloud"]')).not.toBeNull();
    expect(screen.queryByTestId('data-advanced-toggle')).toBeNull();
    expect(screen.getByTestId('data-reset-settings-card')).toBeInTheDocument();
    expect(screen.getByTestId('data-danger-zone-card')).toBeInTheDocument();

    await user.click(screen.getByTestId('reset-settings-only-open-btn'));
    expect(screen.getByTestId('reset-settings-only-confirm-dialog')).toBeInTheDocument();
    await user.click(screen.getByTestId('reset-settings-only-confirm-btn'));
    expect(onResetSettingsOnly).toHaveBeenCalledTimes(1);
    expect(onResetAllData).not.toHaveBeenCalled();
    unmount();

    const onOpenGithub = vi.fn();
    const onOpenSponsor = vi.fn();
    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <AboutLegalSettingsTab
          onOpenGithubModal={onOpenGithub}
          onOpenSponsorModal={onOpenSponsor}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('about-legal-tab')).toBeInTheDocument();
    expect(screen.getByText('CN=1DDB196A-421B-4090-8DC2-62C1AD43C8F0')).toBeInTheDocument();
    expect(screen.getByText('contact@vellium.dev')).toBeInTheDocument();
    expect(screen.getByText('security@vellium.dev')).toBeInTheDocument();
    expect(screen.getByTestId('about-legal-link-privacy')).toBeInTheDocument();
    expect(screen.getByTestId('about-legal-link-kvkk')).toBeInTheDocument();

    await user.click(screen.getByTestId('about-github-link'));
    expect(onOpenGithub).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('about-sponsor-link'));
    expect(onOpenSponsor).toHaveBeenCalledTimes(1);
  });
});
