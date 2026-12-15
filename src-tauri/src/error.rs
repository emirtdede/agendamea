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
    pub fn into_payload(self) -> CommandErrorPayload {
        match self {
            AppError::Locked(lock) => CommandErrorPayload {
                code: "APP_LOCKED".to_string(),
                message: "Uygulama kilitli.".to_string(),
                lock: Some(lock),
            },
            AppError::Validation(msg) => CommandErrorPayload {
                code: "VALIDATION_ERROR".to_string(),
                message: msg,
                lock: None,
            },
            AppError::NotFound(msg) => CommandErrorPayload {
                code: "NOT_FOUND".to_string(),
                message: msg,
                lock: None,
            },
            AppError::Forbidden(msg) => CommandErrorPayload {
                code: "FORBIDDEN".to_string(),
                message: msg,
                lock: None,
            },
            AppError::Database(msg) => CommandErrorPayload {
                code: "DATABASE_ERROR".to_string(),
                message: msg,
                lock: None,
            },
            AppError::Io(msg) => CommandErrorPayload {
                code: "IO_ERROR".to_string(),
                message: msg,
                lock: None,
            },
            AppError::Internal(msg) => CommandErrorPayload {
                code: "INTERNAL_ERROR".to_string(),
                message: msg,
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
        let payload = match self {
            AppError::Locked(lock) => CommandErrorPayload {
                code: "APP_LOCKED".to_string(),
                message: "Uygulama kilitli.".to_string(),
                lock: Some(lock.clone()),
            },
            AppError::Validation(m) => CommandErrorPayload {
                code: "VALIDATION_ERROR".to_string(),
                message: m.clone(),
                lock: None,
            },
            AppError::NotFound(m) => CommandErrorPayload {
                code: "NOT_FOUND".to_string(),
                message: m.clone(),
                lock: None,
            },
            AppError::Forbidden(m) => CommandErrorPayload {
                code: "FORBIDDEN".to_string(),
                message: m.clone(),
                lock: None,
            },
            AppError::Database(m) => CommandErrorPayload {
                code: "DATABASE_ERROR".to_string(),
                message: m.clone(),
                lock: None,
            },
            AppError::Io(m) => CommandErrorPayload {
                code: "IO_ERROR".to_string(),
                message: m.clone(),
                lock: None,
            },
            AppError::Internal(m) => CommandErrorPayload {
                code: "INTERNAL_ERROR".to_string(),
                message: m.clone(),
                lock: None,
            },
        };
        payload.serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;
