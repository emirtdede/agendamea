import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatePickerField } from '../../src/components/DatePickerField';
import { AboutLegalSettingsTab } from '../../src/components/settings/AboutLegalSettingsTab';
import { TopBar } from '../../src/components/TopBar';
import { useNotificationCenter } from '../../src/hooks/useNotificationCenter';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { EN_DICTIONARY } from '../../src/i18n/translations';
import { createNotificationStore, notificationStore } from '../../src/store/notificationStore';

describe('Notification Anti-Spam & Theme-Matched DatePickerField', () => {
  beforeEach(() => {
    notificationStore.clearInbox();
    notificationStore.applyProfile('balanced');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    notificationStore.clearInbox();
  });

  it('coalesces duplicate notifications for the same todo and cleans up on uncheck', () => {
    const store = createNotificationStore(vi.fn().mockResolvedValue({}));
    store.clearInbox();

    for (let i = 0; i < 6; i += 1) {
      store.pushInboxItem({
        title: 'Completed',
        body: 'Repeated toggle task',
        eventType: 'taskCompleted',
        todoId: 'todo-repeat',
      });
    }

    expect(store.getState().inbox).toHaveLength(1);
    expect(store.getState().inbox[0]?.todoId).toBe('todo-repeat');

    store.pushInboxItem({
      title: 'Completed',
      body: 'Another task',
      eventType: 'taskCompleted',
      todoId: 'todo-other',
    });
    expect(store.getState().inbox).toHaveLength(2);

    store.removeInboxItemsForTodo('todo-repeat', 'taskCompleted');
    expect(store.getState().inbox).toHaveLength(1);
    expect(store.getState().inbox[0]?.todoId).toBe('todo-other');
  });

  it('throttles rapid repeated taskCompleted and test notification bursts', () => {
    const showToast = vi.fn();
    const { result } = renderHook(() => {
      const tRef = useRef(EN_DICTIONARY);
      return useNotificationCenter({
        todos: [],
        tRef,
        showInfoToast: showToast,
      });
    });

    act(() => {
      for (let i = 0; i < 6; i += 1) {
        result.current.dispatchNotification('taskCompleted', {
          title: 'Completed',
          body: 'Spam test task',
          todoId: 'todo-spam-1',
        });
      }
    });

    expect(showToast).toHaveBeenCalledTimes(1);
    expect(notificationStore.getState().inbox).toHaveLength(1);

    act(() => {
      for (let i = 0; i < 5; i += 1) {
        result.current.sendTestNotification();
      }
    });

    expect(showToast).toHaveBeenCalledTimes(2);
    expect(
      notificationStore.getState().inbox.filter((item) => item.eventType === 'test'),
    ).toHaveLength(1);
  });

  it('DatePickerField supports fast Year -> Month -> Day jumping and clear', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <DatePickerField
          testId="test-datepicker"
          value="2026-12-16"
          onChange={onChange}
          ariaLabel="Due Date"
        />
      </I18nProvider>,
    );

    const trigger = screen.getByTestId('test-datepicker');
    await user.click(trigger);
    expect(screen.getByTestId('test-datepicker-popover')).toBeInTheDocument();

    // Jump straight to Years view, pick 2029, then pick May (month index 4), then day 15
    await user.click(screen.getByTestId('datepicker-year-btn'));
    expect(screen.getByTestId('datepicker-years-grid')).toBeInTheDocument();
    await user.click(screen.getByTestId('datepicker-year-2029'));

    expect(screen.getByTestId('datepicker-months-grid')).toBeInTheDocument();
    await user.click(screen.getByTestId('datepicker-month-4'));

    await user.click(screen.getByTestId('datepicker-day-2029-05-15'));
    expect(onChange).toHaveBeenLastCalledWith('2029-05-15');
    expect(screen.queryByTestId('test-datepicker-popover')).not.toBeInTheDocument();

    // Reopen and test Clear
    await user.click(trigger);
    await user.click(screen.getByTestId('datepicker-clear-btn'));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('hides GitHub & Sponsor buttons in TopBar on Microsoft Store builds while keeping both in About tab', () => {
    const prevBridge = window.agendameaWindow;
    try {
      window.agendameaWindow = { isWindowsStore: true };
      const { rerender } = render(
        <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
          <TopBar
            sidebarCollapsed={false}
            onToggleSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
            onOpenNotificationSettings={vi.fn()}
            onOpenGithubModal={vi.fn()}
            onOpenSponsorModal={vi.fn()}
          />
          <AboutLegalSettingsTab />
        </I18nProvider>,
      );
      expect(screen.queryByTestId('topbar-github-btn')).toBeNull();
      expect(screen.queryByTestId('topbar-sponsor-btn')).toBeNull();
      expect(screen.getByTestId('about-github-link')).toBeInTheDocument();
      expect(screen.getByTestId('about-sponsor-link')).toBeInTheDocument();

      window.agendameaWindow = { isWindowsStore: false };
      rerender(
        <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
          <TopBar
            sidebarCollapsed={false}
            onToggleSidebar={vi.fn()}
            onOpenSettings={vi.fn()}
            onOpenNotificationSettings={vi.fn()}
            onOpenGithubModal={vi.fn()}
            onOpenSponsorModal={vi.fn()}
          />
          <AboutLegalSettingsTab />
        </I18nProvider>,
      );
      expect(screen.getByTestId('topbar-github-btn')).toBeInTheDocument();
      expect(screen.getByTestId('topbar-sponsor-btn')).toBeInTheDocument();
      expect(screen.getByTestId('about-github-link')).toBeInTheDocument();
      expect(screen.getByTestId('about-sponsor-link')).toBeInTheDocument();
    } finally {
      window.agendameaWindow = prevBridge;
    }
  });
});
