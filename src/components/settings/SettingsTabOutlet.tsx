import React, { Suspense } from 'react';
import { notificationStore, useNotificationSelector } from '../../store/notificationStore';
import { preferencesStore, usePreferencesSelector } from '../../store/preferencesStore';
import { shortcutStore, useShortcutSelector } from '../../store/shortcutStore';
import { useWorkspaceSnapshotSelector } from '../../store/workspaceSnapshotStore';
import type { BootstrapPayload, OneDriveStatus, SettingsTabId } from '../../types';
import type { ShortcutActionId } from '../../utils/shortcuts';
import { AppearanceSettingsTab } from './AppearanceSettingsTab';
import type { PendingImportState } from './DataBackupSettingsTab';

const AboutLegalSettingsTab = React.lazy(() =>
  import('./AboutLegalSettingsTab').then((m) => ({ default: m.AboutLegalSettingsTab })),
);
const AccessibilitySettingsTab = React.lazy(() =>
  import('./AccessibilitySettingsTab').then((m) => ({ default: m.AccessibilitySettingsTab })),
);
const AiSettingsTab = React.lazy(() =>
  import('./AiSettingsTab').then((m) => ({ default: m.AiSettingsTab })),
);
const AppIconSettingsTab = React.lazy(() =>
  import('./AppIconSettingsTab').then((m) => ({ default: m.AppIconSettingsTab })),
);
const DataBackupSettingsTab = React.lazy(() =>
  import('./DataBackupSettingsTab').then((m) => ({ default: m.DataBackupSettingsTab })),
);
const GeneralSettingsTab = React.lazy(() =>
  import('./GeneralSettingsTab').then((m) => ({ default: m.GeneralSettingsTab })),
);
const LanguageRegionSettingsTab = React.lazy(() =>
  import('./LanguageRegionSettingsTab').then((m) => ({ default: m.LanguageRegionSettingsTab })),
);
const NotificationsSettingsTab = React.lazy(() =>
  import('./NotificationsSettingsTab').then((m) => ({ default: m.NotificationsSettingsTab })),
);
const SecuritySettingsTab = React.lazy(() =>
  import('./SecuritySettingsTab').then((m) => ({ default: m.SecuritySettingsTab })),
);
const ShortcutsSettingsTab = React.lazy(() =>
  import('./ShortcutsSettingsTab').then((m) => ({ default: m.ShortcutsSettingsTab })),
);
const SystemUpdatesSettingsTab = React.lazy(() =>
  import('./SystemUpdatesSettingsTab').then((m) => ({ default: m.SystemUpdatesSettingsTab })),
);
const TrashSettingsTab = React.lazy(() =>
  import('./TrashSettingsTab').then((m) => ({ default: m.TrashSettingsTab })),
);

export interface SettingsNavigationSignal {
  expandSectionId?: string;
  revealSettingId?: string;
  seq: number;
}

export interface SettingsRuntimeActions {
  onLockAppNow?: () => void;
  onNotifyInfo?: (message: string) => void;
  onSendTestNotification: () => void;
  onNotifyCloudSync?: (payload: {
    title: string;
    body?: string;
    variant?: 'info' | 'error';
  }) => void;
  onCheckForUpdates: () => Promise<void>;
  onDownloadAndInstall: () => Promise<void>;
  onCancelUpdateDownload?: () => Promise<void>;
  onQuitAndInstallUpdate?: () => Promise<void>;
  onClearAllCompleted: () => Promise<void>;
  onImportBackup: (payload: unknown) => Promise<void>;
  onApplyRestoredBootstrap?: (restored: BootstrapPayload) => void;
  onResetAllData?: (resetSettings: boolean) => Promise<void>;
  onResetSettingsOnly?: () => Promise<void>;
  onRestoreTodo: (id: string) => Promise<void>;
  onPermanentDeleteTodo: (id: string) => Promise<void>;
  onRestoreCategory: (id: string) => Promise<void>;
  onPermanentDeleteCategory: (id: string) => Promise<void>;
  onEmptyTrash: () => Promise<void>;
  onRestoreAllTrash?: () => Promise<void>;
  onRestoreAllTrashedTodos?: () => Promise<void>;
  onRestoreAllTrashedCategories?: () => Promise<void>;
  onExecuteShortcutAction?: (actionId: ShortcutActionId | string) => void;
  onOpenGithubModal?: () => void;
  onOpenSponsorModal?: () => void;
}

const ConnectedAppearanceTab = React.memo(function ConnectedAppearanceTab() {
  const slice = usePreferencesSelector((s) => ({
    themeMode: s.themeMode,
    themeId: s.themeId,
    windowBackdrop: s.windowBackdrop,
    highContrast: s.highContrast,
    customThemeColor: s.customThemeColor,
    themeGradient: s.themeGradient,
    buttonTextColorMode: s.buttonTextColorMode,
    customButtonTextColor: s.customButtonTextColor,
    appIconMode: s.appIconMode,
    appIconPresetId: s.appIconPresetId,
    customIconColor: s.customIconColor,
    appIconGradient: s.appIconGradient,
  }));
  return (
    <AppearanceSettingsTab
      {...slice}
      onChangeThemeMode={preferencesStore.setThemeMode}
      onChangeThemeId={preferencesStore.setThemeId}
      onChangeWindowBackdrop={preferencesStore.setWindowBackdrop}
      onChangeCustomThemeColor={preferencesStore.setCustomThemeColor}
      onChangeThemeGradient={preferencesStore.setThemeGradient}
      onChangeButtonTextColorMode={preferencesStore.setButtonTextColorMode}
      onChangeCustomButtonTextColor={preferencesStore.setCustomButtonTextColor}
      onResetAppearance={preferencesStore.resetAppearance}
    />
  );
});

const ConnectedAppIconTab = React.memo(function ConnectedAppIconTab() {
  const slice = usePreferencesSelector((s) => ({
    themeMode: s.themeMode,
    themeId: s.themeId,
    windowBackdrop: s.windowBackdrop,
    highContrast: s.highContrast,
    customThemeColor: s.customThemeColor,
    themeGradient: s.themeGradient,
    buttonTextColorMode: s.buttonTextColorMode,
    customButtonTextColor: s.customButtonTextColor,
    appIconMode: s.appIconMode,
    appIconPresetId: s.appIconPresetId,
    customIconColor: s.customIconColor,
    appIconGradient: s.appIconGradient,
  }));
  return (
    <AppIconSettingsTab
      {...slice}
      onChangeAppIconMode={preferencesStore.setAppIconMode}
      onChangeAppIconPresetId={preferencesStore.setAppIconPresetId}
      onChangeCustomIconColor={preferencesStore.setCustomIconColor}
      onChangeAppIconGradient={preferencesStore.setAppIconGradient}
      onResetAppIcon={preferencesStore.resetAppIcon}
    />
  );
});

const ConnectedAccessibilityTab = React.memo(function ConnectedAccessibilityTab() {
  const slice = usePreferencesSelector((s) => ({
    zoomPercent: s.zoomPercent,
    highContrast: s.highContrast,
    reducedMotion: s.reducedMotion,
    strongFocusRing: s.strongFocusRing,
  }));
  return (
    <AccessibilitySettingsTab
      {...slice}
      onChangeZoomPercent={preferencesStore.setZoomPercent}
      onToggleHighContrast={preferencesStore.setHighContrast}
      onToggleReducedMotion={preferencesStore.setReducedMotion}
      onToggleStrongFocusRing={preferencesStore.setStrongFocusRing}
      onResetAccessibility={preferencesStore.resetAccessibility}
    />
  );
});

const ConnectedGeneralTab = React.memo(function ConnectedGeneralTab() {
  const slice = usePreferencesSelector((s) => ({
    listDensity: s.listDensity,
    showMenuCounts: s.showMenuCounts,
    defaultStartupView: s.defaultStartupView,
    defaultLayoutMode: s.defaultLayoutMode,
    defaultPriority: s.defaultPriority,
    priorityColors: s.priorityColors,
    completedTaskBehavior: s.completedTaskBehavior,
  }));
  return (
    <GeneralSettingsTab
      {...slice}
      onChangeListDensity={preferencesStore.setListDensity}
      onToggleShowMenuCounts={preferencesStore.setShowMenuCounts}
      onChangeDefaultStartupView={preferencesStore.setDefaultStartupView}
      onChangeDefaultLayoutMode={preferencesStore.setDefaultLayoutMode}
      onChangeDefaultPriority={preferencesStore.setDefaultPriority}
      onChangePriorityColor={preferencesStore.setPriorityColor}
      onResetPriorityColors={preferencesStore.resetPriorityColors}
      onChangeCompletedTaskBehavior={preferencesStore.setCompletedTaskBehavior}
      onResetWorkspace={preferencesStore.resetWorkspaceDefaults}
    />
  );
});

const ConnectedLanguageTab = React.memo(function ConnectedLanguageTab({
  expandLanguageSeq,
}: {
  expandLanguageSeq?: number;
}) {
  const slice = usePreferencesSelector((s) => ({
    weekStartsOn: s.weekStartsOn,
    timeFormat: s.timeFormat,
  }));
  return (
    <LanguageRegionSettingsTab
      {...slice}
      expandLanguageSeq={expandLanguageSeq}
      onChangeWeekStartsOn={preferencesStore.setWeekStartsOn}
      onChangeTimeFormat={preferencesStore.setTimeFormat}
      onResetLanguageRegion={preferencesStore.resetLanguageRegion}
    />
  );
});

const ConnectedSecurityTab = React.memo(function ConnectedSecurityTab({
  onLockAppNow,
  onNotifyInfo,
}: {
  onLockAppNow?: () => void;
  onNotifyInfo?: (message: string) => void;
}) {
  const confirmBeforeDelete = usePreferencesSelector((s) => s.confirmBeforeDelete, Object.is);
  return (
    <SecuritySettingsTab
      confirmBeforeDelete={confirmBeforeDelete}
      onToggleConfirmBeforeDelete={preferencesStore.setConfirmBeforeDelete}
      onLockAppNow={onLockAppNow}
      onNotifyInfo={onNotifyInfo}
    />
  );
});

const ConnectedSystemUpdatesTab = React.memo(function ConnectedSystemUpdatesTab({
  actions,
}: {
  actions: SettingsRuntimeActions;
}) {
  const slice = usePreferencesSelector((s) => ({
    closeBehavior: s.closeBehavior,
    launchAtStartup: s.launchAtStartup,
    launchMinimizedToTray: s.launchMinimizedToTray,
  }));
  return (
    <SystemUpdatesSettingsTab
      {...slice}
      onChangeCloseBehavior={preferencesStore.setCloseBehavior}
      onToggleLaunchAtStartup={preferencesStore.setLaunchAtStartup}
      onToggleLaunchMinimizedToTray={preferencesStore.setLaunchMinimizedToTray}
      onCheckForUpdates={actions.onCheckForUpdates}
      onDownloadAndInstall={actions.onDownloadAndInstall}
      onCancelUpdateDownload={actions.onCancelUpdateDownload}
      onQuitAndInstallUpdate={actions.onQuitAndInstallUpdate}
    />
  );
});

const ConnectedShortcutsTab = React.memo(function ConnectedShortcutsTab({
  onExecuteShortcutAction,
}: {
  onExecuteShortcutAction?: (actionId: ShortcutActionId | string) => void;
}) {
  const slice = useShortcutSelector((s) => ({
    globalQuickAddShortcut: s.globalQuickAddShortcut,
    globalQuickAddShortcutKey: s.globalQuickAddShortcutKey,
    quickAddRegistered: s.quickAddRegistered,
    globalShortcutsEnabled: s.globalShortcutsEnabled,
    chordNavigationEnabled: s.chordNavigationEnabled,
    customShortcuts: s.customShortcuts,
  }));
  return (
    <ShortcutsSettingsTab
      {...slice}
      onToggleGlobalQuickAddShortcut={shortcutStore.setGlobalQuickAddEnabled}
      onChangeGlobalQuickAddShortcutKey={shortcutStore.setGlobalQuickAddKey}
      onToggleGlobalShortcutsEnabled={shortcutStore.setGlobalShortcutsEnabled}
      onToggleChordNavigationEnabled={shortcutStore.setChordNavigationEnabled}
      onChangeCustomShortcut={shortcutStore.setCustomShortcut}
      onRefreshOsStatus={shortcutStore.refreshOsStatus}
      onAutoResolveOsShortcuts={shortcutStore.autoResolveOsConflicts}
      onResetAllShortcuts={shortcutStore.resetAll}
      onExecuteShortcutAction={onExecuteShortcutAction}
    />
  );
});

const ConnectedNotificationsTab = React.memo(function ConnectedNotificationsTab({
  onSendTest,
}: {
  onSendTest: () => void;
}) {
  const slice = useNotificationSelector((s) => ({
    profile: s.profile,
    leadMinutes: s.leadMinutes,
    channels: s.channels,
    quietHoursEnabled: s.quietHoursEnabled,
    quietHoursStart: s.quietHoursStart,
    quietHoursEnd: s.quietHoursEnd,
    notificationSoundEnabled: s.notificationSoundEnabled,
    dailyDigestEnabled: s.dailyDigestEnabled,
    dailyDigestTime: s.dailyDigestTime,
  }));
  return (
    <NotificationsSettingsTab
      {...slice}
      onApplyProfile={notificationStore.applyProfile}
      onChangeChannel={notificationStore.updateChannel}
      onChangeLeadMinutes={notificationStore.updateLeadMinutes}
      onToggleQuietHours={notificationStore.setQuietHoursEnabled}
      onChangeQuietHoursStart={notificationStore.setQuietHoursStart}
      onChangeQuietHoursEnd={notificationStore.setQuietHoursEnd}
      onToggleNotificationSound={notificationStore.setNotificationSoundEnabled}
      onToggleDailyDigest={notificationStore.setDailyDigestEnabled}
      onChangeDailyDigestTime={notificationStore.setDailyDigestTime}
      onResetNotifications={notificationStore.resetNotifications}
      onSendTest={onSendTest}
    />
  );
});

const ConnectedDataTab = React.memo(function ConnectedDataTab({
  oneDriveStatus,
  onOneDriveStatusChange,
  isImporting,
  onImportingChange,
  pendingImport,
  onPendingImportChange,
  formatTimestamp,
  actions,
}: {
  oneDriveStatus: OneDriveStatus | null;
  onOneDriveStatusChange: (status: OneDriveStatus | null) => void;
  isImporting: boolean;
  onImportingChange: (importing: boolean) => void;
  pendingImport: PendingImportState | null;
  onPendingImportChange: (pending: PendingImportState | null) => void;
  formatTimestamp: (iso: string | null) => string;
  actions: SettingsRuntimeActions;
}) {
  const totalTodoCount = useWorkspaceSnapshotSelector((s) => s.totalTodoCount, Object.is);
  return (
    <DataBackupSettingsTab
      totalTodoCount={totalTodoCount}
      oneDriveStatus={oneDriveStatus}
      onOneDriveStatusChange={onOneDriveStatusChange}
      isImporting={isImporting}
      onImportingChange={onImportingChange}
      pendingImport={pendingImport}
      onPendingImportChange={onPendingImportChange}
      onImportBackup={actions.onImportBackup}
      onApplyRestoredBootstrap={actions.onApplyRestoredBootstrap}
      onResetAllData={actions.onResetAllData}
      onResetSettingsOnly={actions.onResetSettingsOnly}
      onNotifyCloudSync={actions.onNotifyCloudSync}
      formatTimestamp={formatTimestamp}
    />
  );
});

const ConnectedTrashTab = React.memo(function ConnectedTrashTab({
  formatTimestamp,
  actions,
}: {
  formatTimestamp: (iso: string | null) => string;
  actions: SettingsRuntimeActions;
}) {
  const trash = useWorkspaceSnapshotSelector((s) => ({
    trashedCategories: s.trashedCategories,
    trashedTodos: s.trashedTodos,
    completedTodoCount: s.completedTodoCount,
  }));
  const trashAutoPurgeDays = usePreferencesSelector((s) => s.trashAutoPurgeDays, Object.is);
  return (
    <TrashSettingsTab
      trashedCategories={trash.trashedCategories}
      trashedTodos={trash.trashedTodos}
      completedTodoCount={trash.completedTodoCount}
      trashAutoPurgeDays={trashAutoPurgeDays}
      onChangeTrashAutoPurgeDays={preferencesStore.setTrashAutoPurgeDays}
      onClearAllCompleted={actions.onClearAllCompleted}
      onRestoreTodo={actions.onRestoreTodo}
      onPermanentDeleteTodo={actions.onPermanentDeleteTodo}
      onRestoreCategory={actions.onRestoreCategory}
      onPermanentDeleteCategory={actions.onPermanentDeleteCategory}
      onEmptyTrash={actions.onEmptyTrash}
      onRestoreAllTrash={actions.onRestoreAllTrash}
      onRestoreAllTrashedTodos={actions.onRestoreAllTrashedTodos}
      onRestoreAllTrashedCategories={actions.onRestoreAllTrashedCategories}
      formatTimestamp={formatTimestamp}
    />
  );
});

interface SettingsTabOutletProps {
  activeTab: SettingsTabId;
  navSignal?: SettingsNavigationSignal | null;
  oneDriveStatus: OneDriveStatus | null;
  onOneDriveStatusChange: (status: OneDriveStatus | null) => void;
  isImporting: boolean;
  onImportingChange: (importing: boolean) => void;
  pendingImport: PendingImportState | null;
  onPendingImportChange: (pending: PendingImportState | null) => void;
  formatTimestamp: (iso: string | null) => string;
  actions: SettingsRuntimeActions;
}

export const SettingsTabOutlet = React.memo(function SettingsTabOutlet({
  activeTab,
  navSignal,
  oneDriveStatus,
  onOneDriveStatusChange,
  isImporting,
  onImportingChange,
  pendingImport,
  onPendingImportChange,
  formatTimestamp,
  actions,
}: SettingsTabOutletProps) {
  const renderActiveTab = () => {
    switch (activeTab) {
      case 'appearance':
        return <ConnectedAppearanceTab />;
      case 'appIcon':
        return <ConnectedAppIconTab />;
      case 'accessibility':
        return <ConnectedAccessibilityTab />;
      case 'general':
        return <ConnectedGeneralTab />;
      case 'language':
        return (
          <ConnectedLanguageTab
            expandLanguageSeq={
              navSignal?.expandSectionId === 'general-language' ? navSignal.seq : undefined
            }
          />
        );
      case 'shortcuts':
        return <ConnectedShortcutsTab onExecuteShortcutAction={actions.onExecuteShortcutAction} />;
      case 'notifications':
        return <ConnectedNotificationsTab onSendTest={actions.onSendTestNotification} />;
      case 'ai':
        return <AiSettingsTab onNotifyInfo={actions.onNotifyInfo} />;
      case 'security':
        return (
          <ConnectedSecurityTab
            onLockAppNow={actions.onLockAppNow}
            onNotifyInfo={actions.onNotifyInfo}
          />
        );
      case 'data':
        return (
          <ConnectedDataTab
            oneDriveStatus={oneDriveStatus}
            onOneDriveStatusChange={onOneDriveStatusChange}
            isImporting={isImporting}
            onImportingChange={onImportingChange}
            pendingImport={pendingImport}
            onPendingImportChange={onPendingImportChange}
            formatTimestamp={formatTimestamp}
            actions={actions}
          />
        );
      case 'trash':
        return <ConnectedTrashTab formatTimestamp={formatTimestamp} actions={actions} />;
      case 'system':
        return <ConnectedSystemUpdatesTab actions={actions} />;
      default:
        return (
          <AboutLegalSettingsTab
            onOpenGithubModal={actions.onOpenGithubModal}
            onOpenSponsorModal={actions.onOpenSponsorModal}
          />
        );
    }
  };

  return <Suspense fallback={null}>{renderActiveTab()}</Suspense>;
});
