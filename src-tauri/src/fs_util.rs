use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::error::AppResult;

static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

fn build_temp_sibling(target_path: &Path) -> PathBuf {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let mut tmp_os = target_path.as_os_str().to_os_string();
    tmp_os.push(format!(".tmp-{}-{ts}-{seq}", std::process::id()));
    PathBuf::from(tmp_os)
}

/// Atomically replaces `dest_path` with `src_path` on the same volume.
/// On Windows, uses `MoveFileExW(MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)` so
/// an existing destination file is never missing during replacement.
pub fn atomic_replace_file(src_path: &Path, dest_path: &Path) -> AppResult<()> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows::Win32::Storage::FileSystem::{
            MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW,
        };
        use windows::core::PCWSTR;

        let src_wide: Vec<u16> = src_path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let dest_wide: Vec<u16> = dest_path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        // SAFETY: Both pointers are valid NUL-terminated UTF-16 buffers living across the call.
        let res = unsafe {
            MoveFileExW(
                PCWSTR(src_wide.as_ptr()),
                PCWSTR(dest_wide.as_ptr()),
                MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
            )
        };
        if res.is_ok() {
            return Ok(());
        }
    }

    if fs::rename(src_path, dest_path).is_ok() {
        return Ok(());
    }

    // Fallback (e.g., cross-volume or transient AV lock): copy then remove temp source.
    let copy_res = fs::copy(src_path, dest_path);
    let _ = fs::remove_file(src_path);
    copy_res?;
    Ok(())
}

/// Atomically writes `bytes` to `target_path` via a unique sibling temp file + flush + replace.
pub fn atomic_write_bytes(target_path: &Path, bytes: &[u8]) -> AppResult<()> {
    if let Some(parent) = target_path.parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent)?;
    }
    let tmp_path = build_temp_sibling(target_path);
    let write_res = (|| -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp_path)?;
        f.write_all(bytes)?;
        f.flush()?;
        Ok(())
    })();
    if let Err(e) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(e.into());
    }
    if let Err(e) = atomic_replace_file(&tmp_path, target_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(e);
    }
    Ok(())
}

pub fn atomic_write_str(target_path: &Path, text: &str) -> AppResult<()> {
    atomic_write_bytes(target_path, text.as_bytes())
}

/// Atomically copies `src_path` to `target_path` by staging into a unique temp file first.
pub fn atomic_copy_file(src_path: &Path, target_path: &Path) -> AppResult<()> {
    if let Some(parent) = target_path.parent()
        && !parent.as_os_str().is_empty()
    {
        fs::create_dir_all(parent)?;
    }
    let tmp_path = build_temp_sibling(target_path);
    if let Err(e) = fs::copy(src_path, &tmp_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(e.into());
    }
    if let Err(e) = atomic_replace_file(&tmp_path, target_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(e);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn atomic_write_and_copy_replace_existing_cleanly() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("prefs.json");
        atomic_write_str(&path, r#"{"v":1}"#).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), r#"{"v":1}"#);

        atomic_write_str(&path, r#"{"v":2}"#).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), r#"{"v":2}"#);

        let backup = dir.path().join("prefs.prev.json");
        atomic_copy_file(&path, &backup).unwrap();
        assert_eq!(fs::read_to_string(&backup).unwrap(), r#"{"v":2}"#);

        // No leftover .tmp-* files remain
        let leftover = fs::read_dir(dir.path())
            .unwrap()
            .flatten()
            .filter(|e| e.file_name().to_string_lossy().contains(".tmp-"))
            .count();
        assert_eq!(leftover, 0);
    }
}
