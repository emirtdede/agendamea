import {
  ArrowLeft,
  Bell,
  Cloud,
  Globe,
  Keyboard,
  Lock,
  Monitor,
  Palette,
  Search,
  Settings,
  Shapes,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { LegalDocId } from '../i18n/translations';
import { usePreferencesSelector } from '../store/preferencesStore';
import { useUpdaterSelector } from '../store/updaterStore';
import { useWorkspaceSnapshotSelector } from '../store/workspaceSnapshotStore';
import type { OneDriveStatus, SettingsTabId } from '../types';
import { getCachedDateTimeFormatter } from '../utils/intlCache';
import { matchesLocaleQuery } from '../utils/todoLogic';
import { LegalDocumentView } from './LegalDocumentView';
import type { PendingImportState } from './settings/DataBackupSettingsTab';
import {
  type SettingsNavigationSignal,
  type SettingsRuntimeActions,
  SettingsTabOutlet,
} from './settings/SettingsTabOutlet';
import { SETTINGS_SEARCH_INDEX, type SettingsSearchEntry } from './settings/settingsSearchIndex';

interface SettingsModalProps {
  onClose: () => void;
  initialTab?: SettingsTabId;
  onOpenWelcomeGuide?: () => void;
  actions: SettingsRuntimeActions;
  isClosing?: boolean;
}

interface NavItemDef {
  id: SettingsTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  hasDot?: boolean;
}

interface CanonicalTabTarget {
  tab: SettingsTabId;
  scrollTarget?: string;
  expandSectionId?: string;
}

export function resolveCanonicalSettingsTab(tab: SettingsTabId): CanonicalTabTarget {
  return { tab };
}

export function SettingsModal({
  onClose,
  initialTab = 'appearance',
  onOpenWelcomeGuide,
  actions,
  isClosing = false,
}: SettingsModalProps) {
  const { t, meta, legalDocs } = useI18n();
  const showMenuCounts = usePreferencesSelector((s) => s.showMenuCounts);
  const trashCount = useWorkspaceSnapshotSelector(
    (s) => s.trashedTodos.length + s.trashedCategories.length,
    Object.is,
  );
  const hasAppUpdate = useUpdaterSelector(
    (s) => s.updateState.status === 'available' || s.updateState.status === 'downloaded',
    Object.is,
  );

  const navSeqRef = useRef(1);
  const initialCanonical = resolveCanonicalSettingsTab(initialTab);

  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialCanonical.tab);
  const [navSignal, setNavSignal] = useState<SettingsNavigationSignal | null>(() =>
    initialCanonical.expandSectionId
      ? { expandSectionId: initialCanonical.expandSectionId, seq: 1 }
      : null,
  );
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocId | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(null);
  const [oneDriveStatus, setOneDriveStatus] = useState<OneDriveStatus | null>(null);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [pendingScrollTarget, setPendingScrollTarget] = useState<{
    id: string;
    seq: number;
  } | null>(() =>
    initialCanonical.scrollTarget ? { id: initialCanonical.scrollTarget, seq: 1 } : null,
  );
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 960px)').matches;
  });

  const contentScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 960px)');
    setIsDesktopViewport(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const resolved = resolveCanonicalSettingsTab(initialTab);
    navSeqRef.current += 1;
    const seq = navSeqRef.current;
    setActiveTab(resolved.tab);
    setActiveLegalDoc(null);
    setNavSignal(
      resolved.expandSectionId ? { expandSectionId: resolved.expandSectionId, seq } : null,
    );
    setPendingScrollTarget(resolved.scrollTarget ? { id: resolved.scrollTarget, seq } : null);
  }, [initialTab]);

  useEffect(() => {
    if (activeTab !== 'data' && activeTab !== 'about') return;
    let active = true;
    void api
      .getOneDriveStatus()
      .then((status) => {
        if (active) setOneDriveStatus(status);
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }
      if (e.key === 'Escape') {
        if (isImporting) return;
        if (settingsSearch) {
          setSettingsSearch('');
        } else if (activeLegalDoc) {
          setActiveLegalDoc(null);
        } else if (pendingImport) {
          setPendingImport(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, activeLegalDoc, pendingImport, isImporting, settingsSearch]);

  useEffect(() => {
    if (!pendingScrollTarget) return;
    const targetId = pendingScrollTarget.id;
    let highlightTimer: number | null = null;
    let retryTimer: number | null = null;
    let rafId: number | null = null;

    const tryFocusTarget = (): boolean => {
      const container = contentScrollRef.current;
      const el = container?.querySelector<HTMLElement>(`[data-setting-id="${targetId}"]`);
      if (!el) return false;
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      el.classList.remove('ag-setting-highlight');
      void el.offsetWidth;
      el.classList.add('ag-setting-highlight');
      highlightTimer = window.setTimeout(() => {
        el.classList.remove('ag-setting-highlight');
        highlightTimer = null;
      }, 2000);
      return true;
    };

    const timer = window.setTimeout(() => {
      if (tryFocusTarget()) {
        setPendingScrollTarget(null);
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        retryTimer = window.setTimeout(() => {
          tryFocusTarget();
          setPendingScrollTarget(null);
        }, 100);
      });
    }, 60);

    return () => {
      window.clearTimeout(timer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (highlightTimer !== null) window.clearTimeout(highlightTimer);
    };
  }, [pendingScrollTarget]);

  useEffect(() => {
    if (activeLegalDoc && contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
  }, [activeLegalDoc]);

  const handleSelectTab = useCallback((nextTab: SettingsTabId) => {
    const resolved = resolveCanonicalSettingsTab(nextTab);
    setActiveTab(resolved.tab);
    setActiveLegalDoc(null);
    setNavSignal(null);
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
  }, []);

  const safeClose = useCallback(() => {
    if (isImporting) return;
    onClose();
  }, [isImporting, onClose]);

  const formatTimestamp = useCallback(
    (iso: string | null) => {
      if (!iso) return '';
      try {
        return getCachedDateTimeFormatter(meta.intlLocale, 'settings-timestamp', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(iso));
      } catch {
        return iso;
      }
    },
    [meta.intlLocale],
  );

  const navGroups = useMemo<Array<{ groupTitle: string; items: NavItemDef[] }>>(
    () => [
      {
        groupTitle: t.settingsNavGroupPersonalization,
        items: [
          { id: 'appearance', label: t.settingsTabAppearance, icon: Palette },
          { id: 'appIcon', label: t.settingsTabAppIcon, icon: Shapes },
          { id: 'accessibility', label: t.accessibilitySectionTitle, icon: ZoomIn },
        ],
      },
      {
        groupTitle: t.settingsNavGroupWorkspace,
        items: [
          { id: 'general', label: t.settingsTabGeneral, icon: SlidersHorizontal },
          { id: 'language', label: t.settingsTabLanguage, icon: Globe },
          { id: 'notifications', label: t.settingsTabNotifications, icon: Bell },
          { id: 'shortcuts', label: t.keyboardShortcutsTitle, icon: Keyboard },
        ],
      },
      {
        groupTitle: t.settingsNavGroupSecurityData,
        items: [
          { id: 'security', label: t.settingsTabSecurity, icon: Lock },
          { id: 'data', label: t.dataAndBackupTitle, icon: Cloud },
          {
            id: 'trash',
            label: t.tabTrash,
            icon: Trash2,
            badge: showMenuCounts && trashCount > 0 ? trashCount : undefined,
          },
        ],
      },
      {
        groupTitle: t.settingsNavGroupSystem,
        items: [
          {
            id: 'system',
            label: t.settingsTabSystem,
            icon: Monitor,
            hasDot: hasAppUpdate,
          },
          {
            id: 'about',
            label: t.settingsTabAbout,
            icon: Shield,
          },
        ],
      },
    ],
    [
      t.settingsNavGroupPersonalization,
      t.settingsTabAppearance,
      t.settingsTabAppIcon,
      t.accessibilitySectionTitle,
      t.settingsNavGroupWorkspace,
      t.settingsTabGeneral,
      t.settingsTabLanguage,
      t.settingsTabNotifications,
      t.keyboardShortcutsTitle,
      t.settingsNavGroupSecurityData,
      t.settingsTabSecurity,
      t.dataAndBackupTitle,
      t.tabTrash,
      t.settingsNavGroupSystem,
      t.settingsTabSystem,
      t.settingsTabAbout,
      showMenuCounts,
      trashCount,
      hasAppUpdate,
    ],
  );

  const navItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);

  const tabLabelById = useMemo(
    () => new Map(navItems.map((item) => [item.id, item.label])),
    [navItems],
  );

  const searchResults = useMemo(() => {
    const q = settingsSearch.trim();
    if (!q) return [];
    return SETTINGS_SEARCH_INDEX.filter((entry) => {
      const label = String(t[entry.labelKey] ?? '');
      const tabName = tabLabelById.get(entry.tab) ?? '';
      if (
        matchesLocaleQuery(label, q) ||
        matchesLocaleQuery(tabName, q) ||
        matchesLocaleQuery(entry.keywords, q)
      ) {
        return true;
      }
      if (entry.descKeys) {
        return entry.descKeys.some((dk) => matchesLocaleQuery(String(t[dk] ?? ''), q));
      }
      return false;
    }).slice(0, 8);
  }, [settingsSearch, t, tabLabelById]);

  const handleSelectSearchResult = (entry: SettingsSearchEntry) => {
    navSeqRef.current += 1;
    const seq = navSeqRef.current;
    setActiveTab(entry.tab);
    setActiveLegalDoc(null);
    setSettingsSearch('');
    setNavSignal({
      expandSectionId: entry.expandSectionId,
      revealSettingId: entry.settingId,
      seq,
    });
    setPendingScrollTarget({ id: entry.settingId, seq });
  };

  const handleTabListKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const idx = navItems.findIndex((item) => item.id === activeTab);
    if (idx < 0) return;
    let nextIdx = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % navItems.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + navItems.length) % navItems.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = navItems.length - 1;
    }
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = navItems[nextIdx];
      if (target) {
        handleSelectTab(target.id);
        tabButtonRefs.current[target.id]?.focus();
      }
    }
  };

  const activeNavMeta = navItems.find((item) => item.id === activeTab) ?? navItems[0];
  const ActiveTabIcon = activeNavMeta?.icon ?? Palette;
  const isWideTab = activeTab === 'about' || activeTab === 'shortcuts';

  const renderSearchBox = () => (
    <div className="relative">
      <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-text-muted)]" />
      <input
        ref={searchInputRef}
        type="text"
        data-testid="settings-deep-search-input"
        value={settingsSearch}
        onChange={(e) => setSettingsSearch(e.target.value)}
        placeholder={t.settingsSearchPlaceholder}
        aria-label={t.settingsSearchPlaceholder}
        className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] py-1.5 ps-8 pe-7 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:border-[var(--app-accent)] focus:outline-none"
      />
      {settingsSearch && (
        <button
          type="button"
          onClick={() => setSettingsSearch('')}
          aria-label={t.clearSearch}
          className="absolute end-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--app-text-muted)] ag-hover-crisp"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );

  const renderSearchResults = () => (
    <div
      data-testid="settings-search-results"
      className="space-y-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1.5"
    >
      {searchResults.length === 0 ? (
        <p className="px-2 py-2 text-xs text-[var(--app-text-muted)]">
          {t.settingsSearchNoResults}
        </p>
      ) : (
        searchResults.map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-testid={`settings-search-hit-${entry.id}`}
            onClick={() => handleSelectSearchResult(entry)}
            className="flex w-full flex-col items-start rounded-md px-2.5 py-1.5 text-start ag-hover-crisp transition-colors"
          >
            <span className="text-xs font-medium text-[var(--app-text)]">
              {String(t[entry.labelKey] ?? '')}
            </span>
            <span className="text-[10.5px] text-[var(--app-text-muted)]">
              {tabLabelById.get(entry.tab)}
            </span>
          </button>
        ))
      )}
    </div>
  );

  return (
    <div
      data-testid="settings-popup-overlay"
      className={`fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 ${
        isClosing ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
      }`}
    >
      {/* Dimmed Blurred Backdrop */}
      <button
        type="button"
        aria-label={t.closeMenu}
        onClick={safeClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[3px] cursor-default"
      />

      {/* Centered Settings Popup Dialog */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-page-title"
        data-testid="settings-page"
        data-modal-surface="true"
        className={`relative z-10 flex h-[min(820px,calc(100vh-28px))] w-full max-w-[1060px] flex-col lg:flex-row overflow-hidden rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg)] shadow-2xl ${
          isClosing ? 'animate-modal-out' : 'animate-modal-pop'
        }`}
      >
        {isDesktopViewport ? (
          /* Left Navigation Rail inside Popup (>= 960px) */
          <aside
            aria-label={t.settings}
            data-gradient-feathered="left"
            className="flex w-[236px] shrink-0 flex-col border-e border-[var(--app-border)] bg-[var(--app-surface)] select-none"
          >
            <div className="flex h-13 shrink-0 items-center gap-2.5 border-b border-[var(--app-border)] px-4">
              <Settings className="h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />
              <h1
                id="settings-page-title"
                className="font-display text-[14.5px] font-bold tracking-tight text-[var(--app-text)] truncate"
              >
                {t.settings}
              </h1>
            </div>

            <div className="px-3 pt-3 pb-1">{renderSearchBox()}</div>

            {settingsSearch.trim().length > 0 ? (
              <div className="flex-1 overflow-y-auto px-3 py-2">{renderSearchResults()}</div>
            ) : (
              <nav aria-label={t.settings} className="flex-1 overflow-y-auto px-3 py-2.5">
                <div
                  role="tablist"
                  aria-orientation="vertical"
                  aria-label={t.settings}
                  onKeyDown={handleTabListKeyDown}
                  className="space-y-3.5"
                >
                  {navGroups.map((group, groupIdx) => (
                    <div key={group.groupTitle} className="space-y-0.5">
                      <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--app-text-muted)]">
                        {group.groupTitle}
                      </p>
                      {group.items.map(({ id, label, icon: Icon, badge, hasDot }) => {
                        const active = activeTab === id && !activeLegalDoc;
                        return (
                          <button
                            key={id}
                            ref={(el) => {
                              tabButtonRefs.current[id] = el;
                            }}
                            type="button"
                            role="tab"
                            id={`settings-tab-${id}`}
                            aria-controls={`settings-tabpanel-${id}`}
                            data-testid={`settings-tab-${id}`}
                            aria-selected={active}
                            tabIndex={active ? 0 : -1}
                            onClick={() => handleSelectTab(id)}
                            className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-[7px] text-start text-[13px] transition-colors ${
                              active
                                ? 'bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                                : 'font-medium text-[var(--app-text-muted)] ag-nav-item'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  active
                                    ? 'text-[var(--app-accent-text)]'
                                    : 'text-[var(--app-text-muted)] group-hover:text-[var(--app-text)]'
                                }`}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                            {badge !== undefined && (
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono-tabular text-[11px] shrink-0 ${
                                  active
                                    ? 'bg-[var(--app-surface)] text-[var(--app-accent-text)] font-semibold'
                                    : 'bg-[var(--app-surface-muted)] text-[var(--app-text-muted)]'
                                }`}
                              >
                                {badge}
                              </span>
                            )}
                            {hasDot && (
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: 'var(--app-accent)' }}
                              />
                            )}
                          </button>
                        );
                      })}

                      {groupIdx === navGroups.length - 1 && onOpenWelcomeGuide && (
                        <button
                          type="button"
                          data-testid="settings-sidebar-welcome-guide"
                          onClick={onOpenWelcomeGuide}
                          className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-start text-[13px] font-medium text-[var(--app-text-muted)] ag-nav-item transition-colors"
                        >
                          <Sparkles className="h-4 w-4 shrink-0 text-[var(--app-text-muted)] group-hover:text-[var(--app-accent-text)] transition-colors" />
                          <span className="truncate">{t.welcomeReplayButton}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </nav>
            )}

            <div className="border-t border-[var(--app-border)] px-3 py-2.5">
              <button
                type="button"
                data-testid="settings-back-button"
                disabled={isImporting}
                onClick={safeClose}
                className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" />
                <span className="truncate">{t.settingsBackToTasks}</span>
              </button>
            </div>
          </aside>
        ) : (
          /* Compact Responsive Top Strip inside Popup (< 960px) */
          <div
            data-gradient-transparent="true"
            className="shrink-0 border-b border-[var(--app-border)] bg-[var(--app-surface)] select-none"
          >
            <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
              <div className="flex items-center gap-2 min-w-0">
                <Settings className="h-4 w-4 shrink-0 text-[var(--app-accent-text)]" />
                <h1
                  id="settings-page-title"
                  className="font-display text-sm font-bold tracking-tight text-[var(--app-text)] truncate"
                >
                  {t.settings}
                </h1>
              </div>
              <button
                type="button"
                data-testid="settings-close-button-compact"
                disabled={isImporting}
                onClick={safeClose}
                aria-label={t.closeMenu}
                className="flex h-8 w-8 items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-4 pb-2.5">{renderSearchBox()}</div>

            {settingsSearch.trim().length > 0 ? (
              <div className="px-4 pb-3">{renderSearchResults()}</div>
            ) : (
              <div
                role="tablist"
                aria-orientation="horizontal"
                aria-label={t.settings}
                onKeyDown={handleTabListKeyDown}
                className="flex flex-nowrap items-center gap-1.5 overflow-x-auto px-4 pb-3"
              >
                {navItems.map(({ id, label, icon: Icon, badge, hasDot }) => {
                  const active = activeTab === id && !activeLegalDoc;
                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        tabButtonRefs.current[id] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`settings-tab-${id}`}
                      aria-controls={`settings-tabpanel-${id}`}
                      data-testid={`settings-compact-tab-${id}`}
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      onClick={() => handleSelectTab(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                          : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? 'text-[var(--app-accent-text)]' : 'text-[var(--app-text-muted)]'
                        }`}
                      />
                      <span>{label}</span>
                      {badge !== undefined && (
                        <span className="font-mono-tabular text-[10.5px] opacity-80">{badge}</span>
                      )}
                      {hasDot && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--app-accent)' }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Right Scrollable Content Pane */}
        <div
          data-gradient-transparent="true"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--app-bg)]"
        >
          <header
            data-gradient-transparent="true"
            className="hidden lg:flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] px-6 select-none"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {activeLegalDoc ? (
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveLegalDoc(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-muted)] ag-hover-crisp shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{t.backToSettingsButton}</span>
                  </button>
                  <span aria-hidden="true" className="text-xs text-[var(--app-border-strong)]">
                    /
                  </span>
                  <span className="truncate font-display text-[13.5px] font-semibold text-[var(--app-text)]">
                    {legalDocs[activeLegalDoc].title}
                  </span>
                </div>
              ) : (
                <>
                  <ActiveTabIcon className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
                  <h2 className="font-display text-[14.5px] font-bold tracking-tight text-[var(--app-text)] truncate">
                    {activeNavMeta?.label}
                  </h2>
                  <span className="hidden xl:inline text-xs text-[var(--app-text-muted)] truncate">
                    · {t.instantSaveBadge}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              data-testid="settings-close-button"
              disabled={isImporting}
              onClick={safeClose}
              aria-label={t.closeMenu}
              title={t.closeMenu}
              className="flex h-8 w-8 items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp disabled:opacity-40 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div
            ref={contentScrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 py-5 sm:py-6"
          >
            <div className={`mx-auto w-full ${isWideTab ? 'max-w-[780px]' : 'max-w-[700px]'}`}>
              {activeLegalDoc ? (
                <LegalDocumentView docId={activeLegalDoc} onBack={() => setActiveLegalDoc(null)} />
              ) : (
                <div
                  role="tabpanel"
                  id={`settings-tabpanel-${activeTab}`}
                  aria-labelledby={`settings-tab-${activeTab}`}
                >
                  <SettingsTabOutlet
                    activeTab={activeTab}
                    navSignal={navSignal}
                    oneDriveStatus={oneDriveStatus}
                    onOneDriveStatusChange={setOneDriveStatus}
                    isImporting={isImporting}
                    onImportingChange={setIsImporting}
                    pendingImport={pendingImport}
                    onPendingImportChange={setPendingImport}
                    formatTimestamp={formatTimestamp}
                    onOpenLegalDoc={(doc) => {
                      setActiveTab('about');
                      setActiveLegalDoc(doc);
                      if (contentScrollRef.current) {
                        contentScrollRef.current.scrollTop = 0;
                      }
                    }}
                    onOpenWelcomeGuide={onOpenWelcomeGuide}
                    actions={actions}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
