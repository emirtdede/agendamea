import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { KanbanBoardView } from '../../src/components/boards/KanbanBoardView';
import { InfoTooltip } from '../../src/components/InfoTooltip';
import { Sidebar } from '../../src/components/Sidebar';
import { I18nProvider } from '../../src/i18n/I18nContext';
import type { Category, Todo } from '../../src/types';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    name: 'Work',
    color: '#2563eb',
    pinned: false,
    sortOrder: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
  },
];

const SAMPLE_TODOS: Todo[] = [
  {
    id: 'todo-1',
    title: 'Prepare sprint demo',
    notes: '',
    completed: false,
    important: true,
    pinned: false,
    priority: 'high',
    startDate: null,
    dueDate: '2026-11-27',
    dueTime: null,
    categoryId: 'cat-1',
    tags: [],
    sortOrder: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    subtasks: [],
  },
];

describe('UX Enhancements (InfoTooltip, Kanban Full-Height Empty Dashed Box, Context Menus)', () => {
  it('InfoTooltip opens on hover/focus and dismisses cleanly on Escape', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <InfoTooltip text="Helpful guidance text" testId="sample-info" />
      </I18nProvider>,
    );

    const trigger = screen.getByTestId('sample-info');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.hover(trigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Helpful guidance text');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('Kanban empty columns fill full column height with flex-1 dashed box (zero bottom dead gap)', () => {
    const categoryMap = new Map(SAMPLE_CATEGORIES.map((c) => [c.id, c]));
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <KanbanBoardView
          todos={[]}
          categoryMap={categoryMap}
          selectedTodoId={null}
          todayStr="2026-11-27"
          onSelectTodo={vi.fn()}
          onToggleComplete={vi.fn()}
          onToggleImportant={vi.fn()}
          onTogglePin={vi.fn()}
          onUpdateTodo={vi.fn().mockResolvedValue(true)}
          onTodoContextMenu={vi.fn()}
        />
      </I18nProvider>,
    );

    const highCol = screen.getByTestId('kanban-col-high');
    const dashedBox = highCol.querySelector('.border-dashed') as HTMLElement;
    expect(dashedBox).not.toBeNull();
    expect(dashedBox.className).toContain('flex-1');
    expect(dashedBox.parentElement?.className).toContain('flex-1');
  });

  it('opens right-click context menus on Sidebar Smart Views and Kanban Columns', async () => {
    const user = userEvent.setup();
    const onSelectView = vi.fn();
    const onQuickAddInView = vi.fn();
    const onQuickCreateInBoard = vi.fn();

    const { unmount } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <Sidebar
          activeView={{ type: 'smart', id: 'all' }}
          onSelectView={onSelectView}
          onNewTaskInView={onQuickAddInView}
          categories={SAMPLE_CATEGORIES}
          counts={{
            smart: { all: 1, today: 1, important: 1, completed: 0 },
            categories: { 'cat-1': 1 },
          }}
          isCollapsed={false}
          onToggleCollapse={vi.fn()}
          searchQuery=""
          onSearchChange={vi.fn()}
          searchInputRef={React.createRef<HTMLInputElement>()}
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

    const todayBtn = screen.getByRole('button', { name: /Today/i });
    fireEvent.contextMenu(todayBtn, { clientX: 80, clientY: 120 });
    expect(screen.getByTestId('smart-view-context-menu')).toBeInTheDocument();
    await user.click(screen.getByTestId('ctx-item-new-task-in-view'));
    expect(onQuickAddInView).toHaveBeenCalledWith({ type: 'smart', id: 'today' });
    unmount();

    const categoryMap = new Map(SAMPLE_CATEGORIES.map((c) => [c.id, c]));
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <KanbanBoardView
          todos={SAMPLE_TODOS}
          categoryMap={categoryMap}
          selectedTodoId={null}
          todayStr="2026-11-27"
          onSelectTodo={vi.fn()}
          onToggleComplete={vi.fn()}
          onToggleImportant={vi.fn()}
          onTogglePin={vi.fn()}
          onUpdateTodo={vi.fn().mockResolvedValue(true)}
          onTodoContextMenu={vi.fn()}
          onQuickCreateInBoard={onQuickCreateInBoard}
        />
      </I18nProvider>,
    );

    fireEvent.contextMenu(screen.getByTestId('kanban-col-high'), { clientX: 200, clientY: 160 });
    expect(screen.getByTestId('kanban-col-context-menu')).toBeInTheDocument();
    await user.click(screen.getByTestId('ctx-item-add-in-column'));
    expect(onQuickCreateInBoard).toHaveBeenCalledWith({ priority: 'high' });
  });
});
