'use strict';

/**
 * Single source of truth for shared application constants across Express server
 * and Electron main process.
 */

const GITHUB_REPO_URL = 'https://github.com/emirtdede/agendamea';
const GITHUB_SPONSOR_URL = 'https://github.com/sponsors/emirtdede';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/emirtdede/agendamea/releases/latest';
const GITHUB_RELEASES_HTML = 'https://github.com/emirtdede/agendamea/releases/latest';

const SETTING_KEYS = Object.freeze([
  'themeMode',
  'themeId',
  'customThemeColor',
  'themeGradient',
  'appIconId',
  'appIconMode',
  'appIconPresetId',
  'customIconColor',
  'appIconGradient',
  'zoomPercent',
  'highContrast',
  'reducedMotion',
  'strongFocusRing',
  'listDensity',
  'showMenuCounts',
  'closeBehavior',
  'launchAtStartup',
  'launchMinimizedToTray',
  'globalQuickAddShortcut',
  'globalQuickAddShortcutKey',
  'globalShortcutsEnabled',
  'chordNavigationEnabled',
  'customShortcuts',
  'notificationProfile',
  'notificationLeadMinutes',
  'notificationChannels',
  'quietHoursEnabled',
  'quietHoursStart',
  'quietHoursEnd',
  'notificationSoundEnabled',
  'dailyDigestEnabled',
  'dailyDigestTime',
  'sidebarCollapsed',
  'language',
  'autoUpdateCheck',
  'themeCustomized',
  'onboardingCompleted',
  'onedriveConnected',
  'onedriveAutoSync',
  'onedriveAccountEmail',
  'onedriveLastSyncedAt',
  'onedriveCustomPath',
  'weekStartsOn',
  'timeFormat',
  'defaultStartupView',
  'defaultLayoutMode',
  'defaultPriority',
  'priorityColors',
  'completedTaskBehavior',
  'confirmBeforeDelete',
  'trashAutoPurgeDays',
  'appLockEnabled',
  'appLockType',
  'appLockAutoLockMinutes',
  'appLockOnMinimize',
]);

module.exports = {
  GITHUB_REPO_URL,
  GITHUB_SPONSOR_URL,
  GITHUB_RELEASES_API,
  GITHUB_RELEASES_HTML,
  SETTING_KEYS,
};
