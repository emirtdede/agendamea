import type {
  ActiveView,
  LayoutMode,
  SettingsTabId,
  SortOption,
  StatusFilter,
  Todo,
} from '../types';
import {
  createSelectorStore,
  type EqualityFn,
  type SelectorStore,
  shallowEqual,
  useSelectorStore,
} from './createSelectorStore';

export interface TodoContextMenuState {
  x: number;
  y: number;
  todo: Todo;
}

export interface DayContextMenuState {
  x: number;
  y: number;
  dateStr: string;
}

export interface WorkspaceClipboardState {
  mode: 'copy' | 'cut';
  todoIds: string[];
  snapshots: Todo[];
  copiedAt: number;
}

export interface NavHistoryEntry {
  activeView: ActiveView;
  layoutMode: LayoutMode;
}

export type ExternalLinkModalVariant = 'github' | 'sponsor' | null;

export interface WorkspaceUiState {
  activeView: ActiveView;
  layoutMode: LayoutMode;
  navHistory: NavHistoryEntry[];
  navIndex: number;
  statusFilter: StatusFilter;
  tagFilter: string | null;
  sortBy: SortOption;
  searchQuery: string;
  searchDateFrom: string;
  searchDateTo: string;
  isDateFilterOpen: boolean;
  selectedTodoId: string | null;
  selectedTodoIds: string[];
  selectionAnchorId: string | null;
  clipboard: WorkspaceClipboardState | null;
  isSettingsOpen: boolean;
  settingsInitialTab: SettingsTabId;
  isNotificationsOpen: boolean;
  externalLinkModal: ExternalLinkModalVariant;
  isCommandPaletteOpen: boolean;
  isWelcomeOpen: boolean;
  isCloseModalOpen: boolean;
  isDictationGuideOpen: boolean;
  isSpellcheckModalOpen: boolean;
  isMobileSidebarOpen: boolean;
  todoContextMenu: TodoContextMenuState | null;
  dayContextMenu: DayContextMenuState | null;
}

export interface WorkspaceUiStore extends SelectorStore<WorkspaceUiState> {
  setActiveView: (view: ActiveView | ((prev: ActiveView) => ActiveView)) => void;
  setLayoutMode: (mode: LayoutMode) => void;
  goBack: () => boolean;
  goForward: () => boolean;
  setStatusFilter: (filter: StatusFilter) => void;
  setTagFilter: (tag: string | null | ((prev: string | null) => string | null)) => void;
  setSortBy: (sort: SortOption | ((prev: SortOption) => SortOption)) => void;
  setSearchQuery: (query: string) => void;
  setSearchDateFrom: (date: string) => void;
  setSearchDateTo: (date: string) => void;
  setIsDateFilterOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setSelectedTodoId: (id: string | null | ((prev: string | null) => string | null)) => void;
  setSelectedTodoIds: (ids: string[], anchorId?: string | null) => void;
  toggleTodoInSelection: (id: string) => void;
  selectTodoRange: (orderedIds: string[], targetId: string) => void;
  clearMultiSelection: () => void;
  setClipboard: (clip: WorkspaceClipboardState | null) => void;
  clearClipboard: () => void;
  openSettings: (tab?: SettingsTabId) => void;
  closeSettings: () => void;
  setIsSettingsOpen: (open: boolean) => void;
  setSettingsInitialTab: (tab: SettingsTabId) => void;
  setIsNotificationsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setExternalLinkModal: (variant: ExternalLinkModalVariant) => void;
  setIsCommandPaletteOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setIsWelcomeOpen: (open: boolean) => void;
  setIsCloseModalOpen: (open: boolean) => void;
  setIsDictationGuideOpen: (open: boolean) => void;
  setIsSpellcheckModalOpen: (open: boolean) => void;
  setIsMobileSidebarOpen: (open: boolean) => void;
  setTodoContextMenu: (menu: TodoContextMenuState | null) => void;
  setDayContextMenu: (menu: DayContextMenuState | null) => void;
  selectView: (view: ActiveView) => void;
  clearSearchAndFilters: () => void;
  resetNavigationForRestore: () => void;
  dismissModals: () => void;
}

const MAX_NAV_HISTORY = 40;
const EMPTY_TODO_IDS: string[] = [];

function isSameView(a: ActiveView, b: ActiveView): boolean {
  return a.type === b.type && a.id === b.id;
}

function pushNavEntry(
  state: WorkspaceUiState,
  nextView: ActiveView,
  nextLayout: LayoutMode,
): { navHistory: NavHistoryEntry[]; navIndex: number } {
  const current = state.navHistory[state.navIndex];
  if (current && isSameView(current.activeView, nextView) && current.layoutMode === nextLayout) {
    return { navHistory: state.navHistory, navIndex: state.navIndex };
  }
  const truncated = state.navHistory.slice(0, state.navIndex + 1);
  truncated.push({ activeView: nextView, layoutMode: nextLayout });
  const capped =
    truncated.length > MAX_NAV_HISTORY
      ? truncated.slice(truncated.length - MAX_NAV_HISTORY)
      : truncated;
  return { navHistory: capped, navIndex: capped.length - 1 };
}

function getInitialWorkspaceUiState(): WorkspaceUiState {
  const initialEntry: NavHistoryEntry = {
    activeView: { type: 'smart', id: 'all' },
    layoutMode: 'list',
  };
  return {
    activeView: initialEntry.activeView,
    layoutMode: initialEntry.layoutMode,
    navHistory: [initialEntry],
    navIndex: 0,
    statusFilter: 'all',
    tagFilter: null,
    sortBy: 'manual',
    searchQuery: '',
    searchDateFrom: '',
    searchDateTo: '',
    isDateFilterOpen: false,
    selectedTodoId: null,
    selectedTodoIds: EMPTY_TODO_IDS,
    selectionAnchorId: null,
    clipboard: null,
    isSettingsOpen: false,
    settingsInitialTab: 'appearance',
    isNotificationsOpen: false,
    externalLinkModal: null,
    isCommandPaletteOpen: false,
    isWelcomeOpen: false,
    isCloseModalOpen: false,
    isDictationGuideOpen: false,
    isSpellcheckModalOpen: false,
    isMobileSidebarOpen: false,
    todoContextMenu: null,
    dayContextMenu: null,
  };
}

export function createWorkspaceUiStore(): WorkspaceUiStore {
  const base = createSelectorStore<WorkspaceUiState>(getInitialWorkspaceUiState);

  const setActiveView = (view: ActiveView | ((prev: ActiveView) => ActiveView)) => {
    const cur = base.getState();
    const next = typeof view === 'function' ? view(cur.activeView) : view;
    const hist = pushNavEntry(cur, next, cur.layoutMode);
    base.patchState({
      activeView: next,
      ...hist,
      selectedTodoIds: EMPTY_TODO_IDS,
      selectionAnchorId: null,
    });
  };

  const setLayoutMode = (layoutMode: LayoutMode) => {
    const cur = base.getState();
    const hist = pushNavEntry(cur, cur.activeView, layoutMode);
    base.patchState({ layoutMode, ...hist });
  };

  const goBack = (): boolean => {
    const cur = base.getState();
    if (cur.navIndex <= 0) return false;
    const targetIdx = cur.navIndex - 1;
    const entry = cur.navHistory[targetIdx];
    if (!entry) return false;
    base.patchState({
      activeView: entry.activeView,
      layoutMode: entry.layoutMode,
      navIndex: targetIdx,
      isSettingsOpen: false,
      selectedTodoIds: EMPTY_TODO_IDS,
      selectionAnchorId: null,
    });
    return true;
  };

  const goForward = (): boolean => {
    const cur = base.getState();
    if (cur.navIndex >= cur.navHistory.length - 1) return false;
    const targetIdx = cur.navIndex + 1;
    const entry = cur.navHistory[targetIdx];
    if (!entry) return false;
    base.patchState({
      activeView: entry.activeView,
      layoutMode: entry.layoutMode,
      navIndex: targetIdx,
      isSettingsOpen: false,
      selectedTodoIds: EMPTY_TODO_IDS,
      selectionAnchorId: null,
    });
    return true;
  };

  const setStatusFilter = (statusFilter: StatusFilter) =>
    base.patchState({ statusFilter, selectedTodoIds: EMPTY_TODO_IDS, selectionAnchorId: null });
  const setTagFilter = (tag: string | null | ((prev: string | null) => string | null)) => {
    const next = typeof tag === 'function' ? tag(base.getState().tagFilter) : tag;
    base.patchState({ tagFilter: next, selectedTodoIds: EMPTY_TODO_IDS, selectionAnchorId: null });
  };
  const setSortBy = (sort: SortOption | ((prev: SortOption) => SortOption)) => {
    const next = typeof sort === 'function' ? sort(base.getState().sortBy) : sort;
    base.patchState({ sortBy: next });
  };
  const setSearchQuery = (searchQuery: string) => base.patchState({ searchQuery });
  const setSearchDateFrom = (searchDateFrom: string) => base.patchState({ searchDateFrom });
  const setSearchDateTo = (searchDateTo: string) => base.patchState({ searchDateTo });
  const setIsDateFilterOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(base.getState().isDateFilterOpen) : open;
    base.patchState({ isDateFilterOpen: next });
  };
  const setSelectedTodoId = (id: string | null | ((prev: string | null) => string | null)) => {
    const next = typeof id === 'function' ? id(base.getState().selectedTodoId) : id;
    base.patchState({ selectedTodoId: next });
  };

  const setSelectedTodoIds = (ids: string[], anchorId?: string | null) => {
    const unique = Array.from(new Set(ids));
    base.patchState({
      selectedTodoIds: unique,
      selectionAnchorId: anchorId !== undefined ? anchorId : (unique[unique.length - 1] ?? null),
      ...(unique.length > 1 ? { selectedTodoId: null } : {}),
    });
  };

  const toggleTodoInSelection = (id: string) => {
    const cur = base.getState();
    const baseSet = new Set(cur.selectedTodoIds);
    if (baseSet.size === 0 && cur.selectedTodoId && cur.selectedTodoId !== id) {
      baseSet.add(cur.selectedTodoId);
    }
    if (baseSet.has(id)) {
      baseSet.delete(id);
    } else {
      baseSet.add(id);
    }
    const nextList = Array.from(baseSet);
    base.patchState({
      selectedTodoIds: nextList,
      selectionAnchorId: id,
      selectedTodoId: null,
    });
  };

  const selectTodoRange = (orderedIds: string[], targetId: string) => {
    const cur = base.getState();
    const anchor = cur.selectionAnchorId ?? cur.selectedTodoId ?? targetId;
    const startIdx = orderedIds.indexOf(anchor);
    const endIdx = orderedIds.indexOf(targetId);
    if (startIdx === -1 || endIdx === -1) {
      base.patchState({
        selectedTodoIds: [targetId],
        selectionAnchorId: targetId,
        selectedTodoId: null,
      });
      return;
    }
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    const slice = orderedIds.slice(lo, hi + 1);
    base.patchState({
      selectedTodoIds: slice,
      selectionAnchorId: anchor,
      selectedTodoId: null,
    });
  };

  const clearMultiSelection = () => {
    if (base.getState().selectedTodoIds.length === 0) return;
    base.patchState({ selectedTodoIds: EMPTY_TODO_IDS, selectionAnchorId: null });
  };

  const setClipboard = (clipboard: WorkspaceClipboardState | null) =>
    base.patchState({ clipboard });
  const clearClipboard = () => {
    if (base.getState().clipboard === null) return;
    base.patchState({ clipboard: null });
  };

  const openSettings = (tab: SettingsTabId = 'appearance') => {
    base.patchState({
      settingsInitialTab: tab,
      isNotificationsOpen: false,
      externalLinkModal: null,
      isSettingsOpen: true,
    });
  };
  const closeSettings = () => {
    base.patchState({
      isSettingsOpen: false,
    });
  };
  const setIsSettingsOpen = (isSettingsOpen: boolean) => base.patchState({ isSettingsOpen });
  const setSettingsInitialTab = (settingsInitialTab: SettingsTabId) =>
    base.patchState({ settingsInitialTab });
  const setIsNotificationsOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(base.getState().isNotificationsOpen) : open;
    base.patchState({ isNotificationsOpen: next });
  };
  const setExternalLinkModal = (externalLinkModal: ExternalLinkModalVariant) => {
    base.patchState({
      externalLinkModal,
      ...(externalLinkModal ? { isNotificationsOpen: false } : {}),
    });
  };
  const setIsCommandPaletteOpen = (open: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof open === 'function' ? open(base.getState().isCommandPaletteOpen) : open;
    base.patchState({ isCommandPaletteOpen: next });
  };
  const setIsWelcomeOpen = (isWelcomeOpen: boolean) => base.patchState({ isWelcomeOpen });
  const setIsCloseModalOpen = (isCloseModalOpen: boolean) => base.patchState({ isCloseModalOpen });
  const setIsMobileSidebarOpen = (isMobileSidebarOpen: boolean) =>
    base.patchState({ isMobileSidebarOpen });
  const setTodoContextMenu = (todoContextMenu: TodoContextMenuState | null) =>
    base.patchState({ todoContextMenu });
  const setDayContextMenu = (dayContextMenu: DayContextMenuState | null) =>
    base.patchState({ dayContextMenu });

  const selectView = (view: ActiveView) => {
    const cur = base.getState();
    const hist = pushNavEntry(cur, view, cur.layoutMode);
    base.patchState({
      isSettingsOpen: false,
      activeView: view,
      ...hist,
      statusFilter: 'all',
      tagFilter: null,
      selectedTodoIds: EMPTY_TODO_IDS,
      selectionAnchorId: null,
    });
  };

  const clearSearchAndFilters = () => {
    base.patchState({
      searchQuery: '',
      searchDateFrom: '',
      searchDateTo: '',
      isDateFilterOpen: false,
      tagFilter: null,
    });
  };

  const resetNavigationForRestore = () => {
    const entry: NavHistoryEntry = {
      activeView: { type: 'smart', id: 'all' },
      layoutMode: 'list',
    };
    base.patchState({
      selectedTodoId: null,
      selectedTodoIds: EMPTY_TODO_IDS,
      selectionAnchorId: null,
      clipboard: null,
      tagFilter: null,
      searchQuery: '',
      searchDateFrom: '',
      searchDateTo: '',
      isDateFilterOpen: false,
      statusFilter: 'all',
      activeView: entry.activeView,
      layoutMode: entry.layoutMode,
      navHistory: [entry],
      navIndex: 0,
    });
  };

  const dismissModals = () => {
    base.patchState({
      isSettingsOpen: false,
      isNotificationsOpen: false,
      externalLinkModal: null,
      isCommandPaletteOpen: false,
      isWelcomeOpen: false,
      isCloseModalOpen: false,
      isDictationGuideOpen: false,
      isSpellcheckModalOpen: false,
    });
  };

  const setIsDictationGuideOpen = (open: boolean) => {
    base.patchState({ isDictationGuideOpen: open });
  };

  const setIsSpellcheckModalOpen = (open: boolean) => {
    base.patchState({ isSpellcheckModalOpen: open });
  };

  return {
    ...base,
    setActiveView,
    setLayoutMode,
    goBack,
    goForward,
    setStatusFilter,
    setTagFilter,
    setSortBy,
    setSearchQuery,
    setSearchDateFrom,
    setSearchDateTo,
    setIsDateFilterOpen,
    setSelectedTodoId,
    setSelectedTodoIds,
    toggleTodoInSelection,
    selectTodoRange,
    clearMultiSelection,
    setClipboard,
    clearClipboard,
    openSettings,
    closeSettings,
    setIsSettingsOpen,
    setSettingsInitialTab,
    setIsNotificationsOpen,
    setExternalLinkModal,
    setIsCommandPaletteOpen,
    setIsWelcomeOpen,
    setIsCloseModalOpen,
    setIsDictationGuideOpen,
    setIsSpellcheckModalOpen,
    setIsMobileSidebarOpen,
    setTodoContextMenu,
    setDayContextMenu,
    selectView,
    clearSearchAndFilters,
    resetNavigationForRestore,
    dismissModals,
  };
}

export const workspaceUiStore = createWorkspaceUiStore();

export function useWorkspaceUiSelector<S>(
  selector: (state: WorkspaceUiState) => S,
  isEqual: EqualityFn<S> = shallowEqual,
): S {
  return useSelectorStore(workspaceUiStore, selector, isEqual);
}
