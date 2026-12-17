import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiClient } from '../../src/api/aiClient';
import { QuickAddBar } from '../../src/components/QuickAddBar';
import { I18nProvider } from '../../src/i18n/I18nContext';
import type { Category } from '../../src/types';
import * as audioRecorder from '../../src/utils/audioRecorder';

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

  it('preserves tags, subtasks, and notes when applying an AI smart-parsed task draft', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-ai-1' });
    const inputRef = React.createRef<HTMLInputElement>();
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'parseTask').mockResolvedValue({
      title: 'Müşteri faturasını gönder',
      priority: 'high',
      dueDate: '2026-12-18',
      dueTime: '14:30',
      tags: ['finans', 'fatura'],
      subtasks: ['PDF kontrol et', 'E-posta gönder'],
      notes: 'Muhasebeyi CC ekle',
      providerUsed: 'managed_llama_cpp',
      modelUsed: 'Qwen3.5 2B (Q4_K_M)',
      latencyMs: 420,
    });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-16"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    await user.type(screen.getByRole('textbox'), 'Cuma 14:30 acil müşteri faturasını gönder');
    await user.click(screen.getByTestId('quickadd-ai-parse-btn'));

    const preview = await screen.findByTestId('quickadd-ai-draft-preview');
    expect(preview).toHaveTextContent('Müşteri faturasını gönder');
    expect(preview).toHaveTextContent('#finans');
    expect(preview).toHaveTextContent('PDF kontrol et');
    expect(preview).toHaveTextContent('Muhasebeyi CC ekle');

    await user.click(screen.getByTestId('quickadd-ai-apply-btn'));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Müşteri faturasını gönder',
        priority: 'high',
        dueDate: '2026-12-18',
        dueTime: '14:30',
        tags: ['finans', 'fatura'],
        notes: 'Muhasebeyi CC ekle',
        subtasks: [
          { title: 'PDF kontrol et', completed: false },
          { title: 'E-posta gönder', completed: false },
        ],
      }),
    );
  });

  it('releases AI action lock and keeps microphone clickable when task is submitted during in-flight Smart Parse', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-submit-1' });
    const inputRef = React.createRef<HTMLInputElement>();

    let resolveParse!: (val: Awaited<ReturnType<typeof aiClient.parseTask>>) => void;
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'parseTask').mockImplementation(
      () =>
        new Promise((res) => {
          resolveParse = res;
        }),
    );
    const snapSpy = vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue({
      capabilitiesReady: {
        task_assist: true,
        voice_dictation_general: false,
        voice_dictation_low_resource: false,
        semantic_search: false,
      },
    } as unknown as Awaited<ReturnType<typeof aiClient.getSnapshot>>);

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-16"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const input = screen.getByRole('textbox');
    await user.type(input, 'Hemen gönderilecek test görevi');
    await user.click(screen.getByTestId('quickadd-ai-parse-btn'));
    // Submit while Smart Parse is still pending (invalidates reqSeq)
    input.focus();
    await user.keyboard('{Enter}');
    expect(onAdd).toHaveBeenCalledTimes(1);

    // Resolve stale parse response; lock & busy state MUST still release!
    resolveParse({
      title: 'Stale',
      priority: 'normal',
      dueDate: null,
      dueTime: null,
      tags: [],
      subtasks: [],
      notes: '',
      providerUsed: 'managed_llama_cpp',
      modelUsed: 'Qwen3.5',
      latencyMs: 100,
    });

    const micBtn = screen.getByTestId('quickadd-voice-btn');
    await waitFor(() => expect(micBtn).not.toBeDisabled());
    await user.click(micBtn);
    await waitFor(() => expect(snapSpy).toHaveBeenCalledTimes(1));
  });

  it('automatically runs Smart Parse after voice dictation, fixes spelling in input, and omits empty subtasks', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue({ id: 'todo-voice-ai-1' });
    const inputRef = React.createRef<HTMLInputElement>();

    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue({
      capabilitiesReady: {
        task_assist: true,
        voice_dictation_general: true,
        voice_dictation_low_resource: false,
        semantic_search: false,
      },
    } as unknown as Awaited<ReturnType<typeof aiClient.getSnapshot>>);

    let captureAutoStop: (() => void) | undefined;
    vi.spyOn(audioRecorder, 'startOfflineVoiceCapture').mockImplementation(async (opts) => {
      captureAutoStop = opts?.onAutoStop;
      return {
        stop: async () => ({
          wavBase64: 'UklGRg==',
          durationMs: 1800,
          hadSpeech: true,
        }),
        cancel: vi.fn(),
      };
    });

    vi.spyOn(aiClient, 'transcribeWav').mockResolvedValue({
      text: 'Yarın okula gidicem',
      language: 'tr',
      engineUsed: 'whisper_cpp',
      modelUsed: 'Whisper Large-v3-Turbo (Q5_0)',
      latencyMs: 320,
      fallbackNotice: null,
    });

    const parseSpy = vi.spyOn(aiClient, 'parseTask').mockResolvedValue({
      correctedInput: 'Yarın okula gideceğim.',
      title: 'Okula git',
      priority: 'normal',
      dueDate: '2026-12-18',
      dueTime: null,
      tags: ['okul'],
      subtasks: [],
      notes: '',
      providerUsed: 'managed_llama_cpp',
      modelUsed: 'Qwen3.5 2B (Q4_K_M)',
      latencyMs: 210,
    });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={SAMPLE_CATEGORIES}
          todayStr="2026-12-17"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    // Click Mic once; silence auto-stop ends capture without clicking Square or Sparkles
    await user.click(screen.getByTestId('quickadd-voice-btn'));
    await waitFor(() => expect(captureAutoStop).toBeDefined());
    await act(async () => {
      captureAutoStop?.();
    });

    const preview = await screen.findByTestId('quickadd-ai-draft-preview');
    expect(parseSpy).toHaveBeenCalledWith('Yarın okula gidicem', 'tr', '2026-12-17');
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Yarın okula gideceğim.');
    expect(preview).toHaveTextContent('Okula git');
    expect(preview).toHaveTextContent('2026-12-18');
    expect(preview).toHaveTextContent('#okul');
    // Atomic task has zero subtasks -> no bullet list rendered
    expect(preview.querySelector('ul')).toBeNull();

    await user.click(screen.getByTestId('quickadd-ai-apply-btn'));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Okula git',
        dueDate: '2026-12-18',
        tags: ['okul'],
        subtasks: undefined,
        notes: undefined,
      }),
    );
  });
});
