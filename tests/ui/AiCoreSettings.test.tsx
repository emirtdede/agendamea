import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiClient } from '../../src/api/aiClient';
import { AiSettingsTab } from '../../src/components/settings/AiSettingsTab';
import { I18nProvider } from '../../src/i18n/I18nContext';
import type { AiCoreSnapshot } from '../../src/types/ai';

function createMockSnapshot(): AiCoreSnapshot {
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
        model: 'AMD Ryzen 7 7735HS',
        arch: 'x86_64',
        physicalCores: 8,
        logicalCores: 16,
        avx: true,
        avx2: true,
        avx512: false,
        neon: false,
      },
      ram: { totalMb: 16384, osReserveMb: 3072, usableMb: 13312, unifiedMemory: false },
      gpus: [
        {
          name: 'NVIDIA GeForce RTX 4060 Laptop GPU',
          vendor: 'NVIDIA',
          adapterType: 'discrete',
          dedicatedVramMb: 8192,
          sharedSystemMb: 8192,
          backends: ['cuda', 'vulkan'],
        },
      ],
      npu: { detected: false, name: 'unknown', supportedRuntimes: [], confidence: 'unknown' },
      storage: { modelsDir: 'C:\\Users\\test\\ai-core', freeDiskMb: 80000, writable: true },
      availableRuntimes: ['llama_cpp_cuda', 'whisper_cpp_cuda', 'sherpa_onnx_cpu'],
      confidence: 'high',
      unknownFields: [],
      sources: ['Win32:DXGI'],
    },
    liveResources: { availableRamMb: 11000, freeDiskMb: 80000, checkedAt: '2026-12-16T12:00:00Z' },
    resolution: {
      catalogVersion: '2026.12.16-v1',
      policyVersion: '3.1.0',
      algorithmVersion: '3.1.0',
      recommendedPackage: 'P03',
      recommendationReason:
        'Dedicated 8 GB VRAM GPU smoothly runs high-accuracy 21-language models.',
      packages: (['P01', 'P02', 'P03', 'P04'] as const).map((pkgId) => ({
        manifestId: `agm-${pkgId.toLowerCase()}-1234`,
        packageId: pkgId,
        referenceProfileId: `${pkgId}-V04`,
        dynamicConfigId: `${pkgId}-V04-t8-gpu`,
        compatibility: pkgId === 'P04' ? 'performance_risk' : 'compatible',
        compatibilityReasons: ['Verified within safe device limits.'],
        isRecommended: pkgId === 'P03',
        equivalentToPackage: null,
        bindings: [
          {
            capability: 'task_assist',
            variantId: pkgId === 'P03' ? 'qwen3.5-9b-q4km' : 'qwen3.5-4b-q4km',
            displayName: pkgId === 'P03' ? 'Qwen3.5 9B (Q4_K_M)' : 'Qwen3.5 4B (Q4_K_M)',
            family: 'Qwen3.5',
            revision: '2026.02-q4_k_m',
            quantization: 'Q4_K_M',
            runtime: 'llama_cpp',
            license: 'Apache-2.0',
            languageCoverageNote: '201 global languages including all 21 Agendamea locales',
            diskBytes: 2_820 * 1024 * 1024,
            peakRamMb: 4350,
            peakVramMb: 3400,
            contextLength: 16384,
            gpuLayers: 99,
            threads: 8,
            score: 88,
            qualityScore: 93,
            evidenceLevel: 'verified_upstream',
            limitations: [],
          },
          {
            capability: 'voice_dictation_low_resource',
            variantId: 'omnilingual-asr-300m-int8',
            displayName: 'Meta Omnilingual ASR 300M (INT8)',
            family: 'Meta Omnilingual ASR',
            revision: '300m-ctc-int8',
            quantization: 'INT8',
            runtime: 'sherpa_onnx',
            license: 'Apache-2.0',
            languageCoverageNote: '1,600+ languages specialist (Amharic, Swahili, Afrikaans)',
            diskBytes: 357 * 1024 * 1024,
            peakRamMb: 920,
            peakVramMb: 0,
            contextLength: 0,
            gpuLayers: 0,
            threads: 8,
            score: 89,
            qualityScore: 88,
            evidenceLevel: 'verified_upstream',
            limitations: [],
          },
        ],
        missingOptionalCapabilities: [],
        files: [],
        incrementalDownloadBytes: 3_200 * 1024 * 1024,
        reusedBytes: 0,
        totalDiskBytes: 3_200 * 1024 * 1024,
        tempDiskRequiredBytes: 1_000 * 1024 * 1024,
        peakRamMb: 4350,
        peakVramMb: 3400,
        limitations: ['Offline voice dictation runs locally.'],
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
      modelsDir: 'C:\\Users\\test\\ai-core',
      totalUsedBytes: 0,
      activeReferencedBytes: 0,
      reclaimableBytes: 0,
      freeDiskBytes: 80_000 * 1024 * 1024,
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Universal AI Core v3.1.0 Settings UI Contract', () => {
  it('renders 4 main packages, closed-by-default model list & Advanced panel, zero TR language leaks, working Re-detect with anti-spam, and install confirmation', async () => {
    const user = userEvent.setup();
    const snap = createMockSnapshot();
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue(snap);
    const redetectSpy = vi.spyOn(aiClient, 'redetectHardware').mockResolvedValue({
      ...snap,
      hardware: snap.hardware ? { ...snap.hardware, trigger: 'manual' } : null,
    });
    vi.spyOn(aiClient, 'onInstallProgress').mockReturnValue(() => {
      /* noop */
    });
    const installSpy = vi.spyOn(aiClient, 'installPackage').mockResolvedValue({} as never);

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <AiSettingsTab />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('ai-package-card-P03')).toHaveAttribute('aria-pressed', 'true');
    });

    // Zero removed noisy status banner copy
    const tabRoot = screen.getByTestId('ai-settings-tab');
    expect(tabRoot.textContent).not.toMatch(
      /Yerel yapay zekâ henüz kurulmadı|sıfır ücretle çalışır/i,
    );

    // Strictly 4 fixed user-visible packages (Hafif, Dengeli, Güçlü, Maksimum)
    expect(screen.getByTestId('ai-four-packages-grid').querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByTestId('ai-recommended-badge-P03')).toBeInTheDocument();

    // Mandatory persistent package switch note directly visible
    expect(screen.getByTestId('ai-package-switch-note')).toHaveTextContent(
      /Farklı yapay zekâ paketleri farklı modeller içerebilir/i,
    );

    // Model list MUST start collapsed (closed by default) and expand smoothly when clicked
    const modelsToggle = screen.getByTestId('ai-models-list-toggle');
    expect(modelsToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(modelsToggle);
    expect(modelsToggle).toHaveAttribute('aria-expanded', 'true');
    const roPanel = screen.getByTestId('ai-models-readonly');
    expect(roPanel).toHaveTextContent('Qwen3.5 9B (Q4_K_M)');
    expect(roPanel).toHaveTextContent('Meta Omnilingual ASR 300M (INT8)');

    // Zero English language leaks in Turkish UI
    expect(roPanel.textContent).not.toMatch(
      /201 global languages|1,600\+ languages specialist|Verified within safe device limits/i,
    );

    // Advanced settings MUST be closed by default (Section 14.1) and open smoothly on click
    const advToggle = screen.getByTestId('ai-advanced-toggle');
    expect(advToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(advToggle);
    expect(advToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('ai-readonly-profile-id')).toHaveTextContent('P03-V04');
    expect(screen.getByTestId('ai-ollama-section')).toBeInTheDocument();
    expect(screen.getByTestId('ai-advanced-panel').textContent).not.toMatch(/first_run|CPU only/i);

    // Re-detect hardware works with visual confirmation AND prevents rapid click spam
    const redetectBtn = screen.getByTestId('ai-redetect-hardware-btn');
    await user.click(redetectBtn);
    await user.click(redetectBtn);
    await user.click(redetectBtn);
    await waitFor(() => {
      expect(screen.getByTestId('ai-status-feedback')).toHaveTextContent(
        /Donanım profili güncellendi/i,
      );
    });
    expect(redetectSpy).toHaveBeenCalledTimes(1);

    // Clicking Install MUST open explicit portal confirmation dialog with singular package label before downloading
    await user.click(screen.getByTestId('ai-install-trigger-btn'));
    expect(installSpy).not.toHaveBeenCalled();
    const confirmDialog = screen.getByTestId('ai-install-confirm-dialog');
    expect(confirmDialog).toBeInTheDocument();
    expect(confirmDialog.parentElement).toBe(document.body);
    expect(confirmDialog).toHaveTextContent('Seçilen paket');

    await user.click(screen.getByTestId('ai-confirm-install-btn'));
    await waitFor(() => {
      expect(installSpy).toHaveBeenCalledWith('P03', false);
    });

    // Clicking "Neler yapılabilir?" MUST open portal info popup explaining all 5 AI features
    await user.click(screen.getByTestId('ai-capabilities-info-btn'));
    const infoDialog = screen.getByTestId('ai-capabilities-info-dialog');
    expect(infoDialog).toBeInTheDocument();
    expect(infoDialog.parentElement).toBe(document.body);
    expect(infoDialog).toHaveTextContent('Sesli Dikte');
    expect(infoDialog).toHaveTextContent('Akıllı Görev Ayrıştırma');
    expect(infoDialog).toHaveTextContent('Alt Görev Önerisi');
    expect(infoDialog).toHaveTextContent('Günlük Odak Özeti');
    expect(infoDialog).toHaveTextContent('Anlamsal Görev Arama');
    await user.click(screen.getByTestId('ai-capabilities-info-close-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('ai-capabilities-info-dialog')).not.toBeInTheDocument();
    });
  });

  it('requires explicit confirmation dialog before uninstalling an active AI package', async () => {
    const user = userEvent.setup();
    const base = createMockSnapshot();
    const activeSnap: AiCoreSnapshot = {
      ...base,
      activeInstallation: {
        manifestId: 'agm-p02-1234',
        packageId: 'P02',
        referenceProfileId: 'P02-V04',
        installedAt: '2026-12-16T12:10:00Z',
        verified: true,
        healthChecked: true,
        installedAssets: ['qwen3.5-2b-q4km.gguf'],
        manifest: base.resolution!.packages[1]!,
        previousManifestId: null,
        lastError: null,
      },
      storage: { ...base.storage, totalUsedBytes: 2_800_000_000 },
    };
    vi.spyOn(aiClient, 'isSupported').mockReturnValue(true);
    vi.spyOn(aiClient, 'getSnapshot').mockResolvedValue(activeSnap);
    vi.spyOn(aiClient, 'onInstallProgress').mockReturnValue(() => {
      /* noop */
    });
    const uninstallSpy = vi
      .spyOn(aiClient, 'uninstallPackage')
      .mockResolvedValue({ ok: true, removedFiles: 4, freedBytes: 2_800_000_000 });

    render(
      <I18nProvider lang="tr" onChangeLanguage={vi.fn()}>
        <AiSettingsTab />
      </I18nProvider>,
    );

    const quickUninstallBtn = await screen.findByTestId('ai-uninstall-quick-btn');
    await user.click(quickUninstallBtn);
    expect(uninstallSpy).not.toHaveBeenCalled();

    const uninstallDialog = screen.getByTestId('ai-uninstall-confirm-dialog');
    expect(uninstallDialog).toBeInTheDocument();
    await user.click(screen.getByTestId('ai-uninstall-confirm-btn'));

    await waitFor(() => {
      expect(uninstallSpy).toHaveBeenCalledTimes(1);
    });
  });
});
