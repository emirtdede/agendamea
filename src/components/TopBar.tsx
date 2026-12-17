import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Heart,
  Lock,
  PanelLeft,
  Settings,
  Trash2,
} from 'lucide-react';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useI18n } from '../i18n/I18nContext';
import { notificationStore, useNotificationSelector } from '../store/notificationStore';
import { usePreferencesSelector } from '../store/preferencesStore';
import { useWorkspaceUiSelector, workspaceUiStore } from '../store/workspaceUiStore';
import { getCachedDateTimeFormatter } from '../utils/intlCache';
import { BrandMark } from './BrandMark';
import { ConfirmDialog } from './ConfirmDialog';

export function GithubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

interface TopBarProps {
  viewTitle?: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenSettings: () => void;
  onOpenNotificationSettings: () => void;
  onOpenGithubModal: () => void;
  onOpenSponsorModal: () => void;
  onFocusTodo?: (todoId: string) => void;
  appLockEnabled?: boolean;
  onLockAppNow?: () => void;
  onNotify?: (message: string) => void;
}

export const TopBar = memo(function TopBar({
  viewTitle,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenSettings,
  onOpenNotificationSettings,
  onOpenGithubModal,
  onOpenSponsorModal,
  onFocusTodo,
  appLockEnabled = false,
  onLockAppNow,
  onNotify,
}: TopBarProps) {
  const { t, meta } = useI18n();
  const timeFormat = usePreferencesSelector((s) => s.timeFormat, Object.is);
  const [isFullscreenOrMaximized, setIsFullscreenOrMaximized] = useState(false);
  const [confirmClearInbox, setConfirmClearInbox] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right';
  }>({ left: 0, top: 44, origin: 'top-right' });

  const bellBtnRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const navState = useWorkspaceUiSelector((s) => ({
    canGoBack: s.navIndex > 0,
    canGoForward: s.navIndex < s.navHistory.length - 1,
    isNotificationsOpen: s.isNotificationsOpen,
    isSettingsOpen: s.isSettingsOpen,
  }));

  const notifState = useNotificationSelector((s) => ({
    inbox: s.inbox,
    profile: s.profile,
  }));

  const unreadCount = useMemo(
    () => notifState.inbox.reduce((acc, item) => acc + (item.read ? 0 : 1), 0),
    [notifState.inbox],
  );

  const activeProfileLabel = useMemo(() => {
    switch (notifState.profile) {
      case 'all':
        return t.notificationsProfileAll;
      case 'focus':
        return t.notificationsProfileFocus;
      case 'silent_inapp':
        return t.notificationsProfileSilent;
      case 'custom':
        return t.notificationsProfileCustom;
      default:
        return t.notificationsProfileBalanced;
    }
  }, [
    notifState.profile,
    t.notificationsProfileAll,
    t.notificationsProfileBalanced,
    t.notificationsProfileCustom,
    t.notificationsProfileFocus,
    t.notificationsProfileSilent,
  ]);

  const timeFormatter = useMemo(() => {
    try {
      return getCachedDateTimeFormatter(meta.intlLocale, `topbar-notif-time-${timeFormat}`, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: timeFormat === '12h',
      });
    } catch {
      return null;
    }
  }, [meta.intlLocale, timeFormat]);

  const updatePopoverPosition = useCallback(() => {
    const trigger = bellBtnRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const pad = 8;
    const width = Math.min(320, window.innerWidth - pad * 2);
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.left : rect.right - width;
    left = Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - width - pad));
    const top = Math.min(window.innerHeight - 160, rect.bottom + 6);
    setPopoverPos({ left, top, origin: isRtl ? 'top-left' : 'top-right' });
  }, []);

  useLayoutEffect(() => {
    if (!navState.isNotificationsOpen) return;
    updatePopoverPosition();
    const raf = window.requestAnimationFrame(updatePopoverPosition);
    return () => window.cancelAnimationFrame(raf);
  }, [navState.isNotificationsOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!navState.isNotificationsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !bellBtnRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        workspaceUiStore.setIsNotificationsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        workspaceUiStore.setIsNotificationsOpen(false);
      }
    };
    const handleResize = () => updatePopoverPosition();
    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [navState.isNotificationsOpen, updatePopoverPosition]);

  useEffect(() => {
    let active = true;
    const bridge = typeof window !== 'undefined' ? window.agendameaWindow : undefined;
    let unsubNative: (() => void) | undefined;

    if (bridge?.isMaximized) {
      Promise.resolve(bridge.isMaximized())
        .then((val) => {
          if (active) setIsFullscreenOrMaximized(Boolean(val));
        })
        .catch(() => {
          /* ignore non-electron maximize check */
        });
    }
    if (bridge?.onMaximizedChange) {
      unsubNative = bridge.onMaximizedChange((val) => {
        if (active) setIsFullscreenOrMaximized(Boolean(val));
      });
    }
    const syncFullscreen = () => {
      if (!bridge?.toggleMaximize) {
        setIsFullscreenOrMaximized(Boolean(document.fullscreenElement));
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    syncFullscreen();

    return () => {
      active = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      document.removeEventListener('fullscreenchange', syncFullscreen);
      if (typeof unsubNative === 'function') unsubNative();
    };
  }, []);

  const handleToggleNotifications = useCallback(() => {
    const next = !workspaceUiStore.getState().isNotificationsOpen;
    workspaceUiStore.setIsNotificationsOpen(next);
    if (next) {
      notificationStore.markAllInboxRead();
    }
  }, []);

  const handleMinimize = useCallback(async () => {
    const bridge = window.agendameaWindow;
    if (bridge?.minimize) {
      await bridge.minimize();
      return;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen().catch(() => {
        /* ignore fullscreen exit error */
      });
    }
    window.blur();
    onNotify?.(t.windowMinimizedToast);
  }, [onNotify, t.windowMinimizedToast]);

  const handleToggleMaximize = useCallback(async () => {
    const bridge = window.agendameaWindow;
    if (bridge?.toggleMaximize) {
      const result = await bridge.toggleMaximize();
      if (typeof result === 'boolean') {
        setIsFullscreenOrMaximized(result);
      } else {
        setIsFullscreenOrMaximized((prev) => !prev);
      }
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreenOrMaximized(false);
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreenOrMaximized(true);
      }
    } catch {
      onNotify?.(t.windowFullscreenBlockedToast);
    }
  }, [onNotify, t.windowFullscreenBlockedToast]);

  const handleClose = useCallback(async () => {
    const bridge = window.agendameaWindow;
    if (bridge?.close) {
      await bridge.close();
      return;
    }
    window.close();
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (!window.closed) {
        onNotify?.(t.windowCloseTabToast);
      }
    }, 180);
  }, [onNotify, t.windowCloseTabToast]);

  const maximizeTitle = isFullscreenOrMaximized ? t.windowRestore : t.windowMaximize;
  const notifPresence = useAnimatedPresence(navState.isNotificationsOpen, 140);

  const notifPopover =
    notifPresence.shouldRender && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            role="menu"
            aria-label={t.settingsTabNotifications}
            data-testid="window-notifications-popover"
            data-menu-origin={popoverPos.origin}
            style={{
              position: 'fixed',
              left: `${popoverPos.left}px`,
              top: `${popoverPos.top}px`,
              width: 'min(320px, calc(100vw - 16px))',
              zIndex: 110,
            }}
            className={`app-menu-surface ag-menu-panel ${
              notifPresence.isClosing
                ? 'animate-context-menu-out pointer-events-none'
                : 'animate-context-menu'
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--app-border)] px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                <span className="truncate text-xs font-semibold text-[var(--app-text)]">
                  {t.settingsTabNotifications}
                </span>
                <span className="truncate text-[11px] text-[var(--app-text-muted)]">
                  · {activeProfileLabel}
                </span>
              </div>
              {notifState.inbox.length > 0 && (
                <button
                  type="button"
                  data-testid="window-notifications-clear-btn"
                  onClick={() => {
                    workspaceUiStore.setIsNotificationsOpen(false);
                    setConfirmClearInbox(true);
                  }}
                  aria-label={t.clearDate}
                  title={t.clearDate}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-danger-glow"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-[min(18rem,calc(100vh-140px))] space-y-0.5 overflow-y-auto p-1.5">
              {notifState.inbox.length === 0 ? (
                <div
                  data-testid="window-notifications-empty"
                  className="space-y-1.5 px-4 py-6 text-center"
                >
                  <Bell className="mx-auto h-4 w-4 text-[var(--app-text-muted)] opacity-60" />
                  <p className="text-xs font-medium text-[var(--app-text)]">
                    {t.notificationsEmptyTitle}
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--app-text-muted)]">
                    {t.notificationsEmptyDesc}
                  </p>
                </div>
              ) : (
                notifState.inbox.map((item) => {
                  const timeLabel = (() => {
                    try {
                      const d = new Date(item.createdAt);
                      return timeFormatter ? timeFormatter.format(d) : '';
                    } catch {
                      return '';
                    }
                  })();
                  const isError = item.variant === 'error';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      data-testid={`window-notif-item-${item.id}`}
                      onClick={() => {
                        notificationStore.markInboxRead(item.id);
                        if (item.todoId && onFocusTodo) {
                          onFocusTodo(item.todoId);
                        }
                        workspaceUiStore.setIsNotificationsOpen(false);
                      }}
                      className={`ag-menu-item items-start py-2 ${
                        isError ? 'ag-menu-item-danger' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs font-medium ${
                              isError ? 'text-current' : 'text-[var(--app-text)]'
                            }`}
                          >
                            {item.title}
                          </span>
                          {timeLabel && (
                            <span className="shrink-0 font-mono-tabular text-[10.5px] text-[var(--app-text-muted)]">
                              {timeLabel}
                            </span>
                          )}
                        </div>
                        {item.body && (
                          <p
                            className={`line-clamp-2 text-[11px] leading-snug ${
                              isError ? 'text-current opacity-80' : 'text-[var(--app-text-muted)]'
                            }`}
                          >
                            {item.body}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-[var(--app-border)] p-1.5">
              <button
                type="button"
                role="menuitem"
                data-testid="window-notifications-settings-btn"
                onClick={() => {
                  workspaceUiStore.setIsNotificationsOpen(false);
                  onOpenNotificationSettings();
                }}
                className="ag-menu-item text-[11.5px] font-medium"
              >
                <span>{t.settings}</span>
                <Settings className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  const iconBtnCls =
    'app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <header
      data-testid="app-top-bar"
      className="app-drag-region flex h-10 w-full shrink-0 items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 select-none"
    >
      {/* Left: Bare Logo (no box, no hover) + Sidebar Toggle + Back / Forward + Context View Title */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
        <div
          className="app-no-drag flex shrink-0 items-center pe-1.5 text-[var(--app-text)]"
          title="Vellium Tasks"
          data-testid="topbar-brand-logo"
        >
          <BrandMark size={18} bare />
        </div>

        <button
          type="button"
          data-testid="topbar-sidebar-toggle"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? t.expandSidebar : t.collapseSidebar}
          title={`${sidebarCollapsed ? t.expandSidebar : t.collapseSidebar} (Ctrl+B)`}
          className={iconBtnCls}
        >
          <PanelLeft className="h-[15px] w-[15px]" />
        </button>

        <button
          type="button"
          data-testid="topbar-nav-back"
          disabled={!navState.canGoBack}
          onClick={() => workspaceUiStore.goBack()}
          aria-label={t.topBarBackLabel}
          title={`${t.topBarBackLabel} (Alt+←)`}
          className={iconBtnCls}
        >
          <ArrowLeft className="h-[15px] w-[15px] rtl:rotate-180" />
        </button>

        <button
          type="button"
          data-testid="topbar-nav-forward"
          disabled={!navState.canGoForward}
          onClick={() => workspaceUiStore.goForward()}
          aria-label={t.topBarForwardLabel}
          title={`${t.topBarForwardLabel} (Alt+→)`}
          className={iconBtnCls}
        >
          <ArrowRight className="h-[15px] w-[15px] rtl:rotate-180" />
        </button>

        {viewTitle && (
          <div className="ms-1.5 hidden min-w-0 items-center text-xs text-[var(--app-text-muted)] sm:flex">
            <span className="truncate font-medium text-[var(--app-text-muted)]">{viewTitle}</span>
          </div>
        )}
      </div>

      {/* Right: [Lock] Notifications, Settings | GitHub, Sponsor | 3 Windows Controls */}
      <div className="app-no-drag flex shrink-0 items-center gap-1">
        {appLockEnabled && onLockAppNow && (
          <button
            type="button"
            data-testid="window-lock-now-btn"
            onClick={onLockAppNow}
            aria-label={t.appLockLockNowButton}
            title={t.appLockLockNowButton}
            className={iconBtnCls}
          >
            <Lock className="h-[14px] w-[14px]" />
          </button>
        )}

        <button
          ref={bellBtnRef}
          type="button"
          data-testid="window-notifications-btn"
          aria-haspopup="menu"
          aria-expanded={navState.isNotificationsOpen}
          aria-label={t.settingsTabNotifications}
          title={`${t.settingsTabNotifications} (Alt+N)`}
          onClick={handleToggleNotifications}
          className={`relative ${iconBtnCls} ${
            navState.isNotificationsOpen ? 'text-[var(--app-text)]' : ''
          }`}
        >
          <Bell className="h-[15px] w-[15px]" />
          {unreadCount > 0 && (
            <span
              data-testid="window-notifications-unread-badge"
              className="absolute end-1 top-1 flex h-2 w-2 rounded-full bg-[var(--app-accent)] ring-2 ring-[var(--app-surface)]"
            />
          )}
        </button>

        <button
          type="button"
          data-testid="topbar-settings-btn"
          aria-pressed={navState.isSettingsOpen}
          aria-label={t.settings}
          title={`${t.settings} (Ctrl+,)`}
          onClick={onOpenSettings}
          className={`${iconBtnCls} ${navState.isSettingsOpen ? 'text-[var(--app-text)]' : ''}`}
        >
          <Settings className="h-[15px] w-[15px]" />
        </button>

        {!window.agendameaWindow?.isWindowsStore && (
          <>
            <span
              aria-hidden="true"
              className="mx-1 h-3.5 w-px shrink-0 bg-[var(--app-border-strong)]/80"
            />

            <button
              type="button"
              data-testid="topbar-github-btn"
              onClick={onOpenGithubModal}
              aria-label="GitHub"
              title="GitHub"
              className={iconBtnCls}
            >
              <GithubMark className="h-[15px] w-[15px]" />
            </button>

            <button
              type="button"
              data-testid="topbar-sponsor-btn"
              onClick={onOpenSponsorModal}
              aria-label={t.sponsor}
              title={t.sponsor}
              className="app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] transition-colors duration-120 hover:text-rose-500 dark:hover:text-rose-400"
            >
              <Heart className="h-[15px] w-[15px]" />
            </button>
          </>
        )}

        <span
          aria-hidden="true"
          className="mx-1 h-3.5 w-px shrink-0 bg-[var(--app-border-strong)]/80"
        />

        {/* 3 Windows Window Management Controls (Minimize, Maximize/Restore, Close) */}
        <fieldset
          aria-label={t.windowControlsLabel}
          className="m-0 flex items-center gap-0.5 border-0 p-0"
        >
          <button
            type="button"
            data-testid="window-minimize-btn"
            onClick={() => void handleMinimize()}
            aria-label={t.windowMinimize}
            title={t.windowMinimize}
            className="app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2 6.5H10" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            data-testid="window-maximize-btn"
            onClick={() => void handleToggleMaximize()}
            aria-label={maximizeTitle}
            title={maximizeTitle}
            aria-pressed={isFullscreenOrMaximized}
            className="app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
          >
            {isFullscreenOrMaximized ? (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path
                  d="M3.75 3.75V2.5C3.75 2.08579 4.08579 1.75 4.5 1.75H9.5C9.91421 1.75 10.25 2.08579 10.25 2.5V7.5C10.25 7.91421 9.91421 8.25 9.5 8.25H8.25"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <rect
                  x="1.75"
                  y="3.75"
                  width="6.5"
                  height="6.5"
                  rx="1"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <rect
                  x="2"
                  y="2"
                  width="8"
                  height="8"
                  rx="1"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
            )}
          </button>

          <button
            type="button"
            data-testid="window-close-btn"
            onClick={() => void handleClose()}
            aria-label={t.windowClose}
            title={t.windowClose}
            className="app-no-drag flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-danger-glow"
          >
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </fieldset>
      </div>

      {notifPopover}

      <ConfirmDialog
        open={confirmClearInbox}
        title={t.settingsTabNotifications}
        description={t.confirmClearNotificationsDesc}
        confirmLabel={t.clearDate}
        tone="danger"
        icon="trash"
        dialogTestId="window-notifications-clear-confirm"
        onConfirm={() => {
          notificationStore.clearInbox();
          setConfirmClearInbox(false);
        }}
        onCancel={() => setConfirmClearInbox(false)}
      />
    </header>
  );
});
