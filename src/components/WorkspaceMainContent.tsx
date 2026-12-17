import { Calendar, Columns3, List, Plus, Search, Settings, X } from 'lucide-react';
import React, { lazy, Suspense, useCallback, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { type WorkspaceUiState, workspaceUiStore } from '../store/workspaceUiStore';
import type { Category, OneDriveStatus, Priority, Todo, TodoPatch } from '../types';
import { ColorDot } from './ColorDot';
import { ContextMenu } from './ContextMenu';
import { OneDriveRecoveryBanner } from './OneDriveRecoveryBanner';
import { QuickAddBar } from './QuickAddBar';
import { VirtualizedTodoList } from './VirtualizedTodoList';
import { WorkspaceEmptyState } from './WorkspaceEmptyState';
import { WorkspaceSkeletons } from './WorkspaceSkeletons';
import { WorkspaceToolbar } from './WorkspaceToolbar';

const CalendarPlannerView = lazy(() =>
  import('./boards/CalendarPlannerView').then((m) => ({ default: m.CalendarPlannerView })),
);
const KanbanBoardView = lazy(() =>
  import('./boards/KanbanBoardView').then((m) => ({ default: m.KanbanBoardView })),
);

export type WorkspaceMainContentUiSlice = Pick<
  WorkspaceUiState,
  | 'activeView'
  | 'layoutMode'
  | 'statusFilter'
  | 'tagFilter'
  | 'sortBy'
  | 'searchQuery'
  | 'searchDateFrom'
  | 'searchDateTo'
  | 'isDateFilterOpen'
  | 'selectedTodoId'
>;

interface WorkspaceMainContentProps {
  ui: WorkspaceMainContentUiSlice;
  activeCategory: Category | null | undefined;
  categories: Category[];
  categoryMap: Map<string, Category>;
  visibleTodos: Todo[];
  viewTitle: string | undefined;
  todayStr: string;
  todayFormatted: string;
  activeCountInView: number;
  completedCountInView: number;
  isCompletedView: boolean;
  hasDateRangeFilter: boolean;
  showDateRangeBar: boolean;
  canDragTodos: boolean;
  isLoading: boolean;
  loadError: string | null;
  oneDrivePrompt: OneDriveStatus | null;
  isRestoringOneDrivePrompt: boolean;
  quickAddRef: React.RefObject<HTMLInputElement | null>;
  draggedTodoId: string | null;
  todoDropTarget: { id: string; position: 'before' | 'after' } | null;
  onRetryLoad: () => void;
  onDismissLoadError: () => void;
  onAddTodo: (payload: {
    id?: string;
    title: string;
    priority: Priority;
    startDate?: string | null;
    dueDate: string | null;
    dueTime?: string | null;
    categoryId: string | null;
    important: boolean;
  }) => Promise<unknown>;
  onClearCompleted: () => void;
  onRestoreOneDrive: () => void;
  onDismissOneDrive: () => void;
  onOpenOneDriveFolder: () => void;
  onSelectTodo: (id: string, event?: React.MouseEvent) => void;
  selectedTodoIds?: ReadonlySet<string>;
  cutTodoIds?: ReadonlySet<string>;
  onToggleComplete: (id: string, completed: boolean) => void;
  onToggleImportant: (id: string, important: boolean) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onUpdateTodo: (id: string, patch: TodoPatch, opts?: { keepalive?: boolean }) => Promise<boolean>;
  onDeleteTodo: (id: string) => void;
  onTagClick: (tag: string) => void;
  onTodoContextMenu: (e: React.MouseEvent, todo: Todo) => void;
  onDayContextMenu: (e: React.MouseEvent, dateStr: string) => void;
  onOpenCommandPalette?: () => void;
  onOpenSettings?: () => void;
  onTodoDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onTodoDragOver: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onTodoDragLeave: (id: string) => void;
  onTodoDrop: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onTodoDragEnd: () => void;
}

export const WorkspaceMainContent = React.memo(function WorkspaceMainContent({
  ui,
  activeCategory,
  categories,
  categoryMap,
  visibleTodos,
  viewTitle,
  todayStr,
  todayFormatted,
  activeCountInView,
  completedCountInView,
  isCompletedView,
  hasDateRangeFilter,
  showDateRangeBar,
  canDragTodos,
  isLoading,
  loadError,
  oneDrivePrompt,
  isRestoringOneDrivePrompt,
  quickAddRef,
  draggedTodoId,
  todoDropTarget,
  onRetryLoad,
  onDismissLoadError,
  onAddTodo,
  onClearCompleted,
  onRestoreOneDrive,
  onDismissOneDrive,
  onOpenOneDriveFolder,
  onSelectTodo,
  selectedTodoIds,
  cutTodoIds,
  onToggleComplete,
  onToggleImportant,
  onTogglePin,
  onUpdateTodo,
  onDeleteTodo,
  onTagClick,
  onTodoContextMenu,
  onDayContextMenu,
  onOpenCommandPalette,
  onOpenSettings,
  onTodoDragStart,
  onTodoDragOver,
  onTodoDragLeave,
  onTodoDrop,
  onTodoDragEnd,
}: WorkspaceMainContentProps) {
  const { t } = useI18n();
  const [canvasCtxMenu, setCanvasCtxMenu] = useState<{ x: number; y: number } | null>(null);

  const handleQuickCreateInBoard = useCallback(
    (preset: { priority?: Priority; dueDate?: string | null; important?: boolean }) => {
      const categoryId = ui.activeView.type === 'category' ? ui.activeView.id : null;
      void onAddTodo({
        title: t.addFirstTaskButton,
        priority: preset.priority ?? 'normal',
        startDate: null,
        dueDate: preset.dueDate ?? null,
        dueTime: null,
        categoryId,
        important: Boolean(preset.important),
      })
        .then((created) => {
          if (
            created &&
            typeof created === 'object' &&
            'id' in created &&
            typeof created.id === 'string'
          ) {
            onSelectTodo(created.id);
          }
        })
        .catch(() => {
          // Error toast already handled by onAddTodo
        });
    },
    [onAddTodo, onSelectTodo, t.addFirstTaskButton, ui.activeView],
  );

  const handleClearTagFilter = useCallback(() => {
    workspaceUiStore.setTagFilter(null);
  }, []);
  const handleToggleDateFilter = useCallback(() => {
    workspaceUiStore.setIsDateFilterOpen((prev) => !prev);
  }, []);
  const handleClearDateRange = useCallback(() => {
    workspaceUiStore.patchState({ searchDateFrom: '', searchDateTo: '' });
  }, []);
  const handleCloseDateRangeBar = useCallback(() => {
    workspaceUiStore.patchState({
      isDateFilterOpen: false,
      searchDateFrom: '',
      searchDateTo: '',
    });
  }, []);
  const handleFocusQuickAdd = useCallback(() => {
    quickAddRef.current?.focus();
  }, [quickAddRef]);

  return (
    <main
      onContextMenu={(e) => {
        if (e.defaultPrevented) return;
        const targetEl = e.target as HTMLElement | null;
        if (
          targetEl?.closest(
            'input, textarea, select, button, a, [data-todo-id], [data-testid="board-todo-card"]',
          )
        ) {
          return;
        }
        e.preventDefault();
        setCanvasCtxMenu({ x: e.clientX, y: e.clientY });
      }}
      className="@container flex-1 min-w-0 overflow-y-auto rounded-none bg-[var(--app-bg)] px-4 pt-5 pb-8 md:px-5 lg:px-6 xl:px-8"
    >
      <div className="mx-auto w-full max-w-[840px] space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeCategory && <ColorDot color={activeCategory.color} size="md" />}
            <h1 className="truncate font-display text-2xl font-bold tracking-tight text-[var(--app-text)]">
              {viewTitle}
            </h1>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <p className="capitalize text-sm text-[var(--app-text-muted)]">{todayFormatted}</p>
            <div className="flex shrink-0 items-center gap-2 font-mono-tabular text-xs whitespace-nowrap text-[var(--app-text-muted)]">
              <span>
                {activeCountInView} {t.activeCountLabel}
              </span>
              {completedCountInView > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {completedCountInView} {t.completedCountLabel}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="animate-fade-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            <span className="min-w-0 flex-1 break-words leading-snug">{loadError}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onRetryLoad}
                className="cursor-pointer rounded-md border border-current px-3 py-1 text-xs font-medium whitespace-nowrap ag-hover-danger-glow transition-colors"
              >
                {t.retry}
              </button>
              <button
                type="button"
                onClick={onDismissLoadError}
                aria-label={t.closeMenu}
                className="cursor-pointer p-1 opacity-75 transition-opacity hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {!isCompletedView && (
          <QuickAddBar
            inputRef={quickAddRef}
            categories={categories}
            todayStr={todayStr}
            defaultCategoryId={ui.activeView.type === 'category' ? ui.activeView.id : null}
            defaultImportant={ui.activeView.type === 'smart' && ui.activeView.id === 'important'}
            defaultDueDate={
              ui.activeView.type === 'smart' && ui.activeView.id === 'today' ? todayStr : null
            }
            onAdd={onAddTodo}
          />
        )}

        <WorkspaceToolbar
          isCompletedView={isCompletedView}
          statusFilter={ui.statusFilter}
          layoutMode={ui.layoutMode}
          tagFilter={ui.tagFilter}
          completedCountInView={completedCountInView}
          searchQuery={ui.searchQuery}
          searchDateFrom={ui.searchDateFrom}
          searchDateTo={ui.searchDateTo}
          isDateFilterOpen={ui.isDateFilterOpen}
          hasDateRangeFilter={hasDateRangeFilter}
          showDateRangeBar={showDateRangeBar}
          sortBy={ui.sortBy}
          onChangeStatusFilter={workspaceUiStore.setStatusFilter}
          onChangeLayoutMode={workspaceUiStore.setLayoutMode}
          onClearTagFilter={handleClearTagFilter}
          onClearCompleted={onClearCompleted}
          onToggleDateFilter={handleToggleDateFilter}
          onChangeDateFrom={workspaceUiStore.setSearchDateFrom}
          onChangeDateTo={workspaceUiStore.setSearchDateTo}
          onClearDateRange={handleClearDateRange}
          onCloseDateRangeBar={handleCloseDateRangeBar}
          onChangeSortBy={workspaceUiStore.setSortBy}
        />

        {oneDrivePrompt && (
          <OneDriveRecoveryBanner
            prompt={oneDrivePrompt}
            isRestoring={isRestoringOneDrivePrompt}
            onRestore={onRestoreOneDrive}
            onDismiss={onDismissOneDrive}
            onOpenFolder={onOpenOneDriveFolder}
          />
        )}

        {isLoading ? (
          <WorkspaceSkeletons layoutMode={ui.layoutMode} />
        ) : ui.layoutMode === 'calendar' ? (
          <div key="view-calendar" className="animate-tab-enter">
            <Suspense fallback={<WorkspaceSkeletons layoutMode="calendar" />}>
              <CalendarPlannerView
                todos={visibleTodos}
                categoryMap={categoryMap}
                todayStr={todayStr}
                selectedTodoId={ui.selectedTodoId}
                selectedTodoIds={selectedTodoIds}
                cutTodoIds={cutTodoIds}
                dragLocked={false}
                onSelectTodo={onSelectTodo}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onTogglePin={onTogglePin}
                onUpdateTodo={onUpdateTodo}
                onTagClick={onTagClick}
                onTodoContextMenu={onTodoContextMenu}
                onDayContextMenu={onDayContextMenu}
              />
            </Suspense>
          </div>
        ) : ui.layoutMode === 'kanban' ? (
          <div key="view-kanban" className="animate-tab-enter">
            <Suspense fallback={<WorkspaceSkeletons layoutMode="kanban" />}>
              <KanbanBoardView
                todos={visibleTodos}
                categoryMap={categoryMap}
                todayStr={todayStr}
                selectedTodoId={ui.selectedTodoId}
                selectedTodoIds={selectedTodoIds}
                cutTodoIds={cutTodoIds}
                dragLocked={false}
                onSelectTodo={onSelectTodo}
                onToggleComplete={onToggleComplete}
                onToggleImportant={onToggleImportant}
                onTogglePin={onTogglePin}
                onUpdateTodo={onUpdateTodo}
                onTagClick={onTagClick}
                onTodoContextMenu={onTodoContextMenu}
                onQuickCreateInBoard={handleQuickCreateInBoard}
              />
            </Suspense>
          </div>
        ) : visibleTodos.length === 0 ? (
          <div
            key={`view-empty-${ui.activeView.type}-${ui.activeView.id}`}
            className="animate-tab-enter"
          >
            <WorkspaceEmptyState
              activeView={ui.activeView}
              hasActiveSearchOrFilter={Boolean(
                ui.searchQuery.trim() || ui.tagFilter || hasDateRangeFilter,
              )}
              isCompletedView={isCompletedView}
              onClearSearchAndFilters={workspaceUiStore.clearSearchAndFilters}
              onFocusQuickAdd={handleFocusQuickAdd}
            />
          </div>
        ) : (
          <div
            key={`view-list-${ui.activeView.type}-${ui.activeView.id}`}
            className="animate-tab-enter"
          >
            <VirtualizedTodoList
              todos={visibleTodos}
              categoryMap={categoryMap}
              todayStr={todayStr}
              selectedTodoId={ui.selectedTodoId}
              selectedTodoIds={selectedTodoIds}
              cutTodoIds={cutTodoIds}
              canDrag={canDragTodos}
              draggedTodoId={draggedTodoId}
              todoDropTarget={todoDropTarget}
              onSelect={onSelectTodo}
              onToggleComplete={onToggleComplete}
              onToggleImportant={onToggleImportant}
              onTogglePin={onTogglePin}
              onDelete={onDeleteTodo}
              onDragStart={onTodoDragStart}
              onDragOver={onTodoDragOver}
              onDragLeave={onTodoDragLeave}
              onDrop={onTodoDrop}
              onDragEnd={onTodoDragEnd}
              onTagClick={onTagClick}
              onContextMenu={onTodoContextMenu}
            />
          </div>
        )}
      </div>

      {canvasCtxMenu && (
        <ContextMenu
          testId="workspace-canvas-context-menu"
          x={canvasCtxMenu.x}
          y={canvasCtxMenu.y}
          onClose={() => setCanvasCtxMenu(null)}
          items={[
            ...(!isCompletedView
              ? [
                  {
                    id: 'canvas-new-task',
                    label: t.shortcutNewTask,
                    icon: <Plus className="h-3.5 w-3.5" />,
                    onSelect: () => quickAddRef.current?.focus(),
                  },
                ]
              : []),
            ...(onOpenCommandPalette
              ? [
                  {
                    id: 'canvas-cmdk',
                    label: `${t.cmdPaletteTriggerLabel} (Ctrl+K)`,
                    icon: <Search className="h-3.5 w-3.5" />,
                    onSelect: () => onOpenCommandPalette(),
                  },
                ]
              : []),
            { id: 'div-layouts', divider: true },
            {
              id: 'layout-list',
              label: t.viewList,
              icon: <List className="h-3.5 w-3.5" />,
              disabled: ui.layoutMode === 'list',
              onSelect: () => workspaceUiStore.setLayoutMode('list'),
            },
            {
              id: 'layout-kanban',
              label: t.viewKanban,
              icon: <Columns3 className="h-3.5 w-3.5" />,
              disabled: ui.layoutMode === 'kanban',
              onSelect: () => workspaceUiStore.setLayoutMode('kanban'),
            },
            {
              id: 'layout-calendar',
              label: t.viewCalendar,
              icon: <Calendar className="h-3.5 w-3.5" />,
              disabled: ui.layoutMode === 'calendar',
              onSelect: () => workspaceUiStore.setLayoutMode('calendar'),
            },
            ...(onOpenSettings
              ? [
                  { id: 'div-settings', divider: true as const },
                  {
                    id: 'canvas-settings',
                    label: t.settings,
                    icon: <Settings className="h-3.5 w-3.5" />,
                    onSelect: () => onOpenSettings(),
                  },
                ]
              : []),
          ]}
        />
      )}
    </main>
  );
});
