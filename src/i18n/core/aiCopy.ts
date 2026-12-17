import type {
  AiCapabilityId,
  AiInstallProgressEvent,
  AiResolvedCapabilityBinding,
} from '../../types/ai';
import type { LanguageCode } from '../languages';

export interface AiCopyDictionary {
  tabLabel: string;
  pageTitle: string;
  pageSubtitle: string;
  setupButton: string;
  switchPackageButton: string;
  installButton: string;
  reverifyButton: string;
  confirmInstallTitle: string;
  selectedPackageLabel: string;
  confirmInstallButton: string;
  uninstallConfirmTitle: string;
  uninstallConfirmDesc: string;
  uninstallConfirmButton: string;
  whatCanAiDoButton: string;
  infoModalTitle: string;
  infoModalSubtitle: string;
  infoWhereLabel: string;
  infoExampleLabel: string;
  infoDictationTitle: string;
  infoDictationWhere: string;
  infoDictationDesc: string;
  infoDictationExample: string;
  infoSmartParseTitle: string;
  infoSmartParseWhere: string;
  infoSmartParseDesc: string;
  infoSmartParseExample: string;
  infoSubtasksTitle: string;
  infoSubtasksWhere: string;
  infoSubtasksDesc: string;
  infoSubtasksExample: string;
  infoDailyBriefTitle: string;
  infoDailyBriefWhere: string;
  infoDailyBriefDesc: string;
  infoDailyBriefExample: string;
  infoSemanticTitle: string;
  infoSemanticWhere: string;
  infoSemanticDesc: string;
  infoSemanticExample: string;
  infoPrivacyNote: string;
  infoGotItButton: string;
  cancelButton: string;
  pauseButton: string;
  resumeButton: string;
  repairButton: string;
  redetectHardwareButton: string;
  redetectingHardwareButton: string;
  hardwareRedetectedNotice: string;
  recommendedBadge: string;
  activeBadge: string;
  statusNotInstalled: string;
  statusReady: string;
  statusRepairNeeded: string;
  statusCustomProvider: string;
  offlineReadyNote: string;
  packagesSectionTitle: string;
  packagesSectionDesc: string;
  packageP01Name: string;
  packageP01Desc: string;
  packageP02Name: string;
  packageP02Desc: string;
  packageP03Name: string;
  packageP03Desc: string;
  packageP04Name: string;
  packageP04Desc: string;
  packageSwitchNote: string;
  compatCompatible: string;
  compatPerformanceRisk: string;
  compatTemporaryBlock: string;
  compatLimitedFeature: string;
  compatUnverified: string;
  compatIncompatible: string;
  modelsReadOnlyTitle: string;
  modelsReadOnlyHint: string;
  modelsListToggleLabel: string;
  modelsCountUnit: string;
  incrementalDownloadLabel: string;
  reusedAssetsLabel: string;
  totalDiskLabel: string;
  tempDiskLabel: string;
  peakRamLabel: string;
  equivalentNotice: string;
  performanceRiskAck: string;
  capTaskAssist: string;
  capVoiceGeneral: string;
  capVoiceSpecialist: string;
  capSemanticSearch: string;
  coverageQwen35: string;
  coverageQwen35Flagship: string;
  coverageGemma4: string;
  coverageWhisperCompact: string;
  coverageWhisperTurbo: string;
  coverageWhisperTurboQ8: string;
  coverageOmnilingual: string;
  coverageEmbeddingQ8: string;
  coverageEmbeddingF16: string;
  reasonAllVerified: string;
  reasonPerformanceRisk: string;
  reasonDirNotWritable: string;
  reasonDiskInsufficient: string;
  reasonOptionalOmitted: string;
  reasonIncompatible: string;
  warningLowFreeRam: string;
  limitationCompact: string;
  limitationEveryday: string;
  limitationTextOnly: string;
  limitationGpuFaster: string;
  limitationHighRam: string;
  limitationVoiceAfrican: string;
  limitationVoiceShortMemo: string;
  limitationReindexEmbed: string;
  limitationUseLighter: string;
  stageIdle: string;
  stagePreparing: string;
  stageDownloading: string;
  stagePaused: string;
  stageVerifying: string;
  stageInstalling: string;
  stageTesting: string;
  stageReady: string;
  stageCancelled: string;
  stageError: string;
  advancedSettingsTitle: string;
  advancedSettingsHint: string;
  hardwareProfileTitle: string;
  hardwareCpuLabel: string;
  hardwareRamLabel: string;
  hardwareGpuLabel: string;
  hardwareCpuOnlyValue: string;
  hardwareCoresShort: string;
  hardwareThreadsShort: string;
  hardwareDetectedAtLabel: string;
  hardwareTriggerFirstRun: string;
  hardwareTriggerManual: string;
  hardwareTriggerAppUpdate: string;
  hardwareTriggerCorrupted: string;
  hardwareUnknown: string;
  internalProfileReadOnlyLabel: string;
  computePrefLabel: string;
  computeAuto: string;
  computeCpuOnly: string;
  computeGpuPreferred: string;
  storageTitle: string;
  cleanupUnusedButton: string;
  cleanupCompletedPrefix: string;
  uninstallManagedButton: string;
  uninstalledManagedNotice: string;
  exportDiagnosticsButton: string;
  copiedDiagnosticsToast: string;
  modeManagedTitle: string;
  modeCustomTitle: string;
  returnToManagedButton: string;
  ollamaUrlLabel: string;
  ollamaConnectButton: string;
  ollamaRemoteConsentLabel: string;
  ollamaBlockCloudLabel: string;
  ollamaNoAsrNotice: string;
  ollamaTaskModelLabel: string;
  ollamaEmbedModelLabel: string;
  ollamaHealthTestButton: string;
  ollamaHealthOkLabel: string;
  ollamaConnectedLabel: string;
  ollamaDisconnectedLabel: string;
  ollamaCapChat: string;
  ollamaCapEmbedding: string;
  ollamaCapVision: string;
  ollamaCapTools: string;
  errInstallInProgress: string;
  errInstallCancelled: string;
  errRateLimited: string;
  errNetworkDownload: string;
  errDiskOrStorage: string;
  errOllamaUnreachable: string;
  errOllamaRemoteBlocked: string;
  errOllamaHttpsRequired: string;
  errOllamaInvalidUrl: string;
  errMicPermission: string;
  errAudioTooShort: string;
  errNoSpeechDetected: string;
  errDesktopOnly: string;
  errGeneric: string;
  quickAddMicTitle: string;
  quickAddMicListening: string;
  quickAddAiParseTitle: string;
  aiDraftPreviewTitle: string;
  aiApplyDraftButton: string;
  aiSuggestSubtasksButton: string;
  aiApplySubtasksButton: string;
  aiDailyBriefTitle: string;
  aiDailyBriefAction: string;
  aiDailyBriefLoading: string;
  aiDailyBriefEmpty: string;
  semanticMatchBadge: string;
  aiNotInstalledPrompt: string;
  openAiSettingsButton: string;
}

export const EMPTY_AI_COPY: AiCopyDictionary = new Proxy({} as AiCopyDictionary, {
  get(_target, prop) {
    return typeof prop === 'string' ? '' : undefined;
  },
});

let aiCopyBundleResolver: ((lang: LanguageCode) => AiCopyDictionary | undefined) | null = null;

export function registerAiCopyResolver(
  resolver: (lang: LanguageCode) => AiCopyDictionary | undefined,
): void {
  aiCopyBundleResolver = resolver;
}

export function getAiCopy(lang: LanguageCode): AiCopyDictionary {
  return aiCopyBundleResolver?.(lang) ?? EMPTY_AI_COPY;
}

export function localizeCapabilityLabel(cap: AiCapabilityId, copy: AiCopyDictionary): string {
  switch (cap) {
    case 'task_assist':
      return copy.capTaskAssist;
    case 'voice_dictation_general':
      return copy.capVoiceGeneral;
    case 'voice_dictation_low_resource':
      return copy.capVoiceSpecialist;
    case 'semantic_search':
      return copy.capSemanticSearch;
  }
}

/** Localizes model coverage descriptions strictly from variant metadata (zero raw English leaks). */
export function localizeModelCoverage(
  binding: Pick<
    AiResolvedCapabilityBinding,
    'variantId' | 'family' | 'quantization' | 'capability'
  >,
  copy: AiCopyDictionary,
): string {
  const id = binding.variantId.toLowerCase();
  if (id.includes('qwen3.5-9b-q8')) return copy.coverageQwen35Flagship;
  if (id.includes('qwen3.5')) return copy.coverageQwen35;
  if (id.includes('gemma4')) return copy.coverageGemma4;
  if (id.includes('whisper-small')) return copy.coverageWhisperCompact;
  if (id.includes('whisper-large-v3-turbo-q8')) return copy.coverageWhisperTurboQ8;
  if (id.includes('whisper')) return copy.coverageWhisperTurbo;
  if (id.includes('omnilingual')) return copy.coverageOmnilingual;
  if (id.includes('embedding') && id.includes('f16')) return copy.coverageEmbeddingF16;
  if (id.includes('embedding')) return copy.coverageEmbeddingQ8;
  return localizeCapabilityLabel(binding.capability, copy);
}

/** Localizes Rust resolver compatibility reasons into the active UI language. */
export function localizeCompatibilityReason(raw: string, copy: AiCopyDictionary): string {
  const lower = raw.toLowerCase();
  if (lower.includes('all required and optional')) return copy.reasonAllVerified;
  if (lower.includes('may respond slower') || lower.includes('performance')) {
    return copy.reasonPerformanceRisk;
  }
  if (lower.includes('not writable')) return copy.reasonDirNotWritable;
  if (lower.includes('insufficient free disk')) {
    const match = raw.match(/\(([^)]+)\)/);
    if (match?.[1]) {
      // Extract strictly numeric size tokens (e.g. "2.4 GB / 1.1 GB") so zero English words leak into non-English locales.
      const sizeTokens = match[1].match(/\d+(?:[.,]\d+)?\s*(?:KB|MB|GB|TB|B)\b/gi);
      if (sizeTokens && sizeTokens.length > 0) {
        return `${copy.reasonDiskInsufficient} (${sizeTokens.join(' / ')})`;
      }
    }
    return copy.reasonDiskInsufficient;
  }
  if (lower.includes('optional capability')) return copy.reasonOptionalOmitted;
  if (lower.includes('no verified model combination')) return copy.reasonIncompatible;
  if (lower.includes('free ram is temporarily low')) return copy.warningLowFreeRam;
  return copy.reasonAllVerified;
}

/** Localizes model limitations emitted from the verified catalog. */
export function localizeModelLimitation(raw: string, copy: AiCopyDictionary): string {
  const lower = raw.toLowerCase();
  if (lower.includes('0.8b') || lower.includes('compact')) return copy.limitationCompact;
  if (lower.includes('everyday') || lower.includes('sweet-spot')) return copy.limitationEveryday;
  if (lower.includes('text-only')) return copy.limitationTextOnly;
  if (lower.includes('16+ gb')) return copy.limitationHighRam;
  if (lower.includes('vram') || lower.includes('gpu') || lower.includes('slightly higher memory')) {
    return copy.limitationGpuFaster;
  }
  if (lower.includes('amharic') || lower.includes('swahili')) return copy.limitationVoiceAfrican;
  if (lower.includes('30s') || lower.includes('voice memo')) return copy.limitationVoiceShortMemo;
  if (
    lower.includes('re-indexes') ||
    lower.includes('embedding precision') ||
    lower.includes('fp16')
  ) {
    return copy.limitationReindexEmbed;
  }
  if (lower.includes('lighter compatible') || lower.includes('ollama')) {
    return copy.limitationUseLighter;
  }
  return copy.limitationEveryday;
}

/** Localizes install progress stages so raw English Rust messages never leak into UI. */
export function localizeInstallStageMessage(
  progress: Pick<AiInstallProgressEvent, 'stage' | 'currentFile'>,
  copy: AiCopyDictionary,
): string {
  switch (progress.stage) {
    case 'idle':
      return copy.stageIdle;
    case 'downloading':
      return copy.stageDownloading;
    case 'paused':
      return copy.stagePaused;
    case 'verifying':
      return copy.stageVerifying;
    case 'installing':
      return copy.stageInstalling;
    case 'testing':
      return copy.stageTesting;
    case 'ready':
      return copy.stageReady;
    case 'cancelled':
      return copy.stageCancelled;
    case 'error':
      return copy.stageError;
    default:
      return copy.stagePreparing;
  }
}

export function localizeHardwareTrigger(trigger: string, copy: AiCopyDictionary): string {
  switch (trigger) {
    case 'first_run':
      return copy.hardwareTriggerFirstRun;
    case 'manual':
      return copy.hardwareTriggerManual;
    case 'app_update':
      return copy.hardwareTriggerAppUpdate;
    case 'corrupted_recovery':
      return copy.hardwareTriggerCorrupted;
    default:
      return copy.hardwareUnknown;
  }
}

export function localizeOllamaCapability(cap: string, copy: AiCopyDictionary): string {
  const lower = cap.toLowerCase();
  if (lower === 'completion' || lower === 'chat') return copy.ollamaCapChat;
  if (lower === 'embedding') return copy.ollamaCapEmbedding;
  if (lower === 'vision') return copy.ollamaCapVision;
  if (lower === 'tools') return copy.ollamaCapTools;
  return cap;
}

/** Localizes any Rust/WebView AI error into clean, natural user-facing copy (zero English leaks). */
export function localizeAiError(
  err: unknown,
  copy: AiCopyDictionary,
): {
  text: string;
  needsSetup: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('not installed') ||
    lower.includes('requires a managed') ||
    lower.includes('no ollama') ||
    lower.includes('no active ai') ||
    lower.includes('llama-server.exe not found')
  ) {
    return { text: copy.aiNotInstalledPrompt, needsSetup: true };
  }
  if (
    lower.includes('ai_rate_limited') ||
    lower.includes('already processing') ||
    lower.includes('already in progress')
  ) {
    return {
      text: lower.includes('installation') ? copy.errInstallInProgress : copy.errRateLimited,
      needsSetup: false,
    };
  }
  if (lower.includes('cancelled')) {
    return { text: copy.errInstallCancelled, needsSetup: false };
  }
  if (lower.includes('remote ollama host blocked')) {
    return { text: copy.errOllamaRemoteBlocked, needsSetup: false };
  }
  if (lower.includes('require https')) {
    return { text: copy.errOllamaHttpsRequired, needsSetup: false };
  }
  if (
    lower.includes('invalid ollama') ||
    lower.includes('missing a host') ||
    lower.includes('must use http')
  ) {
    return { text: copy.errOllamaInvalidUrl, needsSetup: false };
  }
  if (
    lower.includes('ollama') &&
    (lower.includes('not reachable') || lower.includes('returned http') || lower.includes('failed'))
  ) {
    return { text: copy.errOllamaUnreachable, needsSetup: false };
  }
  if (lower.includes('disk') || lower.includes('writable') || lower.includes('space')) {
    return { text: copy.errDiskOrStorage, needsSetup: false };
  }
  if (
    lower.includes('network') ||
    lower.includes('http ') ||
    lower.includes('download') ||
    lower.includes('interrupted') ||
    lower.includes('timeout')
  ) {
    return { text: copy.errNetworkDownload, needsSetup: false };
  }
  if (
    lower.includes('notallowederror') ||
    lower.includes('notfounderror') ||
    lower.includes('microphone') ||
    lower.includes('getusermedia')
  ) {
    return { text: copy.errMicPermission, needsSetup: false };
  }
  if (lower.includes('desktop application')) {
    return { text: copy.errDesktopOnly, needsSetup: false };
  }
  return { text: copy.errGeneric, needsSetup: false };
}
