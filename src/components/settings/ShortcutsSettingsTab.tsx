import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  Keyboard,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ShortcutsScopeFilter } from '../../i18n/core/aboutAndShortcutsCopy';
import { useI18n } from '../../i18n/I18nContext';
import {
  CHORD_SHORTCUTS,
  type ChordActionId,
  type CustomShortcutsMap,
  DEFAULT_CUSTOM_SHORTCUTS,
  DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT,
  detectShortcutConflicts,
  eventToShortcutString,
  formatShortcutDisplay,
  matchesShortcutEvent,
  type ShortcutActionId,
  type ShortcutScope,
  splitShortcutTokens,
} from '../../utils/shortcuts';
import { matchesLocaleQuery } from '../../utils/todoLogic';
import { ConfirmDialog } from '../ConfirmDialog';
import { SelectField } from '../SelectField';
import { ShortcutRecorder } from '../ShortcutRecorder';
import { ToggleSwitch } from '../ToggleSwitch';

interface ShortcutsSettingsTabProps {
  globalQuickAddShortcut: boolean;
  globalQuickAddShortcutKey: string;
  quickAddRegistered: boolean;
  globalShortcutsEnabled: boolean;
  chordNavigationEnabled: boolean;
  customShortcuts: CustomShortcutsMap;
  onToggleGlobalQuickAddShortcut: (enabled: boolean) => void;
  onChangeGlobalQuickAddShortcutKey: (nextKey: string) => void;
  onToggleGlobalShortcutsEnabled: (enabled: boolean) => void;
  onToggleChordNavigationEnabled: (enabled: boolean) => void;
  onChangeCustomShortcut: (action: ShortcutActionId, nextShortcut: string) => void;
  onRefreshOsStatus: () => Promise<void>;
  onAutoResolveOsShortcuts?: () => Promise<void>;
  onResetAllShortcuts: () => void;
  onExecuteShortcutAction?: (actionId: ShortcutActionId | ChordActionId) => void;
}

interface ShortcutRowItem {
  id: string;
  kind: 'configurable' | 'chord' | 'fixed';
  actionId?: ShortcutActionId | ChordActionId;
  title: string;
  desc: string;
  scope: ShortcutScope;
  tokens: string[];
  chordTokens?: string[];
  rawShortcut?: string;
}

const CONFIGURABLE_ORDER: readonly ShortcutActionId[] = [
  'commandPalette',
  'openSettings',
  'openNotifications',
  'toggleSidebar',
  'navBack',
  'navForward',
  'newTask',
  'search',
  'toggleThemeMode',
  'viewList',
  'viewKanban',
  'viewCalendar',
  'reorderUp',
  'reorderDown',
  'zoomIn',
  'zoomOut',
  'zoomReset',
  'toggleHighContrast',
];

const SCOPE_OPTIONS: readonly ShortcutScope[] = [
  'global',
  'navigation',
  'tasks',
  'view',
  'accessibility',
  'notifications',
  'settings',
  'contextual',
];

export const ShortcutsSettingsTab = React.memo(function ShortcutsSettingsTab({
  globalQuickAddShortcut,
  globalQuickAddShortcutKey,
  quickAddRegistered,
  globalShortcutsEnabled,
  chordNavigationEnabled,
  customShortcuts,
  onToggleGlobalQuickAddShortcut,
  onChangeGlobalQuickAddShortcutKey,
  onToggleGlobalShortcutsEnabled,
  onToggleChordNavigationEnabled,
  onChangeCustomShortcut,
  onRefreshOsStatus,
  onAutoResolveOsShortcuts,
  onResetAllShortcuts,
  onExecuteShortcutAction,
}: ShortcutsSettingsTabProps) {
  const { t, shortcutsCopy: copy } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<ShortcutsScopeFilter>('all');
  const [editingActionId, setEditingActionId] = useState<ShortcutActionId | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resolvingOs, setResolvingOs] = useState(false);

  // Live Key Tester state
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [testedCombo, setTestedCombo] = useState<string>('');
  const [testedMatch, setTestedMatch] = useState<{ title: string; scope: string } | null>(null);
  const chordPrefixRef = useRef(false);
  const chordTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const exportRevokeTimerRef = useRef<number | null>(null);
  const pendingExportUrlRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (exportRevokeTimerRef.current !== null) {
        window.clearTimeout(exportRevokeTimerRef.current);
        exportRevokeTimerRef.current = null;
      }
      if (pendingExportUrlRef.current !== null) {
        URL.revokeObjectURL(pendingExportUrlRef.current);
        pendingExportUrlRef.current = null;
      }
    };
  }, []);

  const isDesktopRuntime =
    typeof window !== 'undefined' && Boolean(window.agendameaWindow?.setGlobalQuickAddShortcut);

  useEffect(() => {
    if (isDesktopRuntime) {
      void onRefreshOsStatus();
    }
  }, [isDesktopRuntime, onRefreshOsStatus]);

  const allRows = useMemo<ShortcutRowItem[]>(() => {
    const titleOverrides: Partial<Record<ShortcutActionId, string>> = {
      newTask: t.shortcutNewTask,
      search: t.shortcutSearch,
      viewList: t.viewList,
      viewKanban: t.viewKanban,
      viewCalendar: t.viewCalendar,
    };

    const chordTitles: Record<ChordActionId, string> = {
      chordAll: t.allTasks,
      chordToday: t.today,
      chordImportant: t.important,
      chordCompleted: t.completed,
      chordSettings: `${t.settings} -> ${t.settingsTabAppearance}`,
      chordShortcuts: `${t.settings} -> ${t.keyboardShortcutsTitle}`,
      chordData: `${t.settings} -> ${t.dataAndBackupTitle}`,
      chordTrash: `${t.settings} -> ${t.tabTrash}`,
    };

    return [
      ...CONFIGURABLE_ORDER.map((id) => {
        const def = copy.configurableDefs[id];
        const bound = customShortcuts[id] ?? DEFAULT_CUSTOM_SHORTCUTS[id];
        return {
          id,
          kind: 'configurable' as const,
          actionId: id,
          title: titleOverrides[id] ?? def.title ?? id,
          desc: def.desc,
          scope: def.scope,
          tokens: splitShortcutTokens(bound),
          rawShortcut: bound,
        };
      }),
      ...CHORD_SHORTCUTS.map((ch) => ({
        id: ch.id,
        kind: 'chord' as const,
        actionId: ch.id,
        title: chordTitles[ch.id],
        desc: copy.chordDescs[ch.id],
        scope: ch.scope,
        tokens: [],
        chordTokens: ch.displayKeys,
      })),
      ...copy.fixedRows.map((row) => ({
        id: row.id,
        kind: 'fixed' as const,
        title: row.title,
        desc: row.desc,
        scope: row.scope,
        tokens: row.tokens,
      })),
    ];
  }, [copy, customShortcuts, t]);

  const conflictMap = useMemo(() => {
    const entries: Array<{ id: string; shortcut: string }> = (
      Object.keys(DEFAULT_CUSTOM_SHORTCUTS) as ShortcutActionId[]
    ).map((id) => ({
      id,
      shortcut: customShortcuts[id] ?? DEFAULT_CUSTOM_SHORTCUTS[id],
    }));
    if (isDesktopRuntime && globalQuickAddShortcut) {
      entries.push({ id: 'os-quick-add', shortcut: globalQuickAddShortcutKey });
    }
    return detectShortcutConflicts(entries);
  }, [customShortcuts, isDesktopRuntime, globalQuickAddShortcut, globalQuickAddShortcutKey]);

  const customizedCount = useMemo(() => {
    let count = 0;
    for (const key of Object.keys(DEFAULT_CUSTOM_SHORTCUTS) as ShortcutActionId[]) {
      if (
        (customShortcuts[key] ?? DEFAULT_CUSTOM_SHORTCUTS[key]) !== DEFAULT_CUSTOM_SHORTCUTS[key]
      ) {
        count += 1;
      }
    }
    return count;
  }, [customShortcuts]);

  const globalActiveCount = useMemo(
    () =>
      allRows.filter(
        (r) =>
          (r.kind === 'configurable' && globalShortcutsEnabled && r.tokens.length > 0) ||
          (r.kind === 'chord' && chordNavigationEnabled),
      ).length,
    [allRows, globalShortcutsEnabled, chordNavigationEnabled],
  );

  // Live Key Tester listener
  useEffect(() => {
    if (!isTestingKey) return;
    const handleTestKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        setIsTestingKey(false);
        setTestedCombo('');
        setTestedMatch(null);
        return;
      }
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      if (chordPrefixRef.current && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        const second = e.key.toUpperCase();
        chordPrefixRef.current = false;
        if (chordTimerRef.current !== null) {
          window.clearTimeout(chordTimerRef.current);
          chordTimerRef.current = null;
        }
        const matchedChord = CHORD_SHORTCUTS.find((c) => c.secondKey === second);
        setTestedCombo(`G + ${second}`);
        if (matchedChord) {
          const row = allRows.find((r) => r.id === matchedChord.id);
          setTestedMatch(row ? { title: row.title, scope: copy.scopeLabels[row.scope] } : null);
        } else {
          setTestedMatch(null);
        }
        return;
      }

      if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        chordPrefixRef.current = true;
        setTestedCombo('G + ...');
        setTestedMatch(null);
        if (chordTimerRef.current !== null) window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = window.setTimeout(() => {
          chordPrefixRef.current = false;
          chordTimerRef.current = null;
        }, 1200);
        return;
      }

      const combo = eventToShortcutString(e);
      if (!combo) return;
      setTestedCombo(formatShortcutDisplay(combo));

      const matched = allRows.find(
        (r) => r.kind === 'configurable' && r.rawShortcut && matchesShortcutEvent(e, r.rawShortcut),
      );
      if (matched) {
        setTestedMatch({ title: matched.title, scope: copy.scopeLabels[matched.scope] });
      } else {
        setTestedMatch(null);
      }
    };

    window.addEventListener('keydown', handleTestKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleTestKeyDown, true);
      if (chordTimerRef.current !== null) {
        window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
    };
  }, [isTestingKey, allRows, copy.scopeLabels]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim();
    return allRows.filter((row) => {
      if (scopeFilter !== 'all' && row.scope !== scopeFilter) return false;
      if (!q) return true;
      const keyStr = [...row.tokens, ...(row.chordTokens ?? [])].join(' ');
      return (
        matchesLocaleQuery(row.title, q) ||
        matchesLocaleQuery(row.desc, q) ||
        matchesLocaleQuery(copy.scopeLabels[row.scope], q) ||
        matchesLocaleQuery(keyStr, q)
      );
    });
  }, [allRows, scopeFilter, searchQuery, copy.scopeLabels]);

  const handleExportJson = () => {
    const payload = {
      app: 'Vellium Tasks',
      exportedAt: new Date().toISOString(),
      globalShortcutsEnabled,
      chordNavigationEnabled,
      globalQuickAddShortcut: {
        enabled: globalQuickAddShortcut,
        key: globalQuickAddShortcutKey,
      },
      shortcuts: customShortcuts,
      chords: CHORD_SHORTCUTS.map((c) => ({ id: c.id, keys: c.displayKeys.join(' ') })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    if (exportRevokeTimerRef.current !== null) {
      window.clearTimeout(exportRevokeTimerRef.current);
      exportRevokeTimerRef.current = null;
    }
    if (pendingExportUrlRef.current !== null) {
      URL.revokeObjectURL(pendingExportUrlRef.current);
      pendingExportUrlRef.current = null;
    }
    const url = URL.createObjectURL(blob);
    pendingExportUrlRef.current = url;
    const link = document.createElement('a');
    link.href = url;
    link.download = `vellium-tasks-shortcuts-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    exportRevokeTimerRef.current = window.setTimeout(() => {
      exportRevokeTimerRef.current = null;
      if (pendingExportUrlRef.current === url) {
        pendingExportUrlRef.current = null;
      }
      URL.revokeObjectURL(url);
    }, 1000);
  };

  const quickAddConflict = globalQuickAddShortcut && !quickAddRegistered;

  return (
    <div className="space-y-5 pb-4 animate-tab-enter" data-testid="shortcuts-settings-tab">
      {/* Top Title, Stats & Actions Row */}
      <div className="flex flex-col gap-3 @[480px]:flex-row @[480px]:items-start @[480px]:justify-between">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold tracking-tight text-[var(--app-text)]">
            {copy.pageTitle}
          </h2>
          <p className="text-xs text-[var(--app-text-muted)]">{copy.pageSubtitle}</p>
          <p className="font-mono-tabular text-[11px] text-[var(--app-text-muted)] pt-0.5">
            {copy.totalLabel}: <strong className="text-[var(--app-text)]">{allRows.length}</strong>{' '}
            · {copy.activeLabel}:{' '}
            <strong className="text-[var(--app-text)]">{globalActiveCount}</strong> ·{' '}
            {copy.customizedLabel}:{' '}
            <strong className="text-[var(--app-text)]">{customizedCount}</strong>
          </p>
        </div>

        <div className="flex flex-col gap-2 shrink-0 min-w-[168px]">
          <button
            type="button"
            data-testid="shortcuts-reset-btn"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
            <span>{copy.resetDefaultsLabel}</span>
          </button>
          <button
            type="button"
            data-testid="shortcuts-export-json-btn"
            onClick={handleExportJson}
            className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
            <span>{copy.exportJsonLabel}</span>
          </button>
        </div>
      </div>

      {/* 2-Column Control Strip: Toggles (Left) + Live Key Tester (Right) */}
      <div
        className="grid grid-cols-1 gap-3.5 @[600px]:grid-cols-2"
        data-setting-id="shortcuts-global"
      >
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] divide-y divide-[var(--app-border)]">
          <div className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5 text-[var(--app-accent-text)] shrink-0" />
                <p className="text-xs font-semibold text-[var(--app-text)]">
                  {copy.globalToggleTitle}
                </p>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
                {copy.globalToggleDesc}
              </p>
            </div>
            <ToggleSwitch
              checked={globalShortcutsEnabled}
              onChange={onToggleGlobalShortcutsEnabled}
              label={copy.globalToggleTitle}
              testId="shortcuts-global-enabled-toggle"
            />
          </div>

          <div className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5 text-[var(--app-accent-text)] shrink-0" />
                <p className="text-xs font-semibold text-[var(--app-text)]">
                  {copy.chordToggleTitle}
                </p>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
                {copy.chordToggleDesc}
              </p>
            </div>
            <ToggleSwitch
              checked={chordNavigationEnabled}
              onChange={onToggleChordNavigationEnabled}
              label={copy.chordToggleTitle}
              testId="shortcuts-chord-enabled-toggle"
            />
          </div>
        </div>

        <div
          data-testid="shortcuts-live-tester"
          className="flex flex-col justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Keyboard className="h-3.5 w-3.5 text-[var(--app-accent-text)] shrink-0" />
              <p className="text-xs font-semibold text-[var(--app-text)]">{copy.liveTesterTitle}</p>
            </div>
            <button
              type="button"
              data-testid="shortcuts-tester-toggle-btn"
              onClick={() => {
                if (isTestingKey) {
                  setIsTestingKey(false);
                  setTestedCombo('');
                  setTestedMatch(null);
                } else {
                  setIsTestingKey(true);
                }
              }}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors shrink-0 ${
                isTestingKey
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                  : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text)] ag-hover-card-glow'
              }`}
            >
              <Keyboard className="h-3 w-3" />
              <span>{isTestingKey ? copy.stopListeningLabel : copy.startListeningLabel}</span>
            </button>
          </div>

          <p className="text-[11px] text-[var(--app-text-muted)]">{copy.liveTesterHint}</p>

          <div
            data-testid="shortcuts-tester-output"
            className={`flex min-h-[46px] flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 font-mono-tabular text-xs transition-colors ${
              isTestingKey
                ? 'border-[var(--app-accent)] bg-[var(--app-bg)] text-[var(--app-text)]'
                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)]'
            }`}
          >
            {testedCombo ? (
              <>
                <span className="font-semibold text-[var(--app-accent-text)]">{testedCombo}</span>
                {testedMatch ? (
                  <span className="font-sans text-[11px] font-medium text-[var(--app-text)]">
                    {testedMatch.title} ·{' '}
                    <span className="text-[var(--app-text-muted)]">{testedMatch.scope}</span>
                  </span>
                ) : (
                  <span className="font-sans text-[11px] text-[var(--app-text-muted)]">
                    {copy.noBoundCommandLabel}
                  </span>
                )}
              </>
            ) : (
              <span>{isTestingKey ? copy.listeningPrompt : 'Ctrl + K · Alt + N · G A'}</span>
            )}
          </div>
        </div>
      </div>

      {/* Desktop OS Global Quick Add (Windows-wide Hotkey) */}
      {isDesktopRuntime && (
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Globe className="h-4 w-4 text-[var(--app-accent-text)] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    {t.globalQuickAddTitle.replace(/\s*\([^)]*Ctrl\+Alt\+N[^)]*\)/gi, '').trim()}
                  </p>
                  {globalQuickAddShortcut && (
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
                        quickAddConflict ? 'text-amber-500' : 'text-emerald-500'
                      }`}
                    >
                      {quickAddConflict ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>{quickAddConflict ? t.shortcutsOsBlockedBadge : t.enabledBadge}</span>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
                  {t.globalQuickAddDesc.replace(
                    /Ctrl\+Alt\+N/gi,
                    formatShortcutDisplay(
                      globalQuickAddShortcutKey || DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT,
                    ),
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <ShortcutRecorder
                value={globalQuickAddShortcutKey || DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT}
                defaultValue={DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT}
                requireModifier
                disabled={!globalQuickAddShortcut}
                onChange={onChangeGlobalQuickAddShortcutKey}
                testId="os-quick-add-recorder"
              />
              <ToggleSwitch
                checked={globalQuickAddShortcut}
                onChange={onToggleGlobalQuickAddShortcut}
                label={t.globalQuickAddTitle}
                testId="os-quick-add-toggle"
              />
            </div>
          </div>

          {quickAddConflict && onAutoResolveOsShortcuts && (
            <div className="flex items-center justify-between gap-2 border-t border-[var(--app-border)] pt-2.5 text-xs">
              <span className="text-amber-500">{t.shortcutsOsRegistrationFailed}</span>
              <button
                type="button"
                disabled={resolvingOs}
                onClick={() => {
                  void (async () => {
                    setResolvingOs(true);
                    try {
                      await onAutoResolveOsShortcuts();
                    } finally {
                      if (isMountedRef.current) {
                        setResolvingOs(false);
                      }
                    }
                  })();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-accent-text)] ag-hover-crisp"
              >
                <RefreshCw className={`h-3 w-3 ${resolvingOs ? 'animate-spin' : ''}`} />
                <span>{copy.autoResolveLabel}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search Bar & Scope Filter Pills */}
      <div className="space-y-2.5" data-setting-id="shortcuts-inapp">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-text-muted)]" />
            <input
              type="text"
              data-testid="shortcuts-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={copy.searchInputPlaceholder}
              aria-label={t.searchPlaceholder}
              className="h-9 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] ps-9 pe-8 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:border-[var(--app-accent)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearch}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] ag-hover-crisp"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <SelectField
            data-testid="shortcuts-scope-select"
            aria-label={copy.scopeFilterAria}
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as ShortcutsScopeFilter)}
            wrapperClassName="w-full @[440px]:w-44 shrink-0"
            selectClassName="h-9"
          >
            <option value="all">{copy.allScopesOption}</option>
            {SCOPE_OPTIONS.map((scope) => (
              <option key={scope} value={scope}>
                {copy.scopeLabels[scope]}
              </option>
            ))}
          </SelectField>
        </div>

        <fieldset
          className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0"
          aria-label={copy.scopeFilterAria}
        >
          {(['all', ...SCOPE_OPTIONS] as const).map((scope) => {
            const active = scopeFilter === scope;
            return (
              <button
                key={scope}
                type="button"
                data-testid={`shortcuts-scope-pill-${scope}`}
                aria-pressed={active}
                onClick={() => setScopeFilter(scope)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)] font-semibold'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] ag-hover-card-glow'
                }`}
              >
                {copy.scopeLabels[scope]}
              </button>
            );
          })}
        </fieldset>
      </div>

      {/* Responsive Interactive Shortcuts Table */}
      <div className="overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
        <table className="w-full border-collapse text-start">
          <thead>
            <tr className="border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)]">
              <th className="px-3 py-2.5 text-start font-semibold @[580px]:px-4">
                {copy.colCommand}
              </th>
              <th className="hidden px-3 py-2.5 text-start font-semibold @[580px]:table-cell @[580px]:w-[100px]">
                {copy.colScope}
              </th>
              <th className="px-2.5 py-2.5 text-start font-semibold @[580px]:w-[156px] @[580px]:px-3">
                {copy.colBinding}
              </th>
              <th className="px-3 py-2.5 text-end font-semibold @[580px]:w-[144px] @[580px]:px-4">
                {copy.colAction}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--app-border)]">
            {filteredRows.map((row) => {
              const isEditing =
                row.kind === 'configurable' &&
                editingActionId === (row.actionId as ShortcutActionId);
              const hasConflict = row.kind === 'configurable' && conflictMap.has(row.id);

              return (
                <tr key={row.id} data-testid={`shortcut-row-${row.id}`} className="align-middle">
                  <td className="px-3 py-2.5 @[580px]:px-4 @[580px]:py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-semibold text-[var(--app-text)]">{row.title}</p>
                      <span className="inline-flex text-[10.5px] font-medium text-[var(--app-accent-text)] @[580px]:hidden">
                        · {copy.scopeLabels[row.scope]}
                      </span>
                      {hasConflict && (
                        <span
                          title={t.shortcutsConflictWarning}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-amber-500 border border-amber-500/40"
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                          <span>{t.shortcutsConflictWarning}</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-text-muted)]">
                      {row.desc}
                    </p>
                  </td>

                  <td className="hidden px-3 py-3 text-[11px] font-medium text-[var(--app-accent-text)] whitespace-nowrap @[580px]:table-cell">
                    {copy.scopeLabels[row.scope]}
                  </td>

                  <td className="px-2.5 py-2.5 @[580px]:px-3 @[580px]:py-3">
                    {isEditing && row.actionId ? (
                      <ShortcutRecorder
                        value={
                          customShortcuts[row.actionId as ShortcutActionId] ??
                          DEFAULT_CUSTOM_SHORTCUTS[row.actionId as ShortcutActionId]
                        }
                        defaultValue={DEFAULT_CUSTOM_SHORTCUTS[row.actionId as ShortcutActionId]}
                        onChange={(nextKey) => {
                          onChangeCustomShortcut(row.actionId as ShortcutActionId, nextKey);
                          setEditingActionId(null);
                        }}
                        testId={`shortcut-recorder-${row.id}`}
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        {row.tokens.map((tok, i) => (
                          <React.Fragment key={`${row.id}-tok-${tok}`}>
                            {i > 0 && (
                              <span className="text-[10px] text-[var(--app-text-muted)]">+</span>
                            )}
                            <kbd className="rounded border border-[var(--app-border-strong)] bg-[var(--app-bg)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--app-text)]">
                              {tok}
                            </kbd>
                          </React.Fragment>
                        ))}
                        {row.chordTokens && (
                          <span className="inline-flex items-center gap-1">
                            {row.chordTokens.map((tok) => (
                              <kbd
                                key={`${row.id}-ch-${tok}`}
                                className="rounded border border-[var(--app-border-strong)] bg-[var(--app-bg)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--app-accent-text)]"
                              >
                                {tok}
                              </kbd>
                            ))}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-3 py-2.5 text-end whitespace-nowrap @[580px]:px-4 @[580px]:py-3">
                    {row.kind === 'fixed' ? (
                      <span className="text-[11px] text-[var(--app-text-muted)]">
                        {copy.systemFixedKeyLabel}
                      </span>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {row.actionId && onExecuteShortcutAction && (
                          <button
                            type="button"
                            data-testid={`shortcut-run-${row.id}`}
                            onClick={() => {
                              if (row.actionId) onExecuteShortcutAction(row.actionId);
                            }}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2 text-[11px] font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors"
                          >
                            <Play className="h-2.5 w-2.5 text-[var(--app-accent-text)]" />
                            <span>{copy.runLabel}</span>
                          </button>
                        )}
                        {row.kind === 'configurable' && row.actionId && (
                          <button
                            type="button"
                            data-testid={`shortcut-edit-${row.id}`}
                            onClick={() =>
                              setEditingActionId((prev) =>
                                prev === row.actionId ? null : (row.actionId as ShortcutActionId),
                              )
                            }
                            className={`inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-medium transition-colors ${
                              isEditing
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                            }`}
                          >
                            {isEditing ? copy.cancelLabel : copy.editLabel}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredRows.length === 0 && (
          <div className="py-10 text-center text-xs text-[var(--app-text-muted)]">
            {t.settingsSearchNoResults}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title={copy.resetDefaultsLabel}
        description={t.confirmResetSettingsDesc}
        confirmLabel={copy.resetDefaultsLabel}
        tone="danger"
        icon="reset"
        dialogTestId="shortcuts-reset-confirm-dialog"
        confirmTestId="shortcuts-reset-confirm-btn"
        onConfirm={() => {
          setConfirmResetOpen(false);
          setEditingActionId(null);
          onResetAllShortcuts();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
});
