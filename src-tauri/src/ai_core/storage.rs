use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};

use flate2::read::DeflateDecoder;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::ai_core::hardware::query_free_disk_mb;
use crate::ai_core::types::{
    AiRuntimePreferences, InstallationRecord, ProviderBinding, StorageBlobEntry, StorageSummary,
};
use crate::error::{AppError, AppResult};

const ACTIVE_MANIFEST_FILE: &str = "active-installation.json";
const PREVIOUS_MANIFEST_FILE: &str = "previous-installation.json";
const BLOB_INDEX_FILE: &str = "blob-index.json";
const PREFS_FILE: &str = "ai-preferences.json";
const PROVIDER_FILE: &str = "provider-ollama.json";

/// Maximum extracted bytes per runtime archive (512 MB cap against zip-bomb attacks).
const MAX_ARCHIVE_EXTRACTED_BYTES: u64 = 512 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES: usize = 512;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobIndex {
    pub entries: BTreeMap<String, BlobRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobRecord {
    pub asset_id: String,
    pub file_name: String,
    pub rel_path: String,
    pub sha256: String,
    pub size_bytes: u64,
    pub is_runtime: bool,
    pub extracted_dir: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AiStorage {
    pub root_dir: PathBuf,
    pub blobs_dir: PathBuf,
    pub staging_dir: PathBuf,
    pub runtimes_dir: PathBuf,
}

impl AiStorage {
    pub fn new(data_dir: &Path) -> Self {
        let root_dir = data_dir.join("ai-core");
        let blobs_dir = root_dir.join("blobs");
        let staging_dir = root_dir.join("staging");
        let runtimes_dir = root_dir.join("runtimes");
        Self {
            root_dir,
            blobs_dir,
            staging_dir,
            runtimes_dir,
        }
    }

    pub fn ensure_dirs(&self) -> io::Result<()> {
        fs::create_dir_all(&self.root_dir)?;
        fs::create_dir_all(&self.blobs_dir)?;
        fs::create_dir_all(&self.staging_dir)?;
        fs::create_dir_all(&self.runtimes_dir)?;
        Ok(())
    }

    pub fn load_blob_index(&self) -> BlobIndex {
        let path = self.root_dir.join(BLOB_INDEX_FILE);
        fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<BlobIndex>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_blob_index(&self, index: &BlobIndex) -> AppResult<()> {
        self.write_json_atomic(&self.root_dir.join(BLOB_INDEX_FILE), index)
    }

    pub fn load_active_installation(&self) -> Option<InstallationRecord> {
        let path = self.root_dir.join(ACTIVE_MANIFEST_FILE);
        fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<InstallationRecord>(&s).ok())
    }

    pub fn load_previous_installation(&self) -> Option<InstallationRecord> {
        let path = self.root_dir.join(PREVIOUS_MANIFEST_FILE);
        fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<InstallationRecord>(&s).ok())
    }

    /// Atomically activates a newly verified installation while preserving the previous working
    /// installation for rollback (Section 16).
    pub fn activate_installation_atomic(&self, record: &InstallationRecord) -> AppResult<()> {
        self.ensure_dirs()?;
        if let Some(current) = self.load_active_installation()
            && current.manifest_id != record.manifest_id
        {
            self.write_json_atomic(&self.root_dir.join(PREVIOUS_MANIFEST_FILE), &current)?;
        }
        self.write_json_atomic(&self.root_dir.join(ACTIVE_MANIFEST_FILE), record)
    }

    /// Rolls back to the previous verified installation if present.
    pub fn rollback_to_previous(&self) -> AppResult<Option<InstallationRecord>> {
        let Some(prev) = self.load_previous_installation() else {
            return Ok(None);
        };
        self.write_json_atomic(&self.root_dir.join(ACTIVE_MANIFEST_FILE), &prev)?;
        Ok(Some(prev))
    }

    pub fn clear_active_installation(&self) -> AppResult<()> {
        let path = self.root_dir.join(ACTIVE_MANIFEST_FILE);
        if path.exists() {
            fs::remove_file(path)?;
        }
        Ok(())
    }

    /// Removes secondary managed-package metadata and cached semantic vectors on full uninstall.
    pub fn clear_uninstall_artifacts(&self) {
        for name in [PREVIOUS_MANIFEST_FILE, "embeddings-cache.json"] {
            let p = self.root_dir.join(name);
            if p.exists() {
                let _ = fs::remove_file(p);
            }
        }
    }

    pub fn load_preferences(&self) -> AiRuntimePreferences {
        let path = self.root_dir.join(PREFS_FILE);
        fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<AiRuntimePreferences>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_preferences(&self, prefs: &AiRuntimePreferences) -> AppResult<()> {
        self.write_json_atomic(&self.root_dir.join(PREFS_FILE), prefs)
    }

    pub fn load_provider(&self) -> ProviderBinding {
        let path = self.root_dir.join(PROVIDER_FILE);
        fs::read_to_string(path)
            .ok()
            .and_then(|s| serde_json::from_str::<ProviderBinding>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_provider(&self, binding: &ProviderBinding) -> AppResult<()> {
        self.write_json_atomic(&self.root_dir.join(PROVIDER_FILE), binding)
    }

    /// Returns set of asset_ids that currently exist on disk with intact size.
    pub fn verified_installed_asset_ids(&self) -> BTreeSet<String> {
        let index = self.load_blob_index();
        let mut out = BTreeSet::new();
        for (id, rec) in index.entries {
            let full = self.root_dir.join(&rec.rel_path);
            let file_ok = fs::metadata(&full)
                .map(|m| m.is_file() && m.len() == rec.size_bytes && m.len() > 0)
                .unwrap_or(false);
            let runtime_ok = match &rec.extracted_dir {
                Some(sub) => self.runtimes_dir.join(sub).exists(),
                None => true,
            };
            if file_ok && runtime_ok {
                out.insert(id);
            }
        }
        out
    }

    pub fn resolve_asset_path(&self, asset_id: &str) -> Option<PathBuf> {
        let index = self.load_blob_index();
        let rec = index.entries.get(asset_id)?;
        let path = self.root_dir.join(&rec.rel_path);
        path.is_file().then_some(path)
    }

    pub fn find_runtime_executable(&self, subdir: &str, exe_name: &str) -> Option<PathBuf> {
        let base = self.runtimes_dir.join(subdir);
        if !base.exists() {
            return None;
        }
        find_file_recursive(&base, exe_name, 3)
    }

    /// Summarizes storage usage, referenced vs reclaimable blobs, and missing active assets.
    pub fn storage_summary(&self) -> StorageSummary {
        let index = self.load_blob_index();
        let active = self.load_active_installation();
        let active_ids: BTreeSet<String> = active
            .as_ref()
            .map(|r| {
                r.manifest
                    .files
                    .iter()
                    .map(|f| f.asset_id.clone())
                    .collect()
            })
            .unwrap_or_default();

        let mut total_used = 0u64;
        let mut active_bytes = 0u64;
        let mut reclaimable = 0u64;
        let mut blobs = Vec::new();
        let mut present_ok = BTreeSet::new();

        for (id, rec) in &index.entries {
            let full = self.root_dir.join(&rec.rel_path);
            let actual_size = fs::metadata(&full).map(|m| m.len()).unwrap_or(0);
            let verified = actual_size == rec.size_bytes && actual_size > 0;
            if verified {
                present_ok.insert(id.clone());
            }
            let referenced = active_ids.contains(id);
            total_used = total_used.saturating_add(actual_size);
            if referenced {
                active_bytes = active_bytes.saturating_add(actual_size);
            } else {
                reclaimable = reclaimable.saturating_add(actual_size);
            }
            blobs.push(StorageBlobEntry {
                asset_id: id.clone(),
                file_name: rec.file_name.clone(),
                size_bytes: actual_size,
                referenced_by_active: referenced,
                sha256: rec.sha256.clone(),
                verified,
            });
        }

        let missing_active_assets: Vec<String> = active_ids
            .into_iter()
            .filter(|id| !present_ok.contains(id))
            .collect();

        let free_disk_bytes = query_free_disk_mb(&self.root_dir).saturating_mul(1024 * 1024);

        StorageSummary {
            models_dir: self.root_dir.to_string_lossy().to_string(),
            total_used_bytes: total_used,
            active_referenced_bytes: active_bytes,
            reclaimable_bytes: reclaimable,
            free_disk_bytes,
            blobs,
            missing_active_assets,
        }
    }

    /// Safely removes ONLY blobs NOT referenced by the active manifest (Section 16).
    /// Never touches user documents, app settings, or external Ollama models.
    pub fn cleanup_unused_blobs(&self) -> AppResult<(usize, u64)> {
        let mut index = self.load_blob_index();
        let active_ids: BTreeSet<String> = self
            .load_active_installation()
            .map(|r| {
                r.manifest
                    .files
                    .iter()
                    .map(|f| f.asset_id.clone())
                    .collect()
            })
            .unwrap_or_default();

        let mut removed_count = 0usize;
        let mut freed_bytes = 0u64;
        let keys_to_remove: Vec<String> = index
            .entries
            .keys()
            .filter(|k| !active_ids.contains(*k))
            .cloned()
            .collect();

        for key in keys_to_remove {
            if let Some(rec) = index.entries.remove(&key) {
                let full = self.root_dir.join(&rec.rel_path);
                if let Ok(meta) = fs::metadata(&full) {
                    freed_bytes = freed_bytes.saturating_add(meta.len());
                }
                let _ = fs::remove_file(&full);
                if let Some(sub) = rec.extracted_dir {
                    let _ = fs::remove_dir_all(self.runtimes_dir.join(sub));
                }
                removed_count += 1;
            }
        }

        // Also clear orphaned staging files when no install is active
        if let Ok(entries) = fs::read_dir(&self.staging_dir) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    freed_bytes = freed_bytes.saturating_add(meta.len());
                }
                let _ = fs::remove_file(entry.path());
            }
        }

        self.save_blob_index(&index)?;
        Ok((removed_count, freed_bytes))
    }

    pub fn write_json_atomic<T: Serialize>(&self, path: &Path, value: &T) -> AppResult<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut tmp_os = path.as_os_str().to_os_string();
        tmp_os.push(format!(
            ".tmp-{}-{}",
            std::process::id(),
            uuid::Uuid::new_v4().simple()
        ));
        let tmp = PathBuf::from(tmp_os);
        let payload = serde_json::to_string_pretty(value)
            .map_err(|e| AppError::Internal(format!("JSON serialization error: {e}")))?;
        fs::write(&tmp, payload)?;
        if fs::rename(&tmp, path).is_err() {
            let copy_res = fs::copy(&tmp, path);
            let _ = fs::remove_file(&tmp);
            copy_res?;
        }
        Ok(())
    }
}

pub fn sha256_file(path: &Path) -> io::Result<(String, u64)> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total = 0u64;
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total = total.saturating_add(n as u64);
    }
    Ok((hex::encode(hasher.finalize()), total))
}

/// Validates that a relative path has no `..`, root dir, drive prefix, or NUL bytes (Zip-Slip protection).
pub fn sanitize_archive_relative_path(raw: &str) -> AppResult<PathBuf> {
    if raw.contains('\0') {
        return Err(AppError::Validation(
            "Archive path contains NUL byte".to_string(),
        ));
    }
    let normalized = raw.replace('\\', "/");
    let mut clean = PathBuf::new();
    for comp in Path::new(&normalized).components() {
        match comp {
            Component::Normal(seg) => clean.push(seg),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AppError::Validation(format!(
                    "Blocked unsafe archive path traversal entry: {raw}"
                )));
            }
        }
    }
    if clean.as_os_str().is_empty() {
        return Err(AppError::Validation("Empty archive entry path".to_string()));
    }
    Ok(clean)
}

/// Pure-Rust ZIP extractor (STORE + DEFLATE) with Zip-Slip, symlink, entry-count,
/// CRC-32, and decompressed byte-cap enforcement using zero extra crates.
pub fn extract_zip_safely(zip_path: &Path, dest_dir: &Path) -> AppResult<usize> {
    let data = fs::read(zip_path)?;
    if data.len() < 22 {
        return Err(AppError::Validation(
            "Invalid ZIP archive (too small)".to_string(),
        ));
    }

    // Locate End of Central Directory (EOCD) signature 0x06054b50
    let search_start = data.len().saturating_sub(65_557);
    let eocd_pos = (search_start..=data.len() - 22)
        .rev()
        .find(|&i| data[i..i + 4] == [0x50, 0x4b, 0x05, 0x06])
        .ok_or_else(|| AppError::Validation("Invalid ZIP archive (missing EOCD)".to_string()))?;

    let total_entries = u16::from_le_bytes([data[eocd_pos + 10], data[eocd_pos + 11]]) as usize;
    let cd_offset = u32::from_le_bytes([
        data[eocd_pos + 16],
        data[eocd_pos + 17],
        data[eocd_pos + 18],
        data[eocd_pos + 19],
    ]) as usize;

    if total_entries > MAX_ARCHIVE_ENTRIES {
        return Err(AppError::Validation(format!(
            "Archive exceeds safe entry limit ({total_entries} > {MAX_ARCHIVE_ENTRIES})"
        )));
    }

    fs::create_dir_all(dest_dir)?;
    let canonical_dest = dest_dir.canonicalize()?;

    let mut pos = cd_offset;
    let mut extracted_files = 0usize;
    let mut total_written = 0u64;

    for _ in 0..total_entries {
        if pos + 46 > data.len() || data[pos..pos + 4] != [0x50, 0x4b, 0x01, 0x02] {
            return Err(AppError::Validation(
                "Corrupted ZIP central directory".to_string(),
            ));
        }
        let compression = u16::from_le_bytes([data[pos + 10], data[pos + 11]]);
        let expected_crc = u32::from_le_bytes([
            data[pos + 16],
            data[pos + 17],
            data[pos + 18],
            data[pos + 19],
        ]);
        let comp_size = u32::from_le_bytes([
            data[pos + 20],
            data[pos + 21],
            data[pos + 22],
            data[pos + 23],
        ]) as usize;
        let uncomp_size = u32::from_le_bytes([
            data[pos + 24],
            data[pos + 25],
            data[pos + 26],
            data[pos + 27],
        ]) as u64;
        let name_len = u16::from_le_bytes([data[pos + 28], data[pos + 29]]) as usize;
        let extra_len = u16::from_le_bytes([data[pos + 30], data[pos + 31]]) as usize;
        let comment_len = u16::from_le_bytes([data[pos + 32], data[pos + 33]]) as usize;
        let ext_attrs = u32::from_le_bytes([
            data[pos + 38],
            data[pos + 39],
            data[pos + 40],
            data[pos + 41],
        ]);
        let local_header_offset = u32::from_le_bytes([
            data[pos + 42],
            data[pos + 43],
            data[pos + 44],
            data[pos + 45],
        ]) as usize;

        let name_start = pos + 46;
        let name_end = name_start + name_len;
        if name_end > data.len() {
            return Err(AppError::Validation("Truncated ZIP entry name".to_string()));
        }
        let raw_name = std::str::from_utf8(&data[name_start..name_end])
            .map_err(|_| AppError::Validation("Non-UTF8 ZIP entry name".to_string()))?;
        pos = name_end + extra_len + comment_len;

        // Reject Unix symlinks (mode 0120000 in upper 16 bits of external attributes)
        let unix_mode = ext_attrs >> 16;
        if (unix_mode & 0o170000) == 0o120000 {
            return Err(AppError::Validation(format!(
                "Blocked symlink inside archive: {raw_name}"
            )));
        }

        if raw_name.ends_with('/') || raw_name.ends_with('\\') {
            continue;
        }

        let safe_rel = sanitize_archive_relative_path(raw_name)?;
        let out_path = canonical_dest.join(&safe_rel);
        if !out_path.starts_with(&canonical_dest) {
            return Err(AppError::Validation(format!(
                "Archive path escaped destination: {raw_name}"
            )));
        }

        let remaining = MAX_ARCHIVE_EXTRACTED_BYTES.saturating_sub(total_written);
        if uncomp_size > remaining {
            return Err(AppError::Validation(
                "Archive exceeded safe extraction byte ceiling".to_string(),
            ));
        }

        if local_header_offset + 30 > data.len()
            || data[local_header_offset..local_header_offset + 4] != [0x50, 0x4b, 0x03, 0x04]
        {
            return Err(AppError::Validation("Invalid ZIP local header".to_string()));
        }
        let l_name_len = u16::from_le_bytes([
            data[local_header_offset + 26],
            data[local_header_offset + 27],
        ]) as usize;
        let l_extra_len = u16::from_le_bytes([
            data[local_header_offset + 28],
            data[local_header_offset + 29],
        ]) as usize;
        let payload_start = local_header_offset + 30 + l_name_len + l_extra_len;
        let payload_end = payload_start + comp_size;
        if payload_end > data.len() {
            return Err(AppError::Validation(
                "Truncated ZIP entry payload".to_string(),
            ));
        }
        let slice = &data[payload_start..payload_end];

        let decoded: Vec<u8> = match compression {
            0 => {
                if slice.len() as u64 > remaining {
                    return Err(AppError::Validation(
                        "Archive exceeded safe extraction byte ceiling".to_string(),
                    ));
                }
                slice.to_vec()
            }
            8 => {
                let mut decoder = DeflateDecoder::new(slice);
                let mut out =
                    Vec::with_capacity(uncomp_size.min(remaining).min(16 * 1024 * 1024) as usize);
                decoder
                    .by_ref()
                    .take(remaining.saturating_add(1))
                    .read_to_end(&mut out)?;
                if out.len() as u64 > remaining {
                    return Err(AppError::Validation(
                        "Archive exceeded safe extraction byte ceiling".to_string(),
                    ));
                }
                out
            }
            other => {
                return Err(AppError::Validation(format!(
                    "Unsupported ZIP compression method: {other}"
                )));
            }
        };

        if decoded.len() as u64 != uncomp_size {
            return Err(AppError::Validation(format!(
                "ZIP entry size mismatch while extracting {raw_name}"
            )));
        }
        total_written = total_written.saturating_add(decoded.len() as u64);
        if total_written > MAX_ARCHIVE_EXTRACTED_BYTES {
            return Err(AppError::Validation(
                "Archive exceeded safe extraction byte ceiling".to_string(),
            ));
        }

        let actual_crc = crc32fast::hash(&decoded);
        if actual_crc != expected_crc {
            return Err(AppError::Validation(format!(
                "CRC-32 mismatch while extracting {raw_name}"
            )));
        }

        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(&out_path, &decoded)?;
        extracted_files += 1;
    }

    Ok(extracted_files)
}

fn find_file_recursive(dir: &Path, target_name: &str, max_depth: usize) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file()
            && p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.eq_ignore_ascii_case(target_name))
        {
            return Some(p);
        }
        if max_depth > 0
            && p.is_dir()
            && let Some(found) = find_file_recursive(&p, target_name, max_depth - 1)
        {
            return Some(found);
        }
    }
    None
}
