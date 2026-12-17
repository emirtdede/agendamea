import type { LanguageCode } from './i18n/languages';

export type Priority = 'low' | 'normal' | 'high';

export interface PriorityColors {
  high: string;
  normal: string;
  low: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type EffectiveThemeMode = 'light' | 'dark';

export type ColorThemePresetId =
  | 'black'
  | 'white'
  | 'gray'
  | 'anthracite'
  | 'red'
  | 'burgundy'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'khaki'
  | 'blue'
  | 'navy'
  | 'turquoise'
  | 'purple'
  | 'lilac'
  | 'pink'
  | 'brown'
  | 'beige'
  | 'cream'
  | 'gold';

export type WindowBackdropKind = 'none' | 'acrylic' | 'mica';

export type ButtonTextColorMode = 'auto' | 'white' | 'black' | 'custom';

export type ThemeId =
  | `palette-${ColorThemePresetId}`
  | 'match-icon'
  | 'gradient'
  | 'backdrop-acrylic'
  | 'backdrop-mica'
  | 'custom'
  | 'auto';

export type GradientAngle = 45 | 90 | 135 | 180;

export interface GradientSpec {
  from: string;
  to: string;
  stops?: string[];
  angle?: number;
}

export type AppIconMode = 'match-theme' | 'preset' | 'gradient' | 'custom';

export interface AppIconConfig {
  mode: AppIconMode;
  presetId: ColorThemePresetId;
  customHex: string;
  gradient: GradientSpec;
}

export type CloseBehavior = 'ask' | 'tray' | 'quit';
export type ListDensity = 'compact' | 'comfortable' | 'spacious';
export type WeekStartDay = 'monday' | 'sunday' | 'saturday';
export type TimeFormatPreference = '24h' | '12h';
export type DefaultStartupView = 'all' | 'today' | 'important';
export type CompletedTaskBehavior = 'show' | 'bottom' | 'hide';
export type TrashAutoPurgeDays = 0 | 7 | 30 | 90;

export type SettingsTabId =
  | 'appearance'
  | 'appIcon'
  | 'accessibility'
  | 'general'
  | 'language'
  | 'notifications'
  | 'shortcuts'
  | 'security'
  | 'data'
  | 'trash'
  | 'system'
  | 'about';

export type NotificationProfileId = 'balanced' | 'all' | 'focus' | 'silent_inapp' | 'custom';

export type NotificationChannelMode = 'both' | 'inApp' | 'desktop' | 'off';

export type NotificationEventType =
  | 'taskUpcoming'
  | 'taskDue'
  | 'taskCompleted'
  | 'cloudSync'
  | 'appUpdates';

export type NotificationChannelsMap = Record<NotificationEventType, NotificationChannelMode>;

export type SmartView = 'all' | 'today' | 'important' | 'completed';

export type ActiveView = { type: 'smart'; id: SmartView } | { type: 'category'; id: string };

export type StatusFilter = 'all' | 'active' | 'completed';

export type SortOption = 'manual' | 'priority' | 'dueDate' | 'newest';

export type LayoutMode = 'list' | 'kanban' | 'calendar';

export type KanbanGroupBy = 'priority' | 'status';

export interface Category {
  id: string;
  name: string;
  color: string;
  pinned: boolean;
  sortOrder: number;
  createdAt: string;
  deletedAt: string | null;
}

export interface Subtask {
  id: string;
  todoId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface Todo {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  important: boolean;
  pinned: boolean;
  priority: Priority;
  startDate?: string | null; // YYYY-MM-DD or null
  dueDate: string | null; // YYYY-MM-DD or null
  dueTime?: string | null; // HH:mm or null
  tags?: string[];
  categoryId: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  subtasks: Subtask[];
}

export type AppLockType = 'pin4' | 'pin6' | 'pin8' | 'password';
export type AppLockAutoLockMinutes = 0 | 1 | 5 | 15 | 30 | 60;

export interface AppLockStatus {
  enabled: boolean;
  locked: boolean;
  type: AppLockType;
  autoLockMinutes: AppLockAutoLockMinutes;
  lockOnMinimize: boolean;
  hasRecoveryCode: boolean;
  failedAttempts: number;
  retryAfterSeconds: number;
}

export interface AppSettings {
  themeMode: ThemeMode;
  themeId: ThemeId;
  windowBackdrop?: WindowBackdropKind;
  customThemeColor?: string;
  themeGradient?: GradientSpec;
  buttonTextColorMode?: ButtonTextColorMode;
  customButtonTextColor?: string;
  appIconMode?: AppIconMode;
  appIconPresetId?: ColorThemePresetId;
  customIconColor?: string;
  appIconGradient?: GradientSpec;
  zoomPercent?: number;
  highContrast?: boolean;
  reducedMotion?: boolean;
  strongFocusRing?: boolean;
  listDensity?: ListDensity;
  showMenuCounts?: boolean;
  closeBehavior?: CloseBehavior;
  launchAtStartup?: boolean;
  launchMinimizedToTray?: boolean;
  globalQuickAddShortcut?: boolean;
  globalQuickAddShortcutKey?: string;
  globalShortcutsEnabled?: boolean;
  chordNavigationEnabled?: boolean;
  customShortcuts?: Record<string, string>;
  sidebarCollapsed: boolean;
  themeCustomized?: boolean;
  language?: LanguageCode;
  autoUpdateCheck?: boolean;
  onedriveAutoSync?: boolean;
  onedriveCustomPath?: string;
  onboardingCompleted?: boolean;
  notificationProfile?: NotificationProfileId;
  notificationLeadMinutes?: number;
  notificationChannels?: NotificationChannelsMap;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  notificationSoundEnabled?: boolean;
  dailyDigestEnabled?: boolean;
  dailyDigestTime?: string;
  weekStartsOn?: WeekStartDay;
  timeFormat?: TimeFormatPreference;
  defaultStartupView?: DefaultStartupView;
  defaultLayoutMode?: LayoutMode;
  defaultPriority?: Priority;
  priorityColors?: PriorityColors;
  completedTaskBehavior?: CompletedTaskBehavior;
  confirmBeforeDelete?: boolean;
  trashAutoPurgeDays?: TrashAutoPurgeDays;
  appLockEnabled?: boolean;
  appLockType?: AppLockType;
  appLockAutoLockMinutes?: AppLockAutoLockMinutes;
  appLockOnMinimize?: boolean;
}

export interface SystemInfoPayload {
  appVersion: string;
  schemaVersion: number;
  dbSizeBytes: number;
  activeTodos: number;
  completedTodos: number;
  trashedTodos: number;
  categoriesCount: number;
  trashedCategories: number;
  runtimePort: number;
  uptimeSeconds: number;
  crashReportCount: number;
  dataDir: string;
  logsDir: string;
  cloudConnected: boolean;
}

export interface CloudBackupFileEntry {
  fileName: string;
  kind: 'primary' | 'previous' | 'daily';
  mtimeIso: string;
  sizeBytes: number;
  todoCount: number;
  categoryCount: number;
}

export interface BootstrapPayload {
  categories: Category[];
  todos: Todo[];
  trashedCategories: Category[];
  trashedTodos: Todo[];
  settings: AppSettings;
}

export interface CategoryPatch {
  name?: string;
  color?: string;
  pinned?: boolean;
}

export interface TodoPatch {
  title?: string;
  notes?: string;
  completed?: boolean;
  important?: boolean;
  pinned?: boolean;
  priority?: Priority;
  startDate?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
  tags?: string[];
  categoryId?: string | null;
}

export interface OneDriveStatus {
  available: boolean;
  connected: boolean;
  mode: 'folder' | 'none';
  folderPath: string | null;
  syncFilePath: string | null;
  accountEmail: string | null;
  lastSyncedAt: string | null;
  autoSync: boolean;
  hasRemoteBackup: boolean;
  remoteTodoCount?: number;
  remoteCategoryCount?: number;
  backupFilesCount?: number;
  restoredBootstrap?: BootstrapPayload;
}

export interface SubtaskPatch {
  title?: string;
  completed?: boolean;
}

export interface UpdateCheckResult {
  ok: boolean;
  storeManaged?: boolean;
  nativeAutoUpdateReady?: boolean;
  downloaded?: boolean;
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  releaseUrl: string;
  setupUrl: string | null;
  portableUrl?: string | null;
  msixUrl?: string | null;
  checkedAt: string;
  error?: string;
}

export interface AppUpdateState {
  status: 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'downloaded' | 'error';
  result: UpdateCheckResult | null;
  downloadPercent: number | null;
  errorMessage: string | null;
}

export interface FiredReminderPayload {
  eventType: 'taskUpcoming' | 'taskDue';
  reminderKey: string;
  title: string;
  body: string;
  todoId?: string;
  sendInApp: boolean;
  sendDesktop: boolean;
  desktopDelivered: boolean;
}

export type PendingUiIntent =
  | { kind: 'focusQuickAdd' }
  | { kind: 'navigateSmartView'; view: SmartView }
  | { kind: 'focusTodo'; todoId: string };

export interface NativeWindowBridge {
  isWindowsStore?: boolean;
  startDragging?: () => Promise<void> | undefined;
  minimize?: () => Promise<void> | undefined;
  toggleMaximize?: () => Promise<boolean | undefined> | undefined;
  close?: () => Promise<void> | undefined;
  isMaximized?: () => Promise<boolean> | boolean;
  onMaximizedChange?: (cb: (isMaximized: boolean) => void) => (() => void) | undefined;
  onCloseRequested?: (cb: () => void) => (() => void) | undefined;
  onWindowMinimizedOrHidden?: (cb: () => void) => (() => void) | undefined;
  onFocusQuickAdd?: (cb: () => void) => (() => void) | undefined;
  onNavigateSmartView?: (cb: (viewId: SmartView) => void) => (() => void) | undefined;
  setCloseBehavior?: (
    behavior: CloseBehavior,
  ) => Promise<{ ok: boolean; closeBehavior?: CloseBehavior }>;
  performCloseAction?: (
    action: 'tray' | 'quit',
  ) => Promise<{ ok: boolean; action?: 'tray' | 'quit' }>;
  setLaunchAtStartup?: (
    enabled: boolean,
    minimizedToTray?: boolean,
  ) => Promise<{ ok: boolean; launchAtStartup?: boolean }>;
  setGlobalQuickAddShortcut?: (
    enabled: boolean,
  ) => Promise<{ ok: boolean; registered?: boolean; globalQuickAddShortcut?: boolean }>;
  setGlobalQuickAddShortcutKey?: (
    shortcut: string,
  ) => Promise<{ ok: boolean; registered?: boolean; globalQuickAddShortcutKey?: string }>;
  getShortcutStatus?: () => Promise<{
    quickAddEnabled: boolean;
    quickAddKey?: string;
    quickAddRegistered: boolean;
  }>;
  autoResolveShortcuts?: () => Promise<{
    ok: boolean;
    resolvedAny?: boolean;
    quickAddKey?: string;
    quickAddRegistered?: boolean;
  }>;
  showDesktopNotification?: (payload: {
    title: string;
    body: string;
    todoId?: string;
    silent?: boolean;
  }) => Promise<{ ok: boolean; supported?: boolean }>;
  onReminderFired?: (cb: (payload: FiredReminderPayload) => void) => (() => void) | undefined;
  takePendingReminders?: () => Promise<FiredReminderPayload[]>;
  clearSentReminders?: () => Promise<{ ok: boolean }>;
  takePendingIntent?: () => Promise<PendingUiIntent | null>;
  onFocusTodo?: (cb: (todoId: string) => void) => (() => void) | undefined;
  getDiagnostics?: () => Promise<{
    appVersion: string;
    electronVersion: string;
    chromeVersion: string;
    nodeVersion: string;
    platform: string;
    arch: string;
    osRelease: string;
    isWindowsStore: boolean;
    distributionChannel?: 'store' | 'setup' | 'dev';
    locale: string;
    execPath?: string;
    runtimePort?: number | null;
    userDataDir?: string;
    logsDir?: string;
    quickAddRegistered?: boolean;
  }>;
  openDataFolder?: () => Promise<{ ok: boolean; path?: string }>;
  openLogsFolder?: () => Promise<{ ok: boolean; path?: string }>;
  openExternalUrl?: (url: string) => Promise<{ ok: boolean }>;
  openWindowsNotificationSettings?: () => Promise<{ ok: boolean }>;
  openMicrosoftStorePage?: () => Promise<{ ok: boolean }>;
  updateTrayLabels?: (labels: {
    openLabel: string;
    newTaskLabel: string;
    todayLabel?: string;
    importantLabel?: string;
    quitLabel: string;
    upcomingTitle?: string;
    dueTitle?: string;
    digestTitle?: string;
    overdueSuffix?: string;
  }) => Promise<{ ok: boolean }>;
  applyAppIcon?: (payload: {
    bg: string;
    fg: string;
    border?: string;
    gradient?: GradientSpec | null;
  }) => Promise<{ ok: boolean; icoPath?: string }>;
  setZoomFactor?: (factor: number) => Promise<{ ok: boolean; factor?: number }>;
  setWindowThemeMode?: (
    mode: ThemeMode,
    bgHex?: string,
    backdrop?: WindowBackdropKind,
    effectiveDark?: boolean,
    highContrast?: boolean,
  ) => Promise<{ ok: boolean; backdropApplied?: boolean }>;
  windowReady?: () => Promise<void>;
  getInitialLocale?: () => Promise<{
    installerLocale: string | null;
    osLocale: string;
    preferred: string;
  }>;
  relaunch?: () => Promise<{ ok: boolean }>;
  checkForUpdates?: () => Promise<UpdateCheckResult>;
  downloadAndInstallUpdate?: (url?: string) => Promise<{
    ok: boolean;
    downloaded?: boolean;
    cancelled?: boolean;
    nativeAutoUpdater?: boolean;
    launchedInstaller?: boolean;
    launchedExternal?: boolean;
    storeManaged?: boolean;
  }>;
  cancelUpdateDownload?: () => Promise<{ ok: boolean; cancelled?: boolean }>;
  quitAndInstallUpdate?: () => Promise<{ ok: boolean; storeManaged?: boolean }>;
  pickCloudSyncFolder?: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    folderPath?: string;
  }>;
  openOneDriveFolder?: (folderPath?: string | null) => Promise<{ ok: boolean; path?: string }>;
  onUpdateProgress?: (cb: (percent: number) => void) => (() => void) | undefined;
  onUpdateDownloaded?: (cb: (info: { version: string }) => void) => (() => void) | undefined;
  onUpdateError?: (cb: (message: string) => void) => (() => void) | undefined;
}

export interface ParsedTaskResult {
  rawInput: string;
  cleanTitle: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority | null;
  important: boolean;
  tags: string[];
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  suggestedCategoryScore: number;
  suggestedCategorySource: string | null;
  matchedDatePhrase: string | null;
  matchedTimePhrase: string | null;
  matchedPriorityPhrase: string | null;
  latencyUs: number;
}

export interface SpellIssue {
  word: string;
  startUtf16: number;
  endUtf16: number;
  action: 'replace' | 'delete' | 'none';
  suggestions: string[];
}

export interface SpellcheckTextResult {
  available: boolean;
  localeUsed: string;
  requestedLocale: string;
  issues: SpellIssue[];
  latencyUs: number;
}

export interface BatchSpellcheckItem {
  todoId: string;
  todoTitle: string;
  field: 'title' | 'notes';
  originalText: string;
  proposedText: string;
  issues: SpellIssue[];
}

export interface BatchSpellcheckResult {
  available: boolean;
  localeUsed: string;
  requestedLocale: string;
  scannedTodos: number;
  items: BatchSpellcheckItem[];
  latencyUs: number;
}

export interface DictationStatus {
  supportedForLocale: boolean;
  isWindows: boolean;
  onlineSpeechEnabled: boolean | null;
  privacySettingsUri: string;
  languageSettingsUri: string;
  shortcutHint: string;
}

export interface DictationLaunchResult {
  launched: boolean;
  method: string;
  onlineSpeechEnabled: boolean | null;
}

declare global {
  interface Window {
    agendameaWindow?: NativeWindowBridge;
  }
}
