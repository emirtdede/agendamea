pub mod allowlist;
pub mod crypto;

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::db::AppDatabase;
use crate::error::{AppError, AppResult};
use crate::models::{AppLockActionResponse, AppLockStatus};

const SECRET_HASH_KEY: &str = "appLockSecretHash";
const RECOVERY_HASH_KEY: &str = "appLockRecoveryHash";

struct LockRuntimeState {
    is_locked: bool,
    failed_attempts: u32,
    locked_until: Option<Instant>,
}

pub struct AppLockService {
    db: Arc<AppDatabase>,
    state: Mutex<LockRuntimeState>,
    auth_op_lock: Mutex<()>,
}

impl AppLockService {
    pub fn new(db: Arc<AppDatabase>) -> Self {
        // Fail closed on startup if DB metadata cannot be read.
        let start_locked = read_meta(&db).map(|m| m.enabled).unwrap_or(true);
        Self {
            db,
            state: Mutex::new(LockRuntimeState {
                is_locked: start_locked,
                failed_attempts: 0,
                locked_until: None,
            }),
            auth_op_lock: Mutex::new(()),
        }
    }

    pub fn is_app_locked(&self) -> bool {
        let locked = match self.state.lock() {
            Ok(g) => g.is_locked,
            Err(_) => return true,
        };
        if !locked {
            return false;
        }
        // Perform DB I/O outside `self.state` lock; fail CLOSED on any DB error.
        match read_meta(&self.db) {
            Ok(meta) if !meta.enabled => {
                if let Ok(mut st) = self.state.lock() {
                    st.is_locked = false;
                }
                false
            }
            _ => true,
        }
    }

    pub fn ensure_unlocked(&self) -> AppResult<()> {
        if self.is_app_locked() {
            return Err(AppError::Locked(self.get_status()));
        }
        Ok(())
    }

    pub fn get_status(&self) -> AppLockStatus {
        let meta = match read_meta(&self.db) {
            Ok(m) => m,
            Err(_) => {
                let mut st = match self.state.lock() {
                    Ok(g) => g,
                    Err(poisoned) => poisoned.into_inner(),
                };
                st.is_locked = true;
                let retry_after = remaining_cooldown_seconds(&mut st);
                return AppLockStatus {
                    enabled: true,
                    locked: true,
                    lock_type: "pin4".to_string(),
                    auto_lock_minutes: 5,
                    lock_on_minimize: false,
                    has_recovery_code: false,
                    failed_attempts: st.failed_attempts,
                    retry_after_seconds: retry_after,
                };
            }
        };
        let has_recovery = meta.enabled && has_recovery_hash(&self.db);
        let mut st = match self.state.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if !meta.enabled {
            st.is_locked = false;
        }
        let retry_after = remaining_cooldown_seconds(&mut st);
        AppLockStatus {
            enabled: meta.enabled,
            locked: meta.enabled && st.is_locked,
            lock_type: meta.lock_type,
            auto_lock_minutes: meta.auto_lock_minutes,
            lock_on_minimize: meta.lock_on_minimize,
            has_recovery_code: has_recovery,
            failed_attempts: st.failed_attempts,
            retry_after_seconds: retry_after,
        }
    }

    pub fn lock_now(&self) -> AppLockStatus {
        let should_lock = read_meta(&self.db).map(|m| m.enabled).unwrap_or(true);
        if let Ok(mut st) = self.state.lock()
            && should_lock
        {
            st.is_locked = true;
        }
        self.get_status()
    }

    pub fn reset_lock_state(&self) {
        if let Ok(mut st) = self.state.lock() {
            st.is_locked = false;
            st.failed_attempts = 0;
            st.locked_until = None;
        }
    }

    pub fn verify_and_unlock(&self, credential: &str) -> AppLockActionResponse {
        let _op_guard = match self.auth_op_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let meta = match read_meta(&self.db) {
            Ok(m) => m,
            Err(_) => {
                return AppLockActionResponse {
                    ok: false,
                    status: self.get_status(),
                    recovery_code: None,
                    code: Some("LOCK_STORAGE_ERROR".to_string()),
                    retry_after_seconds: None,
                };
            }
        };
        if !meta.enabled {
            self.reset_lock_state();
            return AppLockActionResponse {
                ok: true,
                status: self.get_status(),
                recovery_code: None,
                code: None,
                retry_after_seconds: None,
            };
        }
        if let Some(resp) = self.check_cooldown() {
            return resp;
        }
        let stored_hash = match self.db.read_raw_setting(SECRET_HASH_KEY) {
            Ok(Some(h)) if h.starts_with("scrypt$") => h,
            Ok(_) => {
                return AppLockActionResponse {
                    ok: false,
                    status: self.get_status(),
                    recovery_code: None,
                    code: Some("INVALID_CREDENTIAL".to_string()),
                    retry_after_seconds: None,
                };
            }
            Err(_) => {
                return AppLockActionResponse {
                    ok: false,
                    status: self.get_status(),
                    recovery_code: None,
                    code: Some("LOCK_STORAGE_ERROR".to_string()),
                    retry_after_seconds: None,
                };
            }
        };

        if !crypto::verify_secret(credential, &stored_hash) {
            return self.record_failure("INVALID_CREDENTIAL");
        }
        self.reset_lock_state();
        AppLockActionResponse {
            ok: true,
            status: self.get_status(),
            recovery_code: None,
            code: None,
            retry_after_seconds: None,
        }
    }

    pub fn recover_and_disable(&self, raw_recovery_code: &str) -> AppResult<AppLockActionResponse> {
        let _op_guard = match self.auth_op_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let meta = read_meta(&self.db)?;
        if !meta.enabled {
            self.reset_lock_state();
            return Ok(AppLockActionResponse {
                ok: true,
                status: self.get_status(),
                recovery_code: None,
                code: None,
                retry_after_seconds: None,
            });
        }
        if let Some(resp) = self.check_cooldown() {
            return Ok(resp);
        }
        let stored_recovery = self.db.read_raw_setting(RECOVERY_HASH_KEY)?;
        let normalized = crypto::normalize_recovery_code(raw_recovery_code);
        let Some(stored_recovery) = stored_recovery else {
            return Ok(self.record_failure("INVALID_RECOVERY_CODE"));
        };
        if normalized.is_empty() || !crypto::verify_secret(&normalized, &stored_recovery) {
            return Ok(self.record_failure("INVALID_RECOVERY_CODE"));
        }

        self.db.write_raw_settings_tx(&[
            ("appLockEnabled", Some("0")),
            (SECRET_HASH_KEY, None),
            (RECOVERY_HASH_KEY, None),
        ])?;
        self.reset_lock_state();
        Ok(AppLockActionResponse {
            ok: true,
            status: self.get_status(),
            recovery_code: None,
            code: None,
            retry_after_seconds: None,
        })
    }

    pub fn setup_lock(
        &self,
        lock_type: &str,
        secret: &str,
        auto_lock_minutes: Option<i32>,
        lock_on_minimize: Option<bool>,
    ) -> AppResult<AppLockActionResponse> {
        let _op_guard = match self.auth_op_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let meta = read_meta(&self.db)?;
        if meta.enabled {
            return Ok(AppLockActionResponse {
                ok: false,
                status: self.get_status(),
                recovery_code: None,
                code: Some("LOCK_ALREADY_ENABLED".to_string()),
                retry_after_seconds: None,
            });
        }
        if let Err(code) = crypto::validate_lock_credential(lock_type, secret) {
            return Ok(AppLockActionResponse {
                ok: false,
                status: self.get_status(),
                recovery_code: None,
                code: Some(code.to_string()),
                retry_after_seconds: None,
            });
        }

        let recovery_code = crypto::generate_recovery_code()?;
        let secret_hash = crypto::hash_secret(secret)?;
        let recovery_hash = crypto::hash_secret(&crypto::normalize_recovery_code(&recovery_code))?;
        let auto_min = crypto::normalize_auto_lock_minutes(
            auto_lock_minutes.unwrap_or(meta.auto_lock_minutes),
        );
        let on_min = lock_on_minimize.unwrap_or(meta.lock_on_minimize);
        let auto_min_str = auto_min.to_string();

        self.db.write_raw_settings_tx(&[
            ("appLockEnabled", Some("1")),
            ("appLockType", Some(lock_type)),
            ("appLockAutoLockMinutes", Some(&auto_min_str)),
            ("appLockOnMinimize", Some(if on_min { "1" } else { "0" })),
            (SECRET_HASH_KEY, Some(&secret_hash)),
            (RECOVERY_HASH_KEY, Some(&recovery_hash)),
        ])?;

        self.reset_lock_state();
        Ok(AppLockActionResponse {
            ok: true,
            status: self.get_status(),
            recovery_code: Some(recovery_code),
            code: None,
            retry_after_seconds: None,
        })
    }

    pub fn change_lock(
        &self,
        current_secret: &str,
        next_type: &str,
        new_secret: &str,
    ) -> AppResult<AppLockActionResponse> {
        let _op_guard = match self.auth_op_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        self.ensure_unlocked()?;
        let meta = read_meta(&self.db)?;
        if !meta.enabled {
            return Ok(AppLockActionResponse {
                ok: false,
                status: self.get_status(),
                recovery_code: None,
                code: Some("LOCK_NOT_ENABLED".to_string()),
                retry_after_seconds: None,
            });
        }
        if let Some(resp) = self.check_cooldown() {
            return Ok(resp);
        }
        let stored_hash = self.db.read_raw_setting(SECRET_HASH_KEY)?;
        let Some(stored_hash) = stored_hash else {
            return Ok(self.record_failure("INVALID_CREDENTIAL"));
        };
        if !crypto::verify_secret(current_secret, &stored_hash) {
            return Ok(self.record_failure("INVALID_CREDENTIAL"));
        }
        if let Err(code) = crypto::validate_lock_credential(next_type, new_secret) {
            return Ok(AppLockActionResponse {
                ok: false,
                status: self.get_status(),
                recovery_code: None,
                code: Some(code.to_string()),
                retry_after_seconds: None,
            });
        }

        let recovery_code = crypto::generate_recovery_code()?;
        let secret_hash = crypto::hash_secret(new_secret)?;
        let recovery_hash = crypto::hash_secret(&crypto::normalize_recovery_code(&recovery_code))?;

        self.db.write_raw_settings_tx(&[
            ("appLockType", Some(next_type)),
            (SECRET_HASH_KEY, Some(&secret_hash)),
            (RECOVERY_HASH_KEY, Some(&recovery_hash)),
        ])?;
        self.reset_lock_state();
        Ok(AppLockActionResponse {
            ok: true,
            status: self.get_status(),
            recovery_code: Some(recovery_code),
            code: None,
            retry_after_seconds: None,
        })
    }

    pub fn disable_lock(&self, current_secret: &str) -> AppResult<AppLockActionResponse> {
        let _op_guard = match self.auth_op_lock.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        self.ensure_unlocked()?;
        let meta = read_meta(&self.db)?;
        if !meta.enabled {
            self.reset_lock_state();
            return Ok(AppLockActionResponse {
                ok: true,
                status: self.get_status(),
                recovery_code: None,
                code: None,
                retry_after_seconds: None,
            });
        }
        if let Some(resp) = self.check_cooldown() {
            return Ok(resp);
        }
        let stored_hash = self.db.read_raw_setting(SECRET_HASH_KEY)?;
        let Some(stored_hash) = stored_hash else {
            return Ok(self.record_failure("INVALID_CREDENTIAL"));
        };
        if !crypto::verify_secret(current_secret, &stored_hash) {
            return Ok(self.record_failure("INVALID_CREDENTIAL"));
        }

        self.db.write_raw_settings_tx(&[
            ("appLockEnabled", Some("0")),
            (SECRET_HASH_KEY, None),
            (RECOVERY_HASH_KEY, None),
        ])?;
        self.reset_lock_state();
        Ok(AppLockActionResponse {
            ok: true,
            status: self.get_status(),
            recovery_code: None,
            code: None,
            retry_after_seconds: None,
        })
    }

    pub fn update_config(
        &self,
        auto_lock_minutes: Option<i32>,
        lock_on_minimize: Option<bool>,
    ) -> AppResult<AppLockStatus> {
        self.ensure_unlocked()?;
        let mut writes: Vec<(&str, Option<String>)> = Vec::new();
        if let Some(min) = auto_lock_minutes {
            let norm = crypto::normalize_auto_lock_minutes(min);
            writes.push(("appLockAutoLockMinutes", Some(norm.to_string())));
        }
        if let Some(on_min) = lock_on_minimize {
            writes.push((
                "appLockOnMinimize",
                Some(if on_min { "1" } else { "0" }.to_string()),
            ));
        }
        if !writes.is_empty() {
            let borrowed: Vec<(&str, Option<&str>)> =
                writes.iter().map(|(k, v)| (*k, v.as_deref())).collect();
            self.db.write_raw_settings_tx(&borrowed)?;
        }
        Ok(self.get_status())
    }

    fn check_cooldown(&self) -> Option<AppLockActionResponse> {
        let retry = {
            let mut st = self.state.lock().ok()?;
            remaining_cooldown_seconds(&mut st)
        };
        if retry > 0 {
            Some(AppLockActionResponse {
                ok: false,
                status: self.get_status(),
                recovery_code: None,
                code: Some("LOCK_COOLDOWN".to_string()),
                retry_after_seconds: Some(retry),
            })
        } else {
            None
        }
    }

    fn record_failure(&self, base_code: &str) -> AppLockActionResponse {
        let next_cooldown = if let Ok(mut st) = self.state.lock() {
            st.failed_attempts += 1;
            let cooldown = crypto::compute_retry_after_seconds(st.failed_attempts);
            if cooldown > 0 {
                st.locked_until = Some(Instant::now() + Duration::from_secs(cooldown));
            }
            cooldown
        } else {
            0
        };
        AppLockActionResponse {
            ok: false,
            status: self.get_status(),
            recovery_code: None,
            code: Some(if next_cooldown > 0 {
                "LOCK_COOLDOWN".to_string()
            } else {
                base_code.to_string()
            }),
            retry_after_seconds: Some(next_cooldown),
        }
    }
}

struct LockMeta {
    enabled: bool,
    lock_type: String,
    auto_lock_minutes: i32,
    lock_on_minimize: bool,
}

fn has_recovery_hash(db: &AppDatabase) -> bool {
    db.read_raw_setting(RECOVERY_HASH_KEY)
        .ok()
        .flatten()
        .is_some_and(|h| h.starts_with("scrypt$"))
}

fn read_meta(db: &AppDatabase) -> AppResult<LockMeta> {
    // Query only the 5 lock keys directly and propagate DB errors (fail closed).
    let enabled_raw = db.read_raw_setting("appLockEnabled")?;
    let secret_hash = db.read_raw_setting(SECRET_HASH_KEY)?;
    let enabled = matches!(enabled_raw.as_deref(), Some("1" | "true"))
        && secret_hash
            .as_deref()
            .is_some_and(|h| h.starts_with("scrypt$"));
    let lock_type = db
        .read_raw_setting("appLockType")?
        .filter(|t| crypto::is_valid_lock_type(t))
        .unwrap_or_else(|| "pin4".to_string());
    let auto_lock_minutes = db
        .read_raw_setting("appLockAutoLockMinutes")?
        .and_then(|v| v.parse::<i32>().ok())
        .map(crypto::normalize_auto_lock_minutes)
        .unwrap_or(5);
    let lock_on_minimize = matches!(
        db.read_raw_setting("appLockOnMinimize")?.as_deref(),
        Some("1" | "true")
    );
    Ok(LockMeta {
        enabled,
        lock_type,
        auto_lock_minutes,
        lock_on_minimize,
    })
}

fn remaining_cooldown_seconds(st: &mut LockRuntimeState) -> u64 {
    let Some(until) = st.locked_until else {
        return 0;
    };
    let now = Instant::now();
    if now >= until {
        st.locked_until = None;
        return 0;
    }
    let rem = until.duration_since(now);
    rem.as_secs() + u64::from(rem.subsec_nanos() > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_lock_lifecycle_gate_cooldown_and_recovery() {
        let db = Arc::new(AppDatabase::open_in_memory().unwrap());
        let svc = AppLockService::new(Arc::clone(&db));
        assert!(!svc.is_app_locked());

        let setup = svc
            .setup_lock("pin6", "246810", Some(5), Some(true))
            .unwrap();
        assert!(setup.ok);
        let recovery_code = setup.recovery_code.expect("recovery code returned");
        assert!(recovery_code.starts_with("AGDM-"));

        // Lock now -> protected commands rejected with APP_LOCKED
        let locked_status = svc.lock_now();
        assert!(locked_status.locked);
        assert!(matches!(svc.ensure_unlocked(), Err(AppError::Locked(_))));

        // Wrong PIN increments failedAttempts and triggers cooldown on 5th failure
        for _ in 0..4 {
            let r = svc.verify_and_unlock("000000");
            assert!(!r.ok);
            assert_eq!(r.code.as_deref(), Some("INVALID_CREDENTIAL"));
        }
        let fifth = svc.verify_and_unlock("000000");
        assert!(!fifth.ok);
        assert_eq!(fifth.code.as_deref(), Some("LOCK_COOLDOWN"));
        assert!(fifth.retry_after_seconds.unwrap_or(0) >= 1);

        // Simulate boot with existing DB -> starts locked!
        let rebooted = AppLockService::new(Arc::clone(&db));
        assert!(rebooted.is_app_locked());
        let ok_unlock = rebooted.verify_and_unlock("246810");
        assert!(ok_unlock.ok);
        assert!(!rebooted.is_app_locked());

        // Lock again and unlock+disable via recovery code (with lowercase + no hyphens)
        rebooted.lock_now();
        let rec_res = rebooted
            .recover_and_disable(&recovery_code.to_lowercase().replace('-', " "))
            .unwrap();
        assert!(rec_res.ok);
        assert!(!rec_res.status.enabled);
        assert!(!rec_res.status.locked);
    }
}
