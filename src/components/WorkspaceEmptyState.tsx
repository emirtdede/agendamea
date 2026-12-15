import { CheckCheck } from 'lucide-react';
import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { ActiveView } from '../types';

interface WorkspaceEmptyStateProps {
  activeView: ActiveView;
  hasActiveSearchOrFilter: boolean;
  isCompletedView: boolean;
  onClearSearchAndFilters: () => void;
  onFocusQuickAdd: () => void;
}

export const WorkspaceEmptyState = React.memo(function WorkspaceEmptyState({
  activeView,
  hasActiveSearchOrFilter,
  isCompletedView,
  onClearSearchAndFilters,
  onFocusQuickAdd,
}: WorkspaceEmptyStateProps) {
  const { t } = useI18n();

  return (
    <div
      key={`empty-${activeView.type}-${activeView.id}`}
      className="animate-tab-enter flex flex-col items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-6 py-14 text-center"
    >
      <CheckCheck aria-hidden="true" className="mb-3 h-7 w-7 text-[var(--app-accent-text)]" />
      <h2 className="font-display text-base font-semibold text-[var(--app-text)]">
        {hasActiveSearchOrFilter
          ? t.emptySearchTitle
          : isCompletedView
            ? t.emptyCompletedTitle
            : t.emptyListTitle}
      </h2>
      <p className="mt-1 max-w-sm text-sm text-[var(--app-text-muted)]">
        {hasActiveSearchOrFilter
          ? t.emptySearchDesc
          : isCompletedView
            ? t.emptyCompletedDesc
            : t.emptyListDesc}
      </p>
      {hasActiveSearchOrFilter ? (
        <button
          type="button"
          onClick={onClearSearchAndFilters}
          className="mt-4 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-2 text-xs font-medium text-[var(--app-text)] ag-hover-card-glow transition-colors"
        >
          {t.clearSearch}
        </button>
      ) : !isCompletedView ? (
        <button
          type="button"
          onClick={onFocusQuickAdd}
          className="app-accent-bg mt-4 cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold ag-hover-accent-glow"
          style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
        >
          {t.addFirstTaskButton}
        </button>
      ) : null}
    </div>
  );
});
