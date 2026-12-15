'use strict';

/**
 * Single source of truth for reading/decoding and validating/writing all AppSettings keys.
 * Supports the 20-color + 24-gradient Appearance/Icon spec with seamless migration
 * from legacy Agendamea v1.0 theme IDs so existing user databases never break.
 */

const sharedConstants = require('./constants.cjs');

function normalizeHexColor(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(withHash)) return withHash.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

const VALID_GRADIENT_ANGLES = new Set([45, 90, 135, 180]);

const DEFAULT_PRIORITY_COLORS = Object.freeze({
  high: '#dc2626',
  normal: '#2563eb',
  low: '#71717a',
});

function sanitizePriorityColors(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_PRIORITY_COLORS };
  }
  return {
    high: normalizeHexColor(raw.high) || DEFAULT_PRIORITY_COLORS.high,
    normal: normalizeHexColor(raw.normal) || DEFAULT_PRIORITY_COLORS.normal,
    low: normalizeHexColor(raw.low) || DEFAULT_PRIORITY_COLORS.low,
  };
}

function sanitizeGradientSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rawStops = Array.isArray(raw.stops)
    ? raw.stops.map((s) => normalizeHexColor(s)).filter(Boolean)
    : [];
  const from = normalizeHexColor(raw.from) || rawStops[0] || '#3b82f6';
  const to = normalizeHexColor(raw.to) || rawStops[rawStops.length - 1] || '#14b8a6';
  const stops = rawStops.length >= 2 ? rawStops.slice(0, 6) : [from, to];
  const angleNum = Number(raw.angle);
  const angle = VALID_GRADIENT_ANGLES.has(angleNum) ? angleNum : 135;
  return { from: stops[0], to: stops[stops.length - 1], stops, angle };
}

const LEGACY_THEME_MAP = Object.freeze({
  obsidian: 'palette-black',
  slate: 'palette-gray',
  navy: 'palette-navy',
  blue: 'palette-blue',
  cyan: 'palette-turquoise',
  indigo: 'palette-navy',
  purple: 'palette-purple',
  pink: 'palette-pink',
  red: 'palette-red',
  orange: 'palette-orange',
  yellow: 'palette-yellow',
  emerald: 'palette-green',
  grass: 'palette-green',
  lime: 'palette-khaki',
});

const LEGACY_ICON_PRESET_MAP = Object.freeze({
  obsidian: 'black',
  'obsidian-light': 'white',
  slate: 'gray',
  navy: 'navy',
  blue: 'blue',
  cyan: 'turquoise',
  indigo: 'navy',
  purple: 'purple',
  pink: 'pink',
  red: 'red',
  orange: 'orange',
  yellow: 'yellow',
  emerald: 'green',
  grass: 'green',
  lime: 'khaki',
});

function defaultClampZoom(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 100;
  return Math.max(80, Math.min(150, Math.round(num)));
}

function defaultClampLeadMinutes(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 15;
  return Math.max(1, Math.min(180, Math.round(num)));
}

const VALID_NOTIFICATION_PROFILES = new Set(['balanced', 'all', 'focus', 'silent_inapp', 'custom']);
const VALID_LIST_DENSITIES = new Set(['compact', 'comfortable', 'spacious']);
const VALID_WEEK_STARTS = new Set(['monday', 'sunday', 'saturday']);
const VALID_TIME_FORMATS = new Set(['24h', '12h']);
const VALID_STARTUP_VIEWS = new Set(['all', 'today', 'important']);
const VALID_LAYOUT_MODES = new Set(['list', 'kanban', 'calendar']);
const VALID_PRIORITIES = new Set(['low', 'normal', 'high']);
const VALID_COMPLETED_BEHAVIORS = new Set(['show', 'bottom', 'hide']);
const VALID_TRASH_PURGE_DAYS = new Set([0, 7, 30, 90]);
const VALID_APP_ICON_MODES = new Set(['match-theme', 'preset', 'gradient', 'custom']);
const VALID_APP_LOCK_TYPES = new Set(['pin4', 'pin6', 'pin8', 'password']);
const VALID_APP_LOCK_MINUTES = new Set([0, 1, 5, 15, 30, 60]);
const HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function defaultIsValidNotifProfile(v) {
  return typeof v === 'string' && VALID_NOTIFICATION_PROFILES.has(v);
}

const SETTINGS_SELECT_SQL = `SELECT key, value FROM settings WHERE key IN (${sharedConstants.SETTING_KEYS.map(() => '?').join(', ')})`;

function readSettingsFromDb(db, options = {}) {
  const keys = sharedConstants.SETTING_KEYS;
  const rows = db.prepare(SETTINGS_SELECT_SQL).all(...keys);
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return decodeSettingsMap(map, options);
}

function decodeSettingsMap(map, options = {}) {
  const isValidThemeId =
    typeof options.isValidThemeId === 'function'
      ? options.isValidThemeId
      : (v) => typeof v === 'string' && v.trim().length > 0;
  const isValidLanguageCode =
    typeof options.isValidLanguageCode === 'function'
      ? options.isValidLanguageCode
      : (v) => typeof v === 'string' && v.trim().length > 0;
  const clampZoomPercent =
    typeof options.clampZoomPercent === 'function' ? options.clampZoomPercent : defaultClampZoom;
  const clampNotificationLeadMinutes =
    typeof options.clampNotificationLeadMinutes === 'function'
      ? options.clampNotificationLeadMinutes
      : defaultClampLeadMinutes;
  const isValidNotificationProfileId =
    typeof options.isValidNotificationProfileId === 'function'
      ? options.isValidNotificationProfileId
      : defaultIsValidNotifProfile;
  const sanitizeCustomShortcuts =
    typeof options.sanitizeCustomShortcuts === 'function'
      ? options.sanitizeCustomShortcuts
      : (obj) => obj;
  const sanitizeNotificationChannels =
    typeof options.sanitizeNotificationChannels === 'function'
      ? options.sanitizeNotificationChannels
      : (obj) => obj;

  const rawMode = map.get('themeMode');
  const rawThemeIdRaw = map.get('themeId') ?? 'palette-black';
  const mappedThemeId = LEGACY_THEME_MAP[rawThemeIdRaw] ?? rawThemeIdRaw;
  const rawCustomThemeColor = map.get('customThemeColor');
  const rawThemeGradient = map.get('themeGradient');
  const rawAppIconMode = map.get('appIconMode');
  const rawAppIconPresetId = map.get('appIconPresetId');
  const rawAppIconId = map.get('appIconId');
  const rawCustomIconColor = map.get('customIconColor');
  const rawAppIconGradient = map.get('appIconGradient');
  const rawZoomPercent = map.get('zoomPercent');
  const rawHighContrast = map.get('highContrast');
  const rawReducedMotion = map.get('reducedMotion');
  const rawStrongFocusRing = map.get('strongFocusRing');
  const rawCloseBehavior = map.get('closeBehavior');
  const rawLaunchAtStartup = map.get('launchAtStartup');
  const rawLaunchMinimized = map.get('launchMinimizedToTray');
  const rawGlobalQuickAdd = map.get('globalQuickAddShortcut');
  const rawGlobalShortcutsEnabled = map.get('globalShortcutsEnabled');
  const rawChordNavEnabled = map.get('chordNavigationEnabled');
  const rawSidebarCollapsed = map.get('sidebarCollapsed');
  const rawThemeCustomized = map.get('themeCustomized');
  const rawLanguage = map.get('language');
  const rawAutoUpdate = map.get('autoUpdateCheck');
  const rawOnedriveAutoSync = map.get('onedriveAutoSync');
  const rawOnedrivePath = map.get('onedriveCustomPath') ?? '';
  const rawOnboardingCompleted = map.get('onboardingCompleted');

  const settings = {
    themeMode: rawMode === 'dark' ? 'dark' : rawMode === 'light' ? 'light' : 'system',
    themeId: isValidThemeId(mappedThemeId) ? mappedThemeId : 'palette-black',
    sidebarCollapsed: rawSidebarCollapsed === '1' || rawSidebarCollapsed === 'true',
    themeCustomized: rawThemeCustomized === '1' || rawThemeCustomized === 'true',
    language: isValidLanguageCode(rawLanguage) ? rawLanguage : 'tr',
    autoUpdateCheck:
      rawAutoUpdate === undefined ? true : rawAutoUpdate === '1' || rawAutoUpdate === 'true',
  };

  const normCustomTheme = rawCustomThemeColor ? normalizeHexColor(rawCustomThemeColor) : null;
  if (normCustomTheme) settings.customThemeColor = normCustomTheme;

  if (rawThemeGradient) {
    try {
      const parsed = sanitizeGradientSpec(JSON.parse(rawThemeGradient));
      if (parsed) settings.themeGradient = parsed;
    } catch {
      // Ignore malformed gradient JSON
    }
  }

  if (rawAppIconMode && VALID_APP_ICON_MODES.has(rawAppIconMode)) {
    settings.appIconMode = rawAppIconMode;
  } else if (rawAppIconId && rawAppIconId !== 'match-theme') {
    if (rawAppIconId === 'custom') {
      settings.appIconMode = 'custom';
    } else if (rawAppIconId === 'gradient') {
      settings.appIconMode = 'gradient';
    } else {
      settings.appIconMode = 'preset';
      settings.appIconPresetId = LEGACY_ICON_PRESET_MAP[rawAppIconId] ?? rawAppIconId;
    }
  }
  if (rawAppIconPresetId) {
    settings.appIconPresetId = LEGACY_ICON_PRESET_MAP[rawAppIconPresetId] ?? rawAppIconPresetId;
  }
  const normCustomIcon = rawCustomIconColor ? normalizeHexColor(rawCustomIconColor) : null;
  if (normCustomIcon) settings.customIconColor = normCustomIcon;

  if (rawAppIconGradient) {
    try {
      const parsed = sanitizeGradientSpec(JSON.parse(rawAppIconGradient));
      if (parsed) settings.appIconGradient = parsed;
    } catch {
      // Ignore malformed icon gradient JSON
    }
  }

  if (rawZoomPercent !== undefined) {
    const parsedZoom = clampZoomPercent(rawZoomPercent);
    if (parsedZoom !== 100) settings.zoomPercent = parsedZoom;
  }
  if (rawHighContrast === '1' || rawHighContrast === 'true') settings.highContrast = true;
  if (rawReducedMotion === '1' || rawReducedMotion === 'true') settings.reducedMotion = true;
  if (rawStrongFocusRing === '1' || rawStrongFocusRing === 'true') settings.strongFocusRing = true;
  if (rawCloseBehavior === 'tray' || rawCloseBehavior === 'quit') {
    settings.closeBehavior = rawCloseBehavior;
  }
  if (rawLaunchAtStartup === '1' || rawLaunchAtStartup === 'true') settings.launchAtStartup = true;
  if (rawLaunchMinimized === '1' || rawLaunchMinimized === 'true') {
    settings.launchMinimizedToTray = true;
  }
  if (rawGlobalQuickAdd !== undefined) {
    settings.globalQuickAddShortcut = rawGlobalQuickAdd === '1' || rawGlobalQuickAdd === 'true';
  }
  if (rawGlobalShortcutsEnabled !== undefined) {
    settings.globalShortcutsEnabled =
      rawGlobalShortcutsEnabled === '1' || rawGlobalShortcutsEnabled === 'true';
  }
  if (rawChordNavEnabled !== undefined) {
    settings.chordNavigationEnabled = rawChordNavEnabled === '1' || rawChordNavEnabled === 'true';
  }
  if (rawOnedriveAutoSync === '1' || rawOnedriveAutoSync === 'true') {
    settings.onedriveAutoSync = true;
  }
  if (rawOnedrivePath.length > 0) settings.onedriveCustomPath = rawOnedrivePath;
  if (rawOnboardingCompleted === '1' || rawOnboardingCompleted === 'true') {
    settings.onboardingCompleted = true;
  }

  const rawGlobalQuickAddKey = map.get('globalQuickAddShortcutKey');
  if (rawGlobalQuickAddKey) settings.globalQuickAddShortcutKey = rawGlobalQuickAddKey;

  const rawCustomShortcuts = map.get('customShortcuts');
  if (rawCustomShortcuts) {
    try {
      const parsed = JSON.parse(rawCustomShortcuts);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        settings.customShortcuts = sanitizeCustomShortcuts(parsed);
      }
    } catch {
      // Ignore malformed shortcuts JSON
    }
  }
  const rawNotifProfile = map.get('notificationProfile');
  if (isValidNotificationProfileId(rawNotifProfile)) {
    settings.notificationProfile = rawNotifProfile;
  }
  const rawNotifLead = map.get('notificationLeadMinutes');
  if (rawNotifLead !== undefined) {
    settings.notificationLeadMinutes = clampNotificationLeadMinutes(rawNotifLead);
  }
  const rawNotifChannels = map.get('notificationChannels');
  if (rawNotifChannels) {
    try {
      const parsed = JSON.parse(rawNotifChannels);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        settings.notificationChannels = sanitizeNotificationChannels(parsed);
      }
    } catch {
      // Ignore malformed channels JSON
    }
  }

  const rawListDensity = map.get('listDensity');
  if (rawListDensity && VALID_LIST_DENSITIES.has(rawListDensity)) {
    settings.listDensity = rawListDensity;
  }

  const rawShowMenuCounts = map.get('showMenuCounts');
  if (rawShowMenuCounts === '0' || rawShowMenuCounts === 'false') {
    settings.showMenuCounts = false;
  } else if (rawShowMenuCounts === '1' || rawShowMenuCounts === 'true') {
    settings.showMenuCounts = true;
  }

  const rawWeekStartsOn = map.get('weekStartsOn');
  if (rawWeekStartsOn && VALID_WEEK_STARTS.has(rawWeekStartsOn)) {
    settings.weekStartsOn = rawWeekStartsOn;
  }
  const rawTimeFormat = map.get('timeFormat');
  if (rawTimeFormat && VALID_TIME_FORMATS.has(rawTimeFormat)) {
    settings.timeFormat = rawTimeFormat;
  }
  const rawStartupView = map.get('defaultStartupView');
  if (rawStartupView && VALID_STARTUP_VIEWS.has(rawStartupView)) {
    settings.defaultStartupView = rawStartupView;
  }
  const rawDefaultLayout = map.get('defaultLayoutMode');
  if (rawDefaultLayout && VALID_LAYOUT_MODES.has(rawDefaultLayout)) {
    settings.defaultLayoutMode = rawDefaultLayout;
  }
  const rawDefaultPriority = map.get('defaultPriority');
  if (rawDefaultPriority && VALID_PRIORITIES.has(rawDefaultPriority)) {
    settings.defaultPriority = rawDefaultPriority;
  }
  const rawPriorityColors = map.get('priorityColors');
  if (rawPriorityColors) {
    try {
      const parsed = JSON.parse(rawPriorityColors);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        settings.priorityColors = sanitizePriorityColors(parsed);
      }
    } catch {
      // Ignore malformed priorityColors JSON
    }
  }
  const rawCompletedBehavior = map.get('completedTaskBehavior');
  if (rawCompletedBehavior && VALID_COMPLETED_BEHAVIORS.has(rawCompletedBehavior)) {
    settings.completedTaskBehavior = rawCompletedBehavior;
  }
  const rawConfirmDelete = map.get('confirmBeforeDelete');
  if (rawConfirmDelete === '1' || rawConfirmDelete === 'true') {
    settings.confirmBeforeDelete = true;
  } else if (rawConfirmDelete === '0' || rawConfirmDelete === 'false') {
    settings.confirmBeforeDelete = false;
  }
  const rawTrashPurgeDays = map.get('trashAutoPurgeDays');
  if (rawTrashPurgeDays !== undefined) {
    const parsed = Number(rawTrashPurgeDays);
    if (VALID_TRASH_PURGE_DAYS.has(parsed)) {
      settings.trashAutoPurgeDays = parsed;
    }
  }
  const rawQuietHoursEnabled = map.get('quietHoursEnabled');
  if (rawQuietHoursEnabled === '1' || rawQuietHoursEnabled === 'true') {
    settings.quietHoursEnabled = true;
  }
  const rawQuietStart = map.get('quietHoursStart');
  if (rawQuietStart && HH_MM_RE.test(rawQuietStart)) settings.quietHoursStart = rawQuietStart;
  const rawQuietEnd = map.get('quietHoursEnd');
  if (rawQuietEnd && HH_MM_RE.test(rawQuietEnd)) settings.quietHoursEnd = rawQuietEnd;
  const rawNotifSound = map.get('notificationSoundEnabled');
  if (rawNotifSound === '0' || rawNotifSound === 'false') {
    settings.notificationSoundEnabled = false;
  } else if (rawNotifSound === '1' || rawNotifSound === 'true') {
    settings.notificationSoundEnabled = true;
  }
  const rawDailyDigest = map.get('dailyDigestEnabled');
  if (rawDailyDigest === '1' || rawDailyDigest === 'true') settings.dailyDigestEnabled = true;
  const rawDailyDigestTime = map.get('dailyDigestTime');
  if (rawDailyDigestTime && HH_MM_RE.test(rawDailyDigestTime)) {
    settings.dailyDigestTime = rawDailyDigestTime;
  }

  const rawAppLockEnabled = map.get('appLockEnabled');
  if (rawAppLockEnabled === '1' || rawAppLockEnabled === 'true') {
    settings.appLockEnabled = true;
  }
  const rawAppLockType = map.get('appLockType');
  if (rawAppLockType && VALID_APP_LOCK_TYPES.has(rawAppLockType)) {
    settings.appLockType = rawAppLockType;
  }
  const rawAppLockMinutes = map.get('appLockAutoLockMinutes');
  if (rawAppLockMinutes !== undefined) {
    const parsedMin = Number(rawAppLockMinutes);
    if (VALID_APP_LOCK_MINUTES.has(parsedMin)) {
      settings.appLockAutoLockMinutes = parsedMin;
    }
  }
  const rawAppLockOnMin = map.get('appLockOnMinimize');
  if (rawAppLockOnMin === '1' || rawAppLockOnMin === 'true') {
    settings.appLockOnMinimize = true;
  }

  return settings;
}

function applySettingsPatchToDb(db, patch, options = {}) {
  if (!patch || typeof patch !== 'object') return;
  const isValidThemeId =
    typeof options.isValidThemeId === 'function'
      ? options.isValidThemeId
      : (v) => typeof v === 'string' && v.trim().length > 0;
  const isValidLanguageCode =
    typeof options.isValidLanguageCode === 'function'
      ? options.isValidLanguageCode
      : (v) => typeof v === 'string' && v.trim().length > 0;
  const clampZoomPercent =
    typeof options.clampZoomPercent === 'function' ? options.clampZoomPercent : defaultClampZoom;
  const clampNotificationLeadMinutes =
    typeof options.clampNotificationLeadMinutes === 'function'
      ? options.clampNotificationLeadMinutes
      : defaultClampLeadMinutes;
  const isValidNotificationProfileId =
    typeof options.isValidNotificationProfileId === 'function'
      ? options.isValidNotificationProfileId
      : defaultIsValidNotifProfile;
  const sanitizeCustomShortcuts =
    typeof options.sanitizeCustomShortcuts === 'function'
      ? options.sanitizeCustomShortcuts
      : (obj) => obj;
  const sanitizeNotificationChannels =
    typeof options.sanitizeNotificationChannels === 'function'
      ? options.sanitizeNotificationChannels
      : (obj) => obj;

  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

  let touchedTheme = false;
  if (patch.themeMode === 'light' || patch.themeMode === 'dark' || patch.themeMode === 'system') {
    stmt.run('themeMode', patch.themeMode);
    touchedTheme = true;
  }
  if (typeof patch.themeId === 'string') {
    const mapped = LEGACY_THEME_MAP[patch.themeId] ?? patch.themeId;
    if (isValidThemeId(mapped)) {
      stmt.run('themeId', mapped);
      touchedTheme = true;
    }
  }
  if (typeof patch.customThemeColor === 'string') {
    const norm = normalizeHexColor(patch.customThemeColor);
    if (norm) {
      stmt.run('customThemeColor', norm);
      touchedTheme = true;
    }
  }
  if (patch.themeGradient && typeof patch.themeGradient === 'object') {
    const grad = sanitizeGradientSpec(patch.themeGradient);
    if (grad) {
      stmt.run('themeGradient', JSON.stringify(grad));
      touchedTheme = true;
    }
  }
  if (touchedTheme && patch.themeCustomized === undefined) {
    stmt.run('themeCustomized', '1');
  }
  if (typeof patch.appIconMode === 'string' && VALID_APP_ICON_MODES.has(patch.appIconMode)) {
    stmt.run('appIconMode', patch.appIconMode);
  }
  if (typeof patch.appIconPresetId === 'string' && patch.appIconPresetId.trim().length > 0) {
    stmt.run('appIconPresetId', patch.appIconPresetId.trim().slice(0, 64));
  }
  if (typeof patch.customIconColor === 'string') {
    const norm = normalizeHexColor(patch.customIconColor);
    if (norm) stmt.run('customIconColor', norm);
  }
  if (patch.appIconGradient && typeof patch.appIconGradient === 'object') {
    const grad = sanitizeGradientSpec(patch.appIconGradient);
    if (grad) stmt.run('appIconGradient', JSON.stringify(grad));
  }
  if (typeof patch.zoomPercent === 'number' && Number.isFinite(patch.zoomPercent)) {
    stmt.run('zoomPercent', String(clampZoomPercent(patch.zoomPercent)));
  }

  const boolFields = [
    'highContrast',
    'reducedMotion',
    'strongFocusRing',
    'showMenuCounts',
    'launchAtStartup',
    'launchMinimizedToTray',
    'globalQuickAddShortcut',
    'globalShortcutsEnabled',
    'chordNavigationEnabled',
    'sidebarCollapsed',
    'themeCustomized',
    'autoUpdateCheck',
    'onedriveAutoSync',
    'onboardingCompleted',
    'confirmBeforeDelete',
    'quietHoursEnabled',
    'notificationSoundEnabled',
    'dailyDigestEnabled',
  ];
  for (const field of boolFields) {
    if (typeof patch[field] === 'boolean') {
      stmt.run(field, patch[field] ? '1' : '0');
    }
  }

  if (
    patch.closeBehavior === 'ask' ||
    patch.closeBehavior === 'tray' ||
    patch.closeBehavior === 'quit'
  ) {
    stmt.run('closeBehavior', patch.closeBehavior);
  }
  if (typeof patch.language === 'string' && isValidLanguageCode(patch.language)) {
    stmt.run('language', patch.language);
  }
  if (typeof patch.onedriveCustomPath === 'string') {
    stmt.run('onedriveCustomPath', patch.onedriveCustomPath.trim().slice(0, 500));
  }
  if (
    typeof patch.globalQuickAddShortcutKey === 'string' &&
    patch.globalQuickAddShortcutKey.trim().length > 0
  ) {
    stmt.run('globalQuickAddShortcutKey', patch.globalQuickAddShortcutKey.trim().slice(0, 64));
  }
  if (
    patch.customShortcuts &&
    typeof patch.customShortcuts === 'object' &&
    !Array.isArray(patch.customShortcuts)
  ) {
    stmt.run('customShortcuts', JSON.stringify(sanitizeCustomShortcuts(patch.customShortcuts)));
  }
  if (isValidNotificationProfileId(patch.notificationProfile)) {
    stmt.run('notificationProfile', patch.notificationProfile);
  }
  if (
    typeof patch.notificationLeadMinutes === 'number' &&
    Number.isFinite(patch.notificationLeadMinutes)
  ) {
    stmt.run(
      'notificationLeadMinutes',
      String(clampNotificationLeadMinutes(patch.notificationLeadMinutes)),
    );
  }
  if (
    patch.notificationChannels &&
    typeof patch.notificationChannels === 'object' &&
    !Array.isArray(patch.notificationChannels)
  ) {
    stmt.run(
      'notificationChannels',
      JSON.stringify(sanitizeNotificationChannels(patch.notificationChannels)),
    );
  }
  if (typeof patch.listDensity === 'string' && VALID_LIST_DENSITIES.has(patch.listDensity)) {
    stmt.run('listDensity', patch.listDensity);
  }
  if (typeof patch.weekStartsOn === 'string' && VALID_WEEK_STARTS.has(patch.weekStartsOn)) {
    stmt.run('weekStartsOn', patch.weekStartsOn);
  }
  if (typeof patch.timeFormat === 'string' && VALID_TIME_FORMATS.has(patch.timeFormat)) {
    stmt.run('timeFormat', patch.timeFormat);
  }
  if (
    typeof patch.defaultStartupView === 'string' &&
    VALID_STARTUP_VIEWS.has(patch.defaultStartupView)
  ) {
    stmt.run('defaultStartupView', patch.defaultStartupView);
  }
  if (
    typeof patch.defaultLayoutMode === 'string' &&
    VALID_LAYOUT_MODES.has(patch.defaultLayoutMode)
  ) {
    stmt.run('defaultLayoutMode', patch.defaultLayoutMode);
  }
  if (typeof patch.defaultPriority === 'string' && VALID_PRIORITIES.has(patch.defaultPriority)) {
    stmt.run('defaultPriority', patch.defaultPriority);
  }
  if (
    patch.priorityColors &&
    typeof patch.priorityColors === 'object' &&
    !Array.isArray(patch.priorityColors)
  ) {
    stmt.run('priorityColors', JSON.stringify(sanitizePriorityColors(patch.priorityColors)));
  }
  if (
    typeof patch.completedTaskBehavior === 'string' &&
    VALID_COMPLETED_BEHAVIORS.has(patch.completedTaskBehavior)
  ) {
    stmt.run('completedTaskBehavior', patch.completedTaskBehavior);
  }
  if (
    typeof patch.trashAutoPurgeDays === 'number' &&
    VALID_TRASH_PURGE_DAYS.has(patch.trashAutoPurgeDays)
  ) {
    stmt.run('trashAutoPurgeDays', String(patch.trashAutoPurgeDays));
  }
  if (typeof patch.quietHoursStart === 'string' && HH_MM_RE.test(patch.quietHoursStart.trim())) {
    stmt.run('quietHoursStart', patch.quietHoursStart.trim());
  }
  if (typeof patch.quietHoursEnd === 'string' && HH_MM_RE.test(patch.quietHoursEnd.trim())) {
    stmt.run('quietHoursEnd', patch.quietHoursEnd.trim());
  }
  if (typeof patch.dailyDigestTime === 'string' && HH_MM_RE.test(patch.dailyDigestTime.trim())) {
    stmt.run('dailyDigestTime', patch.dailyDigestTime.trim());
  }
}

module.exports = {
  normalizeHexColor,
  DEFAULT_PRIORITY_COLORS,
  sanitizePriorityColors,
  sanitizeGradientSpec,
  readSettingsFromDb,
  decodeSettingsMap,
  applySettingsPatchToDb,
};
