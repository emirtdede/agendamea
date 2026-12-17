use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::time_util::crash_filename_stamp_and_iso;

const MAX_CRASH_REPORTS: usize = 10;
const MAX_CRASH_CONTEXT_BYTES: usize = 16 * 1024;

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

fn replace_ascii_case_insensitive(haystack: &str, needle: &str, replacement: &str) -> String {
    if needle.is_empty() || haystack.len() < needle.len() {
        return haystack.to_string();
    }
    let lower_hay = haystack.to_ascii_lowercase();
    let lower_needle = needle.to_ascii_lowercase();
    if lower_hay.len() != haystack.len() {
        // Non-ASCII byte-length shift guard: fall back to exact match
        return haystack.replace(needle, replacement);
    }
    let mut out = String::with_capacity(haystack.len());
    let mut cursor = 0;
    while let Some(pos) = lower_hay[cursor..].find(&lower_needle) {
        let abs = cursor + pos;
        out.push_str(&haystack[cursor..abs]);
        out.push_str(replacement);
        cursor = abs + needle.len();
    }
    out.push_str(&haystack[cursor..]);
    out
}

pub fn redact_sensitive(raw: &str) -> String {
    let mut out = raw.to_string();
    if let Ok(profile) = std::env::var("USERPROFILE")
        && profile.len() >= 4
    {
        out = replace_ascii_case_insensitive(&out, &profile, "<user-home>");
        let forward = profile.replace('\\', "/");
        out = replace_ascii_case_insensitive(&out, &forward, "<user-home>");
    }
    if let Ok(user) = std::env::var("USERNAME").or_else(|_| std::env::var("USER"))
        && user.len() >= 2
    {
        out = replace_ascii_case_insensitive(
            &out,
            &format!("\\Users\\{user}\\"),
            "\\Users\\<redacted>\\",
        );
        out =
            replace_ascii_case_insensitive(&out, &format!("/Users/{user}/"), "/Users/<redacted>/");
        out = replace_ascii_case_insensitive(&out, &format!("/home/{user}/"), "/home/<redacted>/");
    }
    out
}

fn sanitize_crash_context(ctx: Option<&Value>) -> Option<Value> {
    let val = ctx?;
    let serialized = serde_json::to_string(val).ok()?;
    let truncated: String = if serialized.len() > MAX_CRASH_CONTEXT_BYTES {
        let mut s: String = serialized.chars().take(MAX_CRASH_CONTEXT_BYTES).collect();
        s.push_str("...[truncated]");
        return Some(Value::String(redact_sensitive(&s)));
    } else {
        redact_sensitive(&serialized)
    };
    serde_json::from_str::<Value>(&truncated)
        .ok()
        .or(Some(Value::String(truncated)))
}

pub fn crashes_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("crashes")
}

pub fn logs_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("logs")
}

pub fn write_crash_report(data_dir: &Path, input: &CrashReportInput) -> bool {
    let dir = crashes_dir(data_dir);
    if fs::create_dir_all(&dir).is_err() {
        return false;
    }
    let (stamp, ts_iso) = crash_filename_stamp_and_iso();
    let file_name = format!("crash-{stamp}.json");
    let payload = json!({
        "timestamp": ts_iso,
        "source": input.source.trim().chars().take(64).collect::<String>(),
        "name": input.name.as_deref().map(|s| s.chars().take(128).collect::<String>()),
        "message": redact_sensitive(&input.message.chars().take(2000).collect::<String>()),
        "stack": input.stack.as_deref().map(|s| redact_sensitive(&s.chars().take(10_000).collect::<String>())),
        "componentStack": input.component_stack.as_deref().map(|s| redact_sensitive(&s.chars().take(10_000).collect::<String>())),
        "context": sanitize_crash_context(input.context.as_ref()),
    });
    let Ok(serialized) = serde_json::to_string_pretty(&payload) else {
        return false;
    };
    if crate::fs_util::atomic_write_str(&dir.join(file_name), &serialized).is_err() {
        return false;
    }
    prune_crash_reports(&dir);
    true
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
