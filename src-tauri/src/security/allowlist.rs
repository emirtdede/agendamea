use std::path::{Path, PathBuf};

use url::Url;

use crate::error::{AppError, AppResult};

pub fn is_allowed_external_url(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "ms-settings:notifications" | "ms-settings:privacy-speech" | "ms-settings:regionlanguage"
    ) {
        return true;
    }
    const STORE_PDP: &str = "ms-windows-store://pdp/?productid=9mt5x1ngzjxz";
    if lower == STORE_PDP || lower.starts_with(&format!("{STORE_PDP}&")) {
        return true;
    }

    let Ok(parsed) = Url::parse(trimmed) else {
        return false;
    };

    if parsed.scheme() == "mailto" {
        if parsed.query().is_some() || parsed.fragment().is_some() {
            return false;
        }
        let addr = parsed.path().to_ascii_lowercase();
        let local = addr.strip_suffix("@vellium.dev").unwrap_or("");
        return !local.is_empty()
            && local.len() <= 64
            && !local.contains('@')
            && local
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-' | b'+'));
    }

    if parsed.scheme() != "https" {
        return false;
    }

    let Some(host) = parsed.host_str().map(|h| h.to_ascii_lowercase()) else {
        return false;
    };
    let path = parsed.path().to_ascii_lowercase();

    match host.as_str() {
        "vellium.dev" | "www.vellium.dev" => true,
        "github.com" => {
            path == "/emirtdede"
                || path.starts_with("/emirtdede/")
                || path == "/sponsors/emirtdede"
                || path.starts_with("/sponsors/emirtdede/")
                || path == "/velliumhq"
                || path.starts_with("/velliumhq/")
                || path == "/rusqlite/rusqlite"
                || path == "/dotnet/wpf"
        }
        "react.dev"
        | "tailwindcss.com"
        | "lucide.dev"
        | "v2.tauri.app"
        | "serde.rs"
        | "tokio.rs"
        | "vite.dev"
        | "www.typescriptlang.org" => path.is_empty() || path == "/",
        "www.linkedin.com" => path == "/company/vellium" || path.starts_with("/company/vellium/"),
        "x.com" => path == "/velliumdev" || path.starts_with("/velliumdev/"),
        "www.producthunt.com" => path == "/@vellium" || path.starts_with("/@vellium/"),
        "www.instagram.com" => path == "/velliumdev" || path.starts_with("/velliumdev/"),
        "www.threads.com" => path == "/@velliumdev" || path.starts_with("/@velliumdev/"),
        "www.reddit.com" => path == "/user/velliumdev" || path.starts_with("/user/velliumdev/"),
        "discord.gg" => path == "/ur9kbzbedj" || path.starts_with("/ur9kbzbedj/"),
        _ => false,
    }
}

pub fn is_allowed_update_download_url(raw_url: &str) -> bool {
    let Ok(parsed) = Url::parse(raw_url.trim()) else {
        return false;
    };
    if parsed.scheme() != "https" {
        return false;
    }
    let host_ok = parsed
        .host_str()
        .is_some_and(|h| h.eq_ignore_ascii_case("github.com"));
    if !host_ok {
        return false;
    }
    let lower_path = parsed.path().to_ascii_lowercase();
    (lower_path.starts_with("/emirtdede/vellium-tasks/releases/download/")
        || lower_path.starts_with("/emirtdede/agendamea/releases/download/"))
        && (lower_path.ends_with(".exe")
            || lower_path.ends_with(".msix")
            || lower_path.ends_with(".appx"))
}

pub fn assert_safe_local_sync_folder(raw_folder: &str) -> AppResult<PathBuf> {
    let trimmed = raw_folder.trim();
    if trimmed.is_empty()
        || trimmed.contains('\0')
        || trimmed.starts_with("\\\\")
        || trimmed.starts_with("//")
    {
        return Err(AppError::Validation(
            "Geçersiz yerel eşitleme klasör yolu.".to_string(),
        ));
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute()
        || path
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err(AppError::Validation(
            "Eşitleme klasörü tam yerel yol olmalıdır.".to_string(),
        ));
    }
    let lower = trimmed.to_ascii_lowercase().replace('/', "\\");
    let win_dir = std::env::var("SystemRoot")
        .unwrap_or_else(|_| "C:\\Windows".to_string())
        .to_ascii_lowercase();
    if lower == win_dir || lower.starts_with(&format!("{win_dir}\\")) {
        return Err(AppError::Validation(
            "Sistem dizini eşitleme klasörü olarak kullanılamaz.".to_string(),
        ));
    }
    if path.parent().is_none() {
        return Err(AppError::Validation(
            "Sürücü kök dizini doğrudan eşitleme klasörü olarak kullanılamaz.".to_string(),
        ));
    }
    for ancestor in path.ancestors() {
        if ancestor.parent().is_none() {
            break;
        }
        if is_symlink_or_reparse(ancestor) {
            return Err(AppError::Validation(
                "Sembolik bağlantı klasörleri eşitleme hedefi olamaz.".to_string(),
            ));
        }
    }
    Ok(path)
}

fn is_symlink_or_reparse(path: &Path) -> bool {
    match std::fs::symlink_metadata(path) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return true;
            }
            #[cfg(windows)]
            {
                use std::os::windows::ffi::OsStrExt;
                use std::os::windows::fs::MetadataExt;
                use windows::Win32::Storage::FileSystem::{
                    FindClose, FindFirstFileW, WIN32_FIND_DATAW,
                };
                use windows::core::PCWSTR;

                const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
                const FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS: u32 = 0x0040_0000;
                const FILE_ATTRIBUTE_RECALL_ON_OPEN: u32 = 0x0004_0000;
                const IO_REPARSE_TAG_MOUNT_POINT: u32 = 0xA000_0003;
                const IO_REPARSE_TAG_SYMLINK: u32 = 0xA000_000C;

                let attrs = meta.file_attributes();
                let is_reparse = (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
                if !is_reparse {
                    return false;
                }

                // Inspect the exact NTFS reparse tag via FindFirstFileW so we reliably distinguish
                // symlink/junction redirection (blocked) from OneDrive/Cloud Files placeholders (allowed).
                let trimmed_str = path.to_string_lossy();
                let stripped = trimmed_str.trim_end_matches(['\\', '/']);
                let wide: Vec<u16> = std::ffi::OsStr::new(stripped)
                    .encode_wide()
                    .chain(std::iter::once(0))
                    .collect();
                let mut find_data = WIN32_FIND_DATAW::default();
                // SAFETY: `wide` is NUL-terminated UTF-16 and `find_data` is valid writable memory.
                let tag = unsafe {
                    if let Ok(handle) = FindFirstFileW(PCWSTR(wide.as_ptr()), &mut find_data) {
                        let t = find_data.dwReserved0;
                        let _ = FindClose(handle);
                        Some(t)
                    } else {
                        None
                    }
                };

                if let Some(t) = tag {
                    if t == IO_REPARSE_TAG_SYMLINK || t == IO_REPARSE_TAG_MOUNT_POINT {
                        return true;
                    }
                    // Windows Cloud Files Filter (OneDrive / iCloud Drive / Dropbox Files On-Demand)
                    // uses IO_REPARSE_TAG_CLOUD* in the 0x9000_xxxx range.
                    if (t & 0xFFFF_0000) == 0x9000_0000 {
                        return false;
                    }
                }

                let is_cloud_placeholder = (attrs
                    & (FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS | FILE_ATTRIBUTE_RECALL_ON_OPEN))
                    != 0;
                if is_cloud_placeholder {
                    return false;
                }

                // Unknown non-cloud reparse point: verify canonical target matches input (fail-closed on error).
                match std::fs::canonicalize(path) {
                    Ok(canon) => {
                        let norm_in = path
                            .to_string_lossy()
                            .to_ascii_lowercase()
                            .replace('/', "\\")
                            .trim_end_matches('\\')
                            .to_string();
                        let norm_canon = canon
                            .to_string_lossy()
                            .trim_start_matches("\\\\?\\")
                            .to_ascii_lowercase()
                            .replace('/', "\\")
                            .trim_end_matches('\\')
                            .to_string();
                        if norm_in != norm_canon {
                            return true;
                        }
                    }
                    Err(_) => return true,
                }
            }
            false
        }
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allowlist_permits_official_links_and_blocks_untrusted_targets() {
        assert!(is_allowed_external_url("https://vellium.dev"));
        assert!(is_allowed_external_url("https://www.vellium.dev/privacy"));
        assert!(is_allowed_external_url(
            "https://github.com/emirtdede/agendamea"
        ));
        assert!(is_allowed_external_url(
            "https://github.com/sponsors/emirtdede"
        ));
        assert!(is_allowed_external_url("mailto:support@vellium.dev"));
        assert!(is_allowed_external_url("ms-settings:notifications"));
        assert!(is_allowed_external_url(
            "ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZ"
        ));

        assert!(!is_allowed_external_url("https://evil.example.com"));
        assert!(!is_allowed_external_url("http://vellium.dev"));
        assert!(!is_allowed_external_url(
            "https://github.com/otheruser/repo"
        ));
        assert!(!is_allowed_external_url("javascript:alert(1)"));
        assert!(!is_allowed_external_url("file:///C:/Windows/win.ini"));
        assert!(!is_allowed_external_url("mailto:attacker@evil.com"));
        assert!(!is_allowed_external_url(
            "mailto:attacker@evil.com,support@vellium.dev"
        ));
        assert!(!is_allowed_external_url(
            "mailto:support@vellium.dev?cc=attacker@evil.com"
        ));
        assert!(!is_allowed_external_url(
            "ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZevil"
        ));
        assert!(is_allowed_external_url("ms-settings:notifications"));
        assert!(is_allowed_external_url("ms-settings:privacy-speech"));
        assert!(is_allowed_external_url("ms-settings:regionlanguage"));
        assert!(!is_allowed_external_url("ms-settings:developers"));
        assert!(is_allowed_external_url(
            "ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZ&mode=mini"
        ));
        // Removed local AI runtime URLs must stay blocked
        assert!(!is_allowed_external_url(
            "https://github.com/ggml-org/llama.cpp"
        ));
        assert!(!is_allowed_external_url(
            "https://github.com/facebookresearch/omnilingual-asr"
        ));
        assert!(!is_allowed_external_url("https://huggingface.co/Qwen"));
        assert!(!is_allowed_external_url("https://huggingface.co/other-org"));
        assert!(!is_allowed_external_url(
            "https://github.com/ggml-org/other"
        ));
    }

    #[test]
    fn sync_folder_validator_blocks_unc_root_and_windows_dir() {
        assert!(assert_safe_local_sync_folder("\\\\server\\share\\backup").is_err());
        assert!(assert_safe_local_sync_folder("C:\\").is_err());
        assert!(assert_safe_local_sync_folder("C:\\Windows\\System32").is_err());
        assert!(
            assert_safe_local_sync_folder("C:\\Users\\Test\\..\\..\\Windows\\System32").is_err()
        );
        assert!(assert_safe_local_sync_folder("relative\\path").is_err());
        assert!(assert_safe_local_sync_folder("C:\\Users\\Test\\OneDrive\\Vellium Tasks").is_ok());
    }
}
