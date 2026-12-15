import { CheckCircle2, Inbox, Search, Star, Sun, X } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { usePreferencesSelector } from '../../store/preferencesStore';
import type { ActiveView, SmartView } from '../../types';

interface SidebarSearchHeaderProps {
  compact: boolean;
  activeView: ActiveView;
  isSettingsOpen: boolean;
  smartCounts: Record<SmartView, number>;
  searchQuery: string;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSearchChange: (value: string) => void;
  onOpenCommandPalette: () => void;
  onSelectView: (view: ActiveView) => void;
  onSmartViewContextMenu?: (e: React.MouseEvent, id: SmartView) => void;
}

export function SidebarBrandAndSearch({
  compact,
  searchQuery,
  searchInputRef,
  onSearchChange,
  onOpenCommandPalette,
}: Pick<
  SidebarSearchHeaderProps,
  'compact' | 'searchQuery' | 'searchInputRef' | 'onSearchChange' | 'onOpenCommandPalette'
>) {
  const { t } = useI18n();

  return (
    <div className={compact ? 'px-2 pt-3 pb-1' : 'px-3 pt-3 pb-1'}>
      {compact ? (
        <button
          type="button"
          data-testid="sidebar-search-trigger"
          onClick={onOpenCommandPalette}
          aria-label={t.cmdPaletteTriggerLabel}
          title={`${t.cmdPaletteTriggerLabel} (Ctrl+K)`}
          className={`mx-auto flex h-9 w-9 cursor-pointer items-center justify-center ag-hover-crisp ${
            searchQuery ? 'ag-minimal-active' : 'text-[var(--app-text-muted)]'
          }`}
        >
          <Search className="h-4 w-4" />
        </button>
      ) : (
        <div className="relative flex items-center">
          <button
            type="button"
            data-testid="sidebar-search-trigger"
            onClick={onOpenCommandPalette}
            aria-label={t.cmdPaletteTriggerLabel}
            title={`${t.cmdPaletteTriggerLabel} (Ctrl+K)`}
            className="absolute start-1.5 flex h-6 w-6 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                onSearchChange('');
              }
            }}
            aria-label={t.searchPlaceholder}
            placeholder={t.searchPlaceholder}
            className="h-8 w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] ps-8 pe-14 text-[13px] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] transition-colors focus:border-[var(--app-border-strong)] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.clearSearch}
              className="absolute end-1.5 flex h-5 w-5 cursor-pointer items-center justify-center text-[var(--app-text-muted)] ag-hover-crisp"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="sidebar-cmdk-badge"
              onClick={onOpenCommandPalette}
              aria-label={t.cmdPaletteAriaLabel}
              title={`${t.cmdPaletteTriggerLabel} (Ctrl+K)`}
              className="absolute end-2 cursor-pointer px-0.5 font-mono-tabular text-[10.5px] text-[var(--app-text-muted)] ag-hover-crisp"
            >
              Ctrl+K
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SidebarSmartViewsNav({
  compact,
  activeView,
  isSettingsOpen,
  smartCounts,
  onSelectView,
  onSmartViewContextMenu,
}: Pick<
  SidebarSearchHeaderProps,
  | 'compact'
  | 'activeView'
  | 'isSettingsOpen'
  | 'smartCounts'
  | 'onSelectView'
  | 'onSmartViewContextMenu'
>) {
  const { t } = useI18n();
  const showMenuCounts = usePreferencesSelector((s) => s.showMenuCounts);
  const smartItems: Array<{
    id: SmartView;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = useMemo(
    () => [
      { id: 'all', label: t.allTasks, Icon: Inbox },
      { id: 'today', label: t.today, Icon: Sun },
      { id: 'important', label: t.important, Icon: Star },
      { id: 'completed', label: t.completed, Icon: CheckCircle2 },
    ],
    [t.allTasks, t.today, t.important, t.completed],
  );

  return (
    <nav aria-label={t.allTasks} className="space-y-0.5">
      {smartItems.map(({ id, label, Icon }) => {
        const isActive = !isSettingsOpen && activeView.type === 'smart' && activeView.id === id;
        const count = smartCounts[id];

        if (compact) {
          return (
            <button
              key={id}
              type="button"
              data-testid={`sidebar-smart-${id}`}
              onClick={() => onSelectView({ type: 'smart', id })}
              onContextMenu={(e) => {
                if (!onSmartViewContextMenu) return;
                e.preventDefault();
                e.stopPropagation();
                onSmartViewContextMenu(e, id);
              }}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              title={showMenuCounts ? `${label} (${count})` : label}
              className={`mx-auto flex h-9 w-9 cursor-pointer items-center justify-center ag-hover-crisp ${
                isActive ? 'text-[var(--app-accent-text)]' : 'text-[var(--app-text-muted)]'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
            </button>
          );
        }

        return (
          <button
            key={id}
            type="button"
            data-testid={`sidebar-smart-${id}`}
            onClick={() => onSelectView({ type: 'smart', id })}
            onContextMenu={(e) => {
              if (!onSmartViewContextMenu) return;
              e.preventDefault();
              e.stopPropagation();
              onSmartViewContextMenu(e, id);
            }}
            aria-current={isActive ? 'page' : undefined}
            className={`group flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors duration-120 ${
              isActive
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                : 'ag-nav-item text-[var(--app-text-muted)]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? 'text-[var(--app-accent-text)]'
                    : 'text-[var(--app-text-muted)] group-hover:text-[var(--app-text)]'
                }`}
              />
              <span className="truncate whitespace-nowrap">{label}</span>
            </span>
            {showMenuCounts && (
              <span
                data-testid={`sidebar-smart-count-${id}`}
                className={`shrink-0 font-mono-tabular text-xs transition-opacity duration-150 ${
                  isActive
                    ? 'font-semibold text-[var(--app-accent-text)]'
                    : 'text-[var(--app-text-muted)]'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
