import {
  AlertTriangle,
  Check,
  Download,
  FolderOpen,
  HardDrive,
  History,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { localizeErrorMessage } from '../../i18n/core/errorLocalizer';
import { useI18n } from '../../i18n/I18nContext';
import type {
  BootstrapPayload,
  CloudBackupFileEntry,
  OneDriveStatus,
  SystemInfoPayload,
} from '../../types';
import { formatByteSize as formatBytes } from '../../utils/formatBytes';
import { ConfirmDialog } from '../ConfirmDialog';
import { CloudSyncCard } from './data/CloudSyncCard';
import { ResetDataSection } from './data/ResetDataSection';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export interface PendingImportState {
  fileName: string;
  payload: unknown;
  summary: string;
}

export interface DataBackupSettingsTabProps {
  totalTodoCount: number;
  oneDriveStatus: OneDriveStatus | null;
  onOneDriveStatusChange: (next: OneDriveStatus | null) => void;
  isImporting: boolean;
  onImportingChange: (busy: boolean) => void;
  pendingImport: PendingImportState | null;
  onPendingImportChange: (pending: PendingImportState | null) => void;
  onImportBackup: (payload: unknown) => Promise<void>;
  onApplyRestoredBootstrap?: (restored: BootstrapPayload) => void;
  onResetAllData?: (resetSettings: boolean) => Promise<void>;
  onResetSettingsOnly?: () => Promise<void>;
  onNotifyCloudSync?: (payload: {
    title: string;
    body?: string;
    variant?: 'info' | 'error';
  }) => void;
  formatTimestamp: (iso: string | null) => string;
}

export const DataBackupSettingsTab = React.memo(function DataBackupSettingsTab({
  totalTodoCount,
  oneDriveStatus,
  onOneDriveStatusChange,
  isImporting,
  onImportingChange,
  pendingImport,
  onPendingImportChange,
  onImportBackup,
  onApplyRestoredBootstrap,
  onResetAllData,
  onResetSettingsOnly,
  onNotifyCloudSync,
  formatTimestamp,
}: DataBackupSettingsTabProps) {
  const { lang, meta, t } = useI18n();
  const [isOneDriveBusy, setIsOneDriveBusy] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetIncludeSettings, setResetIncludeSettings] = useState(false);
  const [isResettingData, setIsResettingData] = useState(false);
  const [confirmResetSettingsOpen, setConfirmResetSettingsOpen] = useState(false);
  const [isResettingSettings, setIsResettingSettings] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [sysInfo, setSysInfo] = useState<SystemInfoPayload | null>(null);
  const [cloudSnapshots, setCloudSnapshots] = useState<CloudBackupFileEntry[]>([]);
  const [restoringFileName, setRestoringFileName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);
  const oneDriveBusyRef = useRef(false);
  const resetSettingsInFlightRef = useRef(false);
  const resetDataInFlightRef = useRef(false);
  const backupBadgeTimerRef = useRef<number | null>(null);
  const revokeUrlTimerRef = useRef<number | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  const hasDesktopBridge =
    typeof window !== 'undefined' && Boolean(window.agendameaWindow?.openDataFolder);

  const isCloudConnected = Boolean(oneDriveStatus?.connected);
  const syncVersionKey = `${isCloudConnected ? '1' : '0'}|${oneDriveStatus?.folderPath ?? ''}|${oneDriveStatus?.lastSyncedAt ?? ''}`;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (backupBadgeTimerRef.current !== null) {
        window.clearTimeout(backupBadgeTimerRef.current);
        backupBadgeTimerRef.current = null;
      }
      if (revokeUrlTimerRef.current !== null) {
        window.clearTimeout(revokeUrlTimerRef.current);
        revokeUrlTimerRef.current = null;
      }
      if (activeObjectUrlRef.current) {
        try {
          URL.revokeObjectURL(activeObjectUrlRef.current);
        } catch {
          // Ignore revoke error
        }
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const _marker = syncVersionKey;
    void _marker;
    void api
      .getSystemInfo()
      .then((info) => {
        if (active && isMountedRef.current) setSysInfo(info);
      })
      .catch(() => {
        /* ignore */
      });
    if (!isCloudConnected) {
      setCloudSnapshots([]);
    } else {
      void api
        .listCloudBackups()
        .then((res) => {
          if (active && isMountedRef.current && Array.isArray(res?.backups)) {
            setCloudSnapshots(res.backups);
          }
        })
        .catch(() => {
          /* ignore */
        });
    }
    return () => {
      active = false;
    };
  }, [isCloudConnected, syncVersionKey]);

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    if (revokeUrlTimerRef.current !== null) {
      window.clearTimeout(revokeUrlTimerRef.current);
      revokeUrlTimerRef.current = null;
    }
    if (activeObjectUrlRef.current) {
      try {
        URL.revokeObjectURL(activeObjectUrlRef.current);
      } catch {
        // Ignore
      }
      activeObjectUrlRef.current = null;
    }
    const objectUrl = URL.createObjectURL(blob);
    activeObjectUrlRef.current = objectUrl;
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    revokeUrlTimerRef.current = window.setTimeout(() => {
      revokeUrlTimerRef.current = null;
      if (activeObjectUrlRef.current === objectUrl) {
        activeObjectUrlRef.current = null;
      }
      URL.revokeObjectURL(objectUrl);
    }, 1000);
    if (isMountedRef.current) {
      if (backupBadgeTimerRef.current !== null) {
        window.clearTimeout(backupBadgeTimerRef.current);
      }
      setBackupDownloaded(true);
      backupBadgeTimerRef.current = window.setTimeout(() => {
        backupBadgeTimerRef.current = null;
        if (isMountedRef.current) setBackupDownloaded(false);
      }, 3000);
    }
  };

  const applyRestoredIfPresent = async (restored?: BootstrapPayload) => {
    if (!restored) return;
    if (onApplyRestoredBootstrap) {
      onApplyRestoredBootstrap(restored);
    } else {
      await onImportBackup(restored);
    }
  };

  const handleOneDriveSyncNow = async () => {
    if (isOneDriveBusy || oneDriveBusyRef.current) return;
    oneDriveBusyRef.current = true;
    setIsOneDriveBusy(true);
    setImportError(null);
    try {
      const next = await api.syncOneDrivePush();
      if (isMountedRef.current) onOneDriveStatusChange(next);
      await applyRestoredIfPresent(next.restoredBootstrap);
      onNotifyCloudSync?.({ title: t.onedriveSyncedToast });
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setIsOneDriveBusy(false);
    }
  };

  const handleOneDrivePickFolder = async () => {
    if (isOneDriveBusy || oneDriveBusyRef.current) return;
    oneDriveBusyRef.current = true;
    setIsOneDriveBusy(true);
    setImportError(null);
    try {
      const picked = await window.agendameaWindow?.pickCloudSyncFolder?.();
      if (!picked || picked.canceled || !picked.folderPath) return;
      const next = await api.connectOneDrive({
        folderPath: picked.folderPath,
        autoSync: true,
      });
      if (isMountedRef.current) onOneDriveStatusChange(next);
      await applyRestoredIfPresent(next.restoredBootstrap);
      onNotifyCloudSync?.({ title: t.onedriveSyncedToast });
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setIsOneDriveBusy(false);
    }
  };

  const handleOneDriveRestore = async () => {
    if (isOneDriveBusy || oneDriveBusyRef.current) return;
    oneDriveBusyRef.current = true;
    setIsOneDriveBusy(true);
    setImportError(null);
    try {
      const { status, bootstrap } = await api.syncOneDrivePull();
      if (isMountedRef.current) onOneDriveStatusChange(status);
      await applyRestoredIfPresent(bootstrap);
      onNotifyCloudSync?.({ title: t.onedriveSyncedToast });
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.importRestoreFailedError, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setIsOneDriveBusy(false);
    }
  };

  const handleRestoreSpecificSnapshot = async (fileName: string) => {
    if (restoringFileName || isOneDriveBusy || oneDriveBusyRef.current || isImporting) return;
    oneDriveBusyRef.current = true;
    setRestoringFileName(fileName);
    setImportError(null);
    try {
      const { status, bootstrap } = await api.restoreCloudBackupFile(fileName);
      if (isMountedRef.current) onOneDriveStatusChange(status);
      await applyRestoredIfPresent(bootstrap);
      onNotifyCloudSync?.({ title: t.onedriveSyncedToast });
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.importRestoreFailedError, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setRestoringFileName(null);
    }
  };

  const handleOneDriveToggleAutoSync = async () => {
    if (isOneDriveBusy || oneDriveBusyRef.current || !oneDriveStatus) return;
    oneDriveBusyRef.current = true;
    setIsOneDriveBusy(true);
    setImportError(null);
    try {
      await api.updateSettings({ onedriveAutoSync: !oneDriveStatus.autoSync });
      const refreshed = await api.getOneDriveStatus();
      if (isMountedRef.current) onOneDriveStatusChange(refreshed);
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setIsOneDriveBusy(false);
    }
  };

  const handleOneDriveDisconnect = async () => {
    if (isOneDriveBusy || oneDriveBusyRef.current) return;
    oneDriveBusyRef.current = true;
    setIsOneDriveBusy(true);
    setImportError(null);
    try {
      const next = await api.disconnectOneDrive();
      if (isMountedRef.current) {
        onOneDriveStatusChange(next);
        setCloudSnapshots([]);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
      }
    } finally {
      oneDriveBusyRef.current = false;
      if (isMountedRef.current) setIsOneDriveBusy(false);
    }
  };

  const handleDownloadJsonBackup = async () => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    setImportError(null);
    try {
      const { blob, fileName } = await api.exportBackupBlob(lang);
      if (!isMountedRef.current) return;
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
      }
    } finally {
      if (isMountedRef.current) setIsExportingBackup(false);
    }
  };

  const prepareImportPreview = (fileName: string, record: Record<string, unknown>) => {
    const todoCount = Array.isArray(record.todos) ? record.todos.length : 0;
    const catCount = Array.isArray(record.categories) ? record.categories.length : 0;
    const trashCountInFile =
      (Array.isArray(record.trashedTodos) ? record.trashedTodos.length : 0) +
      (Array.isArray(record.trashedCategories) ? record.trashedCategories.length : 0);
    const summaryParts = [
      `${todoCount} ${t.tasksTitle.toLocaleLowerCase(meta.intlLocale)}`,
      `${catCount} ${t.categories.toLocaleLowerCase(meta.intlLocale)}`,
    ];
    if (trashCountInFile > 0) {
      summaryParts.push(`${trashCountInFile} ${t.tabTrash.toLocaleLowerCase(meta.intlLocale)}`);
    }
    onPendingImportChange({
      fileName,
      payload: record,
      summary: summaryParts.join(' · '),
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    onPendingImportChange(null);

    if (file.size > MAX_IMPORT_BYTES) {
      setImportError(t.importSizeExceededError);
      return;
    }

    try {
      const text = await file.text();
      if (!isMountedRef.current) return;
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setImportError(t.importInvalidBackupError);
        return;
      }
      const record = parsed as Record<string, unknown>;
      const hasValidBackupKeys =
        Array.isArray(record.todos) ||
        Array.isArray(record.categories) ||
        Array.isArray(record.trashedTodos) ||
        Array.isArray(record.trashedCategories) ||
        (Boolean(record.settings) &&
          typeof record.settings === 'object' &&
          !Array.isArray(record.settings));
      if (!hasValidBackupKeys) {
        setImportError(t.importInvalidBackupError);
        return;
      }
      prepareImportPreview(file.name, record);
    } catch {
      setImportError(t.importInvalidBackupError);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || isImporting) return;
    setImportError(null);
    onImportingChange(true);
    try {
      await onImportBackup(pendingImport.payload);
      onPendingImportChange(null);
    } catch (err) {
      if (isMountedRef.current) {
        setImportError(localizeErrorMessage(err, t.importRestoreFailedError, lang, t));
      }
    } finally {
      onImportingChange(false);
    }
  };

  return (
    <section aria-label={t.dataAndBackupTitle} className="space-y-5 pb-4 animate-tab-enter">
      {/* Local Storage Footprint Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--app-text)]">
            <HardDrive className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
            <span>
              {totalTodoCount} {t.localRecordsBadge}
            </span>
          </span>
          {sysInfo && (
            <span className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
              SQLite · {formatBytes(sysInfo.dbSizeBytes)}
            </span>
          )}
        </div>
        {hasDesktopBridge && (
          <button
            type="button"
            data-testid="data-open-folder-btn"
            onClick={() => void window.agendameaWindow?.openDataFolder?.()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>{t.aboutOpenDataFolderButton}</span>
          </button>
        )}
      </div>

      {importError && (
        <div
          role="alert"
          data-testid="data-import-error-banner"
          className="sticky top-2 z-20 flex items-start justify-between gap-2.5 border-s-2 border-red-500/70 bg-[var(--app-bg)] ps-3 pe-2 py-2 text-xs font-medium text-red-600 dark:text-red-400 animate-fade-in"
        >
          <span className="min-w-0 flex-1 break-words leading-snug">{importError}</span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            aria-label={t.closeMenu}
            className="shrink-0 p-0.5 text-red-600/80 ag-hover-danger-glow"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {pendingImport && (
        <div
          role="alertdialog"
          aria-label={t.backupRestoreTitle}
          className="border-s-2 border-amber-500/70 ps-4 py-2 space-y-2.5 animate-fade-in"
        >
          <p className="text-xs leading-relaxed text-[var(--app-text)] break-words">
            <strong className="break-all">{pendingImport.fileName}</strong> ({pendingImport.summary}
            )
          </p>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => onPendingImportChange(null)}
              className="text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40"
            >
              {t.cancelButton}
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleConfirmImport()}
              className="app-accent-bg rounded-lg px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40"
              style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
            >
              {isImporting ? t.restoringButton : t.overwriteAndRestore}
            </button>
          </div>
        </div>
      )}

      {/* Card 1: JSON Backup & Restore */}
      <section
        aria-label={t.backupRestoreTitle}
        data-setting-id="data-export-import"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
              {t.backupRestoreTitle}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
              {t.backupRestoreDesc}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              aria-label={t.restoreButton}
              className="hidden"
            />
            <button
              type="button"
              data-testid="data-universal-import-btn"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow disabled:opacity-40 transition whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
              <span>{isImporting ? t.restoringButton : t.restoreButton}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          <button
            type="button"
            disabled={isExportingBackup}
            data-testid="download-backup-link"
            onClick={() => void handleDownloadJsonBackup()}
            className="app-accent-bg inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40"
            style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
          >
            {backupDownloaded ? (
              <Check className="h-3.5 w-3.5" />
            ) : isExportingBackup ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{t.downloadBackupButton} (JSON)</span>
          </button>
        </div>
      </section>

      {/* Card 2: User-Chosen Backup Folder Sync & 15-Day Snapshots */}
      <section
        aria-label={t.cloudSyncSectionTitle}
        data-setting-id="data-cloud"
        className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5 space-y-5"
      >
        <CloudSyncCard
          oneDriveStatus={oneDriveStatus}
          isOneDriveBusy={isOneDriveBusy}
          formatTimestamp={formatTimestamp}
          onConnectOrSync={() => void handleOneDriveSyncNow()}
          onRestore={() => void handleOneDriveRestore()}
          onPickFolder={() => void handleOneDrivePickFolder()}
          onOpenFolder={() => {
            setImportError(null);
            void api.openOneDriveFolder(oneDriveStatus?.folderPath).catch((err) => {
              const errMsg = localizeErrorMessage(err, t.operationFailedToast, lang, t);
              if (isMountedRef.current) setImportError(errMsg);
              onNotifyCloudSync?.({
                title: t.onedriveOpenFolderButton,
                body: errMsg,
                variant: 'error',
              });
            });
          }}
          onToggleAutoSync={() => void handleOneDriveToggleAutoSync()}
          onDisconnect={() => void handleOneDriveDisconnect()}
        />

        {cloudSnapshots.length > 0 && (
          <div
            className="border-t border-[var(--app-border)] pt-4 space-y-2.5"
            data-testid="data-snapshot-history"
          >
            <div className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)]">
                {t.dataSnapshotHistoryTitle} ({cloudSnapshots.length})
              </p>
            </div>
            <div className="max-h-48 divide-y divide-[var(--app-border)] overflow-y-auto border-y border-[var(--app-border)]">
              {cloudSnapshots.map((snap) => (
                <div
                  key={snap.fileName}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono-tabular font-medium text-[var(--app-text)] truncate">
                      {snap.fileName}
                    </p>
                    <p className="font-mono-tabular text-[10.5px] text-[var(--app-text-muted)]">
                      {formatTimestamp(snap.mtimeIso)} · {snap.todoCount} {t.tasksTitle} ·{' '}
                      {formatBytes(snap.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={restoringFileName !== null || isOneDriveBusy || isImporting}
                    onClick={() => void handleRestoreSpecificSnapshot(snap.fileName)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>
                      {restoringFileName === snap.fileName
                        ? t.restoringButton
                        : t.restoreItemButton}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Card 3: Reset All Settings Only (Non-Destructive, Preserves All Tasks/Categories/Trash) */}
      {onResetSettingsOnly && (
        <section
          aria-label={t.resetSettingsOnlyTitle}
          data-setting-id="data-reset-settings"
          data-testid="data-reset-settings-card"
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-3.5 w-3.5 text-[var(--app-accent-text)] shrink-0" />
                <h3 className="text-sm font-semibold text-[var(--app-text)]">
                  {t.resetSettingsOnlyTitle}
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
                {t.resetSettingsOnlyDesc}
              </p>
            </div>
            <button
              type="button"
              data-testid="reset-settings-only-open-btn"
              disabled={isResettingSettings || isResettingData || isImporting}
              onClick={() => setConfirmResetSettingsOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
              <span>{t.resetSettingsOnlyButton}</span>
            </button>
          </div>

          <ConfirmDialog
            open={confirmResetSettingsOpen}
            title={t.resetSettingsOnlyTitle}
            description={t.resetSettingsOnlyConfirmDesc}
            confirmLabel={t.resetSettingsOnlyConfirmButton}
            busy={isResettingSettings}
            busyLabel={t.restoringButton}
            tone="neutral"
            icon="reset"
            dialogTestId="reset-settings-only-confirm-dialog"
            confirmTestId="reset-settings-only-confirm-btn"
            onConfirm={async () => {
              if (resetSettingsInFlightRef.current || isResettingSettings) return;
              resetSettingsInFlightRef.current = true;
              setIsResettingSettings(true);
              setImportError(null);
              try {
                await onResetSettingsOnly();
                if (isMountedRef.current) {
                  setConfirmResetSettingsOpen(false);
                  const refreshed = await api.getOneDriveStatus().catch(() => null);
                  if (isMountedRef.current && refreshed) {
                    onOneDriveStatusChange(refreshed);
                  }
                }
              } catch (err) {
                if (isMountedRef.current) {
                  setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
                }
              } finally {
                resetSettingsInFlightRef.current = false;
                if (isMountedRef.current) setIsResettingSettings(false);
              }
            }}
            onCancel={() => setConfirmResetSettingsOpen(false)}
          />
        </section>
      )}

      {/* Card 4: Danger Zone (Directly Visible) */}
      {onResetAllData && (
        <section
          aria-label={t.dataDangerZoneTitle}
          data-setting-id="data-danger-zone"
          data-testid="data-danger-zone-card"
          className="rounded-xl border border-red-500/35 bg-[var(--app-surface)] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-red-600 dark:text-red-400">
              {t.dataDangerZoneTitle}
            </h3>
          </div>
          <div data-setting-id="data-reset">
            <ResetDataSection
              confirmResetOpen={confirmResetOpen}
              resetIncludeSettings={resetIncludeSettings}
              isResettingData={isResettingData}
              isImporting={isImporting}
              onOpenConfirm={() => setConfirmResetOpen(true)}
              onCancelConfirm={() => {
                setConfirmResetOpen(false);
                setResetIncludeSettings(false);
              }}
              onToggleIncludeSettings={setResetIncludeSettings}
              onConfirmReset={() => {
                void (async () => {
                  if (resetDataInFlightRef.current || isResettingData) return;
                  resetDataInFlightRef.current = true;
                  setIsResettingData(true);
                  setImportError(null);
                  try {
                    await onResetAllData(resetIncludeSettings);
                    if (isMountedRef.current) {
                      setConfirmResetOpen(false);
                      setResetIncludeSettings(false);
                      const refreshed = await api.getOneDriveStatus().catch(() => null);
                      if (isMountedRef.current && refreshed) {
                        onOneDriveStatusChange(refreshed);
                      }
                    }
                  } catch (err) {
                    if (isMountedRef.current) {
                      setImportError(localizeErrorMessage(err, t.operationFailedToast, lang, t));
                    }
                  } finally {
                    resetDataInFlightRef.current = false;
                    if (isMountedRef.current) setIsResettingData(false);
                  }
                })();
              }}
            />
          </div>
        </section>
      )}
    </section>
  );
});
