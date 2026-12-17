import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiClient } from '../../src/api/aiClient';
import { CommandPalette } from '../../src/components/CommandPalette';
import { ContextMenu } from '../../src/components/ContextMenu';
import { QuickAddBar } from '../../src/components/QuickAddBar';
import { AiSettingsTab } from '../../src/components/settings/AiSettingsTab';
import { UpdateSettingsSection } from '../../src/components/UpdateSettingsSection';
import { EN_DICTIONARY } from '../../src/i18n/core/enDictionary';
import { localizeErrorMessage } from '../../src/i18n/core/errorLocalizer';
import { TR_DICTIONARY } from '../../src/i18n/core/trDictionary';
import { I18nProvider } from '../../src/i18n/I18nContext';
import { createPreferencesStore } from '../../src/store/preferencesStore';
import { createShortcutStore } from '../../src/store/shortcutStore';
import type { AppSettings, Todo } from '../../src/types';
import type { AiCoreSnapshot } from '../../src/types/ai';
import { getCachedDateTimeFormatter } from '../../src/utils/intlCache';

function makeSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    themeMode: 'system',
    themeId: 'gradient',
    windowBackdrop: 'acrylic',
    customThemeColor: '#1d4ed8',
    language: 'en',
    sidebarCollapsed: false,
    zoomPercent: 100,
    highContrast: false,
    reducedMotion: false,
    strongFocusRing: false,
    listDensity: 'comfortable',
    showMenuCounts: true,
    closeBehavior: 'ask',
    launchAtStartup: false,
    launchMinimizedToTray: false,
    weekStartsOn: 'monday',
    timeFormat: '24h',
    defaultStartupView: 'all',
    defaultLayoutMode: 'list',
    defaultPriority: 'normal',
    completedTaskBehavior: 'bottom',
    confirmBeforeDelete: false,
    trashAutoPurgeDays: 30,
    ...overrides,
  };
}

function makeAiSnapshot(): AiCoreSnapshot {
  return {
    axes: {
      hardware: 'recorded',
      catalog: 'verified_offline',
      package: 'not_installed',
      installJob: 'idle',
      provider: 'disconnected',
      runtime: 'idle',
      task: 'idle',
      update: 'none',
    },
    hardware: {
      schemaVersion: 1,
      appVersion: '2.0.0',
      detectedAt: '2026-12-16T12:00:00Z',
      trigger: 'first_run',
      os: 'windows',
      osVersion: 'Windows 11',
      arch: 'x86_64',
      cpu: {
        model: 'AMD Ryzen 7',
        arch: 'x86_64',
        physicalCores: 8,
        logicalCores: 16,
        avx: true,
        avx2: true,
        avx512: false,
        neon: false,
      },
      ram: { totalMb: 16384, osReserveMb: 3072, usableMb: 13312, unifiedMemory: false },
      gpus: [],
      npu: { detected: false, name: 'unknown', supportedRuntimes: [], confidence: 'unknown' },
      storage: { modelsDir: 'C:\\ai-core', freeDiskMb: 80000, writable: true },
      availableRuntimes: ['llama_cpp_cpu'],
      confidence: 'high',
      unknownFields: [],
      sources: ['sysinfo'],
    },
    liveResources: { availableRamMb: 11000, freeDiskMb: 80000, checkedAt: '2026-12-16T12:00:00Z' },
    resolution: {
      catalogVersion: '2026.12.16-v1',
      policyVersion: '3.1.0',
      algorithmVersion: '3.1.0',
      recommendedPackage: 'P02',
      recommendationReason: 'Balanced tier recommended.',
      packages: (['P01', 'P02', 'P03', 'P04'] as const).map((pkgId) => ({
        manifestId: `agm-${pkgId.toLowerCase()}`,
        packageId: pkgId,
        referenceProfileId: `${pkgId}-V01`,
        dynamicConfigId: `${pkgId}-V01-t8`,
        compatibility: 'compatible',
        compatibilityReasons: [],
        isRecommended: pkgId === 'P02',
        equivalentToPackage: null,
        bindings: [],
        missingOptionalCapabilities: [],
        files: [],
        incrementalDownloadBytes: 1_500_000_000,
        reusedBytes: 0,
        totalDiskBytes: 1_500_000_000,
        tempDiskRequiredBytes: 500_000_000,
        peakRamMb: 2400,
        peakVramMb: 0,
        limitations: [],
        warnings: [],
        catalogVersion: '2026.12.16-v1',
        policyVersion: '3.1.0',
        algorithmVersion: '3.1.0',
      })),
    },
    activeInstallation: null,
    provider: {
      enabled: false,
      baseUrl: 'http://127.0.0.1:11434',
      allowRemoteHost: false,
      blockCloudProxy: true,
      connected: false,
      serverVersion: null,
      models: [],
      taskAssistModel: null,
      semanticSearchModel: null,
      lastCheckedAt: null,
      lastError: null,
    },
    preferences: {
      mode: 'managed_packs',
      computePreference: 'auto',
      maxThreads: null,
      idleUnloadSeconds: 120,
      preferLowResourceAsrForAfrican: true,
      semanticSearchEnabled: true,
    },
    installProgress: {
      jobId: '',
      packageId: null,
      stage: 'idle',
      currentFile: null,
      fileIndex: 0,
      fileCount: 0,
      bytesDownloaded: 0,
      bytesTotal: 0,
      speedBytesPerSec: 0,
      etaSeconds: null,
      resumable: false,
      message: '',
      error: null,
    },
    storage: {
      modelsDir: 'C:\\ai-core',
      totalUsedBytes: 0,
      activeReferencedBytes: 0,
      reclaimableBytes: 0,
      freeDiskBytes: 80_000_000_000,
      missingActiveAssets: [],
    },
    capabilitiesReady: {
      task_assist: false,
      voice_dictation_general: false,
      voice_dictation_low_resource: false,
      semantic_search: false,
    },
  };
}

const SAMPLE_TODOS: Todo[] = [
  {
    id: 'todo-1',
    title: 'Prepare release notes',
    notes: '',
    completed: false,
    important: false,
    pinned: false,
    priority: 'normal',
    startDate: null,
    dueDate: '2026-12-20',
    dueTime: null,
    tags: [],
    categoryId: null,
    sortOrder: 0,
    createdAt: '2026-12-15T09:00:00Z',
    updatedAt: '2026-12-15T09:00:00Z',
    deletedAt: null,
    subtasks: [],
  },
];

describe('Audit v2 regression suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
    delete window.agendameaWindow;
  });

  it('B6: QuickAddBar ignores stale AI Smart Parse response after task submission', async () => {
    let resolveParse!: (val: {
      title: string;
      priority: 'high';
      dueDate: string | null;
      dueTime: string | null;
      tags: string[];
      notes: string;
      subtasks: string[];
      providerUsed: string;
      modelUsed: string;
      latencyMs: number;
    }) => void;
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue({
      capabilitiesReady: { task_assist: true, voice_dictation_general: false },
    } as never);
    vi.spyOn(aiClient, 'parseTask').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveParse = resolve;
        }),
    );

    const onAdd = vi.fn().mockResolvedValue(undefined);
    const inputRef = createRef<HTMLInputElement>();
    const user = userEvent.setup();
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <QuickAddBar
          inputRef={inputRef}
          categories={[]}
          todayStr="2026-12-17"
          defaultCategoryId={null}
          defaultImportant={false}
          defaultDueDate={null}
          onAdd={onAdd}
        />
      </I18nProvider>,
    );

    const input = screen.getByRole('textbox') as HTMLInputElement;
    await user.type(input, 'Draft Q4 roadmap');
    const parseBtn = await screen.findByTestId('quickadd-ai-parse-btn');
    await user.click(parseBtn);

    // User submits manually via Enter while AI parse is still in flight
    await user.type(input, '{Enter}');
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(input.value).toBe('');

    // Now the stale AI response arrives - it must NOT show a stale preview or mutate input!
    await act(async () => {
      resolveParse({
        title: 'STALE AI TITLE',
        priority: 'high',
        dueDate: null,
        dueTime: null,
        tags: [],
        notes: '',
        subtasks: [],
        providerUsed: 'managed',
        modelUsed: 'qwen',
        latencyMs: 120,
      });
    });

    expect(input.value).toBe('');
    expect(screen.queryByTestId('quickadd-ai-draft-preview')).not.toBeInTheDocument();
  });

  it('B7: AiSettingsTab does not drop confirmed install click right after hardware redetect', async () => {
    const snap = makeAiSnapshot();
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue(snap);
    vi.spyOn(aiClient, 'onInstallProgress').mockReturnValue(() => {
      /* noop */
    });
    vi.spyOn(aiClient, 'redetectHardware').mockResolvedValue(snap);
    const installSpy = vi.spyOn(aiClient, 'installPackage').mockResolvedValue({} as never);

    const user = userEvent.setup();
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <AiSettingsTab />
      </I18nProvider>,
    );

    const redetectBtn = await screen.findByTestId('ai-redetect-hardware-btn');
    await user.click(redetectBtn);
    await user.click(screen.getByTestId('ai-install-trigger-btn'));
    const confirmBtn = await screen.findByTestId('ai-confirm-install-btn');
    await user.click(confirmBtn);

    await waitFor(() => expect(installSpy).toHaveBeenCalledWith('P02', false));
  });

  it('B8: CommandPalette runs semantic search when getSnapshot resolves after user typed and clears stale daily brief on reopen', async () => {
    let resolveSnap!: (val: AiCoreSnapshot) => void;
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSnap = resolve;
        }),
    );
    const semSearchSpy = vi.spyOn(aiClient, 'semanticSearch').mockResolvedValue({
      matches: [{ todoId: 'todo-1', score: 0.91 }],
      providerUsed: 'managed',
      modelUsed: 'qwen3-embed',
      latencyMs: 35,
    });
    vi.spyOn(aiClient, 'dailyBrief').mockResolvedValue({
      summary: 'Focus on release notes first.',
      focusOrder: ['Prepare release notes'],
      providerUsed: 'managed',
      modelUsed: 'qwen',
      latencyMs: 100,
    });

    const props = {
      open: true,
      onClose: vi.fn(),
      todos: SAMPLE_TODOS,
      categories: [],
      counts: { smart: { all: 1, today: 0, important: 0, completed: 0 }, categories: {} },
      onNewTask: vi.fn(),
      onSelectView: vi.fn(),
      onSelectLayout: vi.fn(),
      onSelectTodo: vi.fn(),
      onOpenSettings: vi.fn(),
      onOpenWelcomeWizard: vi.fn(),
    };

    const user = userEvent.setup();
    const { rerender } = render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <CommandPalette {...props} />
      </I18nProvider>,
    );

    // Trigger daily brief while open
    await user.click(screen.getByTestId('cmd-option-action-ai-daily-brief'));
    expect(await screen.findByTestId('cmd-palette-ai-brief')).toBeInTheDocument();

    // User types query BEFORE getSnapshot resolves
    await user.type(screen.getByTestId('command-palette-input'), 'ship notes');

    // Now getSnapshot resolves with semantic_search ready
    await act(async () => {
      const readySnap = makeAiSnapshot();
      readySnap.capabilitiesReady.semantic_search = true;
      resolveSnap(readySnap);
    });

    await waitFor(() => expect(semSearchSpy).toHaveBeenCalledWith('ship notes', 6), {
      timeout: 1500,
    });

    // Close and reopen: stale dailyBrief card must be cleared
    rerender(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <CommandPalette {...props} open={false} />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <CommandPalette {...props} open={true} />
      </I18nProvider>,
    );
    expect(screen.queryByTestId('cmd-palette-ai-brief')).not.toBeInTheDocument();
  });

  it('B9: UpdateSettingsSection renders inline errorMessage even when status is available', () => {
    render(
      <I18nProvider lang="en" onChangeLanguage={vi.fn()}>
        <UpdateSettingsSection
          autoUpdateCheck={true}
          updateState={{
            status: 'available',
            result: {
              ok: true,
              currentVersion: '2.0.0',
              latestVersion: '2.1.0',
              updateAvailable: true,
              releaseName: 'v2.1.0',
              releaseNotes: 'Fixes',
              publishedAt: '2026-12-17T00:00:00Z',
              releaseUrl: 'https://github.com/emirtdede/agendamea/releases/tag/v2.1.0',
              setupUrl: 'https://github.com/emirtdede/agendamea/releases/download/v2.1.0/setup.exe',
              checkedAt: '2026-12-17T00:00:00Z',
            },
            downloadPercent: null,
            errorMessage: 'Download interrupted.',
          }}
          onToggleAutoUpdateCheck={vi.fn()}
          onCheckNow={vi.fn().mockResolvedValue(undefined)}
          onDownloadAndInstall={vi.fn().mockResolvedValue(undefined)}
        />
      </I18nProvider>,
    );

    expect(screen.getByText('Download interrupted.')).toBeInTheDocument();
  });

  it('B10: shortcutStore rolls back failed OS hotkey registration and persists the rolled-back key', async () => {
    const persist = vi.fn().mockResolvedValue(makeSettings());
    window.agendameaWindow = {
      setGlobalQuickAddShortcutKey: vi.fn().mockResolvedValue({
        ok: false,
        registered: false,
        globalQuickAddShortcutKey: 'CommandOrControl+Alt+N',
      }),
    };

    const store = createShortcutStore(persist, vi.fn());
    store.setGlobalQuickAddKey('CommandOrControl+Alt+X');

    await waitFor(() => {
      expect(store.getState().globalQuickAddShortcutKey).toBe('CommandOrControl+Alt+N');
      expect(store.getState().quickAddRegistered).toBe(false);
    });
    expect(persist).toHaveBeenCalledWith({ globalQuickAddShortcutKey: 'CommandOrControl+Alt+N' });
  });

  it('B10: preferencesStore reconciles launchAtStartup when MSIX StartupTask rejects enabling', async () => {
    const persist = vi.fn().mockResolvedValue(makeSettings());
    window.agendameaWindow = {
      setLaunchAtStartup: vi.fn().mockResolvedValue({ ok: true, launchAtStartup: false }),
    };

    const store = createPreferencesStore(persist, vi.fn());
    store.setLaunchAtStartup(true);

    await waitFor(() => {
      expect(store.getState().launchAtStartup).toBe(false);
    });
    expect(persist).toHaveBeenCalledWith({ launchAtStartup: false });
    store.disposeTimers();
  });

  it('B13: ContextMenu cancels pending close timer when reopened at new coordinates', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const items = [{ id: 'a', label: 'Edit', onSelect: vi.fn() }];
    const { rerender } = render(<ContextMenu x={100} y={100} items={items} onClose={onClose} />);

    fireEvent.mouseDown(document.body);
    rerender(<ContextMenu x={240} y={180} items={items} onClose={onClose} />);
    vi.advanceTimersByTime(200);
    expect(onClose.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('D4: localizeErrorMessage does not misreport generic JSON errors as invalid backup files', () => {
    const aiJsonErr = new Error('Malformed JSON payload returned by provider');
    expect(
      localizeErrorMessage(aiJsonErr, EN_DICTIONARY.operationFailedToast, 'en', EN_DICTIONARY),
    ).toBe(EN_DICTIONARY.operationFailedToast);
    expect(
      localizeErrorMessage(aiJsonErr, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY),
    ).toBe(TR_DICTIONARY.operationFailedToast);

    const backupErr = new Error('Geçersiz yedek dosyası');
    expect(
      localizeErrorMessage(backupErr, TR_DICTIONARY.operationFailedToast, 'tr', TR_DICTIONARY),
    ).toBe(TR_DICTIONARY.importInvalidBackupError);
  });

  it('D5: applyRestored syncs priorityColors to localStorage and intlCache defaults fallback to en-US', () => {
    const store = createPreferencesStore(vi.fn().mockResolvedValue(makeSettings()), vi.fn());
    store.applyRestored(
      makeSettings({
        priorityColors: { high: '#dc2626', normal: '#0284c7', low: '#16a34a' },
      }),
    );

    expect(JSON.parse(localStorage.getItem('agendamea-priority-colors') ?? '{}')).toEqual({
      high: '#dc2626',
      normal: '#0284c7',
      low: '#16a34a',
    });
    store.disposeTimers();

    const fmt = getCachedDateTimeFormatter('', 'default-fallback-check', { month: 'short' });
    expect(fmt.resolvedOptions().locale.toLowerCase()).toMatch(/^en/);
  });
});
