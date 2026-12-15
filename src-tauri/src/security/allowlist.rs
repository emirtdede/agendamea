use std::path::{Path, PathBuf};

use url::Url;

use crate::error::{AppError, AppResult};

pub fn is_allowed_external_url(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower == "ms-settings:notifications" {
        return true;
    }
    if lower.starts_with("ms-windows-store://pdp/?productid=9mt5x1ngzjxz") {
        return true;
    }

    let Ok(parsed) = Url::parse(trimmed) else {
        return false;
    };

    if parsed.scheme() == "mailto" {
        let addr = parsed.path().to_ascii_lowercase();
        return addr.ends_with("@vellium.dev") && addr.len() > "@vellium.dev".len();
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
    lower_path.starts_with("/emirtdede/agendamea/releases/download/")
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
    if !path.is_absolute() {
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
    if is_symlink_or_reparse(&path) {
        return Err(AppError::Validation(
            "Sembolik bağlantı klasörleri eşitleme hedefi olamaz.".to_string(),
        ));
    }
    Ok(path)
}

fn is_symlink_or_reparse(path: &Path) -> bool {
    match std::fs::symlink_metadata(path) {
        Ok(meta) => meta.file_type().is_symlink(),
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
    }

    #[test]
    fn sync_folder_validator_blocks_unc_root_and_windows_dir() {
        assert!(assert_safe_local_sync_folder("\\\\server\\share\\backup").is_err());
        assert!(assert_safe_local_sync_folder("C:\\").is_err());
        assert!(assert_safe_local_sync_folder("C:\\Windows\\System32").is_err());
        assert!(assert_safe_local_sync_folder("relative\\path").is_err());
        assert!(assert_safe_local_sync_folder("C:\\Users\\Test\\OneDrive\\Agendamea").is_ok());
    }
}
