use std::collections::{BTreeMap, BTreeSet};

use sha2::{Digest, Sha256};

use crate::ai_core::catalog::{
    AGENDAMEA_73_LANGUAGES, capability_specs, is_allowed_download_url, model_catalog,
    package_policies, reference_profiles, runtime_asset_for,
};
use crate::ai_core::types::{
    AI_ALGORITHM_VERSION, AI_CATALOG_VERSION, AI_POLICY_VERSION, CapabilityCapacityReport,
    CapabilityId, CompatibilityStatus, EvidenceLevel, HardwareComputePreference, HardwareProfile,
    LiveResourceSnapshot, ManifestFilePlan, ModelVariant, PackageId, PackagePolicy,
    PackageResolutionSummary, ReferenceProfile, ReferenceProfileId, ResolvedCapabilityBinding,
    ResolvedPackageManifest, RuntimeKind,
};

#[derive(Debug, Clone)]
struct CandidateEvaluation<'a> {
    variant: &'a ModelVariant,
    gpu_layers: i32,
    threads: u32,
    ctx_size: u32,
    effective_ram_mb: u64,
    effective_vram_mb: u64,
    weighted_score: f64,
    quality_score: f64,
    performance_risk: bool,
    warnings: Vec<String>,
}

/// Evaluates all 4 capabilities independently, solves all 4 main packages across the 24
/// reference profiles plus dynamic runtime configurations, deduplicates shared files,
/// detects package equivalences, and chooses the device-recommended package dynamically.
pub fn resolve_packages(
    hardware: &HardwareProfile,
    live: &LiveResourceSnapshot,
    installed_asset_ids: &BTreeSet<String>,
    compute_pref: HardwareComputePreference,
    max_threads_override: Option<u32>,
) -> PackageResolutionSummary {
    let catalog = model_catalog();
    resolve_packages_with_catalog(
        hardware,
        live,
        installed_asset_ids,
        compute_pref,
        max_threads_override,
        &catalog,
    )
}

pub fn resolve_packages_with_catalog(
    hardware: &HardwareProfile,
    live: &LiveResourceSnapshot,
    installed_asset_ids: &BTreeSet<String>,
    compute_pref: HardwareComputePreference,
    max_threads_override: Option<u32>,
    catalog: &[ModelVariant],
) -> PackageResolutionSummary {
    let specs = capability_specs();
    let policies = package_policies();
    let profiles = reference_profiles();

    // 1. Independent per-capability capacity assessment (Section 5)
    let capability_reports: Vec<CapabilityCapacityReport> = specs
        .iter()
        .map(|spec| {
            assess_capability_capacity(
                spec.id,
                hardware,
                catalog,
                compute_pref,
                max_threads_override,
            )
        })
        .collect();

    // 2. Solve each of the 4 fixed main packages (P01..P04) across its 6 reference profiles + dynamic configs
    let mut manifests: Vec<ResolvedPackageManifest> = policies
        .iter()
        .map(|policy| {
            let pkg_profiles: Vec<&ReferenceProfile> = profiles
                .iter()
                .filter(|p| p.package_id == policy.id)
                .collect();
            solve_single_package(
                policy,
                &pkg_profiles,
                hardware,
                live,
                installed_asset_ids,
                compute_pref,
                max_threads_override,
                catalog,
            )
        })
        .collect();

    // 3. Detect equivalent manifests across main packages so users are never misled by identical tiers (Section 10 & 14)
    for i in 1..manifests.len() {
        let sig_i = binding_signature(&manifests[i]);
        if sig_i.is_empty() {
            continue;
        }
        for j in 0..i {
            if binding_signature(&manifests[j]) == sig_i {
                manifests[i].equivalent_to_package = Some(manifests[j].package_id);
                break;
            }
        }
    }

    // 4. Dynamic recommendation engine (Section 6 & 11) - never hardcoded to P02 or P04
    let (recommended_package, recommendation_reason) =
        select_recommended_package(hardware, &manifests);
    for manifest in &mut manifests {
        manifest.is_recommended = Some(manifest.package_id) == recommended_package;
    }

    PackageResolutionSummary {
        catalog_version: AI_CATALOG_VERSION.to_string(),
        policy_version: AI_POLICY_VERSION.to_string(),
        algorithm_version: AI_ALGORITHM_VERSION.to_string(),
        recommended_package,
        recommendation_reason,
        capability_reports,
        packages: manifests,
    }
}

fn binding_signature(manifest: &ResolvedPackageManifest) -> String {
    manifest
        .bindings
        .iter()
        .map(|b| {
            format!(
                "{}:{}:g{}:c{}",
                b.capability.as_str(),
                b.variant_id,
                b.gpu_layers,
                b.context_length
            )
        })
        .collect::<Vec<_>>()
        .join("|")
}

fn assess_capability_capacity(
    capability: CapabilityId,
    hardware: &HardwareProfile,
    catalog: &[ModelVariant],
    compute_pref: HardwareComputePreference,
    max_threads_override: Option<u32>,
) -> CapabilityCapacityReport {
    let safe_ram = ((hardware.ram.usable_mb as f64) * 0.85) as u64;
    let safe_vram = match compute_pref {
        HardwareComputePreference::CpuOnly => 0,
        _ => hardware.primary_dedicated_vram_mb(),
    };

    let mut eligible: Vec<&ModelVariant> = Vec::new();
    let mut reasons = Vec::new();
    let spec = capability_specs()
        .into_iter()
        .find(|s| s.id == capability)
        .expect("all 4 capability specs exist");

    for variant in catalog
        .iter()
        .filter(|v| v.capabilities.contains(&capability))
    {
        match hard_eliminate(
            variant,
            &spec.languages,
            spec.quality_floor,
            hardware,
            safe_ram,
            safe_vram,
        ) {
            Ok(()) => eligible.push(variant),
            Err(r) => reasons.push(format!("{}: {}", variant.id, r)),
        }
    }

    eligible.sort_by(|a, b| {
        b.evidence
            .normalized_quality
            .total_cmp(&a.evidence.normalized_quality)
            .then_with(|| a.id.cmp(&b.id))
    });

    let best = eligible.first().copied();
    let status = if best.is_some() {
        CompatibilityStatus::Compatible
    } else if !hardware.storage.writable {
        CompatibilityStatus::TemporaryBlock
    } else {
        CompatibilityStatus::Incompatible
    };

    let _threads = optimal_threads(hardware, max_threads_override);
    let expected_quality_band = match best {
        Some(v) if v.evidence.normalized_quality >= 90.0 => "high".to_string(),
        Some(v) if v.evidence.normalized_quality >= 75.0 => "good".to_string(),
        Some(_) => "standard".to_string(),
        None => "unavailable".to_string(),
    };
    let expected_latency_band = match best {
        Some(v) if safe_vram >= v.vram_peak_mb && v.vram_peak_mb > 0 => "fast_gpu".to_string(),
        Some(v) if v.estimated_latency_ms <= 1_500 => "fast_cpu".to_string(),
        Some(_) => "moderate_cpu".to_string(),
        None => "unavailable".to_string(),
    };

    CapabilityCapacityReport {
        capability,
        status,
        eligible_variant_count: eligible.len(),
        best_variant_id: best.map(|v| v.id.clone()),
        safe_ram_budget_mb: safe_ram,
        safe_vram_budget_mb: safe_vram,
        expected_quality_band,
        expected_latency_band,
        evidence_level: best
            .map(|v| v.evidence.evidence_level)
            .unwrap_or(EvidenceLevel::Unverified),
        reasons,
    }
}

/// Section 9.1 Mandatory Hard Elimination BEFORE any weighted scoring.
/// A disallowed/incompatible/non-commercial/unverified/unsafe candidate can NEVER win at any score.
pub fn hard_eliminate(
    variant: &ModelVariant,
    required_languages: &[String],
    quality_floor: f64,
    hardware: &HardwareProfile,
    hard_ram_budget_mb: u64,
    available_vram_mb: u64,
) -> Result<(), String> {
    if !variant.license.commercial_safe || !variant.license.redistribution_allowed {
        return Err("License is not commercial-safe or redistributable".to_string());
    }
    if variant.evidence.evidence_level == EvidenceLevel::Unverified {
        return Err("Model evidence is unverified".to_string());
    }
    if variant.evidence.normalized_quality < quality_floor {
        return Err(format!(
            "Quality {:.1} is below capability floor {:.1}",
            variant.evidence.normalized_quality, quality_floor
        ));
    }
    let platform_key = format!("{}-{}", hardware.os, hardware.arch);
    if !variant.platforms.iter().any(|p| p == &platform_key) {
        return Err(format!("Unsupported platform {platform_key}"));
    }
    if !variant
        .assets
        .iter()
        .all(|a| is_allowed_download_url(&a.url))
    {
        return Err("Untrusted or non-HTTPS download source".to_string());
    }
    for req_lang in required_languages {
        if !variant.supported_languages.iter().any(|l| l == req_lang) {
            return Err(format!("Missing required language support: {req_lang}"));
        }
    }
    if variant.requires_gpu && available_vram_mb < variant.vram_peak_mb {
        return Err("Dedicated GPU VRAM insufficient for GPU-only model".to_string());
    }
    // Check hard memory boundary: either fits in dedicated VRAM or within hard usable RAM ceiling
    let fits_vram = variant.vram_peak_mb > 0 && available_vram_mb >= variant.vram_peak_mb;
    let fits_ram =
        variant.ram_peak_mb <= hard_ram_budget_mb && hardware.ram.total_mb >= variant.min_ram_mb;
    if !fits_vram && !fits_ram {
        return Err(format!(
            "Exceeds safe physical memory ceiling (needs {} MB RAM or {} MB VRAM)",
            variant.ram_peak_mb, variant.vram_peak_mb
        ));
    }
    Ok(())
}

struct BestProfileSolution {
    profile_id: ReferenceProfileId,
    dynamic_id: String,
    bindings: Vec<ResolvedCapabilityBinding>,
    missing_opt: Vec<CapabilityId>,
    holistic_quality: f64,
    holistic_score: f64,
    any_perf_risk: bool,
    warnings: Vec<String>,
}

#[allow(clippy::too_many_arguments)]
fn solve_single_package(
    policy: &PackagePolicy,
    pkg_profiles: &[&ReferenceProfile],
    hardware: &HardwareProfile,
    live: &LiveResourceSnapshot,
    installed_asset_ids: &BTreeSet<String>,
    compute_pref: HardwareComputePreference,
    max_threads_override: Option<u32>,
    catalog: &[ModelVariant],
) -> ResolvedPackageManifest {
    let hard_ram_budget = ((hardware.ram.usable_mb as f64) * policy.hard_ram_ratio) as u64;
    let target_ram_budget = ((hardware.ram.usable_mb as f64) * policy.target_ram_ratio) as u64;
    let vram_budget = match compute_pref {
        HardwareComputePreference::CpuOnly => 0,
        _ => hardware.primary_dedicated_vram_mb(),
    };

    let threads = optimal_threads(hardware, max_threads_override);
    let specs = capability_specs();

    // Evaluate all 6 reference profiles for this package and pick the one that best fulfills policy
    let mut best_solution: Option<BestProfileSolution> = None;

    for profile in pkg_profiles {
        let mut bindings = Vec::new();
        let mut missing_opt = Vec::new();
        let mut warnings = Vec::new();
        let mut required_missing = false;
        let mut any_perf_risk = false;

        for spec in &specs {
            let include_cap = match spec.id {
                CapabilityId::SemanticSearch => profile.include_semantic_search,
                CapabilityId::VoiceDictationLowResource => profile.include_low_resource_asr,
                _ => true,
            };
            if !include_cap {
                if !spec.required {
                    missing_opt.push(spec.id);
                }
                continue;
            }

            let cap_profile_ram_cap = match spec.id {
                CapabilityId::TaskAssist => profile.max_task_assist_ram_mb.min(hard_ram_budget),
                CapabilityId::VoiceDictationGeneral | CapabilityId::VoiceDictationLowResource => {
                    profile.max_asr_ram_mb.min(hard_ram_budget)
                }
                CapabilityId::SemanticSearch => (profile.max_task_assist_ram_mb / 2)
                    .max(950)
                    .min(hard_ram_budget),
            };

            let mut candidates: Vec<CandidateEvaluation<'_>> = Vec::new();
            for variant in catalog.iter().filter(|v| v.capabilities.contains(&spec.id)) {
                if hard_eliminate(
                    variant,
                    &spec.languages,
                    spec.quality_floor.max(policy.min_quality_floor * 0.85),
                    hardware,
                    hard_ram_budget,
                    vram_budget,
                )
                .is_err()
                {
                    continue;
                }

                // Dynamic runtime parameter candidates beyond static profiles (Section 7):
                // Evaluate both full/partial GPU offload and CPU-safe configuration if applicable.
                let gpu_layers = compute_gpu_layers(variant, vram_budget, compute_pref);
                let ctx_size = if variant.context_length > 0 {
                    variant.context_length.min(profile.target_context_length)
                } else {
                    0
                };

                let fits_profile_ram = variant.ram_peak_mb <= cap_profile_ram_cap
                    || (gpu_layers > 0 && vram_budget >= variant.vram_peak_mb);

                if !fits_profile_ram && policy.id != PackageId::P04 {
                    continue;
                }

                let perf_risk = variant.ram_peak_mb > target_ram_budget
                    && !(gpu_layers > 0 && vram_budget >= variant.vram_peak_mb);

                let (weighted_score, mut eval_warnings) = score_candidate(
                    variant,
                    policy,
                    hardware,
                    vram_budget,
                    gpu_layers,
                    perf_risk,
                );
                if perf_risk {
                    eval_warnings.push(format!(
                        "{}: uses high memory share on this device; responses may be slower.",
                        variant.display_name
                    ));
                }

                candidates.push(CandidateEvaluation {
                    variant,
                    gpu_layers,
                    threads,
                    ctx_size,
                    effective_ram_mb: variant.ram_peak_mb,
                    effective_vram_mb: if gpu_layers > 0 {
                        variant.vram_peak_mb.min(vram_budget)
                    } else {
                        0
                    },
                    weighted_score,
                    quality_score: variant.evidence.normalized_quality,
                    performance_risk: perf_risk,
                    warnings: eval_warnings,
                });
            }

            if let Some(winner) = pick_best_candidate(&candidates, policy) {
                if winner.performance_risk {
                    any_perf_risk = true;
                }
                warnings.extend(winner.warnings.clone());
                bindings.push(ResolvedCapabilityBinding {
                    capability: spec.id,
                    variant_id: winner.variant.id.clone(),
                    display_name: winner.variant.display_name.clone(),
                    family: winner.variant.family.clone(),
                    revision: winner.variant.revision.clone(),
                    quantization: winner.variant.quantization.clone(),
                    runtime: winner.variant.runtime,
                    license: winner.variant.license.weights_license.clone(),
                    language_coverage_note: winner.variant.language_coverage_note.clone(),
                    disk_bytes: winner.variant.disk_bytes,
                    peak_ram_mb: winner.effective_ram_mb,
                    peak_vram_mb: winner.effective_vram_mb,
                    context_length: winner.ctx_size,
                    gpu_layers: winner.gpu_layers,
                    threads: winner.threads,
                    score: (winner.weighted_score * 100.0).round() / 100.0,
                    quality_score: winner.quality_score,
                    evidence_level: winner.variant.evidence.evidence_level,
                    limitations: winner.variant.limitations.clone(),
                });
            } else if spec.required {
                required_missing = true;
                break;
            } else {
                missing_opt.push(spec.id);
            }
        }

        if required_missing {
            continue;
        }

        // Holistic disk budget check for profile
        let total_disk_mb: u64 = bindings.iter().map(|b| b.disk_bytes).sum::<u64>() / (1024 * 1024);
        if total_disk_mb > profile.max_total_disk_mb && policy.id != PackageId::P04 {
            continue;
        }

        // Holistic objective across capabilities (weighted by task frequency: TaskAssist 45%, General ASR 30%, Specialist ASR 15%, Semantic Search 10%)
        let (holistic_quality, holistic_score) = compute_holistic_scores(&bindings);
        let dynamic_id = format!(
            "{}-t{}-{}",
            profile.id.as_str(),
            threads,
            if vram_budget >= 2048 && compute_pref != HardwareComputePreference::CpuOnly {
                "gpu"
            } else {
                "cpu"
            }
        );

        let replace = match &best_solution {
            None => true,
            Some(prev) => {
                if policy.quality_priority {
                    if (holistic_quality - prev.holistic_quality).abs() > policy.quality_tie_band {
                        holistic_quality > prev.holistic_quality
                    } else if any_perf_risk != prev.any_perf_risk {
                        !any_perf_risk
                    } else {
                        holistic_score > prev.holistic_score
                    }
                } else if any_perf_risk != prev.any_perf_risk {
                    !any_perf_risk
                } else {
                    holistic_score > prev.holistic_score
                }
            }
        };

        if replace {
            best_solution = Some(BestProfileSolution {
                profile_id: profile.id,
                dynamic_id,
                bindings,
                missing_opt,
                holistic_quality,
                holistic_score,
                any_perf_risk,
                warnings,
            });
        }
    }

    // Build final ResolvedPackageManifest (or explicit Incompatible result if no safe profile exists)
    match best_solution {
        Some(BestProfileSolution {
            profile_id: ref_profile,
            dynamic_id,
            bindings,
            missing_opt,
            any_perf_risk,
            mut warnings,
            ..
        }) => {
            let use_vulkan =
                hardware.has_vulkan() && compute_pref != HardwareComputePreference::CpuOnly;
            let (files, inc_bytes, reused_bytes, total_disk_bytes, temp_bytes) =
                build_deduplicated_file_plan(&bindings, catalog, installed_asset_ids, use_vulkan);

            // Sequential phase peak memory (TaskAssist, ASR, and Embedding run sequentially via lazy load)
            let peak_ram_mb = bindings.iter().map(|b| b.peak_ram_mb).max().unwrap_or(0);
            let peak_vram_mb = bindings.iter().map(|b| b.peak_vram_mb).max().unwrap_or(0);

            let mut compatibility_reasons = Vec::new();
            let mut limitations: Vec<String> = bindings
                .iter()
                .flat_map(|b| b.limitations.iter().cloned())
                .collect();
            limitations.sort();
            limitations.dedup();

            // Check live storage and writability (TemporaryBlock vs Compatible/PerformanceRisk/LimitedFeature)
            let required_free_bytes = inc_bytes.saturating_add(temp_bytes);
            let free_disk_bytes = live.free_disk_mb.saturating_mul(1024 * 1024);

            let compatibility = if !hardware.storage.writable {
                compatibility_reasons.push("Model storage directory is not writable.".to_string());
                CompatibilityStatus::TemporaryBlock
            } else if free_disk_bytes < required_free_bytes {
                compatibility_reasons.push(format!(
                    "Insufficient free disk space (needs {:.1} GB free, {:.1} GB available).",
                    required_free_bytes as f64 / 1_073_741_824.0,
                    free_disk_bytes as f64 / 1_073_741_824.0
                ));
                CompatibilityStatus::TemporaryBlock
            } else if any_perf_risk {
                compatibility_reasons.push(
                    "Higher quality models fit physical bounds but may respond slower on this hardware."
                        .to_string(),
                );
                CompatibilityStatus::PerformanceRisk
            } else if !missing_opt.is_empty() {
                for m in &missing_opt {
                    compatibility_reasons.push(format!(
                        "Optional capability '{}' omitted to fit this package budget.",
                        m.as_str()
                    ));
                }
                CompatibilityStatus::LimitedFeature
            } else {
                compatibility_reasons.push(
                    "All required and optional AI capabilities verified within device limits."
                        .to_string(),
                );
                CompatibilityStatus::Compatible
            };

            if live.available_ram_mb > 0 && live.available_ram_mb < peak_ram_mb {
                warnings.push(
                    "Current free RAM is temporarily low; close heavy background apps before running inference."
                        .to_string(),
                );
            }

            let manifest_id =
                compute_deterministic_manifest_id(policy.id, ref_profile, &dynamic_id, &bindings);

            ResolvedPackageManifest {
                manifest_id,
                package_id: policy.id,
                reference_profile_id: ref_profile,
                dynamic_config_id: dynamic_id,
                compatibility,
                compatibility_reasons,
                is_recommended: false,
                equivalent_to_package: None,
                bindings,
                missing_optional_capabilities: missing_opt,
                files,
                incremental_download_bytes: inc_bytes,
                reused_bytes,
                total_disk_bytes,
                temp_disk_required_bytes: temp_bytes,
                peak_ram_mb,
                peak_vram_mb,
                limitations,
                warnings,
                catalog_version: AI_CATALOG_VERSION.to_string(),
                policy_version: AI_POLICY_VERSION.to_string(),
                algorithm_version: AI_ALGORITHM_VERSION.to_string(),
            }
        }
        None => {
            let fallback_ref = pkg_profiles
                .first()
                .map(|p| p.id)
                .unwrap_or(ReferenceProfileId::P01V01);
            ResolvedPackageManifest {
                manifest_id: format!("incompatible-{}", policy.id.code()),
                package_id: policy.id,
                reference_profile_id: fallback_ref,
                dynamic_config_id: format!("{}-incompatible", fallback_ref.as_str()),
                compatibility: CompatibilityStatus::Incompatible,
                compatibility_reasons: vec![
                    "No verified model combination meets this package's mandatory quality and physical memory limits on this device."
                        .to_string(),
                ],
                is_recommended: false,
                equivalent_to_package: None,
                bindings: Vec::new(),
                missing_optional_capabilities: vec![
                    CapabilityId::VoiceDictationLowResource,
                    CapabilityId::SemanticSearch,
                ],
                files: Vec::new(),
                incremental_download_bytes: 0,
                reused_bytes: 0,
                total_disk_bytes: 0,
                temp_disk_required_bytes: 0,
                peak_ram_mb: 0,
                peak_vram_mb: 0,
                limitations: vec![
                    "Use a lighter compatible package or connect your own local Ollama provider."
                        .to_string(),
                ],
                warnings: Vec::new(),
                catalog_version: AI_CATALOG_VERSION.to_string(),
                policy_version: AI_POLICY_VERSION.to_string(),
                algorithm_version: AI_ALGORITHM_VERSION.to_string(),
            }
        }
    }
}

/// Section 9.2 weighted scoring + Section 9.3 Maximum quality priority.
fn pick_best_candidate<'a>(
    candidates: &'a [CandidateEvaluation<'a>],
    policy: &PackagePolicy,
) -> Option<&'a CandidateEvaluation<'a>> {
    if candidates.is_empty() {
        return None;
    }

    let mut sorted: Vec<&CandidateEvaluation<'a>> = candidates.iter().collect();
    if policy.quality_priority {
        // Section 9.3: Maximize verified quality FIRST; only use weighted score/speed within tie band.
        let max_quality = sorted
            .iter()
            .map(|c| c.quality_score)
            .fold(0.0_f64, f64::max);

        sorted.sort_by(|a, b| {
            let a_in_band = (max_quality - a.quality_score) <= policy.quality_tie_band;
            let b_in_band = (max_quality - b.quality_score) <= policy.quality_tie_band;
            b_in_band.cmp(&a_in_band).then_with(|| {
                if a_in_band && b_in_band {
                    b.weighted_score
                        .total_cmp(&a.weighted_score)
                        .then_with(|| a.effective_ram_mb.cmp(&b.effective_ram_mb))
                        .then_with(|| a.variant.id.cmp(&b.variant.id))
                } else {
                    b.quality_score
                        .total_cmp(&a.quality_score)
                        .then_with(|| b.weighted_score.total_cmp(&a.weighted_score))
                        .then_with(|| a.variant.id.cmp(&b.variant.id))
                }
            })
        });
    } else {
        sorted.sort_by(|a, b| {
            b.weighted_score
                .total_cmp(&a.weighted_score)
                .then_with(|| {
                    b.variant
                        .evidence
                        .normalized_stability
                        .total_cmp(&a.variant.evidence.normalized_stability)
                })
                .then_with(|| a.effective_ram_mb.cmp(&b.effective_ram_mb))
                .then_with(|| a.variant.id.cmp(&b.variant.id))
        });
    }

    sorted.first().copied()
}

fn score_candidate(
    variant: &ModelVariant,
    policy: &PackagePolicy,
    hardware: &HardwareProfile,
    vram_budget: u64,
    gpu_layers: i32,
    perf_risk: bool,
) -> (f64, Vec<String>) {
    let w = &policy.weights;
    let total_w = w.total().max(1) as f64;

    let quality = variant.evidence.normalized_quality.clamp(0.0, 100.0);
    let mut performance = variant.evidence.normalized_speed.clamp(0.0, 100.0);
    if gpu_layers > 0 && vram_budget >= variant.vram_peak_mb {
        performance = (performance + 14.0).min(100.0);
    }
    if perf_risk {
        performance = (performance - 18.0).max(10.0);
    }

    // Inverse-normalized memory efficiency relative to usable RAM
    let usable = hardware.ram.usable_mb.max(1024) as f64;
    let mem_ratio = (variant.ram_peak_mb as f64 / usable).clamp(0.0, 1.5);
    let mem_eff = ((1.0 - (mem_ratio / 1.15)).clamp(0.0, 1.0)) * 100.0;

    // Inverse-normalized storage efficiency (0..8 GB range)
    let disk_gb = variant.disk_bytes as f64 / 1_073_741_824.0;
    let storage_eff = ((1.0 - (disk_gb / 8.5)).clamp(0.0, 1.0)) * 100.0;

    let stability = variant.evidence.normalized_stability.clamp(0.0, 100.0);
    let energy = variant.evidence.normalized_energy.clamp(0.0, 100.0);

    let score = (w.quality as f64 * quality
        + w.performance as f64 * performance
        + w.memory as f64 * mem_eff
        + w.storage as f64 * storage_eff
        + w.stability as f64 * stability
        + w.energy as f64 * energy)
        / total_w;

    (score, Vec::new())
}

fn compute_holistic_scores(bindings: &[ResolvedCapabilityBinding]) -> (f64, f64) {
    let mut q_sum = 0.0;
    let mut s_sum = 0.0;
    let mut w_sum = 0.0;
    for b in bindings {
        let w = match b.capability {
            CapabilityId::TaskAssist => 0.45,
            CapabilityId::VoiceDictationGeneral => 0.30,
            CapabilityId::VoiceDictationLowResource => 0.15,
            CapabilityId::SemanticSearch => 0.10,
        };
        q_sum += b.quality_score * w;
        s_sum += b.score * w;
        w_sum += w;
    }
    if w_sum <= 0.0 {
        (0.0, 0.0)
    } else {
        (q_sum / w_sum, s_sum / w_sum)
    }
}

fn compute_gpu_layers(
    variant: &ModelVariant,
    vram_budget: u64,
    compute_pref: HardwareComputePreference,
) -> i32 {
    if compute_pref == HardwareComputePreference::CpuOnly || vram_budget < 1024 {
        return 0;
    }
    if variant.runtime != RuntimeKind::LlamaCpp && variant.runtime != RuntimeKind::WhisperCpp {
        return 0;
    }
    if variant.vram_peak_mb == 0 {
        return 0;
    }
    if vram_budget >= variant.vram_peak_mb {
        99 // Full offload
    } else if vram_budget * 2 >= variant.vram_peak_mb {
        ((vram_budget as f64 / variant.vram_peak_mb as f64) * 28.0).round() as i32
    } else {
        0
    }
}

fn optimal_threads(hardware: &HardwareProfile, override_threads: Option<u32>) -> u32 {
    if let Some(t) = override_threads {
        return t.clamp(1, hardware.cpu.logical_cores.max(1));
    }
    // Leave at least 2 logical threads for Windows & Agendamea UI smoothness
    hardware
        .cpu
        .physical_cores
        .max(2)
        .min(hardware.cpu.logical_cores.saturating_sub(2).max(2))
        .min(12)
}

fn build_deduplicated_file_plan(
    bindings: &[ResolvedCapabilityBinding],
    catalog: &[ModelVariant],
    installed_asset_ids: &BTreeSet<String>,
    use_vulkan: bool,
) -> (Vec<ManifestFilePlan>, u64, u64, u64, u64) {
    let mut seen: BTreeMap<String, ManifestFilePlan> = BTreeMap::new();
    let mut needed_runtimes: BTreeSet<String> = BTreeSet::new();

    for binding in bindings {
        if let Some(variant) = catalog.iter().find(|v| v.id == binding.variant_id) {
            for asset in &variant.assets {
                seen.entry(asset.asset_id.clone()).or_insert_with(|| {
                    let already = installed_asset_ids.contains(&asset.asset_id);
                    ManifestFilePlan {
                        asset_id: asset.asset_id.clone(),
                        file_name: asset.file_name.clone(),
                        url: asset.url.clone(),
                        sha256: asset.sha256.clone(),
                        size_bytes: asset.size_bytes,
                        already_installed: already,
                        is_runtime: false,
                        is_archive: asset.is_archive,
                        archive_extract_subdir: asset.archive_extract_subdir.clone(),
                    }
                });
            }
            if needed_runtimes.insert(variant.runtime.as_str().to_string())
                && let Some(rt_asset) = runtime_asset_for(variant.runtime, use_vulkan)
            {
                seen.entry(rt_asset.asset_id.clone()).or_insert_with(|| {
                    let already = installed_asset_ids.contains(&rt_asset.asset_id);
                    ManifestFilePlan {
                        asset_id: rt_asset.asset_id.clone(),
                        file_name: rt_asset.file_name.clone(),
                        url: rt_asset.url.clone(),
                        sha256: rt_asset.sha256.clone(),
                        size_bytes: rt_asset.size_bytes,
                        already_installed: already,
                        is_runtime: true,
                        is_archive: rt_asset.is_archive,
                        archive_extract_subdir: rt_asset.archive_extract_subdir.clone(),
                    }
                });
            }
        }
    }

    let files: Vec<ManifestFilePlan> = seen.into_values().collect();
    let mut inc_bytes = 0u64;
    let mut reused_bytes = 0u64;
    let mut total_disk = 0u64;
    let mut max_single_download = 0u64;

    for f in &files {
        total_disk = total_disk.saturating_add(f.size_bytes);
        if f.already_installed {
            reused_bytes = reused_bytes.saturating_add(f.size_bytes);
        } else {
            inc_bytes = inc_bytes.saturating_add(f.size_bytes);
            max_single_download = max_single_download.max(f.size_bytes);
        }
    }

    // Staging temp space = largest single download + 128 MB atomic move margin
    let temp_disk = if inc_bytes == 0 {
        0
    } else {
        max_single_download.saturating_add(128 * 1024 * 1024)
    };

    (files, inc_bytes, reused_bytes, total_disk, temp_disk)
}

fn compute_deterministic_manifest_id(
    package_id: PackageId,
    ref_profile: ReferenceProfileId,
    dynamic_id: &str,
    bindings: &[ResolvedCapabilityBinding],
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(AI_CATALOG_VERSION.as_bytes());
    hasher.update(b"|");
    hasher.update(AI_POLICY_VERSION.as_bytes());
    hasher.update(b"|");
    hasher.update(AI_ALGORITHM_VERSION.as_bytes());
    hasher.update(b"|");
    hasher.update(package_id.code().as_bytes());
    hasher.update(b"|");
    hasher.update(ref_profile.as_str().as_bytes());
    hasher.update(b"|");
    hasher.update(dynamic_id.as_bytes());
    for b in bindings {
        hasher.update(b"|");
        hasher.update(b.capability.as_str().as_bytes());
        hasher.update(b"=");
        hasher.update(b.variant_id.as_bytes());
        hasher
            .update(format!("@{}:g{}:c{}", b.revision, b.gpu_layers, b.context_length).as_bytes());
    }
    let hex_digest = hex::encode(hasher.finalize());
    format!(
        "agm-{}-{}",
        package_id.code().to_lowercase(),
        &hex_digest[..16]
    )
}

/// Dynamic recommendation engine (never hardcoded to P02 or P04).
fn select_recommended_package(
    hardware: &HardwareProfile,
    manifests: &[ResolvedPackageManifest],
) -> (Option<PackageId>, String) {
    let is_smooth = |m: &ResolvedPackageManifest| {
        matches!(
            m.compatibility,
            CompatibilityStatus::Compatible | CompatibilityStatus::LimitedFeature
        )
    };
    let find_smooth = |id: PackageId| {
        manifests
            .iter()
            .find(|m| m.package_id == id && is_smooth(m))
    };

    let vram = hardware.primary_dedicated_vram_mb();
    let ram = hardware.ram.total_mb;

    // High-capacity desktop/laptop with strong discrete GPU (e.g. RTX 4060 8 GB + 16+ GB RAM) -> P03 Powerful
    if vram >= 7_000
        && ram >= 15_000
        && let Some(m) = find_smooth(PackageId::P03)
    {
        return (
            Some(m.package_id),
            format!(
                "Dedicated GPU ({} GB VRAM) and {} GB RAM smoothly run high-accuracy 21-language models.",
                vram / 1024,
                ram / 1024
            ),
        );
    }

    // Standard modern laptop (8-16 GB RAM or 4-6 GB VRAM) -> P02 Balanced
    if ram >= 7_500
        && let Some(m) = find_smooth(PackageId::P02)
    {
        return (
            Some(m.package_id),
            "Balanced package provides strong 21-language task planning, voice dictation, and semantic search with smooth responsiveness.".to_string(),
        );
    }

    // Entry-level / low-RAM laptop -> P01 Light
    if let Some(m) = find_smooth(PackageId::P01) {
        return (
            Some(m.package_id),
            "Light package minimizes memory and storage usage while preserving offline task assistance and dictation.".to_string(),
        );
    }

    // Fallback to any compatible or performance-risk option
    if let Some(m) = manifests
        .iter()
        .find(|m| m.compatibility == CompatibilityStatus::Compatible)
    {
        return (
            Some(m.package_id),
            "Selected the best verified compatible package for this hardware.".to_string(),
        );
    }

    (
        None,
        "No managed local package fits current hardware or storage constraints; deterministic features remain fully available and Ollama can be configured manually.".to_string(),
    )
}

/// Validates that all 73 Agendamea languages are covered by the catalog.
pub fn verify_73_language_coverage(catalog: &[ModelVariant]) -> bool {
    AGENDAMEA_73_LANGUAGES.iter().all(|lang| {
        let has_llm = catalog.iter().any(|v| {
            v.capabilities.contains(&CapabilityId::TaskAssist)
                && v.supported_languages.iter().any(|l| l == lang)
        });
        let has_asr = catalog.iter().any(|v| {
            (v.capabilities
                .contains(&CapabilityId::VoiceDictationGeneral)
                || v.capabilities
                    .contains(&CapabilityId::VoiceDictationLowResource))
                && v.supported_languages.iter().any(|l| l == lang)
        });
        let has_embed = catalog.iter().any(|v| {
            v.capabilities.contains(&CapabilityId::SemanticSearch)
                && v.supported_languages.iter().any(|l| l == lang)
        });
        has_llm && has_asr && has_embed
    })
}
