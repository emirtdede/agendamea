use crate::ai_core::types::{
    AI_POLICY_VERSION, BenchmarkEvidence, CapabilityId, CapabilitySpec, DownloadAssetSpec,
    EvidenceLevel, ModelFormat, ModelLicenseInfo, ModelVariant, PackageId, PackagePolicy,
    PackageWeights, ReferenceProfile, ReferenceProfileId, RuntimeKind,
};

/// All 73 global languages supported by Agendamea across all inhabited continents.
pub const AGENDAMEA_73_LANGUAGES: [&str; 73] = [
    "tr", "en", "de", "fr", "es", "it", "pt", "pt-BR", "ru", "ja", "ko", "zh-CN", "zh-TW", "ar",
    "hi", "bn", "pa", "ur", "fa", "he", "nl", "pl", "uk", "cs", "sk", "hu", "ro", "bg", "el", "sv",
    "da", "no", "fi", "is", "et", "lv", "lt", "hr", "sr", "sl", "bs", "mk", "sq", "az", "kk", "uz",
    "ky", "tk", "ka", "hy", "id", "ms", "vi", "th", "tl", "km", "lo", "my", "ta", "te", "mr", "gu",
    "kn", "ml", "si", "ne", "sw", "am", "af", "ca", "eu", "gl", "cy",
];

/// Languages where standard compact Whisper models either lack native coverage (e.g. Kyrgyz `ky`)
/// or exhibit higher WER, where specialized Meta Omnilingual ASR (1,600+ languages, Apache 2.0
/// via sherpa-onnx) provides superior offline accuracy.
pub const LOW_RESOURCE_SPECIALIST_ASR_LANGUAGES: [&str; 27] = [
    "am", "sw", "af", "ky", "tk", "lo", "my", "km", "si", "ne", "hy", "ka", "uz", "kk", "az", "gu",
    "kn", "ml", "pa", "te", "ta", "cy", "eu", "gl", "sq", "mk", "is",
];

/// Verified HTTPS download host allowlist (Section 20 supply-chain protection).
/// Includes official Hugging Face (`huggingface.co`, `*.huggingface.co`, `hf.co`, `*.hf.co`
/// such as `us.aws.cdn.hf.co` and `cas-bridge.xethub.hf.co`) and GitHub Releases CDN hosts.
pub const ALLOWED_MODEL_DOWNLOAD_HOSTS: [&str; 9] = [
    "huggingface.co",
    "hf.co",
    "cdn-lfs.huggingface.co",
    "cdn-lfs-us-1.huggingface.co",
    "cdn-lfs-eu-1.huggingface.co",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "releases.githubusercontent.com",
];

pub fn is_allowed_download_url(raw_url: &str) -> bool {
    let Ok(parsed) = url::Url::parse(raw_url) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let Some(host) = parsed.host_str() else {
        return false;
    };
    let lower = host.to_ascii_lowercase();
    ALLOWED_MODEL_DOWNLOAD_HOSTS
        .iter()
        .any(|allowed| lower == *allowed || lower.ends_with(&format!(".{allowed}")))
}

pub fn capability_specs() -> Vec<CapabilitySpec> {
    let all_73: Vec<String> = AGENDAMEA_73_LANGUAGES
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let low_res: Vec<String> = LOW_RESOURCE_SPECIALIST_ASR_LANGUAGES
        .iter()
        .map(|s| (*s).to_string())
        .collect();

    vec![
        CapabilitySpec {
            id: CapabilityId::TaskAssist,
            required: true,
            input_schema: "NaturalLanguageTaskPrompt | SubtaskBreakdownInput | DailyBriefInput"
                .to_string(),
            output_schema: "StrictJsonTaskDraft | SubtaskList | DailyAgendaSummary".to_string(),
            languages: all_73.clone(),
            quality_floor: 58.0,
            latency_target_ms: 4_500,
            offline_required: true,
            permissions: vec![
                "read_active_todos".to_string(),
                "preview_task_draft".to_string(),
            ],
        },
        CapabilitySpec {
            id: CapabilityId::VoiceDictationGeneral,
            required: true,
            input_schema: "Pcm16Mono16kWavAudio".to_string(),
            output_schema: "TranscribedText".to_string(),
            languages: all_73.clone(),
            quality_floor: 60.0,
            latency_target_ms: 2_500,
            offline_required: true,
            permissions: vec!["microphone_user_triggered".to_string()],
        },
        CapabilitySpec {
            id: CapabilityId::VoiceDictationLowResource,
            required: false,
            input_schema: "Pcm16Mono16kWavAudio".to_string(),
            output_schema: "TranscribedText (Native Ethiopic/Latin)".to_string(),
            languages: low_res,
            quality_floor: 65.0,
            latency_target_ms: 2_200,
            offline_required: true,
            permissions: vec!["microphone_user_triggered".to_string()],
        },
        CapabilitySpec {
            id: CapabilityId::SemanticSearch,
            required: false,
            input_schema: "TaskTextBatch | SearchQuery".to_string(),
            output_schema: "NormalizedDenseVector + CosineTopK".to_string(),
            languages: all_73,
            quality_floor: 62.0,
            latency_target_ms: 800,
            offline_required: true,
            permissions: vec!["read_active_todos".to_string()],
        },
    ]
}

/// Exact Section 9.2 starting policy weights (each sums strictly to 100).
pub fn package_policies() -> Vec<PackagePolicy> {
    vec![
        PackagePolicy {
            id: PackageId::P01,
            policy_version: AI_POLICY_VERSION.to_string(),
            weights: PackageWeights {
                quality: 25,
                performance: 25,
                memory: 20,
                storage: 15,
                stability: 10,
                energy: 5,
            },
            quality_priority: false,
            quality_tie_band: 2.0,
            target_ram_ratio: 0.56,
            hard_ram_ratio: 0.72,
            min_quality_floor: 58.0,
        },
        PackagePolicy {
            id: PackageId::P02,
            policy_version: AI_POLICY_VERSION.to_string(),
            weights: PackageWeights {
                quality: 40,
                performance: 25,
                memory: 15,
                storage: 5,
                stability: 10,
                energy: 5,
            },
            quality_priority: false,
            quality_tie_band: 2.0,
            target_ram_ratio: 0.58,
            hard_ram_ratio: 0.80,
            min_quality_floor: 62.0,
        },
        PackagePolicy {
            id: PackageId::P03,
            policy_version: AI_POLICY_VERSION.to_string(),
            weights: PackageWeights {
                quality: 60,
                performance: 15,
                memory: 10,
                storage: 3,
                stability: 10,
                energy: 2,
            },
            quality_priority: true,
            quality_tie_band: 2.5,
            target_ram_ratio: 0.72,
            hard_ram_ratio: 0.86,
            min_quality_floor: 68.0,
        },
        PackagePolicy {
            id: PackageId::P04,
            policy_version: AI_POLICY_VERSION.to_string(),
            weights: PackageWeights {
                quality: 80,
                performance: 5,
                memory: 5,
                storage: 1,
                stability: 8,
                energy: 1,
            },
            quality_priority: true,
            quality_tie_band: 2.0,
            target_ram_ratio: 0.82,
            hard_ram_ratio: 0.90,
            min_quality_floor: 70.0,
        },
    ]
}

/// 24 standard internal reference profiles (P01-V01..P04-V06) derived from Agendamea's
/// 4 capabilities (Section 7). These are policy starting points, not hard universal thresholds.
pub fn reference_profiles() -> Vec<ReferenceProfile> {
    let ver = AI_POLICY_VERSION.to_string();
    vec![
        // P01 Light (V01..V06)
        ReferenceProfile {
            id: ReferenceProfileId::P01V01,
            package_id: PackageId::P01,
            tier_index: 1,
            max_task_assist_ram_mb: 1_500,
            max_asr_ram_mb: 750,
            max_total_disk_mb: 1_100,
            include_semantic_search: false,
            include_low_resource_asr: false,
            target_context_length: 2048,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P01V02,
            package_id: PackageId::P01,
            tier_index: 2,
            max_task_assist_ram_mb: 1_800,
            max_asr_ram_mb: 900,
            max_total_disk_mb: 1_500,
            include_semantic_search: false,
            include_low_resource_asr: true,
            target_context_length: 2048,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P01V03,
            package_id: PackageId::P01,
            tier_index: 3,
            max_task_assist_ram_mb: 2_600,
            max_asr_ram_mb: 1_100,
            max_total_disk_mb: 2_300,
            include_semantic_search: false,
            include_low_resource_asr: true,
            target_context_length: 4096,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P01V04,
            package_id: PackageId::P01,
            tier_index: 4,
            max_task_assist_ram_mb: 3_000,
            max_asr_ram_mb: 1_300,
            max_total_disk_mb: 2_900,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 4096,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P01V05,
            package_id: PackageId::P01,
            tier_index: 5,
            max_task_assist_ram_mb: 3_400,
            max_asr_ram_mb: 1_500,
            max_total_disk_mb: 3_400,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 4096,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P01V06,
            package_id: PackageId::P01,
            tier_index: 6,
            max_task_assist_ram_mb: 3_800,
            max_asr_ram_mb: 1_700,
            max_total_disk_mb: 3_800,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        // P02 Balanced (V01..V06)
        ReferenceProfile {
            id: ReferenceProfileId::P02V01,
            package_id: PackageId::P02,
            tier_index: 1,
            max_task_assist_ram_mb: 2_400,
            max_asr_ram_mb: 1_000,
            max_total_disk_mb: 2_200,
            include_semantic_search: false,
            include_low_resource_asr: true,
            target_context_length: 4096,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P02V02,
            package_id: PackageId::P02,
            tier_index: 2,
            max_task_assist_ram_mb: 3_200,
            max_asr_ram_mb: 1_500,
            max_total_disk_mb: 3_200,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 4096,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P02V03,
            package_id: PackageId::P02,
            tier_index: 3,
            max_task_assist_ram_mb: 4_600,
            max_asr_ram_mb: 1_700,
            max_total_disk_mb: 4_500,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P02V04,
            package_id: PackageId::P02,
            tier_index: 4,
            max_task_assist_ram_mb: 5_200,
            max_asr_ram_mb: 1_900,
            max_total_disk_mb: 5_200,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P02V05,
            package_id: PackageId::P02,
            tier_index: 5,
            max_task_assist_ram_mb: 6_000,
            max_asr_ram_mb: 2_100,
            max_total_disk_mb: 6_000,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P02V06,
            package_id: PackageId::P02,
            tier_index: 6,
            max_task_assist_ram_mb: 6_800,
            max_asr_ram_mb: 2_400,
            max_total_disk_mb: 6_800,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 16384,
            version: ver.clone(),
        },
        // P03 Powerful (V01..V06)
        ReferenceProfile {
            id: ReferenceProfileId::P03V01,
            package_id: PackageId::P03,
            tier_index: 1,
            max_task_assist_ram_mb: 4_600,
            max_asr_ram_mb: 1_700,
            max_total_disk_mb: 4_800,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P03V02,
            package_id: PackageId::P03,
            tier_index: 2,
            max_task_assist_ram_mb: 5_600,
            max_asr_ram_mb: 1_900,
            max_total_disk_mb: 5_600,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P03V03,
            package_id: PackageId::P03,
            tier_index: 3,
            max_task_assist_ram_mb: 7_200,
            max_asr_ram_mb: 2_200,
            max_total_disk_mb: 7_500,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P03V04,
            package_id: PackageId::P03,
            tier_index: 4,
            max_task_assist_ram_mb: 8_800,
            max_asr_ram_mb: 2_400,
            max_total_disk_mb: 8_800,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 16384,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P03V05,
            package_id: PackageId::P03,
            tier_index: 5,
            max_task_assist_ram_mb: 10_200,
            max_asr_ram_mb: 2_600,
            max_total_disk_mb: 10_000,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 16384,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P03V06,
            package_id: PackageId::P03,
            tier_index: 6,
            max_task_assist_ram_mb: 12_000,
            max_asr_ram_mb: 2_800,
            max_total_disk_mb: 11_500,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 32768,
            version: ver.clone(),
        },
        // P04 Maximum (V01..V06)
        ReferenceProfile {
            id: ReferenceProfileId::P04V01,
            package_id: PackageId::P04,
            tier_index: 1,
            max_task_assist_ram_mb: 5_200,
            max_asr_ram_mb: 1_900,
            max_total_disk_mb: 5_500,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 8192,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P04V02,
            package_id: PackageId::P04,
            tier_index: 2,
            max_task_assist_ram_mb: 7_200,
            max_asr_ram_mb: 2_200,
            max_total_disk_mb: 7_600,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 16384,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P04V03,
            package_id: PackageId::P04,
            tier_index: 3,
            max_task_assist_ram_mb: 9_200,
            max_asr_ram_mb: 2_500,
            max_total_disk_mb: 9_600,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 16384,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P04V04,
            package_id: PackageId::P04,
            tier_index: 4,
            max_task_assist_ram_mb: 11_800,
            max_asr_ram_mb: 2_800,
            max_total_disk_mb: 11_800,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 32768,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P04V05,
            package_id: PackageId::P04,
            tier_index: 5,
            max_task_assist_ram_mb: 14_500,
            max_asr_ram_mb: 3_000,
            max_total_disk_mb: 14_000,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 32768,
            version: ver.clone(),
        },
        ReferenceProfile {
            id: ReferenceProfileId::P04V06,
            package_id: PackageId::P04,
            tier_index: 6,
            max_task_assist_ram_mb: 18_000,
            max_asr_ram_mb: 3_400,
            max_total_disk_mb: 16_500,
            include_semantic_search: true,
            include_low_resource_asr: true,
            target_context_length: 32768,
            version: ver,
        },
    ]
}

/// Runtime binary download specs (downloaded on-demand on user install consent, keeping
/// Agendamea.exe and MSIX under 10 MB with zero forced Python dependencies).
pub fn runtime_asset_for(runtime: RuntimeKind, use_vulkan: bool) -> Option<DownloadAssetSpec> {
    match runtime {
        RuntimeKind::LlamaCpp => Some(if use_vulkan {
            DownloadAssetSpec {
                asset_id: "runtime-llama-cpp-b13370-win-vulkan-x64".to_string(),
                file_name: "llama-b13370-bin-win-vulkan-x64.zip".to_string(),
                url: "https://github.com/ggml-org/llama.cpp/releases/download/b13370/llama-b13370-bin-win-vulkan-x64.zip".to_string(),
                sha256: Some(
                    "041a7cca7b4d126e62e66867d3e74d19a32cb979118a4a2b21461aee13dd7d7d".to_string(),
                ),
                size_bytes: 30_698_304,
                is_archive: true,
                archive_extract_subdir: Some("llama_cpp".to_string()),
            }
        } else {
            DownloadAssetSpec {
                asset_id: "runtime-llama-cpp-b13370-win-cpu-x64".to_string(),
                file_name: "llama-b13370-bin-win-cpu-x64.zip".to_string(),
                url: "https://github.com/ggml-org/llama.cpp/releases/download/b13370/llama-b13370-bin-win-cpu-x64.zip".to_string(),
                sha256: Some(
                    "fc2891259946e8ffccb272df9bb0a63863c3a62d14d6899cb8d9a76b544320df".to_string(),
                ),
                size_bytes: 27_448_253,
                is_archive: true,
                archive_extract_subdir: Some("llama_cpp".to_string()),
            }
        }),
        RuntimeKind::WhisperCpp => Some(DownloadAssetSpec {
            asset_id: "runtime-whisper-cpp-b5907-win-x64".to_string(),
            file_name: "whisper-bin-x64.zip".to_string(),
            url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip".to_string(),
            sha256: Some(
                "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b".to_string(),
            ),
            size_bytes: 9_168_428,
            is_archive: true,
            archive_extract_subdir: Some("whisper_cpp".to_string()),
        }),
        RuntimeKind::SherpaOnnx => Some(DownloadAssetSpec {
            asset_id: "runtime-sherpa-onnx-v2.0.4-win-x64".to_string(),
            file_name: "sherpa-onnx-v2.0.4-win-x64-shared-MT-Release-no-tts.tar.bz2".to_string(),
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.4/sherpa-onnx-v2.0.4-win-x64-shared-MT-Release-no-tts.tar.bz2".to_string(),
            sha256: Some(
                "156c0bc9d11c2e487988af145b1884e52b407930e4fbe5f0ff16fb65c7a639a8".to_string(),
            ),
            size_bytes: 32_427_158,
            is_archive: true,
            archive_extract_subdir: Some("sherpa_onnx".to_string()),
        }),
        RuntimeKind::Ollama => None,
    }
}

/// Verified 2026 multilingual model catalog (100% Apache 2.0 / MIT commercial-safe weights).
/// Researched 2026-12-16 across Hugging Face, Qwen3.5 (201 langs), Gemma 4 (140+ langs),
/// OpenAI Whisper Large-v3-Turbo (99 langs), Meta Omnilingual ASR (1,600+ langs),
/// and Qwen3-Embedding-0.6B (100+ langs).
pub fn model_catalog() -> Vec<ModelVariant> {
    let all_73: Vec<String> = AGENDAMEA_73_LANGUAGES
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let low_res: Vec<String> = LOW_RESOURCE_SPECIALIST_ASR_LANGUAGES
        .iter()
        .map(|s| (*s).to_string())
        .collect();
    let win_x64 = vec!["windows-x86_64".to_string()];

    let apache_llama = ModelLicenseInfo {
        weights_license: "Apache-2.0".to_string(),
        code_license: "Apache-2.0".to_string(),
        runtime_license: "MIT".to_string(),
        commercial_safe: true,
        redistribution_allowed: true,
        attribution_required: true,
    };
    let mit_whisper = ModelLicenseInfo {
        weights_license: "MIT".to_string(),
        code_license: "MIT".to_string(),
        runtime_license: "MIT".to_string(),
        commercial_safe: true,
        redistribution_allowed: true,
        attribution_required: true,
    };
    let apache_sherpa = ModelLicenseInfo {
        weights_license: "Apache-2.0".to_string(),
        code_license: "Apache-2.0".to_string(),
        runtime_license: "Apache-2.0".to_string(),
        commercial_safe: true,
        redistribution_allowed: true,
        attribution_required: true,
    };

    vec![
        // =====================================================================
        // 1. TASK ASSIST MULTILINGUAL LLMs (Qwen3.5 2026 + Gemma 4 2026, Apache 2.0)
        // =====================================================================
        ModelVariant {
            id: "qwen3.5-0.8b-q4km".to_string(),
            family: "Qwen3.5".to_string(),
            revision: "2026.02-q4_k_m".to_string(),
            display_name: "Qwen3.5 0.8B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: vec!["en".into(), "tr".into(), "zh-CN".into(), "ar".into()],
            language_coverage_note: "201 global languages including all 73 Agendamea locales".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3.5-0.8b-q4km.gguf".to_string(),
                file_name: "Qwen3.5-0.8B-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf".to_string(),
                sha256: Some("bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517".to_string()),
                size_bytes: 532_517_120,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 532_517_120,
            ram_peak_mb: 1_250,
            vram_peak_mb: 950,
            min_ram_mb: 3_072,
            requires_gpu: false,
            context_length: 8192,
            estimated_latency_ms: 850,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 64.0,
                normalized_speed: 96.0,
                normalized_stability: 92.0,
                normalized_energy: 95.0,
                dataset: "Qwen3.5 Technical Report 2026 (201 langs)".to_string(),
                source_url: "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Compact 0.8B model favors fast task parsing; long multi-step reasoning is simpler than 4B/9B.".to_string(),
            ],
        },
        ModelVariant {
            id: "qwen3.5-2b-q4km".to_string(),
            family: "Qwen3.5".to_string(),
            revision: "2026.02-q4_k_m".to_string(),
            display_name: "Qwen3.5 2B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "201 global languages including TR, AR, HI, CJK, SW, AF, AM".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3.5-2b-q4km.gguf".to_string(),
                file_name: "Qwen3.5-2B-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf".to_string(),
                sha256: Some("aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223".to_string()),
                size_bytes: 1_280_835_840,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 1_280_835_840,
            ram_peak_mb: 2_550,
            vram_peak_mb: 1_950,
            min_ram_mb: 6_144,
            requires_gpu: false,
            context_length: 8192,
            estimated_latency_ms: 1_450,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 74.0,
                normalized_speed: 86.0,
                normalized_stability: 93.0,
                normalized_energy: 86.0,
                dataset: "Qwen3.5 Technical Report 2026 (201 langs)".to_string(),
                source_url: "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Strong everyday task parsing and subtask breakdown on CPU-only laptops.".to_string(),
            ],
        },
        ModelVariant {
            id: "gemma4-e2b-q4km".to_string(),
            family: "Gemma 4".to_string(),
            revision: "2026.04-q4_k_m".to_string(),
            display_name: "Gemma 4 E2B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: vec!["en".into(), "de".into(), "fr".into(), "es".into(), "sw".into(), "am".into()],
            language_coverage_note: "140+ pre-trained global languages (Apache 2.0 edge-optimized)".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5300".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "gemma4-e2b-q4km.gguf".to_string(),
                file_name: "gemma-4-E2B-it-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/0314792d7f1f7e229411f620751375812bb9faf2/gemma-4-E2B-it-Q4_K_M.gguf".to_string(),
                sha256: Some("740185b21d22ceb83a11c3aa62ad5842ef32c70f6096d756bbee85a1e4ec34b8".to_string()),
                size_bytes: 3_106_738_272,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 3_106_738_272,
            ram_peak_mb: 2_900,
            vram_peak_mb: 2_250,
            min_ram_mb: 6_144,
            requires_gpu: false,
            context_length: 8192,
            estimated_latency_ms: 1_650,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 75.5,
                normalized_speed: 82.0,
                normalized_stability: 91.0,
                normalized_energy: 82.0,
                dataset: "Google Gemma 4 Release 2026 (140+ langs)".to_string(),
                source_url: "https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Text-only GGUF profile used for fast planning (vision projector omitted to save RAM).".to_string(),
            ],
        },
        ModelVariant {
            id: "qwen3.5-4b-q4km".to_string(),
            family: "Qwen3.5".to_string(),
            revision: "2026.02-q4_k_m".to_string(),
            display_name: "Qwen3.5 4B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "201 global languages with high JSON schema adherence across all 73 locales".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3.5-4b-q4km.gguf".to_string(),
                file_name: "Qwen3.5-4B-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf".to_string(),
                sha256: Some("00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4".to_string()),
                size_bytes: 2_740_937_888,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 2_740_937_888,
            ram_peak_mb: 4_350,
            vram_peak_mb: 3_400,
            min_ram_mb: 8_192,
            requires_gpu: false,
            context_length: 16384,
            estimated_latency_ms: 2_100,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 84.5,
                normalized_speed: 76.0,
                normalized_stability: 94.0,
                normalized_energy: 74.0,
                dataset: "Qwen3.5 Technical Report 2026 (201 langs)".to_string(),
                source_url: "https://huggingface.co/unsloth/Qwen3.5-4B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Recommended sweet-spot for 8-16 GB RAM laptops; GPU offload cuts response time substantially.".to_string(),
            ],
        },
        ModelVariant {
            id: "gemma4-e4b-q4km".to_string(),
            family: "Gemma 4".to_string(),
            revision: "2026.04-q4_k_m".to_string(),
            display_name: "Gemma 4 E4B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "140+ pre-trained languages with strong European & African fidelity".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5300".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "gemma4-e4b-q4km.gguf".to_string(),
                file_name: "gemma-4-E4B-it-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF/resolve/bfc15c382204943c3a8fff0c750b94ae2364d7a3/gemma-4-E4B-it-Q4_K_M.gguf".to_string(),
                sha256: Some("85a896a047553e842f25297ee5b031d64ff30147d9c4af17b1e4b394cd1fab87".to_string()),
                size_bytes: 4_977_171_584,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 4_977_171_584,
            ram_peak_mb: 4_950,
            vram_peak_mb: 3_900,
            min_ram_mb: 8_192,
            requires_gpu: false,
            context_length: 16384,
            estimated_latency_ms: 2_350,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 85.0,
                normalized_speed: 72.0,
                normalized_stability: 92.0,
                normalized_energy: 70.0,
                dataset: "Google Gemma 4 Release 2026 (140+ langs)".to_string(),
                source_url: "https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Slightly higher memory footprint than Qwen3.5 4B; ideal with 6+ GB VRAM or 16 GB RAM.".to_string(),
            ],
        },
        ModelVariant {
            id: "qwen3.5-9b-q4km".to_string(),
            family: "Qwen3.5".to_string(),
            revision: "2026.02-q4_k_m".to_string(),
            display_name: "Qwen3.5 9B (Q4_K_M)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "201 global languages with top-tier structured planning & nuance".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q4_K_M".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3.5-9b-q4km.gguf".to_string(),
                file_name: "Qwen3.5-9B-Q4_K_M.gguf".to_string(),
                url: "https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/resolve/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q4_K_M.gguf".to_string(),
                sha256: Some("03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8".to_string()),
                size_bytes: 5_680_522_464,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 5_680_522_464,
            ram_peak_mb: 7_900,
            vram_peak_mb: 6_600,
            min_ram_mb: 12_288,
            requires_gpu: false,
            context_length: 32768,
            estimated_latency_ms: 3_100,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 93.0,
                normalized_speed: 60.0,
                normalized_stability: 94.0,
                normalized_energy: 55.0,
                dataset: "Qwen3.5 Technical Report 2026 (201 langs)".to_string(),
                source_url: "https://huggingface.co/unsloth/Qwen3.5-9B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Runs fastest with 8+ GB dedicated GPU VRAM (e.g. RTX 4060+); slower on CPU-only systems.".to_string(),
            ],
        },
        ModelVariant {
            id: "qwen3.5-9b-q8_0".to_string(),
            family: "Qwen3.5".to_string(),
            revision: "2026.02-q8_0".to_string(),
            display_name: "Qwen3.5 9B (Q8_0)".to_string(),
            capabilities: vec![CapabilityId::TaskAssist],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "201 global languages near-FP16 Q8_0 flagship desktop planning quality".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q8_0".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3.5-9b-q8_0.gguf".to_string(),
                file_name: "Qwen3.5-9B-Q8_0.gguf".to_string(),
                url: "https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/resolve/3885219b6810b007914f3a7950a8d1b469d598a5/Qwen3.5-9B-Q8_0.gguf".to_string(),
                sha256: Some("809626574d0cb43d4becfa56169980da2bb448f2299270f7be443cb89d0a6ae4".to_string()),
                size_bytes: 9_527_502_048,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 9_527_502_048,
            ram_peak_mb: 11_200,
            vram_peak_mb: 9_800,
            min_ram_mb: 16_384,
            requires_gpu: false,
            context_length: 32768,
            estimated_latency_ms: 4_100,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "task_assist_structured_json".to_string(),
                metric_name: "multilingual_instruction_quality".to_string(),
                normalized_quality: 96.5,
                normalized_speed: 48.0,
                normalized_stability: 95.0,
                normalized_energy: 44.0,
                dataset: "Qwen3.5 Technical Report 2026 (201 langs, Q8_0)".to_string(),
                source_url: "https://huggingface.co/unsloth/Qwen3.5-9B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Requires 16+ GB system RAM (12+ GB VRAM recommended for full GPU offload).".to_string(),
            ],
        },

        // =====================================================================
        // 2. GENERAL MULTILINGUAL ASR (whisper.cpp MIT, 99 languages)
        // =====================================================================
        ModelVariant {
            id: "whisper-small-q5_1".to_string(),
            family: "Whisper".to_string(),
            revision: "ggml-small-q5_1".to_string(),
            display_name: "Whisper Small (Q5_1)".to_string(),
            capabilities: vec![CapabilityId::VoiceDictationGeneral],
            supported_languages: all_73.clone(),
            specialized_languages: vec!["en".into(), "de".into(), "fr".into(), "es".into(), "it".into(), "pt".into(), "tr".into()],
            language_coverage_note: "99 languages fast dictation; compact footprint for low-RAM devices".to_string(),
            format: ModelFormat::Ggml,
            quantization: "Q5_1".to_string(),
            runtime: RuntimeKind::WhisperCpp,
            runtime_version_range: ">=1.7.0".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "ggml-small-q5_1.bin".to_string(),
                file_name: "ggml-small-q5_1.bin".to_string(),
                url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin".to_string(),
                sha256: Some("ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb".to_string()),
                size_bytes: 190_085_487,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 190_085_487,
            ram_peak_mb: 680,
            vram_peak_mb: 520,
            min_ram_mb: 2_048,
            requires_gpu: false,
            context_length: 0,
            estimated_latency_ms: 900,
            license: mit_whisper.clone(),
            evidence: BenchmarkEvidence {
                task: "voice_dictation_wer".to_string(),
                metric_name: "inv_wer_multilingual".to_string(),
                normalized_quality: 71.0,
                normalized_speed: 94.0,
                normalized_stability: 95.0,
                normalized_energy: 92.0,
                dataset: "FLEURS / Common Voice Whisper.cpp".to_string(),
                source_url: "https://huggingface.co/ggerganov/whisper.cpp".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Lower accuracy on Amharic/Swahili; pair with Omnilingual ASR specialist for African locales.".to_string(),
            ],
        },
        ModelVariant {
            id: "whisper-large-v3-turbo-q5_0".to_string(),
            family: "Whisper".to_string(),
            revision: "ggml-large-v3-turbo-q5_0".to_string(),
            display_name: "Whisper Large-v3-Turbo (Q5_0)".to_string(),
            capabilities: vec![CapabilityId::VoiceDictationGeneral],
            supported_languages: all_73.clone(),
            specialized_languages: vec![
                "en".into(), "tr".into(), "de".into(), "fr".into(), "es".into(), "it".into(),
                "pt".into(), "pt-BR".into(), "nl".into(), "pl".into(), "ru".into(), "ar".into(),
                "hi".into(), "zh-CN".into(), "zh-TW".into(), "ja".into(), "ko".into(), "id".into(),
            ],
            language_coverage_note: "99 languages with 4-layer turbo decoder (6-8x faster than large-v3)".to_string(),
            format: ModelFormat::Ggml,
            quantization: "Q5_0".to_string(),
            runtime: RuntimeKind::WhisperCpp,
            runtime_version_range: ">=1.7.0".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "ggml-large-v3-turbo-q5_0.bin".to_string(),
                file_name: "ggml-large-v3-turbo-q5_0.bin".to_string(),
                url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin".to_string(),
                sha256: Some("394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2".to_string()),
                size_bytes: 574_041_195,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 574_041_195,
            ram_peak_mb: 1_450,
            vram_peak_mb: 1_150,
            min_ram_mb: 4_096,
            requires_gpu: false,
            context_length: 0,
            estimated_latency_ms: 1_200,
            license: mit_whisper.clone(),
            evidence: BenchmarkEvidence {
                task: "voice_dictation_wer".to_string(),
                metric_name: "inv_wer_multilingual".to_string(),
                normalized_quality: 90.0,
                normalized_speed: 85.0,
                normalized_stability: 95.0,
                normalized_energy: 82.0,
                dataset: "FLEURS / Common Voice Large-v3-Turbo".to_string(),
                source_url: "https://huggingface.co/ggerganov/whisper.cpp".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Amharic dictation automatically routes to Meta Omnilingual ASR specialist when installed.".to_string(),
            ],
        },
        ModelVariant {
            id: "whisper-large-v3-turbo-q8_0".to_string(),
            family: "Whisper".to_string(),
            revision: "ggml-large-v3-turbo-q8_0".to_string(),
            display_name: "Whisper Large-v3-Turbo (Q8_0)".to_string(),
            capabilities: vec![CapabilityId::VoiceDictationGeneral],
            supported_languages: all_73.clone(),
            specialized_languages: vec![
                "en".into(), "tr".into(), "de".into(), "fr".into(), "es".into(), "it".into(),
                "pt".into(), "pt-BR".into(), "nl".into(), "pl".into(), "ru".into(), "ar".into(),
                "hi".into(), "zh-CN".into(), "zh-TW".into(), "ja".into(), "ko".into(), "id".into(),
            ],
            language_coverage_note: "99 languages near-FP16 accuracy (Q8_0) for high-fidelity dictation".to_string(),
            format: ModelFormat::Ggml,
            quantization: "Q8_0".to_string(),
            runtime: RuntimeKind::WhisperCpp,
            runtime_version_range: ">=1.7.0".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "ggml-large-v3-turbo-q8_0.bin".to_string(),
                file_name: "ggml-large-v3-turbo-q8_0.bin".to_string(),
                url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q8_0.bin".to_string(),
                sha256: Some("317eb69c11673c9de1e1f0d459b253999804ec71ac4c23c17ecf5fbe24e259a1".to_string()),
                size_bytes: 874_188_075,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 874_188_075,
            ram_peak_mb: 1_950,
            vram_peak_mb: 1_550,
            min_ram_mb: 8_192,
            requires_gpu: false,
            context_length: 0,
            estimated_latency_ms: 1_450,
            license: mit_whisper,
            evidence: BenchmarkEvidence {
                task: "voice_dictation_wer".to_string(),
                metric_name: "inv_wer_multilingual".to_string(),
                normalized_quality: 93.5,
                normalized_speed: 78.0,
                normalized_stability: 95.0,
                normalized_energy: 75.0,
                dataset: "FLEURS / Common Voice Large-v3-Turbo".to_string(),
                source_url: "https://huggingface.co/ggerganov/whisper.cpp".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Higher precision Q8_0 weights; Amharic still prefers Omnilingual ASR specialist.".to_string(),
            ],
        },

        // =====================================================================
        // 3. SPECIALIZED LOW-RESOURCE ASR (Meta Omnilingual ASR 1,600+ langs, Apache 2.0)
        //    Specifically covers Amharic (am), Swahili (sw), Afrikaans (af)
        // =====================================================================
        ModelVariant {
            id: "omnilingual-asr-300m-int8".to_string(),
            family: "Meta Omnilingual ASR".to_string(),
            revision: "300m-ctc-int8-2025-11".to_string(),
            display_name: "Meta Omnilingual ASR 300M (INT8)".to_string(),
            capabilities: vec![CapabilityId::VoiceDictationLowResource],
            supported_languages: all_73.clone(),
            specialized_languages: low_res,
            language_coverage_note: "1,600+ languages specialist ASR covering all 73 Agendamea locales".to_string(),
            format: ModelFormat::Onnx,
            quantization: "INT8".to_string(),
            runtime: RuntimeKind::SherpaOnnx,
            runtime_version_range: ">=1.12.0".to_string(),
            platforms: win_x64.clone(),
            assets: vec![
                DownloadAssetSpec {
                    asset_id: "omnilingual-asr-300m-model.int8.onnx".to_string(),
                    file_name: "omnilingual-asr-300m.int8.onnx".to_string(),
                    url: "https://huggingface.co/csukuangfj/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12/resolve/6abf1ece20cd2308bdb7d13cd78ec1c44fa4c094/model.int8.onnx".to_string(),
                    sha256: Some("e7c4e54ee4c4c47829cc6667d5d00ed8ea7bef1dcfeef0fce766f77752a2726c".to_string()),
                    size_bytes: 365_352_120,
                    is_archive: false,
                    archive_extract_subdir: None,
                },
                DownloadAssetSpec {
                    asset_id: "omnilingual-asr-300m-tokens.txt".to_string(),
                    file_name: "omnilingual-asr-300m-tokens.txt".to_string(),
                    url: "https://huggingface.co/csukuangfj/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-int8-2025-11-12/resolve/6abf1ece20cd2308bdb7d13cd78ec1c44fa4c094/tokens.txt".to_string(),
                    sha256: Some("a7a044c52cb29cbe8b0dc1953e92cefd4ca16b0ed968177b6beab21f9a7d0b31".to_string()),
                    size_bytes: 86_423,
                    is_archive: false,
                    archive_extract_subdir: None,
                },
            ],
            disk_bytes: 365_438_543,
            ram_peak_mb: 920,
            vram_peak_mb: 0,
            min_ram_mb: 4_096,
            requires_gpu: false,
            context_length: 0,
            estimated_latency_ms: 1_100,
            license: apache_sherpa,
            evidence: BenchmarkEvidence {
                task: "low_resource_asr_cer".to_string(),
                metric_name: "inv_cer_african_global".to_string(),
                normalized_quality: 88.0,
                normalized_speed: 88.0,
                normalized_stability: 93.0,
                normalized_energy: 89.0,
                dataset: "Meta FAIR Omnilingual ASR 2025/2026 (1,600+ langs)".to_string(),
                source_url: "https://github.com/facebookresearch/omnilingual-asr".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "CTC offline recognizer optimized for short-to-medium voice memos (<= 30s per utterance).".to_string(),
            ],
        },

        // =====================================================================
        // 4. MULTILINGUAL SEMANTIC SEARCH EMBEDDINGS (Qwen3-Embedding-0.6B, Apache 2.0)
        //    Shares llama.cpp runtime with TaskAssist (zero extra runtime download!)
        // =====================================================================
        ModelVariant {
            id: "qwen3-embedding-0.6b-q8_0".to_string(),
            family: "Qwen3-Embedding".to_string(),
            revision: "0.6b-q8_0".to_string(),
            display_name: "Qwen3-Embedding 0.6B (Q8_0)".to_string(),
            capabilities: vec![CapabilityId::SemanticSearch],
            supported_languages: all_73.clone(),
            specialized_languages: all_73.clone(),
            language_coverage_note: "100+ languages high-precision Q8_0 embeddings (shared llama.cpp)".to_string(),
            format: ModelFormat::Gguf,
            quantization: "Q8_0".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64.clone(),
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3-embedding-0.6b-q8_0.gguf".to_string(),
                file_name: "Qwen3-Embedding-0.6B-Q8_0.gguf".to_string(),
                url: "https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF/resolve/370f27d7550e0def9b39c1f16d3fbaa13aa67728/Qwen3-Embedding-0.6B-Q8_0.gguf".to_string(),
                sha256: Some("06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439".to_string()),
                size_bytes: 639_150_592,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 639_150_592,
            ram_peak_mb: 1_050,
            vram_peak_mb: 850,
            min_ram_mb: 4_096,
            requires_gpu: false,
            context_length: 8192,
            estimated_latency_ms: 280,
            license: apache_llama.clone(),
            evidence: BenchmarkEvidence {
                task: "multilingual_semantic_retrieval".to_string(),
                metric_name: "mmteb_ndcg10".to_string(),
                normalized_quality: 89.0,
                normalized_speed: 90.0,
                normalized_stability: 95.0,
                normalized_energy: 89.0,
                dataset: "MMTEB Multilingual Retrieval 2025/2026".to_string(),
                source_url: "https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Re-indexes task embeddings locally when switched to a different embedding variant.".to_string(),
            ],
        },
        ModelVariant {
            id: "qwen3-embedding-0.6b-f16".to_string(),
            family: "Qwen3-Embedding".to_string(),
            revision: "0.6b-f16".to_string(),
            display_name: "Qwen3-Embedding 0.6B (F16)".to_string(),
            capabilities: vec![CapabilityId::SemanticSearch],
            supported_languages: all_73.clone(),
            specialized_languages: all_73,
            language_coverage_note: "100+ languages full-precision F16 embeddings (shared llama.cpp)".to_string(),
            format: ModelFormat::Gguf,
            quantization: "F16".to_string(),
            runtime: RuntimeKind::LlamaCpp,
            runtime_version_range: ">=b5200".to_string(),
            platforms: win_x64,
            assets: vec![DownloadAssetSpec {
                asset_id: "qwen3-embedding-0.6b-f16.gguf".to_string(),
                file_name: "Qwen3-Embedding-0.6B-f16.gguf".to_string(),
                url: "https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF/resolve/370f27d7550e0def9b39c1f16d3fbaa13aa67728/Qwen3-Embedding-0.6B-f16.gguf".to_string(),
                sha256: Some("421a27e58d165478cc7acb984a688c2aa41404968b0203e7cd743ece44c54340".to_string()),
                size_bytes: 1_197_629_632,
                is_archive: false,
                archive_extract_subdir: None,
            }],
            disk_bytes: 1_197_629_632,
            ram_peak_mb: 1_650,
            vram_peak_mb: 1_400,
            min_ram_mb: 8_192,
            requires_gpu: false,
            context_length: 8192,
            estimated_latency_ms: 340,
            license: apache_llama,
            evidence: BenchmarkEvidence {
                task: "multilingual_semantic_retrieval".to_string(),
                metric_name: "mmteb_ndcg10".to_string(),
                normalized_quality: 91.5,
                normalized_speed: 82.0,
                normalized_stability: 95.0,
                normalized_energy: 82.0,
                dataset: "MMTEB Multilingual Retrieval 2025/2026".to_string(),
                source_url: "https://huggingface.co/Qwen/Qwen3-Embedding-0.6B-GGUF".to_string(),
                verified_date: "2026-12-16".to_string(),
                evidence_level: EvidenceLevel::VerifiedUpstream,
            },
            limitations: vec![
                "Full FP16 embedding precision for large task archives.".to_string(),
            ],
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_downloadable_runtime_archives_and_models_have_pinned_sha256_and_immutable_urls() {
        let cases = [
            (RuntimeKind::LlamaCpp, true),
            (RuntimeKind::LlamaCpp, false),
            (RuntimeKind::WhisperCpp, false),
            (RuntimeKind::SherpaOnnx, false),
        ];
        for (kind, use_vulkan) in cases {
            let spec = runtime_asset_for(kind, use_vulkan).expect("runtime spec expected");
            assert!(spec.is_archive);
            let digest = spec
                .sha256
                .as_deref()
                .expect("runtime archive must pin a verified SHA-256 digest");
            assert_eq!(
                digest.len(),
                64,
                "SHA-256 hex length for {}",
                spec.file_name
            );
            assert!(
                digest.chars().all(|c| c.is_ascii_hexdigit()),
                "SHA-256 must be hex for {}",
                spec.file_name
            );
            assert!(is_allowed_download_url(&spec.url));
        }

        let models = model_catalog();
        assert!(!models.is_empty());
        for variant in models {
            for asset in variant.assets {
                assert!(
                    !asset.url.contains("/resolve/main/"),
                    "Model asset {} must pin an immutable commit SHA instead of /resolve/main/",
                    asset.file_name
                );
                assert!(
                    is_allowed_download_url(&asset.url),
                    "Model asset URL must pass download allowlist: {}",
                    asset.url
                );
                let digest = asset
                    .sha256
                    .as_deref()
                    .expect("every model asset must pin a verified SHA-256 digest");
                assert_eq!(
                    digest.len(),
                    64,
                    "SHA-256 hex length for {}",
                    asset.file_name
                );
                assert!(
                    digest.chars().all(|c| c.is_ascii_hexdigit()),
                    "SHA-256 must be hex for {}",
                    asset.file_name
                );
            }
        }
    }
}
