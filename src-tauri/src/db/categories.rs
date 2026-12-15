use std::collections::HashSet;

use chrono::Utc;
use rusqlite::{Connection, OptionalExtension, Row, params};
use uuid::Uuid;

use crate::db::settings::normalize_hex_color;
use crate::error::{AppError, AppResult};
use crate::models::{Category, CreateCategoryInput, UpdateCategoryInput};

pub const MAX_CATEGORY_NAME_LEN: usize = 60;
pub const MAX_ID_LEN: usize = 128;
pub const MAX_IMPORT_CATEGORIES: usize = 500;

pub fn sanitize_id(raw: Option<&str>) -> Option<String> {
    let s = raw?.trim();
    if s.is_empty() || s.chars().count() > MAX_ID_LEN {
        return None;
    }
    Some(s.to_string())
}

pub fn sanitize_color(raw: Option<&str>, fallback: &str) -> String {
    raw.and_then(normalize_hex_color)
        .unwrap_or_else(|| fallback.to_string())
}

pub fn map_category_row(row: &Row<'_>) -> rusqlite::Result<Category> {
    Ok(Category {
        id: row.get("id")?,
        name: row.get("name")?,
        color: row.get("color")?,
        pinned: row.get::<_, i64>("pinned")? != 0,
        sort_order: row.get("sort_order")?,
        created_at: row.get("created_at")?,
        deleted_at: row.get("deleted_at")?,
    })
}

pub fn get_active_categories(conn: &Connection) -> AppResult<Vec<Category>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
         FROM categories
         WHERE deleted_at IS NULL
         ORDER BY pinned DESC, sort_order ASC, created_at ASC",
    )?;
    let rows = stmt.query_map([], map_category_row)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn get_trashed_categories(conn: &Connection) -> AppResult<Vec<Category>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
         FROM categories
         WHERE deleted_at IS NOT NULL
         ORDER BY deleted_at DESC",
    )?;
    let rows = stmt.query_map([], map_category_row)?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn get_category_by_id(conn: &Connection, id: &str) -> AppResult<Option<Category>> {
    let cat = conn
        .query_row(
            "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
             FROM categories WHERE id = ?1",
            params![id],
            map_category_row,
        )
        .optional()?;
    Ok(cat)
}

pub fn create_category(conn: &mut Connection, input: CreateCategoryInput) -> AppResult<Category> {
    let name: String = input
        .name
        .trim()
        .chars()
        .take(MAX_CATEGORY_NAME_LEN)
        .collect();
    if name.is_empty() {
        return Err(AppError::Validation("Kategori adı boş olamaz.".to_string()));
    }
    let requested_id = sanitize_id(input.id.as_deref());
    let color = sanitize_color(input.color.as_deref(), "#2563eb");
    let pinned: i64 = if input.pinned.unwrap_or(false) { 1 } else { 0 };

    let tx = conn.transaction()?;
    let mut id = requested_id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    if let Some(req_id) = requested_id
        && let Some(existing) = get_category_by_id(&tx, &req_id)?
    {
        if existing.deleted_at.is_none() {
            return Ok(existing);
        }
        id = Uuid::new_v4().to_string();
    }

    let max_order: i64 = tx.query_row(
        "SELECT COALESCE(MAX(sort_order), -1) FROM categories",
        [],
        |row| row.get(0),
    )?;
    let sort_order = max_order + 1;
    let now = Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);

    tx.execute(
        "INSERT INTO categories (id, name, color, pinned, sort_order, created_at, deleted_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)",
        params![id, name, color, pinned, sort_order, now],
    )?;
    tx.commit()?;

    Ok(Category {
        id,
        name,
        color,
        pinned: pinned != 0,
        sort_order,
        created_at: now,
        deleted_at: None,
    })
}

pub fn update_category(
    conn: &mut Connection,
    id: &str,
    patch: UpdateCategoryInput,
) -> AppResult<Option<Category>> {
    let tx = conn.transaction()?;
    let existing = tx
        .query_row(
            "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
             FROM categories WHERE id = ?1 AND deleted_at IS NULL",
            params![id],
            map_category_row,
        )
        .optional()?;
    let Some(existing) = existing else {
        return Ok(None);
    };

    let next_name = match patch.name {
        Some(raw) => {
            let trimmed: String = raw.trim().chars().take(MAX_CATEGORY_NAME_LEN).collect();
            if trimmed.is_empty() {
                return Err(AppError::Validation("Kategori adı boş olamaz.".to_string()));
            }
            trimmed
        }
        None => existing.name,
    };
    let next_color = match patch.color {
        Some(raw) => sanitize_color(Some(&raw), &existing.color),
        None => existing.color,
    };
    let next_pinned = patch.pinned.unwrap_or(existing.pinned);

    tx.execute(
        "UPDATE categories SET name = ?1, color = ?2, pinned = ?3 WHERE id = ?4",
        params![next_name, next_color, if next_pinned { 1 } else { 0 }, id],
    )?;
    tx.commit()?;

    Ok(Some(Category {
        id: existing.id,
        name: next_name,
        color: next_color,
        pinned: next_pinned,
        sort_order: existing.sort_order,
        created_at: existing.created_at,
        deleted_at: None,
    }))
}

pub fn soft_delete_category(conn: &Connection, id: &str) -> AppResult<Option<Category>> {
    let existing = conn
        .query_row(
            "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
             FROM categories WHERE id = ?1 AND deleted_at IS NULL",
            params![id],
            map_category_row,
        )
        .optional()?;
    let Some(mut cat) = existing else {
        return Ok(None);
    };
    let deleted_at = Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    conn.execute(
        "UPDATE categories SET deleted_at = ?1 WHERE id = ?2",
        params![deleted_at, id],
    )?;
    cat.deleted_at = Some(deleted_at);
    Ok(Some(cat))
}

pub fn restore_category(conn: &Connection, id: &str) -> AppResult<Option<Category>> {
    let existing = conn
        .query_row(
            "SELECT id, name, color, pinned, sort_order, created_at, deleted_at
             FROM categories WHERE id = ?1 AND deleted_at IS NOT NULL",
            params![id],
            map_category_row,
        )
        .optional()?;
    let Some(mut cat) = existing else {
        return Ok(None);
    };
    conn.execute(
        "UPDATE categories SET deleted_at = NULL WHERE id = ?1",
        params![id],
    )?;
    cat.deleted_at = None;
    Ok(Some(cat))
}

pub fn permanent_delete_category(conn: &Connection, id: &str) -> AppResult<bool> {
    let changes = conn.execute(
        "DELETE FROM categories WHERE id = ?1 AND deleted_at IS NOT NULL",
        params![id],
    )?;
    Ok(changes > 0)
}

pub fn reorder_categories(conn: &mut Connection, ordered_ids: &[String]) -> AppResult<()> {
    let mut seen = HashSet::new();
    let unique: Vec<&String> = ordered_ids
        .iter()
        .filter(|id| seen.insert((*id).clone()))
        .collect();
    if unique.len() > MAX_IMPORT_CATEGORIES {
        return Err(AppError::Validation(
            "Kategori sıralama listesi izin verilen sınırı aşıyor.".to_string(),
        ));
    }
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare(
            "UPDATE categories SET sort_order = ?1 WHERE id = ?2 AND deleted_at IS NULL",
        )?;
        for (idx, cat_id) in unique.iter().enumerate() {
            stmt.execute(params![idx as i64, cat_id.as_str()])?;
        }
    }
    tx.commit()?;
    Ok(())
}
