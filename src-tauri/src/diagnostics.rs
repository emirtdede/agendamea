use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

const MAX_CRASH_REPORTS: usize = 10;
const MAX_LOG_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashReportInput {
    pub source: String,
    pub name: Option<String>,
    pub message: String,
    pub stack: Option<String>,
    pub component_stack: Option<String>,
    pub context: Option<Value>,
}

fn redact_sensitive(raw: &str) -> String {
    let mut out = raw.to_string();
    if let Ok(user) = std::env::var("USERNAME").or_else(|_| std::env::var("USER"))
        && user.len() >= 2
    {
        out = out.replace(&format!("\\Users\\{user}\\"), "\\Users\\<redacted>\\");
        out = out.replace(&format!("/Users/{user}/"), "/Users/<redacted>/");
        out = out.replace(&format!("/home/{user}/"), "/home/<redacted>/");
    }
    out
}

pub fn crashes_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("crashes")
}

pub fn logs_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("logs")
}

pub fn append_log_line(data_dir: &Path, level: &str, message: &str) {
    let dir = logs_dir(data_dir);
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let log_file = dir.join("agendamea.log");
    if let Ok(meta) = fs::metadata(&log_file)
        && meta.len() > MAX_LOG_BYTES
    {
        let rotated = dir.join("agendamea.prev.log");
        let _ = fs::rename(&log_file, rotated);
    }
    let line = json!({
        "ts": Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        "level": level,
        "msg": redact_sensitive(message),
    });
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&log_file) {
        let _ = writeln!(file, "{line}");
    }
}

pub fn write_crash_report(data_dir: &Path, input: &CrashReportInput) -> bool {
    let dir = crashes_dir(data_dir);
    if fs::create_dir_all(&dir).is_err() {
        return false;
    }
    let ts = Utc::now();
    let file_name = format!(
        "crash-{}-{}.json",
        ts.format("%Y%m%d-%H%M%S"),
        ts.timestamp_subsec_millis()
    );
    let payload = json!({
        "timestamp": ts.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        "source": input.source.trim().chars().take(64).collect::<String>(),
        "name": input.name.as_deref().map(|s| s.chars().take(128).collect::<String>()),
        "message": redact_sensitive(&input.message.chars().take(2000).collect::<String>()),
        "stack": input.stack.as_deref().map(|s| redact_sensitive(&s.chars().take(10_000).collect::<String>())),
        "componentStack": input.component_stack.as_deref().map(|s| redact_sensitive(&s.chars().take(10_000).collect::<String>())),
        "context": input.context,
    });
    let Ok(serialized) = serde_json::to_string_pretty(&payload) else {
        return false;
    };
    if fs::write(dir.join(file_name), serialized).is_err() {
        return false;
    }
    prune_crash_reports(&dir);
    true
}

pub fn list_crash_reports(data_dir: &Path) -> Vec<Value> {
    let dir = crashes_dir(data_dir);
    let Ok(entries) = fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("json"))
        .collect();
    files.sort();
    files.reverse();

    let mut reports = Vec::new();
    for path in files.into_iter().take(MAX_CRASH_REPORTS) {
        if let Ok(raw) = fs::read_to_string(&path)
            && let Ok(val) = serde_json::from_str::<Value>(&raw)
        {
            reports.push(val);
        }
    }
    reports
}

fn prune_crash_reports(dir: &Path) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().and_then(|e| e.to_str()) == Some("json"))
        .collect();
    files.sort();
    files.reverse();
    for old in files.into_iter().skip(MAX_CRASH_REPORTS) {
        let _ = fs::remove_file(old);
    }
}
