import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client';
import { DictationGuideModal } from '../../src/components/DictationGuideModal';
import { QuickAddBar } from '../../src/components/QuickAddBar';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { workspaceUiStore } from '../../src/store/workspaceUiStore';
import type { Category } from '../../src/types';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat-work',
    name: 'Work',
    color: '#2563eb',
    pinned: false,
    sortOrder: 0,
    createdAt: '2026-11-01T10:00:00.000Z',
    deletedAt: null,
  },
];

describe('QuickAddBar (React 19 UI Contract)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('submits a trimmed task payload with default category and ignores blank input', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-1' });
    const inputRef = React.createRef<HTMLInputElement>();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-11-23"
          defaultCategoryId="cat-work"
          defaultImportant={false}
          defaultDueDate="2026-11-23"
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const input = screen.getByRole('textbox');
    await user.type(input, '   {Enter}');
    expect(onAdd).not.toHaveBeenCalled();

    await user.type(input, 'Prepare Q4 architecture deck{Enter}');
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Prepare Q4 architecture deck',
        categoryId: 'cat-work',
        dueDate: '2026-11-23',
        priority: 'normal',
        important: false,
      }),
    );
    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.queryByTestId('quick-add-mic-btn')).toBeNull();
  });

  it('cycles priority, toggles quick dates, configures date popover, and selects categories', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-2' });
    const inputRef = React.createRef<HTMLInputElement>();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={[
            ...SAMPLE_CATEGORIES,
            {
              id: 'cat-personal',
              name: 'Personal',
              color: '#16a34a',
              pinned: false,
              sortOrder: 1,
              createdAt: '2026-11-01T10:00:00.000Z',
              deletedAt: null,
            },
          ]}
          todayStr="2026-11-23"
          defaultCategoryId={null}
          defaultImportant={true}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const priorityBtn = screen.getByRole('button', { name: /Priority/i });
    await user.click(priorityBtn);
    expect(priorityBtn).toHaveTextContent(/High/i);

    const dateBtn = screen.getByRole('button', { name: /^Date:/i });
    await user.click(dateBtn);
    expect(dateBtn).toHaveTextContent(/Today/i);
    await user.click(dateBtn);
    expect(dateBtn).toHaveTextContent(/Tomorrow/i);
    await user.click(dateBtn);
    expect(dateBtn).toHaveTextContent(/Date/i);

    const popoverToggle = screen.getByRole('button', { name: /Start Date/i });
    await user.click(popoverToggle);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Tomorrow$/i }));
    await user.click(screen.getByRole('button', { name: /Clear/i }));
    await user.click(screen.getByRole('button', { name: /^Today$/i }));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const catTrigger = screen.getByRole('button', { name: /Categories:/i });
    await user.click(catTrigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Personal/i }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    const input = screen.getByRole('textbox');
    await user.type(input, 'Audit release checklist{Enter}');
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Audit release checklist',
        priority: 'high',
        dueDate: '2026-11-23',
        categoryId: 'cat-personal',
        important: true,
      }),
    );
  });

  it('preserves user title on failed submission for idempotent retry', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockRejectedValueOnce(new Error('network error')).mockResolvedValueOnce({
      id: 'todo-retry',
    });
    const inputRef = React.createRef<HTMLInputElement>();

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-11-23"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.type(input, 'Retryable task{Enter}');
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('Retryable task');

    await user.type(input, '{Enter}');
    expect(onAdd).toHaveBeenCalledTimes(2);
    expect(onAdd.mock.calls[0]?.[0]?.id).toBe(onAdd.mock.calls[1]?.[0]?.id);
    expect(input.value).toBe('');
  });

  it('displays live Rust NLP chips, supports 1-click dismiss and category accept, and submits cleanly in one action', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-nlp-1' });
    const inputRef = React.createRef<HTMLInputElement>();

    vi.spyOn(api, 'parseTaskNlp').mockResolvedValue({
      rawInput: "Gelecek Pazartesi 1.30'da önemli toplantım #iş",
      cleanTitle: 'Önemli toplantım',
      dueDate: '2026-12-21',
      dueTime: '13:30',
      priority: 'high',
      important: true,
      tags: ['iş'],
      suggestedCategoryId: 'cat-work',
      suggestedCategoryName: 'Work',
      suggestedCategoryScore: 0.91,
      suggestedCategorySource: 'lexicon',
      matchedDatePhrase: 'Gelecek Pazartesi',
      matchedTimePhrase: "1.30'da",
      matchedPriorityPhrase: 'önemli',
      latencyUs: 180,
    });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-18"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const input = screen.getByRole('textbox');
    await user.type(input, "Gelecek Pazartesi 1.30'da önemli toplantım #iş");

    expect(await screen.findByTestId('quickadd-nlp-chips')).toBeInTheDocument();
    expect(screen.getByTestId('nlp-chip-schedule')).toBeInTheDocument();
    expect(screen.getByTestId('nlp-chip-priority')).toBeInTheDocument();
    expect(screen.getByTestId('nlp-chip-important')).toBeInTheDocument();
    expect(screen.getByTestId('nlp-chip-tag-iş')).toBeInTheDocument();

    // Accept suggested category chip in 1 click
    await user.click(screen.getByTestId('nlp-chip-category-accept'));
    expect(screen.queryByTestId('nlp-chip-category')).not.toBeInTheDocument();

    // Dismiss priority chip only -> priority falls back to normal while schedule/important/tags remain
    await user.click(screen.getByTestId('nlp-chip-priority-dismiss'));
    expect(screen.queryByTestId('nlp-chip-priority')).not.toBeInTheDocument();

    await user.keyboard('{Enter}');
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Önemli toplantım',
        dueDate: '2026-12-21',
        dueTime: '13:30',
        priority: 'normal',
        important: true,
        tags: ['iş'],
        categoryId: 'cat-work',
      }),
    );
  });

  it('shows Windows dictation mic & re-openable help button on supported locales and hides both on unsupported locales', async () => {
    const user = userEvent.setup();
    const inputRef = React.createRef<HTMLInputElement>();
    workspaceUiStore.setIsDictationGuideOpen(false);

    vi.spyOn(api, 'getDictationStatus').mockResolvedValue({
      supportedForLocale: true,
      isWindows: true,
      onlineSpeechEnabled: false,
      privacySettingsUri: 'ms-settings:privacy-speech',
      languageSettingsUri: 'ms-settings:regionlanguage',
      shortcutHint: 'Win + H',
    });

    const { unmount } = render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-18"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('quickadd-dictation-btn')).toBeInTheDocument();
    expect(screen.getByTestId('quickadd-dictation-help-btn')).toBeInTheDocument();

    // Clicking mic when Online Speech Privacy is off opens the re-openable Dictation Guide
    await user.click(screen.getByTestId('quickadd-dictation-btn'));
    await waitFor(() => expect(workspaceUiStore.getState().isDictationGuideOpen).toBe(true));

    // Closing and re-opening via ? help button always works
    workspaceUiStore.setIsDictationGuideOpen(false);
    await user.click(screen.getByTestId('quickadd-dictation-help-btn'));
    expect(workspaceUiStore.getState().isDictationGuideOpen).toBe(true);
    unmount();

    // Unsupported locale (e.g. Arabic) MUST completely hide both microphone and help icons
    render(
      <I18nProvider lang="ar" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-18"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.queryByTestId('quickadd-dictation-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quickadd-dictation-help-btn')).not.toBeInTheDocument();
  });

  it('DictationGuideModal shows privacy warning with ms-settings link and launches dictation on Start', async () => {
    const user = userEvent.setup();
    const openExternalUrl = vi.fn().mockResolvedValue({ ok: true });
    window.agendameaWindow = { openExternalUrl };
    const onClose = vi.fn();
    const onStartDictation = vi.fn();

    vi.spyOn(api, 'getDictationStatus').mockResolvedValue({
      supportedForLocale: true,
      isWindows: true,
      onlineSpeechEnabled: false,
      privacySettingsUri: 'ms-settings:privacy-speech',
      languageSettingsUri: 'ms-settings:regionlanguage',
      shortcutHint: 'Win + H',
    });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <DictationGuideModal onClose={onClose} onStartDictation={onStartDictation} />
      </I18nProvider>,
    );

    expect(await screen.findByTestId('dictation-privacy-off-banner')).toBeInTheDocument();
    await user.click(screen.getByTestId('dictation-open-privacy-settings-btn'));
    expect(openExternalUrl).toHaveBeenCalledWith('ms-settings:privacy-speech');

    await user.click(screen.getByTestId('dictation-guide-start-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onStartDictation).toHaveBeenCalledTimes(1);
    delete window.agendameaWindow;
  });

  it('keeps mic visible with offline indicator & guide banner when offline and recovers live when back online', async () => {
    const user = userEvent.setup();
    const inputRef = React.createRef<HTMLInputElement>();
    workspaceUiStore.setIsDictationGuideOpen(false);
    const launchSpy = vi.spyOn(api, 'launchDictation').mockResolvedValue({
      launched: true,
      method: 'win_h',
      onlineSpeechEnabled: true,
    });
    vi.spyOn(api, 'getDictationStatus').mockResolvedValue({
      supportedForLocale: true,
      isWindows: true,
      onlineSpeechEnabled: true,
      privacySettingsUri: 'ms-settings:privacy-speech',
      languageSettingsUri: 'ms-settings:regionlanguage',
      shortcutHint: 'Win + H',
    });

    const onlineGetter = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);

    try {
      const { unmount } = render(
        <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
          <QuickAddBar
            inputRef={inputRef}
            categories={SAMPLE_CATEGORIES}
            todayStr="2026-12-18"
            defaultCategoryId={null}
            defaultImportant={false}
            defaultDueDate={null}
            onAdd={vi.fn()}
          />
        </I18nProvider>,
      );

      const micBtn = screen.getByTestId('quickadd-dictation-btn');
      expect(micBtn).toHaveAttribute('data-offline', 'true');
      expect(micBtn).toHaveAttribute('title', 'Sesle yazma için internet bağlantısı gerekir');

      // Clicking mic while offline opens the guide modal instead of throwing Windows Win+H error
      await user.click(micBtn);
      expect(workspaceUiStore.getState().isDictationGuideOpen).toBe(true);
      expect(launchSpy).not.toHaveBeenCalled();

      // Reconnect online live -> mic immediately becomes online and triggers launchDictation
      onlineGetter.mockReturnValue(true);
      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      expect(micBtn).toHaveAttribute('data-offline', 'false');
      workspaceUiStore.setIsDictationGuideOpen(false);
      await user.click(micBtn);
      await waitFor(() => expect(launchSpy).toHaveBeenCalledWith('tr'));
      unmount();

      // DictationGuideModal shows the offline banner when offline while still keeping Start clickable
      onlineGetter.mockReturnValue(false);
      const onStart = vi.fn();
      render(
        <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
          <DictationGuideModal onClose={vi.fn()} onStartDictation={onStart} />
        </I18nProvider>,
      );
      expect(screen.getByTestId('dictation-offline-banner')).toBeInTheDocument();
      await user.click(screen.getByTestId('dictation-guide-start-btn'));
      expect(onStart).toHaveBeenCalledTimes(1);
    } finally {
      onlineGetter.mockRestore();
    }
  });
});
