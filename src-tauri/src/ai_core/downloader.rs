use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use futures_util::future::{Either, select};
use reqwest::header::{CONTENT_RANGE, ETAG, RANGE};
use std::pin::pin;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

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

pub struct DownloadControl {
    pub paused: AtomicBool,
    pub cancelled: AtomicBool,
    notify_tx: tokio::sync::watch::Sender<u64>,
}

impl Default for DownloadControl {
    fn default() -> Self {
        let (notify_tx, _rx) = tokio::sync::watch::channel(0u64);
        Self {
            paused: AtomicBool::new(false),
            cancelled: AtomicBool::new(false),
            notify_tx,
        }
    }
}

impl DownloadControl {
    fn bump(&self) {
        let next = self.notify_tx.borrow().wrapping_add(1);
        let _ = self.notify_tx.send(next);
    }

    pub fn subscribe(&self) -> tokio::sync::watch::Receiver<u64> {
        self.notify_tx.subscribe()
    }

    pub fn reset(&self) {
        self.paused.store(false, Ordering::SeqCst);
        self.cancelled.store(false, Ordering::SeqCst);
        self.bump();
    }

    pub fn request_pause(&self) {
        self.paused.store(true, Ordering::SeqCst);
        self.bump();
    }

    pub fn request_resume(&self) {
        self.paused.store(false, Ordering::SeqCst);
        self.bump();
    }

    pub fn request_cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
        self.paused.store(false, Ordering::SeqCst);
        self.bump();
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

    // Enforce HTTPS allowlist on every redirect hop + socket read timeout (Section 20)
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(45))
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
        .map_err(|e| {
            eprintln!("[ai_core::downloader] client build failed: {e}");
            AppError::Internal("Download client initialization failed.".to_string())
        })?;
    let mut ctrl_rx = control.subscribe();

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

            if control.is_paused() {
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
                while control.is_paused() {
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
                    let _ =
                        tokio::time::timeout(Duration::from_millis(500), ctrl_rx.changed()).await;
                }
            }

            let existing_len = tokio::fs::metadata(&part_path)
                .await
                .map(|m| m.len())
                .unwrap_or(0);
            let saved_etag = tokio::fs::read_to_string(&etag_path).await.ok();

            let mut req = client.get(&plan.url);
            if existing_len > 0 {
                req = req.header(RANGE, format!("bytes={existing_len}-"));
            }

            let wait_ctrl = async {
                loop {
                    if control.is_cancelled() || control.is_paused() {
                        break;
                    }
                    if ctrl_rx.changed().await.is_err() {
                        std::future::pending::<()>().await;
                    }
                }
            };
            let send_outcome = match select(pin!(req.send()), pin!(wait_ctrl)).await {
                Either::Left((res, _)) => Some(res),
                Either::Right(_) => None,
            };
            let resp = match send_outcome {
                None => {
                    if control.is_cancelled() {
                        emit(
                            InstallStage::Cancelled,
                            Some(plan.file_name.clone()),
                            idx + 1,
                            completed_bytes,
                            0,
                            None,
                            existing_len > 0,
                            "Installation cancelled. Partial download kept in staging for resume."
                                .to_string(),
                            None,
                        );
                        return Err(AppError::Validation(
                            "Installation cancelled by user.".to_string(),
                        ));
                    }
                    attempt = attempt.saturating_sub(1);
                    continue;
                }
                Some(Ok(r)) => r,
                Some(Err(e)) if attempt < max_attempts => {
                    eprintln!(
                        "[ai_core::downloader] transient connect error for {}: {e}",
                        plan.file_name
                    );
                    let wait_cancel = async {
                        loop {
                            if control.is_cancelled() {
                                break;
                            }
                            if ctrl_rx.changed().await.is_err() {
                                std::future::pending::<()>().await;
                            }
                        }
                    };
                    let _ = select(
                        pin!(tokio::time::sleep(Duration::from_secs(2 * attempt as u64))),
                        pin!(wait_cancel),
                    )
                    .await;
                    continue;
                }
                Some(Err(e)) => {
                    eprintln!(
                        "[ai_core::downloader] network error downloading {}: {e}",
                        plan.file_name
                    );
                    let msg = format!(
                        "Network error downloading {}. Please check your connection and try again.",
                        plan.file_name
                    );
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
            let content_range = resp
                .headers()
                .get(CONTENT_RANGE)
                .and_then(|v| v.to_str().ok())
                .map(str::trim);

            // Handle HTTP 416 Range Not Satisfiable (already fully downloaded or stale .part file)
            let mut already_complete_part = false;
            if status.as_u16() == 416 && existing_len > 0 {
                let total_from_range = content_range
                    .and_then(|cr| cr.rsplit('/').next())
                    .and_then(|s| s.parse::<u64>().ok());
                if total_from_range == Some(existing_len) {
                    already_complete_part = true;
                } else {
                    let _ = tokio::fs::remove_file(&part_path).await;
                    let _ = tokio::fs::remove_file(&etag_path).await;
                    if attempt <= max_attempts {
                        attempt = attempt.saturating_sub(1);
                        continue;
                    }
                }
            }

            let mut file_downloaded = existing_len;
            if !already_complete_part {
                let expected_range_prefix = format!("bytes {existing_len}-");
                let range_matches =
                    content_range.is_some_and(|cr| cr.starts_with(&expected_range_prefix));
                let resumed_ok = status.as_u16() == 206
                    && existing_len > 0
                    && range_matches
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
                    let _ = tokio::fs::write(&etag_path, et).await;
                }

                let mut file = if resumed_ok {
                    tokio::fs::OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(&part_path)
                        .await?
                } else {
                    tokio::fs::OpenOptions::new()
                        .create(true)
                        .write(true)
                        .truncate(true)
                        .open(&part_path)
                        .await?
                };

                file_downloaded = if resumed_ok { existing_len } else { 0 };
                let started = Instant::now();
                let mut last_emit = Instant::now();
                let mut stream = resp.bytes_stream();
                let mut stream_err: Option<String> = None;
                let mut paused_mid_stream = false;
                let max_allowed_bytes: u64 = if plan.size_bytes > 0 {
                    plan.size_bytes.saturating_add(16 * 1024 * 1024)
                } else {
                    16 * 1024 * 1024 * 1024
                };

                loop {
                    if control.is_cancelled() {
                        let _ = file.flush().await;
                        emit(
                            InstallStage::Cancelled,
                            Some(plan.file_name.clone()),
                            idx + 1,
                            completed_bytes + file_downloaded,
                            0,
                            None,
                            resumed_ok || file_downloaded > 0,
                            "Installation cancelled. Partial file preserved in staging."
                                .to_string(),
                            None,
                        );
                        return Err(AppError::Validation(
                            "Installation cancelled by user.".to_string(),
                        ));
                    }
                    if control.is_paused() {
                        paused_mid_stream = true;
                        break;
                    }

                    let wait_ctrl = async {
                        loop {
                            if control.is_cancelled() || control.is_paused() {
                                break;
                            }
                            if ctrl_rx.changed().await.is_err() {
                                std::future::pending::<()>().await;
                            }
                        }
                    };
                    let next_item = match select(pin!(stream.next()), pin!(wait_ctrl)).await {
                        Either::Left((item, _)) => Some(item),
                        Either::Right(_) => None,
                    };

                    let Some(maybe_chunk) = next_item else {
                        if control.is_cancelled() {
                            let _ = file.flush().await;
                            emit(
                                InstallStage::Cancelled,
                                Some(plan.file_name.clone()),
                                idx + 1,
                                completed_bytes + file_downloaded,
                                0,
                                None,
                                resumed_ok || file_downloaded > 0,
                                "Installation cancelled. Partial file preserved in staging."
                                    .to_string(),
                                None,
                            );
                            return Err(AppError::Validation(
                                "Installation cancelled by user.".to_string(),
                            ));
                        }
                        paused_mid_stream = true;
                        break;
                    };

                    let Some(chunk_res) = maybe_chunk else {
                        break;
                    };

                    match chunk_res {
                        Ok(chunk) => {
                            let next_downloaded =
                                file_downloaded.saturating_add(chunk.len() as u64);
                            if next_downloaded > max_allowed_bytes {
                                stream_err = Some(
                                    "Downloaded stream exceeded expected asset size ceiling."
                                        .to_string(),
                                );
                                break;
                            }
                            file.write_all(&chunk).await?;
                            file_downloaded = next_downloaded;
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
                            eprintln!(
                                "[ai_core::downloader] stream error for {}: {e}",
                                plan.file_name
                            );
                            stream_err =
                                Some("Connection interrupted while downloading.".to_string());
                            break;
                        }
                    }
                }

                file.flush().await?;
                drop(file);
                drop(stream);

                if paused_mid_stream {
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
                    while control.is_paused() {
                        if control.is_cancelled() {
                            emit(
                                InstallStage::Cancelled,
                                Some(plan.file_name.clone()),
                                idx + 1,
                                completed_bytes + file_downloaded,
                                0,
                                None,
                                true,
                                "Installation cancelled. Partial file preserved in staging."
                                    .to_string(),
                                None,
                            );
                            return Err(AppError::Validation(
                                "Installation cancelled by user.".to_string(),
                            ));
                        }
                        let _ = tokio::time::timeout(Duration::from_millis(500), ctrl_rx.changed())
                            .await;
                    }
                    // Reconnect cleanly from saved byte offset without consuming a retry attempt
                    attempt = attempt.saturating_sub(1);
                    continue;
                }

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
            }

            // Verification stage (SHA-256 + binary format header smoke check offloaded to blocking pool)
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

            let part_for_hash = part_path.clone();
            let (digest, actual_bytes) =
                tokio::task::spawn_blocking(move || sha256_file(&part_for_hash))
                    .await
                    .map_err(|e| AppError::Internal(e.to_string()))??;
            if actual_bytes == 0 {
                let _ = tokio::fs::remove_file(&part_path).await;
                return Err(AppError::Validation(format!(
                    "Downloaded file {} was empty.",
                    plan.file_name
                )));
            }
            // Fail-closed: every managed asset (runtime archives & model weights) MUST pin SHA-256.
            if plan.sha256.is_none() {
                let _ = tokio::fs::remove_file(&part_path).await;
                let msg = format!(
                    "Missing pinned SHA-256 digest for managed asset {}",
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
                return Err(AppError::Validation(msg));
            }
            if let Some(ref expected_sha) = plan.sha256
                && !digest.eq_ignore_ascii_case(expected_sha)
            {
                let _ = tokio::fs::remove_file(&part_path).await;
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

            let part_for_magic = part_path.clone();
            let name_for_magic = plan.file_name.clone();
            tokio::task::spawn_blocking(move || {
                verify_model_magic_header(&part_for_magic, &name_for_magic)
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;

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
                tokio::fs::create_dir_all(parent).await?;
            }
            let part_for_move = part_path.clone();
            let blob_for_move = blob_dest.clone();
            tokio::task::spawn_blocking(move || {
                crate::fs_util::atomic_replace_file(&part_for_move, &blob_for_move)
            })
            .await
            .map_err(|e| AppError::Internal(e.to_string()))??;
            let _ = tokio::fs::remove_file(&etag_path).await;

            let mut extracted_subdir = None;
            if plan.is_archive
                && let Some(ref sub) = plan.archive_extract_subdir
            {
                let safe_sub = sanitize_archive_relative_path(sub)?;
                let target_dir = storage.runtimes_dir.join(&safe_sub);
                let blob_for_extract = blob_dest.clone();
                let target_for_extract = target_dir.clone();
                let lower_name = plan.file_name.to_ascii_lowercase();
                tokio::task::spawn_blocking(move || -> AppResult<()> {
                    // Extract into a sibling staging directory first so a mid-extract failure
                    // NEVER deletes the previously working runtime installation.
                    let parent = target_for_extract.parent().ok_or_else(|| {
                        AppError::Internal("Invalid runtime target dir".to_string())
                    })?;
                    fs::create_dir_all(parent)?;
                    let base_name = target_for_extract
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("runtime");
                    let nonce = uuid::Uuid::new_v4().simple();
                    let staging_dir = parent.join(format!("{base_name}.staging-{nonce}"));
                    let backup_dir = parent.join(format!("{base_name}.old-{nonce}"));

                    let extract_res: AppResult<()> = if lower_name.ends_with(".zip") {
                        extract_zip_safely(&blob_for_extract, &staging_dir).map(|_| ())
                    } else if lower_name.ends_with(".tar.bz2") {
                        extract_tar_bz2_safely(&blob_for_extract, &staging_dir)
                    } else {
                        Ok(())
                    };
                    if let Err(err) = extract_res {
                        let _ = fs::remove_dir_all(&staging_dir);
                        return Err(err);
                    }

                    let had_prev = target_for_extract.exists();
                    if had_prev {
                        fs::rename(&target_for_extract, &backup_dir).map_err(|e| {
                            let _ = fs::remove_dir_all(&staging_dir);
                            AppError::Io(format!(
                                "Failed to rotate previous runtime directory: {e}"
                            ))
                        })?;
                    }
                    if let Err(e) = fs::rename(&staging_dir, &target_for_extract) {
                        let _ = fs::remove_dir_all(&staging_dir);
                        if had_prev {
                            let _ = fs::rename(&backup_dir, &target_for_extract);
                        }
                        return Err(AppError::Io(format!(
                            "Failed to activate extracted runtime directory: {e}"
                        )));
                    }
                    if had_prev {
                        let _ = fs::remove_dir_all(&backup_dir);
                    }
                    Ok(())
                })
                .await
                .map_err(|e| AppError::Internal(e.to_string()))??;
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

fn resolve_system_tar_exe() -> PathBuf {
    #[cfg(windows)]
    {
        if let Some(sysroot) = std::env::var_os("SystemRoot") {
            let candidate = PathBuf::from(sysroot).join("System32").join("tar.exe");
            if candidate.is_file() {
                return candidate;
            }
        }
        PathBuf::from(r"C:\Windows\System32\tar.exe")
    }
    #[cfg(not(windows))]
    {
        PathBuf::from("/usr/bin/tar")
    }
}

/// Safe `.tar.bz2` extraction on Windows using `%SystemRoot%\System32\tar.exe` ONLY after verbose
/// pre-listing (`-tvjf`) verifies entry types (no symlinks/hardlinks/devices), cumulative
/// uncompressed size (<= 512 MB), and every path against Zip-Slip / root escape.
fn extract_tar_bz2_safely(archive_path: &Path, dest_dir: &Path) -> AppResult<()> {
    use std::process::Command;

    const MAX_EXTRACTED_BYTES: u64 = 512 * 1024 * 1024;
    let tar_exe = resolve_system_tar_exe();

    let mut list_cmd = Command::new(&tar_exe);
    // `--numeric-owner` forces numeric uid/gid with zero spaces (prevents Windows `NT AUTHORITY\SYSTEM`
    // or domain user names with spaces from shifting column indices and bypassing size checks).
    list_cmd
        .arg("-tvjf")
        .arg(archive_path)
        .arg("--numeric-owner");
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

    let verbose_lines: Vec<&str> = std::str::from_utf8(&list_out.stdout)
        .unwrap_or("")
        .lines()
        .filter(|l| !l.trim().is_empty())
        .collect();
    if verbose_lines.len() > 1024 {
        return Err(AppError::Validation(
            "Archive exceeds safe entry limit.".to_string(),
        ));
    }

    let mut total_uncompressed: u64 = 0;
    for line in &verbose_lines {
        let first_char = line.chars().next().unwrap_or('?');
        if first_char != '-' && first_char != 'd' {
            return Err(AppError::Validation(
                "Archive contains disallowed non-regular entry type (link or special file)."
                    .to_string(),
            ));
        }
        if line.contains(" -> ") || line.contains(" link to ") {
            return Err(AppError::Validation(
                "Archive contains disallowed link target.".to_string(),
            ));
        }
        // bsdtar `-tv --numeric-owner` output: `<perms> <links> <uid> <gid> <size> <mon> <day> <time/year> <name>`
        let fields: Vec<&str> = line.split_whitespace().collect();
        if first_char == '-' {
            let sz = fields
                .get(4)
                .and_then(|s| s.parse::<u64>().ok())
                .ok_or_else(|| {
                    AppError::Validation(
                        "Unable to verify tar.bz2 entry size; blocking extraction.".to_string(),
                    )
                })?;
            total_uncompressed = total_uncompressed.saturating_add(sz);
            if total_uncompressed > MAX_EXTRACTED_BYTES {
                return Err(AppError::Validation(
                    "Archive exceeds safe uncompressed extraction limit.".to_string(),
                ));
            }
        }
    }

    // Also run plain `-tjf` to get exact unparsed paths (handles spaces in filenames cleanly)
    let mut names_cmd = Command::new(&tar_exe);
    names_cmd.arg("-tjf").arg(archive_path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        names_cmd.creation_flags(0x0800_0000);
    }
    let names_out = names_cmd
        .output()
        .map_err(|e| AppError::Internal(format!("tar path listing failed: {e}")))?;
    if !names_out.status.success() {
        return Err(AppError::Validation(
            "Failed to inspect tar.bz2 archive paths.".to_string(),
        ));
    }
    let entries: Vec<&str> = std::str::from_utf8(&names_out.stdout)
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
    let mut extract_cmd = Command::new(&tar_exe);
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
    // Defense-in-depth: verify actual extracted byte footprint on disk stays within ceiling
    let actual_bytes = dir_total_bytes(dest_dir, 16);
    if actual_bytes > MAX_EXTRACTED_BYTES {
        let _ = fs::remove_dir_all(dest_dir);
        return Err(AppError::Validation(
            "Extracted archive exceeded safe disk limit.".to_string(),
        ));
    }
    Ok(())
}

fn dir_total_bytes(dir: &Path, max_depth: usize) -> u64 {
    let mut total = 0u64;
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if let Ok(meta) = fs::symlink_metadata(&p) {
            if meta.is_file() {
                total = total.saturating_add(meta.len());
            } else if meta.is_dir() && !meta.file_type().is_symlink() && max_depth > 0 {
                total = total.saturating_add(dir_total_bytes(&p, max_depth - 1));
            }
        }
    }
    total
}
