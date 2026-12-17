export type AiCapabilityId =
  | 'task_assist'
  | 'voice_dictation_general'
  | 'voice_dictation_low_resource'
  | 'semantic_search';

export type AiPackageId = 'P01' | 'P02' | 'P03' | 'P04';

export type AiCompatibilityStatus =
  | 'compatible'
  | 'performance_risk'
  | 'temporary_block'
  | 'limited_feature'
  | 'unverified'
  | 'incompatible';

export type AiInstallStage =
  | 'idle'
  | 'awaiting_confirm'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installing'
  | 'testing'
  | 'ready'
  | 'cancelled'
  | 'error';

export type AiManagementMode = 'managed_packs' | 'custom_provider';
export type AiComputePreference = 'auto' | 'cpu_only' | 'gpu_preferred';

export interface AiCpuInfo {
  model: string;
  arch: string;
  physicalCores: number;
  logicalCores: number;
  avx: boolean;
  avx2: boolean;
  avx512: boolean;
  neon: boolean;
}

export interface AiRamInfo {
  totalMb: number;
  osReserveMb: number;
  usableMb: number;
  unifiedMemory: boolean;
}

export interface AiGpuAdapter {
  name: string;
  vendor: string;
  adapterType: 'discrete' | 'integrated' | 'software' | 'unknown';
  dedicatedVramMb: number;
  sharedSystemMb: number;
  backends: string[];
}

export interface AiHardwareProfile {
  schemaVersion: number;
  appVersion: string;
  detectedAt: string;
  trigger: 'first_run' | 'app_update' | 'manual' | 'corrupted_recovery';
  os: string;
  osVersion: string;
  arch: string;
  cpu: AiCpuInfo;
  ram: AiRamInfo;
  gpus: AiGpuAdapter[];
  npu: {
    detected: boolean;
    name: string;
    supportedRuntimes: string[];
    confidence: string;
  };
  storage: {
    modelsDir: string;
    freeDiskMb: number;
    writable: boolean;
  };
  availableRuntimes: string[];
  confidence: string;
  unknownFields: string[];
  sources: string[];
}

export interface AiLiveResources {
  availableRamMb: number;
  freeDiskMb: number;
  checkedAt: string;
}

export interface AiResolvedCapabilityBinding {
  capability: AiCapabilityId;
  variantId: string;
  displayName: string;
  family: string;
  revision: string;
  quantization: string;
  runtime: 'llama_cpp' | 'whisper_cpp' | 'sherpa_onnx' | 'ollama';
  license: string;
  languageCoverageNote: string;
  diskBytes: number;
  peakRamMb: number;
  peakVramMb: number;
  contextLength: number;
  gpuLayers: number;
  threads: number;
  score: number;
  qualityScore: number;
  evidenceLevel: 'verified_upstream' | 'measured_local' | 'conservative_estimate' | 'unverified';
  limitations: string[];
}

export interface AiManifestFilePlan {
  assetId: string;
  fileName: string;
  url: string;
  sha256: string | null;
  sizeBytes: number;
  alreadyInstalled: boolean;
  isRuntime: boolean;
  isArchive: boolean;
  archiveExtractSubdir: string | null;
}

export interface AiResolvedPackageManifest {
  manifestId: string;
  packageId: AiPackageId;
  referenceProfileId: string;
  dynamicConfigId: string;
  compatibility: AiCompatibilityStatus;
  compatibilityReasons: string[];
  isRecommended: boolean;
  equivalentToPackage: AiPackageId | null;
  bindings: AiResolvedCapabilityBinding[];
  missingOptionalCapabilities: AiCapabilityId[];
  files: AiManifestFilePlan[];
  incrementalDownloadBytes: number;
  reusedBytes: number;
  totalDiskBytes: number;
  tempDiskRequiredBytes: number;
  peakRamMb: number;
  peakVramMb: number;
  limitations: string[];
  warnings: string[];
  catalogVersion: string;
  policyVersion: string;
  algorithmVersion: string;
}

export interface AiPackageResolutionSummary {
  catalogVersion: string;
  policyVersion: string;
  algorithmVersion: string;
  recommendedPackage: AiPackageId | null;
  recommendationReason: string;
  packages: AiResolvedPackageManifest[];
}

export interface AiInstallationRecord {
  manifestId: string;
  packageId: AiPackageId;
  referenceProfileId: string;
  installedAt: string;
  verified: boolean;
  healthChecked: boolean;
  installedAssets: string[];
  manifest: AiResolvedPackageManifest;
  previousManifestId: string | null;
  lastError: string | null;
}

export interface AiOllamaModelInfo {
  name: string;
  sizeBytes: number;
  parameterSize: string | null;
  quantizationLevel: string | null;
  family: string | null;
  verifiedCapabilities: string[];
  supportsChat: boolean;
  supportsEmbedding: boolean;
  supportsVision: boolean;
  isRemoteCloudProxy: boolean;
}

export interface AiProviderBinding {
  enabled: boolean;
  baseUrl: string;
  allowRemoteHost: boolean;
  blockCloudProxy: boolean;
  connected: boolean;
  serverVersion: string | null;
  models: AiOllamaModelInfo[];
  taskAssistModel: string | null;
  semanticSearchModel: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export interface AiRuntimePreferences {
  mode: AiManagementMode;
  computePreference: AiComputePreference;
  maxThreads: number | null;
  idleUnloadSeconds: number;
  preferLowResourceAsrForAfrican: boolean;
  semanticSearchEnabled: boolean;
}

export interface AiInstallProgressEvent {
  jobId: string;
  packageId: AiPackageId | null;
  stage: AiInstallStage;
  currentFile: string | null;
  fileIndex: number;
  fileCount: number;
  bytesDownloaded: number;
  bytesTotal: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  resumable: boolean;
  message: string;
  error: string | null;
}

export interface AiStorageSummary {
  modelsDir: string;
  totalUsedBytes: number;
  activeReferencedBytes: number;
  reclaimableBytes: number;
  freeDiskBytes: number;
  missingActiveAssets: string[];
}

export interface AiCoreSnapshot {
  axes: {
    hardware: string;
    catalog: string;
    package: string;
    installJob: AiInstallStage;
    provider: string;
    runtime: string;
    task: string;
    update: string;
  };
  hardware: AiHardwareProfile | null;
  liveResources: AiLiveResources;
  resolution: AiPackageResolutionSummary | null;
  activeInstallation: AiInstallationRecord | null;
  provider: AiProviderBinding;
  preferences: AiRuntimePreferences;
  installProgress: AiInstallProgressEvent;
  storage: AiStorageSummary;
  capabilitiesReady: Record<string, boolean>;
}

export interface AiParsedTaskDraft {
  correctedInput?: string | null;
  title: string;
  priority: 'low' | 'normal' | 'high';
  dueDate: string | null;
  dueTime: string | null;
  tags: string[];
  subtasks: string[];
  notes: string;
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
}

export interface AiSubtaskSuggestionResult {
  subtasks: string[];
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
}

export interface AiDailyBriefResult {
  summary: string;
  focusOrder: string[];
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
}

export interface AiTranscriptionResult {
  text: string;
  language: string;
  engineUsed: string;
  modelUsed: string;
  latencyMs: number;
  fallbackNotice: string | null;
}

export interface AiSemanticSearchResult {
  matches: Array<{ todoId: string; score: number }>;
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
}
