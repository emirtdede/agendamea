import { Check, Cloud, FolderOpen, RefreshCw, Upload } from 'lucide-react';
import React, { useState } from 'react';
import { useI18n } from '../../../i18n/I18nContext';
import type { OneDriveStatus } from '../../../types';
import { ConfirmDialog } from '../../ConfirmDialog';
import { ToggleSwitch } from '../../ToggleSwitch';

interface CloudSyncCardProps {
  oneDriveStatus: OneDriveStatus | null;
  isOneDriveBusy: boolean;
  formatTimestamp: (iso: string | null) => string;
  onConnectOrSync: () => void;
  onRestore: () => void;
  onPickFolder: () => void;
  onOpenFolder: () => void;
  onToggleAutoSync: () => void;
  onDisconnect: () => void;
}

export const CloudSyncCard = React.memo(function CloudSyncCard({
  oneDriveStatus,
  isOneDriveBusy,
  formatTimestamp,
  onConnectOrSync,
  onRestore,
  onPickFolder,
  onOpenFolder,
  onToggleAutoSync,
  onDisconnect,
}: CloudSyncCardProps) {
  const { meta, t } = useI18n();
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);

  return (
    <div data-testid="onedrive-sync-card" className="space-y-4">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="h-3.5 w-3.5 text-[var(--app-text-muted)] shrink-0" />
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-text-muted)] truncate">
              {t.cloudSyncSectionTitle}
            </h3>
          </div>
          {oneDriveStatus?.connected && (
            <div className="flex items-center gap-3 shrink-0">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-text)] whitespace-nowrap">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                <span>{t.enabledBadge}</span>
              </span>
              <button
                type="button"
                disabled={isOneDriveBusy}
                onClick={() => setConfirmDisconnectOpen(true)}
                className="text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                {t.onedriveDisconnectButton}
              </button>
              <ConfirmDialog
                open={confirmDisconnectOpen}
                title={t.onedriveDisconnectButton}
                description={t.cloudSyncSectionDesc}
                confirmLabel={t.onedriveDisconnectButton}
                tone="danger"
                icon="danger"
                dialogTestId="cloud-disconnect-confirm-dialog"
                onConfirm={() => {
                  setConfirmDisconnectOpen(false);
                  onDisconnect();
                }}
                onCancel={() => setConfirmDisconnectOpen(false)}
              />
            </div>
          )}
        </div>
        <p className="text-xs leading-relaxed text-[var(--app-text-muted)]">
          {t.cloudSyncSectionDesc}
        </p>
      </div>

      {oneDriveStatus?.folderPath && (
        <div className="space-y-0.5 border-s-2 border-[var(--app-border-strong)] ps-3 py-0.5">
          <p
            data-testid="onedrive-folder-path"
            className="truncate font-mono-tabular text-[11px] text-[var(--app-text)]"
            title={oneDriveStatus.folderPath}
          >
            {oneDriveStatus.folderPath}
          </p>
          {oneDriveStatus.lastSyncedAt && (
            <p className="font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
              {t.onedriveLastSyncedPrefix}: {formatTimestamp(oneDriveStatus.lastSyncedAt)}
              {oneDriveStatus.hasRemoteBackup && typeof oneDriveStatus.remoteTodoCount === 'number'
                ? ` · ${oneDriveStatus.remoteTodoCount} ${t.tasksTitle.toLocaleLowerCase(meta.intlLocale)}`
                : ''}
            </p>
          )}
        </div>
      )}

      <div
        data-testid="cloud-sync-actions-grid"
        className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-0.5"
      >
        <button
          type="button"
          disabled={isOneDriveBusy}
          title={oneDriveStatus?.connected ? t.onedriveSyncNowButton : t.cloudPickFolderButton}
          onClick={oneDriveStatus?.connected ? onConnectOrSync : onPickFolder}
          className="app-accent-bg inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
          style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
        >
          <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isOneDriveBusy ? 'animate-spin' : ''}`} />
          <span>
            {oneDriveStatus?.connected ? t.onedriveSyncNowButton : t.cloudPickFolderButton}
          </span>
        </button>

        {oneDriveStatus?.connected && (
          <button
            type="button"
            data-testid="onedrive-pick-folder-btn"
            disabled={isOneDriveBusy}
            title={t.cloudPickFolderButton}
            onClick={onPickFolder}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
            <span>{t.cloudPickFolderButton}</span>
          </button>
        )}

        <button
          type="button"
          disabled={isOneDriveBusy || !oneDriveStatus?.hasRemoteBackup}
          title={t.onedriveRestoreButton}
          onClick={onRestore}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span>{t.onedriveRestoreButton}</span>
        </button>

        {oneDriveStatus?.folderPath && (
          <button
            type="button"
            title={t.onedriveOpenFolderButton}
            onClick={onOpenFolder}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp transition-colors whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
            <span>{t.onedriveOpenFolderButton}</span>
          </button>
        )}
      </div>

      {oneDriveStatus?.connected && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--app-border)] pt-3">
          <span className="text-xs font-medium text-[var(--app-text)]">
            {t.onedriveAutoSyncTitle}
          </span>
          <ToggleSwitch
            checked={oneDriveStatus.autoSync}
            onChange={() => onToggleAutoSync()}
            disabled={isOneDriveBusy}
            label={t.onedriveAutoSyncTitle}
            testId="cloud-auto-sync-toggle"
          />
        </div>
      )}
    </div>
  );
});
