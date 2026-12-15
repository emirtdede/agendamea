use scrypt::{Params, scrypt};
use subtle::ConstantTimeEq;

use crate::error::{AppError, AppResult};

pub const SCRYPT_N: u32 = 16_384;
pub const SCRYPT_LOG_N: u8 = 14; // 2^14 = 16384
pub const SCRYPT_R: u32 = 8;
pub const SCRYPT_P: u32 = 1;
pub const SCRYPT_KEYLEN: usize = 32;

const RECOVERY_ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

pub fn is_valid_lock_type(value: &str) -> bool {
    matches!(value, "pin4" | "pin6" | "pin8" | "password")
}

pub fn normalize_auto_lock_minutes(value: i32) -> i32 {
    if matches!(value, 0 | 1 | 5 | 15 | 30 | 60) {
        value
    } else {
        5
    }
}

pub fn validate_lock_credential(lock_type: &str, raw_secret: &str) -> Result<(), &'static str> {
    if !is_valid_lock_type(lock_type) {
        return Err("INVALID_LOCK_TYPE");
    }
    if raw_secret.contains('\0') {
        return Err("INVALID_CREDENTIAL");
    }
    match lock_type {
        "pin4" => {
            if raw_secret.len() == 4 && raw_secret.bytes().all(|b| b.is_ascii_digit()) {
                Ok(())
            } else {
                Err("INVALID_PIN_LENGTH")
            }
        }
        "pin6" => {
            if raw_secret.len() == 6 && raw_secret.bytes().all(|b| b.is_ascii_digit()) {
                Ok(())
            } else {
                Err("INVALID_PIN_LENGTH")
            }
        }
        "pin8" => {
            if raw_secret.len() == 8 && raw_secret.bytes().all(|b| b.is_ascii_digit()) {
                Ok(())
            } else {
                Err("INVALID_PIN_LENGTH")
            }
        }
        "password" => {
            let char_len = raw_secret.chars().count();
            if !(4..=128).contains(&char_len) || raw_secret.trim().is_empty() {
                Err("INVALID_PASSWORD_LENGTH")
            } else {
                Ok(())
            }
        }
        _ => Err("INVALID_LOCK_TYPE"),
    }
}

/// Generates a Node.js `shared/appLockCrypto.cjs`-compatible salted scrypt hash:
/// `scrypt$16384$8$1$<32-hex-salt>$<64-hex-derived-key>`
pub fn hash_secret(secret: &str) -> AppResult<String> {
    let mut salt = [0u8; 16];
    getrandom::fill(&mut salt).map_err(|e| AppError::Internal(format!("RNG failure: {e}")))?;
    let params = Params::new(SCRYPT_LOG_N, SCRYPT_R, SCRYPT_P)
        .map_err(|e| AppError::Internal(format!("Invalid scrypt params: {e}")))?;
    let mut derived = [0u8; SCRYPT_KEYLEN];
    scrypt(secret.as_bytes(), &salt, &params, &mut derived)
        .map_err(|e| AppError::Internal(format!("Scrypt hash failure: {e}")))?;
    Ok(format!(
        "scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${}${}",
        hex::encode(salt),
        hex::encode(derived)
    ))
}

/// Verifies a candidate secret against a stored scrypt hash in constant time.
/// Compatible with existing Node.js `shared/appLockCrypto.cjs` hashes.
pub fn verify_secret(secret: &str, stored_hash: &str) -> bool {
    let parts: Vec<&str> = stored_hash.split('$').collect();
    if parts.len() != 6 || parts[0] != "scrypt" {
        return false;
    }
    let Ok(n) = parts[1].parse::<u32>() else {
        return false;
    };
    let Ok(r) = parts[2].parse::<u32>() else {
        return false;
    };
    let Ok(p) = parts[3].parse::<u32>() else {
        return false;
    };
    if !(1024..=65_536).contains(&n)
        || !n.is_power_of_two()
        || !(1..=32).contains(&r)
        || !(1..=8).contains(&p)
    {
        return false;
    }
    let salt_hex = parts[4];
    let hash_hex = parts[5];
    if salt_hex.len() != 32 || hash_hex.len() != 64 {
        return false;
    }
    let Ok(salt) = hex::decode(salt_hex) else {
        return false;
    };
    let Ok(expected) = hex::decode(hash_hex) else {
        return false;
    };
    let log_n = n.trailing_zeros() as u8;
    let Ok(params) = Params::new(log_n, r, p) else {
        return false;
    };
    let mut derived = vec![0u8; expected.len()];
    if scrypt(secret.as_bytes(), &salt, &params, &mut derived).is_err() {
        return false;
    }
    bool::from(derived.as_slice().ct_eq(expected.as_slice()))
}

pub fn generate_recovery_code() -> AppResult<String> {
    let mut bytes = [0u8; 12];
    getrandom::fill(&mut bytes).map_err(|e| AppError::Internal(format!("RNG failure: {e}")))?;
    let mut chars = String::with_capacity(12);
    for b in bytes {
        let idx = (b as usize) % RECOVERY_ALPHABET.len();
        chars.push(RECOVERY_ALPHABET[idx] as char);
    }
    Ok(format!(
        "AGDM-{}-{}-{}",
        &chars[0..4],
        &chars[4..8],
        &chars[8..12]
    ))
}

pub fn normalize_recovery_code(raw: &str) -> String {
    raw.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

pub fn compute_retry_after_seconds(failed_attempts: u32) -> u64 {
    match failed_attempts {
        0..=4 => 0,
        5 => 5,
        6 => 15,
        7 => 30,
        _ => 60,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_existing_nodejs_scrypt_hash_for_backward_compatibility() {
        // Real test vector generated by Node.js shared/appLockCrypto.cjs for PIN "246810"
        let node_hash = "scrypt$16384$8$1$3151a510ef3339a7560625de3c8c5148$059f661d45348aa81f2dec36260bc96defffb4e7e0ec2e8288433275d8673bea";
        assert!(verify_secret("246810", node_hash));
        assert!(!verify_secret("246811", node_hash));
        assert!(!verify_secret("", node_hash));
    }

    #[test]
    fn generates_and_verifies_rust_scrypt_hashes_and_recovery_codes() {
        let h1 = hash_secret("Agendamea!2026").unwrap();
        let h2 = hash_secret("Agendamea!2026").unwrap();
        assert_ne!(h1, h2);
        assert!(h1.starts_with("scrypt$16384$8$1$"));
        assert!(verify_secret("Agendamea!2026", &h1));
        assert!(!verify_secret("wrong", &h1));

        let rec = generate_recovery_code().unwrap();
        assert_eq!(rec.len(), 19);
        assert!(rec.starts_with("AGDM-"));
        assert_eq!(normalize_recovery_code(&rec).len(), 16);
    }
}
