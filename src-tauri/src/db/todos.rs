use std::collections::{HashMap, HashSet};

use rusqlite::{Connection, OptionalExtension, Row, params};
use uuid::Uuid;

use crate::db::categories::sanitize_id;
use crate::db::settings::is_valid_hhmm;
use crate::error::{AppError, AppResult};
use crate::models::{CreateTodoInput, Subtask, Todo, UpdateSubtaskInput, UpdateTodoInput};
use crate::time_util::{is_valid_iso_date, now_utc_iso_millis, utc_iso_millis_days_ago};

pub const MAX_TODO_TITLE_LEN: usize = 300;
pub const MAX_TODO_NOTES_LEN: usize = 10_000;
pub const MAX_SUBTASK_TITLE_LEN: usize = 200;
pub const MAX_SUBTASKS_PER_TODO: usize = 200;
pub const MAX_IMPORT_TODOS: usize = 10_000;
pub const MAX_TAGS_PER_TODO: usize = 12;
pub const MAX_TAG_LEN: usize = 28;

pub fn sanitize_priority(raw: Option<&str>, fallback: &str) -> String {
    match raw {
        Some("high") => "high".to_string(),
        Some("normal") => "normal".to_string(),
        Some("low") => "low".to_string(),
        _ => fallback.to_string(),
    }
}

pub fn sanitize_iso_date(raw: Option<&str>) -> Option<String> {
    let s = raw?.trim();
    if is_valid_iso_date(s) {
        Some(s.to_string())
    } else {
        None
    }
}

pub fn normalize_date_range(
    start: Option<String>,
    due: Option<String>,
) -> (Option<String>, Option<String>) {
    match (start, due) {
        (Some(s), Some(d)) if s > d => (Some(d), Some(s)),
        pair => pair,
    }
}

pub fn sanitize_due_time(raw: Option<&str>) -> Option<String> {
    let s = raw?.trim();
    if is_valid_hhmm(s) {
        Some(s.to_string())
    } else {
        None
    }
}

pub fn sanitize_tags_list(raw: Option<&[String]>) -> Vec<String> {
    let Some(items) = raw else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for item in items.iter().take(128) {
        if out.len() >= MAX_TAGS_PER_TODO {
            break;
        }
        let stripped = item.trim().trim_start_matches('#');
        let collapsed: String = stripped
            .split_whitespace()
            .collect::<Vec<_>>()
            .join("-")
            .chars()
            .take(MAX_TAG_LEN)
            .collect();
        if collapsed.is_empty() {
            continue;
        }
        let key = collapsed.to_lowercase();
        if seen.insert(key) {
            out.push(collapsed);
        }
    }
    out
}

pub fn parse_tags_json(raw: &str) -> Vec<String> {
    let trimmed = raw.trim();
    if !trimmed.starts_with('[') {
        return Vec::new();
    }
    serde_json::from_str::<Vec<String>>(trimmed)
        .map(|v| sanitize_tags_list(Some(&v)))
        .unwrap_or_default()
}

fn map_subtask_row(row: &Row<'_>) -> rusqlite::Result<Subtask> {
    Ok(Subtask {
        id: row.get("id")?,
        todo_id: row.get("todo_id")?,
        title: row.get("title")?,
        completed: row.get::<_, i64>("completed")? != 0,
        sort_order: row.get("sort_order")?,
    })
}

fn map_todo_row(row: &Row<'_>) -> rusqlite::Result<Todo> {
    let raw_tags: String = row
        .get::<_, Option<String>>("tags")?
        .unwrap_or_else(|| "[]".to_string());
    let raw_due_time: Option<String> = row.get("due_time")?;
    Ok(Todo {
        id: row.get("id")?,
        title: row.get("title")?,
        notes: row.get("notes")?,
        completed: row.get::<_, i64>("completed")? != 0,
        important: row.get::<_, i64>("important")? != 0,
        pinned: row.get::<_, i64>("pinned")? != 0,
        priority: sanitize_priority(
            row.get::<_, Option<String>>("priority")?.as_deref(),
            "normal",
        ),
        start_date: row.get("start_date")?,
        due_date: row.get("due_date")?,
        due_time: sanitize_due_time(raw_due_time.as_deref()),
        tags: parse_tags_json(&raw_tags),
        category_id: row.get("category_id")?,
        sort_order: row.get("sort_order")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
        deleted_at: row.get("deleted_at")?,
        subtasks: Vec::new(),
    })
}

fn attach_subtasks(conn: &Connection, todos: &mut [Todo]) -> AppResult<()> {
    if todos.is_empty() {
        return Ok(());
    }
    let mut sub_map: HashMap<String, Vec<Subtask>> = HashMap::new();
    for chunk in todos.chunks(400) {
        let placeholders = vec!["?"; chunk.len()].join(", ");
        let sql = format!(
            "SELECT id, todo_id, title, completed, sort_order
             FROM subtasks
             WHERE todo_id IN ({placeholders})
             ORDER BY sort_order ASC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let params: Vec<&dyn rusqlite::ToSql> = chunk
            .iter()
            .map(|t| &t.id as &dyn rusqlite::ToSql)
            .collect();
        let rows = stmt.query_map(params.as_slice(), map_subtask_row)?;
        for r in rows {
            let sub = r?;
            sub_map.entry(sub.todo_id.clone()).or_default().push(sub);
        }
    }
    for todo in todos.iter_mut() {
        if let Some(subs) = sub_map.remove(&todo.id) {
            todo.subtasks = subs;
        }
    }
    Ok(())
}

pub fn get_active_todos(conn: &Connection) -> AppResult<Vec<Todo>> {
    let mut stmt = conn.prepare(
        "SELECT id, title, notes, completed, important, pinned, priority,
                start_date, due_date, due_time, tags, category_id,
                sort_order, created_at, updated_at, deleted_at
         FROM todos
         WHERE deleted_at IS NULL
         ORDER BY pinned DESC, sort_order ASC, created_at DESC",
    )?;
    let rows = stmt.query_map([], map_todo_row)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    attach_subtasks(conn, &mut out)?;
    Ok(out)
}

pub fn get_trashed_todos(conn: &Connection) -> AppResult<Vec<Todo>> {
    let mut stmt = conn.prepare(
        "SELECT id, title, notes, completed, important, pinned, priority,
                start_date, due_date, due_time, tags, category_id,
                sort_order, created_at, updated_at, deleted_at
         FROM todos
         WHERE deleted_at IS NOT NULL
         ORDER BY deleted_at DESC",
    )?;
    let rows = stmt.query_map([], map_todo_row)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    attach_subtasks(conn, &mut out)?;
    Ok(out)
}

pub fn get_todo_by_id(conn: &Connection, id: &str) -> AppResult<Option<Todo>> {
    let todo = conn
        .query_row(
            "SELECT id, title, notes, completed, important, pinned, priority,
                    start_date, due_date, due_time, tags, category_id,
                    sort_order, created_at, updated_at, deleted_at
             FROM todos WHERE id = ?1",
            params![id],
            map_todo_row,
        )
        .optional()?;
    let Some(mut todo) = todo else {
        return Ok(None);
    };
    let mut stmt = conn.prepare(
        "SELECT id, todo_id, title, completed, sort_order
         FROM subtasks WHERE todo_id = ?1 ORDER BY sort_order ASC",
    )?;
    let rows = stmt.query_map(params![todo.id], map_subtask_row)?;
    for r in rows {
        todo.subtasks.push(r?);
    }
    Ok(Some(todo))
}

pub fn create_todo(conn: &mut Connection, input: CreateTodoInput) -> AppResult<Todo> {
    let title: String = input
        .title
        .trim()
        .chars()
        .take(MAX_TODO_TITLE_LEN)
        .collect();
    if title.is_empty() {
        return Err(AppError::Validation(
            "Görev başlığı boş olamaz.".to_string(),
        ));
    }
    let requested_id = sanitize_id(input.id.as_deref());
    let notes: String = input
        .notes
        .unwrap_or_default()
        .chars()
        .take(MAX_TODO_NOTES_LEN)
        .collect();
    let completed = input.completed.unwrap_or(false);
    let important = input.important.unwrap_or(false);
    let pinned = input.pinned.unwrap_or(false);
    let priority = sanitize_priority(input.priority.as_deref(), "normal");
    let (start_date, due_date) = normalize_date_range(
        sanitize_iso_date(input.start_date.as_deref()),
        sanitize_iso_date(input.due_date.as_deref()),
    );
    let due_time = sanitize_due_time(input.due_time.as_deref());
    let tags = sanitize_tags_list(input.tags.as_deref());
    let tags_json = serde_json::to_string(&tags).unwrap_or_else(|_| "[]".to_string());
    let raw_cat_id = input
        .category_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let subtasks_seed = input.subtasks.unwrap_or_default();

    let tx = conn.transaction()?;
    let mut id = requested_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    if let Some(req_id) = requested_id
        && let Some(existing) = get_todo_by_id(&tx, &req_id)?
    {
        if existing.deleted_at.is_none() {
            return Ok(existing);
        }
        id = Uuid::new_v4().to_string();
    }

    let min_order: i64 = tx.query_row(
        "SELECT COALESCE(MIN(sort_order), 1) FROM todos",
        [],
        |row| row.get(0),
    )?;
    let sort_order = min_order.saturating_sub(1);

    let category_id = match raw_cat_id {
        Some(cid) => {
            let exists: Option<String> = tx
                .query_row(
                    "SELECT id FROM categories WHERE id = ?1 AND deleted_at IS NULL",
                    params![cid],
                    |row| row.get(0),
                )
                .optional()?;
            exists
        }
        None => None,
    };

    let now = now_utc_iso_millis();

    tx.execute(
        "INSERT INTO todos (
            id, title, notes, completed, important, pinned, priority,
            start_date, due_date, due_time, tags, category_id,
            sort_order, created_at, updated_at, deleted_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, NULL)",
        params![
            id,
            title,
            notes,
            if completed { 1 } else { 0 },
            if important { 1 } else { 0 },
            if pinned { 1 } else { 0 },
            priority,
            start_date,
            due_date,
            due_time,
            tags_json,
            category_id,
            sort_order,
            now,
            now
        ],
    )?;

    if !subtasks_seed.is_empty() {
        let mut sub_stmt = tx.prepare(
            "INSERT INTO subtasks (id, todo_id, title, completed, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        for (idx, seed) in subtasks_seed
            .into_iter()
            .take(MAX_SUBTASKS_PER_TODO)
            .enumerate()
        {
            let st_title: String = seed
                .title
                .trim()
                .chars()
                .take(MAX_SUBTASK_TITLE_LEN)
                .collect();
            if !st_title.is_empty() {
                sub_stmt.execute(params![
                    Uuid::new_v4().to_string(),
                    id,
                    st_title,
                    if seed.completed.unwrap_or(false) {
                        1
                    } else {
                        0
                    },
                    idx as i64
                ])?;
            }
        }
    }

    let created = get_todo_by_id(&tx, &id)?
        .ok_or_else(|| AppError::Internal("Failed to load created todo.".to_string()))?;
    tx.commit()?;
    Ok(created)
}

pub fn update_todo(
    conn: &mut Connection,
    id: &str,
    patch: UpdateTodoInput,
) -> AppResult<Option<Todo>> {
    let tx = conn.transaction()?;
    let existing = get_todo_by_id(&tx, id)?;
    let Some(existing) = existing else {
        return Ok(None);
    };
    if existing.deleted_at.is_some() {
        return Ok(None);
    }

    let next_title = match patch.title {
        Some(raw) => {
            let trimmed: String = raw.trim().chars().take(MAX_TODO_TITLE_LEN).collect();
            if trimmed.is_empty() {
                return Err(AppError::Validation(
                    "Görev başlığı boş olamaz.".to_string(),
                ));
            }
            trimmed
        }
        None => existing.title,
    };

    let next_notes = match patch.notes {
        Some(raw) => raw.chars().take(MAX_TODO_NOTES_LEN).collect(),
        None => existing.notes,
    };
    let next_completed = patch.completed.unwrap_or(existing.completed);
    let next_important = patch.important.unwrap_or(existing.important);
    let next_pinned = patch.pinned.unwrap_or(existing.pinned);
    let next_priority = match patch.priority {
        Some(raw) => sanitize_priority(Some(&raw), &existing.priority),
        None => existing.priority,
    };

    let raw_start = match patch.start_date {
        Some(None) => None,
        Some(Some(s)) => {
            if s.trim().is_empty() {
                None
            } else {
                sanitize_iso_date(Some(&s)).or(existing.start_date.clone())
            }
        }
        None => existing.start_date.clone(),
    };

    let raw_due = match patch.due_date {
        Some(None) => None,
        Some(Some(s)) => {
            if s.trim().is_empty() {
                None
            } else {
                sanitize_iso_date(Some(&s)).or(existing.due_date.clone())
            }
        }
        None => existing.due_date.clone(),
    };

    let (next_start, next_due) = normalize_date_range(raw_start, raw_due);

    let next_due_time = match patch.due_time {
        Some(None) => None,
        Some(Some(s)) => {
            if s.trim().is_empty() {
                None
            } else {
                sanitize_due_time(Some(&s)).or(existing.due_time.clone())
            }
        }
        None => existing.due_time.clone(),
    };

    let next_tags_json = match patch.tags {
        Some(t) => serde_json::to_string(&sanitize_tags_list(Some(&t)))
            .unwrap_or_else(|_| "[]".to_string()),
        None => serde_json::to_string(&existing.tags).unwrap_or_else(|_| "[]".to_string()),
    };

    let next_cat_id = match patch.category_id {
        Some(None) => None,
        Some(Some(cid)) => {
            let trimmed = cid.trim();
            if trimmed.is_empty() {
                None
            } else {
                let exists: Option<String> = tx
                    .query_row(
                        "SELECT id FROM categories WHERE id = ?1 AND deleted_at IS NULL",
                        params![trimmed],
                        |row| row.get(0),
                    )
                    .optional()?;
                exists.or(existing.category_id.clone())
            }
        }
        None => existing.category_id.clone(),
    };

    let updated_at = now_utc_iso_millis();

    tx.execute(
        "UPDATE todos SET
            title = ?1, notes = ?2, completed = ?3, important = ?4, pinned = ?5,
            priority = ?6, start_date = ?7, due_date = ?8, due_time = ?9,
            tags = ?10, category_id = ?11, updated_at = ?12
         WHERE id = ?13 AND deleted_at IS NULL",
        params![
            next_title,
            next_notes,
            if next_completed { 1 } else { 0 },
            if next_important { 1 } else { 0 },
            if next_pinned { 1 } else { 0 },
            next_priority,
            next_start,
            next_due,
            next_due_time,
            next_tags_json,
            next_cat_id,
            updated_at,
            id
        ],
    )?;

    let updated = get_todo_by_id(&tx, id)?;
    tx.commit()?;
    Ok(updated)
}

pub fn soft_delete_todo(conn: &Connection, id: &str) -> AppResult<Option<Todo>> {
    let existing = get_todo_by_id(conn, id)?;
    let Some(mut todo) = existing else {
        return Ok(None);
    };
    if todo.deleted_at.is_some() {
        return Ok(None);
    }
    let deleted_at = now_utc_iso_millis();
    conn.execute(
        "UPDATE todos SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![deleted_at, id],
    )?;
    todo.deleted_at = Some(deleted_at.clone());
    todo.updated_at = deleted_at;
    Ok(Some(todo))
}

pub fn restore_todo(conn: &Connection, id: &str) -> AppResult<Option<Todo>> {
    let existing = get_todo_by_id(conn, id)?;
    let Some(mut todo) = existing else {
        return Ok(None);
    };
    if todo.deleted_at.is_none() {
        return Ok(None);
    }
    let now = now_utc_iso_millis();
    conn.execute(
        "UPDATE todos SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )?;
    todo.deleted_at = None;
    todo.updated_at = now;
    Ok(Some(todo))
}

pub fn permanent_delete_todo(conn: &Connection, id: &str) -> AppResult<bool> {
    let changes = conn.execute(
        "DELETE FROM todos WHERE id = ?1 AND deleted_at IS NOT NULL",
        params![id],
    )?;
    Ok(changes > 0)
}

pub fn clear_completed(conn: &mut Connection, category_id: Option<&str>) -> AppResult<Vec<Todo>> {
    let tx = conn.transaction()?;
    let now = now_utc_iso_millis();
    let mut trashed: Vec<Todo> = match category_id.filter(|s| !s.trim().is_empty()) {
        Some(cid) => {
            tx.execute(
                "UPDATE todos SET deleted_at = ?1, updated_at = ?1
                 WHERE completed = 1 AND deleted_at IS NULL AND category_id = ?2",
                params![now, cid],
            )?;
            let mut stmt = tx.prepare(
                "SELECT id, title, notes, completed, important, pinned, priority,
                        start_date, due_date, due_time, tags, category_id,
                        sort_order, created_at, updated_at, deleted_at
                 FROM todos
                 WHERE deleted_at = ?1 AND category_id = ?2",
            )?;
            let rows = stmt.query_map(params![now, cid], map_todo_row)?;
            rows.collect::<Result<Vec<_>, _>>()?
        }
        None => {
            tx.execute(
                "UPDATE todos SET deleted_at = ?1, updated_at = ?1
                 WHERE completed = 1 AND deleted_at IS NULL",
                params![now],
            )?;
            let mut stmt = tx.prepare(
                "SELECT id, title, notes, completed, important, pinned, priority,
                        start_date, due_date, due_time, tags, category_id,
                        sort_order, created_at, updated_at, deleted_at
                 FROM todos
                 WHERE deleted_at = ?1",
            )?;
            let rows = stmt.query_map(params![now], map_todo_row)?;
            rows.collect::<Result<Vec<_>, _>>()?
        }
    };
    attach_subtasks(&tx, &mut trashed)?;
    tx.commit()?;
    Ok(trashed)
}

pub fn reorder_todos(conn: &mut Connection, ordered_ids: &[String]) -> AppResult<()> {
    let mut seen = HashSet::new();
    let unique: Vec<&String> = ordered_ids
        .iter()
        .filter(|id| seen.insert((*id).clone()))
        .collect();
    if unique.len() > MAX_IMPORT_TODOS {
        return Err(AppError::Validation(
            "Görev sıralama listesi izin verilen sınırı aşıyor.".to_string(),
        ));
    }
    let tx = conn.transaction()?;
    {
        let mut stmt =
            tx.prepare("UPDATE todos SET sort_order = ?1 WHERE id = ?2 AND deleted_at IS NULL")?;
        for (idx, todo_id) in unique.iter().enumerate() {
            stmt.execute(params![idx as i64, todo_id.as_str()])?;
        }
    }
    tx.commit()?;
    Ok(())
}

pub fn empty_trash(conn: &mut Connection) -> AppResult<(usize, usize)> {
    let tx = conn.transaction()?;
    let deleted_todos = tx.execute("DELETE FROM todos WHERE deleted_at IS NOT NULL", [])?;
    let deleted_categories =
        tx.execute("DELETE FROM categories WHERE deleted_at IS NOT NULL", [])?;
    tx.commit()?;
    Ok((deleted_todos, deleted_categories))
}

pub fn restore_all_trash(conn: &mut Connection, scope: &str) -> AppResult<(usize, usize)> {
    if !matches!(scope, "all" | "todos" | "categories") {
        return Err(AppError::Validation(
            "Geçersiz geri yükleme kapsamı.".to_string(),
        ));
    }
    let now = now_utc_iso_millis();
    let tx = conn.transaction()?;
    let restored_categories = if scope == "all" || scope == "categories" {
        tx.execute(
            "UPDATE categories SET deleted_at = NULL WHERE deleted_at IS NOT NULL",
            [],
        )?
    } else {
        0
    };
    let restored_todos = if scope == "all" || scope == "todos" {
        tx.execute(
            "UPDATE todos SET deleted_at = NULL, updated_at = ?1 WHERE deleted_at IS NOT NULL",
            params![now],
        )?
    } else {
        0
    };
    tx.commit()?;
    Ok((restored_todos, restored_categories))
}

pub fn purge_expired_trash(conn: &mut Connection, max_age_days: i32) -> AppResult<(usize, usize)> {
    if max_age_days <= 0 {
        return Ok((0, 0));
    }
    let cutoff = utc_iso_millis_days_ago(i64::from(max_age_days));
    // Fast read-only check: skip opening a SQLite write transaction when nothing is expired!
    let has_expired: i64 = conn.query_row(
        "SELECT
            EXISTS(SELECT 1 FROM todos WHERE deleted_at IS NOT NULL AND deleted_at < ?1)
            OR EXISTS(SELECT 1 FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < ?1)",
        params![cutoff],
        |r| r.get(0),
    )?;
    if has_expired == 0 {
        return Ok((0, 0));
    }
    let tx = conn.transaction()?;
    let deleted_todos = tx.execute(
        "DELETE FROM todos WHERE deleted_at IS NOT NULL AND deleted_at < ?1",
        params![cutoff],
    )?;
    let deleted_categories = tx.execute(
        "DELETE FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < ?1",
        params![cutoff],
    )?;
    tx.commit()?;
    Ok((deleted_todos, deleted_categories))
}

pub fn create_subtask(
    conn: &mut Connection,
    todo_id: &str,
    raw_title: &str,
) -> AppResult<Option<Subtask>> {
    let title: String = raw_title
        .trim()
        .chars()
        .take(MAX_SUBTASK_TITLE_LEN)
        .collect();
    if title.is_empty() {
        return Err(AppError::Validation(
            "Alt görev başlığı boş olamaz.".to_string(),
        ));
    }
    let tx = conn.transaction()?;
    let parent_exists: Option<String> = tx
        .query_row(
            "SELECT id FROM todos WHERE id = ?1 AND deleted_at IS NULL",
            params![todo_id],
            |r| r.get(0),
        )
        .optional()?;
    if parent_exists.is_none() {
        return Ok(None);
    }

    let count: i64 = tx.query_row(
        "SELECT COUNT(*) FROM subtasks WHERE todo_id = ?1",
        params![todo_id],
        |r| r.get(0),
    )?;
    if count as usize >= MAX_SUBTASKS_PER_TODO {
        return Err(AppError::Validation(
            "Bir görevdeki alt görev sayısı izin verilen sınırı aşıyor.".to_string(),
        ));
    }

    let max_order: i64 = tx.query_row(
        "SELECT COALESCE(MAX(sort_order), -1) FROM subtasks WHERE todo_id = ?1",
        params![todo_id],
        |r| r.get(0),
    )?;
    let sort_order = max_order.saturating_add(1);
    let id = Uuid::new_v4().to_string();
    let now = now_utc_iso_millis();

    tx.execute(
        "INSERT INTO subtasks (id, todo_id, title, completed, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
        params![id, todo_id, title, sort_order],
    )?;
    tx.execute(
        "UPDATE todos SET updated_at = ?1 WHERE id = ?2",
        params![now, todo_id],
    )?;
    tx.commit()?;

    Ok(Some(Subtask {
        id,
        todo_id: todo_id.to_string(),
        title,
        completed: false,
        sort_order,
    }))
}

pub fn update_subtask(
    conn: &mut Connection,
    id: &str,
    patch: UpdateSubtaskInput,
) -> AppResult<Option<Subtask>> {
    let tx = conn.transaction()?;
    let existing = tx
        .query_row(
            "SELECT s.id, s.todo_id, s.title, s.completed, s.sort_order
             FROM subtasks s
             JOIN todos t ON t.id = s.todo_id
             WHERE s.id = ?1 AND t.deleted_at IS NULL",
            params![id],
            map_subtask_row,
        )
        .optional()?;
    let Some(existing) = existing else {
        return Ok(None);
    };

    let next_title = match patch.title {
        Some(raw) => {
            let trimmed: String = raw.trim().chars().take(MAX_SUBTASK_TITLE_LEN).collect();
            if trimmed.is_empty() {
                return Err(AppError::Validation(
                    "Alt görev başlığı boş olamaz.".to_string(),
                ));
            }
            trimmed
        }
        None => existing.title,
    };
    let next_completed = patch.completed.unwrap_or(existing.completed);
    let now = now_utc_iso_millis();

    tx.execute(
        "UPDATE subtasks SET title = ?1, completed = ?2 WHERE id = ?3",
        params![next_title, if next_completed { 1 } else { 0 }, id],
    )?;
    tx.execute(
        "UPDATE todos SET updated_at = ?1 WHERE id = ?2",
        params![now, existing.todo_id],
    )?;
    tx.commit()?;

    Ok(Some(Subtask {
        id: existing.id,
        todo_id: existing.todo_id,
        title: next_title,
        completed: next_completed,
        sort_order: existing.sort_order,
    }))
}

pub fn delete_subtask(conn: &mut Connection, id: &str) -> AppResult<bool> {
    let tx = conn.transaction()?;
    let todo_id: Option<String> = tx
        .query_row(
            "SELECT s.todo_id
             FROM subtasks s
             JOIN todos t ON t.id = s.todo_id
             WHERE s.id = ?1 AND t.deleted_at IS NULL",
            params![id],
            |r| r.get(0),
        )
        .optional()?;
    let Some(todo_id) = todo_id else {
        return Ok(false);
    };
    let changes = tx.execute("DELETE FROM subtasks WHERE id = ?1", params![id])?;
    if changes > 0 {
        let now = now_utc_iso_millis();
        tx.execute(
            "UPDATE todos SET updated_at = ?1 WHERE id = ?2",
            params![now, todo_id],
        )?;
    }
    tx.commit()?;
    Ok(changes > 0)
}
