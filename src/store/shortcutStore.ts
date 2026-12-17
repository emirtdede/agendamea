import { api } from '../api/client';
import type { AppSettings } from '../types';
import {
  type CustomShortcutsMap,
  DEFAULT_CUSTOM_SHORTCUTS,
  DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT,
  type ShortcutActionId,
  sanitizeCustomShortcuts,
} from '../utils/shortcuts';
import {
  createSelectorStore,
  type EqualityFn,
  type SelectorStore,
  shallowEqual,
  useSelectorStore,
} from './createSelectorStore';
import { reportStoreError } from './storeErrorBus';

export const DEFAULT_GLOBAL_QUICK_ADD_KEY = DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT;

export interface ShortcutStoreState {
  globalShortcutsEnabled: boolean;
  chordNavigationEnabled: boolean;
  globalQuickAddShortcut: boolean;
  globalQuickAddShortcutKey: string;
  quickAddRegistered: boolean;
  customShortcuts: CustomShortcutsMap;
}

export interface ShortcutStore extends SelectorStore<ShortcutStoreState> {
  hydrate: (
    settings: AppSettings,
    options?: { fallbackDefaults?: boolean; syncDesktop?: boolean },
  ) => void;
  setGlobalShortcutsEnabled: (enabled: boolean) => void;
  setChordNavigationEnabled: (enabled: boolean) => void;
  setGlobalQuickAddEnabled: (enabled: boolean) => void;
  setGlobalQuickAddKey: (nextKey: string) => void;
  setCustomShortcut: (action: ShortcutActionId, nextShortcut: string) => void;
  refreshOsStatus: () => Promise<void>;
  autoResolveOsConflicts: () => Promise<void>;
  resetAll: () => void;
}

function getInitialShortcutState(): ShortcutStoreState {
  return {
    globalShortcutsEnabled: true,
    chordNavigationEnabled: true,
    globalQuickAddShortcut: true,
    globalQuickAddShortcutKey: DEFAULT_GLOBAL_QUICK_ADD_KEY,
    quickAddRegistered: true,
    customShortcuts: { ...DEFAULT_CUSTOM_SHORTCUTS },
  };
}

export function createShortcutStore(
  persistSettings: (patch: Partial<AppSettings>) => Promise<AppSettings> = (patch) =>
    api.updateSettings(patch),
  onError: (err: unknown) => void = (err) => reportStoreError(err),
): ShortcutStore {
  const base = createSelectorStore<ShortcutStoreState>(getInitialShortcutState);
  let hotkeySyncSeq = 0;

  const getBridge = () => (typeof window !== 'undefined' ? window.agendameaWindow : undefined);

  const syncNativeQuickAdd = (
    enabled: boolean | null,
    key: string | null,
    options?: { persistKeyResult?: boolean; previousKey?: string },
  ): void => {
    const bridge = getBridge();
    if (!bridge) return;
    const seq = ++hotkeySyncSeq;
    void (async () => {
      try {
        let lastRegistered: boolean | undefined;
        let resolvedKey: string | null = null;
        if (enabled !== null && bridge.setGlobalQuickAddShortcut) {
          const res = await bridge.setGlobalQuickAddShortcut(enabled);
          if (seq !== hotkeySyncSeq) return;
          if (res && typeof res.registered === 'boolean') lastRegistered = res.registered;
        }
        if (key !== null && bridge.setGlobalQuickAddShortcutKey) {
          const res = await bridge.setGlobalQuickAddShortcutKey(key);
          if (seq !== hotkeySyncSeq) return;
          if (res && typeof res.registered === 'boolean') lastRegistered = res.registered;
          if (
            res &&
            typeof res.globalQuickAddShortcutKey === 'string' &&
            res.globalQuickAddShortcutKey.trim()
          ) {
            resolvedKey = res.globalQuickAddShortcutKey.trim();
          } else {
            resolvedKey = key;
          }
        }
        if (seq !== hotkeySyncSeq) return;
        const patch: Partial<ShortcutStoreState> = {};
        if (typeof lastRegistered === 'boolean') {
          patch.quickAddRegistered = lastRegistered;
        }
        const rolledBack = resolvedKey !== null && key !== null && resolvedKey !== key;
        if (rolledBack && resolvedKey !== null) {
          patch.globalQuickAddShortcutKey = resolvedKey;
        }
        if (Object.keys(patch).length > 0) {
          base.patchState(patch);
        }
        if (resolvedKey !== null && (options?.persistKeyResult || rolledBack)) {
          void persistSettings({ globalQuickAddShortcutKey: resolvedKey }).catch(onError);
        }
      } catch {
        if (seq === hotkeySyncSeq && options?.persistKeyResult && options.previousKey) {
          base.patchState({ globalQuickAddShortcutKey: options.previousKey });
        }
      }
    })();
  };

  const hydrate = (
    settings: AppSettings,
    options?: { fallbackDefaults?: boolean; syncDesktop?: boolean },
  ): void => {
    const prev = base.getState();
    const nextGlobalEnabled =
      typeof settings.globalShortcutsEnabled === 'boolean'
        ? settings.globalShortcutsEnabled
        : options?.fallbackDefaults
          ? true
          : prev.globalShortcutsEnabled;
    const nextChordEnabled =
      typeof settings.chordNavigationEnabled === 'boolean'
        ? settings.chordNavigationEnabled
        : options?.fallbackDefaults
          ? true
          : prev.chordNavigationEnabled;
    const nextQuickAddEnabled =
      typeof settings.globalQuickAddShortcut === 'boolean'
        ? settings.globalQuickAddShortcut
        : options?.fallbackDefaults
          ? true
          : prev.globalQuickAddShortcut;
    const nextQuickAddKey =
      typeof settings.globalQuickAddShortcutKey === 'string' &&
      settings.globalQuickAddShortcutKey.trim()
        ? settings.globalQuickAddShortcutKey.trim()
        : options?.fallbackDefaults
          ? DEFAULT_GLOBAL_QUICK_ADD_KEY
          : prev.globalQuickAddShortcutKey;
    const nextCustom = sanitizeCustomShortcuts(settings.customShortcuts);
    const customChanged = !shallowEqual(prev.customShortcuts, nextCustom);

    base.patchState({
      globalShortcutsEnabled: nextGlobalEnabled,
      chordNavigationEnabled: nextChordEnabled,
      globalQuickAddShortcut: nextQuickAddEnabled,
      globalQuickAddShortcutKey: nextQuickAddKey,
      customShortcuts: customChanged ? nextCustom : prev.customShortcuts,
    });

    if (options?.syncDesktop) {
      const syncEnabled =
        typeof settings.globalQuickAddShortcut === 'boolean' || options.fallbackDefaults
          ? nextQuickAddEnabled
          : null;
      const syncKey =
        (typeof settings.globalQuickAddShortcutKey === 'string' &&
          settings.globalQuickAddShortcutKey.trim()) ||
        options.fallbackDefaults
          ? nextQuickAddKey
          : null;
      syncNativeQuickAdd(syncEnabled, syncKey);
    }
  };

  const refreshOsStatus = async (): Promise<void> => {
    try {
      const st = await getBridge()?.getShortcutStatus?.();
      if (st) {
        const prev = base.getState();
        const patch: Partial<ShortcutStoreState> = {
          quickAddRegistered: Boolean(st.quickAddRegistered),
        };
        const persistPatch: Partial<AppSettings> = {};
        if (st.quickAddKey && st.quickAddKey !== prev.globalQuickAddShortcutKey) {
          patch.globalQuickAddShortcutKey = st.quickAddKey;
          persistPatch.globalQuickAddShortcutKey = st.quickAddKey;
        }
        base.patchState(patch);
        if (Object.keys(persistPatch).length > 0) {
          void persistSettings(persistPatch).catch(onError);
        }
      }
    } catch {
      // Ignore outside desktop shell
    }
  };

  const autoResolveOsConflicts = async (): Promise<void> => {
    try {
      const res = await getBridge()?.autoResolveShortcuts?.();
      if (!res) {
        await refreshOsStatus();
        return;
      }
      const prev = base.getState();
      const patch: Partial<ShortcutStoreState> = {
        quickAddRegistered:
          typeof res.quickAddRegistered === 'boolean'
            ? res.quickAddRegistered
            : prev.quickAddRegistered,
      };
      const persistPatch: Partial<AppSettings> = {};
      if (res.quickAddKey && res.quickAddKey !== prev.globalQuickAddShortcutKey) {
        patch.globalQuickAddShortcutKey = res.quickAddKey;
        persistPatch.globalQuickAddShortcutKey = res.quickAddKey;
      }
      base.patchState(patch);
      if (Object.keys(persistPatch).length > 0) {
        void persistSettings(persistPatch).catch(onError);
      }
    } catch {
      // Ignore outside desktop shell
    }
  };

  const setGlobalShortcutsEnabled = (enabled: boolean): void => {
    base.patchState({ globalShortcutsEnabled: enabled });
    void persistSettings({ globalShortcutsEnabled: enabled }).catch(onError);
  };

  const setChordNavigationEnabled = (enabled: boolean): void => {
    base.patchState({ chordNavigationEnabled: enabled });
    void persistSettings({ chordNavigationEnabled: enabled }).catch(onError);
  };

  const setGlobalQuickAddEnabled = (enabled: boolean): void => {
    base.patchState({ globalQuickAddShortcut: enabled });
    syncNativeQuickAdd(enabled, null);
    void persistSettings({ globalQuickAddShortcut: enabled }).catch(onError);
  };

  const setGlobalQuickAddKey = (nextKey: string): void => {
    const previousKey = base.getState().globalQuickAddShortcutKey;
    base.patchState({ globalQuickAddShortcutKey: nextKey });
    if (getBridge()?.setGlobalQuickAddShortcutKey) {
      syncNativeQuickAdd(null, nextKey, { persistKeyResult: true, previousKey });
      return;
    }
    void persistSettings({ globalQuickAddShortcutKey: nextKey }).catch(onError);
  };

  const setCustomShortcut = (action: ShortcutActionId, nextShortcut: string): void => {
    const next: CustomShortcutsMap = {
      ...base.getState().customShortcuts,
      [action]: nextShortcut,
    };
    base.patchState({ customShortcuts: next });
    void persistSettings({ customShortcuts: next }).catch(onError);
  };

  const resetAll = (): void => {
    const defaults: CustomShortcutsMap = { ...DEFAULT_CUSTOM_SHORTCUTS };
    base.patchState({
      globalShortcutsEnabled: true,
      chordNavigationEnabled: true,
      globalQuickAddShortcut: true,
      globalQuickAddShortcutKey: DEFAULT_GLOBAL_QUICK_ADD_KEY,
      customShortcuts: defaults,
    });
    const seq = ++hotkeySyncSeq;
    const bridge = getBridge();
    void (async () => {
      try {
        await bridge?.setGlobalQuickAddShortcut?.(true);
        if (seq !== hotkeySyncSeq) return;
        await bridge?.setGlobalQuickAddShortcutKey?.(DEFAULT_GLOBAL_QUICK_ADD_KEY);
      } catch {
        /* ignore */
      } finally {
        if (seq === hotkeySyncSeq) {
          void refreshOsStatus();
        }
      }
    })();
    void persistSettings({
      globalShortcutsEnabled: true,
      chordNavigationEnabled: true,
      globalQuickAddShortcut: true,
      globalQuickAddShortcutKey: DEFAULT_GLOBAL_QUICK_ADD_KEY,
      customShortcuts: defaults,
    }).catch(onError);
  };

  return {
    ...base,
    hydrate,
    setGlobalShortcutsEnabled,
    setChordNavigationEnabled,
    setGlobalQuickAddEnabled,
    setGlobalQuickAddKey,
    setCustomShortcut,
    refreshOsStatus,
    autoResolveOsConflicts,
    resetAll,
  };
}

export const shortcutStore = createShortcutStore();

export function useShortcutSelector<S>(
  selector: (state: ShortcutStoreState) => S,
  isEqual: EqualityFn<S> = shallowEqual,
): S {
  return useSelectorStore(shortcutStore, selector, isEqual);
}
