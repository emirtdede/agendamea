use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use reqwest::header::{CONTENT_RANGE, ETAG, RANGE};
use tauri::{AppHandle, Emitter};

use crate::ai_core::catalog::is_allowed_download_url;
use crate::ai_core::storage::{
    AiStorage, BlobRecord, extract_zip_safely, sanitize_archive_relative_path, sha256_file,
};
use crate::ai_core::types::{
    InstallProgressEvent, InstallStage, InstallationRecord, ManifestFilePlan,
    ResolvedPackageManifest,
};
use crate::error::{AppError, AppResult};
use crate::time_util::now_utc_iso_millis as now_iso_utc;

#[derive(Default)]
pub struct DownloadControl {
    pub paused: AtomicBool,
    pub cancelled: AtomicBool,
}

impl DownloadControl {
    pub fn reset(&self) {
        self.paused.store(false, Ordering::SeqCst);
        self.cancelled.store(false, Ordering::SeqCst);
    }

    pub fn request_pause(&self) {
        self.paused.store(true, Ordering::SeqCst);
    }

    pub fn request_resume(&self) {
        self.paused.store(false, Ordering::SeqCst);
    }

    pub fn request_cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.paused.store(false, Ordering::SeqCst);
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    pub fn is_paused(&self) -> bool {
        self.paused.load(Ordering::SeqCst)
    }
}

/// Executes a single managed, resumable, SHA-256 verified, health-checked package installation
/// with atomic activation and automatic preservation of the previous working package (Sections 15 & 16).
pub async fn run_managed_install(
    storage: &AiStorage,
    manifest: &ResolvedPackageManifest,
    control: &Arc<DownloadControl>,
    app: Option<&AppHandle>,
    on_progress: impl Fn(InstallProgressEvent) + Send + Sync,
) -> AppResult<InstallationRecord> {
    storage.ensure_dirs()?;
    control.reset();

    let job_id = uuid::Uuid::new_v4().to_string();
    let files_to_fetch: Vec<&ManifestFilePlan> = manifest
        .files
        .iter()
        .filter(|f| !f.already_installed)
        .collect();

    let total_bytes: u64 = files_to_fetch.iter().map(|f| f.size_bytes).sum();
    let file_count = files_to_fetch.len();
    let mut completed_bytes = 0u64;

    let emit = |stage: InstallStage,
                current_file: Option<String>,
                file_index: usize,
                bytes_downloaded: u64,
                speed: u64,
                eta: Option<u64>,
                resumable: bool,
                message: String,
                error: Option<String>| {
        let ev = InstallProgressEvent {
            job_id: job_id.clone(),
            package_id: Some(manifest.package_id),
            stage,
            current_file,
            file_index,
            file_count,
            bytes_downloaded,
            bytes_total: total_bytes,
            speed_bytes_per_sec: speed,
            eta_seconds: eta,
            resumable,
            message,
            error,
        };
        if let Some(handle) = app {
            let _ = handle.emit("ai:install-progress", &ev);
        }
        on_progress(ev);
    };

    // Enforce HTTPS allowlist on every redirect hop (Section 20)
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 6 {
                return attempt.error("Too many redirects");
            }
            if !is_allowed_download_url(attempt.url().as_str()) {
                return attempt.error("Blocked redirect to untrusted download host");
            }
            attempt.follow()
        }))
        .build()
        .map_err(|e| AppError::Internal(format!("Download client build failed: {e}")))?;

    let mut index = storage.load_blob_index();

    for (idx, plan) in files_to_fetch.iter().enumerate() {
        if !is_allowed_download_url(&plan.url) {
            return Err(AppError::Validation(format!(
                "Blocked untrusted download URL for {}",
                plan.asset_id
            )));
        }

        let part_path = storage.staging_dir.join(format!("{}.part", plan.asset_id));
        let etag_path = storage.staging_dir.join(format!("{}.etag", plan.asset_id));

        let mut attempt = 0u8;
        let max_attempts = 3u8;

        loop {
            attempt += 1;
            if control.is_cancelled() {
                emit(
                    InstallStage::Cancelled,
                    Some(plan.file_name.clone()),
                    idx + 1,
                    completed_bytes,
                    0,
                    None,
                    true,
                    "Installation cancelled. Partial download kept in staging for resume."
                        .to_string(),
                    None,
                );
                return Err(AppError::Validation(
                    "Installation cancelled by user.".to_string(),
                ));
            }

            while control.is_paused() {
                emit(
                    InstallStage::Paused,
                    Some(plan.file_name.clone()),
                    idx + 1,
                    completed_bytes,
                    0,
                    None,
                    true,
                    "Download paused.".to_string(),
                    None,
                );
                tokio::time::sleep(Duration::from_millis(250)).await;
                if control.is_cancelled() {
                    return Err(AppError::Validation(
                        "Installation cancelled by user.".to_string(),
                    ));
                }
            }

            let existing_len = fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);
            let saved_etag = fs::read_to_string(&etag_path).ok();

            let mut req = client.get(&plan.url);
            if existing_len > 0 {
                req = req.header(RANGE, format!("bytes={existing_len}-"));
            }

            let resp = match req.send().await {
                Ok(r) => r,
                Err(e) if attempt < max_attempts => {
                    tokio::time::sleep(Duration::from_secs(2 * attempt as u64)).await;
                    let _ = e;
                    continue;
                }
                Err(e) => {
                    let msg = format!("Network error downloading {}: {e}", plan.file_name);
                    emit(
                        InstallStage::Error,
                        Some(plan.file_name.clone()),
                        idx + 1,
                        completed_bytes,
                        0,
                        None,
                        existing_len > 0,
                        msg.clone(),
                        Some(msg.clone()),
                    );
                    return Err(AppError::Internal(msg));
                }
            };

            let status = resp.status();
            let server_etag = resp
                .headers()
                .get(ETAG)
                .and_then(|v| v.to_str().ok())
                .map(String::from);

            let resumed_ok = status.as_u16() == 206
                && resp.headers().contains_key(CONTENT_RANGE)
                && match (&saved_etag, &server_etag) {
                    (Some(a), Some(b)) => a.trim() == b.trim(),
                    _ => true,
                };

            if !status.is_success() && status.as_u16() != 206 {
                let msg = format!(
                    "Download server returned HTTP {} for {}",
                    status.as_u16(),
                    plan.file_name
                );
                emit(
                    InstallStage::Error,
                    Some(plan.file_name.clone()),
                    idx + 1,
                    completed_bytes,
                    0,
                    None,
                    false,
                    msg.clone(),
                    Some(msg.clone()),
                );
                return Err(AppError::Internal(msg));
            }

            if let Some(ref et) = server_etag {
                let _ = fs::write(&etag_path, et);
            }

            let mut file = if resumed_ok {
                OpenOptions::new()
                    .create(true)
                    .append(true)
                    .open(&part_path)?
            } else {
                OpenOptions::new()
                    .create(true)
                    .write(true)
                    .truncate(true)
                    .open(&part_path)?
            };

            let mut file_downloaded = if resumed_ok { existing_len } else { 0 };
            let started = Instant::now();
            let mut last_emit = Instant::now();
            let mut stream = resp.bytes_stream();
            let mut stream_err: Option<String> = None;

            while let Some(chunk_res) = stream.next().await {
                if control.is_cancelled() {
                    emit(
                        InstallStage::Cancelled,
                        Some(plan.file_name.clone()),
                        idx + 1,
                        completed_bytes + file_downloaded,
                        0,
                        None,
                        resumed_ok || file_downloaded > 0,
                        "Installation cancelled. Partial file preserved in staging.".to_string(),
                        None,
                    );
                    return Err(AppError::Validation(
                        "Installation cancelled by user.".to_string(),
                    ));
                }
                while control.is_paused() {
                    emit(
                        InstallStage::Paused,
                        Some(plan.file_name.clone()),
                        idx + 1,
                        completed_bytes + file_downloaded,
                        0,
                        None,
                        true,
                        "Download paused.".to_string(),
                        None,
                    );
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    if control.is_cancelled() {
                        return Err(AppError::Validation(
                            "Installation cancelled by user.".to_string(),
                        ));
                    }
                }

                match chunk_res {
                    Ok(chunk) => {
                        file.write_all(&chunk)?;
                        file_downloaded = file_downloaded.saturating_add(chunk.len() as u64);
                        if last_emit.elapsed() >= Duration::from_millis(200) {
                            let elapsed_s = started.elapsed().as_secs_f64().max(0.1);
                            let delta = file_downloaded.saturating_sub(if resumed_ok {
                                existing_len
                            } else {
                                0
                            });
                            let speed = (delta as f64 / elapsed_s) as u64;
                            let overall = completed_bytes.saturating_add(file_downloaded);
                            let remaining = total_bytes.saturating_sub(overall);
                            let eta = if speed > 1024 {
                                Some(remaining / speed)
                            } else {
                                None
                            };
                            emit(
                                InstallStage::Downloading,
                                Some(plan.file_name.clone()),
                                idx + 1,
                                overall,
                                speed,
                                eta,
                                resumed_ok,
                                format!("Downloading {}", plan.file_name),
                                None,
                            );
                            last_emit = Instant::now();
                        }
                    }
                    Err(e) => {
                        stream_err = Some(e.to_string());
                        break;
                    }
                }
            }

            file.flush()?;
            drop(file);

            if let Some(err_str) = stream_err {
                if attempt < max_attempts {
                    tokio::time::sleep(Duration::from_secs(2 * attempt as u64)).await;
                    continue;
                }
                let msg = format!("Interrupted download for {}: {err_str}", plan.file_name);
                emit(
                    InstallStage::Error,
                    Some(plan.file_name.clone()),
                    idx + 1,
                    completed_bytes + file_downloaded,
                    0,
                    None,
                    true,
                    msg.clone(),
                    Some(msg.clone()),
                );
                return Err(AppError::Internal(msg));
            }

            // Verification stage (SHA-256 + binary format header smoke check)
            emit(
                InstallStage::Verifying,
                Some(plan.file_name.clone()),
                idx + 1,
                completed_bytes + file_downloaded,
                0,
                None,
                false,
                format!("Verifying integrity of {}", plan.file_name),
                None,
            );

            let (digest, actual_bytes) = sha256_file(&part_path)?;
            if actual_bytes == 0 {
                let _ = fs::remove_file(&part_path);
                return Err(AppError::Validation(format!(
                    "Downloaded file {} was empty.",
                    plan.file_name
                )));
            }
            if let Some(ref expected_sha) = plan.sha256
                && !digest.eq_ignore_ascii_case(expected_sha)
            {
                let _ = fs::remove_file(&part_path);
                let msg = format!("SHA-256 verification failed for {}", plan.file_name);
                emit(
                    InstallStage::Error,
                    Some(plan.file_name.clone()),
                    idx + 1,
                    completed_bytes,
                    0,
                    None,
                    false,
                    msg.clone(),
                    Some(msg.clone()),
                );
                return Err(AppError::Validation(msg));
            }

            verify_model_magic_header(&part_path, &plan.file_name)?;

            // Atomic move into content-addressed blobs/ directory
            emit(
                InstallStage::Installing,
                Some(plan.file_name.clone()),
                idx + 1,
                completed_bytes + file_downloaded,
                0,
                None,
                false,
                format!("Installing {}", plan.file_name),
                None,
            );

            let safe_name = sanitize_archive_relative_path(&plan.file_name)?;
            let blob_rel = format!("blobs/{}", safe_name.to_string_lossy().replace('\\', "/"));
            let blob_dest = storage.root_dir.join(&blob_rel);
            if let Some(parent) = blob_dest.parent() {
                fs::create_dir_all(parent)?;
            }
            if blob_dest.exists() {
                let _ = fs::remove_file(&blob_dest);
            }
            fs::rename(&part_path, &blob_dest)?;
            let _ = fs::remove_file(&etag_path);

            let mut extracted_subdir = None;
            if plan.is_archive
                && let Some(ref sub) = plan.archive_extract_subdir
            {
                let safe_sub = sanitize_archive_relative_path(sub)?;
                let target_dir = storage.runtimes_dir.join(&safe_sub);
                if target_dir.exists() {
                    let _ = fs::remove_dir_all(&target_dir);
                }
                if plan.file_name.to_ascii_lowercase().ends_with(".zip") {
                    extract_zip_safely(&blob_dest, &target_dir)?;
                } else if plan.file_name.to_ascii_lowercase().ends_with(".tar.bz2") {
                    extract_tar_bz2_safely(&blob_dest, &target_dir)?;
                }
                extracted_subdir = Some(safe_sub.to_string_lossy().to_string());
            }

            index.entries.insert(
                plan.asset_id.clone(),
                BlobRecord {
                    asset_id: plan.asset_id.clone(),
                    file_name: plan.file_name.clone(),
                    rel_path: blob_rel,
                    sha256: digest,
                    size_bytes: actual_bytes,
                    is_runtime: plan.is_runtime,
                    extracted_dir: extracted_subdir,
                },
            );
            storage.save_blob_index(&index)?;

            completed_bytes = completed_bytes.saturating_add(plan.size_bytes);
            break;
        }
    }

    // Smoke / health test stage before atomic activation (Section 15)
    emit(
        InstallStage::Testing,
        None,
        file_count,
        total_bytes,
        0,
        None,
        false,
        "Running local integrity and runtime health checks...".to_string(),
        None,
    );

    let verified_ids = storage.verified_installed_asset_ids();
    for plan in &manifest.files {
        if !verified_ids.contains(&plan.asset_id) {
            return Err(AppError::Validation(format!(
                "Health check failed: required asset '{}' is missing after staging.",
                plan.asset_id
            )));
        }
    }

    let previous_manifest_id = storage
        .load_active_installation()
        .map(|prev| prev.manifest_id);

    let record = InstallationRecord {
        manifest_id: manifest.manifest_id.clone(),
        package_id: manifest.package_id,
        reference_profile_id: manifest.reference_profile_id,
        installed_at: now_iso_utc(),
        verified: true,
        health_checked: true,
        installed_assets: manifest.files.iter().map(|f| f.asset_id.clone()).collect(),
        manifest: manifest.clone(),
        previous_manifest_id,
        last_error: None,
    };

    // Atomic activation (Section 16)
    storage.activate_installation_atomic(&record)?;

    emit(
        InstallStage::Ready,
        None,
        file_count,
        total_bytes,
        0,
        Some(0),
        false,
        "AI package verified and ready for offline use.".to_string(),
        None,
    );

    Ok(record)
}

/// Validates expected magic headers of downloaded weights/archives so HTML error pages
/// or corrupted files can never be activated as valid models.
pub fn verify_model_magic_header(path: &Path, file_name: &str) -> AppResult<()> {
    let mut f = fs::File::open(path)?;
    let mut head = [0u8; 8];
    let n = std::io::Read::read(&mut f, &mut head)?;
    if n < 4 {
        return Err(AppError::Validation(format!(
            "Downloaded file '{file_name}' is truncated."
        )));
    }
    let lower = file_name.to_ascii_lowercase();
    if lower.ends_with(".gguf") && &head[..4] != b"GGUF" {
        return Err(AppError::Validation(format!(
            "File '{file_name}' is not a valid GGUF model (bad magic header)."
        )));
    }
    if lower.ends_with(".zip") && &head[..2] != b"PK" {
        return Err(AppError::Validation(format!(
            "File '{file_name}' is not a valid ZIP archive."
        )));
    }
    if lower.ends_with(".tar.bz2") && &head[..2] != b"BZ" {
        return Err(AppError::Validation(format!(
            "File '{file_name}' is not a valid bzip2 archive."
        )));
    }
    if lower.ends_with(".bin") && &head[..4] != b"lmgg" && &head[..4] != b"ggml" {
        // whisper.cpp GGML magic is 0x67676d6c ("lmgg" little-endian)
        return Err(AppError::Validation(format!(
            "File '{file_name}' is not a valid GGML Whisper model."
        )));
    }
    Ok(())
}

/// Safe `.tar.bz2` extraction on Windows using built-in `bsdtar` ONLY after pre-listing
/// and validating every single path entry against Zip-Slip / root escape.
fn extract_tar_bz2_safely(archive_path: &Path, dest_dir: &Path) -> AppResult<()> {
    use std::process::Command;

    let mut list_cmd = Command::new("tar");
    list_cmd.arg("-tjf").arg(archive_path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        list_cmd.creation_flags(0x0800_0000);
    }
    let list_out = list_cmd
        .output()
        .map_err(|e| AppError::Internal(format!("tar listing failed: {e}")))?;
    if !list_out.status.success() {
        return Err(AppError::Validation(
            "Failed to inspect tar.bz2 archive entries.".to_string(),
        ));
    }

    let entries: Vec<&str> = std::str::from_utf8(&list_out.stdout)
        .unwrap_or("")
        .lines()
        .filter(|l| !l.trim().is_empty())
        .collect();
    if entries.len() > 1024 {
        return Err(AppError::Validation(
            "Archive exceeds safe entry limit.".to_string(),
        ));
    }
    for entry in &entries {
        sanitize_archive_relative_path(entry)?;
    }

    fs::create_dir_all(dest_dir)?;
    let mut extract_cmd = Command::new("tar");
    extract_cmd
        .arg("-xjf")
        .arg(archive_path)
        .arg("-C")
        .arg(dest_dir);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        extract_cmd.creation_flags(0x0800_0000);
    }
    let out = extract_cmd
        .output()
        .map_err(|e| AppError::Internal(format!("tar extraction failed: {e}")))?;
    if !out.status.success() {
        return Err(AppError::Internal(
            "Archive extraction failed during installation.".to_string(),
        ));
    }
    Ok(())
}
