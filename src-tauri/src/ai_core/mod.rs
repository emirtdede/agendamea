pub mod catalog;
pub mod downloader;
pub mod hardware;
pub mod provider_ollama;
pub mod resolver;
pub mod runtime;
pub mod storage;
pub mod types;

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tauri::AppHandle;
use tokio::sync::Semaphore;

use crate::ai_core::downloader::{DownloadControl, run_managed_install};
use crate::ai_core::hardware::{load_or_detect_hardware, sample_live_resources};
use crate::ai_core::provider_ollama::{
    probe_ollama, test_ollama_model_health, validate_ollama_url,
};
use crate::ai_core::resolver::resolve_packages;
use crate::ai_core::runtime::InferenceRouter;
use crate::ai_core::storage::AiStorage;
use crate::ai_core::types::{
    AI_ALGORITHM_VERSION, AI_CATALOG_VERSION, AI_POLICY_VERSION, AiCoreSnapshot,
    AiDailyBriefResult, AiManagementMode, AiParsedTaskDraft, AiRuntimePreferences,
    AiSemanticSearchResult, AiStateAxes, AiSubtaskSuggestionResult, AiTranscriptionResult,
    CapabilityId, CompatibilityStatus, HardwareProfile, InstallProgressEvent, InstallStage,
    InstallationRecord, PackageId, ProviderBinding,
};
use crate::error::{AppError, AppResult};
use crate::models::Todo;
use crate::time_util::now_utc_iso_millis as now_iso_utc;

pub struct AiCoreService {
    pub storage: AiStorage,
    pub router: InferenceRouter,
    pub download_control: Arc<DownloadControl>,
    hardware_cache: Mutex<Option<HardwareProfile>>,
    last_manual_redetect: Mutex<Option<Instant>>,
    install_progress: Mutex<InstallProgressEvent>,
    install_running: std::sync::atomic::AtomicBool,
    ollama_probing: std::sync::atomic::AtomicBool,
    lifecycle_lock: tokio::sync::RwLock<()>,
    inference_gate: Semaphore,
    app_version: String,
}

impl AiCoreService {
    /// Zero-cost constructor: performs NO hardware scan, NO model loading, and NO network I/O at startup.
    pub fn new(data_dir: &Path, app_version: &str) -> Self {
        Self {
            storage: AiStorage::new(data_dir),
            router: InferenceRouter::new(),
            download_control: Arc::new(DownloadControl::default()),
            hardware_cache: Mutex::new(None),
            last_manual_redetect: Mutex::new(None),
            install_progress: Mutex::new(InstallProgressEvent {
                job_id: String::new(),
                package_id: None,
                stage: InstallStage::Idle,
                current_file: None,
                file_index: 0,
                file_count: 0,
                bytes_downloaded: 0,
                bytes_total: 0,
                speed_bytes_per_sec: 0,
                eta_seconds: None,
                resumable: false,
                message: String::new(),
                error: None,
            }),
            install_running: std::sync::atomic::AtomicBool::new(false),
            ollama_probing: std::sync::atomic::AtomicBool::new(false),
            lifecycle_lock: tokio::sync::RwLock::new(()),
            inference_gate: Semaphore::new(1),
            app_version: app_version.to_string(),
        }
    }

    /// Loads saved hardware profile or triggers full detection ONLY per Section 4.1 lifecycle rules.
    pub fn ensure_hardware_profile(&self, force_manual: bool) -> HardwareProfile {
        if !force_manual
            && let Ok(guard) = self.hardware_cache.lock()
            && let Some(ref cached) = *guard
            && cached.app_version == self.app_version
        {
            return cached.clone();
        }
        let (profile, _did_scan) =
            load_or_detect_hardware(&self.storage.root_dir, &self.app_version, force_manual);
        if let Ok(mut guard) = self.hardware_cache.lock() {
            *guard = Some(profile.clone());
        }
        profile
    }

    pub fn snapshot(&self, detect_if_missing: bool) -> AiCoreSnapshot {
        let hw = if detect_if_missing {
            Some(self.ensure_hardware_profile(false))
        } else {
            self.hardware_cache.lock().ok().and_then(|g| g.clone())
        };
        let live = sample_live_resources(&self.storage.blobs_dir);
        let prefs = self.storage.load_preferences();
        let active_inst = self.storage.load_active_installation();
        let provider = self.storage.load_provider();
        let storage_summary = self.storage.storage_summary();
        let installed_ids = self.storage.verified_installed_asset_ids();

        let resolution = hw.as_ref().map(|h| {
            resolve_packages(
                h,
                &live,
                &installed_ids,
                prefs.compute_preference,
                prefs.max_threads,
            )
        });

        let install_progress =
            self.install_progress
                .lock()
                .map(|g| g.clone())
                .unwrap_or(InstallProgressEvent {
                    job_id: String::new(),
                    package_id: None,
                    stage: InstallStage::Idle,
                    current_file: None,
                    file_index: 0,
                    file_count: 0,
                    bytes_downloaded: 0,
                    bytes_total: 0,
                    speed_bytes_per_sec: 0,
                    eta_seconds: None,
                    resumable: false,
                    message: String::new(),
                    error: None,
                });

        let mut capabilities_ready = BTreeMap::new();
        for cap in CapabilityId::ALL {
            let ready = match prefs.mode {
                AiManagementMode::ManagedPacks => active_inst.as_ref().is_some_and(|inst| {
                    inst.verified
                        && storage_summary.missing_active_assets.is_empty()
                        && inst.manifest.bindings.iter().any(|b| b.capability == cap)
                }),
                AiManagementMode::CustomProvider => match cap {
                    CapabilityId::TaskAssist => {
                        provider.connected && provider.task_assist_model.is_some()
                    }
                    CapabilityId::SemanticSearch => {
                        provider.connected && provider.semantic_search_model.is_some()
                    }
                    // Audio ASR still uses managed/local Whisper & Omnilingual engines if installed
                    CapabilityId::VoiceDictationGeneral
                    | CapabilityId::VoiceDictationLowResource => {
                        active_inst.as_ref().is_some_and(|inst| {
                            inst.verified
                                && storage_summary.missing_active_assets.is_empty()
                                && inst.manifest.bindings.iter().any(|b| b.capability == cap)
                        })
                    }
                },
            };
            capabilities_ready.insert(cap.as_str().to_string(), ready);
        }

        let pkg_axis = if active_inst.is_none() {
            "not_installed"
        } else if !storage_summary.missing_active_assets.is_empty() {
            "repair_required"
        } else if active_inst
            .as_ref()
            .is_some_and(|i| !i.manifest.missing_optional_capabilities.is_empty())
        {
            "limited"
        } else {
            "active"
        };

        let axes = AiStateAxes {
            hardware: if hw.is_some() {
                "recorded".to_string()
            } else {
                "not_detected".to_string()
            },
            catalog: "verified_offline".to_string(),
            package: pkg_axis.to_string(),
            install_job: install_progress.stage,
            provider: if !provider.enabled {
                "disconnected".to_string()
            } else if provider.connected {
                "ready".to_string()
            } else {
                "unreachable".to_string()
            },
            runtime: if self.router.is_model_loaded() {
                "loaded".to_string()
            } else {
                "idle".to_string()
            },
            task: if self.inference_gate.available_permits() == 0 {
                "running".to_string()
            } else {
                "idle".to_string()
            },
            update: "none".to_string(),
        };

        AiCoreSnapshot {
            axes,
            hardware: hw,
            live_resources: live,
            resolution,
            active_installation: active_inst,
            provider,
            preferences: prefs,
            install_progress,
            storage: storage_summary,
            capabilities_ready,
        }
    }

    pub fn redetect_hardware(&self) -> AiCoreSnapshot {
        // Anti-spam guard: coalesce rapid clicks within 2 seconds while still refreshing live resources
        let should_scan = {
            if let Ok(mut guard) = self.last_manual_redetect.lock() {
                if guard.is_some_and(|prev| prev.elapsed() < Duration::from_secs(2)) {
                    false
                } else {
                    *guard = Some(Instant::now());
                    true
                }
            } else {
                true
            }
        };
        if should_scan {
            let _ = self.ensure_hardware_profile(true);
        }
        self.snapshot(true)
    }

    /// Installs or switches to one of the 4 fixed main packages ONLY after explicit user confirmation
    /// (`accept_performance_risk` required when status is `PerformanceRisk`; `Incompatible` is always blocked).
    pub async fn install_package(
        &self,
        package_id: PackageId,
        accept_performance_risk: bool,
        app: Option<&AppHandle>,
    ) -> AppResult<InstallationRecord> {
        if self
            .install_running
            .swap(true, std::sync::atomic::Ordering::SeqCst)
        {
            return Err(AppError::Validation(
                "An AI package installation is already in progress.".to_string(),
            ));
        }
        let _guard = ResetFlagOnDrop(&self.install_running);

        let hw = self.ensure_hardware_profile(false);
        let live = sample_live_resources(&self.storage.blobs_dir);
        let prefs = self.storage.load_preferences();
        let installed_ids = self.storage.verified_installed_asset_ids();

        let summary = resolve_packages(
            &hw,
            &live,
            &installed_ids,
            prefs.compute_preference,
            prefs.max_threads,
        );
        let manifest = summary
            .packages
            .into_iter()
            .find(|p| p.package_id == package_id)
            .ok_or_else(|| AppError::NotFound("Requested package policy not found.".to_string()))?;

        match manifest.compatibility {
            CompatibilityStatus::Incompatible | CompatibilityStatus::Unverified => {
                return Err(AppError::Validation(
                    manifest
                        .compatibility_reasons
                        .first()
                        .cloned()
                        .unwrap_or_else(|| {
                            "This package is incompatible with your device and cannot be installed."
                                .to_string()
                        }),
                ));
            }
            CompatibilityStatus::TemporaryBlock => {
                return Err(AppError::Validation(
                    manifest
                        .compatibility_reasons
                        .first()
                        .cloned()
                        .unwrap_or_else(|| {
                            "Temporary storage or resource blocker prevents installation."
                                .to_string()
                        }),
                ));
            }
            CompatibilityStatus::PerformanceRisk if !accept_performance_risk => {
                return Err(AppError::Validation(
                    "Explicit user confirmation is required to install a performance-risk package."
                        .to_string(),
                ));
            }
            _ => {}
        }

        // Wait for any active inference/ASR subprocess to finish before swapping binaries/blobs
        let _lifecycle_write = self.lifecycle_lock.write().await;
        // Unload active inference server cleanly and clear crash circuit breaker before swapping blobs
        self.router.unload_all().await;
        self.router.reset_circuit_breaker();

        let record = run_managed_install(
            &self.storage,
            &manifest,
            &self.download_control,
            app,
            |ev| {
                if let Ok(mut g) = self.install_progress.lock() {
                    *g = ev;
                }
            },
        )
        .await?;

        self.router.reset_circuit_breaker();
        Ok(record)
    }

    pub async fn repair_active_package(
        &self,
        app: Option<&AppHandle>,
    ) -> AppResult<InstallationRecord> {
        let active = self.storage.load_active_installation().ok_or_else(|| {
            AppError::NotFound("No active AI package installed to repair.".to_string())
        })?;
        self.install_package(active.package_id, true, app).await
    }

    pub async fn uninstall_managed_package(&self) -> AppResult<(usize, u64)> {
        if self
            .install_running
            .compare_exchange(
                false,
                true,
                std::sync::atomic::Ordering::SeqCst,
                std::sync::atomic::Ordering::SeqCst,
            )
            .is_err()
        {
            return Err(AppError::Validation(
                "Cannot uninstall while an AI package operation is in progress.".to_string(),
            ));
        }
        let _guard = ResetFlagOnDrop(&self.install_running);
        let _lifecycle_write = self.lifecycle_lock.write().await;
        self.router.unload_all().await;
        self.router.reset_circuit_breaker();
        self.storage.clear_active_installation()?;
        self.storage.clear_uninstall_artifacts();
        let cleaned = self.storage.cleanup_unused_blobs()?;
        if let Ok(mut prog) = self.install_progress.lock() {
            prog.stage = InstallStage::Idle;
            prog.package_id = None;
            prog.current_file = None;
            prog.error = None;
            prog.message.clear();
        }
        Ok(cleaned)
    }

    pub async fn cleanup_storage(&self) -> AppResult<(usize, u64)> {
        if self
            .install_running
            .compare_exchange(
                false,
                true,
                std::sync::atomic::Ordering::SeqCst,
                std::sync::atomic::Ordering::SeqCst,
            )
            .is_err()
        {
            return Err(AppError::Validation(
                "Cannot clean AI storage while an installation is in progress.".to_string(),
            ));
        }
        let _guard = ResetFlagOnDrop(&self.install_running);
        let _lifecycle_write = self.lifecycle_lock.write().await;
        let storage = self.storage.clone();
        tokio::task::spawn_blocking(move || storage.cleanup_unused_blobs())
            .await
            .map_err(|e| AppError::Internal(e.to_string()))?
    }

    pub fn update_preferences(
        &self,
        next: AiRuntimePreferences,
    ) -> AppResult<AiRuntimePreferences> {
        let mut clamped = next;
        clamped.idle_unload_seconds = clamped.idle_unload_seconds.clamp(30, 900);
        if let Some(t) = clamped.max_threads {
            clamped.max_threads = Some(t.clamp(1, 32));
        }
        self.storage.save_preferences(&clamped)?;
        Ok(clamped)
    }

    pub async fn configure_and_probe_ollama(
        &self,
        base_url: String,
        allow_remote_host: bool,
        block_cloud_proxy: bool,
        task_assist_model: Option<String>,
        semantic_search_model: Option<String>,
    ) -> AppResult<ProviderBinding> {
        if self
            .ollama_probing
            .swap(true, std::sync::atomic::Ordering::SeqCst)
        {
            return Err(AppError::Validation(
                "AI_RATE_LIMITED: An Ollama connection check is already in progress.".to_string(),
            ));
        }
        let _guard = ResetFlagOnDrop(&self.ollama_probing);
        let validated = validate_ollama_url(&base_url, allow_remote_host)?;
        let mut binding = self.storage.load_provider();
        binding.enabled = true;
        binding.base_url = validated;
        binding.allow_remote_host = allow_remote_host;
        binding.block_cloud_proxy = block_cloud_proxy;
        if task_assist_model.is_some() {
            binding.task_assist_model = task_assist_model;
        }
        if semantic_search_model.is_some() {
            binding.semantic_search_model = semantic_search_model;
        }
        let probed = probe_ollama(binding).await?;
        self.storage.save_provider(&probed)?;
        Ok(probed)
    }

    pub async fn test_ollama_health(&self, model_name: &str) -> AppResult<u64> {
        let binding = self.storage.load_provider();
        test_ollama_model_health(&binding, model_name).await
    }

    pub fn switch_mode(&self, mode: AiManagementMode) -> AppResult<AiRuntimePreferences> {
        let mut prefs = self.storage.load_preferences();
        prefs.mode = mode;
        self.storage.save_preferences(&prefs)?;
        Ok(prefs)
    }

    /// Exports a redacted diagnostic report (zero user tasks, prompts, audio, or credentials - Section 14.1 & 21).
    pub fn build_redacted_diagnostics_report(&self) -> Value {
        let mut snap = self.snapshot(true);
        if let Some(ref mut hw) = snap.hardware {
            hw.storage.models_dir = crate::diagnostics::redact_sensitive(&hw.storage.models_dir);
        }
        json!({
            "generatedAt": now_iso_utc(),
            "appVersion": self.app_version,
            "catalogVersion": AI_CATALOG_VERSION,
            "policyVersion": AI_POLICY_VERSION,
            "algorithmVersion": AI_ALGORITHM_VERSION,
            "axes": snap.axes,
            "hardware": snap.hardware,
            "liveResources": snap.live_resources,
            "recommendedPackage": snap.resolution.as_ref().and_then(|r| r.recommended_package),
            "activeInstallation": snap.active_installation.as_ref().map(|i| json!({
                "manifestId": i.manifest_id,
                "packageId": i.package_id,
                "referenceProfileId": i.reference_profile_id,
                "installedAt": i.installed_at,
                "verified": i.verified,
                "healthChecked": i.health_checked,
                "assetCount": i.installed_assets.len(),
            })),
            "storage": {
                "totalUsedBytes": snap.storage.total_used_bytes,
                "reclaimableBytes": snap.storage.reclaimable_bytes,
                "freeDiskBytes": snap.storage.free_disk_bytes,
                "missingActiveAssets": snap.storage.missing_active_assets,
            },
            "providerSummary": {
                "enabled": snap.provider.enabled,
                "connected": snap.provider.connected,
                "serverVersion": snap.provider.server_version,
                "isRemote": snap.provider.allow_remote_host,
                "modelCount": snap.provider.models.len(),
            },
            "capabilitiesReady": snap.capabilities_ready,
            "privacyNote": "All user tasks, notes, prompts, audio, and personal credentials are excluded by design."
        })
    }

    pub async fn parse_task(
        &self,
        text: &str,
        locale: &str,
        today_iso: &str,
    ) -> AppResult<AiParsedTaskDraft> {
        let _lifecycle_read = self.lifecycle_lock.try_read().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI package maintenance is in progress.".to_string(),
            )
        })?;
        let _permit = self.inference_gate.try_acquire().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI is already processing a request.".to_string(),
            )
        })?;
        let active = self.storage.load_active_installation();
        let provider = self.storage.load_provider();
        let prefs = self.storage.load_preferences();
        self.router
            .parse_task_draft(
                &self.storage,
                active.as_ref(),
                &provider,
                &prefs,
                text,
                locale,
                today_iso,
            )
            .await
    }

    pub async fn suggest_subtasks(
        &self,
        title: &str,
        notes: &str,
        locale: &str,
    ) -> AppResult<AiSubtaskSuggestionResult> {
        let _lifecycle_read = self.lifecycle_lock.try_read().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI package maintenance is in progress.".to_string(),
            )
        })?;
        let _permit = self.inference_gate.try_acquire().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI is already processing a request.".to_string(),
            )
        })?;
        let active = self.storage.load_active_installation();
        let provider = self.storage.load_provider();
        let prefs = self.storage.load_preferences();
        self.router
            .suggest_subtasks(
                &self.storage,
                active.as_ref(),
                &provider,
                &prefs,
                title,
                notes,
                locale,
            )
            .await
    }

    pub async fn daily_brief(
        &self,
        todos: &[Todo],
        locale: &str,
        today_iso: &str,
    ) -> AppResult<AiDailyBriefResult> {
        let _lifecycle_read = self.lifecycle_lock.try_read().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI package maintenance is in progress.".to_string(),
            )
        })?;
        let _permit = self.inference_gate.try_acquire().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI is already processing a request.".to_string(),
            )
        })?;
        let active = self.storage.load_active_installation();
        let provider = self.storage.load_provider();
        let prefs = self.storage.load_preferences();
        self.router
            .generate_daily_brief(
                &self.storage,
                active.as_ref(),
                &provider,
                &prefs,
                todos,
                locale,
                today_iso,
            )
            .await
    }

    pub async fn transcribe_wav(
        &self,
        wav_bytes: &[u8],
        language: &str,
    ) -> AppResult<AiTranscriptionResult> {
        let _lifecycle_read = self.lifecycle_lock.try_read().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI package maintenance is in progress.".to_string(),
            )
        })?;
        let _permit = self.inference_gate.try_acquire().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI is already processing a request.".to_string(),
            )
        })?;
        let active = self.storage.load_active_installation();
        let prefs = self.storage.load_preferences();
        self.router
            .transcribe_wav_audio(&self.storage, active.as_ref(), &prefs, wav_bytes, language)
            .await
    }

    pub async fn semantic_search(
        &self,
        query: &str,
        todos: &[Todo],
        top_k: usize,
    ) -> AppResult<AiSemanticSearchResult> {
        let _lifecycle_read = self.lifecycle_lock.try_read().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI package maintenance is in progress.".to_string(),
            )
        })?;
        let _permit = self.inference_gate.try_acquire().map_err(|_| {
            AppError::Validation(
                "AI_RATE_LIMITED: Local AI is already processing a request.".to_string(),
            )
        })?;
        let active = self.storage.load_active_installation();
        let provider = self.storage.load_provider();
        let prefs = self.storage.load_preferences();
        self.router
            .semantic_search_todos(
                &self.storage,
                active.as_ref(),
                &provider,
                &prefs,
                query,
                todos,
                top_k,
            )
            .await
    }
}

struct ResetFlagOnDrop<'a>(&'a std::sync::atomic::AtomicBool);
impl Drop for ResetFlagOnDrop<'_> {
    fn drop(&mut self) {
        self.0.store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::fs;
    use tempfile::tempdir;

    use super::catalog::{
        AGENDAMEA_73_LANGUAGES, is_allowed_download_url, model_catalog, package_policies,
        reference_profiles,
    };
    use super::hardware::load_or_detect_hardware;
    use super::provider_ollama::validate_ollama_url;
    use super::resolver::{
        hard_eliminate, resolve_packages, resolve_packages_with_catalog,
        verify_73_language_coverage,
    };
    use super::runtime::{
        clean_whisper_transcript, cosine_similarity, extract_json_object, sanitize_parsed_task_json,
    };
    use super::storage::{AiStorage, extract_zip_safely, sanitize_archive_relative_path};
    use super::types::{
        AI_HARDWARE_SCHEMA_VERSION, CapabilityId, CompatibilityStatus, CpuInfo, EvidenceLevel,
        GpuAdapter, GpuAdapterType, HardwareComputePreference, HardwareDetectTrigger,
        HardwareProfile, InstallationRecord, LiveResourceSnapshot, NpuInfo, PackageId, RamInfo,
        ReferenceProfileId, StorageInfo,
    };

    fn make_hw(ram_mb: u64, vram_mb: u64, free_disk_mb: u64) -> HardwareProfile {
        let os_res = if ram_mb >= 16384 { 3072 } else { 1536 };
        let gpus = if vram_mb > 0 {
            vec![GpuAdapter {
                name: "Test Discrete GPU".to_string(),
                vendor: "NVIDIA".to_string(),
                adapter_type: GpuAdapterType::Discrete,
                dedicated_vram_mb: vram_mb,
                shared_system_mb: ram_mb / 2,
                backends: vec!["cuda".to_string(), "vulkan".to_string()],
            }]
        } else {
            vec![GpuAdapter {
                name: "Integrated Graphics".to_string(),
                vendor: "AMD".to_string(),
                adapter_type: GpuAdapterType::Integrated,
                dedicated_vram_mb: 512,
                shared_system_mb: ram_mb / 2,
                backends: vec!["vulkan".to_string()],
            }]
        };
        HardwareProfile {
            schema_version: AI_HARDWARE_SCHEMA_VERSION,
            app_version: "2.0.0".to_string(),
            detected_at: "2026-12-16T00:00:00Z".to_string(),
            trigger: HardwareDetectTrigger::FirstRun,
            os: "windows".to_string(),
            os_version: "Windows 11".to_string(),
            arch: "x86_64".to_string(),
            cpu: CpuInfo {
                model: "Test CPU".to_string(),
                arch: "x86_64".to_string(),
                physical_cores: 8,
                logical_cores: 16,
                avx: true,
                avx2: true,
                avx512: false,
                neon: false,
            },
            ram: RamInfo {
                total_mb: ram_mb,
                os_reserve_mb: os_res,
                usable_mb: ram_mb.saturating_sub(os_res),
                unified_memory: vram_mb == 0,
            },
            gpus,
            npu: NpuInfo {
                detected: false,
                name: "unknown".to_string(),
                supported_runtimes: Vec::new(),
                confidence: "unknown".to_string(),
            },
            storage: StorageInfo {
                models_dir: "C:\\temp\\models".to_string(),
                free_disk_mb,
                writable: true,
            },
            available_runtimes: vec!["llama_cpp_cpu".to_string(), "whisper_cpp_cpu".to_string()],
            confidence: "high".to_string(),
            unknown_fields: Vec::new(),
            sources: vec!["test".to_string()],
        }
    }

    fn make_live(avail_ram_mb: u64, free_disk_mb: u64) -> LiveResourceSnapshot {
        LiveResourceSnapshot {
            available_ram_mb: avail_ram_mb,
            free_disk_mb,
            checked_at: "2026-12-16T00:00:00Z".to_string(),
        }
    }

    #[test]
    fn policy_weights_sum_to_100_and_24_unique_reference_profiles_exist() {
        let policies = package_policies();
        assert_eq!(policies.len(), 4);
        for p in &policies {
            assert_eq!(
                p.weights.total(),
                100,
                "Weights for {:?} must sum to 100",
                p.id
            );
        }

        let profiles = reference_profiles();
        assert_eq!(profiles.len(), 24);
        let unique: BTreeSet<ReferenceProfileId> = profiles.iter().map(|p| p.id).collect();
        assert_eq!(unique.len(), 24);
    }

    #[test]
    fn catalog_covers_all_73_global_languages_including_specialist_asr_languages() {
        let cat = model_catalog();
        assert_eq!(AGENDAMEA_73_LANGUAGES.len(), 73);
        assert!(verify_73_language_coverage(&cat));
        assert!(cat.iter().any(|v| {
            v.capabilities
                .contains(&CapabilityId::VoiceDictationLowResource)
                && v.specialized_languages.iter().any(|l| l == "am")
                && v.specialized_languages.iter().any(|l| l == "sw")
                && v.specialized_languages.iter().any(|l| l == "af")
                && v.specialized_languages.iter().any(|l| l == "ky")
                && v.license.commercial_safe
        }));
    }

    #[test]
    fn hardware_detection_lifecycle_strictly_obeys_4_triggers() {
        let dir = tempdir().unwrap();
        // 1. First run triggers full detection
        let (p1, scanned1) = load_or_detect_hardware(dir.path(), "2.0.0", false);
        assert!(scanned1);
        assert_eq!(p1.trigger, HardwareDetectTrigger::FirstRun);

        // 2. Normal restart uses saved profile (NO full scan!)
        let (p2, scanned2) = load_or_detect_hardware(dir.path(), "2.0.0", false);
        assert!(!scanned2);
        assert_eq!(p2.detected_at, p1.detected_at);

        // 3. App version update triggers single re-detection
        let (p3, scanned3) = load_or_detect_hardware(dir.path(), "2.1.0", false);
        assert!(scanned3);
        assert_eq!(p3.trigger, HardwareDetectTrigger::AppUpdate);
        assert_eq!(p3.app_version, "2.1.0");

        // 4. Manual redetect triggers scan
        let (p4, scanned4) = load_or_detect_hardware(dir.path(), "2.1.0", true);
        assert!(scanned4);
        assert_eq!(p4.trigger, HardwareDetectTrigger::Manual);

        // 5. Corrupted profile recovers safely
        fs::write(dir.path().join("hardware-profile.json"), "{ broken json").unwrap();
        let (p5, scanned5) = load_or_detect_hardware(dir.path(), "2.1.0", false);
        assert!(scanned5);
        assert_eq!(p5.trigger, HardwareDetectTrigger::CorruptedRecovery);
    }

    #[test]
    fn hard_elimination_blocks_non_commercial_and_unverified_candidates_at_any_score() {
        let hw = make_hw(32_768, 12_288, 100_000);
        let mut cat = model_catalog();
        let mut bad = cat[0].clone();
        bad.id = "nc-100-score".to_string();
        bad.license.commercial_safe = false;
        bad.evidence.normalized_quality = 100.0;
        assert!(hard_eliminate(&bad, &["en".into()], 50.0, &hw, 24_000, 12_000).is_err());

        let mut unverified = cat[0].clone();
        unverified.id = "unverified-100".to_string();
        unverified.evidence.evidence_level = EvidenceLevel::Unverified;
        unverified.evidence.normalized_quality = 100.0;
        assert!(hard_eliminate(&unverified, &["en".into()], 50.0, &hw, 24_000, 12_000).is_err());

        cat.push(bad);
        cat.push(unverified);
        let res = resolve_packages_with_catalog(
            &hw,
            &make_live(20_000, 100_000),
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
            &cat,
        );
        for pkg in &res.packages {
            assert!(!pkg.bindings.iter().any(|b| b.variant_id == "nc-100-score"));
            assert!(
                !pkg.bindings
                    .iter()
                    .any(|b| b.variant_id == "unverified-100")
            );
        }
    }

    #[test]
    fn resolver_is_deterministic_and_maximum_prioritizes_verified_quality() {
        let hw_rtx = make_hw(16_384, 8_192, 60_000);
        let live = make_live(10_000, 60_000);
        let res_a = resolve_packages(
            &hw_rtx,
            &live,
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
        );
        let res_b = resolve_packages(
            &hw_rtx,
            &live,
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
        );

        assert_eq!(res_a.recommended_package, Some(PackageId::P03));
        for (a, b) in res_a.packages.iter().zip(res_b.packages.iter()) {
            assert_eq!(a.manifest_id, b.manifest_id);
            assert_eq!(a.reference_profile_id, b.reference_profile_id);
        }

        let p01 = res_a
            .packages
            .iter()
            .find(|p| p.package_id == PackageId::P01)
            .unwrap();
        let p04 = res_a
            .packages
            .iter()
            .find(|p| p.package_id == PackageId::P04)
            .unwrap();
        let p01_llm = p01
            .bindings
            .iter()
            .find(|b| b.capability == CapabilityId::TaskAssist)
            .unwrap();
        let p04_llm = p04
            .bindings
            .iter()
            .find(|b| b.capability == CapabilityId::TaskAssist)
            .unwrap();
        assert!(p04_llm.quality_score >= p01_llm.quality_score);
    }

    #[test]
    fn resolver_handles_low_ram_low_disk_and_shared_blob_deduplication() {
        // Low-RAM CPU laptop (4 GB) -> recommends P01 Light
        let hw_4gb = make_hw(4_096, 0, 20_000);
        let res_4gb = resolve_packages(
            &hw_4gb,
            &make_live(2_500, 20_000),
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
        );
        assert_eq!(res_4gb.recommended_package, Some(PackageId::P01));

        // Insufficient disk space -> TemporaryBlock (not permanent Incompatible!)
        let res_no_disk = resolve_packages(
            &make_hw(16_384, 8_192, 100),
            &make_live(10_000, 100),
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
        );
        assert_eq!(
            res_no_disk.packages[0].compatibility,
            CompatibilityStatus::TemporaryBlock
        );

        // Deduplication: already-installed assets reduce incremental download size
        let mut installed = BTreeSet::new();
        for f in &res_4gb.packages[0].files {
            installed.insert(f.asset_id.clone());
        }
        let res_dedup = resolve_packages(
            &hw_4gb,
            &make_live(2_500, 20_000),
            &installed,
            HardwareComputePreference::Auto,
            None,
        );
        assert_eq!(res_dedup.packages[0].incremental_download_bytes, 0);
        assert!(res_dedup.packages[0].reused_bytes > 0);
    }

    #[test]
    fn security_guards_block_ssrf_untrusted_hosts_and_zip_slip() {
        // Download allowlist (including Hugging Face *.hf.co CDN redirect hosts)
        assert!(is_allowed_download_url(
            "https://huggingface.co/Qwen/model.gguf"
        ));
        assert!(is_allowed_download_url(
            "https://us.aws.cdn.hf.co/xet/model.gguf"
        ));
        assert!(is_allowed_download_url(
            "https://cas-bridge.xethub.hf.co/xet/model.gguf"
        ));
        assert!(!is_allowed_download_url("https://evil-hf.co/model.gguf"));
        assert!(!is_allowed_download_url(
            "http://huggingface.co/Qwen/model.gguf"
        ));
        assert!(!is_allowed_download_url(
            "https://evil.example.com/model.gguf"
        ));

        // Ollama loopback guard
        assert!(validate_ollama_url("http://127.0.0.1:11434", false).is_ok());
        assert!(validate_ollama_url("http://192.168.1.50:11434", false).is_err());
        assert!(validate_ollama_url("http://192.168.1.50:11434", true).is_err()); // requires HTTPS
        assert!(validate_ollama_url("https://ollama.company.internal", true).is_ok());

        // Archive path traversal guard
        assert!(sanitize_archive_relative_path("../evil.dll").is_err());
        assert!(sanitize_archive_relative_path("C:\\Windows\\system32\\x.dll").is_err());
        assert!(sanitize_archive_relative_path("bin/llama-server.exe").is_ok());
    }

    #[test]
    fn storage_atomic_activation_rollback_and_zip_extraction_work() {
        let dir = tempdir().unwrap();
        let storage = AiStorage::new(dir.path());
        storage.ensure_dirs().unwrap();

        let hw = make_hw(16_384, 8_192, 60_000);
        let res = resolve_packages(
            &hw,
            &make_live(10_000, 60_000),
            &BTreeSet::new(),
            HardwareComputePreference::Auto,
            None,
        );
        let rec1 = InstallationRecord {
            manifest_id: res.packages[0].manifest_id.clone(),
            package_id: PackageId::P01,
            reference_profile_id: res.packages[0].reference_profile_id,
            installed_at: "2026-12-16T00:00:00Z".to_string(),
            verified: true,
            health_checked: true,
            installed_assets: Vec::new(),
            manifest: res.packages[0].clone(),
            previous_manifest_id: None,
            last_error: None,
        };
        let rec2 = InstallationRecord {
            manifest_id: res.packages[1].manifest_id.clone(),
            package_id: PackageId::P02,
            reference_profile_id: res.packages[1].reference_profile_id,
            installed_at: "2026-12-16T00:01:00Z".to_string(),
            verified: true,
            health_checked: true,
            installed_assets: Vec::new(),
            manifest: res.packages[1].clone(),
            previous_manifest_id: Some(rec1.manifest_id.clone()),
            last_error: None,
        };

        storage.activate_installation_atomic(&rec1).unwrap();
        storage.activate_installation_atomic(&rec2).unwrap();
        assert_eq!(
            storage.load_active_installation().unwrap().package_id,
            PackageId::P02
        );
        let rolled = storage.rollback_to_previous().unwrap().unwrap();
        assert_eq!(rolled.package_id, PackageId::P01);

        // Invalid tiny zip rejected cleanly
        let bad_zip = dir.path().join("bad.zip");
        fs::write(&bad_zip, b"not a zip").unwrap();
        assert!(extract_zip_safely(&bad_zip, &dir.path().join("out")).is_err());
    }

    #[test]
    fn json_task_sanitizer_and_cosine_similarity_enforce_strict_contracts() {
        let raw = r##"```json
        {"title": "  Submit Microsoft Store v2.0.0  ", "priority": "HIGH", "dueDate": "2026-12-20", "dueTime": "14:30", "tags": ["#release", "store"], "subtasks": ["Run WACK", "Upload MSIX"], "notes": "Verify SHA256"}
        ```"##;
        let parsed = sanitize_parsed_task_json(raw, "fallback").unwrap();
        assert_eq!(parsed.title, "Submit Microsoft Store v2.0.0");
        assert_eq!(parsed.priority, "high");
        assert_eq!(parsed.due_date.as_deref(), Some("2026-12-20"));
        assert_eq!(parsed.due_time.as_deref(), Some("14:30"));
        assert_eq!(parsed.tags, vec!["release", "store"]);
        assert_eq!(parsed.subtasks.len(), 2);

        // Prompt injection malformed date/priority gets safely clamped
        let injected = r#"{"title": "Clean", "priority": "DROP TABLE", "dueDate": "tomorrow", "dueTime": "99:99"}"#;
        let safe = sanitize_parsed_task_json(injected, "fallback").unwrap();
        assert_eq!(safe.priority, "normal");
        assert_eq!(safe.due_date, None);
        assert_eq!(safe.due_time, None);

        assert!((cosine_similarity(&[1.0, 0.0], &[1.0, 0.0]) - 1.0).abs() < 1e-6);
        assert!((cosine_similarity(&[1.0, 0.0], &[0.0, 1.0])).abs() < 1e-6);

        // Qwen3.5 thinking tags stripped cleanly before JSON extraction
        let with_think = "<think>analyze date and priority</think>\n{\"title\": \"Elektrik faturasini ode\", \"priority\": \"high\", \"dueDate\": \"2026-12-17\", \"dueTime\": \"15:00\", \"tags\": [\"fatura\"], \"subtasks\": [], \"notes\": \"\"}";
        let extracted = extract_json_object(with_think).unwrap();
        assert_eq!(extracted["title"], "Elektrik faturasini ode");

        // Whisper non-speech tokens stripped cleanly while preserving spoken text
        assert_eq!(clean_whisper_transcript("[BLANK_AUDIO]\n  "), "");
        assert_eq!(clean_whisper_transcript("(silence)\n[MUSIC]"), "");
        assert_eq!(
            clean_whisper_transcript("  Yarın saat 15'te toplantı var.  \n[BLANK_AUDIO]"),
            "Yarın saat 15'te toplantı var."
        );
    }

    #[test]
    #[ignore = "Downloads real managed AI package (~2.7 GB) and executes all 5 live AI features end-to-end"]
    fn live_e2e_all_five_ai_capabilities() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
        let base_dir = std::env::var("AGENDAMEA_AI_LIVE_E2E_DIR")
            .map(std::path::PathBuf::from)
            .expect("Set AGENDAMEA_AI_LIVE_E2E_DIR before running ignored live E2E test");
        let data_dir = base_dir.join("data");
        fs::create_dir_all(&data_dir).unwrap();

        let ai = super::AiCoreService::new(&data_dir, "2.0.0");
        let snap0 = ai.snapshot(true);
        println!(
            "[E2E 0] Hardware detected: RAM={} MB, GPUs={}, recommended={:?}",
            snap0.hardware.as_ref().map(|h| h.ram.total_mb).unwrap_or(0),
            snap0.hardware.as_ref().map(|h| h.gpus.len()).unwrap_or(0),
            snap0
                .resolution
                .as_ref()
                .and_then(|r| r.recommended_package)
        );

        // 1. Live download + SHA-256/magic verification + archive extraction + atomic activation
        let inst = ai
            .install_package(PackageId::P01, true, None)
            .await
            .expect("P01 live managed install must succeed");
        println!(
            "[E2E 1] Installed {:?} ({}) with {} assets",
            inst.package_id,
            inst.reference_profile_id.as_str(),
            inst.installed_assets.len()
        );
        assert!(inst.verified && inst.health_checked);

        let snap1 = ai.snapshot(false);
        assert_eq!(
            snap1.capabilities_ready.get("task_assist").copied(),
            Some(true)
        );
        assert_eq!(
            snap1
                .capabilities_ready
                .get("voice_dictation_general")
                .copied(),
            Some(true)
        );

        // 2. Live Offline Voice Dictation (Whisper.cpp)
        let wav_path = base_dir.join("dictation_sample_en.wav");
        let wav_bytes = fs::read(&wav_path).expect("Expected dictation_sample_en.wav fixture");
        let whisper_res = ai
            .transcribe_wav(&wav_bytes, "en")
            .await
            .expect("Live Whisper transcription must succeed");
        println!(
            "[E2E 2] Whisper ({}, {} ms): {:?}",
            whisper_res.model_used, whisper_res.latency_ms, whisper_res.text
        );
        assert_eq!(whisper_res.engine_used, "whisper_cpp");
        let w_lower = whisper_res.text.to_ascii_lowercase();
        assert!(
            w_lower.contains("invoice") || w_lower.contains("tomorrow") || w_lower.contains("client"),
            "Unexpected Whisper transcript: {}",
            whisper_res.text
        );

        // 3. Live African Specialist Dictation (Meta Omnilingual ASR via sherpa-onnx-offline.exe)
        let omni_res = ai
            .transcribe_wav(&wav_bytes, "sw")
            .await
            .expect("Live Omnilingual ASR transcription must succeed");
        println!(
            "[E2E 3] Specialist ASR ({}, engine={}, {} ms): {:?} (fallback={:?})",
            omni_res.model_used,
            omni_res.engine_used,
            omni_res.latency_ms,
            omni_res.text,
            omni_res.fallback_notice
        );
        if snap1
            .capabilities_ready
            .get("voice_dictation_low_resource")
            .copied()
            .unwrap_or(false)
        {
            assert_eq!(omni_res.engine_used, "sherpa_onnx_omnilingual_asr");
            assert!(omni_res.fallback_notice.is_none());
        }

        // 4. Live AI Smart Task Parse (Turkish natural language -> structured JSON)
        let parsed = ai
            .parse_task(
                "Yarın saat 14:30 acil müşteri faturasını gönder #finans",
                "tr",
                "2026-12-16",
            )
            .await
            .expect("Live AI parse_task must succeed");
        println!(
            "[E2E 4] Smart Parse ({}, {} ms): title={:?}, priority={}, due={:?} {:?}, tags={:?}, subtasks={:?}",
            parsed.model_used,
            parsed.latency_ms,
            parsed.title,
            parsed.priority,
            parsed.due_date,
            parsed.due_time,
            parsed.tags,
            parsed.subtasks
        );
        assert!(!parsed.title.is_empty());
        assert_eq!(parsed.priority, "high");
        assert_eq!(parsed.due_time.as_deref(), Some("14:30"));

        // 5. Live AI Subtask Breakdown (Turkish)
        let subtasks = ai
            .suggest_subtasks("Taşınma hazırlığı", "Yeni eve geçiş", "tr")
            .await
            .expect("Live AI suggest_subtasks must succeed");
        println!(
            "[E2E 5] Subtasks ({}, {} ms): {:?}",
            subtasks.model_used, subtasks.latency_ms, subtasks.subtasks
        );
        assert!(!subtasks.subtasks.is_empty());

        // 6. Live AI Daily Focus Brief (Turkish)
        let make_todo = |id: &str, title: &str, notes: &str, priority: &str, due: Option<&str>| {
            crate::models::Todo {
                id: id.to_string(),
                title: title.to_string(),
                notes: notes.to_string(),
                completed: false,
                important: priority == "high",
                pinned: false,
                priority: priority.to_string(),
                start_date: None,
                due_date: due.map(String::from),
                due_time: None,
                tags: Vec::new(),
                category_id: None,
                sort_order: 0,
                created_at: "2026-12-16T09:00:00Z".to_string(),
                updated_at: "2026-12-16T09:00:00Z".to_string(),
                deleted_at: None,
                subtasks: Vec::new(),
            }
        };
        let sample_todos = vec![
            make_todo(
                "todo-dentist",
                "Dişçi randevusu",
                "Kontrol ve temizlik muayenesi",
                "normal",
                Some("2026-12-18"),
            ),
            make_todo(
                "todo-bill",
                "Elektrik faturasını öde",
                "Son ödeme tarihi bugün",
                "high",
                Some("2026-12-16"),
            ),
            make_todo(
                "todo-tires",
                "Kış lastiklerini değiştir",
                "Servis randevusu al",
                "low",
                Some("2026-12-22"),
            ),
        ];

        let brief = ai
            .daily_brief(&sample_todos, "tr", "2026-12-16")
            .await
            .expect("Live AI daily_brief must succeed");
        println!(
            "[E2E 6] Daily Brief ({}, {} ms): summary={:?}, focus={:?}",
            brief.model_used, brief.latency_ms, brief.summary, brief.focus_order
        );
        assert!(!brief.summary.is_empty());
        assert!(!brief.focus_order.is_empty());

        // 7. Live AI Semantic Search (Qwen3-Embedding-0.6B: "doktor sağlık kontrolü" -> "Dişçi randevusu")
        let sem = ai
            .semantic_search("doktor sağlık kontrolü", &sample_todos, 5)
            .await
            .expect("Live AI semantic_search must succeed");
        println!(
            "[E2E 7] Semantic Search ({}, {} ms): {:?}",
            sem.model_used, sem.latency_ms, sem.matches
        );
        assert!(
            sem.matches
                .first()
                .is_some_and(|m| m.todo_id == "todo-dentist"),
            "Expected todo-dentist as top semantic match, got {:?}",
            sem.matches
        );

        let report = serde_json::json!({
            "installedPackage": inst.package_id,
            "profile": inst.reference_profile_id,
            "whisper": whisper_res,
            "omnilingual": omni_res,
            "parseTask": parsed,
            "suggestSubtasks": subtasks,
            "dailyBrief": brief,
            "semanticSearch": sem,
        });
        fs::write(
            base_dir.join("live_e2e_report.json"),
            serde_json::to_string_pretty(&report).unwrap(),
        )
        .unwrap();

        // 8. Live Clean Uninstall verification (stops llama-server, removes all blobs, runtimes, cache)
        let (removed_files, freed_bytes) = ai
            .uninstall_managed_package()
            .await
            .expect("Live AI uninstall must succeed");
        println!(
            "[E2E 8] Uninstalled cleanly: removedFiles={}, freedBytes={}",
            removed_files, freed_bytes
        );
        assert!(removed_files > 0);
        assert!(freed_bytes > 500_000_000);
        assert!(!ai.storage.root_dir.join("active-installation.json").exists());
        assert!(!ai.storage.root_dir.join("previous-installation.json").exists());
        assert!(!ai.storage.root_dir.join("embeddings-cache.json").exists());
        let snap_after = ai.snapshot(false);
        assert!(snap_after.active_installation.is_none());
        assert_eq!(snap_after.storage.total_used_bytes, 0);
        });
    }
}
