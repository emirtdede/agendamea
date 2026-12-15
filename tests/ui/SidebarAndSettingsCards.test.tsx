import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../../src/components/Sidebar';
import { CloudSyncCard } from '../../src/components/settings/data/CloudSyncCard';
import { ResetDataSection } from '../../src/components/settings/data/ResetDataSection';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { preferencesStore } from '../../src/store/preferencesStore';
import type { Category, OneDriveStatus } from '../../src/types';

const CATS: Category[] = [
  {
    id: 'cat-1',
    name: 'Engineering',
    color: '#2563eb',
    pinned: true,
    sortOrder: 0,
    createdAt: '2026-11-01T10:00:00.000Z',
    deletedAt: null,
  },
];

describe('Sidebar & Data Backup Settings Cards', () => {
  it('navigates smart views and selects categories without a duplicate Settings link in Sidebar', async () => {
    const user = userEvent.setup();
    const onSelectView = vi.fn();
    const onSearchChange = vi.fn();
    const searchRef = React.createRef<HTMLInputElement>();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <Sidebar
          activeView={{ type: 'smart', id: 'all' }}
          onSelectView={onSelectView}
          categories={CATS}
          counts={{
            smart: { all: 4, today: 2, important: 1, completed: 3 },
            categories: { 'cat-1': 2 },
          }}
          isCollapsed={false}
          onToggleCollapse={vi.fn()}
          searchQuery=""
          onSearchChange={onSearchChange}
          searchInputRef={searchRef}
          onCreateCategory={vi.fn().mockResolvedValue(undefined)}
          onUpdateCategory={vi.fn().mockResolvedValue(undefined)}
          onTogglePinCategory={vi.fn().mockResolvedValue(undefined)}
          onDeleteCategory={vi.fn().mockResolvedValue(undefined)}
          onReorderCategories={vi.fn()}
          isOpenMobile={false}
          onCloseMobile={vi.fn()}
        />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: /Today/i }));
    expect(onSelectView).toHaveBeenCalledWith({ type: 'smart', id: 'today' });

    const engBtn = screen.getAllByRole('button', { name: /^Engineering$/i })[0];
    expect(engBtn).toBeDefined();
    if (engBtn) await user.click(engBtn);
    expect(onSelectView).toHaveBeenCalledWith({ type: 'category', id: 'cat-1' });

    expect(screen.queryByTestId('open-settings-button')).toBeNull();
    expect(screen.queryByRole('button', { name: /Settings/i })).toBeNull();

    // Ctrl+K hint renders cleanly without any border box around it
    const cmdkBadge = screen.getByTestId('sidebar-cmdk-badge');
    expect(cmdkBadge.className).not.toContain('border');

    // Menu counts are visible by default and hide immediately when disabled in settings
    expect(screen.getByTestId('sidebar-smart-count-all')).toHaveTextContent('4');
    expect(screen.getByTestId('sidebar-category-count-cat-1')).toHaveTextContent('2');
    act(() => {
      preferencesStore.patchState({ showMenuCounts: false });
    });
    expect(screen.queryByTestId('sidebar-smart-count-all')).toBeNull();
    expect(screen.queryByTestId('sidebar-category-count-cat-1')).toBeNull();
    act(() => {
      preferencesStore.patchState({ showMenuCounts: true });
    });
  });

  it('renders single-folder CloudSyncCard and ResetDataSection interactive controls', async () => {
    const user = userEvent.setup();
    const onConnectOrSync = vi.fn();
    const onToggleAutoSync = vi.fn();
    const onConfirmReset = vi.fn();

    const status: OneDriveStatus = {
      available: true,
      connected: true,
      mode: 'folder',
      autoSync: true,
      folderPath: 'C:\\Backups\\Agendamea',
      syncFilePath: 'C:\\Backups\\Agendamea\\agendamea-backup.json',
      accountEmail: null,
      hasRemoteBackup: true,
      lastSyncedAt: '2026-11-23T10:00:00.000Z',
      remoteTodoCount: 5,
      remoteCategoryCount: 2,
    };

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <CloudSyncCard
          oneDriveStatus={status}
          isOneDriveBusy={false}
          formatTimestamp={(v) => v ?? ''}
          onConnectOrSync={onConnectOrSync}
          onRestore={vi.fn()}
          onPickFolder={vi.fn()}
          onOpenFolder={vi.fn()}
          onToggleAutoSync={onToggleAutoSync}
          onDisconnect={vi.fn()}
        />
        <ResetDataSection
          confirmResetOpen={true}
          resetIncludeSettings={false}
          isResettingData={false}
          isImporting={false}
          onOpenConfirm={vi.fn()}
          onCancelConfirm={vi.fn()}
          onToggleIncludeSettings={vi.fn()}
          onConfirmReset={onConfirmReset}
        />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('switch'));
    expect(onToggleAutoSync).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId('reset-all-data-confirm-btn'));
    expect(onConfirmReset).toHaveBeenCalledTimes(1);
  });
});
