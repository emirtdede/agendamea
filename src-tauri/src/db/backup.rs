use std::collections::HashSet;
use std::io::{self, Write};

use rusqlite::{Connection, params};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::db::categories::{
    MAX_CATEGORY_NAME_LEN, MAX_IMPORT_CATEGORIES, sanitize_color, sanitize_id,
};
use crate::db::settings::apply_settings_patch_to_db;
use crate::db::todos::{
    MAX_IMPORT_TODOS, MAX_SUBTASK_TITLE_LEN, MAX_SUBTASKS_PER_TODO, MAX_TODO_NOTES_LEN,
    MAX_TODO_TITLE_LEN, normalize_date_range, sanitize_due_time, sanitize_iso_date,
    sanitize_priority, sanitize_tags_list,
};
use crate::error::{AppError, AppResult};
use crate::models::BootstrapPayload;
use crate::time_util::{local_date_ymd, now_utc_iso_millis, parse_rfc3339_to_utc_millis};

pub const MAX_IMPORT_SUBTASKS: usize = 50_000;
pub const MAX_IMPORT_PAYLOAD_BYTES: usize = 5 * 1024 * 1024;

struct ByteLimitCounter {
    written: usize,
    limit: usize,
}

impl Write for ByteLimitCounter {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.written = self.written.saturating_add(buf.len());
        if self.written > self.limit {
            return Err(io::Error::other("PAYLOAD_TOO_LARGE"));
        }
        Ok(buf.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

fn ensure_payload_within_byte_limit(payload: &Value, max_bytes: usize) -> AppResult<()> {
    let mut counter = ByteLimitCounter {
        written: 0,
        limit: max_bytes,
    };
    if serde_json::to_writer(&mut counter, payload).is_err() {
        return Err(AppError::Validation(
            "Yedek dosyası 5 MB boyut sınırını aşıyor.".to_string(),
        ));
    }
    Ok(())
}

fn sanitize_iso_timestamp(raw: Option<&str>, fallback: &str) -> String {
    let Some(s) = raw else {
        return fallback.to_string();
    };
    parse_rfc3339_to_utc_millis(s).unwrap_or_else(|| fallback.to_string())
}

pub fn build_export_backup(snapshot: &BootstrapPayload) -> AppResult<(String, String)> {
    let now = now_utc_iso_millis();
    let date_str = local_date_ymd();
    let payload = json!({
        "exportedAt": now,
        "app": "Vellium Tasks",
        "categories": snapshot.categories,
        "todos": snapshot.todos,
        "trashedCategories": snapshot.trashed_categories,
        "trashedTodos": snapshot.trashed_todos,
        "settings": snapshot.settings,
    });
    let json_text = serde_json::to_string_pretty(&payload)
        .map_err(|e| AppError::Internal(format!("Export serialization error: {e}")))?;
    Ok((json_text, format!("vellium-tasks-backup-{date_str}.json")))
}

struct PreparedCat {
    id: String,
    name: String,
    color: String,
    pinned: i64,
    sort_order: i64,
    created_at: String,
    deleted_at: Option<String>,
}

struct PreparedSubtask {
    id: String,
    title: String,
    completed: i64,
    sort_order: i64,
}

struct PreparedTodo {
    id: String,
    title: String,
    notes: String,
    completed: i64,
    important: i64,
    pinned: i64,
    priority: String,
    start_date: Option<String>,
    due_date: Option<String>,
    due_time: Option<String>,
    tags_json: String,
    category_id: Option<String>,
    sort_order: i64,
    created_at: String,
    updated_at: String,
    deleted_at: Option<String>,
    subtasks: Vec<PreparedSubtask>,
}

pub fn import_backup_tx(conn: &mut Connection, payload: &Value) -> AppResult<()> {
    ensure_payload_within_byte_limit(payload, MAX_IMPORT_PAYLOAD_BYTES)?;

    let Some(obj) = payload.as_object() else {
        return Err(AppError::Validation(
            "Geçersiz yedek dosyası formatı.".to_string(),
        ));
    };

    let has_collection = obj.get("categories").is_some_and(Value::is_array)
        || obj.get("trashedCategories").is_some_and(Value::is_array)
        || obj.get("todos").is_some_and(Value::is_array)
        || obj.get("trashedTodos").is_some_and(Value::is_array);
    if !has_collection {
        return Err(AppError::Validation(
            "Yedek dosyasında geçerli görev veya kategori verisi bulunamadı.".to_string(),
        ));
    }

    let empty = Vec::new();
    let active_cats = obj
        .get("categories")
        .and_then(Value::as_array)
        .unwrap_or(&empty);
    let trashed_cats = obj
        .get("trashedCategories")
        .and_then(Value::as_array)
        .unwrap_or(&empty);
    let active_todos = obj.get("todos").and_then(Value::as_array).unwrap_or(&empty);
    let trashed_todos = obj
        .get("trashedTodos")
        .and_then(Value::as_array)
        .unwrap_or(&empty);

    if active_cats.len() + trashed_cats.len() > MAX_IMPORT_CATEGORIES
        || active_todos.len() + trashed_todos.len() > MAX_IMPORT_TODOS
    {
        return Err(AppError::Validation(
            "Yedek dosyası izin verilen maksimum kayıt sınırını aşıyor.".to_string(),
        ));
    }

    let now = now_utc_iso_millis();
    let mut prepared_cats = Vec::new();
    let mut valid_cat_ids = HashSet::new();

    for (idx, (item, is_trashed)) in active_cats
        .iter()
        .map(|v| (v, false))
        .chain(trashed_cats.iter().map(|v| (v, true)))
        .enumerate()
    {
        let Some(c) = item.as_object() else { continue };
        let Some(raw_name) = c.get("name").and_then(Value::as_str) else {
            continue;
        };
        let name: String = raw_name
            .trim()
            .chars()
            .take(MAX_CATEGORY_NAME_LEN)
            .collect();
        if name.is_empty() {
            continue;
        }
        let raw_id = sanitize_id(c.get("id").and_then(Value::as_str));
        let id = match raw_id {
            Some(rid) if !valid_cat_ids.contains(&rid) => rid,
            _ => Uuid::new_v4().to_string(),
        };
        valid_cat_ids.insert(id.clone());

        let sort_order = c
            .get("sortOrder")
            .and_then(Value::as_i64)
            .unwrap_or(idx as i64)
            .clamp(-1_000_000_000, 1_000_000_000);
        prepared_cats.push(PreparedCat {
            id,
            name,
            color: sanitize_color(c.get("color").and_then(Value::as_str), "#2563eb"),
            pinned: if c.get("pinned").and_then(Value::as_bool).unwrap_or(false) {
                1
            } else {
                0
            },
            sort_order,
            created_at: sanitize_iso_timestamp(c.get("createdAt").and_then(Value::as_str), &now),
            deleted_at: if is_trashed {
                Some(sanitize_iso_timestamp(
                    c.get("deletedAt").and_then(Value::as_str),
                    &now,
                ))
            } else {
                None
            },
        });
    }

    let mut prepared_todos = Vec::new();
    let mut seen_todo_ids = HashSet::new();
    let mut seen_sub_ids = HashSet::new();

    for (idx, (item, is_trashed)) in active_todos
        .iter()
        .map(|v| (v, false))
        .chain(trashed_todos.iter().map(|v| (v, true)))
        .enumerate()
    {
        let Some(t) = item.as_object() else { continue };
        let Some(raw_title) = t.get("title").and_then(Value::as_str) else {
            continue;
        };
        let title: String = raw_title.trim().chars().take(MAX_TODO_TITLE_LEN).collect();
        if title.is_empty() {
            continue;
        }
        let raw_id = sanitize_id(t.get("id").and_then(Value::as_str));
        let id = match raw_id {
            Some(rid) if !seen_todo_ids.contains(&rid) => rid,
            _ => Uuid::new_v4().to_string(),
        };
        seen_todo_ids.insert(id.clone());

        let category_id = sanitize_id(t.get("categoryId").and_then(Value::as_str))
            .filter(|cid| valid_cat_ids.contains(cid));
        let created_at = sanitize_iso_timestamp(t.get("createdAt").and_then(Value::as_str), &now);
        let updated_at =
            sanitize_iso_timestamp(t.get("updatedAt").and_then(Value::as_str), &created_at);

        let mut subtasks = Vec::new();
        if let Some(arr) = t.get("subtasks").and_then(Value::as_array) {
            if arr.len() > MAX_SUBTASKS_PER_TODO {
                return Err(AppError::Validation(
                    "Bir görevdeki alt görev sayısı izin verilen sınırı aşıyor.".to_string(),
                ));
            }
            for (sub_idx, sub_val) in arr.iter().enumerate() {
                let Some(s) = sub_val.as_object() else {
                    continue;
                };
                let Some(raw_st) = s.get("title").and_then(Value::as_str) else {
                    continue;
                };
                let st_title: String = raw_st.trim().chars().take(MAX_SUBTASK_TITLE_LEN).collect();
                if st_title.is_empty() {
                    continue;
                }
                if seen_sub_ids.len() >= MAX_IMPORT_SUBTASKS {
                    return Err(AppError::Validation(
                        "Yedek dosyası izin verilen maksimum alt görev sınırını aşıyor."
                            .to_string(),
                    ));
                }
                let raw_sub_id = sanitize_id(s.get("id").and_then(Value::as_str));
                let sub_id = match raw_sub_id {
                    Some(rid) if !seen_sub_ids.contains(&rid) => rid,
                    _ => Uuid::new_v4().to_string(),
                };
                seen_sub_ids.insert(sub_id.clone());
                subtasks.push(PreparedSubtask {
                    id: sub_id,
                    title: st_title,
                    completed: if s.get("completed").and_then(Value::as_bool).unwrap_or(false) {
                        1
                    } else {
                        0
                    },
                    sort_order: s
                        .get("sortOrder")
                        .and_then(Value::as_i64)
                        .unwrap_or(sub_idx as i64)
                        .clamp(-1_000_000_000, 1_000_000_000),
                });
            }
        }

        let (start_date, due_date) = normalize_date_range(
            sanitize_iso_date(t.get("startDate").and_then(Value::as_str)),
            sanitize_iso_date(t.get("dueDate").and_then(Value::as_str)),
        );
        let raw_tags: Vec<String> = t
            .get("tags")
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .map(ToString::to_string)
                    .collect()
            })
            .unwrap_or_default();
        let tags_json = serde_json::to_string(&sanitize_tags_list(Some(&raw_tags)))
            .unwrap_or_else(|_| "[]".to_string());

        prepared_todos.push(PreparedTodo {
            id,
            title,
            notes: t
                .get("notes")
                .and_then(Value::as_str)
                .unwrap_or("")
                .chars()
                .take(MAX_TODO_NOTES_LEN)
                .collect(),
            completed: if t.get("completed").and_then(Value::as_bool).unwrap_or(false) {
                1
            } else {
                0
            },
            important: if t.get("important").and_then(Value::as_bool).unwrap_or(false) {
                1
            } else {
                0
            },
            pinned: if t.get("pinned").and_then(Value::as_bool).unwrap_or(false) {
                1
            } else {
                0
            },
            priority: sanitize_priority(t.get("priority").and_then(Value::as_str), "normal"),
            start_date,
            due_date,
            due_time: sanitize_due_time(t.get("dueTime").and_then(Value::as_str)),
            tags_json,
            category_id,
            sort_order: t
                .get("sortOrder")
                .and_then(Value::as_i64)
                .unwrap_or(idx as i64)
                .clamp(-1_000_000_000, 1_000_000_000),
            created_at,
            updated_at,
            deleted_at: if is_trashed {
                Some(sanitize_iso_timestamp(
                    t.get("deletedAt").and_then(Value::as_str),
                    &now,
                ))
            } else {
                None
            },
            subtasks,
        });
    }

    let raw_count =
        active_cats.len() + trashed_cats.len() + active_todos.len() + trashed_todos.len();
    if raw_count > 0 && prepared_cats.is_empty() && prepared_todos.is_empty() {
        return Err(AppError::Validation(
            "Yedek dosyasındaki kayıtlar bozuk veya okunamıyor.".to_string(),
        ));
    }

    let tx = conn.transaction()?;
    tx.execute("DELETE FROM subtasks", [])?;
    tx.execute("DELETE FROM todos", [])?;
    tx.execute("DELETE FROM categories", [])?;

    {
        let mut cat_stmt = tx.prepare(
            "INSERT INTO categories (id, name, color, pinned, sort_order, created_at, deleted_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?;
        for c in &prepared_cats {
            cat_stmt.execute(params![
                c.id,
                c.name,
                c.color,
                c.pinned,
                c.sort_order,
                c.created_at,
                c.deleted_at
            ])?;
        }
    }

    {
        let mut todo_stmt = tx.prepare(
            "INSERT INTO todos (
                id, title, notes, completed, important, pinned, priority,
                start_date, due_date, due_time, tags, category_id,
                sort_order, created_at, updated_at, deleted_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
        )?;
        let mut sub_stmt = tx.prepare(
            "INSERT INTO subtasks (id, todo_id, title, completed, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        for t in &prepared_todos {
            todo_stmt.execute(params![
                t.id,
                t.title,
                t.notes,
                t.completed,
                t.important,
                t.pinned,
                t.priority,
                t.start_date,
                t.due_date,
                t.due_time,
                t.tags_json,
                t.category_id,
                t.sort_order,
                t.created_at,
                t.updated_at,
                t.deleted_at
            ])?;
            for s in &t.subtasks {
                sub_stmt.execute(params![s.id, t.id, s.title, s.completed, s.sort_order])?;
            }
        }
    }

    if let Some(settings_val) = obj.get("settings")
        && settings_val.is_object()
    {
        // Clear portable user preference keys before applying the backup snapshot so
        // omitted/default fields in older backups never inherit newer local overrides
        // (e.g. highContrast, buttonTextColorMode, priorityColors, zoomPercent), while
        // preserving machine-local sync folder binding, app lock secrets, and caches.
        tx.execute(
            "DELETE FROM settings WHERE key NOT IN (
                'language', 'onboardingCompleted',
                'onedriveAutoSync', 'onedriveCustomPath',
                'appLockEnabled', 'appLockType', 'appLockAutoLockMinutes',
                'appLockOnMinimize', 'appLockSecretHash', 'appLockRecoveryHash',
                'sentReminderKeys', 'updaterEtagCache'
            )",
            [],
        )?;
        apply_settings_patch_to_db(&tx, settings_val)?;
    }

    tx.commit()?;
    Ok(())
}
