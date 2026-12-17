use std::cmp::Ordering;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering as AtomicOrdering};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha512};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

use crate::db::AppDatabase;
use crate::error::{AppError, AppResult};
use crate::models::UpdateCheckResult;
use crate::security::allowlist::is_allowed_update_download_url;
use crate::shell_win;
use crate::time_util::now_utc_iso_millis;

const UPDATER_ETAG_SETTING_KEY: &str = "updaterEtagCache";
const MAX_UPDATE_DOWNLOAD_BYTES: u64 = 250 * 1024 * 1024;

fn is_allowed_update_redirect_host(host: &str) -> bool {
    let lower = host.to_ascii_lowercase();
    lower == "api.github.com"
        || lower == "github.com"
        || lower == "objects.githubusercontent.com"
        || lower == "release-assets.githubusercontent.com"
        || lower == "github-releases.githubusercontent.com"
}

fn build_restricted_update_redirect_policy() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() >= 5 {
            return attempt.error("Too many redirects during update download");
        }
        let u = attempt.url();
        let ok_https = u.scheme().eq_ignore_ascii_case("https");
        let ok_host = u.host_str().is_some_and(is_allowed_update_redirect_host);
        if ok_https && ok_host {
            attempt.follow()
        } else {
            attempt.error("Blocked redirect to untrusted update origin")
        }
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedUpdateCache {
    etag: String,
    result: UpdateCheckResult,
}

pub const GITHUB_RELEASES_API: &str =
    "https://api.github.com/repos/emirtdede/vellium-tasks/releases/latest";
pub const GITHUB_RELEASES_HTML: &str = "https://github.com/emirtdede/vellium-tasks/releases/latest";
pub const STORE_PDP_URL: &str = "ms-windows-store://pdp/?ProductId=9MT5X1NGZJXZ";

pub struct UpdaterState {
    cancelled: AtomicBool,
    downloading: AtomicBool,
    downloaded_installer: Mutex<Option<(PathBuf, String)>>,
    downloaded_version: Mutex<Option<String>>,
    last_etag: Mutex<Option<String>>,
    last_result: Mutex<Option<UpdateCheckResult>>,
    cache_loaded_from_db: AtomicBool,
    check_client: OnceLock<Option<reqwest::Client>>,
}

impl Default for UpdaterState {
    fn default() -> Self {
        Self {
            cancelled: AtomicBool::new(false),
            downloading: AtomicBool::new(false),
            downloaded_installer: Mutex::new(None),
            downloaded_version: Mutex::new(None),
            last_etag: Mutex::new(None),
            last_result: Mutex::new(None),
            cache_loaded_from_db: AtomicBool::new(false),
            check_client: OnceLock::new(),
        }
    }
}

impl UpdaterState {
    pub fn cancel_download(&self) {
        self.cancelled.store(true, AtomicOrdering::SeqCst);
    }

    pub fn take_downloaded_installer(&self) -> Option<(PathBuf, String)> {
        if let Ok(mut ver) = self.downloaded_version.lock() {
            *ver = None;
        }
        self.downloaded_installer
            .lock()
            .ok()
            .and_then(|mut g| g.take())
    }

    fn get_or_init_check_client(&self, current_version: &str) -> Option<&reqwest::Client> {
        self.check_client
            .get_or_init(|| {
                reqwest::Client::builder()
                    .timeout(Duration::from_secs(8))
                    .redirect(build_restricted_update_redirect_policy())
                    .user_agent(format!("VelliumTasks/{current_version} (Vellium)"))
                    .build()
                    .ok()
            })
            .as_ref()
    }

    fn hydrate_cache_from_db_once(&self, db: &AppDatabase) {
        if self.cache_loaded_from_db.swap(true, AtomicOrdering::SeqCst) {
            return;
        }
        if let Ok(Some(raw)) = db.read_raw_setting(UPDATER_ETAG_SETTING_KEY)
            && let Ok(parsed) = serde_json::from_str::<PersistedUpdateCache>(&raw)
            && !parsed.etag.trim().is_empty()
        {
            if let Ok(mut g) = self.last_etag.lock() {
                *g = Some(parsed.etag);
            }
            if let Ok(mut g) = self.last_result.lock() {
                *g = Some(parsed.result);
            }
        }
    }

    fn cached_etag(&self) -> Option<String> {
        self.last_etag.lock().ok().and_then(|g| g.clone())
    }

    fn store_cached_check(
        &self,
        db: Option<&AppDatabase>,
        etag: Option<String>,
        result: &UpdateCheckResult,
    ) {
        let mut etag_changed = false;
        if let Some(ref tag) = etag
            && let Ok(mut g) = self.last_etag.lock()
            && g.as_deref() != Some(tag.as_str())
        {
            *g = Some(tag.clone());
            etag_changed = true;
        }
        if let Ok(mut g) = self.last_result.lock() {
            *g = Some(result.clone());
        }
        if etag_changed
            && let Some(database) = db
            && let Some(tag) = etag
        {
            let entry = PersistedUpdateCache {
                etag: tag,
                result: result.clone(),
            };
            if let Ok(json_str) = serde_json::to_string(&entry) {
                let _ =
                    database.write_raw_settings_tx(&[(UPDATER_ETAG_SETTING_KEY, Some(&json_str))]);
            }
        }
    }

    fn cached_result_for_not_modified(
        &self,
        current_version: &str,
        checked_at: &str,
    ) -> Option<UpdateCheckResult> {
        let mut cached = self.last_result.lock().ok()?.clone()?;
        cached.current_version = current_version.to_string();
        cached.update_available =
            compare_semver(&cached.latest_version, current_version) == Ordering::Greater;
        cached.checked_at = checked_at.to_string();
        cached.downloaded = Some(
            self.downloaded_version
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .is_some_and(|v| compare_semver(&v, current_version) == Ordering::Greater),
        );
        Some(cached)
    }
}

pub fn parse_semver(raw: &str) -> (u64, u64, u64) {
    let clean = raw
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .split('-')
        .next()
        .unwrap_or("0.0.0");
    let mut parts = clean.split('.');
    let major = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch)
}

pub fn compare_semver(a: &str, b: &str) -> Ordering {
    parse_semver(a).cmp(&parse_semver(b))
}

pub async fn check_for_updates(
    current_version: &str,
    state: &UpdaterState,
    db: &AppDatabase,
) -> UpdateCheckResult {
    let checked_at = now_utc_iso_millis();

    // Strictly disabled in Microsoft Store MSIX package!
    if shell_win::is_windows_store_runtime() {
        return UpdateCheckResult {
            ok: true,
            store_managed: Some(true),
            native_auto_update_ready: Some(false),
            downloaded: Some(false),
            current_version: current_version.to_string(),
            latest_version: current_version.to_string(),
            update_available: false,
            release_name: format!("Vellium Tasks v{current_version}"),
            release_notes: String::new(),
            published_at: None,
            release_url: STORE_PDP_URL.to_string(),
            setup_url: None,
            portable_url: None,
            msix_url: None,
            checked_at,
            error: None,
        };
    }

    let fallback = UpdateCheckResult {
        ok: false,
        store_managed: None,
        native_auto_update_ready: None,
        downloaded: None,
        current_version: current_version.to_string(),
        latest_version: current_version.to_string(),
        update_available: false,
        release_name: format!("Vellium Tasks v{current_version}"),
        release_notes: String::new(),
        published_at: None,
        release_url: GITHUB_RELEASES_HTML.to_string(),
        setup_url: None,
        portable_url: None,
        msix_url: None,
        checked_at: checked_at.clone(),
        error: None,
    };

    state.hydrate_cache_from_db_once(db);

    let Some(client) = state.get_or_init_check_client(current_version) else {
        return fallback;
    };

    let mut req = client
        .get(GITHUB_RELEASES_API)
        .header("Accept", "application/vnd.github+json");
    if let Some(etag) = state.cached_etag() {
        req = req.header("If-None-Match", etag);
    }
    let Ok(resp) = req.send().await else {
        return fallback;
    };
    if resp.status() == reqwest::StatusCode::NOT_MODIFIED
        && let Some(cached) = state.cached_result_for_not_modified(current_version, &checked_at)
    {
        return cached;
    }
    if !resp.status().is_success() {
        return fallback;
    }
    let response_etag = resp
        .headers()
        .get(reqwest::header::ETAG)
        .and_then(|v| v.to_str().ok())
        .map(ToString::to_string);
    let Ok(data) = resp.json::<Value>().await else {
        return fallback;
    };

    let tag = data
        .get("tag_name")
        .and_then(Value::as_str)
        .unwrap_or(current_version)
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string();
    let latest_version = if tag.is_empty() {
        current_version.to_string()
    } else {
        tag
    };
    let update_available = compare_semver(&latest_version, current_version) == Ordering::Greater;
    let release_name = data
        .get("name")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| format!("Vellium Tasks v{latest_version}"));
    let release_notes = data
        .get("body")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let published_at = data
        .get("published_at")
        .and_then(Value::as_str)
        .map(ToString::to_string);
    let release_url = data
        .get("html_url")
        .and_then(Value::as_str)
        .unwrap_or(GITHUB_RELEASES_HTML)
        .to_string();

    let mut setup_url = None;
    let mut msix_url = None;
    if let Some(assets) = data.get("assets").and_then(Value::as_array) {
        for asset in assets {
            let name = asset
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_ascii_lowercase();
            let dl = asset
                .get("browser_download_url")
                .and_then(Value::as_str)
                .map(ToString::to_string);
            if let Some(url) = dl {
                if name.ends_with(".exe") && name.contains("setup") && setup_url.is_none() {
                    setup_url = Some(url);
                } else if (name.ends_with(".msix") || name.ends_with(".appx")) && msix_url.is_none()
                {
                    msix_url = Some(url);
                }
            }
        }
    }

    let already_downloaded = state
        .downloaded_version
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .is_some_and(|v| compare_semver(&v, current_version) == Ordering::Greater);

    let result = UpdateCheckResult {
        ok: true,
        store_managed: Some(false),
        native_auto_update_ready: Some(setup_url.is_some()),
        downloaded: Some(already_downloaded),
        current_version: current_version.to_string(),
        latest_version,
        update_available,
        release_name,
        release_notes,
        published_at,
        release_url,
        setup_url,
        portable_url: None,
        msix_url,
        checked_at,
        error: None,
    };
    state.store_cached_check(Some(db), response_etag, &result);
    result
}

async fn fetch_expected_sha512(client: &reqwest::Client, download_url: &str) -> Option<String> {
    let slash_idx = download_url.rfind('/')?;
    let file_name = &download_url[slash_idx + 1..];
    let yml_url = format!("{}latest.yml", &download_url[..=slash_idx]);
    let resp = client.get(&yml_url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let text = resp.text().await.ok()?;
    let mut matched = false;
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if let Some(rest) = line
            .strip_prefix("- url:")
            .or_else(|| line.strip_prefix("url:"))
            .or_else(|| line.strip_prefix("path:"))
        {
            let val = rest.trim().trim_matches('\'').trim_matches('"');
            matched = val == file_name;
            continue;
        }
        if matched && let Some(rest) = line.strip_prefix("sha512:") {
            let hash = rest.trim().trim_matches('\'').trim_matches('"');
            if !hash.is_empty() {
                return Some(hash.to_string());
            }
        }
    }
    None
}

pub async fn download_and_verify_update(
    app: &AppHandle,
    data_dir: &std::path::Path,
    current_version: &str,
    download_url: &str,
    state: &UpdaterState,
) -> AppResult<Value> {
    if shell_win::is_windows_store_runtime() {
        return Ok(json!({ "ok": false, "storeManaged": true }));
    }

    if !is_allowed_update_download_url(download_url) {
        shell_win::open_external_url(GITHUB_RELEASES_HTML)?;
        return Ok(json!({ "ok": true, "launchedExternal": true }));
    }

    if state.downloading.swap(true, AtomicOrdering::SeqCst) {
        return Ok(json!({ "ok": false, "alreadyDownloading": true }));
    }
    struct DownloadGuard<'a>(&'a AtomicBool);
    impl Drop for DownloadGuard<'_> {
        fn drop(&mut self) {
            self.0.store(false, AtomicOrdering::SeqCst);
        }
    }
    let _dl_guard = DownloadGuard(&state.downloading);

    state.cancelled.store(false, AtomicOrdering::SeqCst);

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(Duration::from_secs(30))
        .redirect(build_restricted_update_redirect_policy())
        .user_agent(format!("VelliumTasks/{current_version} (Vellium)"))
        .build()
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let Some(expected_sha512) = fetch_expected_sha512(&client, download_url).await else {
        shell_win::open_external_url(GITHUB_RELEASES_HTML)?;
        return Ok(json!({ "ok": true, "launchedExternal": true }));
    };

    let resp = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| AppError::Io(e.to_string()))?;
    if !resp.status().is_success() {
        let _ = app.emit("updater:error", "Update download failed");
        return Ok(json!({ "ok": false }));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    if total_bytes > MAX_UPDATE_DOWNLOAD_BYTES {
        let _ = app.emit("updater:error", "Update file exceeds safe size limit");
        return Ok(json!({ "ok": false }));
    }

    // Keep downloaded installers inside user-private app data instead of shared %TEMP%
    let updates_dir = data_dir.join("updates");
    tokio::fs::create_dir_all(&updates_dir).await?;
    let parsed_file_name = url::Url::parse(download_url)
        .ok()
        .and_then(|u| {
            u.path_segments()
                .and_then(|mut s| s.next_back().map(ToString::to_string))
        })
        .filter(|n| {
            n.ends_with(".exe") && !n.contains('/') && !n.contains('\\') && !n.contains("..")
        })
        .unwrap_or_else(|| "VelliumTasks-Setup-update.exe".to_string());
    let dest_path = updates_dir.join(&parsed_file_name);
    let part_path = updates_dir.join(format!("{parsed_file_name}.part"));

    // RAII cleanup guard ensures partial/corrupt `.part` files are always removed on error or abort.
    struct PartCleanupGuard(Option<PathBuf>);
    impl PartCleanupGuard {
        fn disarm(&mut self) {
            self.0 = None;
        }
    }
    impl Drop for PartCleanupGuard {
        fn drop(&mut self) {
            if let Some(ref p) = self.0 {
                let _ = fs::remove_file(p);
            }
        }
    }
    let mut part_guard = PartCleanupGuard(Some(part_path.clone()));

    let mut file = tokio::fs::File::create(&part_path)
        .await
        .map_err(|e| AppError::Io(e.to_string()))?;

    let mut hasher = Sha512::new();
    let mut downloaded: u64 = 0;
    let mut last_pct: u64 = 0;
    let mut stream = resp.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        if state.cancelled.load(AtomicOrdering::SeqCst) {
            drop(file);
            return Ok(json!({ "ok": false, "cancelled": true }));
        }
        let chunk = chunk_res.map_err(|e| AppError::Io(e.to_string()))?;
        downloaded = downloaded.saturating_add(chunk.len() as u64);
        if downloaded > MAX_UPDATE_DOWNLOAD_BYTES {
            drop(file);
            let _ = app.emit("updater:error", "Update file exceeds safe size limit");
            return Ok(json!({ "ok": false }));
        }
        hasher.update(&chunk);
        file.write_all(&chunk)
            .await
            .map_err(|e| AppError::Io(e.to_string()))?;
        if let Some(pct) = (downloaded * 100).checked_div(total_bytes) {
            let pct = pct.min(100);
            if pct != last_pct {
                last_pct = pct;
                let _ = app.emit("updater:progress", pct);
            }
        }
    }
    file.flush()
        .await
        .map_err(|e| AppError::Io(e.to_string()))?;
    drop(file);

    let actual_sha512 = BASE64_STANDARD.encode(hasher.finalize());
    if actual_sha512 != expected_sha512 {
        let _ = app.emit("updater:error", "SHA-512 verification failed");
        return Ok(json!({ "ok": false }));
    }

    let part_for_move = part_path.clone();
    let dest_for_move = dest_path.clone();
    tokio::task::spawn_blocking(move || {
        crate::fs_util::atomic_replace_file(&part_for_move, &dest_for_move)
    })
    .await
    .map_err(|e| AppError::Internal(e.to_string()))??;
    part_guard.disarm();

    if let Ok(mut guard) = state.downloaded_installer.lock() {
        *guard = Some((dest_path, expected_sha512));
    }
    let version_label = extract_version_from_filename(&parsed_file_name)
        .unwrap_or_else(|| current_version.to_string());
    if let Ok(mut guard) = state.downloaded_version.lock() {
        *guard = Some(version_label.clone());
    }
    let _ = app.emit("updater:downloaded", json!({ "version": version_label }));
    Ok(json!({ "ok": true, "downloaded": true, "nativeAutoUpdater": true }))
}

pub fn verify_installer_sha512(path: &std::path::Path, expected_sha512: &str) -> AppResult<bool> {
    use std::io::Read;
    let mut file = fs::File::open(path)?;
    let mut hasher = Sha512::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(BASE64_STANDARD.encode(hasher.finalize()) == expected_sha512)
}

fn extract_version_from_filename(name: &str) -> Option<String> {
    for part in name.split('-') {
        let trimmed = part.trim_start_matches('v');
        if trimmed.chars().next().is_some_and(|c| c.is_ascii_digit()) && trimmed.contains('.') {
            return Some(trimmed.to_string());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn etag_cache_serves_304_not_modified_result_without_reparsing() {
        let state = UpdaterState::default();
        let initial = UpdateCheckResult {
            ok: true,
            store_managed: Some(false),
            native_auto_update_ready: Some(false),
            downloaded: Some(false),
            current_version: "1.1.0".to_string(),
            latest_version: "1.1.0".to_string(),
            update_available: false,
            release_name: "Vellium Tasks v1.1.0".to_string(),
            release_notes: String::new(),
            published_at: None,
            release_url: GITHUB_RELEASES_HTML.to_string(),
            setup_url: None,
            portable_url: None,
            msix_url: None,
            checked_at: "2026-12-16T00:00:00.000Z".to_string(),
            error: None,
        };
        let db = AppDatabase::open_in_memory().unwrap();
        state.store_cached_check(Some(&db), Some("W/\"abc123\"".to_string()), &initial);
        assert_eq!(state.cached_etag().as_deref(), Some("W/\"abc123\""));

        // Verify ETag survives across process restarts via SQLite persistence
        let reloaded = UpdaterState::default();
        reloaded.hydrate_cache_from_db_once(&db);
        assert_eq!(reloaded.cached_etag().as_deref(), Some("W/\"abc123\""));

        let refreshed = reloaded
            .cached_result_for_not_modified("1.1.0", "2026-12-16T06:00:00.000Z")
            .unwrap();
        assert!(refreshed.ok);
        assert_eq!(refreshed.latest_version, "1.1.0");
        assert!(!refreshed.update_available);
        assert_eq!(refreshed.checked_at, "2026-12-16T06:00:00.000Z");

        // After upgrading app to 2.0.0, a 304 for cached 1.1.0 must reflect current_version=2.0.0 & update_available=false
        let upgraded = reloaded
            .cached_result_for_not_modified("2.0.0", "2026-12-17T06:00:00.000Z")
            .unwrap();
        assert_eq!(upgraded.current_version, "2.0.0");
        assert!(!upgraded.update_available);

        // Conversely, if current_version is older (1.0.0 < 1.1.0), update_available must become true
        let older = reloaded
            .cached_result_for_not_modified("1.0.0", "2026-12-17T06:00:00.000Z")
            .unwrap();
        assert_eq!(older.current_version, "1.0.0");
        assert!(older.update_available);
    }

    #[test]
    fn update_redirect_host_allowlist_permits_github_cdn_and_blocks_arbitrary_hosts() {
        assert!(is_allowed_update_redirect_host("github.com"));
        assert!(is_allowed_update_redirect_host("api.github.com"));
        assert!(is_allowed_update_redirect_host(
            "objects.githubusercontent.com"
        ));
        assert!(is_allowed_update_redirect_host(
            "release-assets.githubusercontent.com"
        ));
        assert!(!is_allowed_update_redirect_host(
            "raw.githubusercontent.com"
        ));
        assert!(!is_allowed_update_redirect_host("evil.example.com"));
    }

    #[test]
    fn take_downloaded_installer_clears_downloaded_version() {
        let state = UpdaterState::default();
        *state.downloaded_installer.lock().unwrap() = Some((
            PathBuf::from("C:\\Temp\\VelliumTasks-Setup-update.exe"),
            "dummysha".to_string(),
        ));
        *state.downloaded_version.lock().unwrap() = Some("2.1.0".to_string());

        let taken = state.take_downloaded_installer();
        assert!(taken.is_some());
        assert!(state.downloaded_installer.lock().unwrap().is_none());
        assert!(state.downloaded_version.lock().unwrap().is_none());
    }
}
