import { api } from '../api/client';
import { readInitialLanguage } from '../i18n/I18nContext';
import { isValidLanguageCode, type LanguageCode, resolveSystemLanguage } from '../i18n/languages';
import type {
  AppIconMode,
  AppSettings,
  ButtonTextColorMode,
  CloseBehavior,
  ColorThemePresetId,
  CompletedTaskBehavior,
  DefaultStartupView,
  GradientSpec,
  LayoutMode,
  ListDensity,
  Priority,
  PriorityColors,
  ThemeId,
  ThemeMode,
  TimeFormatPreference,
  TrashAutoPurgeDays,
  WeekStartDay,
  WindowBackdropKind,
} from '../types';
import { safeRemoveLocalStorage, safeSetLocalStorage } from '../utils/storage';
import {
  clampZoomPercent,
  DEFAULT_GRADIENT,
  DEFAULT_PRIORITY_COLORS,
  getColorPreset,
  isValidAppIconMode,
  isValidColorPresetId,
  normalizeHexColor,
  normalizeThemeId,
  sanitizeButtonTextColorMode,
  sanitizeGradientSpec,
  sanitizePriorityColors,
  sanitizeWindowBackdrop,
} from '../utils/themes';
import {
  createSelectorStore,
  type EqualityFn,
  type SelectorStore,
  shallowEqual,
  useSelectorStore,
} from './createSelectorStore';
import { reportStoreError } from './storeErrorBus';

export interface PreferencesStoreState {
  hydrated: boolean;
  themeMode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop: WindowBackdropKind;
  customThemeColor: string;
  themeGradient: GradientSpec;
  buttonTextColorMode: ButtonTextColorMode;
  customButtonTextColor: string;
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  appIconGradient: GradientSpec;
  listDensity: ListDensity;
  showMenuCounts: boolean;
  zoomPercent: number;
  highContrast: boolean;
  reducedMotion: boolean;
  strongFocusRing: boolean;
  closeBehavior: CloseBehavior;
  launchAtStartup: boolean;
  launchMinimizedToTray: boolean;
  weekStartsOn: WeekStartDay;
  timeFormat: TimeFormatPreference;
  defaultStartupView: DefaultStartupView;
  defaultLayoutMode: LayoutMode;
  defaultPriority: Priority;
  priorityColors: PriorityColors;
  completedTaskBehavior: CompletedTaskBehavior;
  confirmBeforeDelete: boolean;
  trashAutoPurgeDays: TrashAutoPurgeDays;
  language: LanguageCode;
  pendingLanguage: LanguageCode | null;
  sidebarCollapsed: boolean;
}

export interface PreferencesStore extends SelectorStore<PreferencesStoreState> {
  setThemeMode: (mode: ThemeMode) => void;
  setThemeId: (id: ThemeId) => void;
  setWindowBackdrop: (backdrop: WindowBackdropKind) => void;
  setCustomThemeColor: (rawHex: string) => void;
  setThemeGradient: (spec: GradientSpec, activate?: boolean) => void;
  setButtonTextColorMode: (mode: ButtonTextColorMode) => void;
  setCustomButtonTextColor: (rawHex: string) => void;
  setAppIconMode: (mode: AppIconMode) => void;
  setAppIconPresetId: (presetId: ColorThemePresetId) => void;
  setCustomIconColor: (rawHex: string) => void;
  setAppIconGradient: (spec: GradientSpec, activate?: boolean) => void;
  setListDensity: (density: ListDensity) => void;
  setShowMenuCounts: (enabled: boolean) => void;
  resetAppearance: () => void;
  resetAppIcon: () => void;
  resetWorkspaceDefaults: () => void;
  resetLanguageRegion: () => void;
  setZoomPercent: (zoom: number, options?: { silentError?: boolean }) => void;
  setHighContrast: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setStrongFocusRing: (enabled: boolean) => void;
  resetAccessibility: () => void;
  setCloseBehavior: (behavior: CloseBehavior, options?: { persist?: boolean }) => Promise<void>;
  setLaunchAtStartup: (enabled: boolean) => void;
  setLaunchMinimizedToTray: (enabled: boolean) => void;
  setWeekStartsOn: (day: WeekStartDay) => void;
  setTimeFormat: (fmt: TimeFormatPreference) => void;
  setDefaultStartupView: (view: DefaultStartupView) => void;
  setDefaultLayoutMode: (mode: LayoutMode) => void;
  setDefaultPriority: (prio: Priority) => void;
  setPriorityColor: (priority: Priority, rawHex: string) => void;
  resetPriorityColors: () => void;
  setCompletedTaskBehavior: (behavior: CompletedTaskBehavior) => void;
  setConfirmBeforeDelete: (enabled: boolean) => void;
  setTrashAutoPurgeDays: (days: TrashAutoPurgeDays) => void;
  resetGeneral: () => void;
  setLanguage: (nextLang: LanguageCode) => void;
  saveLanguageForNextLaunch: (nextLang: LanguageCode) => Promise<boolean>;
  toggleSidebarCollapsed: () => void;
  expandSidebarIfCollapsed: () => boolean;
  syncFromBootstrap: (
    settings: AppSettings,
    options?: { fromExternalSse?: boolean },
  ) => Promise<void>;
  applyRestored: (settings: AppSettings) => void;
  disposeTimers: () => void;
}

export function readInitialTheme(): {
  mode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop: WindowBackdropKind;
  customThemeColor: string;
  themeGradient: GradientSpec;
  buttonTextColorMode: ButtonTextColorMode;
  customButtonTextColor: string;
  hasStoredPreference: boolean;
} {
  try {
    const savedMode = localStorage.getItem('agendamea-theme-mode');
    const savedId = localStorage.getItem('agendamea-theme-id');
    const savedBackdropRaw =
      localStorage.getItem('agendamea-window-backdrop') ??
      localStorage.getItem('agendamea-theme-backdrop');
    const savedCustom = normalizeHexColor(
      localStorage.getItem('agendamea-custom-theme-color') ?? '',
    );
    const savedGradRaw = localStorage.getItem('agendamea-theme-gradient');
    const savedGrad = savedGradRaw
      ? sanitizeGradientSpec(JSON.parse(savedGradRaw))
      : sanitizeGradientSpec(DEFAULT_GRADIENT);
    const savedBtnTextMode = sanitizeButtonTextColorMode(
      localStorage.getItem('agendamea-button-text-color-mode'),
    );
    const savedCustomBtnText =
      normalizeHexColor(localStorage.getItem('agendamea-custom-button-text-color') ?? '') ??
      '#000000';
    const hasMode = savedMode === 'light' || savedMode === 'dark' || savedMode === 'system';
    const hasId = Boolean(savedId);
    const hasExplicitBackdrop =
      savedBackdropRaw === 'acrylic' || savedBackdropRaw === 'mica' || savedBackdropRaw === 'none';
    const rawNormId = savedId ? normalizeThemeId(savedId) : 'gradient';
    const migratedBackdrop: WindowBackdropKind = hasExplicitBackdrop
      ? savedBackdropRaw
      : rawNormId === 'backdrop-acrylic'
        ? 'acrylic'
        : rawNormId === 'backdrop-mica'
          ? 'mica'
          : !hasId
            ? 'acrylic'
            : 'none';
    const cleanThemeId: ThemeId =
      rawNormId === 'backdrop-acrylic' || rawNormId === 'backdrop-mica'
        ? 'palette-black'
        : rawNormId;
    return {
      mode: savedMode === 'dark' ? 'dark' : savedMode === 'light' ? 'light' : 'system',
      themeId: cleanThemeId,
      windowBackdrop: migratedBackdrop,
      customThemeColor: savedCustom ?? '#1d4ed8',
      themeGradient: savedGrad,
      buttonTextColorMode: savedBtnTextMode,
      customButtonTextColor: savedCustomBtnText,
      hasStoredPreference: hasMode || hasId || hasExplicitBackdrop,
    };
  } catch {
    return {
      mode: 'system',
      themeId: 'gradient',
      windowBackdrop: 'acrylic',
      customThemeColor: '#1d4ed8',
      themeGradient: sanitizeGradientSpec(DEFAULT_GRADIENT),
      buttonTextColorMode: 'auto',
      customButtonTextColor: '#000000',
      hasStoredPreference: false,
    };
  }
}

function readInitialAccessibility(): {
  zoomPercent: number;
  highContrast: boolean;
  reducedMotion: boolean;
  strongFocusRing: boolean;
  listDensity: ListDensity;
} {
  try {
    const rawDensity = localStorage.getItem('agendamea-list-density');
    const listDensity: ListDensity =
      rawDensity === 'compact' || rawDensity === 'spacious' ? rawDensity : 'comfortable';
    return {
      zoomPercent: clampZoomPercent(localStorage.getItem('agendamea-zoom-percent') ?? 100),
      highContrast: localStorage.getItem('agendamea-high-contrast') === 'true',
      reducedMotion: localStorage.getItem('agendamea-reduced-motion') === 'true',
      strongFocusRing: localStorage.getItem('agendamea-strong-focus-ring') === 'true',
      listDensity,
    };
  } catch {
    return {
      zoomPercent: 100,
      highContrast: false,
      reducedMotion: false,
      strongFocusRing: false,
      listDensity: 'comfortable',
    };
  }
}

function readInitialAppIcon(): {
  appIconMode: AppIconMode;
  appIconPresetId: ColorThemePresetId;
  customIconColor: string;
  appIconGradient: GradientSpec;
} {
  try {
    const rawMode = localStorage.getItem('agendamea-app-icon-mode');
    const rawPreset = localStorage.getItem('agendamea-app-icon-preset');
    const rawCustom = normalizeHexColor(localStorage.getItem('agendamea-custom-icon-color') ?? '');
    const rawGrad = localStorage.getItem('agendamea-app-icon-gradient');
    return {
      appIconMode: isValidAppIconMode(rawMode) ? rawMode : 'match-theme',
      appIconPresetId: isValidColorPresetId(rawPreset) ? rawPreset : 'black',
      customIconColor: rawCustom ?? '#ad4040',
      appIconGradient: rawGrad
        ? sanitizeGradientSpec(JSON.parse(rawGrad))
        : sanitizeGradientSpec(DEFAULT_GRADIENT),
    };
  } catch {
    return {
      appIconMode: 'match-theme',
      appIconPresetId: 'black',
      customIconColor: '#ad4040',
      appIconGradient: sanitizeGradientSpec(DEFAULT_GRADIENT),
    };
  }
}

function readInitialSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem('agendamea-sidebar-collapsed') === 'true';
  } catch {
    return false;
  }
}

function readInitialPriorityColors(): PriorityColors {
  try {
    const raw = localStorage.getItem('agendamea-priority-colors');
    if (raw) {
      return sanitizePriorityColors(JSON.parse(raw) as Partial<PriorityColors>);
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_PRIORITY_COLORS };
}

function buildInitialPreferencesState(): PreferencesStoreState {
  const initialTheme = readInitialTheme();
  const initialAccessibility = readInitialAccessibility();
  const initialAppIcon = readInitialAppIcon();
  const initialLang = readInitialLanguage();
  return {
    hydrated: false,
    themeMode: initialTheme.mode,
    themeId: initialTheme.themeId,
    windowBackdrop: initialTheme.windowBackdrop,
    customThemeColor: initialTheme.customThemeColor,
    themeGradient: initialTheme.themeGradient,
    buttonTextColorMode: initialTheme.buttonTextColorMode,
    customButtonTextColor: initialTheme.customButtonTextColor,
    appIconMode: initialAppIcon.appIconMode,
    appIconPresetId: initialAppIcon.appIconPresetId,
    customIconColor: initialAppIcon.customIconColor,
    appIconGradient: initialAppIcon.appIconGradient,
    listDensity: initialAccessibility.listDensity,
    showMenuCounts: true,
    zoomPercent: initialAccessibility.zoomPercent,
    highContrast: initialAccessibility.highContrast,
    reducedMotion: initialAccessibility.reducedMotion,
    strongFocusRing: initialAccessibility.strongFocusRing,
    closeBehavior: 'ask',
    launchAtStartup: false,
    launchMinimizedToTray: false,
    weekStartsOn: 'monday',
    timeFormat: '24h',
    defaultStartupView: 'all',
    defaultLayoutMode: 'list',
    defaultPriority: 'normal',
    priorityColors: readInitialPriorityColors(),
    completedTaskBehavior: 'bottom',
    confirmBeforeDelete: false,
    trashAutoPurgeDays: 0,
    language: initialLang.code,
    pendingLanguage: null,
    sidebarCollapsed: readInitialSidebarCollapsed(),
  };
}

export function createPreferencesStore(
  persistSettings: (patch: Partial<AppSettings>) => Promise<AppSettings> = (patch) =>
    api.updateSettings(patch),
  onError: (err: unknown) => void = (err) => reportStoreError(err),
): PreferencesStore {
  const initialLangCode = readInitialLanguage().code;
  const base = createSelectorStore<PreferencesStoreState>(buildInitialPreferencesState);

  let themeDirty = false;
  let sidebarDirty = false;
  let langDirty = false;
  let syncSeq = 0;
  let startupSyncSeq = 0;
  const dirtyFields = new Set<keyof PreferencesStoreState>();
  let customThemeSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let customButtonTextSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let customIconSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let themeGradientSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let iconGradientSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let priorityColorsSaveTimer: ReturnType<typeof setTimeout> | null = null;

  const getBridge = () => (typeof window !== 'undefined' ? window.agendameaWindow : undefined);

  const clearThemeTimers = (): void => {
    if (customThemeSaveTimer !== null) {
      clearTimeout(customThemeSaveTimer);
      customThemeSaveTimer = null;
    }
    if (customButtonTextSaveTimer !== null) {
      clearTimeout(customButtonTextSaveTimer);
      customButtonTextSaveTimer = null;
    }
    if (themeGradientSaveTimer !== null) {
      clearTimeout(themeGradientSaveTimer);
      themeGradientSaveTimer = null;
    }
  };

  const clearIconTimers = (): void => {
    if (customIconSaveTimer !== null) {
      clearTimeout(customIconSaveTimer);
      customIconSaveTimer = null;
    }
    if (iconGradientSaveTimer !== null) {
      clearTimeout(iconGradientSaveTimer);
      iconGradientSaveTimer = null;
    }
  };

  const disposeTimers = (): void => {
    clearThemeTimers();
    clearIconTimers();
    if (priorityColorsSaveTimer !== null) {
      clearTimeout(priorityColorsSaveTimer);
      priorityColorsSaveTimer = null;
    }
  };

  const markDirty = (...keys: Array<keyof PreferencesStoreState>): void => {
    for (const k of keys) dirtyFields.add(k);
  };

  const setThemeMode = (nextMode: ThemeMode): void => {
    themeDirty = true;
    markDirty('themeMode');
    base.patchState({ themeMode: nextMode });
    void persistSettings({ themeMode: nextMode, themeCustomized: true }).catch(onError);
  };

  const setWindowBackdrop = (rawBackdrop: WindowBackdropKind): void => {
    const nextBackdrop = sanitizeWindowBackdrop(rawBackdrop);
    // VA-05: Never persist glass/mica while High Contrast enforces Opaque
    if (base.getState().highContrast && nextBackdrop !== 'none') {
      return;
    }
    themeDirty = true;
    markDirty('windowBackdrop');
    base.patchState({ windowBackdrop: nextBackdrop });
    safeSetLocalStorage('agendamea-window-backdrop', nextBackdrop);
    void persistSettings({ windowBackdrop: nextBackdrop, themeCustomized: true }).catch(onError);
  };

  const setThemeId = (rawId: ThemeId): void => {
    const normalized = normalizeThemeId(rawId);
    if (normalized === 'backdrop-acrylic' || normalized === 'backdrop-mica') {
      setWindowBackdrop(normalized === 'backdrop-acrylic' ? 'acrylic' : 'mica');
      return;
    }
    clearThemeTimers();
    const nextId = normalized;
    themeDirty = true;
    markDirty('themeId');
    const prev = base.getState();

    // Spec 4.7 Cycle Guard: match-icon <-> match-theme
    if (nextId === 'match-icon' && prev.appIconMode === 'match-theme') {
      const iconPatch: Partial<PreferencesStoreState> = {};
      const persistPatch: Partial<AppSettings> = { themeId: 'match-icon', themeCustomized: true };
      if (prev.themeId === 'gradient') {
        const cleanGrad = sanitizeGradientSpec(prev.themeGradient);
        iconPatch.appIconMode = 'gradient';
        iconPatch.appIconGradient = cleanGrad;
        persistPatch.appIconMode = 'gradient';
        persistPatch.appIconGradient = cleanGrad;
        markDirty('appIconMode', 'appIconGradient');
        safeSetLocalStorage('agendamea-app-icon-mode', 'gradient');
        safeSetLocalStorage('agendamea-app-icon-gradient', JSON.stringify(cleanGrad));
      } else if (prev.themeId === 'custom') {
        iconPatch.appIconMode = 'custom';
        iconPatch.customIconColor = prev.customThemeColor;
        persistPatch.appIconMode = 'custom';
        persistPatch.customIconColor = prev.customThemeColor;
        markDirty('appIconMode', 'customIconColor');
        safeSetLocalStorage('agendamea-app-icon-mode', 'custom');
        safeSetLocalStorage('agendamea-custom-icon-color', prev.customThemeColor);
      } else {
        const preset = getColorPreset(prev.themeId);
        iconPatch.appIconMode = 'preset';
        iconPatch.appIconPresetId = preset.id;
        persistPatch.appIconMode = 'preset';
        persistPatch.appIconPresetId = preset.id;
        markDirty('appIconMode', 'appIconPresetId');
        safeSetLocalStorage('agendamea-app-icon-mode', 'preset');
        safeSetLocalStorage('agendamea-app-icon-preset', preset.id);
      }
      safeSetLocalStorage('agendamea-theme-id', 'match-icon');
      base.patchState({ ...iconPatch, themeId: 'match-icon' });
      void persistSettings(persistPatch).catch(onError);
      return;
    }

    base.patchState({ themeId: nextId });
    void persistSettings({ themeId: nextId, themeCustomized: true }).catch(onError);
  };

  const setCustomThemeColor = (rawHex: string): void => {
    const norm = normalizeHexColor(rawHex);
    if (!norm) return;
    themeDirty = true;
    markDirty('customThemeColor', 'themeId');
    base.patchState({ customThemeColor: norm, themeId: 'custom' });
    safeSetLocalStorage('agendamea-custom-theme-color', norm);
    if (customThemeSaveTimer !== null) clearTimeout(customThemeSaveTimer);
    customThemeSaveTimer = setTimeout(() => {
      customThemeSaveTimer = null;
      void persistSettings({
        themeId: 'custom',
        customThemeColor: norm,
        themeCustomized: true,
      }).catch(onError);
    }, 220);
  };

  const setThemeGradient = (spec: GradientSpec, activate = true): void => {
    const clean = sanitizeGradientSpec(spec);
    themeDirty = true;
    markDirty('themeGradient', ...(activate ? (['themeId'] as const) : []));
    base.patchState({
      themeGradient: clean,
      ...(activate ? { themeId: 'gradient' } : {}),
    });
    safeSetLocalStorage('agendamea-theme-gradient', JSON.stringify(clean));
    if (themeGradientSaveTimer !== null) clearTimeout(themeGradientSaveTimer);
    themeGradientSaveTimer = setTimeout(() => {
      themeGradientSaveTimer = null;
      void persistSettings({
        themeGradient: clean,
        ...(activate ? { themeId: 'gradient' } : {}),
        themeCustomized: true,
      }).catch(onError);
    }, 220);
  };

  const setButtonTextColorMode = (rawMode: ButtonTextColorMode): void => {
    const nextMode = sanitizeButtonTextColorMode(rawMode);
    if (customButtonTextSaveTimer !== null) {
      clearTimeout(customButtonTextSaveTimer);
      customButtonTextSaveTimer = null;
    }
    themeDirty = true;
    markDirty('buttonTextColorMode');
    base.patchState({ buttonTextColorMode: nextMode });
    safeSetLocalStorage('agendamea-button-text-color-mode', nextMode);
    void persistSettings({ buttonTextColorMode: nextMode, themeCustomized: true }).catch(onError);
  };

  const setCustomButtonTextColor = (rawHex: string): void => {
    const norm = normalizeHexColor(rawHex);
    if (!norm) return;
    themeDirty = true;
    markDirty('buttonTextColorMode', 'customButtonTextColor');
    base.patchState({ buttonTextColorMode: 'custom', customButtonTextColor: norm });
    safeSetLocalStorage('agendamea-button-text-color-mode', 'custom');
    safeSetLocalStorage('agendamea-custom-button-text-color', norm);
    if (customButtonTextSaveTimer !== null) clearTimeout(customButtonTextSaveTimer);
    customButtonTextSaveTimer = setTimeout(() => {
      customButtonTextSaveTimer = null;
      void persistSettings({
        buttonTextColorMode: 'custom',
        customButtonTextColor: norm,
        themeCustomized: true,
      }).catch(onError);
    }, 220);
  };

  const setAppIconMode = (nextMode: AppIconMode): void => {
    clearIconTimers();
    markDirty('appIconMode');
    const prev = base.getState();

    // Spec 4.7 Cycle Guard: match-theme <-> match-icon
    if (nextMode === 'match-theme' && prev.themeId === 'match-icon') {
      themeDirty = true;
      const themePatch: Partial<PreferencesStoreState> = {};
      const persistPatch: Partial<AppSettings> = {
        appIconMode: 'match-theme',
        themeCustomized: true,
      };
      if (prev.appIconMode === 'gradient') {
        const cleanGrad = sanitizeGradientSpec(prev.appIconGradient);
        themePatch.themeId = 'gradient';
        themePatch.themeGradient = cleanGrad;
        persistPatch.themeId = 'gradient';
        persistPatch.themeGradient = cleanGrad;
        markDirty('themeId', 'themeGradient');
        safeSetLocalStorage('agendamea-theme-id', 'gradient');
        safeSetLocalStorage('agendamea-theme-gradient', JSON.stringify(cleanGrad));
      } else if (prev.appIconMode === 'custom') {
        themePatch.themeId = 'custom';
        themePatch.customThemeColor = prev.customIconColor;
        persistPatch.themeId = 'custom';
        persistPatch.customThemeColor = prev.customIconColor;
        markDirty('themeId', 'customThemeColor');
        safeSetLocalStorage('agendamea-theme-id', 'custom');
        safeSetLocalStorage('agendamea-custom-theme-color', prev.customIconColor);
      } else {
        const preset = getColorPreset(prev.appIconPresetId);
        themePatch.themeId = `palette-${preset.id}`;
        persistPatch.themeId = themePatch.themeId;
        markDirty('themeId');
        safeSetLocalStorage('agendamea-theme-id', themePatch.themeId);
      }
      base.patchState({ ...themePatch, appIconMode: 'match-theme' });
      safeSetLocalStorage('agendamea-app-icon-mode', 'match-theme');
      void persistSettings(persistPatch).catch(onError);
      return;
    }

    base.patchState({ appIconMode: nextMode });
    safeSetLocalStorage('agendamea-app-icon-mode', nextMode);
    void persistSettings({ appIconMode: nextMode }).catch(onError);
  };

  const setAppIconPresetId = (presetId: ColorThemePresetId): void => {
    if (!isValidColorPresetId(presetId)) return;
    clearIconTimers();
    markDirty('appIconMode', 'appIconPresetId');
    base.patchState({ appIconMode: 'preset', appIconPresetId: presetId });
    safeSetLocalStorage('agendamea-app-icon-mode', 'preset');
    safeSetLocalStorage('agendamea-app-icon-preset', presetId);
    void persistSettings({ appIconMode: 'preset', appIconPresetId: presetId }).catch(onError);
  };

  const setCustomIconColor = (rawHex: string): void => {
    const norm = normalizeHexColor(rawHex);
    if (!norm) return;
    markDirty('customIconColor', 'appIconMode');
    base.patchState({ customIconColor: norm, appIconMode: 'custom' });
    safeSetLocalStorage('agendamea-app-icon-mode', 'custom');
    safeSetLocalStorage('agendamea-custom-icon-color', norm);
    if (customIconSaveTimer !== null) clearTimeout(customIconSaveTimer);
    customIconSaveTimer = setTimeout(() => {
      customIconSaveTimer = null;
      void persistSettings({ appIconMode: 'custom', customIconColor: norm }).catch(onError);
    }, 220);
  };

  const setAppIconGradient = (spec: GradientSpec, activate = true): void => {
    const clean = sanitizeGradientSpec(spec);
    markDirty('appIconGradient', ...(activate ? (['appIconMode'] as const) : []));
    base.patchState({
      appIconGradient: clean,
      ...(activate ? { appIconMode: 'gradient' } : {}),
    });
    safeSetLocalStorage('agendamea-app-icon-gradient', JSON.stringify(clean));
    if (activate) safeSetLocalStorage('agendamea-app-icon-mode', 'gradient');
    if (iconGradientSaveTimer !== null) clearTimeout(iconGradientSaveTimer);
    iconGradientSaveTimer = setTimeout(() => {
      iconGradientSaveTimer = null;
      void persistSettings({
        appIconGradient: clean,
        ...(activate ? { appIconMode: 'gradient' } : {}),
      }).catch(onError);
    }, 220);
  };

  const setListDensity = (density: ListDensity): void => {
    markDirty('listDensity');
    base.patchState({ listDensity: density });
    safeSetLocalStorage('agendamea-list-density', density);
    void persistSettings({ listDensity: density }).catch(onError);
  };

  const setShowMenuCounts = (enabled: boolean): void => {
    markDirty('showMenuCounts');
    base.patchState({ showMenuCounts: enabled });
    void persistSettings({ showMenuCounts: enabled }).catch(onError);
  };

  const resetAppearance = (): void => {
    clearThemeTimers();
    themeDirty = true;
    markDirty(
      'themeMode',
      'themeId',
      'windowBackdrop',
      'customThemeColor',
      'themeGradient',
      'buttonTextColorMode',
      'customButtonTextColor',
    );
    const defGrad = sanitizeGradientSpec(DEFAULT_GRADIENT);
    base.patchState({
      themeMode: 'system',
      themeId: 'gradient',
      windowBackdrop: 'acrylic',
      customThemeColor: '#1d4ed8',
      themeGradient: defGrad,
      buttonTextColorMode: 'auto',
      customButtonTextColor: '#000000',
    });
    safeSetLocalStorage('agendamea-window-backdrop', 'acrylic');
    safeSetLocalStorage('agendamea-custom-theme-color', '#1d4ed8');
    safeSetLocalStorage('agendamea-theme-gradient', JSON.stringify(defGrad));
    safeSetLocalStorage('agendamea-button-text-color-mode', 'auto');
    safeSetLocalStorage('agendamea-custom-button-text-color', '#000000');
    void persistSettings({
      themeMode: 'system',
      themeId: 'gradient',
      windowBackdrop: 'acrylic',
      customThemeColor: '#1d4ed8',
      themeGradient: defGrad,
      buttonTextColorMode: 'auto',
      customButtonTextColor: '#000000',
    }).catch(onError);
  };

  const resetAppIcon = (): void => {
    clearIconTimers();
    markDirty('appIconMode', 'appIconPresetId', 'customIconColor', 'appIconGradient');
    const defGrad = sanitizeGradientSpec(DEFAULT_GRADIENT);
    base.patchState({
      appIconMode: 'match-theme',
      appIconPresetId: 'black',
      customIconColor: '#ad4040',
      appIconGradient: defGrad,
    });
    safeSetLocalStorage('agendamea-app-icon-mode', 'match-theme');
    safeSetLocalStorage('agendamea-app-icon-preset', 'black');
    safeSetLocalStorage('agendamea-custom-icon-color', '#ad4040');
    safeSetLocalStorage('agendamea-app-icon-gradient', JSON.stringify(defGrad));
    void persistSettings({
      appIconMode: 'match-theme',
      appIconPresetId: 'black',
      customIconColor: '#ad4040',
      appIconGradient: defGrad,
    }).catch(onError);
  };

  const resetWorkspaceDefaults = (): void => {
    if (priorityColorsSaveTimer !== null) {
      clearTimeout(priorityColorsSaveTimer);
      priorityColorsSaveTimer = null;
    }
    markDirty(
      'listDensity',
      'showMenuCounts',
      'defaultStartupView',
      'defaultLayoutMode',
      'defaultPriority',
      'priorityColors',
      'completedTaskBehavior',
    );
    const defaultColors = { ...DEFAULT_PRIORITY_COLORS };
    base.patchState({
      listDensity: 'comfortable',
      showMenuCounts: true,
      defaultStartupView: 'all',
      defaultLayoutMode: 'list',
      defaultPriority: 'normal',
      priorityColors: defaultColors,
      completedTaskBehavior: 'bottom',
    });
    safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(defaultColors));
    void persistSettings({
      listDensity: 'comfortable',
      showMenuCounts: true,
      defaultStartupView: 'all',
      defaultLayoutMode: 'list',
      defaultPriority: 'normal',
      priorityColors: defaultColors,
      completedTaskBehavior: 'bottom',
    }).catch(onError);
  };

  const resetLanguageRegion = (): void => {
    markDirty('weekStartsOn', 'timeFormat');
    base.patchState({
      weekStartsOn: 'monday',
      timeFormat: '24h',
    });
    void persistSettings({
      weekStartsOn: 'monday',
      timeFormat: '24h',
    }).catch(onError);
  };

  const setZoomPercent = (nextZoom: number, options?: { silentError?: boolean }): void => {
    const clamped = clampZoomPercent(nextZoom);
    markDirty('zoomPercent');
    base.patchState({ zoomPercent: clamped });
    void persistSettings({ zoomPercent: clamped }).catch((err) => {
      if (!options?.silentError) onError(err);
    });
  };

  const setHighContrast = (enabled: boolean): void => {
    markDirty('highContrast');
    base.patchState({ highContrast: enabled });
    void persistSettings({ highContrast: enabled }).catch(onError);
  };

  const setReducedMotion = (enabled: boolean): void => {
    markDirty('reducedMotion');
    base.patchState({ reducedMotion: enabled });
    void persistSettings({ reducedMotion: enabled }).catch(onError);
  };

  const setStrongFocusRing = (enabled: boolean): void => {
    markDirty('strongFocusRing');
    base.patchState({ strongFocusRing: enabled });
    void persistSettings({ strongFocusRing: enabled }).catch(onError);
  };

  const resetAccessibility = (): void => {
    markDirty('zoomPercent', 'highContrast', 'reducedMotion', 'strongFocusRing');
    base.patchState({
      zoomPercent: 100,
      highContrast: false,
      reducedMotion: false,
      strongFocusRing: false,
    });
    void persistSettings({
      zoomPercent: 100,
      highContrast: false,
      reducedMotion: false,
      strongFocusRing: false,
    }).catch(onError);
  };

  const setCloseBehavior = async (
    nextBehavior: CloseBehavior,
    options?: { persist?: boolean },
  ): Promise<void> => {
    markDirty('closeBehavior');
    base.patchState({ closeBehavior: nextBehavior });
    await getBridge()
      ?.setCloseBehavior?.(nextBehavior)
      ?.catch(() => {
        /* ignore */
      });
    if (options?.persist === false) return;
    try {
      await persistSettings({ closeBehavior: nextBehavior });
    } catch (err) {
      onError(err);
    }
  };

  const setLaunchAtStartup = (enabled: boolean): void => {
    markDirty('launchAtStartup');
    base.patchState({ launchAtStartup: enabled });
    const bridge = getBridge();
    const minimized = base.getState().launchMinimizedToTray;
    if (!bridge?.setLaunchAtStartup) {
      void persistSettings({ launchAtStartup: enabled }).catch(onError);
      return;
    }
    const seq = ++startupSyncSeq;
    void bridge.setLaunchAtStartup(enabled, minimized).then(
      (res) => {
        if (seq !== startupSyncSeq) return;
        const applied = typeof res?.launchAtStartup === 'boolean' ? res.launchAtStartup : enabled;
        if (applied !== base.getState().launchAtStartup) {
          markDirty('launchAtStartup');
          base.patchState({ launchAtStartup: applied });
        }
        void persistSettings({ launchAtStartup: applied }).catch(onError);
      },
      () => {
        if (seq !== startupSyncSeq) return;
        void persistSettings({ launchAtStartup: enabled }).catch(onError);
      },
    );
  };

  const setLaunchMinimizedToTray = (enabled: boolean): void => {
    markDirty('launchMinimizedToTray');
    base.patchState({ launchMinimizedToTray: enabled });
    void getBridge()
      ?.setLaunchAtStartup?.(base.getState().launchAtStartup, enabled)
      ?.catch(() => {
        /* ignore */
      });
    void persistSettings({ launchMinimizedToTray: enabled }).catch(onError);
  };

  const setWeekStartsOn = (day: WeekStartDay): void => {
    markDirty('weekStartsOn');
    base.patchState({ weekStartsOn: day });
    void persistSettings({ weekStartsOn: day }).catch(onError);
  };

  const setTimeFormat = (fmt: TimeFormatPreference): void => {
    markDirty('timeFormat');
    base.patchState({ timeFormat: fmt });
    void persistSettings({ timeFormat: fmt }).catch(onError);
  };

  const setDefaultStartupView = (view: DefaultStartupView): void => {
    markDirty('defaultStartupView');
    base.patchState({ defaultStartupView: view });
    void persistSettings({ defaultStartupView: view }).catch(onError);
  };

  const setDefaultLayoutMode = (mode: LayoutMode): void => {
    markDirty('defaultLayoutMode');
    base.patchState({ defaultLayoutMode: mode });
    void persistSettings({ defaultLayoutMode: mode }).catch(onError);
  };

  const setDefaultPriority = (prio: Priority): void => {
    markDirty('defaultPriority');
    base.patchState({ defaultPriority: prio });
    void persistSettings({ defaultPriority: prio }).catch(onError);
  };

  const setPriorityColor = (priority: Priority, rawHex: string): void => {
    const norm = normalizeHexColor(rawHex);
    if (!norm) return;
    const prev = base.getState().priorityColors;
    if (prev[priority] === norm) return;
    markDirty('priorityColors');
    const next: PriorityColors = { ...prev, [priority]: norm };
    base.patchState({ priorityColors: next });
    safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(next));
    if (priorityColorsSaveTimer !== null) clearTimeout(priorityColorsSaveTimer);
    priorityColorsSaveTimer = setTimeout(() => {
      priorityColorsSaveTimer = null;
      void persistSettings({ priorityColors: next }).catch(onError);
    }, 180);
  };

  const resetPriorityColors = (): void => {
    if (priorityColorsSaveTimer !== null) {
      clearTimeout(priorityColorsSaveTimer);
      priorityColorsSaveTimer = null;
    }
    markDirty('priorityColors');
    const defaultColors: PriorityColors = { ...DEFAULT_PRIORITY_COLORS };
    base.patchState({ priorityColors: defaultColors });
    safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(defaultColors));
    void persistSettings({ priorityColors: defaultColors }).catch(onError);
  };

  const setCompletedTaskBehavior = (behavior: CompletedTaskBehavior): void => {
    markDirty('completedTaskBehavior');
    base.patchState({ completedTaskBehavior: behavior });
    void persistSettings({ completedTaskBehavior: behavior }).catch(onError);
  };

  const setConfirmBeforeDelete = (enabled: boolean): void => {
    markDirty('confirmBeforeDelete');
    base.patchState({ confirmBeforeDelete: enabled });
    void persistSettings({ confirmBeforeDelete: enabled }).catch(onError);
  };

  const setTrashAutoPurgeDays = (days: TrashAutoPurgeDays): void => {
    markDirty('trashAutoPurgeDays');
    base.patchState({ trashAutoPurgeDays: days });
    void persistSettings({ trashAutoPurgeDays: days }).catch(onError);
  };

  const resetGeneral = (): void => {
    if (priorityColorsSaveTimer !== null) {
      clearTimeout(priorityColorsSaveTimer);
      priorityColorsSaveTimer = null;
    }
    markDirty(
      'closeBehavior',
      'launchAtStartup',
      'launchMinimizedToTray',
      'weekStartsOn',
      'timeFormat',
      'defaultStartupView',
      'defaultLayoutMode',
      'defaultPriority',
      'priorityColors',
      'completedTaskBehavior',
      'confirmBeforeDelete',
      'trashAutoPurgeDays',
    );
    const defaultColors: PriorityColors = { ...DEFAULT_PRIORITY_COLORS };
    base.patchState({
      closeBehavior: 'ask',
      launchAtStartup: false,
      launchMinimizedToTray: false,
      weekStartsOn: 'monday',
      timeFormat: '24h',
      defaultStartupView: 'all',
      defaultLayoutMode: 'list',
      defaultPriority: 'normal',
      priorityColors: defaultColors,
      completedTaskBehavior: 'bottom',
      confirmBeforeDelete: false,
      trashAutoPurgeDays: 0,
    });
    safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(defaultColors));
    void getBridge()
      ?.setCloseBehavior?.('ask')
      ?.catch(() => {
        /* ignore bridge IPC error */
      });
    void getBridge()
      ?.setLaunchAtStartup?.(false, false)
      ?.catch(() => {
        /* ignore bridge IPC error */
      });
    void persistSettings({
      closeBehavior: 'ask',
      launchAtStartup: false,
      launchMinimizedToTray: false,
      weekStartsOn: 'monday',
      timeFormat: '24h',
      defaultStartupView: 'all',
      defaultLayoutMode: 'list',
      defaultPriority: 'normal',
      priorityColors: defaultColors,
      completedTaskBehavior: 'bottom',
      confirmBeforeDelete: false,
      trashAutoPurgeDays: 0,
    }).catch(onError);
  };

  const setLanguage = (nextLang: LanguageCode): void => {
    langDirty = true;
    base.patchState({ language: nextLang, pendingLanguage: null });
    safeSetLocalStorage('agendamea-language', nextLang);
    safeSetLocalStorage('agendamea-language-customized', 'true');
    safeRemoveLocalStorage('agendamea-app-title');
    void persistSettings({ language: nextLang }).catch(onError);
  };

  const saveLanguageForNextLaunch = async (nextLang: LanguageCode): Promise<boolean> => {
    langDirty = true;
    const activeLang = base.getState().language;
    base.patchState({
      pendingLanguage: nextLang === activeLang ? null : nextLang,
    });
    safeSetLocalStorage('agendamea-language', nextLang);
    safeSetLocalStorage('agendamea-language-customized', 'true');
    safeRemoveLocalStorage('agendamea-app-title');
    try {
      await persistSettings({ language: nextLang });
      return true;
    } catch (err) {
      onError(err);
      return false;
    }
  };

  const toggleSidebarCollapsed = (): void => {
    sidebarDirty = true;
    const next = !base.getState().sidebarCollapsed;
    base.patchState({ sidebarCollapsed: next });
    safeSetLocalStorage('agendamea-sidebar-collapsed', String(next));
    void persistSettings({ sidebarCollapsed: next }).catch(() => {
      /* ignore transient sidebar persist error */
    });
  };

  const expandSidebarIfCollapsed = (): boolean => {
    if (!base.getState().sidebarCollapsed) return false;
    sidebarDirty = true;
    base.patchState({ sidebarCollapsed: false });
    safeSetLocalStorage('agendamea-sidebar-collapsed', 'false');
    void persistSettings({ sidebarCollapsed: false }).catch(() => {
      /* ignore transient sidebar persist error */
    });
    return true;
  };

  const syncFromBootstrap = async (
    settings: AppSettings,
    options?: { fromExternalSse?: boolean },
  ): Promise<void> => {
    const reqSeq = ++syncSeq;
    const fromExternalSse = Boolean(options?.fromExternalSse);
    if (fromExternalSse) {
      dirtyFields.clear();
    }
    const patch: Partial<PreferencesStoreState> = {};

    // VA-02: Always sync authoritative appearance fields from DB bootstrap (dirtyFields protects
    // in-flight local edits), resetting omitted DB fields to canonical defaults so stale localStorage
    // never resurrects after DB resets, older backups, or profile swaps.
    const nextCustomThemeColor =
      (settings.customThemeColor ? normalizeHexColor(settings.customThemeColor) : null) ??
      '#1d4ed8';
    patch.customThemeColor = nextCustomThemeColor;
    if (!dirtyFields.has('customThemeColor')) {
      safeSetLocalStorage('agendamea-custom-theme-color', nextCustomThemeColor);
    }

    const nextThemeGradient = sanitizeGradientSpec(settings.themeGradient);
    patch.themeGradient = nextThemeGradient;
    if (!dirtyFields.has('themeGradient')) {
      safeSetLocalStorage('agendamea-theme-gradient', JSON.stringify(nextThemeGradient));
    }

    const cleanBtnMode = sanitizeButtonTextColorMode(settings.buttonTextColorMode);
    patch.buttonTextColorMode = cleanBtnMode;
    if (!dirtyFields.has('buttonTextColorMode')) {
      safeSetLocalStorage('agendamea-button-text-color-mode', cleanBtnMode);
    }

    const nextCustomBtnText =
      (settings.customButtonTextColor ? normalizeHexColor(settings.customButtonTextColor) : null) ??
      '#000000';
    patch.customButtonTextColor = nextCustomBtnText;
    if (!dirtyFields.has('customButtonTextColor')) {
      safeSetLocalStorage('agendamea-custom-button-text-color', nextCustomBtnText);
    }

    const nextAppIconMode: AppIconMode =
      settings.appIconMode && isValidAppIconMode(settings.appIconMode)
        ? settings.appIconMode
        : 'match-theme';
    patch.appIconMode = nextAppIconMode;
    if (!dirtyFields.has('appIconMode')) {
      safeSetLocalStorage('agendamea-app-icon-mode', nextAppIconMode);
    }

    const nextAppIconPresetId: ColorThemePresetId =
      settings.appIconPresetId && isValidColorPresetId(settings.appIconPresetId)
        ? settings.appIconPresetId
        : 'black';
    patch.appIconPresetId = nextAppIconPresetId;
    if (!dirtyFields.has('appIconPresetId')) {
      safeSetLocalStorage('agendamea-app-icon-preset', nextAppIconPresetId);
    }

    const nextCustomIconColor =
      (settings.customIconColor ? normalizeHexColor(settings.customIconColor) : null) ?? '#ad4040';
    patch.customIconColor = nextCustomIconColor;
    if (!dirtyFields.has('customIconColor')) {
      safeSetLocalStorage('agendamea-custom-icon-color', nextCustomIconColor);
    }

    const nextIconGradient = sanitizeGradientSpec(settings.appIconGradient);
    patch.appIconGradient = nextIconGradient;
    if (!dirtyFields.has('appIconGradient')) {
      safeSetLocalStorage('agendamea-app-icon-gradient', JSON.stringify(nextIconGradient));
    }

    // Always sync authoritative accessibility values from DB (even when reset to 100 / false)
    patch.zoomPercent = clampZoomPercent(settings.zoomPercent ?? 100);
    patch.highContrast = Boolean(settings.highContrast);
    patch.reducedMotion = Boolean(settings.reducedMotion);
    patch.strongFocusRing = Boolean(settings.strongFocusRing);
    if (
      settings.closeBehavior === 'ask' ||
      settings.closeBehavior === 'tray' ||
      settings.closeBehavior === 'quit'
    ) {
      patch.closeBehavior = settings.closeBehavior;
    }
    if (typeof settings.launchAtStartup === 'boolean') {
      patch.launchAtStartup = settings.launchAtStartup;
    }
    if (typeof settings.launchMinimizedToTray === 'boolean') {
      patch.launchMinimizedToTray = settings.launchMinimizedToTray;
    }
    const nextListDensity: ListDensity =
      settings.listDensity === 'compact' || settings.listDensity === 'spacious'
        ? settings.listDensity
        : 'comfortable';
    patch.listDensity = nextListDensity;
    if (!dirtyFields.has('listDensity')) {
      safeSetLocalStorage('agendamea-list-density', nextListDensity);
    }
    if (typeof settings.showMenuCounts === 'boolean') {
      patch.showMenuCounts = settings.showMenuCounts;
    }
    if (settings.weekStartsOn) patch.weekStartsOn = settings.weekStartsOn;
    if (settings.timeFormat) patch.timeFormat = settings.timeFormat;
    if (settings.defaultStartupView) patch.defaultStartupView = settings.defaultStartupView;
    if (
      settings.defaultLayoutMode === 'list' ||
      settings.defaultLayoutMode === 'kanban' ||
      settings.defaultLayoutMode === 'calendar'
    ) {
      patch.defaultLayoutMode = settings.defaultLayoutMode;
    }
    if (settings.defaultPriority) patch.defaultPriority = settings.defaultPriority;
    const nextPriorityColors = settings.priorityColors
      ? sanitizePriorityColors(settings.priorityColors)
      : { ...DEFAULT_PRIORITY_COLORS };
    patch.priorityColors = nextPriorityColors;
    if (!dirtyFields.has('priorityColors')) {
      safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(nextPriorityColors));
    }
    if (settings.completedTaskBehavior) {
      patch.completedTaskBehavior = settings.completedTaskBehavior;
    }
    if (typeof settings.confirmBeforeDelete === 'boolean') {
      patch.confirmBeforeDelete = settings.confirmBeforeDelete;
    }
    if (
      settings.trashAutoPurgeDays === 0 ||
      settings.trashAutoPurgeDays === 7 ||
      settings.trashAutoPurgeDays === 30 ||
      settings.trashAutoPurgeDays === 90
    ) {
      patch.trashAutoPurgeDays = settings.trashAutoPurgeDays;
    }

    if (fromExternalSse && settings.language && isValidLanguageCode(settings.language)) {
      const currentActive = base.getState().language;
      patch.pendingLanguage = settings.language !== currentActive ? settings.language : null;
      safeSetLocalStorage('agendamea-language', settings.language);
      safeSetLocalStorage('agendamea-language-customized', 'true');
    } else if (!langDirty && settings.language && isValidLanguageCode(settings.language)) {
      let hasCustomLang = false;
      try {
        hasCustomLang = localStorage.getItem('agendamea-language-customized') === 'true';
      } catch {
        // Ignore
      }
      let nativeLocale: {
        installerLocale: string | null;
        osLocale: string;
        preferred: string;
      } | null = null;
      try {
        nativeLocale = (await getBridge()?.getInitialLocale?.()) ?? null;
      } catch {
        // Ignore
      }
      if (nativeLocale?.installerLocale) {
        const setupLang = resolveSystemLanguage([nativeLocale.installerLocale], 'en');
        patch.language = setupLang;
        patch.pendingLanguage = null;
        safeSetLocalStorage('agendamea-language', setupLang);
        safeSetLocalStorage('agendamea-language-customized', 'true');
        if (settings.language !== setupLang) {
          void persistSettings({ language: setupLang }).catch(() => {
            /* ignore initial locale persist error */
          });
        }
      } else if (!hasCustomLang) {
        let resolvedInitial: LanguageCode = initialLangCode;
        if (nativeLocale?.osLocale) {
          resolvedInitial = resolveSystemLanguage([nativeLocale.osLocale], 'en');
        }
        if (
          !settings.onboardingCompleted &&
          settings.language !== resolvedInitial &&
          isValidLanguageCode(resolvedInitial)
        ) {
          patch.language = resolvedInitial;
          safeSetLocalStorage('agendamea-language', resolvedInitial);
          safeSetLocalStorage('agendamea-language-customized', 'true');
          void persistSettings({ language: resolvedInitial }).catch(() => {
            /* ignore initial locale persist error */
          });
        } else {
          patch.language = settings.language;
        }
      } else {
        patch.language = settings.language;
      }
    }

    if (fromExternalSse || !sidebarDirty) {
      if (fromExternalSse) sidebarDirty = false;
      const dbCollapsed = Boolean(settings.sidebarCollapsed);
      patch.sidebarCollapsed = dbCollapsed;
      safeSetLocalStorage('agendamea-sidebar-collapsed', String(dbCollapsed));
    }

    if (fromExternalSse) {
      themeDirty = false;
      const dbNormId = normalizeThemeId(settings.themeId);
      const dbBackdrop: WindowBackdropKind =
        settings.windowBackdrop !== undefined
          ? sanitizeWindowBackdrop(settings.windowBackdrop)
          : dbNormId === 'backdrop-acrylic'
            ? 'acrylic'
            : dbNormId === 'backdrop-mica'
              ? 'mica'
              : 'none';
      patch.themeMode = settings.themeMode;
      patch.themeId =
        dbNormId === 'backdrop-acrylic' || dbNormId === 'backdrop-mica'
          ? 'palette-black'
          : dbNormId;
      patch.windowBackdrop = dbBackdrop;
    } else if (!themeDirty) {
      const storedTheme = readInitialTheme();
      const dbNormId = normalizeThemeId(settings.themeId);
      const dbBackdrop: WindowBackdropKind =
        settings.windowBackdrop !== undefined
          ? sanitizeWindowBackdrop(settings.windowBackdrop)
          : dbNormId === 'backdrop-acrylic'
            ? 'acrylic'
            : dbNormId === 'backdrop-mica'
              ? 'mica'
              : 'none';
      const dbThemeId: ThemeId =
        dbNormId === 'backdrop-acrylic' || dbNormId === 'backdrop-mica'
          ? 'palette-black'
          : dbNormId;
      const differsFromDb =
        storedTheme.mode !== settings.themeMode ||
        storedTheme.themeId !== dbThemeId ||
        storedTheme.windowBackdrop !== dbBackdrop;
      if (
        !settings.themeCustomized &&
        !settings.onboardingCompleted &&
        storedTheme.hasStoredPreference &&
        differsFromDb
      ) {
        patch.themeMode = storedTheme.mode;
        patch.themeId = storedTheme.themeId;
        patch.windowBackdrop = storedTheme.windowBackdrop;
        void persistSettings({
          themeMode: storedTheme.mode,
          themeId: storedTheme.themeId,
          windowBackdrop: storedTheme.windowBackdrop,
          themeCustomized: true,
        }).catch(() => {
          /* ignore initial theme sync error */
        });
      } else {
        patch.themeMode = settings.themeMode;
        patch.themeId = dbThemeId;
        patch.windowBackdrop = dbBackdrop;
      }
    }

    if (reqSeq !== syncSeq) return;
    if (!fromExternalSse && dirtyFields.size > 0) {
      for (const k of dirtyFields) {
        delete patch[k];
      }
    }
    patch.hydrated = true;
    base.patchState(patch);
  };

  const applyRestored = (settings: AppSettings): void => {
    syncSeq += 1;
    disposeTimers();
    dirtyFields.clear();
    themeDirty = false;
    sidebarDirty = false;
    langDirty = false;
    const nextCollapsed = Boolean(settings.sidebarCollapsed);
    safeSetLocalStorage('agendamea-sidebar-collapsed', String(nextCollapsed));
    const nextCloseBehavior: CloseBehavior =
      settings.closeBehavior === 'tray' || settings.closeBehavior === 'quit'
        ? settings.closeBehavior
        : 'ask';
    const nextLaunchAtStartup = Boolean(settings.launchAtStartup);
    const nextLaunchMinimized = Boolean(settings.launchMinimizedToTray);
    const nextLang =
      settings.language && isValidLanguageCode(settings.language) ? settings.language : 'en';
    safeSetLocalStorage('agendamea-language', nextLang);

    const restoredNormId = normalizeThemeId(settings.themeId ?? 'gradient');
    const restoredBackdrop: WindowBackdropKind =
      settings.windowBackdrop !== undefined
        ? sanitizeWindowBackdrop(settings.windowBackdrop)
        : restoredNormId === 'backdrop-acrylic'
          ? 'acrylic'
          : restoredNormId === 'backdrop-mica'
            ? 'mica'
            : !settings.themeId
              ? 'acrylic'
              : 'none';
    const restoredCustomThemeColor =
      normalizeHexColor(settings.customThemeColor ?? '') ?? '#1d4ed8';
    const restoredThemeGradient = sanitizeGradientSpec(settings.themeGradient);
    const restoredButtonTextColorMode = sanitizeButtonTextColorMode(settings.buttonTextColorMode);
    const restoredCustomButtonTextColor =
      normalizeHexColor(settings.customButtonTextColor ?? '') ?? '#000000';
    const restoredAppIconMode: AppIconMode =
      settings.appIconMode && isValidAppIconMode(settings.appIconMode)
        ? settings.appIconMode
        : 'match-theme';
    const restoredAppIconPresetId: ColorThemePresetId =
      settings.appIconPresetId && isValidColorPresetId(settings.appIconPresetId)
        ? settings.appIconPresetId
        : 'black';
    const restoredCustomIconColor = normalizeHexColor(settings.customIconColor ?? '') ?? '#ad4040';
    const restoredAppIconGradient = sanitizeGradientSpec(settings.appIconGradient);
    const restoredListDensity: ListDensity = settings.listDensity ?? 'comfortable';
    const restoredPriorityColors = sanitizePriorityColors(settings.priorityColors);
    const restoredThemeMode: ThemeMode = settings.themeMode ?? 'system';
    const restoredThemeId: ThemeId =
      restoredNormId === 'backdrop-acrylic' || restoredNormId === 'backdrop-mica'
        ? 'palette-black'
        : restoredNormId;
    const restoredZoom = clampZoomPercent(settings.zoomPercent ?? 100);
    const restoredHighContrast = Boolean(settings.highContrast);
    const restoredReducedMotion = Boolean(settings.reducedMotion);
    safeSetLocalStorage('agendamea-theme-mode', restoredThemeMode);
    safeSetLocalStorage('agendamea-theme-id', restoredThemeId);
    safeSetLocalStorage('agendamea-zoom-percent', String(restoredZoom));
    safeSetLocalStorage('agendamea-high-contrast', String(restoredHighContrast));
    safeSetLocalStorage('agendamea-reduced-motion', String(restoredReducedMotion));
    safeSetLocalStorage('agendamea-window-backdrop', restoredBackdrop);
    safeSetLocalStorage('agendamea-custom-theme-color', restoredCustomThemeColor);
    safeSetLocalStorage('agendamea-theme-gradient', JSON.stringify(restoredThemeGradient));
    safeSetLocalStorage('agendamea-button-text-color-mode', restoredButtonTextColorMode);
    safeSetLocalStorage('agendamea-custom-button-text-color', restoredCustomButtonTextColor);
    safeSetLocalStorage('agendamea-app-icon-mode', restoredAppIconMode);
    safeSetLocalStorage('agendamea-app-icon-preset', restoredAppIconPresetId);
    safeSetLocalStorage('agendamea-custom-icon-color', restoredCustomIconColor);
    safeSetLocalStorage('agendamea-app-icon-gradient', JSON.stringify(restoredAppIconGradient));
    safeSetLocalStorage('agendamea-list-density', restoredListDensity);
    safeSetLocalStorage('agendamea-strong-focus-ring', String(Boolean(settings.strongFocusRing)));
    safeSetLocalStorage('agendamea-priority-colors', JSON.stringify(restoredPriorityColors));

    base.patchState({
      hydrated: true,
      themeMode: restoredThemeMode,
      themeId: restoredThemeId,
      windowBackdrop: restoredBackdrop,
      customThemeColor: restoredCustomThemeColor,
      themeGradient: restoredThemeGradient,
      buttonTextColorMode: restoredButtonTextColorMode,
      customButtonTextColor: restoredCustomButtonTextColor,
      appIconMode: restoredAppIconMode,
      appIconPresetId: restoredAppIconPresetId,
      customIconColor: restoredCustomIconColor,
      appIconGradient: restoredAppIconGradient,
      listDensity: restoredListDensity,
      showMenuCounts: settings.showMenuCounts ?? true,
      zoomPercent: restoredZoom,
      highContrast: restoredHighContrast,
      reducedMotion: restoredReducedMotion,
      strongFocusRing: Boolean(settings.strongFocusRing),
      closeBehavior: nextCloseBehavior,
      launchAtStartup: nextLaunchAtStartup,
      launchMinimizedToTray: nextLaunchMinimized,
      weekStartsOn: settings.weekStartsOn ?? 'monday',
      timeFormat: settings.timeFormat ?? '24h',
      defaultStartupView: settings.defaultStartupView ?? 'all',
      defaultLayoutMode:
        settings.defaultLayoutMode === 'kanban' || settings.defaultLayoutMode === 'calendar'
          ? settings.defaultLayoutMode
          : 'list',
      defaultPriority: settings.defaultPriority ?? 'normal',
      priorityColors: restoredPriorityColors,
      completedTaskBehavior: settings.completedTaskBehavior ?? 'bottom',
      confirmBeforeDelete: Boolean(settings.confirmBeforeDelete),
      trashAutoPurgeDays: settings.trashAutoPurgeDays ?? 0,
      language: nextLang,
      pendingLanguage: null,
      sidebarCollapsed: nextCollapsed,
    });
    void getBridge()
      ?.setCloseBehavior?.(nextCloseBehavior)
      ?.catch(() => {
        /* ignore bridge IPC error */
      });
    void getBridge()
      ?.setLaunchAtStartup?.(nextLaunchAtStartup, nextLaunchMinimized)
      ?.catch(() => {
        /* ignore bridge IPC error */
      });
  };

  return {
    ...base,
    setThemeMode,
    setThemeId,
    setWindowBackdrop,
    setCustomThemeColor,
    setThemeGradient,
    setButtonTextColorMode,
    setCustomButtonTextColor,
    setAppIconMode,
    setAppIconPresetId,
    setCustomIconColor,
    setAppIconGradient,
    setListDensity,
    setShowMenuCounts,
    resetAppearance,
    resetAppIcon,
    resetWorkspaceDefaults,
    resetLanguageRegion,
    setZoomPercent,
    setHighContrast,
    setReducedMotion,
    setStrongFocusRing,
    resetAccessibility,
    setCloseBehavior,
    setLaunchAtStartup,
    setLaunchMinimizedToTray,
    setWeekStartsOn,
    setTimeFormat,
    setDefaultStartupView,
    setDefaultLayoutMode,
    setDefaultPriority,
    setPriorityColor,
    resetPriorityColors,
    setCompletedTaskBehavior,
    setConfirmBeforeDelete,
    setTrashAutoPurgeDays,
    resetGeneral,
    setLanguage,
    saveLanguageForNextLaunch,
    toggleSidebarCollapsed,
    expandSidebarIfCollapsed,
    syncFromBootstrap,
    applyRestored,
    disposeTimers,
  };
}

export const preferencesStore = createPreferencesStore();

export function usePreferencesSelector<S>(
  selector: (state: PreferencesStoreState) => S,
  isEqual: EqualityFn<S> = shallowEqual,
): S {
  return useSelectorStore(preferencesStore, selector, isEqual);
}
