import { appLockStore } from '../store/appLockStore';
import type {
  AiCoreSnapshot,
  AiDailyBriefResult,
  AiInstallationRecord,
  AiInstallProgressEvent,
  AiManagementMode,
  AiPackageId,
  AiParsedTaskDraft,
  AiProviderBinding,
  AiRuntimePreferences,
  AiSemanticSearchResult,
  AiSubtaskSuggestionResult,
  AiTranscriptionResult,
} from '../types/ai';
import {
  extractRustErrorShape,
  isTauriRuntime,
  subscribeTauriEvent,
  tauriInvoke,
} from './tauriBridge';

async function invokeAi<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) {
    throw new Error('Local AI commands require the Agendamea desktop application.');
  }
  try {
    return await tauriInvoke<T>(cmd, args);
  } catch (err) {
    const shape = extractRustErrorShape(err);
    if (shape?.code === 'APP_LOCKED') {
      if (shape.lock) {
        appLockStore.applyStatus(shape.lock);
      } else {
        appLockStore.setLockedLocal(true);
      }
      const lockedErr = new Error('APP_LOCKED') as Error & { code?: string };
      lockedErr.code = 'APP_LOCKED';
      throw lockedErr;
    }
    if (shape?.code === 'INTERNAL_ERROR') {
      const safeErr = new Error(shape.message?.trim() || 'INTERNAL_ERROR') as Error & {
        code?: string;
      };
      safeErr.code = 'INTERNAL_ERROR';
      throw safeErr;
    }
    if (shape?.message?.trim()) {
      const shapedErr = new Error(shape.message.trim()) as Error & { code?: string };
      if (shape.code) shapedErr.code = shape.code;
      throw shapedErr;
    }
    if (err instanceof Error) throw err;
    throw new Error(String(err));
  }
}

export const aiClient = {
  isSupported(): boolean {
    return isTauriRuntime();
  },

  getSnapshot(detectIfMissing = true): Promise<AiCoreSnapshot> {
    return invokeAi<AiCoreSnapshot>('cmd_ai_get_snapshot', { detectIfMissing });
  },

  redetectHardware(): Promise<AiCoreSnapshot> {
    return invokeAi<AiCoreSnapshot>('cmd_ai_redetect_hardware');
  },

  installPackage(
    packageId: AiPackageId,
    acceptPerformanceRisk = false,
  ): Promise<AiInstallationRecord> {
    return invokeAi<AiInstallationRecord>('cmd_ai_install_package', {
      packageId,
      acceptPerformanceRisk,
    });
  },

  pauseInstall(): Promise<{ ok: boolean }> {
    return invokeAi<{ ok: boolean }>('cmd_ai_pause_install');
  },

  resumeInstall(): Promise<{ ok: boolean }> {
    return invokeAi<{ ok: boolean }>('cmd_ai_resume_install');
  },

  cancelInstall(): Promise<{ ok: boolean }> {
    return invokeAi<{ ok: boolean }>('cmd_ai_cancel_install');
  },

  repairPackage(): Promise<AiInstallationRecord> {
    return invokeAi<AiInstallationRecord>('cmd_ai_repair_package');
  },

  uninstallPackage(): Promise<{ ok: boolean; removedFiles: number; freedBytes: number }> {
    return invokeAi('cmd_ai_uninstall_package');
  },

  cleanupStorage(): Promise<{ ok: boolean; removedFiles: number; freedBytes: number }> {
    return invokeAi('cmd_ai_cleanup_storage');
  },

  updatePreferences(preferences: AiRuntimePreferences): Promise<AiRuntimePreferences> {
    return invokeAi<AiRuntimePreferences>('cmd_ai_update_preferences', { preferences });
  },

  switchMode(mode: AiManagementMode): Promise<AiRuntimePreferences> {
    return invokeAi<AiRuntimePreferences>('cmd_ai_switch_mode', { mode });
  },

  configureOllama(params: {
    baseUrl: string;
    allowRemoteHost?: boolean;
    blockCloudProxy?: boolean;
    taskAssistModel?: string | null;
    semanticSearchModel?: string | null;
  }): Promise<AiProviderBinding> {
    return invokeAi<AiProviderBinding>('cmd_ai_configure_ollama', params);
  },

  testOllamaHealth(modelName: string): Promise<{ ok: boolean; latencyMs: number }> {
    return invokeAi('cmd_ai_test_ollama_health', { modelName });
  },

  exportDiagnostics(): Promise<Record<string, unknown>> {
    return invokeAi('cmd_ai_export_diagnostics');
  },

  unloadModels(): Promise<{ ok: boolean }> {
    return invokeAi('cmd_ai_unload_models');
  },

  parseTask(text: string, locale: string, todayIso: string): Promise<AiParsedTaskDraft> {
    return invokeAi<AiParsedTaskDraft>('cmd_ai_parse_task', { text, locale, todayIso });
  },

  suggestSubtasks(
    title: string,
    notes: string,
    locale: string,
  ): Promise<AiSubtaskSuggestionResult> {
    return invokeAi<AiSubtaskSuggestionResult>('cmd_ai_suggest_subtasks', {
      title,
      notes,
      locale,
    });
  },

  dailyBrief(locale: string, todayIso: string): Promise<AiDailyBriefResult> {
    return invokeAi<AiDailyBriefResult>('cmd_ai_daily_brief', { locale, todayIso });
  },

  transcribeWav(wavBase64: string, language: string): Promise<AiTranscriptionResult> {
    return invokeAi<AiTranscriptionResult>('cmd_ai_transcribe_wav', { wavBase64, language });
  },

  semanticSearch(query: string, topK = 8): Promise<AiSemanticSearchResult> {
    return invokeAi<AiSemanticSearchResult>('cmd_ai_semantic_search', { query, topK });
  },

  onInstallProgress(cb: (event: AiInstallProgressEvent) => void): () => void {
    if (!isTauriRuntime()) {
      return () => {
        /* non-tauri no-op */
      };
    }
    return subscribeTauriEvent<AiInstallProgressEvent>('ai:install-progress', cb);
  },
};
