import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client';
import { BatchSpellcheckModal } from '../../src/components/BatchSpellcheckModal';
import { I18nProvider } from '../../src/i18n/I18nContext';

describe('BatchSpellcheckModal (Offline Windows COM Proofreader UI)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.agendameaWindow;
  });

  it('previews spelling proposals, applies only user-selected items, and supports 1-click Undo', async () => {
    const user = userEvent.setup();
    const onUpdateTodo = vi.fn().mockResolvedValue(true);
    const onNotifyInfo = vi.fn();

    vi.spyOn(api, 'spellcheckBatch').mockResolvedValue({
      available: true,
      localeUsed: 'tr-TR',
      requestedLocale: 'tr',
      scannedTodos: 2,
      latencyUs: 1200,
      items: [
        {
          todoId: 't-1',
          todoTitle: 'Okul notu',
          field: 'notes',
          originalText: 'Yarın okula gidicem.',
          proposedText: 'Yarın okula gideceğim.',
          issues: [
            {
              word: 'gidicem',
              startUtf16: 12,
              endUtf16: 19,
              action: 'replace',
              suggestions: ['gideceğim'],
            },
          ],
        },
        {
          todoId: 't-2',
          todoTitle: 'Sunum hazirla',
          field: 'title',
          originalText: 'Sunum hazirla',
          proposedText: 'Sunum hazırla',
          issues: [
            {
              word: 'hazirla',
              startUtf16: 6,
              endUtf16: 13,
              action: 'replace',
              suggestions: ['hazırla'],
            },
          ],
        },
      ],
    });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <BatchSpellcheckModal
          onClose={vi.fn()}
          onUpdateTodo={onUpdateTodo}
          onNotifyInfo={onNotifyInfo}
        />
      </I18nProvider>,
    );

    const item1 = await screen.findByTestId('spellcheck-item-t-1-notes');
    const item2 = screen.getByTestId('spellcheck-item-t-2-title');
    expect(item1).toHaveTextContent('Yarın okula gideceğim.');
    expect(item2).toHaveTextContent('Sunum hazırla');

    // Uncheck second item so ONLY the first item is applied
    await user.click(item2);
    await user.click(screen.getByTestId('batch-spellcheck-apply-btn'));

    await waitFor(() => expect(onUpdateTodo).toHaveBeenCalledTimes(1));
    expect(onUpdateTodo).toHaveBeenCalledWith('t-1', { notes: 'Yarın okula gideceğim.' });
    expect(onNotifyInfo).toHaveBeenCalledTimes(1);

    // 1-click Undo restores original text
    await user.click(screen.getByTestId('batch-spellcheck-undo-btn'));
    await waitFor(() =>
      expect(onUpdateTodo).toHaveBeenCalledWith('t-1', { notes: 'Yarın okula gidicem.' }),
    );
  });

  it('shows clean Windows Language Settings action when OS spellcheck dictionary is missing', async () => {
    const user = userEvent.setup();
    const openExternalUrl = vi.fn().mockResolvedValue({ ok: true });
    window.agendameaWindow = { openExternalUrl };

    vi.spyOn(api, 'spellcheckBatch').mockResolvedValue({
      available: false,
      localeUsed: '',
      requestedLocale: 'sw',
      scannedTodos: 3,
      latencyUs: 250,
      items: [],
    });

    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <BatchSpellcheckModal onClose={vi.fn()} onUpdateTodo={vi.fn()} />
      </I18nProvider>,
    );

    expect(await screen.findByTestId('spellcheck-pack-missing')).toBeInTheDocument();
    await user.click(screen.getByTestId('spellcheck-open-language-settings-btn'));
    expect(openExternalUrl).toHaveBeenCalledWith('ms-settings:regionlanguage');
  });
});
