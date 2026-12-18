use serde::Serialize;

use crate::models::AppLockStatus;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandErrorPayload {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<AppLockStatus>,
}

#[derive(Debug)]
pub enum AppError {
    Locked(AppLockStatus),
    Validation(String),
    NotFound(String),
    Forbidden(String),
    Database(String),
    Io(String),
    Internal(String),
}

impl AppError {
    pub fn to_payload(&self) -> CommandErrorPayload {
        match self {
            AppError::Locked(lock) => CommandErrorPayload {
                code: "APP_LOCKED".to_string(),
                message: "APP_LOCKED".to_string(),
                lock: Some(lock.clone()),
            },
            AppError::Validation(msg) => CommandErrorPayload {
                code: "VALIDATION_ERROR".to_string(),
                message: crate::diagnostics::redact_sensitive(msg),
                lock: None,
            },
            AppError::NotFound(msg) => CommandErrorPayload {
                code: "NOT_FOUND".to_string(),
                message: crate::diagnostics::redact_sensitive(msg),
                lock: None,
            },
            AppError::Forbidden(msg) => CommandErrorPayload {
                code: "FORBIDDEN".to_string(),
                message: crate::diagnostics::redact_sensitive(msg),
                lock: None,
            },
            AppError::Database(_) => CommandErrorPayload {
                code: "DATABASE_ERROR".to_string(),
                message: "Database operation failed.".to_string(),
                lock: None,
            },
            AppError::Io(_) => CommandErrorPayload {
                code: "IO_ERROR".to_string(),
                message: "File system operation failed.".to_string(),
                lock: None,
            },
            AppError::Internal(msg) => CommandErrorPayload {
                code: "INTERNAL_ERROR".to_string(),
                message: crate::diagnostics::redact_sensitive(msg),
                lock: None,
            },
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AppError::Locked(_) => write!(f, "APP_LOCKED"),
            AppError::Validation(m)
            | AppError::NotFound(m)
            | AppError::Forbidden(m)
            | AppError::Database(m)
            | AppError::Io(m)
            | AppError::Internal(m) => write!(f, "{m}"),
        }
    }
}

impl std::error::Error for AppError {}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::Database(err.to_string())
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        AppError::Io(err.to_string())
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        self.to_payload().serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialized_errors_sanitize_db_io_and_redact_paths() {
        let db_err = AppError::Database(
            "SQLITE_CORRUPT in C:\\Users\\alice\\AppData\\Roaming\\vellium-tasks\\vellium-tasks.db"
                .to_string(),
        );
        let db_json = serde_json::to_value(&db_err).unwrap();
        assert_eq!(db_json["code"], "DATABASE_ERROR");
        assert_eq!(db_json["message"], "Database operation failed.");

        let io_err = AppError::Io("Access denied: C:\\Users\\alice\\secret.txt".to_string());
        let io_json = serde_json::to_value(&io_err).unwrap();
        assert_eq!(io_json["code"], "IO_ERROR");
        assert_eq!(io_json["message"], "File system operation failed.");

        let internal_err = AppError::Internal(
            "Failed reading C:\\Users\\alice\\AppData\\Roaming\\vellium-tasks\\backup.json"
                .to_string(),
        );
        let int_json = serde_json::to_value(&internal_err).unwrap();
        assert_eq!(int_json["code"], "INTERNAL_ERROR");
        let msg = int_json["message"].as_str().unwrap();
        assert!(!msg.contains("alice"), "path username leaked: {msg}");
        assert!(
            msg.contains("<redacted>"),
            "expected redaction marker: {msg}"
        );
    }
}
