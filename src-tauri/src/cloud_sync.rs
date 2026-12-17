use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use crate::db::AppDatabase;
use crate::error::{AppError, AppResult};
use crate::models::{BootstrapPayload, CloudBackupFileEntry, OneDriveStatus};
use crate::security::allowlist::assert_safe_local_sync_folder;
use crate::time_util::{local_date_ymd, now_utc_iso_millis, system_time_to_utc_iso_millis};

const PRIMARY_SYNC_FILE: &str = "vellium-tasks-sync.json";
const PREVIOUS_SYNC_FILE: &str = "vellium-tasks-previous.json";
const LEGACY_PRIMARY_SYNC_FILE: &str = "agendamea-onedrive-sync.json";
const LEGACY_PREVIOUS_SYNC_FILE: &str = "agendamea-onedrive-previous.json";
const MAX_DAILY_BACKUPS: usize = 15;

pub struct ParsedBackupFile {
    pub file_path: PathBuf,
    pub mtime_iso: String,
    pub size_bytes: u64,
    pub todo_count: usize,
    pub category_count: usize,
    pub payload: Value,
}

pub struct CloudSyncService {
    db: Arc<AppDatabase>,
    data_dir: PathBuf,
    write_lock: Mutex<()>,
}

impl CloudSyncService {
    pub fn new(db: Arc<AppDatabase>, data_dir: PathBuf) -> Self {
        Self {
            db,
            data_dir,
            write_lock: Mutex::new(()),
        }
    }

    pub fn detect_default_folder(&self) -> PathBuf {
        for var in ["OneDriveConsumer", "OneDrive", "OneDriveCommercial"] {
            if let Ok(val) = std::env::var(var) {
                let p = PathBuf::from(val.trim());
                if p.is_dir() {
                    let legacy = p.join("Agendamea");
                    if legacy.is_dir() && !p.join("Vellium Tasks").is_dir() {
                        return legacy;
                    }
                    return p.join("Vellium Tasks");
                }
            }
        }
        if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
            let candidate = PathBuf::from(home).join("OneDrive");
            if candidate.is_dir() {
                let legacy = candidate.join("Agendamea");
                if legacy.is_dir() && !candidate.join("Vellium Tasks").is_dir() {
                    return legacy;
                }
                return candidate.join("Vellium Tasks");
            }
        }
        self.data_dir.join("Backups")
    }

    fn resolve_validated_folder(&self, configured_raw: Option<&str>) -> AppResult<(PathBuf, bool)> {
        let custom = configured_raw.map(str::trim).unwrap_or("");
        if custom.is_empty() {
            return Ok((self.detect_default_folder(), false));
        }
        let safe = assert_safe_local_sync_folder(custom)?;
        Ok((safe, true))
    }

    pub fn resolve_status(&self) -> AppResult<OneDriveStatus> {
        let settings = self.db.get_settings()?;
        let custom = settings
            .onedrive_custom_path
            .as_deref()
            .map(str::trim)
            .unwrap_or("");
        let (folder, connected) = if custom.is_empty() {
            (self.detect_default_folder(), false)
        } else {
            match assert_safe_local_sync_folder(custom) {
                Ok(safe) => (safe, true),
                Err(_) => (self.detect_default_folder(), false),
            }
        };
        let sync_file = folder.join(PRIMARY_SYNC_FILE);
        let candidates = list_candidate_files(&folder);
        let valid = read_valid_backup(&folder);

        Ok(OneDriveStatus {
            available: true,
            connected,
            mode: if connected {
                "folder".to_string()
            } else {
                "none".to_string()
            },
            folder_path: Some(folder.to_string_lossy().to_string()),
            sync_file_path: Some(sync_file.to_string_lossy().to_string()),
            account_email: None,
            last_synced_at: valid.as_ref().map(|v| v.mtime_iso.clone()),
            auto_sync: settings.onedrive_auto_sync.unwrap_or(false),
            has_remote_backup: valid.is_some(),
            remote_todo_count: valid.as_ref().map_or(0, |v| v.todo_count),
            remote_category_count: valid.as_ref().map_or(0, |v| v.category_count),
            backup_files_count: candidates.len(),
            restored_bootstrap: None,
        })
    }

    pub fn connect(
        &self,
        requested_folder: Option<&str>,
        auto_sync: Option<bool>,
    ) -> AppResult<OneDriveStatus> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        let folder = match requested_folder.map(str::trim).filter(|s| !s.is_empty()) {
            Some(raw) => assert_safe_local_sync_folder(raw)?,
            None => self.detect_default_folder(),
        };
        let auto = auto_sync.unwrap_or(true);
        self.db.update_settings(&json!({
            "onedriveCustomPath": folder.to_string_lossy().to_string(),
            "onedriveAutoSync": auto,
        }))?;

        let local_snap = self.db.get_bootstrap()?;
        let is_local_empty = is_snapshot_empty(&local_snap);
        let existing_remote = read_valid_backup(&folder);

        if is_local_empty
            && let Some(remote) = existing_remote
            && (remote.todo_count > 0 || remote.category_count > 0)
        {
            let _ = self.db.import_backup(&remote.payload)?;
            // Preserve this device's own local sync folder & auto-sync setting instead of
            // letting another device's `onedriveCustomPath` from the backup overwrite it.
            self.db.update_settings(&json!({
                "onedriveCustomPath": folder.to_string_lossy().to_string(),
                "onedriveAutoSync": auto,
            }))?;
            let restored = self.db.get_bootstrap()?;
            let mut status = self.resolve_status()?;
            status.restored_bootstrap = Some(restored);
            return Ok(status);
        }

        if is_local_empty {
            fs::create_dir_all(&folder)?;
            return self.resolve_status();
        }

        self.write_snapshot_locked(Some(&folder), true)
    }

    pub fn disconnect(&self) -> AppResult<OneDriveStatus> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        self.db.update_settings(&json!({
            "onedriveCustomPath": "",
            "onedriveAutoSync": false,
        }))?;
        self.resolve_status()
    }

    pub fn sync_push(&self) -> AppResult<OneDriveStatus> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        let current = self.resolve_status()?;
        if !current.connected
            && let Some(ref folder) = current.folder_path
        {
            self.db.update_settings(&json!({
                "onedriveCustomPath": folder,
                "onedriveAutoSync": true,
            }))?;
        }
        self.write_snapshot_locked(None, true)
    }

    pub fn sync_pull(&self) -> AppResult<(OneDriveStatus, BootstrapPayload)> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        let settings = self.db.get_settings()?;
        let (folder, connected) =
            self.resolve_validated_folder(settings.onedrive_custom_path.as_deref())?;
        let local_auto_sync = if connected {
            settings.onedrive_auto_sync.unwrap_or(true)
        } else {
            true
        };
        let valid = read_valid_backup(&folder).ok_or_else(|| {
            AppError::Validation("OneDrive yedek dosyası bulunamadı.".to_string())
        })?;
        let _ = self.db.import_backup(&valid.payload)?;
        // Restore this device's sync binding so another device's backup path cannot hijack it.
        self.db.update_settings(&json!({
            "onedriveCustomPath": folder.to_string_lossy().to_string(),
            "onedriveAutoSync": local_auto_sync,
        }))?;
        let bootstrap = self.db.get_bootstrap()?;
        Ok((self.resolve_status()?, bootstrap))
    }

    pub fn list_backups(&self) -> AppResult<Vec<CloudBackupFileEntry>> {
        let settings = self.db.get_settings()?;
        let (folder, _) =
            self.resolve_validated_folder(settings.onedrive_custom_path.as_deref())?;
        let mut out = Vec::new();
        for file_path in list_candidate_files(&folder) {
            if let Some(parsed) = parse_backup_file(&file_path) {
                let file_name = file_path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default();
                let kind = if file_name.eq_ignore_ascii_case(PRIMARY_SYNC_FILE) {
                    "primary"
                } else if file_name.eq_ignore_ascii_case(PREVIOUS_SYNC_FILE) {
                    "previous"
                } else {
                    "daily"
                };
                out.push(CloudBackupFileEntry {
                    file_name,
                    kind: kind.to_string(),
                    mtime_iso: parsed.mtime_iso,
                    size_bytes: parsed.size_bytes,
                    todo_count: parsed.todo_count,
                    category_count: parsed.category_count,
                });
            }
        }
        Ok(out)
    }

    pub fn restore_file(
        &self,
        raw_file_name: &str,
    ) -> AppResult<(OneDriveStatus, BootstrapPayload)> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        let clean = raw_file_name.trim();
        if clean.is_empty()
            || clean.contains('/')
            || clean.contains('\\')
            || clean.contains("..")
            || !is_recognized_backup_filename(clean)
        {
            return Err(AppError::Validation(
                "Seçilen yedek dosyası bulunamadı veya geçersiz.".to_string(),
            ));
        }
        let settings = self.db.get_settings()?;
        let (folder, _) =
            self.resolve_validated_folder(settings.onedrive_custom_path.as_deref())?;
        let local_auto_sync = settings.onedrive_auto_sync.unwrap_or(true);
        let target = folder.join(clean);
        let parsed = parse_backup_file(&target).ok_or_else(|| {
            AppError::Validation("Seçilen yedek dosyası bulunamadı veya geçersiz.".to_string())
        })?;
        let _ = self.db.import_backup(&parsed.payload)?;
        self.db.update_settings(&json!({
            "onedriveCustomPath": folder.to_string_lossy().to_string(),
            "onedriveAutoSync": local_auto_sync,
        }))?;
        let bootstrap = self.db.get_bootstrap()?;
        Ok((self.resolve_status()?, bootstrap))
    }

    pub fn flush_auto_sync_if_enabled(&self) {
        if let Ok(settings) = self.db.get_settings()
            && settings.onedrive_auto_sync.unwrap_or(false)
            && settings
                .onedrive_custom_path
                .as_deref()
                .is_some_and(|p| !p.trim().is_empty())
        {
            let _ = self.write_snapshot(None, false);
        }
    }

    pub fn write_snapshot(
        &self,
        target_folder: Option<&Path>,
        allow_empty_overwrite: bool,
    ) -> AppResult<OneDriveStatus> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| AppError::Internal("Cloud sync mutex poisoned".to_string()))?;
        self.write_snapshot_locked(target_folder, allow_empty_overwrite)
    }

    fn write_snapshot_locked(
        &self,
        target_folder: Option<&Path>,
        allow_empty_overwrite: bool,
    ) -> AppResult<OneDriveStatus> {
        let settings = self.db.get_settings()?;
        let folder = match target_folder {
            Some(p) => assert_safe_local_sync_folder(&p.to_string_lossy())?,
            None => {
                let (safe, _) =
                    self.resolve_validated_folder(settings.onedrive_custom_path.as_deref())?;
                safe
            }
        };
        fs::create_dir_all(&folder)?;

        let sync_file = folder.join(PRIMARY_SYNC_FILE);
        let prev_file = folder.join(PREVIOUS_SYNC_FILE);
        let daily_name = format!("vellium-tasks-backup-{}.json", local_date_ymd());
        let daily_file = folder.join(daily_name);

        let snapshot = self.db.get_bootstrap()?;
        let is_local_empty = is_snapshot_empty(&snapshot);
        let existing_valid = read_valid_backup(&folder);

        if is_local_empty
            && !allow_empty_overwrite
            && let Some(ref existing) = existing_valid
            && (existing.todo_count > 0 || existing.category_count > 0)
        {
            return self.resolve_status();
        }

        let payload = json!({
            "exportedAt": now_utc_iso_millis(),
            "app": "Vellium Tasks",
            "categories": snapshot.categories,
            "todos": snapshot.todos,
            "trashedCategories": snapshot.trashed_categories,
            "trashedTodos": snapshot.trashed_todos,
            "settings": snapshot.settings,
        });

        // For automatic background sync / shutdown flush, skip all disk writes (and cloud re-uploads)
        // when the semantic payload digest (excluding `exportedAt`) matches the existing primary file.
        if !allow_empty_overwrite
            && sync_file.exists()
            && let Some(ref existing) = existing_valid
            && existing.file_path == sync_file
            && payload_content_digest(&existing.payload) == payload_content_digest(&payload)
        {
            return self.resolve_status();
        }

        if sync_file.exists()
            && existing_valid
                .as_ref()
                .is_some_and(|e| e.file_path == sync_file)
        {
            let _ = crate::fs_util::atomic_copy_file(&sync_file, &prev_file);
        }

        let json_text = serde_json::to_string_pretty(&payload)
            .map_err(|e| AppError::Internal(format!("Cloud backup serialize error: {e}")))?;
        atomic_write_json_file(&sync_file, &json_text)?;

        if !is_local_empty {
            // Avoid rewriting the full daily snapshot on every 2.5s edit burst:
            // update daily file when explicit push (`allow_empty_overwrite`), missing, or older than 1 hour.
            let should_write_daily = allow_empty_overwrite
                || !daily_file.exists()
                || fs::metadata(&daily_file)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|mt| mt.elapsed().ok())
                    .is_none_or(|age| age.as_secs() >= 3600);
            if should_write_daily {
                let _ = atomic_write_json_file(&daily_file, &json_text);
                prune_old_daily_backups(&folder);
            }
        }

        self.resolve_status()
    }
}

pub fn atomic_write_json_file(target_path: &Path, json_text: &str) -> AppResult<()> {
    crate::fs_util::atomic_write_str(target_path, json_text)
}

fn payload_content_digest(payload: &Value) -> [u8; 32] {
    let canonical = json!({
        "categories": payload.get("categories").unwrap_or(&Value::Null),
        "todos": payload.get("todos").unwrap_or(&Value::Null),
        "trashedCategories": payload.get("trashedCategories").unwrap_or(&Value::Null),
        "trashedTodos": payload.get("trashedTodos").unwrap_or(&Value::Null),
        "settings": payload.get("settings").unwrap_or(&Value::Null),
    });
    let serialized = serde_json::to_vec(&canonical).unwrap_or_default();
    let mut hasher = Sha256::new();
    hasher.update(&serialized);
    hasher.finalize().into()
}

fn is_snapshot_empty(snap: &BootstrapPayload) -> bool {
    snap.todos.is_empty()
        && snap.categories.is_empty()
        && snap.trashed_todos.is_empty()
        && snap.trashed_categories.is_empty()
}

fn is_daily_backup_filename(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    let rest_opt = lower
        .strip_prefix("vellium-tasks-backup-")
        .or_else(|| lower.strip_prefix("agendamea-backup-"));
    if let Some(rest) = rest_opt
        && let Some(date) = rest.strip_suffix(".json")
    {
        return date.len() == 10
            && date.as_bytes()[4] == b'-'
            && date.as_bytes()[7] == b'-'
            && date
                .bytes()
                .enumerate()
                .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit());
    }
    false
}

fn is_recognized_backup_filename(name: &str) -> bool {
    name.eq_ignore_ascii_case(PRIMARY_SYNC_FILE)
        || name.eq_ignore_ascii_case(PREVIOUS_SYNC_FILE)
        || name.eq_ignore_ascii_case(LEGACY_PRIMARY_SYNC_FILE)
        || name.eq_ignore_ascii_case(LEGACY_PREVIOUS_SYNC_FILE)
        || is_daily_backup_filename(name)
}

fn list_candidate_files(folder: &Path) -> Vec<PathBuf> {
    let Ok(read_dir) = fs::read_dir(folder) else {
        return Vec::new();
    };
    let mut has_primary = false;
    let mut has_prev = false;
    let mut has_legacy_primary = false;
    let mut has_legacy_prev = false;
    let mut rolling: Vec<String> = Vec::new();

    for entry in read_dir.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.eq_ignore_ascii_case(PRIMARY_SYNC_FILE) {
            has_primary = true;
        } else if name.eq_ignore_ascii_case(PREVIOUS_SYNC_FILE) {
            has_prev = true;
        } else if name.eq_ignore_ascii_case(LEGACY_PRIMARY_SYNC_FILE) {
            has_legacy_primary = true;
        } else if name.eq_ignore_ascii_case(LEGACY_PREVIOUS_SYNC_FILE) {
            has_legacy_prev = true;
        } else if is_daily_backup_filename(&name) {
            rolling.push(name);
        }
    }
    rolling.sort();
    rolling.reverse();

    let mut ordered = Vec::new();
    if has_primary {
        ordered.push(folder.join(PRIMARY_SYNC_FILE));
    }
    if has_prev {
        ordered.push(folder.join(PREVIOUS_SYNC_FILE));
    }
    if has_legacy_primary {
        ordered.push(folder.join(LEGACY_PRIMARY_SYNC_FILE));
    }
    if has_legacy_prev {
        ordered.push(folder.join(LEGACY_PREVIOUS_SYNC_FILE));
    }
    for name in rolling {
        ordered.push(folder.join(name));
    }
    ordered
}

const MAX_CLOUD_BACKUP_BYTES: u64 = 10 * 1024 * 1024;

fn parse_backup_file(file_path: &Path) -> Option<ParsedBackupFile> {
    let meta = fs::metadata(file_path).ok()?;
    if meta.len() == 0 || meta.len() > MAX_CLOUD_BACKUP_BYTES {
        return None;
    }
    let raw = fs::read_to_string(file_path).ok()?;
    if raw.trim().is_empty() {
        return None;
    }
    let parsed: Value = serde_json::from_str(&raw).ok()?;
    let obj = parsed.as_object()?;
    let todos_arr = obj.get("todos").and_then(Value::as_array);
    let cats_arr = obj.get("categories").and_then(Value::as_array);
    if todos_arr.is_none() && cats_arr.is_none() {
        return None;
    }
    let mtime_iso = meta
        .modified()
        .ok()
        .map(system_time_to_utc_iso_millis)
        .unwrap_or_else(now_utc_iso_millis);

    Some(ParsedBackupFile {
        file_path: file_path.to_path_buf(),
        mtime_iso,
        size_bytes: meta.len(),
        todo_count: todos_arr.map_or(0, Vec::len),
        category_count: cats_arr.map_or(0, Vec::len),
        payload: parsed,
    })
}

fn read_valid_backup(folder: &Path) -> Option<ParsedBackupFile> {
    for path in list_candidate_files(folder) {
        if let Some(entry) = parse_backup_file(&path) {
            return Some(entry);
        }
    }
    None
}

fn prune_old_daily_backups(folder: &Path) {
    let Ok(read_dir) = fs::read_dir(folder) else {
        return;
    };
    let mut dailies: Vec<String> = read_dir
        .flatten()
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|n| is_daily_backup_filename(n))
        .collect();
    dailies.sort();
    dailies.reverse();
    for old in dailies.into_iter().skip(MAX_DAILY_BACKUPS) {
        let _ = fs::remove_file(folder.join(old));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::CreateTodoInput;
    use tempfile::tempdir;

    #[test]
    fn cloud_sync_atomic_write_backup_listing_and_empty_install_restore() {
        let dir = tempdir().unwrap();
        let sync_dir = dir.path().join("SyncFolder");
        let db1 = Arc::new(AppDatabase::open_in_memory().unwrap());
        db1.create_todo(CreateTodoInput {
            id: None,
            title: "Cloud Synced Task".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: Some("high".to_string()),
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();

        let sync1 = CloudSyncService::new(Arc::clone(&db1), dir.path().to_path_buf());
        let st = sync1
            .connect(Some(&sync_dir.to_string_lossy()), Some(true))
            .unwrap();
        assert!(st.connected);
        assert!(st.has_remote_backup);
        assert_eq!(st.remote_todo_count, 1);

        // No leftover .tmp files in sync folder
        let tmp_leftovers: Vec<_> = fs::read_dir(&sync_dir)
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().contains(".tmp-"))
            .collect();
        assert!(tmp_leftovers.is_empty());

        // Fresh empty installation connecting to same folder auto-restores instead of overwriting!
        let db2 = Arc::new(AppDatabase::open_in_memory().unwrap());
        let sync2 = CloudSyncService::new(Arc::clone(&db2), dir.path().to_path_buf());
        let st2 = sync2
            .connect(Some(&sync_dir.to_string_lossy()), Some(true))
            .unwrap();
        assert!(st2.restored_bootstrap.is_some());
        assert_eq!(db2.get_bootstrap().unwrap().todos.len(), 1);
        assert_eq!(
            db2.get_bootstrap().unwrap().todos[0].title,
            "Cloud Synced Task"
        );

        let backups = sync2.list_backups().unwrap();
        assert!(!backups.is_empty());
    }

    #[test]
    fn corrupt_primary_falls_back_to_previous_and_blocks_traversal_and_unwritable_target() {
        let dir = tempdir().unwrap();
        let sync_dir = dir.path().join("SyncFallback");
        let db = Arc::new(AppDatabase::open_in_memory().unwrap());
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Safe Previous Snapshot Task".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: None,
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();

        let sync = CloudSyncService::new(Arc::clone(&db), dir.path().to_path_buf());
        sync.connect(Some(&sync_dir.to_string_lossy()), Some(true))
            .unwrap();
        // Second push creates agendamea-onedrive-previous.json
        sync.sync_push().unwrap();

        // Corrupt the primary file (simulating half-written / truncated external sync)
        fs::write(sync_dir.join(PRIMARY_SYNC_FILE), b"{ \"truncated\": [").unwrap();

        // Wipe local DB and verify sync_pull cleanly recovers from previous/daily valid backup
        db.reset_all_data(false).unwrap();
        assert_eq!(db.get_bootstrap().unwrap().todos.len(), 0);
        let (_st, restored) = sync.sync_pull().unwrap();
        assert_eq!(restored.todos.len(), 1);
        assert_eq!(restored.todos[0].title, "Safe Previous Snapshot Task");

        // Path traversal in restore_file must be strictly rejected
        assert!(sync.restore_file("../secret.json").is_err());
        assert!(
            sync.restore_file("..\\agendamea-onedrive-sync.json")
                .is_err()
        );
        assert!(sync.restore_file("arbitrary.json").is_err());

        // Attempting to sync into a regular file path (non-directory/unwritable) must fail cleanly without corrupting local DB
        let blocking_file = dir.path().join("not-a-directory.txt");
        fs::write(&blocking_file, b"lock").unwrap();
        let bad_sync = CloudSyncService::new(Arc::clone(&db), dir.path().to_path_buf());
        assert!(
            bad_sync
                .connect(Some(&blocking_file.to_string_lossy()), Some(false))
                .is_err()
        );
        assert_eq!(db.get_bootstrap().unwrap().todos.len(), 1);
    }

    #[test]
    fn auto_sync_skips_disk_rewrite_when_semantic_content_is_unchanged() {
        let dir = tempdir().unwrap();
        let sync_dir = dir.path().join("NoOpSync");
        let db = Arc::new(AppDatabase::open_in_memory().unwrap());
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Stable Task".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: None,
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();

        let sync = CloudSyncService::new(Arc::clone(&db), dir.path().to_path_buf());
        sync.connect(Some(&sync_dir.to_string_lossy()), Some(true))
            .unwrap();
        let primary = sync_dir.join(PRIMARY_SYNC_FILE);
        let first_raw = fs::read_to_string(&primary).unwrap();

        // Automatic flush with zero data change must NOT rewrite primary or create previous file
        sync.flush_auto_sync_if_enabled();
        let second_raw = fs::read_to_string(&primary).unwrap();
        assert_eq!(first_raw, second_raw);
        assert!(!sync_dir.join(PREVIOUS_SYNC_FILE).exists());

        // Real data edit must trigger a real rewrite
        db.create_todo(CreateTodoInput {
            id: None,
            title: "Second Task".to_string(),
            notes: None,
            completed: None,
            important: None,
            pinned: None,
            priority: None,
            start_date: None,
            due_date: None,
            due_time: None,
            tags: None,
            category_id: None,
            subtasks: None,
        })
        .unwrap();
        sync.flush_auto_sync_if_enabled();
        let third_raw = fs::read_to_string(&primary).unwrap();
        assert_ne!(first_raw, third_raw);
        assert!(sync_dir.join(PREVIOUS_SYNC_FILE).exists());
    }

    #[test]
    fn parse_backup_file_rejects_oversized_payload_without_oom() {
        let dir = tempdir().unwrap();
        let big = dir.path().join("agendamea-onedrive-sync.json");
        let f = fs::File::create(&big).unwrap();
        f.set_len(MAX_CLOUD_BACKUP_BYTES + 1).unwrap();
        assert!(parse_backup_file(&big).is_none());
    }

    #[test]
    fn multi_device_restore_preserves_local_sync_folder_binding() {
        let dir = tempdir().unwrap();
        let device_b_folder = dir.path().join("DeviceB_OneDrive");
        fs::create_dir_all(&device_b_folder).unwrap();

        // Simulate a backup exported from Device A with Device A's own path and autoSync=false
        let backup_from_device_a = json!({
            "version": 2,
            "categories": [],
            "todos": [{
                "id": "todo-device-a-1",
                "title": "From Device A",
                "notes": "",
                "completed": false,
                "important": false,
                "pinned": false,
                "priority": "normal",
                "tags": [],
                "sortOrder": 0,
                "createdAt": "2026-12-17T08:00:00.000Z",
                "updatedAt": "2026-12-17T08:00:00.000Z",
                "subtasks": []
            }],
            "settings": {
                "onedriveCustomPath": "C:\\Users\\DeviceA\\OneDrive\\Agendamea",
                "onedriveAutoSync": false
            }
        });
        fs::write(
            device_b_folder.join(PRIMARY_SYNC_FILE),
            serde_json::to_string(&backup_from_device_a).unwrap(),
        )
        .unwrap();

        let db_b = Arc::new(AppDatabase::open_in_memory().unwrap());
        let sync_b = CloudSyncService::new(Arc::clone(&db_b), dir.path().to_path_buf());
        let expected_path = device_b_folder.to_string_lossy().to_string();

        // 1. connect() auto-restore on empty Device B must preserve Device B's folder & autoSync=true
        let st = sync_b.connect(Some(&expected_path), Some(true)).unwrap();
        assert!(st.connected);
        assert!(st.auto_sync);
        assert_eq!(st.folder_path.as_deref(), Some(expected_path.as_str()));
        assert_eq!(
            db_b.get_settings().unwrap().onedrive_custom_path.as_deref(),
            Some(expected_path.as_str())
        );
        assert_eq!(db_b.get_bootstrap().unwrap().todos.len(), 1);

        // 2. sync_pull() must also preserve Device B's folder & autoSync=true
        let (st2, boot2) = sync_b.sync_pull().unwrap();
        assert_eq!(st2.folder_path.as_deref(), Some(expected_path.as_str()));
        assert!(st2.auto_sync);
        assert_eq!(
            boot2.settings.onedrive_custom_path.as_deref(),
            Some(expected_path.as_str())
        );

        // 3. restore_file() must also preserve Device B's folder & autoSync=true
        let (st3, boot3) = sync_b.restore_file(PRIMARY_SYNC_FILE).unwrap();
        assert_eq!(st3.folder_path.as_deref(), Some(expected_path.as_str()));
        assert!(st3.auto_sync);
        assert_eq!(
            boot3.settings.onedrive_custom_path.as_deref(),
            Some(expected_path.as_str())
        );
    }
}
