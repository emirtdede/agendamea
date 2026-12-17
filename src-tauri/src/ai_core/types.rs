use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const AI_HARDWARE_SCHEMA_VERSION: u32 = 1;
pub const AI_CATALOG_VERSION: &str = "2026.12.16-v1";
pub const AI_POLICY_VERSION: &str = "3.1.0";
pub const AI_ALGORITHM_VERSION: &str = "3.1.0";

/// Supported Agendamea AI capabilities (Universal AI Core v3.1.0 - Section 2).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CapabilityId {
    /// Natural-language task parsing, subtask breakdown, and daily agenda brief.
    TaskAssist,
    /// Offline speech-to-text for high/medium-resource global languages (Whisper).
    VoiceDictationGeneral,
    /// Specialized offline ASR for low-resource & non-Whisper global languages (Meta Omnilingual ASR, 1,600+ languages).
    VoiceDictationLowResource,
    /// Local multilingual embeddings for hybrid semantic task search (Command Palette).
    SemanticSearch,
}

impl CapabilityId {
    pub const ALL: [CapabilityId; 4] = [
        CapabilityId::TaskAssist,
        CapabilityId::VoiceDictationGeneral,
        CapabilityId::VoiceDictationLowResource,
        CapabilityId::SemanticSearch,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            CapabilityId::TaskAssist => "task_assist",
            CapabilityId::VoiceDictationGeneral => "voice_dictation_general",
            CapabilityId::VoiceDictationLowResource => "voice_dictation_low_resource",
            CapabilityId::SemanticSearch => "semantic_search",
        }
    }

    pub fn is_required(self) -> bool {
        matches!(
            self,
            CapabilityId::TaskAssist | CapabilityId::VoiceDictationGeneral
        )
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilitySpec {
    pub id: CapabilityId,
    pub required: bool,
    pub input_schema: String,
    pub output_schema: String,
    pub languages: Vec<String>,
    pub quality_floor: f64,
    pub latency_target_ms: u64,
    pub offline_required: bool,
    pub permissions: Vec<String>,
}

/// Four fixed user-visible main packages (Section 6).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum PackageId {
    P01,
    P02,
    P03,
    P04,
}

impl PackageId {
    pub const ALL: [PackageId; 4] = [
        PackageId::P01,
        PackageId::P02,
        PackageId::P03,
        PackageId::P04,
    ];

    pub fn code(self) -> &'static str {
        match self {
            PackageId::P01 => "P01",
            PackageId::P02 => "P02",
            PackageId::P03 => "P03",
            PackageId::P04 => "P04",
        }
    }

    pub fn from_code(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "P01" | "LIGHT" | "HAFIF" => Some(PackageId::P01),
            "P02" | "BALANCED" | "DENGELI" => Some(PackageId::P02),
            "P03" | "POWERFUL" | "GUCLU" => Some(PackageId::P03),
            "P04" | "MAXIMUM" | "MAKSIMUM" => Some(PackageId::P04),
            _ => None,
        }
    }
}

/// 24 standard internal reference profile identifiers (Section 7).
/// Read-only in diagnostics; never exposed as user-selectable package choices.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum ReferenceProfileId {
    #[serde(rename = "P01-V01")]
    P01V01,
    #[serde(rename = "P01-V02")]
    P01V02,
    #[serde(rename = "P01-V03")]
    P01V03,
    #[serde(rename = "P01-V04")]
    P01V04,
    #[serde(rename = "P01-V05")]
    P01V05,
    #[serde(rename = "P01-V06")]
    P01V06,
    #[serde(rename = "P02-V01")]
    P02V01,
    #[serde(rename = "P02-V02")]
    P02V02,
    #[serde(rename = "P02-V03")]
    P02V03,
    #[serde(rename = "P02-V04")]
    P02V04,
    #[serde(rename = "P02-V05")]
    P02V05,
    #[serde(rename = "P02-V06")]
    P02V06,
    #[serde(rename = "P03-V01")]
    P03V01,
    #[serde(rename = "P03-V02")]
    P03V02,
    #[serde(rename = "P03-V03")]
    P03V03,
    #[serde(rename = "P03-V04")]
    P03V04,
    #[serde(rename = "P03-V05")]
    P03V05,
    #[serde(rename = "P03-V06")]
    P03V06,
    #[serde(rename = "P04-V01")]
    P04V01,
    #[serde(rename = "P04-V02")]
    P04V02,
    #[serde(rename = "P04-V03")]
    P04V03,
    #[serde(rename = "P04-V04")]
    P04V04,
    #[serde(rename = "P04-V05")]
    P04V05,
    #[serde(rename = "P04-V06")]
    P04V06,
}

impl ReferenceProfileId {
    pub const ALL: [ReferenceProfileId; 24] = [
        Self::P01V01,
        Self::P01V02,
        Self::P01V03,
        Self::P01V04,
        Self::P01V05,
        Self::P01V06,
        Self::P02V01,
        Self::P02V02,
        Self::P02V03,
        Self::P02V04,
        Self::P02V05,
        Self::P02V06,
        Self::P03V01,
        Self::P03V02,
        Self::P03V03,
        Self::P03V04,
        Self::P03V05,
        Self::P03V06,
        Self::P04V01,
        Self::P04V02,
        Self::P04V03,
        Self::P04V04,
        Self::P04V05,
        Self::P04V06,
    ];

    pub fn package_id(self) -> PackageId {
        match self {
            Self::P01V01
            | Self::P01V02
            | Self::P01V03
            | Self::P01V04
            | Self::P01V05
            | Self::P01V06 => PackageId::P01,
            Self::P02V01
            | Self::P02V02
            | Self::P02V03
            | Self::P02V04
            | Self::P02V05
            | Self::P02V06 => PackageId::P02,
            Self::P03V01
            | Self::P03V02
            | Self::P03V03
            | Self::P03V04
            | Self::P03V05
            | Self::P03V06 => PackageId::P03,
            Self::P04V01
            | Self::P04V02
            | Self::P04V03
            | Self::P04V04
            | Self::P04V05
            | Self::P04V06 => PackageId::P04,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::P01V01 => "P01-V01",
            Self::P01V02 => "P01-V02",
            Self::P01V03 => "P01-V03",
            Self::P01V04 => "P01-V04",
            Self::P01V05 => "P01-V05",
            Self::P01V06 => "P01-V06",
            Self::P02V01 => "P02-V01",
            Self::P02V02 => "P02-V02",
            Self::P02V03 => "P02-V03",
            Self::P02V04 => "P02-V04",
            Self::P02V05 => "P02-V05",
            Self::P02V06 => "P02-V06",
            Self::P03V01 => "P03-V01",
            Self::P03V02 => "P03-V02",
            Self::P03V03 => "P03-V03",
            Self::P03V04 => "P03-V04",
            Self::P03V05 => "P03-V05",
            Self::P03V06 => "P03-V06",
            Self::P04V01 => "P04-V01",
            Self::P04V02 => "P04-V02",
            Self::P04V03 => "P04-V03",
            Self::P04V04 => "P04-V04",
            Self::P04V05 => "P04-V05",
            Self::P04V06 => "P04-V06",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HardwareDetectTrigger {
    FirstRun,
    AppUpdate,
    Manual,
    CorruptedRecovery,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub model: String,
    pub arch: String,
    pub physical_cores: u32,
    pub logical_cores: u32,
    pub avx: bool,
    pub avx2: bool,
    pub avx512: bool,
    pub neon: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RamInfo {
    pub total_mb: u64,
    pub os_reserve_mb: u64,
    pub usable_mb: u64,
    pub unified_memory: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GpuAdapterType {
    Discrete,
    Integrated,
    Software,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuAdapter {
    pub name: String,
    pub vendor: String,
    pub adapter_type: GpuAdapterType,
    /// Dedicated VRAM in MiB (never summed across multiple GPUs or with shared system RAM).
    pub dedicated_vram_mb: u64,
    /// Shared system memory reported by DXGI (informational; never double-counted with RAM).
    pub shared_system_mb: u64,
    pub backends: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NpuInfo {
    pub detected: bool,
    pub name: String,
    pub supported_runtimes: Vec<String>,
    pub confidence: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub models_dir: String,
    pub free_disk_mb: u64,
    pub writable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareProfile {
    pub schema_version: u32,
    pub app_version: String,
    pub detected_at: String,
    pub trigger: HardwareDetectTrigger,
    pub os: String,
    pub os_version: String,
    pub arch: String,
    pub cpu: CpuInfo,
    pub ram: RamInfo,
    pub gpus: Vec<GpuAdapter>,
    pub npu: NpuInfo,
    pub storage: StorageInfo,
    pub available_runtimes: Vec<String>,
    pub confidence: String,
    pub unknown_fields: Vec<String>,
    pub sources: Vec<String>,
}

impl HardwareProfile {
    /// Best single discrete or integrated GPU dedicated VRAM without summing across GPUs.
    pub fn primary_gpu(&self) -> Option<&GpuAdapter> {
        self.gpus
            .iter()
            .filter(|g| g.adapter_type == GpuAdapterType::Discrete && g.dedicated_vram_mb >= 1024)
            .max_by_key(|g| g.dedicated_vram_mb)
            .or_else(|| {
                self.gpus
                    .iter()
                    .filter(|g| {
                        g.adapter_type == GpuAdapterType::Integrated && g.dedicated_vram_mb >= 512
                    })
                    .max_by_key(|g| g.dedicated_vram_mb)
            })
    }

    pub fn primary_dedicated_vram_mb(&self) -> u64 {
        self.primary_gpu().map(|g| g.dedicated_vram_mb).unwrap_or(0)
    }

    pub fn has_cuda(&self) -> bool {
        self.gpus
            .iter()
            .any(|g| g.backends.iter().any(|b| b == "cuda"))
    }

    pub fn has_vulkan(&self) -> bool {
        self.gpus
            .iter()
            .any(|g| g.backends.iter().any(|b| b == "vulkan"))
    }
}

/// Lightweight live resource check run before install/inference (not a full hardware scan).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveResourceSnapshot {
    pub available_ram_mb: u64,
    pub free_disk_mb: u64,
    pub checked_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuntimeKind {
    LlamaCpp,
    WhisperCpp,
    SherpaOnnx,
    Ollama,
}

impl RuntimeKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::LlamaCpp => "llama_cpp",
            Self::WhisperCpp => "whisper_cpp",
            Self::SherpaOnnx => "sherpa_onnx",
            Self::Ollama => "ollama",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModelFormat {
    Gguf,
    Ggml,
    Onnx,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceLevel {
    VerifiedUpstream,
    MeasuredLocal,
    ConservativeEstimate,
    Unverified,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelLicenseInfo {
    pub weights_license: String,
    pub code_license: String,
    pub runtime_license: String,
    pub commercial_safe: bool,
    pub redistribution_allowed: bool,
    pub attribution_required: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchmarkEvidence {
    pub task: String,
    pub metric_name: String,
    pub normalized_quality: f64,
    pub normalized_speed: f64,
    pub normalized_stability: f64,
    pub normalized_energy: f64,
    pub dataset: String,
    pub source_url: String,
    pub verified_date: String,
    pub evidence_level: EvidenceLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadAssetSpec {
    pub asset_id: String,
    pub file_name: String,
    pub url: String,
    /// Optional pinned SHA-256 hex digest (when verified upstream; otherwise size + HTTPS host pin + recorded post-fetch digest).
    pub sha256: Option<String>,
    pub size_bytes: u64,
    pub is_archive: bool,
    pub archive_extract_subdir: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelVariant {
    pub id: String,
    pub family: String,
    pub revision: String,
    pub display_name: String,
    pub capabilities: Vec<CapabilityId>,
    pub supported_languages: Vec<String>,
    pub specialized_languages: Vec<String>,
    pub language_coverage_note: String,
    pub format: ModelFormat,
    pub quantization: String,
    pub runtime: RuntimeKind,
    pub runtime_version_range: String,
    pub platforms: Vec<String>,
    pub assets: Vec<DownloadAssetSpec>,
    pub disk_bytes: u64,
    pub ram_peak_mb: u64,
    pub vram_peak_mb: u64,
    pub min_ram_mb: u64,
    pub requires_gpu: bool,
    pub context_length: u32,
    pub estimated_latency_ms: u64,
    pub license: ModelLicenseInfo,
    pub evidence: BenchmarkEvidence,
    pub limitations: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageWeights {
    pub quality: u32,
    pub performance: u32,
    pub memory: u32,
    pub storage: u32,
    pub stability: u32,
    pub energy: u32,
}

impl PackageWeights {
    pub fn total(&self) -> u32 {
        self.quality + self.performance + self.memory + self.storage + self.stability + self.energy
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackagePolicy {
    pub id: PackageId,
    pub policy_version: String,
    pub weights: PackageWeights,
    /// P04 (Maximum) and P03 (Powerful) enforce quality dominance before speed/cost tie-breaking.
    pub quality_priority: bool,
    pub quality_tie_band: f64,
    /// Maximum fraction of usable RAM this policy budgets for a single peak phase.
    pub target_ram_ratio: f64,
    /// Hard physical ceiling ratio (cannot be exceeded even with performance-risk approval).
    pub hard_ram_ratio: f64,
    pub min_quality_floor: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceProfile {
    pub id: ReferenceProfileId,
    pub package_id: PackageId,
    pub tier_index: u8,
    pub max_task_assist_ram_mb: u64,
    pub max_asr_ram_mb: u64,
    pub max_total_disk_mb: u64,
    pub include_semantic_search: bool,
    pub include_low_resource_asr: bool,
    pub target_context_length: u32,
    pub version: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CompatibilityStatus {
    Compatible,
    PerformanceRisk,
    TemporaryBlock,
    LimitedFeature,
    Unverified,
    Incompatible,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CapabilityCapacityReport {
    pub capability: CapabilityId,
    pub status: CompatibilityStatus,
    pub eligible_variant_count: usize,
    pub best_variant_id: Option<String>,
    pub safe_ram_budget_mb: u64,
    pub safe_vram_budget_mb: u64,
    pub expected_quality_band: String,
    pub expected_latency_band: String,
    pub evidence_level: EvidenceLevel,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedCapabilityBinding {
    pub capability: CapabilityId,
    pub variant_id: String,
    pub display_name: String,
    pub family: String,
    pub revision: String,
    pub quantization: String,
    pub runtime: RuntimeKind,
    pub license: String,
    pub language_coverage_note: String,
    pub disk_bytes: u64,
    pub peak_ram_mb: u64,
    pub peak_vram_mb: u64,
    pub context_length: u32,
    pub gpu_layers: i32,
    pub threads: u32,
    pub score: f64,
    pub quality_score: f64,
    pub evidence_level: EvidenceLevel,
    pub limitations: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFilePlan {
    pub asset_id: String,
    pub file_name: String,
    pub url: String,
    pub sha256: Option<String>,
    pub size_bytes: u64,
    pub already_installed: bool,
    pub is_runtime: bool,
    pub is_archive: bool,
    pub archive_extract_subdir: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedPackageManifest {
    pub manifest_id: String,
    pub package_id: PackageId,
    pub reference_profile_id: ReferenceProfileId,
    pub dynamic_config_id: String,
    pub compatibility: CompatibilityStatus,
    pub compatibility_reasons: Vec<String>,
    pub is_recommended: bool,
    pub equivalent_to_package: Option<PackageId>,
    pub bindings: Vec<ResolvedCapabilityBinding>,
    pub missing_optional_capabilities: Vec<CapabilityId>,
    pub files: Vec<ManifestFilePlan>,
    pub incremental_download_bytes: u64,
    pub reused_bytes: u64,
    pub total_disk_bytes: u64,
    pub temp_disk_required_bytes: u64,
    pub peak_ram_mb: u64,
    pub peak_vram_mb: u64,
    pub limitations: Vec<String>,
    pub warnings: Vec<String>,
    pub catalog_version: String,
    pub policy_version: String,
    pub algorithm_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageResolutionSummary {
    pub catalog_version: String,
    pub policy_version: String,
    pub algorithm_version: String,
    pub recommended_package: Option<PackageId>,
    pub recommendation_reason: String,
    pub capability_reports: Vec<CapabilityCapacityReport>,
    pub packages: Vec<ResolvedPackageManifest>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AiManagementMode {
    ManagedPacks,
    CustomProvider,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InstallStage {
    Idle,
    AwaitingConfirm,
    Downloading,
    Paused,
    Verifying,
    Installing,
    Testing,
    Ready,
    Cancelled,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgressEvent {
    pub job_id: String,
    pub package_id: Option<PackageId>,
    pub stage: InstallStage,
    pub current_file: Option<String>,
    pub file_index: usize,
    pub file_count: usize,
    pub bytes_downloaded: u64,
    pub bytes_total: u64,
    pub speed_bytes_per_sec: u64,
    pub eta_seconds: Option<u64>,
    pub resumable: bool,
    pub message: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallationRecord {
    pub manifest_id: String,
    pub package_id: PackageId,
    pub reference_profile_id: ReferenceProfileId,
    pub installed_at: String,
    pub verified: bool,
    pub health_checked: bool,
    pub installed_assets: Vec<String>,
    pub manifest: ResolvedPackageManifest,
    pub previous_manifest_id: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaModelInfo {
    pub name: String,
    pub size_bytes: u64,
    pub parameter_size: Option<String>,
    pub quantization_level: Option<String>,
    pub family: Option<String>,
    /// Verified capabilities from `/api/show` (never guessed from model name alone).
    pub verified_capabilities: Vec<String>,
    pub supports_chat: bool,
    pub supports_embedding: bool,
    pub supports_vision: bool,
    pub is_remote_cloud_proxy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderBinding {
    pub enabled: bool,
    pub base_url: String,
    pub allow_remote_host: bool,
    pub block_cloud_proxy: bool,
    pub connected: bool,
    pub server_version: Option<String>,
    pub models: Vec<OllamaModelInfo>,
    pub task_assist_model: Option<String>,
    pub semantic_search_model: Option<String>,
    pub last_checked_at: Option<String>,
    pub last_error: Option<String>,
}

impl Default for ProviderBinding {
    fn default() -> Self {
        Self {
            enabled: false,
            base_url: "http://127.0.0.1:11434".to_string(),
            allow_remote_host: false,
            block_cloud_proxy: true,
            connected: false,
            server_version: None,
            models: Vec::new(),
            task_assist_model: None,
            semantic_search_model: None,
            last_checked_at: None,
            last_error: None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HardwareComputePreference {
    Auto,
    CpuOnly,
    GpuPreferred,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRuntimePreferences {
    pub mode: AiManagementMode,
    pub compute_preference: HardwareComputePreference,
    pub max_threads: Option<u32>,
    pub idle_unload_seconds: u64,
    pub prefer_low_resource_asr_for_african: bool,
    pub semantic_search_enabled: bool,
}

impl Default for AiRuntimePreferences {
    fn default() -> Self {
        Self {
            mode: AiManagementMode::ManagedPacks,
            compute_preference: HardwareComputePreference::Auto,
            max_threads: None,
            idle_unload_seconds: 120,
            prefer_low_resource_asr_for_african: true,
            semantic_search_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageBlobEntry {
    pub asset_id: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub referenced_by_active: bool,
    pub sha256: String,
    pub verified: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageSummary {
    pub models_dir: String,
    pub total_used_bytes: u64,
    pub active_referenced_bytes: u64,
    pub reclaimable_bytes: u64,
    pub free_disk_bytes: u64,
    pub blobs: Vec<StorageBlobEntry>,
    pub missing_active_assets: Vec<String>,
}

/// Independent state axes snapshot exposed to UI (Section 21).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiStateAxes {
    pub hardware: String,
    pub catalog: String,
    pub package: String,
    pub install_job: InstallStage,
    pub provider: String,
    pub runtime: String,
    pub task: String,
    pub update: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCoreSnapshot {
    pub axes: AiStateAxes,
    pub hardware: Option<HardwareProfile>,
    pub live_resources: LiveResourceSnapshot,
    pub resolution: Option<PackageResolutionSummary>,
    pub active_installation: Option<InstallationRecord>,
    pub provider: ProviderBinding,
    pub preferences: AiRuntimePreferences,
    pub install_progress: InstallProgressEvent,
    pub storage: StorageSummary,
    pub capabilities_ready: BTreeMap<String, bool>,
}

// ============================================================================
// Inference Request / Response Contracts (Sections 17 & 18)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiParsedTaskDraft {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub corrected_input: Option<String>,
    pub title: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub tags: Vec<String>,
    pub subtasks: Vec<String>,
    pub notes: String,
    pub provider_used: String,
    pub model_used: String,
    pub latency_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSubtaskSuggestionResult {
    pub subtasks: Vec<String>,
    pub provider_used: String,
    pub model_used: String,
    pub latency_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiDailyBriefResult {
    pub summary: String,
    pub focus_order: Vec<String>,
    pub provider_used: String,
    pub model_used: String,
    pub latency_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiTranscriptionResult {
    pub text: String,
    pub language: String,
    pub engine_used: String,
    pub model_used: String,
    pub latency_ms: u64,
    pub fallback_notice: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSemanticMatch {
    pub todo_id: String,
    pub score: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSemanticSearchResult {
    pub matches: Vec<AiSemanticMatch>,
    pub provider_used: String,
    pub model_used: String,
    pub latency_ms: u64,
}
