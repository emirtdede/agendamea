import { type RefObject, useEffect, useRef } from 'react';
import { appLockStore } from '../store/appLockStore';
import { confirmDialogStore } from '../store/confirmDialogStore';
import { preferencesStore } from '../store/preferencesStore';
import { shortcutStore } from '../store/shortcutStore';
import { workspaceUiStore } from '../store/workspaceUiStore';
import { matchesShortcutEvent } from '../utils/shortcuts';
import { getNextZoomPreset, getPrevZoomPreset, resolveEffectiveThemeMode } from '../utils/themes';

interface UseGlobalHotkeysOptions {
  quickAddRef: RefObject<HTMLInputElement | null>;
  focusSidebarSearch: () => void;
  openCommandPalette: () => void;
  keyboardReorderRef: RefObject<((direction: 'up' | 'down') => void) | null>;
}

/**
 * Registers global keyboard shortcuts, G-chord navigation, history Back/Forward,
 * zoom, theme mode toggle, command palette, layout switching, and Escape cascade.
 */
export function useGlobalHotkeys({
  quickAddRef,
  focusSidebarSearch,
  openCommandPalette,
  keyboardReorderRef,
}: UseGlobalHotkeysOptions): void {
  const chordArmedRef = useRef(false);
  const chordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearChord = () => {
      chordArmedRef.current = false;
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (appLockStore.getState().locked || confirmDialogStore.isOpen()) return;
      const ui = workspaceUiStore.getState();
      const scState = shortcutStore.getState();
      const target = e.target as HTMLElement | null;
      const isTypingField = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      // Escape cascade (always active regardless of global shortcut toggle)
      if (e.key === 'Escape') {
        clearChord();
        if (ui.externalLinkModal) {
          workspaceUiStore.setExternalLinkModal(null);
          return;
        }
        if (ui.isNotificationsOpen) {
          workspaceUiStore.setIsNotificationsOpen(false);
          return;
        }
        if (
          ui.isSettingsOpen ||
          ui.isWelcomeOpen ||
          ui.isCloseModalOpen ||
          ui.isCommandPaletteOpen
        ) {
          return;
        }
        if (ui.isMobileSidebarOpen) {
          workspaceUiStore.setIsMobileSidebarOpen(false);
        } else if (ui.selectedTodoIds.length > 0) {
          workspaceUiStore.clearMultiSelection();
        } else if (ui.clipboard?.mode === 'cut') {
          workspaceUiStore.clearClipboard();
        } else if (ui.selectedTodoId) {
          workspaceUiStore.setSelectedTodoId(null);
        } else if (ui.searchQuery || ui.searchDateFrom || ui.searchDateTo) {
          workspaceUiStore.patchState({
            searchQuery: '',
            searchDateFrom: '',
            searchDateTo: '',
            isDateFilterOpen: false,
          });
        } else if (ui.tagFilter) {
          workspaceUiStore.setTagFilter(null);
        }
        return;
      }

      if (!scState.globalShortcutsEnabled) return;
      const sc = scState.customShortcuts;

      // Global accessibility zoom shortcuts
      if (matchesShortcutEvent(e, sc.zoomIn)) {
        e.preventDefault();
        const next = getNextZoomPreset(preferencesStore.getState().zoomPercent);
        preferencesStore.setZoomPercent(next, { silentError: true });
        return;
      }
      if (matchesShortcutEvent(e, sc.zoomOut)) {
        e.preventDefault();
        const next = getPrevZoomPreset(preferencesStore.getState().zoomPercent);
        preferencesStore.setZoomPercent(next, { silentError: true });
        return;
      }
      if (matchesShortcutEvent(e, sc.zoomReset)) {
        e.preventDefault();
        preferencesStore.setZoomPercent(100, { silentError: true });
        return;
      }

      if (matchesShortcutEvent(e, sc.commandPalette)) {
        if (ui.isWelcomeOpen || ui.isCloseModalOpen) return;
        e.preventDefault();
        openCommandPalette();
        return;
      }

      if (ui.isCommandPaletteOpen || ui.externalLinkModal) {
        return;
      }

      if (isTypingField || ui.isSettingsOpen || ui.isWelcomeOpen || ui.isCloseModalOpen) return;

      // G-Chord Navigation (G followed by A / T / I / C / S / K / B / R within 900ms)
      if (scState.chordNavigationEnabled && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const keyLower = e.key.toLowerCase();
        if (chordArmedRef.current) {
          clearChord();
          if (keyLower === 'a') {
            e.preventDefault();
            workspaceUiStore.selectView({ type: 'smart', id: 'all' });
            return;
          }
          if (keyLower === 't') {
            e.preventDefault();
            workspaceUiStore.selectView({ type: 'smart', id: 'today' });
            return;
          }
          if (keyLower === 'i') {
            e.preventDefault();
            workspaceUiStore.selectView({ type: 'smart', id: 'important' });
            return;
          }
          if (keyLower === 'c') {
            e.preventDefault();
            workspaceUiStore.selectView({ type: 'smart', id: 'completed' });
            return;
          }
          if (keyLower === 's') {
            e.preventDefault();
            workspaceUiStore.openSettings('appearance');
            return;
          }
          if (keyLower === 'k') {
            e.preventDefault();
            workspaceUiStore.openSettings('shortcuts');
            return;
          }
          if (keyLower === 'b') {
            e.preventDefault();
            workspaceUiStore.openSettings('data');
            return;
          }
          if (keyLower === 'r') {
            e.preventDefault();
            workspaceUiStore.openSettings('trash');
            return;
          }
        } else if (keyLower === 'g' && !e.shiftKey) {
          chordArmedRef.current = true;
          chordTimerRef.current = window.setTimeout(clearChord, 900);
          return;
        }
      }

      if (matchesShortcutEvent(e, sc.openSettings)) {
        e.preventDefault();
        workspaceUiStore.openSettings('appearance');
        return;
      }
      if (matchesShortcutEvent(e, sc.openNotifications)) {
        e.preventDefault();
        workspaceUiStore.setIsNotificationsOpen((prev) => !prev);
        return;
      }
      if (matchesShortcutEvent(e, sc.toggleSidebar)) {
        e.preventDefault();
        preferencesStore.toggleSidebarCollapsed();
        return;
      }
      if (matchesShortcutEvent(e, sc.navBack)) {
        e.preventDefault();
        workspaceUiStore.goBack();
        return;
      }
      if (matchesShortcutEvent(e, sc.navForward)) {
        e.preventDefault();
        workspaceUiStore.goForward();
        return;
      }
      if (matchesShortcutEvent(e, sc.toggleThemeMode)) {
        e.preventDefault();
        const curMode = resolveEffectiveThemeMode(preferencesStore.getState().themeMode);
        preferencesStore.setThemeMode(curMode === 'dark' ? 'light' : 'dark');
        return;
      }
      if (matchesShortcutEvent(e, sc.toggleHighContrast)) {
        e.preventDefault();
        preferencesStore.setHighContrast(!preferencesStore.getState().highContrast);
        return;
      }
      if (matchesShortcutEvent(e, sc.reorderUp)) {
        e.preventDefault();
        keyboardReorderRef.current?.('up');
        return;
      }
      if (matchesShortcutEvent(e, sc.reorderDown)) {
        e.preventDefault();
        keyboardReorderRef.current?.('down');
        return;
      }
      if (matchesShortcutEvent(e, sc.viewList)) {
        e.preventDefault();
        workspaceUiStore.setLayoutMode('list');
        return;
      }
      if (matchesShortcutEvent(e, sc.viewKanban)) {
        e.preventDefault();
        workspaceUiStore.setLayoutMode('kanban');
        return;
      }
      if (matchesShortcutEvent(e, sc.viewCalendar)) {
        e.preventDefault();
        workspaceUiStore.setLayoutMode('calendar');
        return;
      }
      if (matchesShortcutEvent(e, sc.search)) {
        e.preventDefault();
        focusSidebarSearch();
      } else if (matchesShortcutEvent(e, sc.newTask)) {
        e.preventDefault();
        quickAddRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearChord();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusSidebarSearch, keyboardReorderRef, openCommandPalette, quickAddRef]);
}
