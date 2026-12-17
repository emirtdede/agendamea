import { Eye, Home, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useDelayedFocus } from '../hooks/useDelayedFocus';
import { useI18n } from '../i18n/I18nContext';
import { preferencesStore } from '../store/preferencesStore';
import type { ActiveView, Category, CategoryPatch, SmartView } from '../types';
import { createClientId } from '../utils/id';
import { CATEGORY_COLORS } from '../utils/themes';
import { ContextMenu } from './ContextMenu';
import { SidebarCategoryForm } from './sidebar/SidebarCategoryForm';
import { SidebarCategoryList } from './sidebar/SidebarCategoryList';
import { SidebarBrandAndSearch, SidebarSmartViewsNav } from './sidebar/SidebarSearchHeader';

function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return isDesktop;
}

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  categories: Category[];
  counts: {
    smart: Record<SmartView, number>;
    categories: Record<string, number>;
  };
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenCommandPalette?: () => void;
  isSettingsOpen?: boolean;
  onNewTaskInView?: (view: ActiveView) => void;
  onClearAllCompleted?: () => void;
  onNotifyInfo?: (message: string) => void;
  onCreateCategory: (payload: { id: string; name: string; color: string }) => Promise<void>;
  onUpdateCategory: (id: string, patch: CategoryPatch) => Promise<void>;
  onTogglePinCategory: (id: string, pinned: boolean) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onReorderCategories: (orderedIds: string[]) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar = React.memo(function Sidebar({
  activeView,
  onSelectView,
  categories,
  counts,
  isCollapsed,
  onToggleCollapse,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onOpenCommandPalette,
  isSettingsOpen = false,
  onNewTaskInView,
  onClearAllCompleted,
  onNotifyInfo,
  onCreateCategory,
  onUpdateCategory,
  onTogglePinCategory,
  onDeleteCategory,
  onReorderCategories,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useI18n();
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const defaultCatHex = CATEGORY_COLORS[1]?.hex ?? '#3b82f6';
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(defaultCatHex);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editCatName, setEditCatName] = useState('');
  const [editCatColor, setEditCatColor] = useState(defaultCatHex);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [draggedCatId, setDraggedCatId] = useState<string | null>(null);
  const [catDropTarget, setCatDropTarget] = useState<{
    id: string;
    position: 'before' | 'after';
  } | null>(null);
  const [catContextMenu, setCatContextMenu] = useState<{
    x: number;
    y: number;
    category: Category;
  } | null>(null);
  const [smartContextMenu, setSmartContextMenu] = useState<{
    x: number;
    y: number;
    viewId: SmartView;
  } | null>(null);

  const addInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const scheduleFocus = useDelayedFocus();

  const isCreatingRef = useRef(false);
  const pendingCreateIdRef = useRef<string | null>(null);
  const isEditingRef = useRef(false);
  const isDeletingRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const { pinnedCount, unpinnedCount } = useMemo(() => {
    let pinned = 0;
    for (const c of categories) {
      if (c.pinned) pinned += 1;
    }
    return { pinnedCount: pinned, unpinnedCount: categories.length - pinned };
  }, [categories]);

  const draggedCat = useMemo(
    () => (draggedCatId ? (categories.find((c) => c.id === draggedCatId) ?? null) : null),
    [categories, draggedCatId],
  );

  useEffect(() => {
    if (isAddingCategory) addInputRef.current?.focus();
  }, [isAddingCategory]);

  useEffect(() => {
    if (editingCatId) editInputRef.current?.focus();
  }, [editingCatId]);

  const openAddCategoryForm = (fromCollapsed = false) => {
    setEditingCatId(null);
    setConfirmDeleteId(null);
    pendingCreateIdRef.current = null;
    setIsAddingCategory(true);
    if (fromCollapsed && isCollapsed) {
      onToggleCollapse();
      scheduleFocus(() => addInputRef.current?.focus(), 60);
    }
  };

  const closeAddCategoryForm = () => {
    setIsAddingCategory(false);
    setNewCatName('');
    pendingCreateIdRef.current = null;
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingRef.current) return;
    const trimmed = newCatName.trim();
    if (!trimmed) return;

    isCreatingRef.current = true;
    setIsCreatingCategory(true);
    const id = pendingCreateIdRef.current ?? createClientId('cat');
    pendingCreateIdRef.current = id;

    try {
      await onCreateCategory({ id, name: trimmed, color: newCatColor });
      if (!isMountedRef.current) return;
      setNewCatName('');
      setNewCatColor(
        CATEGORY_COLORS[(categories.length + 1) % CATEGORY_COLORS.length]?.hex ?? defaultCatHex,
      );
      setIsAddingCategory(false);
      pendingCreateIdRef.current = null;
    } catch {
      // Keep form open for idempotent retry
    } finally {
      isCreatingRef.current = false;
      if (isMountedRef.current) setIsCreatingCategory(false);
    }
  };

  const startEditingCategory = (cat: Category) => {
    setConfirmDeleteId(null);
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatColor(cat.color);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatId || isEditingRef.current) return;
    const trimmed = editCatName.trim();
    if (!trimmed) return;

    isEditingRef.current = true;
    setIsSavingEdit(true);
    try {
      await onUpdateCategory(editingCatId, { name: trimmed, color: editCatColor });
      if (isMountedRef.current) setEditingCatId(null);
    } catch {
      // Error feedback handled by App toast
    } finally {
      isEditingRef.current = false;
      if (isMountedRef.current) setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    if (isDeletingRef.current) return;
    isDeletingRef.current = true;
    try {
      await onDeleteCategory(id);
      if (isMountedRef.current) setConfirmDeleteId(null);
    } catch {
      // Error feedback handled by App toast
    } finally {
      isDeletingRef.current = false;
    }
  };

  const handleSelectAndClose = (view: ActiveView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const handleOpenCommandPalette = () => {
    if (onOpenCommandPalette) {
      onCloseMobile();
      onOpenCommandPalette();
      return;
    }
    if (isCollapsed) {
      onToggleCollapse();
      scheduleFocus(() => searchInputRef.current?.focus(), 60);
    } else {
      searchInputRef.current?.focus();
    }
  };

  const renderSidebar = (compact: boolean) => (
    <aside
      aria-label="Agendamea"
      data-collapsed={compact ? 'true' : 'false'}
      className={`flex h-full shrink-0 flex-col border-e border-[var(--app-border)] bg-[var(--app-surface)] select-none transition-[width] duration-200 ease-out ${
        compact ? 'w-[60px]' : 'w-[200px] lg:w-[224px] xl:w-[248px]'
      }`}
    >
      <SidebarBrandAndSearch
        compact={compact}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        onSearchChange={onSearchChange}
        onOpenCommandPalette={handleOpenCommandPalette}
      />

      <div className={`flex-1 space-y-4 overflow-y-auto py-2.5 ${compact ? 'px-1.5' : 'px-2.5'}`}>
        <SidebarSmartViewsNav
          compact={compact}
          activeView={activeView}
          isSettingsOpen={isSettingsOpen}
          smartCounts={counts.smart}
          onSelectView={handleSelectAndClose}
          onSmartViewContextMenu={(e, viewId) =>
            setSmartContextMenu({ x: e.clientX, y: e.clientY, viewId })
          }
        />

        <div className="mx-2 h-px bg-[var(--app-border)]" />

        <section aria-label={t.categories}>
          {!compact && (
            <div className="mb-1.5 flex items-center justify-between ps-3 pe-1">
              <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--app-text-muted)]">
                {t.categories}
              </h2>
              <button
                type="button"
                data-testid="sidebar-add-category-btn"
                onClick={() =>
                  isAddingCategory ? closeAddCategoryForm() : openAddCategoryForm(false)
                }
                aria-label={t.newCategory}
                title={t.newCategory}
                className="flex h-6 w-6 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <SidebarCategoryList
            compact={compact}
            categories={categories}
            countsByCategory={counts.categories}
            activeView={activeView}
            isSettingsOpen={isSettingsOpen}
            dragLocked={false}
            pinnedCount={pinnedCount}
            unpinnedCount={unpinnedCount}
            isAddingCategory={isAddingCategory}
            editingCatId={editingCatId}
            editCatName={editCatName}
            editCatColor={editCatColor}
            isSavingEdit={isSavingEdit}
            editInputRef={editInputRef}
            confirmDeleteId={confirmDeleteId}
            draggedCatId={draggedCatId}
            draggedCat={draggedCat}
            catDropTarget={catDropTarget}
            onSelectCategory={(id) => handleSelectAndClose({ type: 'category', id })}
            onOpenContextMenu={(e, category) =>
              setCatContextMenu({ x: e.clientX, y: e.clientY, category })
            }
            onStartEdit={startEditingCategory}
            onCancelEdit={() => setEditingCatId(null)}
            onChangeEditName={setEditCatName}
            onChangeEditColor={setEditCatColor}
            onSubmitEdit={handleEditSubmit}
            onRequestDelete={setConfirmDeleteId}
            onConfirmDelete={handleConfirmDelete}
            onTogglePinCategory={onTogglePinCategory}
            onReorderCategories={onReorderCategories}
            setDraggedCatId={setDraggedCatId}
            setCatDropTarget={setCatDropTarget}
          />

          <SidebarCategoryForm
            compact={compact}
            isAddingCategory={isAddingCategory}
            isCreatingCategory={isCreatingCategory}
            newCatName={newCatName}
            newCatColor={newCatColor}
            addInputRef={addInputRef}
            onChangeName={setNewCatName}
            onChangeColor={setNewCatColor}
            onOpenFromCollapsed={() => openAddCategoryForm(true)}
            onClose={closeAddCategoryForm}
            onSubmit={handleCreateSubmit}
          />
        </section>
      </div>
    </aside>
  );

  const isDesktopViewport = useIsDesktopViewport();
  const mobilePresence = useAnimatedPresence(!isDesktopViewport && isOpenMobile, 195);

  return (
    <>
      {isDesktopViewport && (
        <div className="hidden h-full md:flex">{renderSidebar(isCollapsed)}</div>
      )}

      {!isDesktopViewport && mobilePresence.shouldRender && (
        <div
          className={`fixed inset-x-0 bottom-0 top-10 z-40 flex md:hidden ${
            mobilePresence.isClosing ? 'pointer-events-none' : ''
          }`}
        >
          <button
            type="button"
            aria-label={t.closeMenu}
            onClick={onCloseMobile}
            className={`ag-modal-scrim fixed inset-x-0 bottom-0 top-10 bg-black/45 backdrop-blur-[1px] ${
              mobilePresence.isClosing ? 'animate-fade-out' : 'animate-fade-in'
            }`}
          />
          <div
            data-mobile-drawer="true"
            className={`relative z-10 flex h-full ${
              mobilePresence.isClosing ? 'animate-slide-out-left' : 'animate-slide-in-left'
            }`}
          >
            {renderSidebar(false)}
          </div>
        </div>
      )}

      {smartContextMenu && (
        <ContextMenu
          testId="smart-view-context-menu"
          x={smartContextMenu.x}
          y={smartContextMenu.y}
          onClose={() => setSmartContextMenu(null)}
          items={[
            {
              id: 'open-view',
              label: t.ctxOpenView,
              icon: <Eye className="h-3.5 w-3.5" />,
              onSelect: () => handleSelectAndClose({ type: 'smart', id: smartContextMenu.viewId }),
            },
            ...(smartContextMenu.viewId !== 'completed' && onNewTaskInView
              ? [
                  {
                    id: 'new-task-in-view',
                    label: t.shortcutNewTask,
                    icon: <Plus className="h-3.5 w-3.5" />,
                    onSelect: () => {
                      onCloseMobile();
                      onNewTaskInView({ type: 'smart', id: smartContextMenu.viewId });
                    },
                  },
                ]
              : []),
            ...(smartContextMenu.viewId === 'all' ||
            smartContextMenu.viewId === 'today' ||
            smartContextMenu.viewId === 'important'
              ? [
                  { id: 'div-startup', divider: true as const },
                  {
                    id: 'set-startup',
                    label: t.ctxSetStartupView,
                    icon: <Home className="h-3.5 w-3.5" />,
                    onSelect: () => {
                      const target = smartContextMenu.viewId as 'all' | 'today' | 'important';
                      preferencesStore.setDefaultStartupView(target);
                      onNotifyInfo?.(t.ctxStartupViewUpdatedToast);
                    },
                  },
                ]
              : []),
            ...(smartContextMenu.viewId === 'completed' &&
            counts.smart.completed > 0 &&
            onClearAllCompleted
              ? [
                  { id: 'div-clear', divider: true as const },
                  {
                    id: 'clear-completed',
                    label: t.clearCompleted,
                    icon: <Trash2 className="h-3.5 w-3.5" />,
                    danger: true,
                    onSelect: () => onClearAllCompleted(),
                  },
                ]
              : []),
          ]}
        />
      )}

      {catContextMenu && (
        <ContextMenu
          testId="category-context-menu"
          x={catContextMenu.x}
          y={catContextMenu.y}
          onClose={() => setCatContextMenu(null)}
          items={[
            {
              id: 'rename',
              label: t.ctxRename,
              icon: <Pencil className="h-3.5 w-3.5" />,
              onSelect: () => {
                if (isCollapsed) onToggleCollapse();
                startEditingCategory(catContextMenu.category);
              },
            },
            {
              id: 'pin',
              label: catContextMenu.category.pinned ? t.unpinLabel : t.pinLabel,
              icon: <Pin className="h-3.5 w-3.5" />,
              onSelect: () =>
                void onTogglePinCategory(
                  catContextMenu.category.id,
                  !catContextMenu.category.pinned,
                ),
            },
            { id: 'div-1', divider: true },
            {
              id: 'delete',
              label: t.deleteToTrashButton,
              icon: <Trash2 className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => {
                if (isCollapsed) onToggleCollapse();
                setConfirmDeleteId(catContextMenu.category.id);
              },
            },
          ]}
        />
      )}
    </>
  );
});
