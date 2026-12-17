import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextMenu } from '../../src/components/ContextMenu';
import { ExternalLinkModal } from '../../src/components/ExternalLinkModal';
import { SelectField } from '../../src/components/SelectField';
import { TrashSettingsTab } from '../../src/components/settings/TrashSettingsTab';
import { TodoDetailShell } from '../../src/components/TodoDetailShell';
import { TopBar } from '../../src/components/TopBar';
import { WorkspaceToolbar } from '../../src/components/WorkspaceToolbar';
import { useWorkspaceKeyboardActions } from '../../src/hooks/useWorkspaceKeyboardActions';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { EN_DICTIONARY } from '../../src/i18n/translations';
import { notificationStore } from '../../src/store/notificationStore';
import { workspaceUiStore } from '../../src/store/workspaceUiStore';
import type { Todo } from '../../src/types';

function makeTodo(id: string, title: string, overrides: Partial<Todo> = {}): Todo {
  return {
    id,
    title,
    notes: '',
    completed: false,
    important: false,
    pinned: false,
    priority: 'normal',
    startDate: null,
    dueDate: null,
    dueTime: null,
    tags: [],
    categoryId: null,
    sortOrder: 0,
    createdAt: '2026-11-28T09:00:00.000Z',
    updatedAt: '2026-11-28T09:00:00.000Z',
    deletedAt: null,
    subtasks: [],
    ...overrides,
  };
}

function KeyboardActionsHarness({
  todos,
  viewCatId,
  onAddTodo,
  onUpdateTodo,
  onDeleteTodo,
  onDeleteTodosBulk,
  onUndoSoftDelete,
  onShowInfoToast,
}: {
  todos: Todo[];
  viewCatId?: string;
  onAddTodo: (payload: { title: string }) => Promise<Todo>;
  onUpdateTodo: (id: string, patch: Record<string, unknown>) => Promise<boolean>;
  onDeleteTodo: (id: string) => void;
  onDeleteTodosBulk: (ids: string[]) => Promise<void>;
  onUndoSoftDelete: () => Promise<void>;
  onShowInfoToast: (msg: string, variant?: 'info' | 'error') => void;
}) {
  const todosRef = React.useRef(todos);
  todosRef.current = todos;
  const tRef = React.useRef(EN_DICTIONARY);
  useWorkspaceKeyboardActions({
    visibleTodos: todos,
    allTodosRef: todosRef,
    activeView: viewCatId ? { type: 'category', id: viewCatId } : { type: 'smart', id: 'all' },
    todayStr: '2026-11-28',
    selectedTodoId: workspaceUiStore.getState().selectedTodoId,
    selectedTodoIds: workspaceUiStore.getState().selectedTodoIds,
    tRef,
    hasActiveUndo: true,
    onUndoSoftDelete,
    onAddTodo: onAddTodo as never,
    onUpdateTodo: onUpdateTodo as never,
    onToggleComplete: vi.fn(),
    onDeleteTodo,
    onDeleteTodosBulk,
    onShowInfoToast,
  });
  return <div data-testid="kb-harness" />;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  notificationStore.clearInbox();
  workspaceUiStore.resetNavigationForRestore();
});

describe('Antigravity TopBar, Popups, Menus, Confirmations & Power Shortcuts', () => {
  it('SelectField uses localized search placeholder & empty text, scrolls on ArrowDown, and keeps highlight across re-renders', async () => {
    const user = userEvent.setup();
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    const opts = Array.from({ length: 12 }, (_, idx) => `Item ${idx + 1}`);
    const { rerender } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SelectField data-testid="long-select" value="Item 1" onChange={vi.fn()}>
          {opts.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </SelectField>
      </I18nProvider>,
    );

    await user.click(screen.getByTestId('long-select'));
    const menu = screen.getByTestId('long-select-menu');
    const searchInput = within(menu).getByRole('textbox') as HTMLInputElement;
    expect(searchInput.placeholder).toBe(EN_DICTIONARY.searchPlaceholder);

    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(scrollSpy).toHaveBeenCalled();

    rerender(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <SelectField data-testid="long-select" value="Item 1" onChange={vi.fn()}>
          {opts.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </SelectField>
      </I18nProvider>,
    );
    const highlighted = menu.querySelector('[data-highlighted="true"]');
    expect(highlighted).toHaveAttribute('data-value', 'Item 3');

    await user.type(searchInput, 'zzzzzz');
    expect(within(menu).getByText(EN_DICTIONARY.cmdPaletteNoResults)).toBeInTheDocument();
  });

  it('TopBar renders Antigravity layout (Bare Logo, Sidebar, Back/Forward, View Title | Notifications, Settings | GitHub, Sponsor | 3 Windows Controls) without app name or search button', async () => {
    const user = userEvent.setup();
    const onToggleSidebar = vi.fn();
    const onOpenSettings = vi.fn();
    const onOpenGithubModal = vi.fn();
    const onOpenSponsorModal = vi.fn();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TopBar
          viewTitle="Today"
          sidebarCollapsed={false}
          onToggleSidebar={onToggleSidebar}
          onOpenSettings={onOpenSettings}
          onOpenNotificationSettings={vi.fn()}
          onOpenGithubModal={onOpenGithubModal}
          onOpenSponsorModal={onOpenSponsorModal}
        />
      </I18nProvider>,
    );

    // Left controls (bare vector logo, no app name text, no search button)
    const topBar = screen.getByTestId('app-top-bar');
    const brandLogo = screen.getByTestId('topbar-brand-logo');
    expect(brandLogo).toBeInTheDocument();
    expect(brandLogo.querySelector('rect')).toBeNull();
    expect(within(topBar).queryByText('Agendamea')).toBeNull();
    expect(screen.queryByTestId('topbar-search-btn')).toBeNull();
    expect(within(topBar).getByText('Today')).toBeInTheDocument();
    await user.click(screen.getByTestId('topbar-sidebar-toggle'));
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('topbar-nav-back')).toBeDisabled();
    expect(screen.getByTestId('topbar-nav-forward')).toBeDisabled();

    // Right controls: Settings, GitHub, Sponsor, 3 Windows controls
    await user.click(screen.getByTestId('topbar-settings-btn'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('topbar-github-btn'));
    expect(onOpenGithubModal).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('topbar-sponsor-btn'));
    expect(onOpenSponsorModal).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('window-minimize-btn')).toBeInTheDocument();
    expect(screen.getByTestId('window-maximize-btn')).toBeInTheDocument();
    expect(screen.getByTestId('window-close-btn')).toBeInTheDocument();

    // Notifications popover empty state & confirm clear
    await user.click(screen.getByTestId('window-notifications-btn'));
    const emptyBox = screen.getByTestId('window-notifications-empty');
    expect(within(emptyBox).getByText(EN_DICTIONARY.notificationsEmptyTitle)).toBeInTheDocument();
    await user.keyboard('{Escape}');

    act(() => {
      notificationStore.pushInboxItem({
        title: 'Sync Error',
        body: 'Failed',
        eventType: 'cloudSync',
        variant: 'error',
      });
    });

    await user.click(screen.getByTestId('window-notifications-btn'));
    await user.click(screen.getByTestId('window-notifications-clear-btn'));
    expect(screen.getByTestId('window-notifications-clear-confirm')).toBeInTheDocument();
    expect(notificationStore.getState().inbox).toHaveLength(1);

    await user.click(screen.getByTestId('confirm-dialog-confirm-btn'));
    expect(notificationStore.getState().inbox).toHaveLength(0);
  });

  it('ExternalLinkModal displays GitHub & Sponsor confirmation popups with target URL, copy, and open action', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    const { rerender } = render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <ExternalLinkModal variant="github" onClose={onClose} />
      </I18nProvider>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('https://github.com/emirtdede/vellium-tasks')).toBeInTheDocument();
    await user.click(screen.getByTestId('external-modal-open-btn'));
    expect(openSpy).toHaveBeenCalledWith(
      'https://github.com/emirtdede/vellium-tasks',
      '_blank',
      'noopener,noreferrer',
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <ExternalLinkModal variant="sponsor" onClose={onClose} />
      </I18nProvider>,
    );
    expect(screen.getByText('https://github.com/sponsors/emirtdede')).toBeInTheDocument();
  });

  it('ContextMenu uses scrollable max-height and unscaled offset dimensions to prevent viewport clipping', () => {
    render(
      <ContextMenu
        x={900}
        y={500}
        onClose={vi.fn()}
        items={Array.from({ length: 12 }, (_, idx) => ({
          id: `item-${idx}`,
          label: `Action ${idx}`,
          onSelect: vi.fn(),
        }))}
      />,
    );
    const menu = screen.getByTestId('context-menu');
    expect(menu.className).toContain('max-h-[calc(100vh-16px)]');
    expect(menu.className).toContain('overflow-y-auto');
    expect(menu).toHaveAttribute('data-menu-origin');
  });

  it('WorkspaceToolbar renders portal menu without nested tablist and keeps status labels untruncated', () => {
    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <WorkspaceToolbar
          isCompletedView={false}
          statusFilter="all"
          layoutMode="list"
          tagFilter={null}
          completedCountInView={0}
          searchQuery=""
          searchDateFrom=""
          searchDateTo=""
          isDateFilterOpen={false}
          hasDateRangeFilter={false}
          showDateRangeBar={false}
          sortBy="manual"
          onChangeStatusFilter={vi.fn()}
          onChangeLayoutMode={vi.fn()}
          onClearTagFilter={vi.fn()}
          onClearCompleted={vi.fn()}
          onToggleDateFilter={vi.fn()}
          onChangeDateFrom={vi.fn()}
          onChangeDateTo={vi.fn()}
          onClearDateRange={vi.fn()}
          onCloseDateRangeBar={vi.fn()}
          onChangeSortBy={vi.fn()}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByTestId('workspace-display-menu-toggle'));
    const popover = screen.getByTestId('workspace-display-popover');
    expect(within(popover).queryByRole('tablist')).toBeNull();
    expect(screen.getByTestId('status-filter-completed').className).toContain('whitespace-nowrap');
  });

  it('Trash permanent delete requires explicit confirmation popup', async () => {
    const user = userEvent.setup();
    const onPermanentDeleteTodo = vi.fn().mockResolvedValue(undefined);

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TrashSettingsTab
          trashedCategories={[]}
          trashedTodos={[
            makeTodo('tr-1', 'Deleted Task', { deletedAt: '2026-11-28T09:00:00.000Z' }),
          ]}
          onRestoreTodo={vi.fn().mockResolvedValue(undefined)}
          onPermanentDeleteTodo={onPermanentDeleteTodo}
          onRestoreCategory={vi.fn().mockResolvedValue(undefined)}
          onPermanentDeleteCategory={vi.fn().mockResolvedValue(undefined)}
          onEmptyTrash={vi.fn().mockResolvedValue(undefined)}
          formatTimestamp={() => 'Now'}
        />
      </I18nProvider>,
    );

    const delBtn = screen.getByRole('button', { name: /Delete permanently: Deleted Task/i });
    await user.click(delBtn);
    expect(onPermanentDeleteTodo).not.toHaveBeenCalled();
    expect(screen.getByTestId('trash-single-delete-confirm-dialog')).toBeInTheDocument();
    await user.click(screen.getByTestId('trash-single-delete-confirm-btn'));
    expect(onPermanentDeleteTodo).toHaveBeenCalledWith('tr-1');
  });

  it('TodoDetailShell smoothly animates open and closing phases before unmounting', async () => {
    const todo = makeTodo('t-anim', 'Animated detail task');
    const sharedProps = {
      categories: [],
      todayStr: '2026-11-28',
      onClose: vi.fn(),
      onUpdate: vi.fn().mockResolvedValue(true),
      onDelete: vi.fn(),
      onAddSubtask: vi.fn().mockResolvedValue(true),
      onToggleSubtask: vi.fn().mockResolvedValue(undefined),
      onDeleteSubtask: vi.fn().mockResolvedValue(undefined),
    };
    const { rerender } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TodoDetailShell todo={null} {...sharedProps} />
      </I18nProvider>,
    );

    expect(screen.queryByTestId('todo-detail-shell')).toBeNull();

    rerender(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TodoDetailShell todo={todo} {...sharedProps} />
      </I18nProvider>,
    );

    const shell = await screen.findByTestId('todo-detail-shell');
    await waitFor(
      () => {
        expect(shell).toHaveAttribute('data-phase', 'open');
      },
      { timeout: 600 },
    );

    rerender(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <TodoDetailShell todo={null} {...sharedProps} />
      </I18nProvider>,
    );

    expect(screen.getByTestId('todo-detail-shell')).toHaveAttribute('data-phase', 'closing');
    await waitFor(
      () => {
        expect(screen.queryByTestId('todo-detail-shell')).toBeNull();
      },
      { timeout: 600 },
    );
  });

  it('Supports Ctrl+A, Ctrl+C, Ctrl+X, Ctrl+V (move & copy), Delete, and Ctrl+Z power shortcuts', async () => {
    const todos = [makeTodo('t1', 'First task'), makeTodo('t2', 'Second task')];
    const onAddTodo = vi.fn(async (payload: { title: string }) =>
      makeTodo(`new-${Date.now()}`, payload.title),
    );
    const onUpdateTodo = vi.fn().mockResolvedValue(true);
    const onDeleteTodo = vi.fn();
    const onDeleteTodosBulk = vi.fn().mockResolvedValue(undefined);
    const onUndoSoftDelete = vi.fn().mockResolvedValue(undefined);
    const onShowInfoToast = vi.fn();

    const { rerender } = render(
      <KeyboardActionsHarness
        todos={todos}
        onAddTodo={onAddTodo}
        onUpdateTodo={onUpdateTodo}
        onDeleteTodo={onDeleteTodo}
        onDeleteTodosBulk={onDeleteTodosBulk}
        onUndoSoftDelete={onUndoSoftDelete}
        onShowInfoToast={onShowInfoToast}
      />,
    );

    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    expect(workspaceUiStore.getState().selectedTodoIds).toEqual(['t1', 't2']);

    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    expect(workspaceUiStore.getState().clipboard?.mode).toBe('copy');
    expect(workspaceUiStore.getState().clipboard?.todoIds).toEqual(['t1', 't2']);

    fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
    await waitFor(() => expect(onAddTodo).toHaveBeenCalledTimes(2));

    fireEvent.keyDown(window, { key: 'x', ctrlKey: true });
    expect(workspaceUiStore.getState().clipboard?.mode).toBe('cut');
    rerender(
      <KeyboardActionsHarness
        todos={todos}
        viewCatId="cat-work"
        onAddTodo={onAddTodo}
        onUpdateTodo={onUpdateTodo}
        onDeleteTodo={onDeleteTodo}
        onDeleteTodosBulk={onDeleteTodosBulk}
        onUndoSoftDelete={onUndoSoftDelete}
        onShowInfoToast={onShowInfoToast}
      />,
    );
    fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
    await waitFor(() => {
      expect(onUpdateTodo).toHaveBeenCalledWith('t1', { categoryId: 'cat-work' });
      expect(onUpdateTodo).toHaveBeenCalledWith('t2', { categoryId: 'cat-work' });
    });

    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'Delete' });
    await waitFor(() => expect(onDeleteTodosBulk).toHaveBeenCalledWith(['t1', 't2']));

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(onUndoSoftDelete).toHaveBeenCalledTimes(1);
  });
});
